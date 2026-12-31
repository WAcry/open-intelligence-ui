import type { Component, Draft, Session, Snapshot, Theme } from '../core/index.js'
export function textSnapshot(tree: Component, columns?: number): string
export type Key = 'tab' | 'shift-tab' | 'up' | 'down' | 'left' | 'right' | 'enter' | 'space'
export interface Terminal {
  render(columns: number): string[]
  input(key: Key): boolean
  snapshot(): Snapshot
  dispose(): void
}
export function createTerminal(source: string | Session, options?: {
  onDraft?: (draft: Draft) => void
  theme?: Theme
}): Terminal
