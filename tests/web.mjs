import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, before, test } from 'node:test'
import { build } from 'esbuild'
import { chromium } from 'playwright'

const example = name => readFile(new URL('../examples/visuals/' + name + '.dil', import.meta.url), 'utf8')
let browser, vanilla

async function bundleApp(contents, mode = 'production') {
  const result = await build({
    stdin: {
      resolveDir: import.meta.dirname,
      contents: 'import "open-intelligence-ui/style.css"\n' + contents,
    },
    define: { 'process.env.NODE_ENV': JSON.stringify(mode) },
    footer: { js: 'window.ready = true' },
    write: false,
    outfile: 'test.js',
    bundle: true,
    format: 'esm',
    target: 'es2022',
    keepNames: true,
    minify: true,
  })
  return result.outputFiles
}

before(async () => {
  // Test a consumer bundle with no app CSS, framework, or global theme.
  vanilla = await bundleApp(`
    import { mount } from "open-intelligence-ui/web"
    window.mount = mount
  `)
  browser = await chromium.launch()
})
after(async () => browser?.close())

async function open(t, bundle = vanilla) {
  const page = await browser.newPage({ offline: true, viewport: { width: 684, height: 780 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  page.setDefaultTimeout(4000)
  await page.setContent('<!doctype html><main></main><aside></aside>')
  await page.addStyleTag({ content: bundle.find(file => file.path.endsWith('.css')).text })
  await page.addScriptTag({ type: 'module', content: bundle.find(file => file.path.endsWith('.js')).text })
  await page.waitForFunction(() => window.ready)
  return page
}

test('isolates blocks and preserves controls through resize, theme, and draft changes', async t => {
  const page = await open(t)
  await page.evaluate(source => {
    window.drafts = []
    window.view = mount(document.querySelector('main'), { source })
    mount(document.querySelector('aside'), { source, theme: 'dark' })
  }, await example('star-trails'))
  const main = page.locator('main')
  const slider = main.getByRole('slider')
  const ask = main.getByRole('button')
  const path = main.locator('svg path').first()
  const first = await path.getAttribute('d')
  assert.equal(await ask.isDisabled(), true)
  const schemes = await page.locator('.dil-root').evaluateAll(roots => roots.map(root => getComputedStyle(root).colorScheme))
  assert.deepEqual(schemes, ['light', 'dark'])
  await slider.press('ArrowRight')
  assert.notEqual(await path.getAttribute('d'), first)
  assert.equal(await main.locator('[data-dil=metric] strong').textContent(), '5.00°')
  assert.equal(await page.locator('aside [data-dil=metric] strong').textContent(), '3.75°')
  await page.evaluate(() => view.update({ theme: 'dark', onDraft: draft => drafts.push(draft) }))
  for (const width of [378, 684]) {
    await page.setViewportSize({ width, height: 780 })
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
    assert(await slider.evaluate(s => s === document.activeElement))
    assert.equal(await slider.inputValue(), '20')
  }
  await ask.click()
  assert.match(await page.evaluate(() => drafts[0].text), /20-minute/)
  await page.evaluate(() => view.update({ onDraft: undefined }))
  assert.equal(await ask.isDisabled(), true)
  await page.evaluate(() => view.dispose())
  assert.equal(await main.locator('*').count(), 0)
  assert.equal(await page.getByRole('slider').count(), 1)
})

test('previews complete children, recovers from partial input and renders the final source', async t => {
  const page = await open(t)
  await page.clock.install()
  const start = 'const [n,set] = useState(4); return <card><title>First</title>'
  const body = start + '<slider label="Seats" value={n} onChange={set}/><metric label="Count" value={n}/>'
  await page.evaluate(source => {
    window.view = mount(document.querySelector('main'), { source, phase: 'preview' })
  }, start + '<slider label="Se')
  assert.equal(await page.locator('[data-dil=title]').textContent(), 'First')
  await page.evaluate(source => view.update({ source }), body)
  const slider = page.locator('input')
  await slider.waitFor()
  assert(await slider.evaluate(s => !!s.closest('[inert]')))
  await page.evaluate(source => view.update({ source }), start + '<text>{missing}</text>')
  await page.clock.fastForward(200)
  assert.equal(await slider.inputValue(), '4')
  await page.evaluate(source => view.update({ source, phase: 'ready' }), body + '</card>')
  await page.getByRole('slider').press('ArrowRight')
  assert.equal(await page.locator('[data-dil=metric] strong').textContent(), '5')
  await page.evaluate(source => {
    view.update({ source, phase: 'preview' })
    view.update({ source: source + '<text>' })
    view.update({ phase: 'interrupted' })
  }, start)
  await page.clock.fastForward(200)
  assert.equal(await page.locator('pre').textContent(), start + '<text>')
  assert.equal(await page.locator('main [inert]').count(), 0)
})

test('reports failures, keeps the exact source and accepts corrections', async t => {
  const page = await open(t)
  const invalid = '<text>{unknown}</text>'
  await page.evaluate(source => {
    window.errors = []
    window.view = mount(document.querySelector('main'), { source, onError: e => errors.push(e.message) })
  }, invalid)
  assert.match(await page.evaluate(() => errors[0]), /unknown/)
  assert.equal(await page.locator('details pre').textContent(), invalid)
  await page.evaluate(() => view.update({ source: '<button onClick={()=>{ throw Error("bad event") }}>Test</button>' }))
  await page.getByRole('button').click()
  assert.match(await page.locator('summary').textContent(), /bad event/)
  assert.equal(await page.evaluate(() => errors.length), 2)
  await page.evaluate(() => view.update({ source: '<text>Hello</text>' }))
  assert.equal(await page.locator('main').textContent(), 'Hello')
})

test('retains labeled controls and resolves the latest callback after a sibling appears', async t => {
  const page = await open(t)
  await page.evaluate(source => {
    mount(document.querySelector('main'), { source })
  }, `
    const [route, setRoute] = useState("A");
    const [name, setName] = useState("");
    return <card>
      {route === "B" && <text>New</text>}
      <select key="route" label="Route" options={["A","B"]} value={route} onChange={setRoute} />
      <input key="name" label="Name" value={name} onChange={setName} />
      <metric label="Trip" value={route+" "+name} />
    </card>
  `)
  await page.getByLabel('Route').selectOption('B')
  const field = page.getByLabel('Name')
  await field.pressSequentially('Sara')
  assert(await field.evaluate(el => document.activeElement === el))
  assert.equal(await page.locator('[data-dil=metric] strong').textContent(), 'B Sara')
})

test('draws a local chart with a working legend in a bare page', async t => {
  const page = await open(t)
  await page.evaluate(source => {
    window.view = mount(document.querySelector('main'), { source })
  }, await example('cooling'))
  const canvas = page.getByRole('img')
  await canvas.waitFor()
  const legend = page.getByRole('button', { name: 'With a lid' })
  await legend.click()
  assert.equal(await legend.getAttribute('aria-pressed'), 'false')
  await page.getByRole('slider').press('ArrowRight')
  assert.equal(await legend.getAttribute('aria-pressed'), 'false')
  assert(await canvas.evaluate(el => el.width > 0 && el.height > 0))
  await page.evaluate(() => view.dispose())
})

test('React StrictMode preserves the live view across parent renders and disposes it on unmount', async t => {
  const react = await bundleApp(`
    import { createElement, StrictMode } from "react"
    import { createRoot } from "react-dom/client"
    import { Visual } from "open-intelligence-ui/react"

    const root = createRoot(document.querySelector('main'))
    window.drafts = []
    window.render = theme => root.render(createElement(StrictMode, null, createElement(Visual, {
      source: 'const [n, set] = useState(2); return <card><slider label="Count" value={n} onChange={set}/><follow-up prompt={"Count " + n}>Ask</follow-up></card>',
      theme,
      onDraft: draft => drafts.push([theme, draft.text]),
    })))
    window.unmount = () => root.unmount()
    window.render('light')
  `, 'development')
  const page = await open(t, react)
  const field = page.getByRole('slider')
  await field.press('ArrowRight')
  await page.evaluate(() => render('dark'))
  await page.locator('.dil-root[data-theme=dark]').waitFor()
  assert.equal(await field.inputValue(), '3')
  assert(await field.evaluate(el => el === document.activeElement))
  await page.getByRole('button', { name: 'Ask' }).click()
  assert.deepEqual(await page.evaluate(() => drafts), [['dark', 'Count 3']])
  await page.evaluate(() => unmount())
  assert.equal(await page.locator('.dil-root').count(), 0)
})
