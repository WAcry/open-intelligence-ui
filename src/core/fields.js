export function formatValue(props, value) {
  // Four digits can be a year. Longer numbers need separators to read.
  const shown = typeof value === 'number' && Math.abs(value) >= 10000
    ? value.toLocaleString('en-US', { maximumFractionDigits: 20 }) : value
  return String(props.valueLabel ?? `${props.prefix ?? ''}${shown ?? ''}${props.suffix ?? props.unit ?? ''}`)
}

export const isRecord = value => value != null && typeof value === 'object' && !Array.isArray(value)

export function optionData(options) {
  if (!Array.isArray(options)) return []
  return options.map(v => isRecord(v)
    ? { value: v.value ?? v.id ?? v.label, label: String(v.label ?? v.value ?? v.id ?? ''), disabled: !!v.disabled }
    : { value: v, label: String(v), disabled: false })
}

export function content(node) {
  if (!node) return ''
  if (typeof node === 'string') return node
  const { props: p, children, type } = node
  if (type === 'metric' || type === 'bar') return formatValue(p, p.value)
  if (type === 'svg') {
    const description = children.find(n => n.type === 'desc') ?? children.find(n => n.type === 'title')
    const alt = p.ariaLabel || p['aria-label'] || content(description)
    if (alt) return alt
    // Preserve visible labels from a diagram that has no authored description.
    const labels = new Set()
    function collect(part) {
      if (labels.size > 12) return
      if (part.type === 'text') labels.add(content(part))
      if (part.type === 'g') part.children.forEach(collect)
    }
    children.forEach(collect)
    if (!labels.size) return '[Diagram]'
    return [...labels].slice(0, 12).join(' · ') + (labels.size > 12 ? ' …' : '')
  }
  if (type === 'image') return p.alt || p.ariaLabel || p['aria-label'] || '[Image]'
  return children.map(content).join('') || p.label || p.ariaLabel || p['aria-label'] || ''
}

export function chartRows(p) {
  const data = Array.isArray(p.data) ? p.data.slice(0, 4096) : []
  const series = Array.isArray(p.series) && p.series.length ? p.series.slice(0, 16) : [{ dataKey: 'value' }]
  const x = typeof p.xAxis === 'string' ? p.xAxis : p.xAxis?.dataKey ?? 'label'
  const headers = [x, ...series.map(s => s?.label ?? s?.dataKey ?? 'value')]
  const cells = data.map((item, i) => [
    item?.[x] ?? item?.label ?? i + 1,
    ...series.map(s => typeof item === 'number' ? item : item?.[s?.dataKey ?? 'value'] ?? '–'),
  ])
  return { headers, cells }
}

export function tableRows(children) {
  const entries = children.flatMap(n => n.type === 'table-section' ? n.children : [n])
  const rows = entries.filter(n => n.type === 'table-row')
  const cells = rows.map(row => row.children.map(content))
  const first = rows[0]
  const header = first && (first.props.header || first.children.every(c => c.props?.header) ||
    children.some(n => n.type === 'table-section' && n.props.header && n.children.includes(first)))
  const headers = header && cells.length > 1 ? cells.shift() : []
  return { headers, cells }
}
