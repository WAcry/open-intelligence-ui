import { chartRows } from '../core/fields.js'
import { serializeSvg } from './svg.js'

const colors = ['accent', 'accent-2', 'success', 'danger']
const tick = new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: 3 })
const round = n => Math.round(n * 100) / 100

// Basic Catalog and terminal readers can draw a self-contained SVG without
// a canvas. Keep exact values in the host. Leave charts that need a different
// scale or geometry to the data view instead of reinterpreting the series.
export function chartSvg(props, theme, { headers, cells } = chartRows(props)) {
  const count = headers.length - 1
  const series = Array.from({ length: count }, (_, i) => props.series?.[i] ?? {})
  const kind = series[0].type ?? 'line'
  const bars = kind === 'bar'
  if (cells.length < 2 || count > colors.length || props.layout === 'vertical' ||
      (!bars && kind !== 'line') || (bars && count * cells.length > 64) ||
      series.some(s => (s.type ?? 'line') !== kind || s.stackId != null)) return

  const values = cells.flatMap(row => row.slice(1))
  if (!values.every(Number.isFinite)) return
  const min = props.yAxis?.min ?? Math.min(0, ...values)
  const high = Math.max(0, ...values)
  const max = props.yAxis?.max ?? (min === 0 && high === 0 ? 1 : high)
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min || !Number.isFinite(max - min) ||
      values.some(n => n < min || n > max) || (bars && (min > 0 || max < 0))) return

  const children = []
  const mark = (type, props, text) => children.push({ type, props, children: text == null ? [] : [String(text)] })
  const label = (x, y, message, textAnchor = 'start') =>
    mark('text', { x, y, textAnchor, fontSize: 14, fill: 'secondary' }, message)
  const top = 14 + 21 * Math.ceil(count / 2)
  const middle = min < 0 && max > 0 ? 0 : min + (max - min) / 2
  const scale = [min, middle, max].map(n => {
    const value = tick.format(n)
    return { n, text: value.length <= 7 ? value : n.toExponential(2) }
  })
  // Close bounds can round to the same compact label. Keep the table in
  // that case so the image never suggests a different scale.
  if (new Set(scale.map(({ text }) => text)).size !== scale.length) return
  const bottom = top + 128, right = 350
  const left = Math.max(48, ...scale.map(({ text }) => text.length * 8 + 12))
  const slot = (right - left) / (cells.length - (bars ? 0 : 1))
  const x = i => round(left + (i + (bars ? 0.5 : 0)) * slot)
  const y = n => round(top + ((max - n) / (max - min)) * (bottom - top))
  for (const { n, text } of scale) {
    const pos = y(n)
    if (n === middle && (pos - top < 15 || bottom - pos < 15)) continue
    if (props.showGrid !== false || n === 0) {
      mark('line', { x1: left, x2: right, y1: pos, y2: pos, stroke: 'tertiary', opacity: n === 0 ? 0.65 : 0.32 })
    }
    if (props.showYAxis !== false) label(left - 7, pos + 5, text, 'end')
  }
  const last = cells.length - 1
  const ticks = [0, Math.floor(last / 2), last]
  const compact = last >= 2 && ticks.every(i => String(cells[i][0]).length <= 7)
  for (const i of compact ? ticks : [0, last]) {
    const anchor = bars && cells.length <= 4 ? 'middle' : i === 0 ? 'start' : i === last ? 'end' : 'middle'
    label(x(i), bottom + 20, shorten(cells[i][0], compact ? 7 : 10), anchor)
  }
  series.forEach((s, i) => {
    const paint = s.color ?? s.fill ?? colors[i]
    const color = paint === 'neutral' ? { light: '#798ba5', dark: '#90a3bd' } : paint
    const col = 9 + (i % 2) * 178, row = 12 + Math.floor(i / 2) * 21
    mark('rect', { x: col, y: row - 5, width: 11, height: 11, rx: 3, fill: color })
    mark('text', { x: col + 17, y: row + 5, fontSize: 15, fill: 'primary' }, shorten(headers[i + 1], 16))
    if (bars) {
      const width = slot * 0.75 / count
      cells.forEach((cell, j) => {
        const pos = y(cell[i + 1])
        mark('rect', { x: round(x(j) + (i - count / 2) * width), width: round(width * 0.93),
          y: Math.min(y(0), pos), height: round(Math.abs(y(0) - pos)), fill: color })
      })
    } else {
      const points = cells.map((cell, j) => x(j) + ',' + y(cell[i + 1])).join(' ')
      mark('polyline', { points, stroke: color, strokeWidth: 2.4, strokeLinejoin: 'round', fill: 'none' })
      if (cells.length <= 16 && props.showDots !== false) {
        cells.forEach((cell, j) => mark('circle', { cx: x(j), cy: y(cell[i + 1]), r: 3, fill: color }))
      }
    }
  })
  const ariaLabel = props.ariaLabel ?? props['aria-label'] ??
    headers.slice(1).join(', ') + ' · ' + cells[0][0] + ' – ' + cells[last][0]
  const svg = { type: 'svg', props: { viewBox: '0 0 360 ' + (bottom + 25), fontFamily: 'sans-serif', ariaLabel }, children }
  return { svg: serializeSvg(svg, theme), description: ariaLabel }
}

function shorten(value, max) {
  const text = String(value)
  const chars = Array.from(text)
  const limit = /[^\x00-\xff]/u.test(text) ? Math.floor(max * 0.6) : max
  return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : text
}
