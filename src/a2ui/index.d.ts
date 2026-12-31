import type { Theme, Draft, Session } from '../core/index.js'

interface NativeComponent {
  id: string
  component: string
  [key: string]: unknown
}
export type Inputs = Record<string, number | string | string[] | boolean>
export interface CreateSurface {
  version: '1.0'
  createSurface: {
    surfaceId: string
    catalogId: string
    components: NativeComponent[]
    dataModel: { inputs: Inputs; values: Record<string, string | Record<string, string>[]> }
  }
}
export type DeleteSurface = { version: '1.0'; deleteSurface: { surfaceId: string } }
export type Update =
  | CreateSurface | DeleteSurface
  | { version: '1.0'; updateDataModel: { surfaceId: string; path: string; value: unknown } }
  | { version: '1.0'; updateComponents: { surfaceId: string; components: NativeComponent[] } }
export interface Action {
  version: '1.0'
  action: {
    name: string
    surfaceId: string
    sourceComponentId: string
    timestamp: string
    context: Record<string, unknown>
  }
}
export interface A2UISurface {
  initial: CreateSurface
  update(inputs: Inputs): Update[]
  handle(message: Action): Update[]
  dispose(): DeleteSurface
}
export function createA2UI(source: string | Session, options: {
  surfaceId: string
  theme?: Theme
  images?: boolean
  live?: boolean
  onDraft?: (draft: Draft) => void
}): A2UISurface
