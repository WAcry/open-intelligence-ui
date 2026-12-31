import type { Draft, Snapshot } from '../core/index.js'

export interface VisualElement extends HTMLElement {
  source: string
  snapshot?: Snapshot
}
declare global {
  interface HTMLElementTagNameMap { 'oiui-visual': VisualElement }
  interface HTMLElementEventMap {
    'oiui-ready': CustomEvent<void>
    'oiui-draft': CustomEvent<Draft>
    'oiui-error': CustomEvent<{ message: string }>
  }
}
