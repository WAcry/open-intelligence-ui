import { readFile } from 'node:fs/promises'

// The same self-contained element powers file exports and MCP app resources.
export async function viewer(body, script, style = '') {
  const element = await readFile(new URL('../../dist/oiui.js', import.meta.url), 'utf8')
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Open Intelligence UI</title>
<style>
body{margin:0;padding:16px;background:light-dark(#fff,#191b20);font:14px/1.5 system-ui,sans-serif}
main{max-width:960px;margin:auto}
${style}
</style>
<main>${body}</main>
<script type="module">${element}</script>
<script type="module">${script}</script></html>`
}

export function renderDocument(source, theme = 'light') {
  if (!source.trim()) throw new Error('Expected a DIL program')
  const program = JSON.stringify({ source, theme }).replaceAll('<', '\\u003c')
  return viewer('<oiui-visual></oiui-visual>', `
    const { source, theme } = ${program}
    const visual = document.querySelector('oiui-visual')
    document.documentElement.style.colorScheme = theme
    visual.setAttribute('theme', theme)
    visual.source = source
  `)
}
