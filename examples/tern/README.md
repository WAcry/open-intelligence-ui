# Native Tern example

Run this example from the repository with Node 22 or newer. Install the root dependencies first. In a [Tern](https://github.com/stencil-hq/tern) pane, run these commands from the repository root.

```sh
node examples/tern/demo.js
node examples/tern/demo.js examples/visuals/cooling.dil
```

Release the slider to update the figure. The star trails example can also preview a follow-up with the selected exposure. It sends nothing. Press Esc or Ctrl+C to leave. Without a Tern Surface Protocol (TSP) connection the command prints a text snapshot.

## Embed in an existing TSP app

Install the optional `@stencil-hq/tern` peer (tested with 1.0.5). Use [createTernView](../../src/tern/index.js) once per block with the host's connected SDK session. Include the returned node in your normal render loop. Keep ownership of the terminal input, surface and event loop in the host.

```js
import { createSession } from 'open-intelligence-ui/core'
import { createTernView } from 'open-intelligence-ui/tern'

const session = createSession(source)
const view = createTernView({
  terminal,
  dispatch: (handle, value) => {
    session.dispatch(handle, value)
    redraw()
  },
  onDraft: ({ text }) => composer.review(text),
})

function redraw() {
  surface.render(view(session.snapshot().tree))
}

redraw()
// Call session.dispose() when the block leaves the conversation.
```

Omit `onDraft` in a read-only viewer. The adapter maps the sample vocabulary to Tern cards, text, meters, charts, sliders, switches and buttons. SVG goes through the SDK's image blob channel with a text alternative above [Tern's 256 KiB limit](https://docs.stencil.so/tern/elements/data.html#image). This small example supports state changes on input. It does not schedule animations or install a Markdown handler in other apps.

## Test

Run `node --test tests/tern.mjs` from the repository root. The real SDK connects to an in-memory terminal. A single input packet changes exposure twice and clicks the follow-up. The test checks the new SVG blobs, values and draft in the outgoing frames.
