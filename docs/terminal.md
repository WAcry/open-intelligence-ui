# Terminal integration

The chat application knows who wrote a message and where a code fence ends. The terminal emulator draws the application's output and returns input. Pick the boundary you control.

| What you control | How to integrate |
| --- | --- |
| A JavaScript TUI with a custom panel | Use `createTerminal` and forward keys while that panel has focus. [Pi extension](../examples/pi/) |
| A Tern application | Map the session tree to [Tern Surface Protocol](https://docs.stencil.so/tern/protocol/) controls. [Tern example](../examples/tern/) |
| A native TUI written in Rust, Go, Python or another language | Start `oiui stdio` and display its lines. Ask for SVG alongside text when supported. |
| An agent that can send images over ACP | Return an [ACP image content block](https://agentclientprotocol.com/protocol/v1/content). It represents one frame. |
| A terminal command with exclusive ownership of stdout | Request [Kitty graphics](https://sw.kovidgoyal.net/kitty/graphics-protocol/) or [iTerm2 inline images](https://iterm2.com/documentation-images.html) explicitly. |
| Only a transcript or file attachment | Save a PNG, a self-contained HTML viewer or the source. |

A graphics protocol puts pixels in a terminal. The chat application still decides how to identify a visual, focus it, route input and redraw it. TSP carries native components and events, but only applications that speak TSP can use them. Never put raw terminal escape sequences into Markdown or a tool result.

## Text controls

```js
import { createTerminal } from 'open-intelligence-ui/terminal'

const panel = createTerminal(source, { onDraft: ({ text }) => editor.review(text) })
const lines = panel.render(64)
if (panel.input('right')) redraw(panel.render(64))
panel.dispose()
```

Use `tab`, `shift-tab`, `up` and `down` for focus, `left` and `right` to change a slider or selection, and `enter` or `space` to activate a control. Handle Escape in the host. A false return leaves the key to the host. Call `render(columns)` again on resize.

The text renderer supports controlled sliders, selects, radio groups, checkboxes and buttons. It lays out labels, values, bars and tables. Charts use their source data. Images and SVG use authored descriptions. Text-entry fields are read-only, and this renderer does not schedule animations. A host can use `panel.snapshot()` for additional graphics. Omitting `onDraft` removes draft actions, while local calculations still work.

## Drive a session from another language

Start `oiui stdio` once and keep its stdin open. In a source checkout use `node bin/oiui.js stdio`. Send one UTF-8 JSON object per line and read one response per request, in order. Each non-empty string id identifies one block. The host routes keystrokes to the focused block and paints the result.

```jsonl
{"op":"open","id":"a","columns":60,"source":"const [n,set]=useState(4); return <slider label=\"Units\" min={1} max={10} value={n} onChange={set}/>"}
{"op":"key","id":"a","key":"right"}
{"op":"resize","id":"a","columns":40}
{"op":"close","id":"a"}
```

- `open` accepts raw DIL in `source`, `columns` (1–4096, default 80), optional `theme` (`light` or `dark`), `drafts` and `svg` (both default false).
- `open`, `key` and `resize` return `id` and plain text `lines`. With `svg: true`, `images` contains standalone SVG strings in document order. It omits browser-only charts. The lines still contain the text alternatives.
- A `key` reply also includes `handled`. With drafts enabled, activating a follow-up produces a one-time `draft` with `title` and `text`. Let the user edit or cancel it.
- `close` returns `id` and `closed: true`. EOF frees all sessions. Errors return `error` and the block id if available. Keep the original source for recovery.

See the [Python example](../examples/stdio.py). This is an experimental local interface. It sends full frames, so leave graphics disabled for text-only applications.

## Export a visual

```sh
node bin/oiui.js render examples/visuals/star-trails.dil --format svg > sky.svg
node bin/oiui.js render examples/visuals/star-trails.dil --format html > stars.html
npx playwright install chromium
node bin/oiui.js render examples/visuals/star-trails.dil --format png --width 640 > stars.png
```

The CLI accepts a raw DIL file, or `-` for stdin. Add `--dark` for the dark theme. Text is the default. SVG exports a single drawing, without the surrounding controls. HTML embeds an offline viewer with local interaction. A complete PNG and the `kitty`, `iterm2` and `acp` formats use Playwright and Chromium. Consumers outside the checkout need to install the optional `playwright` peer first. The image width range is 160–4096 pixels. Use an image format only if the receiving application can display it. The CLI does not negotiate capabilities or wrap graphics for multiplexers.

## Codex TUI

For a local workspace with image previews, an assistant can save a PNG with the CLI and link to it in the reply, for example `![Star trails](/absolute/path/stars.png)`. A link to the HTML file provides a separate interactive view. File visibility and terminal image support depend on the host. No Codex patch is needed to produce these files.

In [Codex 0.180.0's Markdown renderer](https://github.com/openai/codex/blob/cc8ab2ea5654c15673ca3095fee461c88429a0c3/codex-rs/tui/src/markdown_render.rs#L1290-L1319), closed Mermaid fences get a dedicated path. A new inline DIL integration would need an equivalent block handler. The [transcript image layout](https://github.com/openai/codex/blob/cc8ab2ea5654c15673ca3095fee461c88429a0c3/codex-rs/tui/src/transcript_view/layout.rs#L552-L557) already owns image placement. A practical integration would keep a static summary in scrollback and open the selected block in a focused panel using the stdio interface. Keep the parent TUI in charge of input and image placement. Simply running an existing chat application inside Tern does not install a fence handler.
