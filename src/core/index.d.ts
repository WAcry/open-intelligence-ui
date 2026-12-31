export type Theme = 'light' | 'dark'
export interface Draft { title: string; text: string }
export interface Environment {
  theme?: Theme
  activeBreakpoints?: string[]
  isMobile?: boolean
  now?: number
}
export interface Program { code: string }
export interface Handle { id: number }
export interface Component {
  type: string
  key: number
  localKey?: string
  props: Record<string, unknown>
  children: (string | Component)[]
}
export interface Snapshot { tree: Component; interval: number | null }
export interface Session {
  readonly source: string
  snapshot(): Snapshot
  dispatch(handle: Handle, value?: unknown): Snapshot
  refresh(data?: Environment): Snapshot
  dispose(): void
}
export class DilError extends Error { line?: number; column?: number }
export function createSession(source: string, environment?: Environment): Session
export function compile(source: string): Program
export function previewSource(source: string): string | null
export class LocalRunner {
  constructor(program: Program, environment?: Environment)
  getSnapshot(): Snapshot
  dispatch(handle: Handle, value?: unknown): Snapshot
  refresh(data?: Environment): Snapshot
  dispose(): void
}
