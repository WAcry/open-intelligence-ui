import { paintAttributes, svgAttribute } from '../graphics/attributes.js'
import { clamp, color, fontSize, pixels, textColor } from './style.js'

const ns = 'http://www.w3.org/2000/svg'
const svg = name => document.createElementNS(ns, name)
const iconAliases = {
  'dots-horizontal': 'Ellipsis', 'dots-vertical': 'EllipsisVertical', 'check-circle-filled': 'CircleCheck',
  'x-circle': 'CircleX', spinner: 'LoaderCircle', 'arrow-up-right': 'ArrowUpRight',
}

export function icon(p, report) {
  const name = String(p.name ?? '')
  const key = Object.hasOwn(iconAliases, name) ? iconAliases[name] :
    name.replace(/(^|[-_ ])(\w)/g, (_, sep, ch) => ch.toUpperCase())
  const el = svg('svg')
  el.setAttribute('viewBox', '0 0 24 24')
  el.setAttribute('stroke', 'currentColor')
  el.setAttribute('fill', 'none')
  el.setAttribute('stroke-width', String(clamp(p.weight, 0.5, 4, 1.8)))
  el.setAttribute('stroke-linecap', 'round')
  el.setAttribute('stroke-linejoin', 'round')
  el.setAttribute('aria-hidden', 'true')
  el.style.width = el.style.height = fontSize(p.size, '18px')
  void import('lucide').then(({ icons }) => {
    if (!el.isConnected) return
    const paths = Object.hasOwn(icons, key) ? icons[key] : icons.CircleHelp
    for (const [type, attrs] of paths) {
      const part = svg(type)
      for (const [name, value] of Object.entries(attrs)) part.setAttribute(name, value)
      el.append(part)
    }
  }).catch(report)
  return el
}

const lettering = new Set(['text', 'tspan'])

// SVG paints an unknown color black, which hides the labels on top of it.
const unknown = { fill: 'var(--dil-soft)', stroke: 'var(--dil-faint)', stopColor: 'var(--dil-soft)' }
function paintColor(type, name, value, dark) {
  return lettering.has(type) ? textColor(value, dark) || 'var(--dil-fg)'
    : color(value, dark) || unknown[name] || ''
}

export function vector(root, prefix, dark, trigger) {
  function draw(node, inherited) {
    if (typeof node === 'string') return document.createTextNode(node)
    const part = svg(node.type)
    const size = Number(node.props.fontSize) || inherited
    if (node.type === 'text') {
      part.dataset.size = String(size)
      // A label set by its baseline keeps its optical center as the type scales.
      if (!node.props.dominantBaseline && !/rotate|matrix/.test(node.props.transform)) {
        part.style.translate = `0 calc(${-0.35 * size}px * (1 - var(--type-fit, 1)))`
      }
    }
    for (const [name, original] of Object.entries(node.props)) {
      if (name === 'onClick' || name === 'onHover') {
        if (name === 'onClick') {
          part.style.cursor = 'pointer'
          part.onclick = () => trigger(original)
        } else {
          part.onpointerenter = () => trigger(original, true)
          part.onpointerleave = () => trigger(original, false)
        }
        continue
      }
      if (original == null || name === 'xmlns') continue
      // Accept JSX sizing on the drawing without forwarding arbitrary CSS.
      if (name === 'style') {
        part.style.width = pixels(original.width)
        part.style.height = pixels(original.height)
        continue
      }
      let v = original
      if (name === 'id') v = prefix + v
      if (name === 'size') {
        part.setAttribute('width', pixels(v))
        part.setAttribute('height', pixels(v))
        continue
      }
      if (paintAttributes.has(name)) {
        const ref = typeof v === 'string' && /^url\(#([\w-]+)\)$/.exec(v)
        v = ref ? 'url(#' + prefix + ref[1] + ')' : name === 'filter' ? 'none' : paintColor(node.type, name, v, dark)
      }
      if (!['number', 'string'].includes(typeof v)) continue
      if (name === 'fontSize' && Number(v)) {
        part.style.fontSize = `calc(${Number(v)}px * var(--type-fit, 1))`
        continue
      }
      part.setAttribute(svgAttribute(name), String(v))
    }
    for (const child of node.children) part.append(draw(child, size))
    return part
  }
  const output = draw(root, 14)
  output.setAttribute('role', output.querySelector('[role=button]') ? 'group' : 'img')
  return output
}

// Hover and focus belong to a specific SVG node. Update its attributes in
// place when a handler changes the size or color of the same mark.
export function patchVector(container, drawing) {
  function merge(old, fresh) {
    if (old.nodeName !== fresh.nodeName) { old.replaceWith(fresh); return }
    if (old.nodeType === Node.TEXT_NODE) {
      if (old.data !== fresh.data) old.data = fresh.data
      return
    }
    for (const name of old.getAttributeNames()) if (!fresh.hasAttribute(name)) old.removeAttribute(name)
    for (const attr of fresh.attributes) {
      if (old.getAttribute(attr.name) !== attr.value) old.setAttribute(attr.name, attr.value)
    }
    old.onclick = fresh.onclick
    old.onpointerenter = fresh.onpointerenter
    old.onpointerleave = fresh.onpointerleave
    const children = [...fresh.childNodes]
    children.forEach((node, i) => {
      if (old.childNodes[i]) merge(old.childNodes[i], node)
      else old.append(node)
    })
    while (old.childNodes.length > children.length) old.lastChild.remove()
  }
  if (container.firstElementChild?.localName === 'svg') merge(container.firstElementChild, drawing)
  else container.prepend(drawing)
}

// Only adjust plain, centered labels in box-and-arrow diagrams. Work in
// screen pixels so the measurements include the actual font and SVG zoom.
export function fitDiagramLabels(svg) {
  const arrows = svg.querySelectorAll('line[marker-end], line[marker-start]')
  if (!arrows.length || !svg.querySelector('text[text-anchor="middle"]') || !svg.querySelector('rect')) return
  // A resize can make a previous adjustment unnecessary. Preserve authored lengths.
  for (const text of svg.querySelectorAll('text')) {
    if (text.style.transform) text.style.transform = ''
    if (text.hasAttribute('data-fitted')) {
      text.removeAttribute('data-fitted')
      text.removeAttribute('textLength')
      text.removeAttribute('lengthAdjust')
    }
  }
  const frame = svg.getBoundingClientRect()
  const bounds = new Map()
  const boxes = []
  for (const shape of svg.querySelectorAll('text,rect,line,path,circle,ellipse,polyline,polygon')) {
    if (shape.closest('defs,marker,clipPath')) continue
    const rect = shape.getBoundingClientRect()
    bounds.set(shape, rect)
    if (shape.localName === 'rect') boxes.push(rect)
  }
  const links = []
  const nodes = new Set()
  for (const arrow of arrows) {
    const line = bounds.get(arrow)
    if (!line?.width || line.height) continue
    // Allow a small gap for the arrowhead at either end.
    const left = boxes.find(b => b.top < line.y && line.y < b.bottom && Math.abs(b.right - line.left) < 8)
    const right = boxes.find(b => b.top < line.y && line.y < b.bottom && Math.abs(b.left - line.right) < 8)
    if (!left || !right || left.right >= right.left) continue
    links.push({ line, left, right })
    nodes.add(left)
    nodes.add(right)
  }
  if (!links.length) return

  const connected = [...nodes]
  const captions = []
  const crowded = new Set()
  const titles = []
  for (const [text, r] of bounds) {
    if (text.localName !== 'text' || text.childElementCount || text.closest('[clip-path]')) continue
    if (!text.matches('[text-anchor="middle"]:not([transform],[rotate],[textLength],[lengthAdjust])')) continue
    const matrix = text.getScreenCTM()
    if (!r.width || !matrix || matrix.b || matrix.c || matrix.a <= 0 || matrix.d <= 0) continue
    const x = r.x + r.width / 2, y = r.y + r.height / 2
    const box = connected.find(b => b.top < y && y < b.bottom && Math.abs(x - b.x - b.width / 2) < 2)
    if (box) {
      // Keep the font height and center. Avoid squeezing a long sentence into a tiny node.
      const width = box.width - 6
      if (width < r.width && width >= 0.7 * r.width) titles.push([text, width / matrix.a])
      continue
    }
    const link = links.find(({ line, left, right }) =>
      Math.abs(x - line.x - line.width / 2) < Math.min(line.width / 4, r.height / 2) &&
      Math.abs(y - line.y) < r.height * 2 && Math.max(left.top, right.top) < y && y < Math.min(left.bottom, right.bottom))
    if (!link) continue
    const { left, right, line } = link
    const row = Math.round(y)
    if (r.left < left.right + 2 || r.right > right.left - 2) crowded.add(row)
    const top = y <= line.y ? Math.min(left.top, right.top) - r.height - 3 : Math.max(left.bottom, right.bottom) + 3
    captions.push({ text, r, row, top, scale: matrix.d })
  }

  // Move captions together on their original side of the arrow. Reserve each
  // destination before placing the next one, and leave occupied space alone.
  const occupied = [...bounds.values()]
  for (const { text, r, row, top, scale } of captions) {
    if (!crowded.has(row) || top < frame.top || top + r.height > frame.bottom) continue
    if (occupied.some(b => b !== r && b.left < r.right + 2 && b.right > r.left - 2 &&
      b.top < top + r.height + 2 && b.bottom > top - 2)) continue
    text.style.transform = `translateY(${(top - r.top) / scale}px)`
    r.y = top
  }
  for (const [text, width] of titles) {
    text.setAttribute('data-fitted', '')
    text.setAttribute('lengthAdjust', 'spacingAndGlyphs')
    text.setAttribute('textLength', String(width))
  }
}

function tone(value, dark, index) {
  return color(value, dark, `var(--viz-series-${index % 8 + 1})`)
}

export function bars(el, props, dark) {
  el.style.height = pixels(props.height, '22px')
  el.replaceChildren()
  const data = Array.isArray(props.data) ? props.data : []
  data.slice(0, 1024).forEach((item, i) => {
    const bar = document.createElement('span')
    bar.style.flex = String(clamp(item?.weight ?? item?.value, 0, 1e12, 0)) + ' 1 0%'
    bar.style.backgroundColor = tone(item?.fill ?? item?.color, dark, i)
    bar.title = [item?.label, item?.value].filter(v => v != null).join(' · ')
    el.append(bar)
  })
}
