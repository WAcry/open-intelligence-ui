import { compile, previewSource } from '../core/compiler.js'
import { LocalRunner } from '../core/runner.js'
import { createRenderer } from './renderer.js'

const PREVIEW_INTERVAL_MS = 150
const breakpoints = { xs: 320, sm: 480, md: 640, lg: 800, xl: 1024, '2xl': 1280 }

// The host owns message boundaries. Each mount owns one independent visual.
export function mount(container, options) {
  const pane = document.createElement('div')
  pane.className = 'dil-root'
  container.append(pane)
  const observer = new ResizeObserver(() => refresh())
  let props, view, runner, timer, mediaKey, lastPreview
  let disposed = false

  function reset() {
    clearTimeout(timer)
    timer = lastPreview = undefined
    observer.disconnect()
    if (view) view.dispose()
    else pane.replaceChildren()
    runner?.dispose()
    view = runner = undefined
  }

  function showSource(error) {
    reset()
    pane.inert = false
    const pre = document.createElement('pre')
    pre.textContent = props.source
    if (!error) {
      pane.append(pre)
      return
    }
    const details = document.createElement('details')
    const summary = document.createElement('summary')
    summary.textContent = 'Unable to display visual · ' + error.message
    details.append(summary, pre)
    pane.append(details)
    props.onError?.(error)
  }

  function layout() {
    const width = pane.clientWidth
    return {
      theme: props.theme,
      isMobile: width < 480,
      activeBreakpoints: Object.keys(breakpoints).filter(k => width >= breakpoints[k]),
    }
  }

  function draw({ tree, interval }) {
    clearTimeout(timer)
    const draft = runner && props.onDraft ? input => props.onDraft?.(input) : undefined
    view.draw(tree, props.theme === 'dark', draft)
    if (runner && interval) timer = setTimeout(() => refresh(true), interval)
  }

  function refresh(tick = false) {
    if (!runner) return
    const data = layout()
    const key = JSON.stringify(data)
    if (!tick && key === mediaKey) return
    mediaKey = key
    try { draw(runner.refresh(data)) } catch (error) { showSource(error) }
  }

  function dispatch(handle, value) {
    if (!runner) return
    try { draw(runner.dispatch(handle, value)) } catch (error) { showSource(error) }
  }

  function preview() {
    timer = undefined
    // Only preview complete children. An unfinished expression must leave
    // the last valid frame visible. A preview never owns a live VM or clock.
    let snapshot
    try {
      const source = previewSource(props.source)
      if (!source || source === lastPreview) return
      const sample = new LocalRunner(compile(source), layout())
      snapshot = sample.getSnapshot()
      sample.dispose()
      lastPreview = source
    } catch {
      return
    }
    try { draw(snapshot) } catch (error) { showSource(error) }
  }

  function update(patch) {
    if (disposed) return
    const old = props
    props = { ...props, ...patch }
    props.phase ??= 'ready'
    props.theme ??= 'light'
    pane.dataset.theme = props.theme
    if (old?.phase === props.phase) {
      if (props.phase === 'preview' && view) {
        if (old.source === props.source && old.theme === props.theme) return
        if (old.theme !== props.theme) lastPreview = undefined
        // Coalesce deltas without restarting the wait on every token.
        timer ??= setTimeout(preview, PREVIEW_INTERVAL_MS)
        return
      }
      if (old.source === props.source) {
        if (old.theme !== props.theme) refresh()
        else if (runner && !!old.onDraft !== !!props.onDraft) draw(runner.getSnapshot())
        return
      }
    }

    if (props.phase === 'interrupted') return showSource()
    reset()
    pane.inert = props.phase === 'preview'
    view = createRenderer(pane, dispatch, showSource)
    if (props.phase === 'preview') return preview()
    try {
      const data = layout()
      mediaKey = JSON.stringify(data)
      runner = new LocalRunner(compile(props.source), data)
      draw(runner.getSnapshot())
      observer.observe(pane)
    } catch (error) {
      showSource(error)
    }
  }

  update(options)
  return {
    update,
    dispose() {
      disposed = true
      reset()
      pane.remove()
    },
  }
}
