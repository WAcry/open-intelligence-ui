import { readFile } from 'node:fs/promises'
import { buildHtml } from './build-html.mjs'

await buildHtml('playground', 'examples/playground/index.js',
  await readFile('examples/playground/index.html', 'utf8'))
