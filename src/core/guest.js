// This function is serialized into a bare QuickJS context. It intentionally has
// no closure over the page, Node, or any host facilities. Only JSON crosses out.
export function createGuest() {
  'use strict'
  const token = Symbol('jsx')
  const jsx = (tag, attrs, ...children) => ({ token, tag, attrs: attrs || {}, children })
  const api = Object.freeze({ jsx })
  let current = { slots: new Map(), callbacks: new Map(), program: null }
  let candidate, frame, job, content, changed
  let callbackId = 0, elementId = 0, hookId = 0
  const maxSteps = 20000

  // QuickJS has no locale data and would return the digits without separators.
  Number.prototype.toLocaleString = function (_locale, options) {
    const value = Number(this)
    if (!Number.isFinite(value)) return String(value)
    const percent = options?.style === 'percent'
    const significant = options?.minimumSignificantDigits != null || options?.maximumSignificantDigits != null
    const min = Math.trunc(significant ? options.minimumSignificantDigits ?? 1 : options?.minimumFractionDigits ?? 0)
    const max = Math.trunc(significant ? options.maximumSignificantDigits ?? 21
      : options?.maximumFractionDigits ?? Math.max(min, percent ? 0 : 3))
    if (!(min >= (significant ? 1 : 0) && min <= max && max <= (significant ? 21 : 100))) {
      throw new RangeError('Invalid digit range')
    }

    // Round the shortest decimal spelling. Multiplying by 100 or calling
    // toFixed first can put a decimal tie on the wrong side of halfway.
    const [coefficient, exponent] = Math.abs(value).toExponential().split('e')
    let point = 1 + Number(exponent) + (percent && value !== 0 ? 2 : 0)
    let digits = coefficient.replace('.', '')
    const keep = significant ? max : point + max
    if (keep < digits.length) {
      const prefix = digits.slice(0, Math.max(0, keep))
      digits = keep >= 0 && digits[keep] >= '5' ? String(BigInt(prefix || '0') + 1n) : prefix
      point += digits.length - prefix.length // Carry across a leading 9.
    }
    const split = Math.max(0, point)
    let whole = digits.slice(0, split).padEnd(split, '0') || '0'
    const tail = '0'.repeat(split - point) + digits.slice(split)
    const fraction = tail.replace(/0+$/, '').padEnd(significant ? min - point : min, '0')
    if (options?.useGrouping !== false) whole = whole.replace(/\B(?=(\d{3})+$)/g, ',')
    const formatted = whole + (fraction && '.' + fraction)
    return (value < 0 && /[1-9]/.test(formatted) ? '-' : '') + formatted + (percent ? '%' : '')
  }

  function slot(kind, key) {
    if (!frame) throw Error('Hooks require a component')
    const index = frame.index++
    const name = frame.path + '/' + kind + ':' + (key == null ? index : JSON.stringify(key))
    if (job.used.has(name)) throw Error('Duplicate hook or component key ' + name)
    job.used.add(name)
    return name
  }

  function useState(initial, options) {
    const name = slot('state', options?.key)
    if (!job.slots.has(name)) {
      job.slots.set(name, typeof initial === 'function' ? initial() : initial)
    }
    const set = next => {
      if (!job || frame) throw Error('Update state in a callback or effect')
      const old = job.slots.get(name)
      const value = typeof next === 'function' ? next(old) : next
      if (!Object.is(old, value)) { job.slots.set(name, value); changed = true }
    }
    return [job.slots.get(name), set]
  }

  function same(a, b) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => Object.is(x, b[i]))
  }

  function useMemo(make, deps) {
    const name = slot('memo')
    const old = job.slots.get(name)
    if (old && same(old.deps, deps)) return old.value
    const value = make()
    job.slots.set(name, { deps, value })
    return value
  }

  function useEffect(run, deps) {
    const name = slot('effect')
    const old = job.slots.get(name)
    if (old && same(old.deps, deps)) return
    job.effects.push(() => {
      old?.cleanup?.()
      const cleanup = run()
      job.slots.set(name, { deps, cleanup: typeof cleanup === 'function' ? cleanup : undefined })
    })
  }

  function stable(kind, make) {
    const name = slot(kind)
    if (!job.slots.has(name)) job.slots.set(name, make())
    return job.slots.get(name)
  }

  const DIL = Object.freeze({
    render(root) { content = root },
    useState, useMemo, useEffect,
    useCallback: (fn, deps) => useMemo(() => fn, deps),
    useRef: value => stable('ref', () => ({ current: value })),
    useId: () => stable('id', () => 'dil-' + (++hookId)),
    useTheme: () => ({ theme: job.data.theme, isDark: job.data.theme === 'dark', isLight: job.data.theme === 'light' }),
    useIsMobile: () => job.data.isMobile,
    useBreakpoint: size => job.data.activeBreakpoints.includes(size),
    useNow(enabled = true, interval = 1000) {
      if (typeof enabled !== 'boolean' || !Number.isFinite(interval) || interval < 50) throw Error('Invalid clock interval')
      if (enabled) job.interval = Math.min(job.interval ?? interval, interval)
      return job.data.now
    },
  })

  // A dense SVG grid can contain thousands of cells. Only combine disjoint
  // plain fills. Keep order, keys and event handlers for everything else.
  function batchCells(group) {
    if (!Array.isArray(group)) return group
    const cells = group.flat()
    if (cells.length < 64 || cells.length + job.steps > maxSteps || cells[0]?.tag !== 'rect') return group
    const first = cells[0].attrs
    const width = Number(first.width), height = Number(first.height)
    if (!(width > 0 && height > 0 && Number.isFinite(width + height))) return group
    const positions = new Set()
    const paths = new Map()
    const box = 'h' + width + 'v' + height + 'h-' + width + 'Z'
    for (const cell of cells) {
      if (cell?.token !== token || cell.tag !== 'rect' || cell.children.length) return group
      const { x, y, width: w, height: h, fill, key, ...rest } = cell.attrs
      if (w !== first.width || h !== first.height || Object.keys(rest).length ||
          typeof fill !== 'string' || !/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(fill)) return group
      // Use the first cell as the origin. Allow roundoff from scaling a grid
      // to a fractional SVG size, but never combine overlapping positions.
      const col = (x - first.x) / width, row = (y - first.y) / height
      const i = Math.round(col), j = Math.round(row)
      if (!Number.isSafeInteger(i) || !Number.isSafeInteger(j) ||
          Math.abs(col - i) > 1e-8 || Math.abs(row - j) > 1e-8) return group
      const position = i + ' ' + j
      if (positions.has(position)) return group
      positions.add(position)
      if (!paths.has(fill)) paths.set(fill, [])
      paths.get(fill).push('M' + Number(x) + ' ' + Number(y) + box)
    }
    if (paths.size === cells.length) return group
    job.steps += cells.length
    return Array.from(paths, ([fill, parts]) => jsx('path', { fill, d: parts.join('') }))
  }

  function resolve(value, path, depth, output, plainSvg = false) {
    if (depth > 80 || ++job.steps > maxSteps) throw Error('Tree limit exceeded')
    if (value == null || typeof value === 'boolean') return
    if (Array.isArray(value)) {
      value.forEach((child, i) => {
        const key = child?.attrs?.key
        const item = key == null ? i : 'k' + JSON.stringify(key)
        resolve(child, path + '/' + item, depth + 1, output, plainSvg)
      })
    } else if (typeof value === 'string' || typeof value === 'number') {
      elementId++
      output.push(String(value))
    } else {
      if (value.token !== token) throw Error('Expected a component or text')
      const { tag, attrs, children } = value
      const { key, ...props } = attrs
      if (typeof tag === 'function') {
        frame = { path: path + ':' + tag.name, index: 0 }
        if (children.length) props.children = children.length === 1 ? children[0] : children
        const result = tag(props)
        const componentPath = frame.path
        frame = null
        return resolve(result, componentPath, depth + 1, output, plainSvg)
      }
      if (typeof tag !== 'string') throw Error('Unsupported JSX type')
      const node = { type: tag, key: ++elementId, props, children: [] }
      if (key != null) node.localKey = String(key)
      for (const [attr, fn] of Object.entries(props)) {
        if (typeof fn !== 'function') continue
        if (!/^on[A-Z]/.test(attr)) throw Error('Unsupported function prop ' + attr)
        const id = ++callbackId
        job.callbacks.set(id, { fn, disabled: props.disabled })
        props[attr] = { id }
      }
      const plain = (tag === 'svg' || (plainSvg && tag === 'g')) &&
        !props.stroke && !props.markerStart && !props.markerEnd
      resolve(plain ? children.map(batchCells) : children, path, depth + 1, node.children, plain)
      output.push(node)
    }
  }

  function draw(request, program) {
    const { event, data } = JSON.parse(request)
    candidate = null
    job = {
      data, program: program ?? current.program,
      slots: new Map(current.slots),
    }
    try {
      if (event) {
        const handler = current.callbacks.get(event.id)
        if (!handler) throw Error('Unknown or expired callback')
        if (!handler.disabled) handler.fn(event.value)
      }
      for (let pass = 0; pass < 12; pass++) {
        job.used = new Set()
        job.steps = 0
        job.effects = []
        job.callbacks = new Map()
        job.interval = null
        changed = false
        elementId = 0
        content = null
        job.program(DIL, api)
        const roots = []
        resolve(content, 'root', 0, roots)
        if (roots.length !== 1 || typeof roots[0] !== 'object') throw Error('Expected one root component')
        for (const [name, value] of job.slots) {
          if (job.used.has(name)) continue
          if (name.includes('/effect:')) value?.cleanup?.()
          job.slots.delete(name)
        }
        for (const effect of job.effects) effect()
        if (!changed) {
          candidate = job
          return JSON.stringify({ tree: roots[0], interval: job.interval })
        }
      }
      throw Error('Too many synchronous state updates')
    } finally {
      content = frame = job = null
    }
  }

  // The host accepts the candidate only after validating the complete tree.
  return { draw, commit() { current = candidate; candidate = null } }
}
