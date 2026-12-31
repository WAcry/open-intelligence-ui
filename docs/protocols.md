# Connect a chat host

Choose the integration point your application already controls. The same DIL program can travel inside a chat message or through a tool. Keep the original program in the transcript. Each reader has their own local inputs.

| Your application already supports | Start with | What crosses the boundary |
| --- | --- | --- |
| MCP tools and embedded apps | [MCP Apps](#mcp-apps) | One tool call, an HTML resource and a text result |
| A browser or desktop WebView | [Web Component](embedding.md#web-component) | Source in, optional draft events out |
| Native A2UI controls | [A2UI 1.0](#a2ui-10) | Basic Catalog components, data bindings and actions |
| AG-UI or ACP chat events | [Message streams](#message-streams) | Assistant text, original offsets and fence phases |
| A terminal or image surface | [Terminal guide](terminal.md) | Text rows, keys, SVG, PNG or a terminal graphics protocol |

The playground keeps one live session across views. Set a 75-minute exposure in the web view, then switch views. Both the native reader and the text terminal show the same 18.75° rotation. You can keep adjusting the exposure in either view.

| A2UI Basic Catalog | Keyboard terminal |
| --- | --- |
| ![Native A2UI slider at 75 minutes with a diagram of star trails](native.png) | ![Terminal panel with the same exposure, angle and follow-up action](terminal.png) |

## MCP Apps

Use the [MCP Apps extension](https://modelcontextprotocol.io/extensions/apps/overview) to put a visual in a client that already displays tool views. Build the checkout with `npm ci`. For a client that takes a JSON server list, replace the path below with the absolute path to the checkout.

```json
{
  "mcpServers": {
    "visuals": {
      "command": "node",
      "args": ["/path/to/open-intelligence-ui/bin/oiui.js", "mcp"]
    }
  }
}
```

Ask the assistant to use `render_visual` to show how many eight-slice pizzas to order for a variable number of guests. The tool accepts two strings.

- `summary` gives the main conclusion in one sentence.
- `source` contains the DIL program without a Markdown fence.

The server reads and writes MCP over stdio. It registers one read-only tool and one self-contained `ui://open-intelligence-ui/visual.html` resource with the MIME type `text/html;profile=mcp-app`. To add both to an existing TypeScript SDK v2 server, call the registration function before connecting its transport.

```js
import { McpServer } from '@modelcontextprotocol/server'
import { registerVisualTool } from 'open-intelligence-ui/mcp'

const server = new McpServer({ name: 'charts', version: '1.0.0' })
registerVisualTool(server)
```

The app registers its listeners before connecting to the host. It can draw a preview as the tool arguments arrive. Previews are inert. Complete input starts a local session. A matching tool result keeps the current inputs. The host supplies theme changes and receives size updates. Teardown releases the view. A follow-up opens a local, editable draft for the reader to copy.

The tool returns a summary and initial values in `content`. The program and initial frame travel in private result metadata for the app. A host can restore a card from the result alone if it retains `_meta`. Hosts that allow scripts but block WebAssembly get a still frame with a text alternative. Ordinary MCP clients can use the text result. No external asset server, browser automation package or model API key is required.

## A2UI 1.0

Use this adapter when the host owns its widgets. It produces [A2UI 1.0](https://a2ui.org/specification/v1.0-a2ui/) messages for the [Basic Catalog](https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json). DIL runs on the side that created the surface. The renderer receives component definitions and values. It never has to execute the program.

```js
import { createA2UI } from 'open-intelligence-ui/a2ui'

const card = createA2UI(source, { surfaceId: 'answer_42' })
send(card.initial) // createSurface includes components and the initial data model

function onRendererAction(message) {
  for (const update of card.handle(message)) send(update)
}

function close() {
  send(card.dispose()) // deleteSurface
}
```

Use a unique `surfaceId` for each visible block. Route only that surface's version 1.0 action messages to `handle`. Send all returned messages in order.

**Remote controls.** The default mode adds an Update button for editable fields. A slider writes to the renderer's local data model. Update submits the edits together. Other buttons also apply pending edits before running their own action. The reader can drag freely without sending each movement across the connection.

**Local controls.** Pass `live: true` and subscribe to `/inputs` in the renderer. Forward the current object to `card.update(inputs)` and apply the resulting messages. This removes the Update button. See the [working Lit reader](../examples/a2ui/reader.js) for the full lifecycle. The example uses `@a2ui/lit` and `@a2ui/web_core`. These packages are only needed by that example.

**Updates.** Values use data bindings so the focused control survives a calculation. Layout changes can emit `updateComponents`. If a component disappears, the adapter emits `deleteSurface` followed by `createSurface` for the same id. Reattach the reader and its subscriptions on creation. The program retains its state throughout.

| DIL content | Basic Catalog view |
| --- | --- |
| Cards, columns, rows, titles and metrics | Native containers and text. Grids stack vertically. |
| Controlled sliders, checkboxes, choices, text, date and time fields | Native bound inputs. Selection values keep their original DIL types. |
| Buttons and follow-ups | Standard actions. Drafts require an explicit `onDraft` callback. |
| SVG, raster images and bars | Embedded image data and descriptions. Set `images: false` for a reader without data URI support. |
| Line charts and grouped bars | The Chart and Values tabs share the live inputs. Values stay available as native rows. |
| Other charts and tables | Native rows of values. Wide tables stack labeled values. |

The SVG chart view handles up to four line series or four grouped bar series on a common numeric scale. It uses straight line segments between samples. Dense bars, stacked or mixed series and charts with missing values stay in the data view. The same [SVG output](terminal.md#export-a-visual) works without a browser.

The adapter covers these common controls. It does not implement a general A2UI reader, custom catalogs, timed animation, canvas events or every web-only interaction. Use the web renderer for those DIL features.

### Native processes

A host written in another language can start `oiui stdio`. The outer JSON line belongs to the helper process. Each entry in `messages` is an A2UI message that the host can forward directly.

```jsonl
{"op":"open","renderer":"a2ui","id":"totals","source":"const [n,set]=useState(1); return <card><slider label=\"Boxes\" value={n} onChange={set}/><metric label=\"Weight\" value={2*n} suffix=\" kg\"/></card>"}
```

- For each renderer action, write `{ op: "action", id, message }` as JSON. Pass the entire action envelope in `message`.
- For live editing, set `live: true` when opening the surface and write `{ op: "change", id, inputs }` on data changes.
- Forward `messages` in every response, including the response to `{ op: "close", id }`. A response may also carry `error` or an opt-in `draft`. See the [line protocol](terminal.md#drive-a-session-from-another-language).

## Message streams

[AG-UI](https://docs.ag-ui.com/concepts/events) and [Agent Client Protocol v1](https://agentclientprotocol.com/protocol/v1/prompt-turn) can carry a Markdown reply. Use the corresponding reader after your transport has decoded the events. The readers extract assistant text only. They ignore tool output, reasoning and user text.

```js
import { createAGUIStream, createACPStream } from 'open-intelligence-ui/stream'

function onMessage({ messageId, markdown, streaming, blocks }) {
  transcript.update(messageId, { markdown, streaming, blocks })
}

// For AG-UI, pass decoded events.
const ag = createAGUIStream({ onMessage })
ag.push({ type: 'TEXT_MESSAGE_CHUNK', messageId: 'm', delta: '~~~dil\n<text>Hi</text>\n~~~' })
ag.finish()

// For ACP, pass the params of session/update for one prompt turn.
const acp = createACPStream({ sessionId: 's', turnId: 't', onMessage })
acp.push({ sessionId: 's', update: {
  sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'An answer' },
} })
acp.finish()
```

Each callback replaces the current message. Keep one mounted view per `(messageId, block.start)`. Pass `source` and `phase` from each block to that view. Body text, code samples and other languages stay with the host. The offsets are UTF-16 string indexes into the original Markdown, with an exclusive end. For nested lists and blockquotes use the [Markdown plugin](embedding.md#markdown) to keep the parent structure.

- AG-UI accepts `TEXT_MESSAGE_START`, `TEXT_MESSAGE_CONTENT`, `TEXT_MESSAGE_END` and compact `TEXT_MESSAGE_CHUNK` events. The first compact chunk needs an id. Explicit messages can interleave. Each reader follows the parent run unless given a specific `subagentRunId`. `RUN_FINISHED` and `RUN_ERROR` finish open messages.
- ACP accepts text in `agent_message_chunk`. A change of message id, a non-text block, a user message or a tool call separates text fragments. The reader makes a stable local id from the turn, the optional protocol id and the part number. Call `finish()` when the prompt returns or is cancelled.
- Updates coalesce for up to 100 ms. Use `flush()` to paint the current preview immediately. Call `finish()` on transport disconnect. A closed fence stays interactive when a later fence is interrupted. An unfinished fence becomes source text.

The readers operate on message events. They do not open network connections, process arbitrary state patches or treat Markdown as a general RPC format.
