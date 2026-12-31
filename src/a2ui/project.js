import { chartRows, content, formatValue, optionData, tableRows } from '../core/fields.js'
import { serializeSvg } from '../graphics/svg.js'
import { chartSvg } from '../graphics/chart.js'
import { textSnapshot } from '../terminal/index.js'

const binding = path => ({ '@path': path })
const fields = new Set(['slider', 'checkbox', 'select', 'segmented-control', 'radio-group', 'input', 'textarea', 'date-picker'])

// A2UI gives each component a surface-wide identifier. DIL keys are local to
// siblings. Keep identity across a rerender, including repeated keyed groups.
export function project(tree, options, previous) {
  const components = [], inputs = {}, values = {}
  const actions = new Map(), controls = new Map(), ids = new Map()
  let serial = previous?.serial ?? 0

  function add(id, component, props) {
    components.push({ id, component, ...props })
    return id
  }

  function value(id, v) {
    values[id] = v
    return binding('/values/' + id)
  }

  function text(id, message, variant = 'body') {
    return add(id, 'Text', { text: value(id, String(message)), variant })
  }

  function image(id, svg, description) {
    return add(id, 'Image', {
      description: value(id + 'Alt', description), fit: 'contain',
      url: value(id, 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)),
    })
  }

  // A text widget may collapse whitespace. Use one native template for all
  // rows, and label each value when a wide table needs to stack vertically.
  function table(id, { headers, cells }) {
    const columns = Math.max(headers.length, ...cells.map(row => row.length))
    const stacked = columns > 3
    const labels = Array.from({ length: columns }, (_, i) => String(headers[i] ?? ''))
    const children = []
    if (!stacked && headers.length) {
      const heading = labels.map((s, i) => add(id + 'H' + i, 'Text', {
        text: value(id + 'H' + i, s), variant: 'caption', weight: 1,
      }))
      children.push(add(id + 'Head', 'Row', { children: heading }))
    }
    const fields = labels.map((_, i) => add(id + 'Field' + i, 'Text', {
      text: binding('v' + i), ...(!stacked && { weight: 1 }),
    }))
    const template = add(id + 'Row', stacked ? 'Column' : 'Row', { children: fields })
    values[id] = cells.map(row => Object.fromEntries(labels.map((s, i) => [
      'v' + i, (stacked && s ? s + ' · ' : '') + String(row[i] ?? '–'),
    ])))
    children.push(add(id + 'Rows', 'Column', { children: { componentId: template, path: '/values/' + id } }))
    return add(id, 'Column', { children })
  }

  function button(id, label, name, callback) {
    actions.set(id, { name, callback })
    return add(id, 'Button', {
      child: text(id + 'Label', label),
      variant: name === 'update' ? 'primary' : 'default',
      action: { event: { name, context: { inputs: binding('/inputs') } } },
    })
  }

  function control(id, node, label, initial) {
    const { props: p, type, children } = node
    function field(component, v, props, read) {
      inputs[id] = v
      controls.set(id, { handle: p.onChange, read })
      return add(id, component, { label, ...props, value: binding('/inputs/' + id) })
    }
    if (!p.onChange || p.disabled) return text(id, textSnapshot(node))
    switch (type) {
      case 'slider': {
        const min = Number(p.min ?? 0)
        const step = p.step > 0 ? Number(p.step) : 1
        const steps = Math.floor(Number(((Number(p.max ?? 100) - min) / step).toPrecision(14)))
        if (!Number.isSafeInteger(steps) || steps < 1) return text(id, textSnapshot(node))
        const max = Number((min + steps * step).toPrecision(14))
        const unit = String(p.unit ?? p.suffix ?? p.prefix ?? '').trim()
        return field('Slider', Number(initial ?? min), { min, max, steps, label: unit ? label + ' (' + unit + ')' : label },
          v => typeof v === 'number' && v >= min && v <= max ? v : undefined)
      }
      case 'checkbox':
        return field('CheckBox', !!(p.checked ?? p.defaultChecked), { label: content(node) },
          v => typeof v === 'boolean' ? v : undefined)
      case 'select': case 'radio-group': case 'segmented-control': {
        const choices = optionData(p.options ?? children.filter(n => n.type === 'radio')
          .map(n => ({ ...n.props, label: content(n) })))
        const options = choices.flatMap((o, i) => o.disabled ? [] : [{ label: o.label, value: String(i) }])
        const selected = choices.findIndex(o => o.value === initial)
        if (!options.length || choices[selected]?.disabled) return text(id, textSnapshot(node))
        return field('ChoicePicker', selected < 0 ? [] : [String(selected)], {
          variant: 'mutuallyExclusive', displayStyle: type === 'radio-group' ? 'checkbox' : 'chips', options,
        }, v => Array.isArray(v) && v.length === 1 && options.some(o => o.value === v[0])
          ? choices[Number(v[0])].value : undefined)
      }
      default: {
        const date = type === 'date-picker'
        const time = type === 'input' && p.inputType === 'time'
        const variant = type === 'textarea' ? 'longText' : p.inputType === 'number' ? 'number' : 'shortText'
        const props = date || time
          ? { enableDate: date, enableTime: time, ...(p.min && { min: p.min }), ...(p.max && { max: p.max }) }
          : { variant, placeholder: String(p.placeholder ?? '') }
        return field(date || time ? 'DateTimeInput' : 'TextField', String(initial ?? ''), props,
          v => typeof v === 'string' ? v : undefined)
      }
    }
  }

  function visit(node, id) {
    if (typeof node === 'string') return text(id, node)
    const { type, props: p, children } = node
    const label = String(p.label ?? p.ariaLabel ?? p['aria-label'] ?? '')
    const initial = p.value ?? p.defaultValue
    if (fields.has(type)) return control(id, node, label, initial)
    switch (type) {
      case 'button': case 'pressable': case 'link':
        return p.onClick && !p.disabled && !p.loading
          ? button(id, content(node), 'press', p.onClick) : text(id, content(node))
      case 'follow-up': {
        if (!options.onDraft || !p.prompt || p.disabled) return
        const title = p.title || 'Ask a follow-up'
        return button(id, content(node) || title, 'draft', { title, text: String(p.prompt) })
      }
      case 'caption': return text(id, content(node), 'caption')
      case 'text': case 'title': case 'label': case 'badge': case 'markdown': case 'text-only-markdown':
        return text(id, content(node))
      case 'metric': case 'bar': {
        const shown = formatValue(p, initial)
        const parts = [text(id + 'Value', [label, shown].filter(Boolean).join(' · '))]
        if (type === 'bar' && options.images && p.max > 0 && Number.isFinite(initial)) {
          const width = Math.max(0, Math.min(320, 320 * initial / p.max))
          const rect = (width, fill) => ({ type: 'rect', props: { width, height: 6, rx: 3, fill }, children: [] })
          const svg = { type: 'svg', props: { viewBox: '0 0 320 6' },
            children: [rect(320, 'surface-secondary'), rect(width, p.color ?? 'accent')] }
          parts.push(image(id + 'Bar', serializeSvg(svg, options.theme), label + ' ' + shown))
        }
        if (p.note) parts.push(text(id + 'Note', p.note, 'caption'))
        return add(id, 'Column', { children: parts })
      }
      case 'svg':
        if (!options.images) return text(id, content(node), 'caption')
        return image(id, serializeSvg(node, options.theme), content(node))
      case 'divider': return add(id, 'Divider')
      case 'chart': {
        const rows = chartRows(p)
        const plot = options.images && chartSvg(p, options.theme, rows)
        if (!plot) return table(id, rows)
        return add(id, 'Tabs', { tabs: [
          { title: 'Chart', child: image(id + 'Plot', plot.svg, plot.description) },
          { title: 'Values', child: table(id + 'Data', rows) },
        ] })
      }
      case 'pie-chart': case 'segmented-bar-chart': return table(id, chartRows(p))
      case 'table': return table(id, tableRows(children))
      case 'image':
        if (options.images && typeof p.src === 'string') {
          return add(id, 'Image', { url: value(id, p.src), description: value(id + 'Alt', content(node)), fit: 'contain' })
        }
        return text(id, content(node), 'caption')
      case 'math': case 'chip-input':
        return text(id, textSnapshot(node, 48))
    }

    const childrenIds = []
    const counts = new Map()
    children.forEach(child => {
      const key = JSON.stringify([id, child.type, child.localKey])
      const occurrence = counts.get(key) ?? 0
      counts.set(key, occurrence + 1)
      const path = key + occurrence
      const childId = previous?.ids.get(path) ?? 'c' + ++serial
      ids.set(path, childId)
      const rendered = visit(child, childId)
      if (rendered) childrenIds.push(rendered)
    })
    // Basic Catalog fields write to the data model. Only a button emits a
    // portable action. A local renderer can subscribe directly for live edits.
    if (id === 'root' && controls.size && !options.live) {
      childrenIds.push(button('apply', 'Update', 'update'))
    }
    if (type === 'card') {
      const child = add(id + 'Body', 'Column', { children: childrenIds, align: 'stretch' })
      return add(id, 'Card', { child })
    }
    return add(id, type === 'row' ? 'Row' : 'Column', { children: childrenIds })
  }

  visit(tree, 'root')
  return { components, inputs, values, actions, controls, ids, serial }
}
