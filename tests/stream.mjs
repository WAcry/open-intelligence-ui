import assert from 'node:assert/strict'
import test from 'node:test'
import { EventSchema } from '@ag-ui/core/schemas'
import { createAGUIStream, createACPStream } from 'open-intelligence-ui/stream'
import { isNotification } from './helpers/acp.js'

const block = '~~~dil\n<text>One</text>\n~~~'

function observeAGUI() {
  const frames = []
  const stream = createAGUIStream({ onMessage: m => frames.push(m) })
  return { frames, ...stream, push(event) { stream.push(EventSchema.parse(event)) } }
}

test('AG-UI keeps independent messages, coalesces tokens and seals only stable fences', () => {
  const { frames, push, flush } = observeAGUI()
  const start = id => push({ type: 'TEXT_MESSAGE_START', messageId: id })
  const text = (id, delta) => push({ type: 'TEXT_MESSAGE_CONTENT', messageId: id, delta })
  const end = id => push({ type: 'TEXT_MESSAGE_END', messageId: id })
  start('a')
  start('b')
  const preamble = 'Look 🌄\r\n\r\n'
  for (const token of preamble + block) text('a', token)
  text('b', '~~~dil\n<text>B')
  assert.equal(frames.length, 0)
  flush()
  assert.deepEqual(frames.map(m => m.messageId), ['a', 'b'])
  assert.deepEqual(frames[0].blocks[0], {
    phase: 'preview', start: preamble.length, end: preamble.length + block.length, source: '<text>One</text>',
  })
  text('a', ' trailing text\n~~~\n\nAfter.\n\n' + block)
  end('b')
  flush()
  assert.equal(frames[2].blocks[0].phase, 'interrupted')
  assert.match(frames[3].blocks[0].source, /trailing text/)
  assert.deepEqual(frames[3].blocks.map(b => b.phase), ['ready', 'preview'])
  end('a')
  const final = frames.at(-1)
  assert.deepEqual(final.blocks.map(b => b.phase), ['ready', 'ready'])
  const { start: offset, end: limit } = final.blocks[1]
  assert.equal(final.markdown.slice(offset, limit), block)
  assert.equal(final.streaming, false)
})

test('AG-UI compact chunks carry role across deltas and close on run failure', () => {
  const { frames, push, finish } = observeAGUI()
  const chunk = fields => push({ type: 'TEXT_MESSAGE_CHUNK', ...fields })
  chunk({ messageId: 'user', role: 'user', delta: block })
  chunk({ delta: block })
  chunk({ messageId: 'agent', delta: '~~~dil\n' })
  chunk({ subagentRunId: 'child', messageId: 'different', delta: block })
  chunk({ delta: '<title>Agent</title>\n~~~' })
  chunk({ messageId: 'tail', delta: '~~~dil\n<partial' })
  push({ type: 'RUN_ERROR', message: 'Cancelled' })
  finish()
  assert.deepEqual(frames.map(m => m.messageId), ['agent', 'tail'])
  assert.equal(frames[0].blocks[0].source, '<title>Agent</title>')
  assert.equal(frames[1].blocks[0].phase, 'interrupted')
})

test('ACP v1 routes one session and never joins code across other content or message boundaries', () => {
  const frames = []
  const stream = createACPStream({ sessionId: 'wanted', turnId: 'turn', onMessage: m => frames.push(m) })
  function push(update, sessionId = 'wanted') {
    const packet = { sessionId, update }
    assert.ok(isNotification(packet))
    stream.push(packet)
  }
  function chunk(text, messageId, sessionUpdate = 'agent_message_chunk') {
    return { sessionUpdate, content: { type: 'text', text }, ...(messageId && { messageId }) }
  }
  push(chunk(block), 'other')
  push(chunk(block, 'user', 'user_message_chunk'))
  push(chunk(block, 'thinking', 'agent_thought_chunk'))
  push(chunk('~~~dil\n<text>A'))
  push(chunk('</text>\n~~~'))
  push(chunk('~~~dil\nB', 'b'))
  push({ sessionUpdate: 'agent_message_chunk', content: { type: 'image', mimeType: 'image/png', data: 'AA==' } })
  push(chunk('~~~\n', 'b'))
  stream.finish()
  assert.equal(new Set(frames.map(m => m.messageId)).size, 3)
  assert.deepEqual(frames.map(m => m.blocks[0]?.phase), ['ready', 'interrupted', undefined])
  assert.equal(frames[0].blocks[0].source, '<text>A</text>')
})
