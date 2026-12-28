import { check, MAX_DEPTH, MAX_ITEMS, validateProps } from '../core/grammar.js'
import { vector, patchVector } from './graphics.js'
import { isRecord } from '../core/fields.js'
import { pixels, color } from './style.js'

// Plot scenes are serialized SVG, with optional per-mark identifiers.
export function sceneTree(scene) {
  let count = 0
  function convert(item, depth) {
    if (typeof item === 'string') return item
    check(isRecord(item) && depth < MAX_DEPTH && ++count <= MAX_ITEMS, 'Invalid plot scene')
    check(depth || item.tag === 'svg', 'Expected an SVG plot scene')
    const props = Object.create(null)
    for (const [name, value] of Object.entries(item.props ?? {})) {
      const key = /^(data-|aria-)/.test(name) ? name : name.replace(/-([a-z])/g, (_, c) => c.toUpperCase())
      check(!key.startsWith('on'), 'Use plot event props for interaction')
      props[key] = value
    }
    validateProps(item.tag, props, depth !== 0)
    const children = (item.children ?? []).map(child => convert(child, depth + 1))
    return { type: item.tag, props, children }
  }
  return convert(scene, 0)
}

function initPlot(entry, fire) {
  const host = entry.el
  const frame = document.createElement('div')
  const legend = document.createElement('div')
  frame.className = 'dil-plot-drawing'
  const overlay = document.createElement('div')
  overlay.className = 'dil-plot-layer'
  legend.className = 'dil-plot-legend'
  host.append(frame, legend)
  frame.append(overlay)
  entry.slot = overlay
  entry.plot = { frame, legend }
  const mark = (e, name) => e.target.closest('[data-plot-' + name + ']')?.getAttribute('data-plot-' + name) ?? null
  const pick = e => {
    const target = mark(e, 'target')
    if (target != null) fire(entry.plot.p.onPick, target)
  }
  frame.onclick = pick
  frame.onkeydown = e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(e) }
    if (e.key === 'Escape') fire(entry.plot.p.onPick, null)
  }
  const pointer = event => {
    const { p, width, height } = entry.plot
    const bounds = frame.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    const x = event.clientX - bounds.left, y = event.clientY - bounds.top
    overlay.style.setProperty('--pointer-x', x + 'px')
    overlay.style.setProperty('--pointer-y', y + 'px')
    const target = event.type === 'pointerleave' ? null : mark(event, 'target')
    const message = { type: event.type, x: width * x / bounds.width, y: height * y / bounds.height,
      buttons: event.buttons, pointerType: event.pointerType, target: mark(event, 'node') }
    if (target !== entry.plot.hover) {
      entry.plot.hover = target
      fire(p.onHover, target)
    }
    fire(entry.plot.p.onPointer, message)
  }
  frame.onpointermove = frame.onpointerenter = frame.onpointerdown = frame.onpointerleave = pointer
  const observer = new ResizeObserver(([box]) => {
    const width = Math.round(box.contentRect.width)
    if (width && entry.plot.lastWidth !== width) {
      entry.plot.lastWidth = width
      fire(entry.plot.p.onResize, width)
    }
  })
  observer.observe(frame)
  entry.cleanup = () => observer.disconnect()
}

export function plot(entry, node, env) {
  if (!entry.plot) initPlot(entry, env.fire)
  const { frame, legend } = entry.plot
  const p = entry.plot.p = node.props
  const tree = sceneTree(p.scene)
  const width = entry.plot.width = Number(p.width ?? tree.props.width ?? 600)
  const height = entry.plot.height = Number(p.height ?? tree.props.height ?? 300)
  check(width > 0 && height > 0 && Number.isFinite(width + height), 'Plot dimensions must be positive numbers')
  entry.el.style.width = '100%'
  entry.el.style.maxWidth = pixels(p.maxWidth ?? width)
  entry.el.style.height = 'auto'
  frame.style.aspectRatio = width + ' / ' + height
  tree.props.viewBox ??= '0 0 ' + width + ' ' + height
  tree.props.width = tree.props.height = '100%'
  const signature = JSON.stringify([tree, env.dark])
  if (entry.plot.signature !== signature) {
    const drawing = vector(tree, env.prefix + 'plot' + node.key + '-', env.dark, env.fire)
    patchVector(frame, drawing)
    entry.plot.signature = signature
  }
  entry.env = { ...env, plotSize: { width, height } }
  const series = Array.isArray(p.series) ? p.series : []
  legend.replaceChildren(...series.map((s, i) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = s.label
    button.disabled = !p.onSeriesChange || s.disabled
    button.setAttribute('aria-pressed', String(!s.hidden))
    button.style.setProperty('--dot', color(s.color, env.dark, 'currentColor'))
    button.onclick = () => env.fire(p.onSeriesChange, [[i, !s.hidden]])
    return button
  }))
}

export function overlay(el, p, size) {
  check(size, 'Plot layers must be children of a plot-surface')
  const follow = p.pointer === 'follow'
  el.style.left = follow ? 'var(--pointer-x)' : 100 * Number(p.x ?? 0) / size.width + '%'
  el.style.top = follow ? 'var(--pointer-y)' : 100 * Number(p.y ?? 0) / size.height + '%'
  const place = String(p.placement ?? 'top-center')
  el.style.transform = 'translate(' + (place.endsWith('right') ? '0' : place.endsWith('left') ? '-100%' : '-50%') +
    ', ' + (place.startsWith('bottom') ? '0' : '-100%') + ')'
  if (p.interactive === false || follow) el.style.pointerEvents = 'none'
}
