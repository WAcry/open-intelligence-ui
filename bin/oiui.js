#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { createTerminal } from '../src/terminal/index.js'
import { columns, serve, svgImages } from '../src/cli/stdio.js'
import { imageOutput, renderDocument, renderPng } from '../src/cli/export.js'

const usage = `oiui render <source.dil|-> [--format text|svg|html|png|kitty|iterm2|acp]
            [--columns 80] [--width 640] [--dark]
oiui stdio  Read newline-delimited JSON on stdin. See docs/terminal.md.`

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    format: { type: 'string', default: 'text' },
    columns: { type: 'string' }, width: { type: 'string', default: '640' },
    dark: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  } })
  const [command, file] = positionals
  if (!command || values.help) return console.log(usage)
  if (command === 'stdio' && !file) return serve(process.stdin, process.stdout)
  if (command !== 'render' || !file || positionals.length !== 2) throw new Error(usage)
  const { format } = values
  const theme = values.dark ? 'dark' : 'light'
  const source = readFileSync(file === '-' ? 0 : file, 'utf8')
  if (format === 'text' || format === 'svg') {
    const panel = createTerminal(source, { theme })
    try {
      if (format === 'text') return console.log(panel.render(columns(Number(values.columns ?? process.stdout.columns ?? 80))).join('\n'))
      const images = svgImages(panel.snapshot().tree, theme)
      if (images.length !== 1) throw new Error('SVG output requires one SVG. Use png or html for a complete visual.')
      return console.log(images[0])
    } finally {
      panel.dispose()
    }
  }
  if (!['html', 'png', 'kitty', 'iterm2', 'acp'].includes(format)) throw new Error(usage)
  const html = await renderDocument(source, theme)
  if (format === 'html') return process.stdout.write(html)
  const width = Number(values.width)
  if (!Number.isInteger(width) || width < 160 || width > 4096) throw new Error('Expected 160–4096 pixels')
  if (format === 'png' && process.stdout.isTTY) throw new Error('Redirect PNG output to a file.')
  process.stdout.write(imageOutput(await renderPng(html, width), format))
}

main().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
