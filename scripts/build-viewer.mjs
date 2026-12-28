import { buildHtml } from './build-html.mjs'

await buildHtml('viewer', 'src/cli/viewer.js', `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Open Intelligence UI</title>
<style>/* CSS */
body{margin:0;padding:16px;background:light-dark(#fff,#191b20)}
main{max-width:960px;margin:auto}
</style>
<main></main>
<script id="program" type="application/json">__PROGRAM__</script>
<script type="module">/* JS */</script></html>`)
