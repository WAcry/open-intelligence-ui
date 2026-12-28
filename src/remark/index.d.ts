import type { Phase } from '../web/index.js'
export function remarkVisuals(): void
export function extractVisuals(markdown: string, options?: { streaming?: boolean }): Array<{
  source: string
  phase: Phase
}>
