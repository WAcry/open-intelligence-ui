#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { textSnapshot } from '../src/terminal/index.js'
import { createSession } from '../src/core/index.js'
import { columns, serve, svgImages } from '../src/cli/stdio.js'
import { acpImage, renderDocument, renderPng, terminalFormat, terminalImage } from '../src/images/index.js'

const usage = `oiui render <source.dil|-> [--format text|auto|svg|html|png|kitty|iterm2|sixel|acp]
            [--columns 80] [--width 640] [--dark]
oiui mcp    Start the MCP Apps server on stdin and stdout.
oiui stdio  Read newline-delimited JSON on stdin. See docs/terminal.md.`

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    format: { type: 'string', default: 'text' },
    columns: { type: 'string' }, width: { type: 'string', default: '640' },
    dark: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  } })
  const [command, file] = positionals
  if (!command || values.help) return console.log(usage)
  if (command === 'mcp' && !file) {
    const { McpServer } = await import('@modelcontextprotocol/server')
    const { StdioServerTransport } = await import('@modelcontextprotocol/server/stdio')
    const { registerVisualTool } = await import('../src/mcp/index.js')
    const { default: pkg } = await import('../package.json', { with: { type: 'json' } })
    const server = new McpServer({ name: pkg.name, version: pkg.version })
    registerVisualTool(server)
    return server.connect(new StdioServerTransport())
  }
  if (command === 'stdio' && !file) return serve(process.stdin, process.stdout)
  if (command !== 'render' || !file || positionals.length !== 2) throw new Error(usage)
  const auto = values.format === 'auto'
  const format = auto ? terminalFormat() : values.format
  const theme = values.dark ? 'dark' : 'light'
  const source = readFileSync(file === '-' ? 0 : file, 'utf8')
  const cells = columns(Number(values.columns ?? process.stdout.columns ?? 80))
  function plain() {
    const panel = createSession(source, { theme })
    try {
      if (format !== 'svg') return console.log(textSnapshot(panel.snapshot().tree, cells))
      const images = svgImages(panel.snapshot().tree, theme)
      if (images.length !== 1) throw new Error('SVG output requires one SVG. Use png or html for a complete visual.')
      return console.log(images[0])
    } finally {
      panel.dispose()
    }
  }
  if (format === 'text' || format === 'svg') return plain()
  if (format === 'html') return process.stdout.write(await renderDocument(source, theme))
  if (!['png', 'kitty', 'iterm2', 'sixel', 'acp'].includes(format)) throw new Error(usage)
  if (format === 'png' && process.stdout.isTTY) throw new Error('Redirect PNG output to a file.')
  const width = Number(values.width)
  try {
    const png = await renderPng(source, { theme, width })
    if (format === 'png') return process.stdout.write(png)
    if (format === 'acp') return console.log(JSON.stringify(acpImage(png)))
    const size = values.columns ? cells : auto ? Math.min(80, cells) : undefined
    process.stdout.write(terminalImage(png, format, { columns: size }) + '\n')
  } catch (error) {
    if (!auto) throw error
    console.error('Image unavailable, showing text. ' + error.message)
    plain()
  }
}

main().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
