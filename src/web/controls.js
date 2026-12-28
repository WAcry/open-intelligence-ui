import { formatValue, optionData } from '../core/fields.js'
import { clamp } from './style.js'

function setValue(input, v) {
  const next = v == null ? '' : String(v)
  if (input.value !== next && !input.composing) input.value = next
}

function editing(input, p, fire) {
  input.placeholder = p.placeholder ?? ''
  if (!input.commitEdit) {
    input.addEventListener('compositionstart', () => { input.composing = true })
    input.addEventListener('compositionend', () => {
      input.composing = false
      input.commitEdit()
    })
    input.addEventListener('input', event => {
      if (!event.isComposing && !input.composing) input.commitEdit()
    })
  }
  // The element survives a new snapshot, but its callback handle does not.
  input.commitEdit = () => {
    if (input.value !== p.value) fire(p.onChange, input.value)
  }
}

function common(field, p) {
  field.disabled = !!p.disabled
  field.required = !!p.required
  if (p.name) field.name = p.name
  else field.removeAttribute('name')
  if (p.ariaLabel || p['aria-label']) field.setAttribute('aria-label', p.ariaLabel ?? p['aria-label'])
  else field.removeAttribute('aria-label')
}

function selectOptions(field, options, p, value) {
  let count = 0
  function add(label, v, disabled) {
    const option = field.options[count] ?? field.appendChild(document.createElement('option'))
    option.textContent = label
    option.value = v
    option.disabled = disabled
    count++
  }
  if (p.placeholder) add(String(p.placeholder), '', true)
  for (const opt of options) add(opt.label, String(opt.value), opt.disabled)
  while (field.options.length > count) field.lastChild.remove()
  if (value != null || p.placeholder) setValue(field, value)
}

function segmented(el, p, value, options, fire) {
  el.setAttribute('role', 'group')
  if (p.label && !el.hasAttribute('aria-label')) el.setAttribute('aria-label', p.label)
  const active = options.findIndex(o => o.value === value)
  options.forEach((opt, i) => {
    const btn = el.children[i] ?? el.appendChild(document.createElement('button'))
    btn.type = 'button'
    btn.disabled = !!p.disabled || opt.disabled
    btn.setAttribute('aria-pressed', String(i === active))
    btn.textContent = opt.label
    btn.onclick = () => {
      if (p.value == null) {
        el.localValue = opt.value
        for (const other of el.children) other.setAttribute('aria-pressed', String(other === btn))
      }
      fire(p.onChange, opt.value)
    }
  })
  while (el.children.length > options.length) el.lastChild.remove()
}

function tags(el, p, value, fire) {
  const items = Array.isArray(value) ? value : []
  const field = el.querySelector('input') ?? el.appendChild(document.createElement('input'))
  common(field, p)
  field.placeholder = p.placeholder ?? ''
  el.querySelectorAll('button').forEach(btn => btn.remove())
  const change = v => {
    if (p.value == null) { el.localValue = v; tags(el, p, v, fire) }
    fire(p.onChange, v)
  }
  items.forEach((v, i) => {
    const btn = document.createElement('button')
    btn.textContent = String(v) + ' ×'
    btn.setAttribute('aria-label', 'Remove ' + v)
    btn.disabled = !!p.disabled
    btn.type = 'button'
    btn.onclick = () => change(items.filter((_, index) => index !== i))
    el.insertBefore(btn, field)
  })
  field.onkeydown = event => {
    if (event.isComposing) return
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      const text = field.value.trim()
      field.value = ''
      if (text && !items.includes(text)) change([...items, text])
    } else if (event.key === 'Backspace' && !field.value && items.length) change(items.slice(0, -1))
  }
}

function slider(entry, p, value, fire) {
  if (!entry.ready) {
    entry.label = document.createElement('span')
    entry.readout = document.createElement('strong')
    entry.range = document.createElement('input')
    entry.range.type = 'range'
    entry.el.append(entry.label, entry.readout, entry.range)
  }
  const input = entry.range
  common(input, p)
  input.setAttribute('aria-label', p.ariaLabel ?? p['aria-label'] ?? p.label ?? 'Value')
  input.min = p.min ?? 0
  input.max = p.max ?? 100
  const step = p.step ?? 1
  input.step = step
  if (value != null) {
    setValue(input, value)
    // A controlled value can fall between two steps. Show the value used in
    // the drawing and apply the step when the reader moves the thumb.
    if (Number(value) !== input.valueAsNumber && +value >= +input.min && +value <= +input.max) {
      input.step = 'any'
      setValue(input, value)
    }
  }
  // Keep the initial DOM value for hosts that track unsaved inputs.
  if (!entry.ready) input.defaultValue = input.value
  entry.label.textContent = p.label ?? ''
  entry.label.hidden = !p.label
  const formatted = p.valueLabel != null || p.prefix != null || p.suffix != null || p.unit != null
  entry.readout.hidden = !p.label && !formatted
  const update = () => {
    entry.readout.textContent = formatValue(p, input.valueAsNumber)
    const fraction = (input.valueAsNumber - Number(input.min)) / (Number(input.max) - Number(input.min))
    input.style.setProperty('--progress', clamp(100 * fraction, 0, 100, 0) + '%')
    if (formatted) input.setAttribute('aria-valuetext', entry.readout.textContent)
    else input.removeAttribute('aria-valuetext')
  }
  update()
  input.oninput = () => {
    input.step = step
    update()
    fire(p.onChange, input.valueAsNumber)
  }
}

export function control(entry, node, env) {
  const { type, props: p, children } = node
  const { fire, radio } = env
  const el = entry.field ?? entry.el
  const value = p.value ?? el.localValue ?? p.defaultValue
  switch (type) {
    case 'slider':
      slider(entry, p, value, fire)
      return true
    case 'input':
    case 'textarea':
    case 'date-picker':
    case 'select': {
      common(el, p)
      if (type === 'select') {
        const options = optionData(p.options)
        selectOptions(el, options, p, value)
        if (!entry.ready) for (const option of el.options) option.defaultSelected = option.selected
        el.onchange = () => {
          const option = options[el.selectedIndex - (p.placeholder ? 1 : 0)]
          el.localValue = option?.value
          fire(p.onChange, option?.value)
        }
        return true
      }
      if (type === 'textarea') {
        el.rows = clamp(p.rows, 1, 30, 3)
        if (p.autoResize) {
          el.style.height = 'auto'
          el.style.height = Math.min(el.scrollHeight + 2, clamp(p.maxRows, 1, 50, 10) * 26) + 'px'
        }
      } else if (type === 'input') {
        el.type = ['text', 'number', 'search', 'email', 'tel', 'time'].includes(p.inputType) ? p.inputType : 'text'
      } else el.type = 'date'
      if (type !== 'textarea') {
        el.min = p.min ?? ''
        el.max = p.max ?? ''
        el.step = p.step ?? ''
      }
      if (p.value != null || !entry.ready) setValue(el, value)
      if (!entry.ready) el.defaultValue = el.value
      el.setAttribute('aria-invalid', String(!!p.invalid))
      editing(el, p, fire)
      return true
    }
    case 'chip-input':
      tags(el, p, value, fire)
      return true
    case 'segmented-control':
      segmented(el, p, value, optionData(p.options), fire)
      return true
    case 'checkbox':
    case 'radio': {
      const input = el.firstElementChild ?? el.appendChild(document.createElement('input'))
      input.type = type
      common(input, p)
      if (type === 'radio') {
        input.name = radio?.name || ''
        input.disabled ||= !!radio?.disabled
        input.hidden = !!p.hideIndicator
        if (radio?.value != null || !entry.ready) input.checked = radio?.value === p.value
        input.onchange = () => {
          if (input.checked) fire(radio?.onChange, p.value)
        }
      } else {
        if (p.checked != null || !entry.ready) input.checked = !!(p.checked ?? p.defaultChecked)
        input.onchange = () => fire(p.onChange, input.checked)
      }
      if (p.value != null) input.value = String(p.value)
      if (!entry.ready) {
        input.defaultValue = input.value
        input.defaultChecked = input.checked
      }
      entry.slot = el.lastElementChild === input ? el.appendChild(document.createElement('span')) : el.lastElementChild
      if (type === 'checkbox' && p.lineThrough && input.checked) entry.slot.style.textDecoration = 'line-through'
      else entry.slot.style.textDecoration = ''
      entry.content = children.length ? children : [String(p.label ?? '')]
      return false
    }
    case 'radio-group': {
      const group = env.inForm && p.name ? p.name : env.prefix + (p.name || 'rg-' + node.key)
      el.setAttribute('role', 'radiogroup')
      const choices = optionData(p.options)
      // Short choices fit on one line. A column would push the result away.
      const short = choices.length > 0 && choices.length < 7 && choices.every(o => o.label.length < 13)
      el.style.flexDirection = (p.direction ?? (short ? 'row' : 'column')) === 'row' ? 'row' : 'column'
      el.style.gap = (clamp(p.spacing, 0, 16, 2) * 4) + 'px ' + (clamp(p.spacing, 0, 16, 4) * 4) + 'px'
      entry.env = { ...env, radio: { name: group, disabled: p.disabled, value, onChange: p.onChange } }
      entry.content = p.options ? choices.map((o, i) => ({
        type: 'radio', key: i, props: { value: o.value, disabled: o.disabled }, children: [o.label],
      })) : children
      if (p.label) {
        if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', p.label)
        entry.content = [{ type: 'label', props: {}, children: [String(p.label)] }, ...entry.content]
      }
      return false
    }
    case 'form':
      entry.env = { ...env, inForm: true }
      el.onsubmit = event => {
        event.preventDefault()
        fire(p.onSubmit, Object.fromEntries(new FormData(el)))
      }
      return false
    case 'follow-up': {
      const prompt = p.prompt
      const title = typeof p.title === 'string' && p.title.trim() ? p.title : 'Ask a follow-up'
      el.type = 'button'
      el.disabled = !env.onDraft || !prompt || !!p.disabled
      el.onclick = () => {
        if (!el.disabled) env.onDraft({ title, text: prompt })
      }
      if (!children.length) entry.content = [String(p.label ?? title)]
      return false
    }
    case 'button':
    case 'popover-trigger':
    case 'pressable':
    case 'link':
      if (type === 'button') el.type = p.submit ? 'submit' : 'button'
      if (type === 'link' || type === 'pressable') {
        el.tabIndex = p.disabled ? -1 : 0
        el.setAttribute('role', type === 'link' ? 'link' : 'button')
        el.onkeydown = event => {
          if (event.target === el && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault()
            el.click()
          }
        }
      }
      el.disabled = !!p.disabled || !!p.loading
      el.setAttribute('aria-disabled', String(el.disabled))
      el.onclick = () => {
        if (el.disabled) return
        if (type === 'link' && p.href) env.follow(p.href)
        fire(p.onClick)
      }
      if (p.tooltip) el.title = p.tooltip
      if (p.loading) el.setAttribute('aria-busy', 'true')
      else el.removeAttribute('aria-busy')
      if (!children.length && p.label) entry.content = [String(p.label)]
      return false
    default: return false
  }
}
