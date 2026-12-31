import type { Phase } from '../web/index.js'
export function remarkVisuals(): void
export function extractVisuals(markdown: string, options?: { streaming?: boolean }): Array<{
  source: string
  phase: Phase
}>
export interface VisualSpan {
  source: string
  phase: Phase
  start: number
  end: number
}
export function visualSpans(markdown: string, options?: { streaming?: boolean }): VisualSpan[]
