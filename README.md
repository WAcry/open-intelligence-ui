# Open Intelligence UI

**Interactive diagrams, charts and calculators in Markdown conversations.**

An assistant writes a fenced `dil` block. The reader moves a slider, changes a setting or asks a follow-up about the result. Calculations run locally. The original Markdown is enough to replay the visual later, even offline.

![The same editable star trail program running in the Web playground](docs/playground.png)

## Try it

Use Node.js 22.12 or later for the examples. From a checkout, run:

```sh
git clone https://github.com/WAcry/open-intelligence-ui.git
cd open-intelligence-ui
npm ci
npm run build
```

Open `dist/playground.html` in a browser. Drag the exposure slider, switch to the terminal, edit the program or interrupt a simulated stream. Everything runs from the file.

To render a program directly from the checkout:

```sh
node bin/oiui.js render examples/visuals/cost.dil
node bin/oiui.js render examples/visuals/star-trails.dil --format html > stars.html
```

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

| Host | Entry point | Example or guide |
| --- | --- | --- |
| Browser | `/web`, `/style.css` | [DOM, themes and streaming](docs/embedding.md) |
| React | `/react` | [Visual component](docs/embedding.md#react) |
| Markdown | `/remark` | [Find real fences and track their boundaries](docs/embedding.md#markdown) |
| Text terminal | `/terminal` | [Keyboard controls](docs/terminal.md) · [Pi extension](examples/pi/) |
| Tern | `/tern` | [Native TSP components](examples/tern/) |
| Rust, Go, Python and other hosts | `oiui stdio` | [Line protocol](docs/terminal.md#drive-a-session-from-another-language) |
| Image or file viewer | `oiui render` | [PNG, SVG, HTML, Kitty, iTerm2 and ACP](docs/terminal.md#export-a-visual) |
| Custom renderer | `/core`, `/svg` | [Session API](docs/embedding.md#custom-renderers) |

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

Run `npm run build` after changing the runtime or examples to refresh the standalone files. The tests exercise the compiler, model examples, browser, React, terminal, TSP and CLI.

[MIT license](LICENSE)
