import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, before, test } from 'node:test'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import { AgentToRendererMessageSchema, RendererToAgentMessageSchema, basicCatalog,
  MessageProcessor, STRICT_VALIDATION } from '@a2ui/web_core/v1_0'
import { createA2UI } from 'open-intelligence-ui/a2ui'

const example = name => readFile(new URL('../examples/visuals/' + name + '.dil', import.meta.url), 'utf8')
const copy = msg => JSON.parse(JSON.stringify(msg))

function open(t, source, options = {}) {
  const surfaceId = 'reading'
  const card = createA2UI(source, { surfaceId, ...options })
  const processor = new MessageProcessor([basicCatalog], undefined, { validationConfig: STRICT_VALIDATION })
  function receive(message) {
    const wire = copy(message)
    AgentToRendererMessageSchema.parse(wire)
    processor.processMessages(wire)
  }
  receive(card.initial)
  t.after(() => {
    receive(card.dispose())
    assert.equal(processor.getSurface(surfaceId), undefined)
    processor.dispose()
  })
  const { components, dataModel } = card.initial.createSurface
  const data = processor.getSurface(surfaceId).dataModel
  function submit(inputs, name = 'update') {
    const button = components.find(c => c.action?.event.name === name)
    const action = {
      version: '1.0', action: { sourceComponentId: button.id, surfaceId, name, context: { inputs },
        timestamp: new Date().toISOString() },
    }
    RendererToAgentMessageSchema.parse(action)
    const messages = card.handle(copy(action))
    messages.forEach(receive)
    return messages
  }
  return { card, components, dataModel, submit, data }
}

test('example surfaces use the unmodified Basic Catalog and keep guest code out of the messages', async t => {
  for (const name of ['cooling', 'star-trails', 'dice', 'cost']) {
    const { card, components, dataModel, submit } = open(t, await example(name))
    assert.doesNotMatch(JSON.stringify(card.initial), /useState|onChange|onClick|<follow-up/)
    assert.equal(components.find(c => c.id === 'root').component, 'Column')
    const slider = components.find(c => c.component === 'Slider')
    const messages = submit({ [slider.id]: slider.max })
    assert.ok(messages.length && messages.every(m => m.updateDataModel))
    assert.equal(dataModel.inputs[slider.id], name === 'dice' ? 7 : name === 'cost' ? 18 : 15)
  }
})

test('one native submission can update several types, insert a sibling and use the latest draft', t => {
  const drafts = []
  const source = `
    const [n, set] = useState(5)
    const [a, check] = useState(false)
    const [k, select] = useState(2)
    const [t, edit] = useState("hi")
    const result = t + " " + (a ? n + k : n * k)
    return <card>
      <slider min={5} max={20} step={5} value={n} onChange={set}/>
      {n > 5 && <text>More</text>}
      <checkbox key="add" label="Add" checked={a} onChange={check}/>
      <radio-group key="num" value={k} onChange={select} options={[2, 3]}/>
      <input key="edit" label="Name" value={t} onChange={edit}/>
      <text>{result}</text>
      <follow-up key="why" prompt={result}>Ask</follow-up>
    </card>`
  const { components, submit, data } = open(t, source, { onDraft: draft => drafts.push(draft) })
  const [slider, check, choice, field] = ['Slider', 'CheckBox', 'ChoicePicker', 'TextField']
    .map(type => components.find(c => c.component === type))
  assert.equal(slider.steps, 3)
  const messages = submit({ [slider.id]: 15, [check.id]: true, [choice.id]: ['1'], [field.id]: 'Lin' }, 'draft')
  assert.ok(messages.some(m => m.updateComponents))
  assert.ok(Object.values(data.get('/values')).includes('Lin 18'))
  assert.deepEqual(drafts, [{ title: 'Ask a follow-up', text: 'Lin 18' }])
})

test('an image-free renderer gets a description, and only the owning surface can receive an action', async t => {
  const { card, dataModel, components } = open(t, await example('star-trails'), { images: false })
  assert.ok(Object.values(dataModel.values).some(s => s.includes('celestial pole')))
  assert.ok(!components.some(c => c.component === 'Image'))
  assert.throws(() => card.handle({ version: '1.0', action: { name: 'update', surfaceId: 'other',
    sourceComponentId: 'apply' } }), /Unknown/)
})

test('stacked wide tables keep their column names beside each value', t => {
  const { dataModel } = open(t, `
    <table>
      <table-section header>
        <table-row>{["Day","Start","End","Minutes"].map(h => <table-cell>{h}</table-cell>)}</table-row>
      </table-section>
      <table-row>{["Mon","10:00","10:20",20].map(v => <table-cell>{v}</table-cell>)}</table-row>
    </table>`)
  const rows = Object.values(dataModel.values).find(Array.isArray)
  assert.deepEqual(rows, [{ v0: 'Day · Mon', v1: 'Start · 10:00', v2: 'End · 10:20', v3: 'Minutes · 20' }])
})

test('removing conditional content leaves no orphaned components in strict readers', t => {
  const { submit, components } = open(t, `
    const [show, toggle] = useState(true)
    return <card><checkbox checked={show} onChange={toggle} label="Show"/>{show && <caption>Visible</caption>}</card>`)
  const field = components.find(c => c.component === 'CheckBox')
  const [closed, opened] = submit({ [field.id]: false })
  assert.equal(closed.deleteSurface.surfaceId, 'reading')
  assert.equal(opened.createSurface.dataModel.inputs[field.id], false)
})

let browser, bundle
before(async () => {
  const result = await build({
    stdin: { contents: `
      import { mountNative } from '../examples/a2ui/reader.js'
      window.show = (source, live) => {
        window.closeCard = mountNative(document.querySelector("main"), source, { surfaceId: "demo", live })
      }
    `, resolveDir: import.meta.dirname },
    bundle: true, format: 'esm', write: false, target: 'es2022', keepNames: true,
  })
  bundle = result.outputFiles[0].text
  browser = await chromium.launch()
})
after(async () => browser?.close())

async function render(t, source, live = false) {
  const page = await browser.newPage({ offline: true, viewport: { width: 340, height: 800 } })
  page.setDefaultTimeout(4000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message.slice(0, 250)))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  await page.setContent('<!doctype html><main></main>')
  await page.addScriptTag({ type: 'module', content: bundle })
  await page.waitForFunction(() => window.show)
  await page.evaluate(([source, live]) => show(source, live), [source, live])
  return page
}

test('the Lit renderer sends a standard action with the current inputs and repaints the result', async t => {
  const page = await render(t, await example('dice'))
  await page.getByRole('slider').press('ArrowRight')
  await page.getByRole('checkbox').check()
  await page.getByText(/exactly 7/).waitFor()
  await page.getByRole('button', { name: 'Update' }).click()
  await page.getByText(/at least 8/).waitFor()
  assert.ok(await page.getByRole('img').evaluate(async el => { await el.decode(); return el.naturalWidth > 0 }))
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  await page.evaluate(() => closeCard())
  assert.equal(await page.locator('a2ui-surface').count(), 0)
})

test('a local data binding updates continuously without recreating the focused slider', async t => {
  const page = await render(t, await example('star-trails'), true)
  const slider = page.getByRole('slider')
  await slider.press('ArrowRight')
  await page.getByText(/5\.00°/).waitFor()
  assert.ok(await slider.evaluate(el => el === el.getRootNode().activeElement))
  await page.keyboard.press('ArrowRight')
  await page.getByText(/6\.25°/).waitFor()
  assert.equal(await page.getByRole('button').count(), 0)
})

test('date and time controls keep their limits and submit the same strings as the web view', async t => {
  const page = await render(t, `
    const [d, setD] = useState("2026-06-01")
    const [h, setH] = useState("09:00")
    return <card>
      <date-picker label="Day" min="2026-06-01" max="2026-06-30" value={d} onChange={setD}/>
      <input inputType="time" label="Time" min="08:00" max="17:00" value={h} onChange={setH}/>
      <text>{d + " at " + h}</text>
    </card>`)
  const date = page.locator('input[type=date]')
  const time = page.locator('input[type=time]')
  assert.equal(await date.getAttribute('max'), '2026-06-30')
  assert.equal(await time.getAttribute('min'), '08:00')
  await date.fill('2026-06-15')
  await time.fill('11:30')
  await page.getByRole('button', { name: 'Update' }).click()
  await page.getByText('2026-06-15 at 11:30').waitFor()
})

test('a native chart and its exact values follow the slider without switching tabs', async t => {
  const page = await render(t, await example('cooling'), true)
  const drawing = page.getByRole('img')
  const before = await drawing.getAttribute('src')
  assert.match(decodeURIComponent(before), /<polyline/)
  assert.ok(await drawing.evaluate(async el => { await el.decode(); return el.naturalWidth > 0 }))
  await page.getByRole('tab', { name: 'Values' }).click()
  await page.getByText('77.1', { exact: true }).waitFor()
  await page.getByRole('slider').press('ArrowRight')
  await page.getByText('80.5', { exact: true }).waitFor()
  await page.getByRole('tab', { name: 'Chart' }).click()
  assert.notEqual(await drawing.getAttribute('src'), before)
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
})

test('the Lit reader attaches live controls to a replacement surface', async t => {
  const page = await render(t, `
    const [show, toggle] = useState(true)
    const [n, set] = useState(10)
    return <card>
      <checkbox label="Show label" checked={show} onChange={toggle}/>
      {show && <caption>Visible</caption>}
      <slider key="count" label="Boxes" min={1} max={20} value={n} onChange={set}/>
      <metric key="total" label="Count" value={n}/>
    </card>`, true)
  await page.getByRole('checkbox').uncheck()
  await page.getByText('Visible').waitFor({ state: 'hidden' })
  await page.getByRole('slider').press('ArrowRight')
  await page.getByText('Count · 11').waitFor()
  await page.getByRole('checkbox').check()
  await page.getByText('Visible').waitFor()
  assert.equal(await page.getByRole('slider').inputValue(), '11')
})
