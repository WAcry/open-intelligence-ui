import { createElement, useEffect, useRef } from 'react'
import { mount } from '../web/index.js'

export function Visual({ source, phase = 'ready', theme = 'light', onDraft, onError, onReady, ...attrs }) {
  const host = useRef(null)
  const view = useRef(null)
  useEffect(() => {
    const options = { source, phase, theme, onDraft, onError, onReady }
    if (view.current) view.current.update(options)
    else view.current = mount(host.current, options)
  }, [source, phase, theme, onDraft, onError, onReady])
  useEffect(() => () => {
    view.current?.dispose()
    view.current = null
  }, [])
  return createElement('div', { ...attrs, ref: host })
}
