import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, before, test } from 'node:test'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { getToolUiResourceUri } from '@modelcontextprotocol/ext-apps/app-bridge'
import { RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server'
import { build } from 'esbuild'
import { chromium } from 'playwright'

const source = await readFile(new URL('../examples/visuals/star-trails.dil', import.meta.url), 'utf8')
const args = { source, summary: 'Longer exposures draw longer arcs.' }
const client = new Client({ name: 'test-client', version: '1' })
let browser, bridge, html, result

before(async () => {
  await client.connect(new StdioClientTransport({ command: process.execPath, args: ['bin/oiui.js', 'mcp'] }))
  const { tools: [tool] } = await client.listTools({})
  const uri = getToolUiResourceUri(tool)
  assert.equal(tool.name, 'render_visual')
  const { resources } = await client.listResources({})
  assert.equal(resources[0].uri, uri)
  const { contents: [resource] } = await client.readResource({ uri })
  assert.equal(resource.mimeType, RESOURCE_MIME_TYPE)
  html = resource.text
  result = await client.callTool({ name: tool.name, arguments: args })
  const bundle = await build({
    stdin: { resolveDir: import.meta.dirname, contents: `
      import { AppBridge, PostMessageTransport } from '@modelcontextprotocol/ext-apps/app-bridge'
      const frame = document.querySelector('iframe').contentWindow
      const bridge = new AppBridge(null, { name: 'reader', version: '1' }, {}, { hostContext: { theme: 'dark' } })
      window.heights = []
      bridge.addEventListener('sizechange', size => heights.push(size.height))
      bridge.addEventListener('initialized', () => { window.bridge = bridge })
      await bridge.connect(new PostMessageTransport(frame, frame))
      window.listening = true
    ` },
    bundle: true, format: 'esm', write: false, target: 'es2022',
  })
  bridge = bundle.outputFiles[0].text
  browser = await chromium.launch()
})
after(async () => {
  await client.close()
  await browser?.close()
})

async function embed(t, policy = '') {
  const page = await browser.newPage({ offline: true })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message.slice(0, 250)))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  await page.setContent('<!doctype html><iframe sandbox="allow-scripts" width="302" height="680"></iframe>')
  await page.addScriptTag({ type: 'module', content: bridge })
  await page.waitForFunction(() => window.listening)
  await page.locator('iframe').evaluate((el, doc) => { el.srcdoc = doc }, html.replace('<title>', policy + '<title>'))
  await page.waitForFunction(() => !!window.bridge)
  return { page, frame: page.frameLocator('iframe') }
}

test('plain clients get useful values, app clients get a replayable program and errors are actionable', async () => {
  assert.match(result.content[0].text, /Longer exposures.*3\.75°/s)
  assert.doesNotMatch(result.content[0].text, /useState|›|Ask about camera/)
  assert.equal(result._meta.oiui.source, source)
  const invalid = await client.callTool({ name: 'render_visual', arguments: { ...args, source: '<typo/>' } })
  assert.ok(invalid.isError)
  assert.match(invalid.content[0].text, /typo/)
})

test('an MCP Apps host can preview, interact, recolor and tear down an offline visual', async t => {
  const { page, frame } = await embed(t)
  const partial = { source: source.slice(0, source.indexOf('<metric')) }
  await page.evaluate(args => bridge.sendToolInputPartial({ arguments: args }), partial)
  await frame.locator('.dil-root[inert] input').waitFor()
  await page.evaluate(args => bridge.sendToolInput({ arguments: args }), args)
  const slider = frame.getByRole('slider')
  await slider.press('ArrowRight')
  await page.evaluate(result => bridge.sendToolResult(result), result)
  await frame.locator('[data-theme=dark]').waitFor()
  await page.evaluate(() => bridge.setHostContext({ theme: 'light' }))
  await frame.locator('[data-theme=light]').waitFor()
  assert.equal(await slider.inputValue(), '20')
  await frame.getByText('Ask about camera settings').click()
  assert.match(await frame.getByRole('textbox').inputValue(), /20-minute/)
  await frame.getByText('Dismiss').click()
  assert.equal(await frame.getByRole('textbox').count(), 0)
  assert.ok(await frame.locator('body').evaluate(el => el.scrollWidth <= innerWidth))
  await page.waitForFunction(() => heights.some(h => h > 200))
  await page.evaluate(() => bridge.teardownResource({}))
  assert.equal(await frame.locator('oiui-visual').count(), 0)
})

test('a result alone restores the visual and cancellation removes controls', async t => {
  const { page, frame } = await embed(t)
  await page.evaluate(result => bridge.sendToolResult(result), result)
  assert.equal(await frame.getByRole('slider').inputValue(), '15')
  await page.evaluate(() => bridge.sendToolCancelled({ reason: 'Stopped' }))
  await frame.getByText('Visual cancelled.').waitFor()
  assert.equal(await frame.locator('input').count(), 0)
})

test('a text result never promotes partial input to a live program', async t => {
  const { page, frame } = await embed(t)
  await page.evaluate(args => bridge.sendToolInputPartial({ arguments: args }), args)
  await frame.locator('.dil-root[inert] input').waitFor()
  await page.evaluate(content => bridge.sendToolResult({ content }), result.content)
  await frame.getByText(/Longer exposures.*3\.75°/s).waitFor()
  assert.equal(await frame.locator('input').count(), 0)
})

test('a host that disallows WebAssembly still shows the summary and numbers', async t => {
  const policy = `<meta http-equiv="Content-Security-Policy" content="script-src 'unsafe-inline'">`
  const { page, frame } = await embed(t, policy)
  await page.evaluate(result => bridge.sendToolResult(result), result)
  await frame.locator('[data-still] svg').waitFor()
  await frame.getByText('Text version').click()
  await frame.getByText(/Longer exposures.*3\.75°/s).waitFor()
  const slider = frame.locator('[data-still] input[type=range]')
  assert.equal(await slider.evaluate(el => { el.focus(); return el === el.getRootNode().activeElement }), false)
  assert.equal(await frame.getByRole('button').count(), 0)
})
