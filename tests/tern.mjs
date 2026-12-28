import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { connect, KINDS } from '@stencil-hq/tern'
import { showVisual } from 'open-intelligence-ui/tern'

const packet = (verb, body) => '\x1b_tsp;' + verb + ';' + JSON.stringify(body) + '\x1b\\'

test('TSP events redraw the SVG and use the latest exposure for the draft', async () => {
  // The real SDK handles both sides of the program's wire protocol. Stand in for the terminal.
  const input = Object.assign(new EventEmitter(), { isTTY: true })
  const frames = [], blobs = []
  const output = {
    isTTY: true,
    write(data) {
      const wire = Buffer.from(data).toString()
      if (wire.startsWith('\x1b_tsp;q;')) input.emit('data', packet('r', {
        r: 'hello', v: 1, term: 'tern', ver: '1', kinds: KINDS, features: [],
        apc: 65536, credits: 4, cols: 96, cell: { w: 8, h: 16 }, dark: false, reduceMotion: false,
      }))
      if (wire.startsWith('\x1b_tsp;b;')) blobs.push(wire)
      if (wire.startsWith('\x1b_tsp;f;')) frames.push(JSON.parse(wire.slice(8, -2)))
    },
  }
  const terminal = await connect({ input, output, env: {} })
  try {
    const source = readFileSync(new URL('../examples/visuals/star-trails.dil', import.meta.url), 'utf8')
    const running = showVisual(terminal, source)
    const nodes = []
    function visit(node) {
      nodes.push(node)
      node.c?.forEach(visit)
    }
    visit(frames[0].ops[0][4])
    const slider = nodes.find(n => n.k === 'slider')
    const draft = nodes.find(n => n.k === 'button')
    assert.equal(slider.p.value, 15)
    assert.ok(nodes.find(n => n.k === 'image').p.blob)

    // A single read from the PTY can contain several events.
    const event = data => packet('e', { sf: frames[0].sf, ...data })
    input.emit('data',
      event({ ev: 'change', id: slider.id, value: 20 }) +
      event({ ev: 'change', id: slider.id, value: 25 }) +
      event({ ev: 'action', id: draft.id, act: 'click' }) + '\x03')
    await running
    assert.equal(new Set(blobs).size, 3)
    assert.match(JSON.stringify(frames[1]), /5\.00°/)
    assert.match(JSON.stringify(frames[2]), /6\.25°/)
    assert.match(JSON.stringify(frames[3]), /25-minute exposure/)
  } finally {
    await terminal.close()
  }
})
