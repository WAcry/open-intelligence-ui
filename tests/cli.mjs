import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { createInterface } from 'node:readline'
import { chromium } from 'playwright'
import { isContent } from './helpers/acp.js'
import { acpImage, createPngRenderer, renderDocument, renderPng, terminalFormat, terminalImage } from 'open-intelligence-ui/images'
import { decode } from 'sixel'
import { PNG } from 'pngjs'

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

test('a native host exchanges A2UI surfaces, actions and drafts over one stdio process', async t => {
  const child = spawn(process.execPath, [cli, 'stdio'])
  t.after(() => child.stdin.end())
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  async function send(request) {
    child.stdin.write(JSON.stringify({ id: 'demo', ...request }) + '\n')
    const result = JSON.parse((await lines.next()).value)
    assert.equal(result.error, undefined)
    return result
  }
  const source = 'const [n,s]=useState(1); return <card><slider value={n} onChange={s}/><metric label="Sum" value={2*n}/><follow-up prompt={"Why "+n}>Ask</follow-up></card>'
  const opened = await send({ op: 'open', renderer: 'a2ui', source, drafts: true })
  const { surfaceId, components } = opened.messages[0].createSurface
  const slider = components.find(c => c.component === 'Slider')
  const ask = components.find(c => c.action?.event.name === 'draft')
  const message = { version: '1.0', action: {
    name: 'draft', sourceComponentId: ask.id, surfaceId, timestamp: new Date().toISOString(),
    context: { inputs: { [slider.id]: 4 } },
  } }
  const result = await send({ op: 'action', message })
  assert.equal(result.draft.text, 'Why 4')
  assert.ok(result.messages.some(m => m.updateDataModel.value.includes('Sum · 8')))
  assert.equal((await send({ op: 'change', inputs: { [slider.id]: 5 } })).draft, undefined)
  const closed = await send({ op: 'close' })
  assert.equal(closed.messages[0].deleteSurface.surfaceId, 'demo')
})

test('plain CLI reads a program on stdin and isolates SVG output', () => {
  const source = '<card><title>Scene</title><svg><circle r="9"/></svg></card>'
  assert.match(run(['render', '-'], source), /Scene/)
  assert.match(run(['render', '-', '--format', 'svg'], source), /^<svg .*<circle r="9">/)
})

test('SVG exports draw signed grouped bars and leave stacked series to the full renderer', () => {
  const source = `
    <chart data={[{label:"Q1",a:5,b:2},{label:"Q2",a:-4,b:3}]}
      series={[{type:"bar", dataKey:"a", label:"Sales"}, {type:"bar", dataKey:"b", label:"Rent"}]}/>`
  const image = run(['render', '-', '--format', 'svg', '--dark'], source)
  assert.match(image, /Sales, Rent · Q1 – Q2/)
  assert.match(image, /fill="currentColor"/)
  const bars = [...image.matchAll(/<rect [^>]*y="([\d.]+)" height="([\d.]+)"/g)]
  assert.equal(bars.length, 4)
  const tops = bars.map(match => Number(match[1]))
  const bottoms = bars.map((match, i) => tops[i] + Number(match[2]))
  assert.ok(Math.abs(Math.max(...tops) - Math.min(...bottoms)) < 0.01)
  const stacked = source.replaceAll('type:"bar"', 'type:"bar", stackId:"a"')
  const [reply] = run(['stdio'], JSON.stringify({ id: 'x', op: 'open', source: stacked, svg: true })).trim().split('\n')
  const { images, lines } = JSON.parse(reply)
  assert.deepEqual(images, [])
  assert.match(lines.join(' '), /Q2\s+-4\s+3/)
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
  assert.match(await page.locator('main .dil-root').textContent(), /<\/script> \$& 3/)
})

test('PNG, ACP, SIXEL, Kitty and iTerm2 carry the same complete rendered image', async () => {
  const png = await renderPng('<card><title>Example</title><metric label="Total" value={72}/></card>', { width: 510 })
  assert.equal(png.toString('ascii', 1, 4), 'PNG')
  assert.equal(png.readUInt32BE(16), 510)
  const data = png.toString('base64')
  assert.ok(isContent(acpImage(png)))
  assert.deepEqual(acpImage(png), { type: 'image', mimeType: 'image/png', data })
  const iterm = terminalImage(png, 'iterm2', { columns: 51 })
  assert.ok(iterm.includes(';width=51:' + data + '\x07'))
  const sixel = terminalImage(png, 'sixel')
  assert.ok(sixel.startsWith('\x1bP') && sixel.endsWith('\x1b\\'))
  const decoded = decode(sixel.slice(sixel.indexOf('q') + 1, -2))
  assert.equal(decoded.width, 510)
  assert.equal(decoded.height, png.readUInt32BE(20))
  assert.ok(new Set(decoded.data32).size > 2)
  const chunks = terminalImage(png, 'kitty', { columns: 51 }).split('\x1b\\').filter(Boolean)
  assert.ok(chunks.length > 1)
  assert.match(chunks[0], /,c=51,/)
  assert.equal(chunks.map((chunk,i) => {
    const [header, payload] = chunk.split(';')
    assert.ok(header.endsWith('m=' + Number(i < chunks.length - 1)))
    assert.ok(payload.length <= 4096)
    return payload
  }).join(''), data)
})

test('the same image renderer can paint again after a program error', async t => {
  const renderer = await createPngRenderer()
  t.after(() => renderer.dispose())
  await assert.rejects(renderer.render('<invalid/>'), /invalid/)
  const image = await renderer.render('<metric label="Total" value={12}/>', { width: 296 })
  assert.equal(PNG.sync.read(image).width, 296)
})

test('stdio exports the current keyboard selection as an ACP image without replaying the source', () => {
  const source = `
    const [on, set] = useState(false)
    return <card><svg viewBox="0 0 60 60">
      <rect width="60" height="60" fill={on ? "#0066ff" : "#ee4422"}/>
    </svg><checkbox checked={on} label="Change color" onChange={set}/></card>`
  const requests = [
    { op: 'open', source }, { op: 'image', width: 240 }, { op: 'key', key: 'space' },
    { op: 'image', width: 240 }, { op: 'close' },
  ]
  const input = requests.map(r => JSON.stringify({ id: 'color', ...r })).join('\n')
  const results = run(['stdio'], input).trim().split('\n').map(JSON.parse)
  function pixel({ image }) {
    assert.ok(isContent(image))
    const { width, height, data } = PNG.sync.read(Buffer.from(image.data, 'base64'))
    assert.equal(width, 240)
    const at = 4 * (Math.floor(height / 2) * width + width / 2)
    return data.subarray(at, at + 3).toString('hex')
  }
  assert.equal(pixel(results[1]), 'ee4422')
  assert.equal(pixel(results[3]), '0066ff')
  assert.match(results[3].lines.join(''), /\[x\]/)
})

test('large iTerm2 images split into bounded, recoverable OSC records', () => {
  const png = Buffer.alloc(800000, 240)
  const records = terminalImage(png, 'iterm2').split('\x07').filter(Boolean)
  assert.match(records.shift(), /MultipartFile=inline=1;size=800000$/)
  assert.match(records.pop(), /;FileEnd$/)
  assert.ok(records.every(record => record.length < 1048576))
  const data = records.map(record => record.split(';FilePart=')[1]).join('')
  assert.ok(Buffer.from(data, 'base64').equals(png))
})

test('automatic image selection leaves pipes, multiplexers and unknown terminals in text mode', () => {
  const format = env => terminalFormat({ isTTY: true, env })
  assert.equal(format({ TERM: 'xterm-kitty' }), 'kitty')
  assert.equal(format({ TERM_PROGRAM: 'iTerm.app' }), 'iterm2')
  assert.equal(format({ TERM: 'xterm-sixel' }), 'sixel')
  assert.equal(format({ TERM: 'xterm-256color' }), 'text')
  assert.equal(format({ TERM: 'screen-256color', KITTY_WINDOW_ID: '4' }), 'text')
  assert.equal(format({ TERM_PROGRAM: 'iTerm.app', TMUX: 'session' }), 'text')
  assert.equal(terminalFormat({ env: { TERM: 'xterm-kitty' }, isTTY: false }), 'text')
  const output = run(['render', '-', '--format', 'auto'], '<title>Hello</title>')
  assert.equal(output, 'Hello\n')
})
