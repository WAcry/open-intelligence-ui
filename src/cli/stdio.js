import { createInterface } from 'node:readline'
import { once } from 'node:events'
import { createTerminal } from '../terminal/index.js'
import { createA2UI } from '../a2ui/index.js'
import { acpImage, createPngRenderer } from '../images/index.js'
import { serializeSvg } from '../graphics/svg.js'
import { chartSvg } from '../graphics/chart.js'

export function svgImages(tree, theme) {
  const images = []
  function visit(node) {
    if (typeof node === 'string') return
    if (node.type === 'svg') images.push(serializeSvg(node, theme))
    else if (node.type === 'chart') {
      const plot = chartSvg(node.props, theme)
      if (plot) images.push(plot.svg)
    } else node.children.forEach(visit)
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
  let pngRenderer
  async function handle(request) {
    const { op, id } = request
    if (typeof id !== 'string' || !id) throw new Error('Expected a block id')
    let block = sessions.get(id)
    if (op === 'open') {
      if (block) throw new Error('Block already open')
      const { source, theme, renderer = 'terminal' } = request
      block = { theme, renderer }
      const onDraft = request.drafts ? draft => { block.draft = draft } : undefined
      if (renderer === 'a2ui') {
        block.panel = createA2UI(source, { surfaceId: id, theme, live: request.live, images: request.images, onDraft })
      } else if (renderer === 'terminal') {
        block.columns = columns(request.columns ?? 80)
        block.svg = request.svg
        block.panel = createTerminal(source, { theme, onDraft })
      } else throw new Error('Expected terminal or a2ui')
      sessions.set(id, block)
    } else if (!block) throw new Error('Unknown block')
    if (op === 'close') {
      const removed = block.panel.dispose()
      sessions.delete(id)
      return { id, closed: true, messages: removed && [removed] }
    }
    const response = { id }
    if (block.renderer === 'a2ui') {
      if (op === 'open') response.messages = [block.panel.initial]
      else if (op === 'action') response.messages = block.panel.handle(request.message)
      else if (op === 'change') response.messages = block.panel.update(request.inputs)
      else throw new Error('Expected open, action, change or close')
    } else {
      if (op === 'key') response.handled = block.panel.input(request.key)
      else if (op === 'resize') block.columns = columns(request.columns)
      else if (op === 'image') {
        pngRenderer ??= await createPngRenderer()
        const png = await pngRenderer.render(block.panel.snapshot(), { width: request.width, theme: block.theme })
        response.image = acpImage(png)
      } else if (op !== 'open') throw new Error('Expected open, key, resize, image or close')
      response.lines = block.panel.render(block.columns)
      if (block.svg) response.images = svgImages(block.panel.snapshot().tree, block.theme)
    }
    response.draft = block.draft
    block.draft = undefined
    return response
  }
  try {
    for await (const line of createInterface({ input, crlfDelay: Infinity })) {
      let request, response
      try {
        request = JSON.parse(line)
        response = await handle(request)
      } catch (error) {
        response = { id: request?.id, error: error.message }
      }
      if (!output.write(JSON.stringify(response) + '\n')) await once(output, 'drain')
    }
  } finally {
    for (const block of sessions.values()) block.panel.dispose()
    await pngRenderer?.dispose()
  }
}
