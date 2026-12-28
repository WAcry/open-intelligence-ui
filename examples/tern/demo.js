import { readFileSync } from 'node:fs'
import { connect } from '@stencil-hq/tern'
import { createTerminal } from 'open-intelligence-ui/terminal'
import { showVisual } from 'open-intelligence-ui/tern'

const source = readFileSync(process.argv[2] ?? new URL('../visuals/star-trails.dil', import.meta.url), 'utf8')
const terminal = await connect({ app: 'oiui' })

if (!terminal) {
  const panel = createTerminal(source)
  console.log(panel.render(process.stdout.columns || 80).join('\n'))
  panel.dispose()
} else {
  try {
    await showVisual(terminal, source)
  } finally {
    await terminal.close()
  }
}
