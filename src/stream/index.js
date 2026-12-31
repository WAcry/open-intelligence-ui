import { visualSpans } from '../remark/index.js'

// Parse once per preview frame, not once per token. An end event always
// delivers the final state synchronously and releases the accumulated text.
function messages(onMessage) {
  const open = new Map()
  let timer
  function emit(message, streaming) {
    const { messageId, markdown } = message
    const blocks = markdown.includes('dil') ? visualSpans(markdown, { streaming }) : []
    message.dirty = false
    onMessage({ messageId, markdown, streaming, blocks })
  }
  function flush() {
    clearTimeout(timer)
    timer = undefined
    for (const message of open.values()) if (message.dirty) emit(message, true)
  }
  function end(id) {
    const message = open.get(id)
    if (!message) return
    open.delete(id)
    if (!open.size) {
      clearTimeout(timer)
      timer = undefined
    }
    emit(message, false)
  }
  return {
    start(id, role = 'assistant') {
      if (role === 'assistant') open.set(id, { messageId: id, markdown: '', dirty: false })
      else open.delete(id)
    },
    append(id, delta) {
      const message = open.get(id)
      if (!message || !delta) return
      message.markdown += delta
      message.dirty = true
      timer ??= setTimeout(flush, 100)
    },
    end, flush,
    finish() { for (const id of open.keys()) end(id) },
  }
}

export function createAGUIStream({ onMessage, subagentRunId }) {
  const stream = messages(onMessage)
  let chunkId
  function finish() {
    chunkId = undefined
    stream.finish()
  }
  return {
    flush: stream.flush, finish,
    push(event) {
      if (event.subagentRunId !== subagentRunId) return
      const { type, messageId, role, delta } = event
      switch (type) {
        case 'TEXT_MESSAGE_START':
          stream.start(messageId, role)
          break
        case 'TEXT_MESSAGE_CONTENT':
          stream.append(messageId, delta)
          break
        case 'TEXT_MESSAGE_END':
          stream.end(messageId)
          if (chunkId === messageId) chunkId = undefined
          break
        case 'TEXT_MESSAGE_CHUNK':
          if (messageId != null && messageId !== chunkId) {
            if (chunkId != null) stream.end(chunkId)
            chunkId = messageId
            stream.start(messageId, role)
          }
          if (chunkId != null) stream.append(chunkId, delta)
          break
        case 'RUN_ERROR': case 'RUN_FINISHED':
          finish()
      }
    },
  }
}

// ACP v1 has no end notification for each chat bubble. The prompt response
// (or cancellation) is the turn boundary. Non-text content separates spans.
export function createACPStream({ onMessage, sessionId, turnId }) {
  const stream = messages(onMessage)
  let id, current, part = 0
  function finish() {
    if (id != null) stream.end(id)
    id = current = undefined
  }
  return {
    flush: stream.flush, finish,
    push(notification) {
      if (notification.sessionId !== sessionId) return
      const { sessionUpdate, messageId, content } = notification.update
      if (sessionUpdate === 'user_message_chunk' || sessionUpdate === 'tool_call') return finish()
      if (sessionUpdate !== 'agent_message_chunk') return
      if (content.type !== 'text') return finish()
      if (current !== messageId) finish()
      if (id == null) {
        current = messageId
        id = JSON.stringify([turnId, messageId, part++])
        stream.start(id)
      }
      stream.append(id, content.text)
    },
  }
}
