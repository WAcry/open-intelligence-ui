import type { Draft, Snapshot, Theme } from '../core/index.js'
export type Key = 'tab' | 'shift-tab' | 'up' | 'down' | 'left' | 'right' | 'enter' | 'space'
export interface Terminal {
  render(columns: number): string[]
  input(key: Key): boolean
  snapshot(): Snapshot
  dispose(): void
}
export function createTerminal(source: string, options?: {
  onDraft?: (draft: Draft) => void
  theme?: Theme
}): Terminal
