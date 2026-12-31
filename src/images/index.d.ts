import type { Snapshot, Theme } from '../core/index.js'
export type ImageProtocol = 'kitty' | 'iterm2' | 'sixel'
export function terminalFormat(options?: {
  isTTY?: boolean
  env?: Record<string, string | undefined>
}): ImageProtocol | 'text'
export function terminalImage(png: Uint8Array, format: ImageProtocol, options?: { columns?: number }): string
export function acpImage(png: Uint8Array): { type: 'image'; mimeType: 'image/png'; data: string }
export interface ImageOptions { width?: number; theme?: Theme }
export interface PngRenderer {
  render(input: string | Snapshot, options?: ImageOptions): Promise<Uint8Array>
  dispose(): Promise<void>
}
export function createPngRenderer(): Promise<PngRenderer>
export function renderPng(input: string | Snapshot, options?: ImageOptions): Promise<Uint8Array>
export function renderDocument(source: string, theme?: Theme): Promise<string>
