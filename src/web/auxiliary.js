import { pixels } from './style.js'

export function modal(entry, p, fire) {
  const el = entry.el
  if (!entry.ready) {
    const heading = document.createElement('strong')
    const description = document.createElement('div')
    const slot = document.createElement('div')
    const close = document.createElement('button')
    close.type = 'button'
    close.dataset.dil = 'button'
    close.dataset.variant = 'outline'
    el.append(heading, description, slot, close)
    entry.slot = slot
    entry.modal = { heading, description, close }
  }
  const { heading, description, close } = entry.modal
  heading.textContent = p.title ?? ''
  description.textContent = p.description ?? ''
  heading.hidden = !p.title
  description.hidden = !p.description
  close.textContent = p.closeLabel || 'Close'
  el.setAttribute('aria-label', p.title ?? p.ariaLabel ?? 'Details')
  el.style.maxWidth = pixels(p.maxWidth, '100%')
  const requestClose = () => {
    if (p.onOpenChange) fire(p.onOpenChange, false)
    else el.close()
  }
  close.onclick = requestClose
  // A transcript block never takes focus over the rest of the chat.
  el.open = Boolean(p.open)
}

export function swipe(entry, p, fire) {
  const el = entry.el
  el.tabIndex = p.disabled ? -1 : 0
  el.setAttribute('role', 'group')
  const choose = direction => {
    if (!entry.swipeProps.disabled) fire(direction < 0 ? entry.swipeProps.onSwipeLeft : entry.swipeProps.onSwipeRight)
  }
  entry.swipeProps = p
  el.onkeydown = e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      choose(e.key === 'ArrowLeft' ? -1 : 1)
    }
  }
  el.onpointerdown = e => {
    if (p.disabled || !e.isPrimary || e.target.closest('input,button,select,textarea')) return
    el.setPointerCapture(e.pointerId)
    entry.start = e.clientX
    fire(p.onInteractionChange, true)
  }
  el.onpointermove = e => {
    if (entry.start == null || !el.hasPointerCapture(e.pointerId)) return
    const dx = (e.clientX - entry.start) / Math.max(100, el.clientWidth)
    if (!p.reducedMotion) el.style.transform = 'translateX(' + dx * 25 + '%) rotate(' + dx * 7 + 'deg)'
    fire(p.onSwipeProgress, Math.max(-1, Math.min(1, dx)))
  }
  el.onpointerup = el.onpointercancel = e => {
    if (entry.start == null) return
    const dx = e.clientX - entry.start
    entry.start = null
    el.style.transform = ''
    fire(entry.swipeProps.onInteractionChange, false)
    if (Math.abs(dx) >= 36 && e.type === 'pointerup') choose(dx)
  }
  entry.after = () => {
    const items = entry.children.filter(c => c.type !== '#text')
    const found = items.findIndex(c => c.nodeKey === String(p.activeKey))
    const active = found < 0 ? 0 : found
    for (let i = 0; i < items.length; i++) items[i].el.hidden = i !== active
  }
}

// Scope reveal targets to this mounted response, including across sibling nodes.
export function bindReveals(pane) {
  const targets = new Map()
  for (const el of pane.querySelectorAll('[data-id]')) targets.set(el.dataset.id, el)
  const reveals = [...pane.querySelectorAll('[data-reveal]')].map(item => [item, targets.get(item.dataset.reveal)])
  function refresh() {
    for (const [item, target] of reveals) {
      item.toggleAttribute('data-resting', !!target && !target.matches(':hover,:focus-within') && !item.matches(':hover,:focus-within'))
    }
  }
  pane.onpointerover = pane.onpointerout = pane.onfocusin = pane.onfocusout = reveals.length ? refresh : null
  refresh()
}
