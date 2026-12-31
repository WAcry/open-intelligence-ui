import type { Draft, Session, Theme } from '../core/index.js'
export type Phase = 'ready' | 'preview' | 'interrupted'
export interface VisualOptions {
  source: string | Session
  phase?: Phase
  theme?: Theme
  onReady?: () => void
  onError?: (error: Error) => void
  onDraft?: (draft: Draft) => void
}
export interface View {
  update(patch: Partial<VisualOptions>): void
  dispose(): void
}
export function mount(container: HTMLElement | ShadowRoot, options: VisualOptions): View
