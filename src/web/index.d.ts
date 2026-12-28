import type { Draft, Theme } from '../core/index.js'
export type Phase = 'ready' | 'preview' | 'interrupted'
export interface VisualOptions {
  source: string
  phase?: Phase
  theme?: Theme
  onError?: (error: Error) => void
  onDraft?: (draft: Draft) => void
}
export interface View {
  update(patch: Partial<VisualOptions>): void
  dispose(): void
}
export function mount(container: HTMLElement, options: VisualOptions): View
