import { createTernView } from 'open-intelligence-ui/tern'
import type { Session as TernSession } from '@stencil-hq/tern'
import { createSession } from 'open-intelligence-ui'
import { mount } from 'open-intelligence-ui/web'
import { createTerminal } from 'open-intelligence-ui/terminal'
import { getInstructions } from 'open-intelligence-ui/prompt'
import { extractVisuals, remarkVisuals } from 'open-intelligence-ui/remark'
import { Visual } from 'open-intelligence-ui/react'
import { serializeSvg } from 'open-intelligence-ui/svg'
import { createElement } from 'react'
import { unified } from 'unified'
import markdown from 'remark-parse'

const guide = getInstructions({ target: 'web', followUp: true })
const { source, phase } = extractVisuals(guide)[0]
unified().use(markdown).use(remarkVisuals).parse(guide)
const view = mount(document.body, { source, phase, onDraft: draft => console.log(draft.text) })
view.update({ theme: 'dark' })
view.dispose()
createElement(Visual, { source, phase, onError: (error: Error) => console.error(error) })
const panel = createTerminal(source)
panel.input('left')
panel.dispose()
const session = createSession(source)
if (session.snapshot().tree.type === 'svg') serializeSvg(session.snapshot().tree)
session.dispose()

declare const terminal: TernSession
const native = createSession(source)
const node = createTernView({ terminal, dispatch: native.dispatch })
node(native.snapshot().tree)
native.dispose()
