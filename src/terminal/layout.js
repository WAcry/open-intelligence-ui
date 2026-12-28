import width from 'string-width'

const graphemes = new Intl.Segmenter()

// Only the host may emit terminal control sequences. Preserve line breaks in
// prose, then split them before returning the lines to the host.
export function plain(value) {
  return String(value ?? '').replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f]/g, ' ')
}

function wrap(text, columns) {
  const lines = []
  for (const line of plain(text).split('\n')) {
    if (width(line) <= columns) {
      lines.push(line)
      continue
    }
    let current = '', used = 0
    function append(part, size) {
      if (used + size > columns) {
        lines.push(current.trimEnd())
        current = ''
        used = 0
        if (!part.trim()) return
      }
      current += part
      used += size
    }
    for (const [part] of line.matchAll(/ +|[^ ]+/gu)) {
      const size = width(part)
      if (size <= columns) append(part, size)
      else for (const { segment } of graphemes.segment(part)) {
        const cells = width(segment)
        if (cells > columns) append('?', 1)
        else append(segment, cells)
      }
    }
    if (current) lines.push(current.trimEnd())
  }
  return lines
}

export function chart(p) {
  const data = Array.isArray(p.data) ? p.data.slice(0, 4096) : []
  const series = Array.isArray(p.series) && p.series.length ? p.series.slice(0, 16) : [{ dataKey: 'value' }]
  const x = typeof p.xAxis === 'string' ? p.xAxis : p.xAxis?.dataKey ?? 'label'
  const cells = data.map((item, i) => [
    item?.[x] ?? item?.label ?? i + 1,
    ...series.map(s => typeof item === 'number' ? item : item?.[s?.dataKey ?? 'value'] ?? '–'),
  ])
  if (series.length === 1 && cells.every(([, n]) => Number.isFinite(n) && n >= 0)) {
    const max = Math.max(0, ...cells.map(([, n]) => n)) || 1
    const title = p.series?.[0]?.label ?? p.series?.[0]?.dataKey
    const bars = cells.map(([label, n]) => ({ text: label + '  ' + n, fraction: n / max }))
    return title ? [{ text: title }, ...bars] : bars
  }
  const headers = [x, ...series.map(s => s?.label ?? s?.dataKey ?? 'value')]
  return [{ table: [headers, ...cells] }]
}

function table(rows, columns) {
  const widths = []
  const cells = rows.map(row => row.map((v, i) => {
    const text = plain(v).replaceAll('\n', ' ')
    widths[i] = Math.max(widths[i] ?? 0, width(text))
    return text
  }))
  const fits = widths.reduce((sum, n) => sum + n + 2, -2) <= columns
  return cells.flatMap(row => {
    if (!fits) return wrap(row.join(' │ '), columns)
    return row.map((text, i) => text + ' '.repeat(widths[i] - width(text))).join('  ').trimEnd()
  })
}

export function layout(rows, columns, focused) {
  if (!Number.isSafeInteger(columns) || columns < 1) throw new RangeError('Expected a positive column count')
  const label = row => (row.action ? (row === focused ? '› ' : '  ') : '') + plain(row.text)
  const lines = []
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    if (!Number.isFinite(row.fraction)) {
      const parts = row.table ? table(row.table, columns) : wrap(label(row), columns)
      for (const part of parts) lines.push(part)
      continue
    }
    // Give adjacent bars the same origin and scale regardless of label width.
    const start = i
    while (Number.isFinite(rows[i + 1]?.fraction)) i++
    const group = rows.slice(start, i + 1).map(item => ({
      text: label(item).replaceAll('\n', ' '), fraction: item.fraction,
    }))
    const widest = group.reduce((n, row) => Math.max(n, width(row.text)), 0)
    const size = Math.min(32, columns - widest - 2)
    for (const { text, fraction } of group) {
      if (size < 4) {
        for (const part of wrap(text, columns)) lines.push(part)
        continue
      }
      const filled = Math.round(size * Math.max(0, Math.min(1, fraction)))
      lines.push(text + ' '.repeat(widest - width(text) + 2) + '━'.repeat(filled) + '┄'.repeat(size - filled))
    }
  }
  return lines
}
