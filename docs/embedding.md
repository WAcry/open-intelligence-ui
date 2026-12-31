# Embed a visual

Keep the original Markdown in the transcript. Assign one view to each assistant-authored DIL fence. Do not execute user messages, quoted code samples, raw HTML, reasoning or tool output. Use the host's existing code renderer for other languages.

## Markdown

If your parser already reports fence boundaries, pass the raw body of a `dil` block and its phase directly to the renderer. For a complete Markdown message, the standalone helper returns the blocks in document order.

```js
import { extractVisuals } from 'open-intelligence-ui/remark'

const blocks = extractVisuals(message.text, { streaming: message.inProgress })
```

For a unified/remark pipeline, call `.use(remarkVisuals)` from the same entry before parsing. On fenced code nodes, `node.data.hProperties.dataOiuiFence` is `open` or `closed`. Check `node.lang === 'dil'` and pass `node.value` to the visual. Use the parser's original input, before any streaming repair has synthesized closing delimiters.

| Fence | Phase | View |
| --- | --- | --- |
| Open, still streaming | `preview` | Completed children appear with controls disabled. Incomplete expressions keep the last good preview. |
| Closed | `ready` | Start a live session immediately, even while the rest of the reply streams. |
| Open, stream ended | `interrupted` | Show the original source. |

At the very end of a live stream a closing delimiter can still gain a non-space character. The extraction helpers wait for a newline or message completion at that boundary. `visualSpans(markdown, options)` also returns the original `start` and `end` offsets. See [AG-UI and ACP](protocols.md#message-streams) for streaming readers.

The phase belongs to one block. For example, if the second block stops halfway through, the first remains interactive. A failure in a closed block exposes its source and a diagnostic. An unknown language stays ordinary code.

## Web Component

Copy `dist/oiui.js` into the host's static assets and load it as a module from the same origin. For a single file that opens directly from disk, [export an HTML viewer](terminal.md#export-a-visual). The file includes the renderer, styles, math fonts and WebAssembly runtime. With a bundler you can use `import 'open-intelligence-ui/element'` instead.

```html
<oiui-visual id="order" drafts></oiui-visual>
<script type="module">
  import './oiui.js'
  const card = document.querySelector('#order')
  card.addEventListener('oiui-error', event => console.warn(event.detail.message))
  card.addEventListener('oiui-draft', event => console.log(event.detail.text))
  card.source = 'const [n, set] = useState(2); return <card><slider label="Boxes" min={1} max={10} value={n} onChange={set}/><metric label="Weight" value={n * 2} suffix=" kg"/><follow-up prompt={"How should I pack " + n + " boxes?"}>Ask about packing</follow-up></card>'
</script>
```

Pass the program as a string property. Keep it out of HTML markup. This also works if a host sets the property before the element definition arrives. The element uses a shadow root and inherits the theme variables below.

| Host action | Result |
| --- | --- |
| Set `theme="light"` or `theme="dark"` | Overrides the system preference. Remove the attribute to follow the system. |
| Set `phase="preview"`, `"ready"` or `"interrupted"` | Uses the same stages as Markdown. The default is ready. Change phase and source in the same task to apply them together. |
| Listen for `oiui-ready` or `oiui-error` | A new program has drawn its first live frame or the view reports a diagnostic. |
| Opt in with the `drafts` attribute | `oiui-draft` bubbles with `detail.title` and `detail.text` for the host to review. |
| Set `card.snapshot = session.snapshot()` | Show one inert frame without starting a VM. Set `card.source` to return to a live program. |
| Remove the element | Releases its session after the current task. A synchronous move preserves state. |

If a WebView disallows WebAssembly, supply a snapshot from a host that has already run the program. Include an accessible description or the output of `textSnapshot(frame.tree)` from `open-intelligence-ui/terminal` next to it. Keep snapshots transient and use the source for later replay.

## Web

Load the renderer once a visual is present. The browser needs ESM, WebAssembly, top-level await, ResizeObserver and modern CSS. Keep CSS imports in the host's stylesheet entry. If you use math, include the KaTeX stylesheet and its fonts in your bundle.

```js
import 'open-intelligence-ui/style.css'
import 'katex/dist/katex.min.css' // optional

const { mount } = await import('open-intelligence-ui/web')
const view = mount(container, {
  source: block.source,
  phase: block.phase,
  theme: 'light',
  onDraft: canWrite ? ({ title, text }) => composer.review(title, text) : undefined,
  onError: error => console.warn(error.message),
})

// Update the same view as this fence grows.
view.update({ source: next.source, phase: next.phase })
// Remove draft access without resetting local state.
view.update({ onDraft: undefined })
view.dispose()
```

The default phase is `ready`. The default theme is `light`. Call `update({theme: 'dark'})` to change it. A change to the source of a ready block starts a new session. Keep a stable view per block to retain keyboard focus and edited values. Unmounting disposes its state.

The containing element can override colors and typography.

```css
.chat-figure {
  --oiui-accent: #4465d0;
  --oiui-font: system-ui, sans-serif;
  --oiui-mono: ui-monospace, monospace;
}
```

Other theme variables include `--oiui-background`, `--oiui-card`, `--oiui-foreground`, `--oiui-muted`, `--oiui-border`, `--oiui-control`, `--oiui-inverse`, `--oiui-success`, `--oiui-warning` and `--oiui-danger`.

## React

Use React 18 or newer and load the CSS once. The component owns its mount and cleanup. Use the message and the position of the fence for a stable key. Avoid using the changing source text as a key.

```jsx
import { Visual } from 'open-intelligence-ui/react'
import 'open-intelligence-ui/style.css'

function Figure({ block, theme, reviewDraft }) {
  return <Visual source={block.source} phase={block.phase}
    theme={theme} onDraft={reviewDraft} className="chat-figure" />
}
```

## Authoring

The compact prompt can be injected without loading the runtime. Choose a target based on the user's display and enable follow-ups only when the host accepts drafts.

```js
import { getInstructions } from 'open-intelligence-ui/prompt'

const instructions = getInstructions({ target: 'terminal', followUp: true })
```

The longer [skill](../skills/open-intelligence-ui/SKILL.md) includes topic references. Use it with hosts that discover skills. No tool endpoint or particular model is required.

## Move a live session between views

Pass a source string when one view owns the visual. Pass a session when a reader can switch renderers. Only one renderer should be active for a session at a time. The next renderer recalculates layout and binds new controls to the existing state.

```js
import { createSession } from 'open-intelligence-ui'
import { createTerminal } from 'open-intelligence-ui/terminal'
import { createA2UI } from 'open-intelligence-ui/a2ui'
import { mount } from 'open-intelligence-ui/web'

const session = createSession(source)
const panel = createTerminal(session)
panel.input('right')
panel.dispose()

const native = createA2UI(session, { surfaceId: 'order' })
send(native.initial)
send(native.dispose())

const web = mount(container, { source: session })
web.dispose()
session.dispose()
```

The host disposes a session it creates. A live session needs the ready phase. Use the source string for previews and interrupted messages. The [playground](../examples/playground/index.js) switches between three renderers without replaying the reader's keystrokes.

## Custom renderers

```js
import { createSession } from 'open-intelligence-ui/core'

const session = createSession('const [v,set] = useState(3); return <slider min={1} max={5} value={v} onChange={set}/>')
const { tree } = session.snapshot()
const slider = tree.children[0] // The root is a column.
session.dispatch(slider.props.onChange, 4)
session.refresh({ theme: 'dark', isMobile: false, activeBreakpoints: ['sm'] })
session.dispose()
```

Each snapshot has a `tree` and a suggested `interval` in milliseconds, or null for a still visual. A node has `type`, `props` and `children`. Children can also be strings. For animated visuals, schedule `refresh()` while visible and cancel the timer on disposal. Use `serializeSvg(svgNode, theme)` from `open-intelligence-ui/svg` for a standalone drawing with concrete colors.

Read event handles from the current frame. Dispatch triggers a new frame, and previous handles expire. Reconcile siblings by type and localKey if supplied, otherwise by type and sibling position. The numeric node key is a traversal index. Keep the original program for replay. A captured tree is a still frame. Its handles expire with the session.

Programs run in separate QuickJS contexts without host functions. The current limits include 128 Ki source characters, 32 MiB per runtime, an execution deadline of about 120 ms per draw, 4,096 component nodes and depth 80. The host still owns its UI, resource use, and the decision to render content. Leave external actions behind a user review step.
