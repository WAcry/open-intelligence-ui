import { mkdir, readFile } from 'node:fs/promises'
import { build } from 'esbuild'
import pkg from '../package.json' with { type: 'json' }

await mkdir('dist', { recursive: true })
const shared = {
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
}

// The control sheet and the math fonts travel with the element. Modern WebViews
// can all read WOFF2, so omit the two older copies of each font.
const css = await build({
  ...shared,
  entryPoints: ['src/element/style.css'],
  write: false,
  loader: { '.woff2': 'dataurl' },
  plugins: [{
    name: 'woff2',
    setup(build) {
      build.onLoad({ filter: /katex\.css$/ }, async ({ path }) => ({
        contents: (await readFile(path, 'utf8')).replace(/format\("woff2"\),[^;]+/g, 'format("woff2")'),
        loader: 'css',
      }))
    },
  }],
})

await build({
  ...shared,
  entryPoints: ['src/element/index.js'],
  outfile: 'dist/oiui.js',
  keepNames: true,
  define: { OIUI_STYLES: JSON.stringify(css.outputFiles[0].text) },
})
await build({
  ...shared,
  entryPoints: ['src/mcp/app.js'],
  outfile: 'dist/mcp.js',
  define: { OIUI_VERSION: JSON.stringify(pkg.version) },
})
