import { createSession } from '../core/index.js'
import { formatValue, optionData } from '../core/fields.js'
import { chart, layout, plain } from './layout.js'

function content(node) {
  if (!node) return ''
  if (typeof node === 'string') return node
  const { props: p, children, type } = node
  if (type === 'metric' || type === 'bar') return formatValue(p, p.value)
  if (type === 'svg') {
    const description = children.find(n => n.type === 'desc') ?? children.find(n => n.type === 'title')
    return p.ariaLabel || p['aria-label'] || content(description) || '[Diagram]'
  }
  if (type === 'image') return p.alt || p.ariaLabel || '[Image]'
  return children.map(content).join('') || p.label || p.ariaLabel || p['aria-label'] || ''
}

function sliderStep(p, direction) {
  const min = Number(p.min ?? 0), max = Number(p.max ?? 100)
  const step = Number(p.step) > 0 ? Number(p.step) : 1
  // Snap to the next tick even if the initial controlled value is between ticks.
  const ticks = value => Number(((value - min) / step).toPrecision(14))
  const offset = ticks(p.value ?? p.defaultValue ?? min)
  const next = direction > 0 ? Math.floor(offset) + 1 : Math.ceil(offset) - 1
  const tick = Math.max(0, Math.min(Math.floor(ticks(max)), next))
  return Number((min + tick * step).toPrecision(14))
}

function project(tree, dispatch, onDraft) {
  const rows = []
  function visit(node, path) {
    if (typeof node === 'string') return rows.push({ text: node })
    const { type, props: p, children } = node
    const label = p.label ?? p.ariaLabel ?? p['aria-label']
    const value = p.value ?? p.defaultValue
    function control(text, action, fraction) {
      rows.push({ path, text, fraction, action: p.disabled || p.loading ? undefined : action })
    }
    switch (type) {
      case 'slider': {
        const min = p.min ?? 0, max = p.max ?? 100
        const shown = formatValue(p, value ?? min)
        control([label, shown].filter(Boolean).join('  '),
          p.onChange && { adjust: dir => dispatch(p.onChange, sliderStep(p, dir)) },
          ((value ?? min) - min) / (max - min))
        return
      }
      case 'select': case 'segmented-control': case 'radio-group': {
        const options = optionData(p.options ?? children.filter(n => n.type === 'radio')
          .map(n => ({ ...n.props, label: content(n) })))
        const index = options.findIndex(opt => opt.value === value)
        const shown = options[index]?.label ?? p.placeholder ?? value ?? '–'
        control([label, '‹ ' + shown + ' ›'].filter(Boolean).join('  '), p.onChange && options.some(o => !o.disabled) && {
          adjust(dir) {
            let next = index < 0 && dir < 0 ? options.length : index
            do { next += dir } while (options[next]?.disabled)
            if (options[next]) dispatch(p.onChange, options[next].value)
          },
        })
        return
      }
      case 'checkbox': {
        const checked = p.checked ?? p.defaultChecked ?? false
        control((checked ? '[x] ' : '[ ] ') + content(node),
          p.onChange && { activate: () => dispatch(p.onChange, !checked) })
        return
      }
      case 'button': case 'pressable': case 'link':
        control('[ ' + content(node) + ' ]', p.onClick && { activate: () => dispatch(p.onClick) })
        return
      case 'follow-up': {
        if (!onDraft || !p.prompt) return
        const title = plain(p.title || 'Ask a follow-up')
        control('[ ' + (content(node) || title) + ' ]', {
          activate: () => onDraft({ title, text: plain(p.prompt) }),
        })
        return
      }
      case 'metric': case 'bar':
        rows.push({ text: [label, formatValue(p, value), p.note].filter(Boolean).join('  '),
          fraction: type === 'bar' && p.max > 0 ? value / p.max : undefined })
        return
      case 'chart': case 'pie-chart': case 'segmented-bar-chart':
        rows.push(...chart(p))
        return
      case 'table': {
        const entries = children.flatMap(n => n.type === 'table-section' ? n.children : [n])
        rows.push({ table: entries.filter(n => n.type === 'table-row').map(n => n.children.map(content)) })
        return
      }
      case 'input': case 'textarea': case 'date-picker': case 'chip-input':
        rows.push({ text: [label, value ?? p.placeholder].filter(v => v != null).join('  ') })
        return
      case 'math':
        rows.push({ text: p.value ?? content(node) })
        return
      case 'title': case 'text': case 'label': case 'caption': case 'badge':
      case 'svg': case 'image': case 'markdown': case 'text-only-markdown':
        rows.push({ text: content(node) })
        return
      case 'divider':
        rows.push({ text: '────────────────' })
        return
    }

    // Paths use sibling-local identity. Neither the numeric traversal key nor
    // the VM's callback handle is stable across state changes.
    children.forEach((child, index) => visit(child, path + '/' + JSON.stringify([child.type, child.localKey ?? index])))
  }
  visit(tree, '')
  return rows
}

export function createTerminal(source, { onDraft, theme = 'light' } = {}) {
  const session = createSession(source, { theme })
  let rows, controls, focus
  function update({ tree }) {
    rows = project(tree, dispatch, onDraft)
    controls = rows.filter(row => row.action)
    focus = controls.find(row => row.path === focus?.path) ?? controls[0]
  }
  function dispatch(handle, value) {
    update(session.dispatch(handle, value))
  }
  update(session.snapshot())

  return {
    snapshot: session.snapshot,
    render(columns) { return layout(rows, columns, focus) },
    input(key) {
      if (!focus) return false
      const { adjust, activate } = focus.action
      if (key === 'tab' || key === 'down' || key === 'shift-tab' || key === 'up') {
        const delta = key === 'tab' || key === 'down' ? 1 : -1
        focus = controls[(controls.indexOf(focus) + delta + controls.length) % controls.length]
      } else if (adjust && (key === 'left' || key === 'right')) {
        adjust(key === 'right' ? 1 : -1)
      } else if (activate && (key === 'enter' || key === 'space')) {
        activate()
      } else return false
      return true
    },
    dispose() {
      session.dispose()
      rows = controls = []
      focus = undefined
    },
  }
}
