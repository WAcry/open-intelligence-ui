import { plot, overlay } from './plot.js'
import { modal, swipe, bindReveals } from './auxiliary.js'
import { control } from './controls.js'
import { formatValue } from '../core/fields.js'
import { applyStyle, clamp, color, pixels, textColor } from './style.js'
import { bars, fitDiagramLabels, icon, vector, patchVector } from './graphics.js'
import { formula, richText } from './markdown.js'

const tags = {
  text: 'span', bold: 'strong', italic: 'em', underline: 'u', strikethrough: 'del', code: 'code',
  label: 'span', badge: 'span', caption: 'span', link: 'span', math: 'span', icon: 'span', svg: 'span',
  blockquote: 'blockquote', divider: 'hr', image: 'img', input: 'input', textarea: 'textarea', button: 'button', 'follow-up': 'button',
  slider: 'label', 'date-picker': 'input', checkbox: 'label', radio: 'label', select: 'select', form: 'form',
  table: 'table', 'table-section': 'tbody', 'table-row': 'tr', 'table-cell': 'td',
  list: 'ul', 'list-item': 'li', popover: 'details', 'popover-trigger': 'summary', tooltip: 'span',
  'native-menu': 'span', 'full-height-popover': 'details', 'host-modal': 'dialog', 'citation-pill': 'span', 'pulse-indicator': 'span', 'loading-indicator': 'span',
}
const animations = new Set(['transition', 'animate', 'animate-group'])
const labeledFields = new Set(['select', 'input', 'textarea', 'date-picker', 'chip-input', 'segmented-control'])
// Parents that lay out their children from top to bottom.
const columns = new Set(['card', 'col', 'box', 'grid-item', 'flow-item', 'carousel-item', 'form', 'popover-content', 'host-modal'])
// Labels in a drawing settle at this size in CSS pixels, whatever its viewBox.
const DRAWING_LABEL = 12.5
let serial = 0

function empty(entry) {
  entry.cleanup?.()
  entry.cleanup = null
  for (const child of entry.children) empty(child)
}

function textContent(node) {
  return typeof node === 'string' ? node : node.children.map(textContent).join('')
}

function attr(el, name, value) {
  if (value == null || value === '') el.removeAttribute(name)
  else el.setAttribute(name, String(value))
}

function data(el, key, value) {
  if (value != null) el.dataset[key] = String(value)
  else delete el.dataset[key]
}

function create(type, node) {
  if (type === '#text') return { type, el: document.createTextNode(node), children: [] }
  const tag = type === 'list' && node.props.marker === 'decimal' ? 'ol' :
    type === 'table-cell' && node.props.header ? 'th' : tags[type] ?? 'div'
  const el = document.createElement(tag)
  el.dataset.dil = type
  // The wrapper keeps a field and its caption in one grid cell. A label
  // can change or disappear without replacing the focused control.
  if (labeledFields.has(type)) {
    const wrapper = document.createElement('div')
    wrapper.className = 'dil-field'
    const label = document.createElement(type === 'segmented-control' ? 'span' : 'label')
    wrapper.append(label, el)
    return { el: wrapper, field: el, label, type, children: [], slot: el }
  }
  return { el, type, children: [], slot: el }
}

// Measures share a grid for alignment. The grid is only layout, so inserting
// a row or splitting a group must not change a slider's key or its DOM node.
function measureGroup(type) {
  const el = document.createElement('div')
  const slot = document.createElement('div')
  el.dataset.dil = 'measures'
  el.append(slot)
  return { el, slot, type }
}

function isPlain(p) {
  return !p.label && p.valueLabel == null && !p.unit && !p.prefix && !p.suffix
}

// Reduce the unit next to a figure so the number carries the emphasis.
function quantity(el, text) {
  const [, number, unit] = /^([^\d]*\d[\d.,\s]*\d|[^\d]*\d)(\s*[^\d\s.,%°℃℉×][^\d]*)$/.exec(text) ?? [null, text, '']
  el.textContent = number
  if (!unit) return
  const small = document.createElement('small')
  small.textContent = unit
  el.append(small)
}

// Models draw in small coordinate systems, so a 10-unit label can grow to 24px
// in a wide chat or shrink to 7px in a narrow pane. Scale type separately from
// the drawing. Labels keep their relative sizes and stay near the interface
// text. Display type never drops below its authored size.
function fitLabels(el) {
  let label = Infinity, scale = 1
  for (const text of el.querySelectorAll('text')) {
    const matrix = text.getScreenCTM()
    const zoom = matrix ? Math.hypot(matrix.a, matrix.b) : 0
    if (zoom && text.dataset.size * zoom < label) {
      label = text.dataset.size * zoom
      scale = zoom
    }
  }
  const fit = DRAWING_LABEL / label
  el.style.setProperty('--type-fit', String(label > DRAWING_LABEL ? Math.min(1, Math.max(fit, 1 / scale)) : Math.min(1.15, fit)))
  if (label < Infinity) fitDiagramLabels(el.firstElementChild)
}

function showAnimation(el, spec, initial) {
  if (!el.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const frame = (v, opacity) => ({
    opacity: clamp(v?.opacity, 0, 1, opacity),
    transform: 'translate(' + clamp(v?.translateX, -500, 500, 0) + 'px,' +
      clamp(v?.translateY, -500, 500, 0) + 'px) scale(' + clamp(v?.scale, 0, 3, 1) + ')',
  })
  el.animate([frame(initial, 0), frame(spec, 1)], {
    duration: clamp(spec?.duration, 0, 3000, 200), delay: clamp(spec?.delay, 0, 2000, 0), easing: 'ease-out',
  })
}

function carousel(entry, p, fire) {
  const el = entry.el
  if (!entry.ready) {
    const makeButton = (label, text) => {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.setAttribute('aria-label', label)
      btn.textContent = text
      return btn
    }
    entry.prev = makeButton('Previous', '‹')
    entry.next = makeButton('Next', '›')
    entry.slot = document.createElement('div')
    el.append(entry.prev, entry.slot, entry.next)
    entry.cleanup = () => clearTimeout(entry.scrollTimer)
  }
  const track = entry.slot
  track.style.gap = clamp(p.gap, 0, 30, 3) * 4 + 'px'
  track.style.setProperty('--visible', String(clamp(p.visibleItems, 1, 10, 1)))
  track.style.scrollSnapType = p.snap === false ? 'none' : 'x mandatory'
  const go = index => {
    const card = track.children[index]
    if (card) track.scrollLeft = card.offsetLeft - (track.firstElementChild?.offsetLeft ?? 0)
  }
  entry.prev.hidden = entry.next.hidden = p.showArrows === false
  entry.prev.onclick = () => go(Math.max(0, (entry.index ?? 0) - 1))
  entry.next.onclick = () => go((entry.index ?? 0) + 1)
  track.onscroll = () => {
    clearTimeout(entry.scrollTimer)
    entry.scrollTimer = setTimeout(() => {
      const start = track.firstElementChild?.offsetLeft ?? 0
      const current = [...track.children].findLastIndex(card => card.offsetLeft - start <= track.scrollLeft + 4)
      if (current >= 0 && entry.index !== current) {
        entry.index = current
        fire(entry.onChange, current)
      }
    }, 90)
  }
  entry.onChange = p.onChange
  entry.after = () => {
    if (p.activeIndex != null && p.activeIndex !== entry.index) {
      entry.index = p.activeIndex
      go(entry.index)
    }
  }
}

function menu(entry, p, fire) {
  if (!entry.ready) {
    entry.slot = document.createElement('span')
    entry.menu = document.createElement('select')
    entry.el.append(entry.slot, entry.menu)
  }
  const choices = Array.isArray(p.actions) ? p.actions : []
  entry.menu.setAttribute('aria-label', p.ariaLabel ?? 'Menu')
  entry.menu.replaceChildren(new Option('⋯', ''), ...choices.map((action, i) =>
    new Option(String(action.label ?? action.title ?? action), String(i))))
  entry.menu.onpointerdown = () => fire(p.onOpen)
  entry.menu.onchange = () => {
    const option = choices[entry.menu.selectedIndex - 1]
    entry.menu.selectedIndex = 0
    if (option != null) fire(p.onSelect, option.id ?? option.value ?? option)
  }
}

function figure(entry, node, dark) {
  const { el } = entry
  const { props: p, type } = node
  if (!entry.ready) {
    entry.label = document.createElement('span')
    entry.value = document.createElement('strong')
    entry.detail = document.createElement('span')
    el.append(entry.label, entry.value, entry.detail)
  }
  entry.label.textContent = String(p.label ?? '')
  if (type === 'metric') {
    quantity(entry.value, formatValue(p, p.value))
    entry.value.style.color = textColor(p.color, dark)
    entry.detail.hidden = !p.note
    entry.detail.textContent = String(p.note ?? '')
  } else {
    entry.value.textContent = formatValue(p, p.value)
    const plain = isPlain(p)
    entry.label.hidden = entry.value.hidden = plain
    attr(entry.detail, 'role', plain ? 'img' : null)
    attr(entry.detail, 'aria-label', plain ? entry.value.textContent : null)
    entry.detail.style.setProperty('--bar-color', color(p.color, dark) || 'var(--dil-accent)')
    const percent = p.max > 0 ? clamp(100 * p.value / p.max, 0, 100, 0) : 0
    entry.detail.style.setProperty('--bar-width', percent + '%')
  }
}

function component(entry, node, env) {
  const { type, props: p } = node
  const el = entry.field ?? entry.el
  entry.content = node.children
  entry.env = env
  entry.after = null
  applyStyle(el, node, env.dark)
  data(el, 'variant', p.variant)
  data(el, 'size', p.size)
  data(el, 'id', p.id)
  data(el, 'pressed', p.ariaPressed)
  attr(el, 'aria-label', p.ariaLabel ?? p['aria-label'])
  attr(el, 'aria-hidden', p.ariaHidden ?? p['aria-hidden'])
  attr(el, 'aria-pressed', p.ariaPressed ?? p['aria-pressed'])
  attr(el, 'aria-expanded', p['aria-expanded'])
  attr(el, 'aria-live', p.ariaLive)
  attr(el, 'role', p.role)
  if (p.onHover && type !== 'plot-surface') {
    el.onpointerenter = () => env.fire(p.onHover, true)
    el.onpointerleave = () => env.fire(p.onHover, false)
  } else el.onpointerenter = el.onpointerleave = null

  if (control(entry, node, env)) {
    if (entry.field) {
      entry.label.textContent = p.label ?? ''
      entry.label.hidden = !p.label
      if (type !== 'segmented-control') {
        const input = type === 'chip-input' ? el.querySelector('input') : el
        entry.label.htmlFor = input.id = env.prefix + 'field-' + node.key
      }
    }
    return
  }
  switch (type) {
    case 'bar': case 'metric':
      figure(entry, node, env.dark)
      return
    case 'plot-surface': plot(entry, node, env); break
    case 'plot-overlay': case 'plot-tooltip': overlay(el, p, env.plotSize); break
    case 'host-modal': modal(entry, p, env.fire); break
    case 'swipe-stack': swipe(entry, p, env.fire); break
    case 'reveal': data(el, 'reveal', p.targetId); break
    case 'bubble': attr(el, 'title', p.title); break
    case 'citation-pill': entry.content = [String(p.label ?? '') + (p.count ? ' · ' + p.count : '')]; break
    case 'svg':
      patchVector(el, vector(node, env.prefix + node.key + '-', env.dark, env.fire))
      if (!entry.cleanup) {
        const observer = new ResizeObserver(() => fitLabels(el))
        observer.observe(el)
        entry.cleanup = () => observer.disconnect()
      }
      fitLabels(el)
      return
    case 'icon':
      el.replaceChildren(icon(p, env.report))
      return
    case 'math':
      formula(el, p.value ?? textContent(node), p.block)
      return
    case 'markdown': case 'text-only-markdown':
      if (node.children.some(child => typeof child !== 'string')) break
      richText(el, textContent(node))
      return
    case 'image':
      el.alt = String(p.alt ?? '')
      el.style.objectFit = p.fit === 'contain' ? 'contain' : 'cover'
      if (typeof p.src === 'string' && p.src !== el.getAttribute('src')) el.src = p.src
      else if (!p.src) el.removeAttribute('src')
      return
    case 'chart': case 'pie-chart': {
      const signature = JSON.stringify([p, env.dark])
      // Resolve percentages against the parent, never against the auto-sized
      // legend plus the canvas itself. Fixed heights reserve the full drawing.
      const height = pixels(p.height ?? p.size, '228px')
      el.style.height = ''
      el.style.minHeight = height
      el.style.setProperty('--chart-basis', height.endsWith('%') ? '0px' : height)
      if (entry.signature !== signature) {
        entry.cleanup?.()
        let cancelled = false
        let destroy
        entry.cleanup = () => { cancelled = true; destroy?.() }
        void import('./chart.js').then(({ chart }) => {
          if (!cancelled) destroy = chart(el, type, p, env.dark, entry.hiddenSeries ??= new Set())
        }).catch(env.report)
        entry.signature = signature
      }
      return
    }
    case 'segmented-bar-chart':
      bars(el, p, env.dark)
      return
    case 'title':
      el.setAttribute('role', 'heading')
      el.setAttribute('aria-level', String(({ '2xl': 1, xl: 2, lg: 3, md: 4, sm: 5, xs: 6 })[p.size] ?? 3))
      break
    case 'text':
      if (p.headingLevel) { el.setAttribute('role', 'heading'); attr(el, 'aria-level', p.headingLevel) }
      if (p.preserveWhitespace) el.dataset.pre = 'true'
      else delete el.dataset.pre
      break
    case 'badge': case 'list-item':
      if (!node.children.length && p.label) entry.content = [String(p.label)]
      if (p.description) entry.content = [...entry.content, { type: 'caption', props: {}, children: [String(p.description)] }]
      break
    case 'list':
      if (p.marker === 'decimal') el.start = p.start ?? 1
      if (['none', 'decimal', 'disc', 'square', 'circle'].includes(p.marker)) el.style.listStyleType = p.marker
      break
    case 'table':
      if (p.columnSizing === 'equal') el.style.tableLayout = 'fixed'
      data(el, 'sticky', p.stickyHeader)
      break
    case 'table-cell':
      el.colSpan = clamp(p.colSpan, 1, 100, 1)
      el.rowSpan = clamp(p.rowSpan, 1, 100, 1)
      break
    case 'table-section': case 'table-row':
      data(el, 'header', p.header)
      break
    case 'carousel':
      carousel(entry, p, env.fire)
      break
    case 'popover': case 'full-height-popover':
      if (typeof p.open === 'boolean') el.open = p.open
      if (p.showOnHover) {
        el.onpointerenter = () => { el.open = true }
        el.onpointerleave = () => { el.open = false }
      }
      break
    case 'popover-content':
      data(el, 'side', p.side)
      data(el, 'align', p.align)
      if (p.showCloseButton) {
        if (!entry.close) {
          entry.close = document.createElement('button')
          entry.close.type = 'button'
          entry.close.title = 'Close'
          entry.close.textContent = '×'
          entry.close.onclick = () => { el.closest('details').open = false }
        }
        entry.after = () => el.append(entry.close)
      } else entry.close?.remove()
      break
    case 'tooltip':
      el.tabIndex = 0
      attr(el, 'data-tooltip', p.content)
      attr(el, 'aria-description', p.content)
      break
    case 'native-menu': menu(entry, p, env.fire); break
    case 'flashcard-flip':
      entry.after = () => {
        entry.children.forEach((c, i) => {
          if (c.el.nodeType === 1) c.el.hidden = i !== (p.flipped ? 1 : 0)
        })
        if (entry.flipped !== p.flipped && !p.reducedMotion) showAnimation(el, {}, { scale: 0.96 })
        entry.flipped = p.flipped
      }
      break
    case 'celebration':
      if (p.trigger && p.trigger !== entry.trigger) showAnimation(el, { duration: 400 }, { scale: 0.8 })
      entry.trigger = p.trigger
      break
    case 'loading':
      el.setAttribute('role', 'status')
      entry.content = [String(p.label ?? '')]
      break
    case 'loading-block':
      attr(el, 'aria-label', p.label)
      break
  }
  const direction = p.direction ?? (columns.has(type) ? 'col' : 'row')
  const children = reconcile(entry.slot, entry.children, entry.content, entry.env, direction.startsWith('col'))
  if (animations.has(type) && (entry.ready || !p.preventInitialTransition)) {
    for (const c of children) if (!entry.children.includes(c) && c.type !== '#text') showAnimation(c.el, p.enter, p.initial)
  }
  entry.children = children
  entry.after?.()
}

function place(parent, el, index) {
  const at = parent.childNodes[index] ?? null
  if (at === el) return
  if (!el.isConnected) {
    parent.insertBefore(el, at)
  } else if (parent.moveBefore) {
    parent.moveBefore(el, at)
  } else {
    const active = el.getRootNode().activeElement
    const focused = el.contains(active) ? active : null
    parent.insertBefore(el, at)
    focused?.focus({ preventScroll: true })
  }
}

function reconcile(parent, old, nodes, env, stacked = true) {
  const available = new Map()
  const unusedGroups = new Set()
  for (const entry of old) {
    // Separate lists of rows can reuse the same keys. Match them in order.
    const matches = available.get(entry.identity)
    if (matches) matches.push(entry)
    else available.set(entry.identity, [entry])
    if (entry.group) unusedGroups.add(entry.group)
  }
  const next = []
  let group, index = 0
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]
    const type = typeof node === 'string' ? '#text' : node.type
    const identity = type + (node.localKey == null ? ':' + i : ':key:' + node.localKey)
    const entry = available.get(identity)?.shift() ?? create(type, node)
    entry.identity = identity
    entry.nodeKey = node.localKey
    if (type === 'slider' || type === 'bar' && !isPlain(node.props)) {
      if (!stacked || group?.type !== type) {
        group = unusedGroups.delete(entry.group) ? entry.group : measureGroup(type)
        group.count = 0
        place(parent, group.el, index++)
      }
      place(group.slot, entry.el, group.count++)
    } else {
      group = null
      place(parent, entry.el, index++)
    }
    entry.group = group
    if (type === '#text') {
      if (entry.el.data !== node) entry.el.data = node
    } else component(entry, node, env)
    entry.ready = true
    next.push(entry)
  }
  for (const matches of available.values()) {
    for (const entry of matches) {
      empty(entry)
      entry.el.remove()
    }
  }
  for (const unused of unusedGroups) unused.el.remove()
  return next
}

export function createRenderer(pane, onInput, onError) {
  const prefix = 'oiui-' + (++serial) + '-'
  let children = []
  let active = true
  const fire = (handle, value) => {
    if (active && handle != null) onInput(handle, value)
  }
  const report = error => {
    if (active) onError(error)
  }
  const follow = hash => {
    for (const el of pane.querySelectorAll('[data-id]')) {
      if ('#' + el.dataset.id === hash) el.scrollIntoView({ block: 'nearest' })
    }
  }
  return {
    draw(tree, dark, onDraft) {
      children = reconcile(pane, children, [tree], { prefix, dark, fire, follow, report, onDraft })
      bindReveals(pane)
    },
    dispose() {
      active = false
      for (const child of children) empty(child)
      pane.replaceChildren()
      bindReveals(pane)
    },
  }
}
