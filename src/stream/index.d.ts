import type { VisualSpan } from '../remark/index.js'
export interface MessageFrame {
  messageId: string
  markdown: string
  streaming: boolean
  blocks: VisualSpan[]
}
export interface VisualStream<Event> {
  push(event: Event): void
  flush(): void
  finish(): void
}
export interface AGUIEvent {
  type: string
  subagentRunId?: string
  messageId?: string
  role?: string
  delta?: unknown
}
export interface ACPNotification {
  sessionId: string
  update: {
    sessionUpdate: string
    messageId?: string | null
    content?: unknown
  }
}
export function createAGUIStream(options: {
  onMessage(frame: MessageFrame): void
  subagentRunId?: string
}): VisualStream<AGUIEvent>
export function createACPStream(options: {
  onMessage(frame: MessageFrame): void
  sessionId: string
  turnId: string
}): VisualStream<ACPNotification>
