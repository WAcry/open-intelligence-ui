import { isRecord } from '../core/fields.js'

const sizes = { '2xs': 10, xs: 12, sm: 13, md: 15, lg: 17, xl: 20, '2xl': 24, '3xl': 30, '4xl': 36, '5xl': 44 }
const radii = { none: 0, xs: 3, sm: 5, md: 8, lg: 12, xl: 16, '2xl': 20, '3xl': 26, full: 999 }
const weights = { normal: 400, regular: 400, medium: 500, semibold: 600, bold: 700 }
const tones = {
  primary: 'var(--dil-fg)', secondary: 'var(--dil-muted)', tertiary: 'var(--dil-faint)',
  'surface-primary': 'var(--dil-bg)', 'surface-secondary': 'var(--dil-soft)',
  'surface-tertiary': 'var(--dil-line)', 'surface-elevated': 'var(--dil-bg)',
  accent: 'var(--dil-accent)', success: 'var(--dil-success)', danger: 'var(--dil-danger)',
  destructive: 'var(--dil-danger)', warning: 'var(--dil-warn)', info: 'var(--dil-accent)',
  muted: 'var(--dil-muted)', neutral: 'var(--dil-neutral)', surface: 'var(--dil-bg)',
  'on-accent': 'var(--dil-inverse)', 'accent-2': 'var(--dil-accent-2)', 'accent-soft': 'var(--dil-accent-soft)', 'accent-2-soft': 'var(--dil-accent-2-soft)',
  'success-soft': 'var(--dil-success-soft)', 'warning-soft': 'var(--dil-warning-soft)', 'danger-soft': 'var(--dil-danger-soft)',
  'gray-0': '#fff', 'gray-1000': '#111', 'alpha-10': 'rgb(128 128 128 / 10%)',
}
const alignments = { start: 'flex-start', end: 'flex-end', center: 'center', between: 'space-between',
  stretch: 'stretch', baseline: 'baseline', around: 'space-around', evenly: 'space-evenly',
  'space-between': 'space-between', 'space-evenly': 'space-evenly', 'space-around': 'space-around' }

export const choose = (value, dark) => isRecord(value) && ('light' in value || 'dark' in value)
  ? value[dark ? 'dark' : 'light'] ?? value.light ?? value.dark : value
const get = (obj, key) => typeof key === 'string' && Object.hasOwn(obj, key) ? obj[key] : undefined
export const clamp = (n, lo, hi, fallback) => Number.isFinite(+n) ? Math.max(lo, Math.min(hi, +n)) : fallback
export const pixels = (n, fallback = '') => typeof n === 'number' && Number.isFinite(n)
  ? clamp(n, 0, 8192, 0) + 'px' : typeof n === 'string' && /^(?:auto|\d{1,4}(?:\.\d+)?(?:%|px|em|rem))$/.test(n) ? n : fallback
export const fontSize = (v, fallback) => pixels(get(sizes, v) ?? v, fallback)

// Models also write a named color as a CSS variable, such as var(--accent-soft).
const named = (value, dark) => {
  const v = choose(value, dark)
  return typeof v === 'string' ? v.trim().replace(/^var\(--([\w-]+)(?:,.*)?\)$/s, '$1') : v
}

export function color(value, dark, fallback = '') {
  const v = named(value, dark)
  if (typeof v !== 'string') return fallback
  const token = get(tones, v)
  if (token) return token
  if (/^viz-series-[1-8]$/.test(v)) return `var(--${v})`
  if (/^(?:#[0-9a-f]{3,8}|[a-z]+|(?:rgb|hsl)a?\([\d\s%.,/+-]+\))$/i.test(v)) return v
  return fallback
}

// Keep orange text legible on the pale orange fill too.
export const textColor = (value, dark) =>
  named(value, dark) === 'accent-2' ? 'var(--dil-accent-2-ink)' : color(value, dark)

function space(value) {
  if (typeof value === 'number') return pixels(value * 4)
  return pixels(value)
}

function padding(value) {
  if (!isRecord(value)) return space(value)
  return [value.top ?? value.y, value.right ?? value.x, value.bottom ?? value.y, value.left ?? value.x]
    .map(n => space(n ?? 0)).join(' ')
}

const textTags = new Set(['title', 'caption', 'label', 'text', 'bold', 'shimmer-text', 'badge', 'text-only-markdown'])
const sized = new Set(['box', 'col', 'row', 'pressable', 'grid-item', 'flow-item', 'loading-block', 'pulse-indicator', 'loading-indicator'])
export function applyStyle(el, { type, props: p }, dark) {
  const s = el.style
  el.removeAttribute('style')
  const put = (key, value) => { if (value !== '' && value != null) s[key] = value }
  if (type !== 'bar' && type !== 'metric') put('color', textColor(p.color, dark))
  put('backgroundColor', color(p.background, dark))
  // The drawing already has width and height. Sizing its wrapper too squares percentages.
  if (type !== 'svg') {
    for (const key of ['width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight']) put(key, pixels(p[key]))
  }
  if (sized.has(type) && p.size != null) {
    put('width', pixels(p.size))
    put('height', pixels(p.size))
  }
  if (p.aspectRatio != null && /^\d+(?:\.\d+)?(?:\s*\/\s*\d+)?$/.test(p.aspectRatio)) s.aspectRatio = String(p.aspectRatio)
  if (p.direction) s.flexDirection = p.direction === 'col' ? 'column' : p.direction
  if (p.flex != null && /^(?:auto|none|\d+(?:[.]\d+)?(?: \d+(?: \d+(?:px|%)?)?)?)$/.test(p.flex)) s.flex = String(p.flex)
  if (p.wrap != null) s.flexWrap = p.wrap === true || p.wrap === 'wrap' ? 'wrap' : 'nowrap'
  put('alignItems', get(alignments, p.align))
  put('justifyContent', get(alignments, p.justify))
  put('gap', space(p.gap))
  put('rowGap', space(p.rowGap))
  put('columnGap', space(p.columnGap))
  put('padding', padding(p.padding))
  const radius = p.radius ?? (p.rounded === true ? 'md' : p.rounded)
  if (radius != null || p.pill) put('borderRadius', pixels(p.pill ? 999 : get(radii, radius) ?? radius))
  if (p.border != null) {
    const size = isRecord(p.border) ? p.border.size ?? 1 : p.border
    s.border = clamp(size, 0, 16, 1) + 'px solid ' + color(p.border?.color, dark, 'var(--dil-line)')
  }
  if (p.shadow) s.boxShadow = 'var(--dil-shadow)'
  if (p.clip || p.hideOverflow) s.overflow = 'hidden'
  if (p.scrollable) s.overflow = 'auto'
  if (p.inline) s.display = 'inline-flex'
  if (p.block) s.width = '100%'
  if (p.variant === 'outline') s.border = '1px solid var(--dil-line)'
  if (p.tabularNums) s.fontVariantNumeric = 'tabular-nums'
  if (p.italic) s.fontStyle = 'italic'
  if (p.lineThrough || p.underline) s.textDecoration = p.lineThrough ? 'line-through' : 'underline'
  if (p.strong || p.weight != null) s.fontWeight = p.strong ? 650 : (get(weights, p.weight) ?? clamp(p.weight, 100, 900, 400))
  if (textTags.has(type)) put('fontSize', fontSize(p.fontSize ?? p.size, ''))
  if (type === 'input') put('fontSize', fontSize(p.fontSize, ''))
  if (typeof p.lineHeight === 'number') s.lineHeight = p.lineHeight > 4 ? pixels(p.lineHeight) : String(p.lineHeight)
  const textAlign = p.textAlign ?? (textTags.has(type) ? p.align : undefined)
  if (textAlign) s.textAlign = textAlign
  if (p.preserveWhitespace || p.whiteSpace === 'pre-wrap') s.whiteSpace = 'pre-wrap'
  if (p.truncate || p.maxLines === 1) {
    s.whiteSpace = 'nowrap'
    s.textOverflow = 'ellipsis'
    s.overflow = 'hidden'
  } else if (p.maxLines) {
    s.display = '-webkit-box'
    s.webkitBoxOrient = 'vertical'
    s.webkitLineClamp = String(clamp(p.maxLines, 1, 200, 1))
    s.overflow = 'hidden'
  }
  if (type === 'grid' || type === 'flow') {
    const min = pixels(p.minChildWidth)
    s.gridTemplateColumns = min ? 'repeat(auto-fit, minmax(min(100%, ' + min + '), 1fr))' :
      'repeat(' + Math.floor(clamp(p.columns, 1, 16, 2)) + ', minmax(0, 1fr))'
  }
  if (p.span) s.gridColumn = 'span ' + Math.floor(clamp(p.span, 1, 16, 1))
  if (p.rowSpan) s.gridRow = 'span ' + Math.floor(clamp(p.rowSpan, 1, 64, 1))
  if (type === 'spacer') s.flexBasis = pixels(p.minSize, '0px')
  if (type === 'divider') {
    put('marginBlock', space(p.spacing))
    put('borderTopWidth', pixels(p.size))
    put('borderColor', color(p.color, dark))
  }
  if (type === 'badge' && p.color) s.backgroundColor = 'color-mix(in srgb, currentColor 10%, transparent)'
  if (type === 'table-cell') { s.textAlign = p.align ?? 'left'; s.verticalAlign = p.vAlign ?? 'middle' }
  if (type === 'stack-item') {
    const placement = typeof p.placement === 'string' ? p.placement : ''
    s.placeSelf = (placement.includes('top') ? 'start' : placement.includes('bottom') ? 'end' : 'center') +
      ' ' + (placement.includes('left') ? 'start' : placement.includes('right') ? 'end' : 'center')
    put('padding', padding(p.inset))
    if (p.decorative) s.pointerEvents = 'none'
  }
}
