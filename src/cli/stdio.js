import { createInterface } from 'node:readline'
import { once } from 'node:events'
import { createTerminal } from '../terminal/index.js'
import { serializeSvg } from '../graphics/svg.js'

export function svgImages(tree, theme) {
  const images = []
  function visit(node) {
    if (typeof node === 'string') return
    if (node.type === 'svg') images.push(serializeSvg(node, theme))
    else node.children.forEach(visit)
  }
  visit(tree)
  return images
}

export function columns(value) {
  if (!Number.isInteger(value) || value < 1 || value > 4096) throw new Error('Expected 1–4096 columns')
  return value
}

// One request, one response. Multiple blocks can share one helper process.
export async function serve(input, output) {
  const sessions = new Map()
  function handle(request) {
    const { op, id } = request
    if (typeof id !== 'string' || !id) throw new Error('Expected a block id')
    let block = sessions.get(id)
    if (op === 'open') {
      if (block) throw new Error('Block already open')
      block = { columns: columns(request.columns ?? 80), theme: request.theme, svg: request.svg }
      block.panel = createTerminal(request.source, {
        theme: block.theme,
        onDraft: request.drafts ? draft => { block.draft = draft } : undefined,
      })
      sessions.set(id, block)
    } else if (!block) throw new Error('Unknown block')
    let handled
    if (op === 'close') {
      block.panel.dispose()
      sessions.delete(id)
      return { id, closed: true }
    }
    if (op === 'key') handled = block.panel.input(request.key)
    else if (op === 'resize') block.columns = columns(request.columns)
    else if (op !== 'open') throw new Error('Expected open, key, resize or close')
    const lines = block.panel.render(block.columns)
    const images = block.svg ? svgImages(block.panel.snapshot().tree, block.theme) : undefined
    const draft = block.draft
    block.draft = undefined
    return { id, lines, handled, draft, images }
  }
  try {
    for await (const line of createInterface({ input, crlfDelay: Infinity })) {
      let request, response
      try {
        request = JSON.parse(line)
        response = handle(request)
      } catch (error) {
        response = { id: request?.id, error: error.message }
      }
      if (!output.write(JSON.stringify(response) + '\n')) await once(output, 'drain')
    }
  } finally {
    for (const block of sessions.values()) block.panel.dispose()
  }
}
