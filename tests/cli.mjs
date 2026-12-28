import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { chromium } from 'playwright'
import { imageOutput, renderDocument, renderPng } from '../src/cli/export.js'

const cli = fileURLToPath(new URL('../bin/oiui.js', import.meta.url))
const run = (args, input) => execFileSync(process.execPath, [cli, ...args], { input, encoding: 'utf8' })

test('stdio isolates blocks and returns current diagrams, focus changes, and opt-in drafts', () => {
  const source = 'const [v,f]=useState(2); return <card><slider value={v} onChange={f}/><svg><text>{v}</text></svg><follow-up prompt={"Ask "+v}>Ask</follow-up></card>'
  const requests = [
    { id:'a', op:'open', source, drafts:true, svg:true },
    { id:'b', op:'open', source },
    { id:'a', op:'key', key:'right' },
    { id:'a', op:'key', key:'tab' },
    { id:'a', op:'key', key:'enter' },
    { id:'a', op:'close' },
    { id:'a', op:'resize', columns:60 },
    { id:'b', op:'resize', columns:25 },
  ]
  const result = run(['stdio'], requests.map(x => JSON.stringify(x)).join('\n')).trim().split('\n').map(JSON.parse)
  assert.equal(result.length, requests.length)
  assert.match(result[0].images[0], />2</)
  assert.match(result[2].images[0], />3</)
  assert.equal(result[2].handled, true)
  assert.equal(result[4].draft.text, 'Ask 3')
  assert.ok(result[5].closed)
  assert.match(result[6].error, /Unknown block/)
  assert.equal(result[7].images, undefined)
  assert.match(result[7].lines.join(''), /2/)
  assert.doesNotMatch(result[7].lines.join(''), /Ask/)
})

test('plain CLI reads a program on stdin and isolates SVG output', () => {
  const source = '<card><title>Scene</title><svg><circle r="9"/></svg></card>'
  assert.match(run(['render', '-'], source), /Scene/)
  assert.match(run(['render', '-', '--format', 'svg'], source), /^<svg .*<circle r="9">/)
})

test('HTML runs offline, retains source literals, and supports keyboard input', async t => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ offline: true })
  await page.setContent(await renderDocument(
    'const [n,set]=useState(2); return <card><text>{"</script> $& "+n}</text><slider value={n} onChange={set}/></card>',
    'dark',
  ))
  const slider = page.getByRole('slider')
  await slider.press('ArrowRight', { timeout: 4000 })
  assert.match(await page.locator('main').textContent(), /<\/script> \$& 3/)
})

test('PNG, ACP, Kitty and iTerm2 carry the same complete rendered image', async () => {
  const png = await renderPng(await renderDocument('<card><title>Example</title><metric label="Total" value={72}/></card>', 'light'), 510)
  assert.equal(png.toString('ascii', 1, 4), 'PNG')
  assert.equal(png.readUInt32BE(16), 510)
  const data = png.toString('base64')
  assert.deepEqual(JSON.parse(imageOutput(png, 'acp')), { type: 'image', mimeType: 'image/png', data })
  assert.ok(imageOutput(png, 'iterm2').includes(':' + data + '\x07'))
  const chunks = imageOutput(png, 'kitty').trimEnd().split('\x1b\\').filter(Boolean)
  assert.ok(chunks.length > 1)
  assert.equal(chunks.map((chunk,i) => {
    const [header, payload] = chunk.split(';')
    assert.ok(header.endsWith('m=' + Number(i < chunks.length - 1)))
    assert.ok(payload.length <= 4096)
    return payload
  }).join(''), data)
})
