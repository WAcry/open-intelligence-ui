import { paintAttributes, svgAttribute } from './attributes.js'
import { validateProps } from '../core/grammar.js'

const palette = {
  primary: ['#172337', '#eef3fa'], secondary: ['#52647a', '#c0cadb'], tertiary: ['#8391a4', '#92a3bb'],
  neutral: ['#a9b5c5', '#526178'], accent: ['#295dd4', '#92b6ff'], 'accent-2': ['#bc560c', '#ffaf63'],
  success: ['#167651', '#62d6a3'], warning: ['#9c6008', '#ffc368'], danger: ['#c6384e', '#ff94a1'],
  'surface-secondary': ['#edf1f7', '#273044'], 'surface-primary': ['#fff', '#141b28'],
  'accent-soft': ['#e3ecff', '#223861'], 'accent-2-soft': ['#fff1e4', '#513422'],
  'success-soft': ['#dcf7ec', '#164936'], 'warning-soft': ['#fff5dd', '#4b3719'],
  'danger-soft': ['#ffe8ec', '#4a2634'], 'on-accent': ['#fff', '#14243b'],
}
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;')

// SVG consumers outside the browser need concrete colors and self-contained references.
export function serializeSvg(node, theme = 'light') {
  if (node.type !== 'svg') throw new TypeError('Expected an SVG root')
  const dark = theme === 'dark'
  function paint(input) {
    const value = String(input).trim().replace(/^var\(--([\w-]+)\)$/, '$1')
    if (Object.hasOwn(palette, value)) return palette[value][Number(dark)]
    if (/^(?:url\(#[\w-]+\)|#[a-f\d]{3,8}|[a-z]+|(?:rgb|hsl)a?\([\d\s%.,/+-]+\))$/i.test(value)) return value
    return 'none'
  }
  function draw(part) {
    if (typeof part === 'string') return escape(part)
    const { type, props, children } = part
    validateProps(type, props, part !== node)
    let out = '<' + type
    if (part === node) {
      out += ' xmlns="http://www.w3.org/2000/svg"'
      // Standalone images do not inherit the foreground of the surrounding UI.
      if (props.color == null) out += ' color="' + paint('primary') + '"'
      if (props.fill == null) out += ' fill="currentColor"'
    }
    for (const [name, raw] of Object.entries(props)) {
      if (name === 'xmlns' || name.startsWith('on') || raw == null) continue
      let value = raw
      if (paintAttributes.has(name)) {
        if (typeof value === 'object') value = dark ? value.dark ?? value.light : value.light ?? value.dark
        value = paint(value)
      }
      if (typeof value !== 'string' && typeof value !== 'number') continue
      out += ' ' + svgAttribute(name) + '="' + escape(value) + '"'
    }
    return out + '>' + children.map(draw).join('') + '</' + type + '>'
  }
  return draw(node)
}
