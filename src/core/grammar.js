// applyStyle handles these properties for ordinary components. SVG attributes
// go straight onto drawing elements, so keep their vocabulary separate.
const layout = 'background border height maxHeight maxWidth minHeight minWidth padding radius rounded width'.split(' ')
const box = 'align aspectRatio clip direction flex gap justify scrollable size wrap'
const text = 'align color size textAlign weight truncate maxLines fontSize strong italic tabularNums lineHeight'
const field = 'label name value defaultValue disabled required onChange'
const input = field + ' inputType placeholder size variant invalid pill'
const paint = 'fontSize fontWeight fontStyle fontFamily textAnchor dominantBaseline letterSpacing shapeRendering fill fillOpacity stroke strokeWidth strokeDasharray strokeDashoffset strokeOpacity strokeLinecap strokeLinejoin opacity transform clipPath filter markerEnd markerStart onClick onHover'
const chart = 'data series xAxis height width size showLegend showTooltip disableAnimation'
const animation = 'initial enter exit dimension hideOverflow preventInitialTransition'
const specs = {
  col: box + ' columnGap', row: box + ' rowGap', box: box + ' inline', card: box + ' variant shadow',
  grid: 'columns gap columnGap rowGap minChildWidth', 'grid-item': box + ' span rowSpan',
  flow: 'columns gap layout rows', 'flow-item': box + ' span rowSpan',
  stack: 'block', 'stack-item': 'decorative inset placement', bento: 'overflow',
  divider: 'color size spacing', spacer: 'minSize',
  title: text, text: text + ' headingLevel lineThrough underline preserveWhitespace inline',
  metric: 'label value note color prefix suffix unit', bar: 'label value max valueLabel color prefix suffix unit',
  label: text + ' htmlFor', caption: text, badge: 'color size label pill variant weight padding',
  bold: 'weight', italic: '', underline: '', strikethrough: '', code: '', blockquote: '',
  markdown: 'streaming', 'text-only-markdown': 'includeMath fontSize lineHeight textAlign whiteSpace',
  math: 'value block', link: 'onClick title href',
  icon: 'color size name inline weight', image: 'alt src width height radius fit aspectRatio background',
  'follow-up': 'prompt title label disabled',
  button: 'onClick label disabled block size variant color pill loading submit uniform',
  pressable: box + ' onClick onHover ariaPressed disabled tooltip inline variant hoverBackground',
  form: box + ' onSubmit',
  checkbox: field + ' checked defaultChecked lineThrough shape', slider: field + ' min max step marks sliderStyle valueLabel prefix suffix unit',
  input: input + ' min max step', textarea: input + ' rows maxRows autoResize', 'chip-input': input,
  select: field + ' options placeholder size block pill variant', 'segmented-control': field + ' options size block pill variant',
  'date-picker': field + ' min max placeholder size block pill variant',
  'radio-group': field + ' options direction spacing', radio: 'disabled value hideIndicator required',
  list: 'gap marker start', 'list-item': 'marker label description',
  table: 'columnSizing stickyHeader', 'table-section': 'header rowDivider',
  'table-row': 'header label', 'table-cell': 'header align colSpan rowSpan vAlign padding width',
  chart: chart + ' yAxis showGrid showDots showValueLabels showYAxis layout barRadius maxBarSize',
  'pie-chart': chart + ' innerRadius outerRadius startAngle endAngle paddingAngle showValueLabels',
  'segmented-bar-chart': 'data height',
  svg: 'width height viewBox size style color preserveAspectRatio xmlns ' + paint,
  carousel: 'activeIndex gap onChange showArrows snap snapAlign visibleItems',
  'carousel-item': box + ' variant',
  tooltip: 'content', popover: 'open showOnHover invokeTriggerCallback hoverOpenDelay',
  'popover-trigger': 'block onClick', 'popover-content': 'align showCloseButton side sideOffset width',
  'native-menu': 'actions onOpen onSelect',
  'flashcard-flip': 'activeKey flipped disabled faceBackground reducedMotion',
  animate: animation, 'animate-group': animation, 'animate-item': '', transition: animation,
  'shimmer-text': text, 'pulse-indicator': 'color size pulseColor duration',
  loading: 'label size', 'loading-indicator': 'color size', 'loading-block': box + ' label duration',
  celebration: 'trigger',
  'host-modal': 'open onOpenChange title description closeLabel presentation maxWidth',
  'full-height-popover': 'open showOnHover invokeTriggerCallback hoverOpenDelay',
  'swipe-stack': 'activeKey flipped disabled hint onSwipeLeft onSwipeRight onSwipeProgress onInteractionChange reducedMotion',
  reveal: 'targetId', bubble: 'title', excerpt: 'layout variant width',
  'citation-pill': 'color count label onHover',
  'plot-surface': 'scene series width height maxWidth clip onResize onPointer onPick onHover onSeriesChange',
  'plot-overlay': 'x y width placement interactive', 'plot-tooltip': 'x y width pointer',
}

const shapes = {
  g: 'color', title: '', desc: '', path: 'd pathLength fillRule', line: 'x1 y1 x2 y2', rect: 'x y width height rx ry',
  circle: 'cx cy r', ellipse: 'cx cy rx ry', polyline: 'points', polygon: 'points',
  text: 'x y dx dy rotate textLength lengthAdjust', tspan: 'x y dx dy rotate textLength lengthAdjust',
  filter: 'x y width height filterUnits primitiveUnits', feGaussianBlur: 'in stdDeviation edgeMode result',
  defs: '', clipPath: '', linearGradient: 'x1 y1 x2 y2 gradientUnits',
  radialGradient: 'cx cy r fx fy gradientUnits', stop: 'offset stopColor stopOpacity',
  marker: 'viewBox refX refY markerWidth markerHeight orient markerUnits',
}

export const aliases = new Map(Object.entries({
  b: 'bold', strong: 'bold', em: 'italic', i: 'italic', u: 'underline',
  s: 'strikethrough', del: 'strikethrough', strike: 'strikethrough', switch: 'checkbox',
}))
export const hooks = new Set([
  'useState', 'useMemo', 'useCallback', 'useRef', 'useId', 'useEffect', 'useTheme',
  'useBreakpoint', 'useIsMobile', 'useNow',
])

export class DilError extends Error {
  constructor(message, node) {
    const point = node?.position?.start ?? node?.loc?.start ?? node?.place?.start ?? node?.place ?? node?.loc
    const line = point?.line
    const column = point?.column + (node?.loc ? 1 : 0)
    super(line ? `${line}:${column} ${message}` : message)
    this.name = 'DilError'
    this.line = line
    this.column = line ? column : undefined
  }
}

function vocabulary(entries, common) {
  return new Map(Object.entries(entries).map(([name, attrs]) => [name, new Set((common + ' ' + attrs).split(/\s+/))]))
}

const ordinary = vocabulary(specs, 'key id role ariaLabel ariaHidden ariaLive aria-label aria-pressed aria-expanded aria-hidden')
for (const [name, attrs] of ordinary) {
  if (name === 'svg') continue
  for (const key of layout) attrs.add(key)
}
const vectors = vocabulary(shapes, 'key id ariaLabel role aria-label tabIndex data-plot-node data-plot-target ' + paint)
// A helper can return <text> or <title> without a visible parent. Use its
// attributes to choose a grammar here. The renderer checks the actual parent.
export function isSvgShape(name, props) {
  const attrs = ordinary.get(name)
  return vectors.has(name) && (!attrs || Object.keys(props).some(key => !attrs.has(key)))
}

function attributesFor(name, inSvg, node) {
  const attrs = (inSvg ? vectors : ordinary).get(name)
  if (!attrs) throw new DilError(`Unsupported ${inSvg ? 'SVG shape' : 'offline component'} <${name}>`, node)
  return attrs
}

export function validateProps(name, props, inSvg, node) {
  const attrs = attributesFor(name, inSvg, node)
  for (const key of Object.keys(props)) check(attrs.has(key), `Unsupported attribute ${key} on <${name}>`, node)
  if (name === 'svg' && props.style != null) {
    check(typeof props.style === 'object' && !Array.isArray(props.style), 'Expected a sizing object for style on <svg>', node)
  }
  if (name === 'follow-up' && props.prompt !== undefined) {
    check(typeof props.prompt === 'string' && props.prompt.trim(), 'Expected a follow-up prompt', node)
  }
  if (name === 'image' && typeof props.src === 'string') {
    check(/^data:image\/(png|jpeg|webp|gif|avif);base64,[a-zA-Z0-9+/=]+$/.test(props.src),
      'Images require embedded raster data', node)
  }
  if (name === 'link' && typeof props.href === 'string') {
    check(/^#[\w-]+$/.test(props.href), 'Only local link targets are supported', node)
  }
}

export const MAX_SOURCE = 128 * 1024
export const MAX_CODE = 1024 * 1024
export const MAX_DEPTH = 80
export const MAX_ITEMS = 4096

export function check(condition, message, node) {
  if (!condition) throw new DilError(message, node)
}

export function validateTree(tree) {
  let remaining = MAX_ITEMS
  function visit(node, svg, depth) {
    if (typeof node === 'string') return
    check(node && typeof node.type === 'string' && Array.isArray(node.children) && node.props &&
      typeof node.props === 'object' && !Array.isArray(node.props), 'Invalid component tree')
    check(depth <= MAX_DEPTH && --remaining >= 0, 'Component tree limit exceeded')
    validateProps(node.type, node.props, svg)
    for (const child of node.children) visit(child, svg || node.type === 'svg', depth + 1)
  }
  visit(tree, false, 0)
}
