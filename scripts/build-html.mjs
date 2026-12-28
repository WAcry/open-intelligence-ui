import { mkdir, writeFile } from 'node:fs/promises'
import { build } from 'esbuild'

// Each export is a single offline file, including math fonts and the WASM engine.
export async function buildHtml(name, entry, template) {
  const { outputFiles } = await build({
    entryPoints: [entry],
    outfile: name + '.js',
    format: 'esm',
    target: 'es2022',
    keepNames: true,
    bundle: true,
    minify: true,
    write: false,
    loader: { '.dil': 'text', '.woff2': 'dataurl', '.woff': 'dataurl', '.ttf': 'dataurl' },
  })
  const output = ext => outputFiles.find(file => file.path.endsWith(ext)).text
  await mkdir('dist', { recursive: true })
  await writeFile('dist/' + name + '.html', template
    .replace('/* CSS */', () => output('.css'))
    .replace('/* JS */', () => output('.js')))
}
