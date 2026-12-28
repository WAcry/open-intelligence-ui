/// <reference lib="esnext.disposable" />
import type { Session as TernSession, Node } from '@stencil-hq/tern'
import type { Component, Handle, Draft } from '../core/index.js'

export function createTernView(options: {
  terminal: TernSession
  dispatch: (handle: Handle, value?: unknown) => void
  onDraft?: (draft: Draft) => void
}): (tree: Component) => Node
export function showVisual(terminal: TernSession, source: string): Promise<void>
