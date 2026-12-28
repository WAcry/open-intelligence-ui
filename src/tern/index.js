import { span, ui } from '@stencil-hq/tern'
import { createSession } from '../core/index.js'
import { formatValue } from '../core/fields.js'
import { serializeSvg } from '../graphics/svg.js'

function text(node) {
  return typeof node === 'string' ? node : node.children.map(text).join('')
}

// Return a native node. An existing TSP app can include it in its own surface.
export function createTernView({ terminal, dispatch, onDraft }) {
  const actions = new Map()
  function render(node, path) {
    if (typeof node === 'string') return ui.text(node)
    const { type, props: p, children, localKey: key } = node
    const label = p.label ?? p.ariaLabel ?? p['aria-label']
    const value = p.value ?? p.defaultValue
    const items = () => children.map((child, i) =>
      render(child, path + '/' + JSON.stringify([child.type, child.localKey ?? i])))

    // The SDK can queue several handlers from one PTY read. Each dispatch
    // replaces the previous frame's handles, including pending drafts.
    function bind(fn) {
      if (p.disabled) return
      actions.set(path, fn)
      return event => actions.get(path)?.(event)
    }

    function input() {
      return {
        key, label, disabled: p.disabled || !p.onChange,
        onChange: p.onChange && bind(event => dispatch(p.onChange, event.value)),
      }
    }
    switch (type) {
      case 'card': return ui.card({ key }, ui.col({ gap: 'md' }, items()))
      case 'grid': case 'row': return ui.row({ key, wrap: true, gap: 'lg' }, items())
      case 'title': return ui.text({ key }, span(text(node), 'title'))
      case 'caption': return ui.text({ key }, span(text(node), 'muted'))
      case 'metric':
        return ui.col({ key, gap: 'xs' },
          ui.text(label ?? '', '  ', span(formatValue(p, value), 'strong num')),
          p.note && ui.text(span(p.note, 'muted')))
      case 'bar':
        return ui.meter({ key, label, total: formatValue(p, value), value: p.max > 0 ? value / p.max : 0 })
      case 'chart': {
        const data = p.data ?? []
        const x = typeof p.xAxis === 'string' ? p.xAxis : p.xAxis?.dataKey ?? 'label'
        const series = p.series?.length ? p.series : [{ dataKey: 'value' }]
        return ui.chart({
          key, kind: series[0].type === 'bar' ? 'bars' : 'line', min: p.yAxis?.min, max: p.yAxis?.max,
          labels: data.map((row, i) => String(row[x] ?? i + 1)),
          series: series.map(s => ({
            label: s.label ?? s.dataKey,
            values: data.map(row => typeof row === 'number' ? row : row[s.dataKey] ?? null),
          })),
        })
      }
      case 'svg': {
        const alt = label ?? 'Diagram'
        const bytes = Buffer.from(serializeSvg(node, terminal.caps.dark ? 'dark' : 'light'))
        if (bytes.length > 256 * 1024) return ui.text({ key }, alt)
        return ui.image({ key, w: 620, blob: terminal.blob(bytes, 'image/svg+xml'), alt })
      }
      case 'slider':
        return ui.slider({ ...input(), min: p.min, max: p.max, step: p.step ?? 1, value,
          unit: String(p.suffix ?? p.unit ?? '').trim() })
      case 'checkbox':
        return ui.switch({ ...input(), on: p.checked ?? p.defaultChecked, label: label ?? text(node) })
      case 'button':
        return ui.button({ key, text: text(node) || label, disabled: p.disabled || !p.onClick,
          onClick: p.onClick && bind(() => dispatch(p.onClick)) })
      case 'follow-up':
        if (!onDraft || !p.prompt) return null
        return ui.button({ key, text: text(node) || label || 'Follow up', disabled: p.disabled,
          onClick: bind(() => onDraft({ title: p.title || 'Ask a follow-up', text: p.prompt })) })
      default:
        return children.length ? ui.col({ key }, items()) : ui.text(label ?? '[' + type + ']')
    }
  }
  return tree => {
    actions.clear()
    return render(tree, '')
  }
}

export async function showVisual(terminal, source) {
  const environment = () => ({ theme: terminal.caps.dark ? 'dark' : 'light' })
  const session = createSession(source, environment())
  let surface
  try {
    surface = terminal.open({ mode: 'screen', font: 'sans', title: 'Open Intelligence UI' })
    const view = createTernView({
      terminal,
      dispatch: (handle, value) => draw(session.dispatch(handle, value)),
      onDraft: ({ text }) => draw(session.snapshot(), text),
    })
    function draw(frame, draft) {
      surface.render(ui.col({ gap: 'md', max: { w: '84ch' } },
        view(frame.tree),
        draft && ui.card({ head: 'Draft preview' }, ui.text(draft)),
        ui.text(span('Esc to close', 'muted'))))
    }
    draw(session.snapshot())
    for await (const input of terminal) {
      if (surface.closed) break
      if (input.type === 'event' && input.event.ev === 'theme') draw(session.refresh(environment()))
      if (input.type === 'key') {
        const { name, ctrl } = input.key
        if (name === 'escape' || (ctrl && name === 'c')) break
      }
    }
  } finally {
    session.dispose()
    await surface?.close({ keep: false })
  }
}
