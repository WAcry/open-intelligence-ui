const kebab = new Set(('strokeWidth strokeLinecap strokeLinejoin strokeDasharray strokeDashoffset strokeOpacity ' +
  'fillRule fillOpacity fontSize fontWeight fontFamily fontStyle letterSpacing textAnchor dominantBaseline ' +
  'shapeRendering stopColor stopOpacity clipPath markerStart markerEnd ariaLabel').split(' '))
export const paintAttributes = new Set(['fill', 'stroke', 'color', 'stopColor', 'clipPath', 'filter', 'markerStart', 'markerEnd'])

// SVG names such as viewBox and preserveAspectRatio are case-sensitive.
export function svgAttribute(name) {
  if (name === 'tabIndex') return 'tabindex'
  return kebab.has(name) ? name.replace(/[A-Z]/g, c => '-' + c.toLowerCase()) : name
}
