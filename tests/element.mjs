import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { before, after, test } from 'node:test'
import { chromium } from 'playwright'

let browser
before(async () => { browser = await chromium.launch() })
after(async () => browser?.close())

async function open(t) {
  const page = await browser.newPage({ offline: true, viewport: { width: 320, height: 680 } })
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message.slice(0, 250)))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  return page
}

test('a late custom element upgrade isolates CSS, adapts theme and preserves a moved view', async t => {
  const page = await open(t)
  await page.setContent(`<!doctype html><style>input,button{display:none!important}</style>
    <section><oiui-visual></oiui-visual></section><aside></aside>`)
  await page.evaluate(source => {
    window.events = []
    for (const name of ['oiui-ready', 'oiui-error', 'oiui-draft']) {
      document.addEventListener(name, e => events.push({ name, detail: e.detail }))
    }
    window.card = document.querySelector('oiui-visual')
    card.source = source
  }, await readFile('examples/visuals/star-trails.dil', 'utf8'))
  const script = await readFile('dist/oiui.js', 'utf8')
  await page.addScriptTag({ type: 'module', content: script })
  const range = page.getByRole('slider')
  await range.press('ArrowRight')
  assert.equal(await page.getByRole('button').count(), 0)
  await page.evaluate(() => {
    document.querySelector('aside').append(card)
    card.toggleAttribute('drafts', true)
  })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.locator('aside .dil-root[data-theme=dark]').waitFor()
  assert.equal(await range.inputValue(), '20')
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  await page.getByRole('button').click()
  const events = await page.evaluate(() => window.events)
  assert.deepEqual(events.map(e => e.name), ['oiui-ready', 'oiui-draft'])
  assert.match(events.at(-1).detail.text, /20-minute/)
  await page.evaluate(() => card.remove())
  assert.equal(await page.evaluate(() => card.shadowRoot.childElementCount), 0)
})

test('a webview receives one completion, including when it updates the phase before the last chunk', async t => {
  const page = await open(t)
  await page.setContent('<!doctype html><oiui-visual phase="preview"></oiui-visual>')
  await page.addScriptTag({ type: 'module', content: await readFile('dist/oiui.js', 'utf8') })
  await page.evaluate(() => {
    window.events = []
    window.card = document.querySelector('oiui-visual')
    card.addEventListener('oiui-ready', () => events.push('ready'))
    card.addEventListener('oiui-error', e => events.push(e.detail.message))
    card.source = '<card><title>Progress</title><math value="x^'
  })
  await page.locator('.dil-root[inert]').getByText('Progress').waitFor()
  await page.evaluate(() => {
    card.setAttribute('phase', 'ready')
    card.source += '2"/></card>'
  })
  await page.locator('.katex').waitFor()
  assert.ok(await page.evaluate(async () => {
    await document.fonts.ready
    return [...document.fonts].some(font => font.family.includes('KaTeX') && font.status === 'loaded')
  }))
  await page.evaluate(() => { card.source = '<mistake/>' })
  await page.locator('summary').waitFor()
  await page.evaluate(() => card.setAttribute('theme', 'light'))
  const events = await page.evaluate(() => window.events)
  assert.equal(events.length, 2)
  assert.equal(events[0], 'ready')
  assert.match(events[1], /mistake/)
})

test('the offline playground carries committed state through all renderers and can replay an interrupted stream', async t => {
  await import('../scripts/build-playground.mjs')
  const page = await open(t)
  await page.goto(new URL('../dist/playground.html', import.meta.url).href)
  const range = page.getByRole('slider')
  await range.press('ArrowRight')
  await page.click('#a2ui')
  assert.equal(await range.inputValue(), '20')
  await range.press('ArrowRight')
  await page.click('#tui')
  assert.match(await page.locator('#screen').textContent(), /25 min/)
  await page.keyboard.press('ArrowRight')
  await page.click('#web')
  assert.equal(await range.inputValue(), '30')
  await page.click('#theme')
  await page.click('[data-example=cooling]')
  await page.click('#a2ui')
  await page.getByRole('tab', { name: 'Values' }).click()
  const seven = page.getByText('77.1', { exact: true })
  const five = page.getByText('5 min', { exact: true })
  await seven.waitFor()
  const [a, b] = await Promise.all([five.boundingBox(), seven.boundingBox()])
  assert.ok(a.x < b.x && Math.abs(a.y - b.y) < 2)
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  await page.click('#web')
  await page.click('#stream')
  await page.locator('.dil-root[inert]').waitFor()
  await page.click('#stream')
  await page.locator('.dil-root > pre').waitFor({ state: 'attached' })
  await page.click('#stream')
  await range.waitFor()
  assert.equal(await range.inputValue(), '15')
})
