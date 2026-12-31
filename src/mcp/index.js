import { readFile } from 'node:fs/promises'
import { z } from 'zod'
import { createSession } from '../core/index.js'
import { MAX_SOURCE } from '../core/grammar.js'
import { textSnapshot } from '../terminal/index.js'
import { viewer } from '../cli/viewer.js'

const resourceUri = 'ui://open-intelligence-ui/visual.html'
const mimeType = 'text/html;profile=mcp-app'

async function appResource() {
  const load = path => readFile(new URL(path, import.meta.url), 'utf8')
  const text = await viewer(await load('./app.html'), await load('../../dist/mcp.js'), await load('./style.css'))
  const ui = { csp: { connectDomains: [], resourceDomains: [] }, prefersBorder: false }
  return { contents: [{ uri: resourceUri, mimeType, text, _meta: { ui } }] }
}

function render({ source, summary }) {
  let session
  try {
    session = createSession(source)
    const snapshot = session.snapshot()
    const text = textSnapshot(snapshot.tree, 64)
    // Keep the program out of the model's context. Hosts can replay the card
    // with the result alone, even if they did not retain partial tool inputs.
    const details = text.length > 3000 ? text.slice(0, 3000) + '…' : text
    return {
      content: [{ type: 'text', text: [summary, details].filter(Boolean).join('\n\n') }],
      _meta: { oiui: { source, snapshot } },
    }
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error.message }] }
  } finally {
    session?.dispose()
  }
}

export function registerVisualTool(server) {
  server.registerResource('Interactive visual', resourceUri, { mimeType }, appResource)
  server.registerTool('render_visual', {
    title: 'Interactive visual',
    description: 'Show an interactive diagram, chart or calculator. State the main insight in summary. ' +
      'Use synchronous JavaScript and a single JSX root. No imports, DOM, CSS or network. ' +
      'Use card, title, text, row, col, metric and bar. Give svg a viewBox and ariaLabel. ' +
      'For a chart, provide data rows, an xAxis field and series with type, dataKey and label. ' +
      'A slider, checkbox or select passes the new value directly to onChange. Keep key values visible as text.',
    inputSchema: z.object({
      summary: z.string().trim().min(1).describe('One sentence that remains useful in a text-only client.'),
      source: z.string().min(1).max(MAX_SOURCE).describe('DIL without Markdown fences. For example, const [n,set] = useState(3); return <card gap={3}><slider label="Boxes" min={1} max={10} value={n} onChange={set}/><metric label="Weight" value={n*2} suffix=" kg"/></card>'),
    }),
    annotations: { readOnlyHint: true, openWorldHint: false },
    _meta: { ui: { resourceUri } },
  }, render)
}
