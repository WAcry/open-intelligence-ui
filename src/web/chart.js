import Chart from 'chart.js/auto'
import { clamp, color } from './style.js'

// A canvas needs computed colors. Resolve the same tokens that style the
// surrounding block, including light-dark() and user theme overrides.
export function chart(el, type, p, dark, hiddenSeries) {
  const swatch = document.createElement('span')
  el.replaceChildren(swatch)
  const colors = new Map()
  function resolve(value) {
    if (!colors.has(value)) {
      swatch.style.color = value
      colors.set(value, getComputedStyle(swatch).color)
    }
    return colors.get(value)
  }
  const tone = (value, index) => resolve(color(value, dark, `var(--viz-series-${index % 8 + 1})`))
  const surface = resolve('var(--dil-bg)')
  const fg = resolve('var(--dil-muted)')
  const grid = { color: resolve('var(--dil-line)'), display: p.showGrid !== false }
  const pie = type === 'pie-chart'
  const data = Array.isArray(p.data) ? p.data.slice(0, 4096) : []
  const series = Array.isArray(p.series) && p.series.length ? p.series.slice(0, 16) : [{ dataKey: 'value' }]
  const x = typeof p.xAxis === 'string' ? p.xAxis : p.xAxis?.dataKey ?? 'label'
  const labels = data.map((item, i) => String(item?.[x] ?? item?.label ?? i + 1))
  const datasets = series.map((s, i) => {
    const key = s?.dataKey ?? 'value'
    const kind = pie ? (p.innerRadius ? 'doughnut' : 'pie') : s?.type ?? 'line'
    const fill = tone(s?.color ?? s?.fill, i)
    const group = {
      label: String(s?.label ?? key),
      hidden: !pie && hiddenSeries.has(key),
      data: data.map((row, idx) => {
        const v = typeof row === 'number' ? row : row?.[key]
        if (v == null) return null
        if (kind === 'scatter') return { x: Number(row?.[x] ?? idx), y: Number(v) }
        return Number(v)
      }),
      type: ['bar', 'line', 'scatter', 'radar', 'pie', 'doughnut'].includes(kind) ? kind : 'line',
      borderColor: pie ? surface : fill,
      backgroundColor: pie ? data.map((row, j) => tone(row?.fill ?? row?.color, j)) : fill,
      borderWidth: pie ? 2 : kind === 'bar' ? 0 : 2,
      borderRadius: clamp(p.barRadius, 0, 50, 3),
      maxBarThickness: clamp(p.maxBarSize, 1, 300, 36),
      categoryPercentage: 0.7, barPercentage: 0.92,
      pointRadius: p.showDots || kind === 'scatter' ? 3 : 0, pointHoverRadius: 4,
      tension: s?.curve === 'linear' ? 0 : 0.26, fill: kind === 'area',
      order: kind === 'bar' ? 2 : 1,
    }
    if (kind === 'area') group.backgroundColor = resolve(`color-mix(in oklab, ${fill} 20%, transparent)`)
    if (s?.stackId != null) group.stack = String(s.stackId)
    return group
  })
  const radar = datasets[0].type === 'radar'
  const family = getComputedStyle(el).fontFamily
  const font = { family, size: 12 }
  const ticks = { color: fg, font, padding: 6, includeBounds: false }
  const values = { ticks: { ...ticks, maxTicksLimit: 5 }, grid, border: { display: false },
    beginAtZero: true, min: p.yAxis?.min, max: p.yAxis?.max }
  const groups = { ticks: { ...ticks, maxTicksLimit: 12, maxRotation: 40 }, grid: { display: false }, border: { display: false } }
  const horizontal = p.layout === 'vertical'
  const nearestPoint = radar || datasets.some(dataset => dataset.type === 'scatter')
  const options = {
    responsive: true, maintainAspectRatio: false, animation: false, color: fg,
    font,
    plugins: {
      legend: { display: false },
      tooltip: {
        enabled: p.showTooltip !== false, backgroundColor: resolve('var(--dil-fg)'),
        titleColor: surface, bodyColor: surface, titleFont: { ...font, weight: 600 }, bodyFont: font,
        padding: { x: 10, y: 8 }, cornerRadius: 8, caretSize: 0, caretPadding: 8,
        usePointStyle: true, boxWidth: 7, boxHeight: 7, boxPadding: 4, multiKeyBackground: 'transparent',
      },
    },
    interaction: pie || nearestPoint
      ? { mode: 'nearest', axis: 'xy', intersect: pie }
      : { mode: 'index', axis: horizontal ? 'y' : 'x', intersect: false },
    ...(pie ? {
      cutout: p.innerRadius ?? 0, radius: p.outerRadius ?? '98%',
      rotation: p.startAngle ?? 0, circumference: (p.endAngle ?? 360) - (p.startAngle ?? 0),
      spacing: clamp(p.paddingAngle, 0, 20, 0),
    } : radar ? {} : {
      indexAxis: horizontal ? 'y' : 'x',
      scales: horizontal
        ? { x: values, y: { ...groups, display: p.showYAxis !== false } }
        : { x: groups, y: { ...values, display: p.showYAxis !== false } },
    }),
  }
  const canvas = document.createElement('canvas')
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', p.ariaLabel || labels.map((label, i) =>
    [label, ...datasets.map(s => s.label + ' ' + (s.data[i]?.y ?? s.data[i] ?? '–'))].join(', ')).join(' · '))
  const drawing = document.createElement('div')
  drawing.className = 'dil-chart-drawing'
  drawing.append(canvas)
  el.replaceChildren(drawing)
  const view = new Chart(canvas, { type: datasets[0].type, data: { labels, datasets }, options })
  if (p.showLegend ?? (pie || series.length > 1)) {
    const entries = pie ? labels.map((label, i) => [label, datasets[0].backgroundColor[i]]) : datasets.map(s => [s.label, s.borderColor])
    const legend = document.createElement('div')
    legend.className = 'dil-plot-legend'
    legend.append(...entries.map(([label, dot], i) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = label
      button.style.setProperty('--dot', dot)
      const key = pie ? label : series[i]?.dataKey ?? 'value'
      const hidden = hiddenSeries.has(key)
      button.setAttribute('aria-pressed', String(!hidden))
      if (pie && hidden) view.toggleDataVisibility(i)
      button.onclick = () => {
        const shown = button.getAttribute('aria-pressed') !== 'true'
        if (shown) hiddenSeries.delete(key)
        else hiddenSeries.add(key)
        button.setAttribute('aria-pressed', String(shown))
        if (pie) view.toggleDataVisibility(i)
        else view.setDatasetVisibility(i, shown)
        view.update()
      }
      return button
    }))
    // Name the colors before the marks that use them.
    if (pie) el.append(legend)
    else el.prepend(legend)
    if (pie && hiddenSeries.size) view.update()
  }
  return () => view.destroy()
}
