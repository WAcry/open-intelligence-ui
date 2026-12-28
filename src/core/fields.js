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
