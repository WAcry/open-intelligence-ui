# Open Intelligence UI

**Interactive diagrams, charts and calculators for chat applications.**

An assistant writes a small `dil` program in Markdown or calls `render_visual` through MCP. The reader can explore a result with a slider, a keyboard or the host's own controls. Calculations run locally. Each interaction works without another model call.

![The same editable star trail program running in the Web playground](docs/playground.png)

## Try it

Use Node.js 22.12 or later for the examples. Start from a checkout.

```sh
git clone https://github.com/WAcry/open-intelligence-ui.git
cd open-intelligence-ui
npm ci
npm run build
```

Open `dist/playground.html` in a browser. Set the exposure to 20 minutes. Switch between Web, A2UI and Terminal. The same session follows you. Try the arrow keys or replay an AG-UI stream. The file runs offline.

The [Test workflow](https://github.com/WAcry/open-intelligence-ui/actions/workflows/test.yml) also provides the playground and the standalone Web Component as build artifacts.

To try the command line, render a program directly from the checkout.

```sh
node bin/oiui.js render examples/visuals/cost.dil
node bin/oiui.js render examples/visuals/star-trails.dil --format html > stars.html
```

## Choose an integration

| Your host | Start here |
| --- | --- |
| MCP Apps client | [Add one stdio server](docs/protocols.md#mcp-apps). Clients without a view get a text result. |
| Browser or desktop WebView | [Load one script](docs/embedding.md#web-component) and set the `source` property on `<oiui-visual>`. |
| Native widgets | [A2UI 1.0 Basic Catalog](docs/protocols.md#a2ui-10) with local or submitted edits |
| Streaming chat | [AG-UI and ACP v1](docs/protocols.md#message-streams) for assistant text and per-block previews |
| Text and graphics terminals | [Keyboard panels](docs/terminal.md), [Tern](examples/tern/), [Kitty, iTerm2 and SIXEL](docs/terminal.md#export-a-visual) |
| Other languages | [Drive the helper process](docs/terminal.md#drive-a-session-from-another-language) with JSON lines |

## What the assistant writes

````markdown
At three slices per person, a group of five needs two eight-slice pizzas.

```dil
const [guests, setGuests] = useState(5)
return <card gap={3}>
  <slider label="Guests" min={1} max={20} value={guests} onChange={setGuests}/>
  <metric label="Pizzas to order" value={Math.ceil(guests * 3 / 8)}/>
</card>
```
````

Give the assistant the [authoring skill](skills/open-intelligence-ui/SKILL.md) or use `getInstructions()` from `open-intelligence-ui/prompt`. Both include runnable examples. The host chooses which assistant messages to render and whether to offer a draft action.

## Add it to an app

This is an early source release. To install it locally, run `npm pack` in the checkout and install the resulting `.tgz` in your application. Use an ESM bundler with top-level await and WebAssembly support.

```js
import { mount } from 'open-intelligence-ui/web'
import 'open-intelligence-ui/style.css'

// Pass the content of one closed assistant-authored dil fence.
const visual = mount(container, { source, theme: 'light' })
visual.update({ theme: 'dark' })
// When the message leaves the view:
visual.dispose()
```

See [DOM, React and Markdown](docs/embedding.md) for framework integration, [protocols](docs/protocols.md) for existing chat clients and [custom renderers](docs/embedding.md#custom-renderers) for the session API.

The compiler turns each program into a local QuickJS session. The renderer receives a component tree and short-lived event handles. The host controls focus, message storage and sending. A visual can prepare an editable draft. It cannot send a message by itself.

## Try a terminal

In Pi, load [the extension](examples/pi/) and run `/oiui demo`. In a Tern pane, run `node examples/tern/demo.js`. Tern draws its own controls and uses an SVG image for the sky.

![Tern displaying the native slider, updated rotation and a follow-up draft](docs/tern.png)

## Inspiration

OpenAI's [How we built Intelligent UI in ChatGPT](https://openai.com/index/how-we-built-intelligent-ui/) inspired the use of familiar Markdown, JavaScript and JSX, progressive rendering, and a shared runtime with platform-specific views. Open Intelligence UI is an independent implementation. It defines its own DIL vocabulary and compiles each block locally.

## Development

```sh
npx playwright install chromium
npm run typecheck
npm test
```

Run `npm run build` after changing the runtime or examples to refresh the standalone files. The tests cover the compiler, authoring examples, browser views, terminal protocols, MCP Apps, A2UI rendering and message streams.

[MIT license](LICENSE)
