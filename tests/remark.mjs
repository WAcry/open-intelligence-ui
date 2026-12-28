import assert from 'node:assert/strict'
import test from 'node:test'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import { extractVisuals, remarkVisuals } from 'open-intelligence-ui/remark'

test('observes each delimiter even in nested blocks and skips code demonstrations', () => {
  const markdown = [
    '````markdown', '```dil', 'quoted', '```', '````', '',
    '<pre><code class="language-dil">literal</code></pre>', '',
    '> ~~~dil', '> <text>ok</text>', '> ~~~', '',
    '- ```dil', '  <card>', '  <title>unfinished</title>',
  ].join('\n')
  const blocks = extractVisuals(markdown, { streaming: true })
  assert.deepEqual(blocks, [
    { source: '<text>ok</text>', phase: 'ready' },
    { source: '<card>\n<title>unfinished</title>', phase: 'preview' },
  ])
  assert.equal(extractVisuals(markdown)[1].phase, 'interrupted')
})

test('works as an opt-in remark extension without taking over the renderer', () => {
  const parser = unified().use(remarkParse).use(remarkVisuals)
  const tree = parser.parse('```dil\n<text/>\n```\n\n```dil\n<text/>')
  assert.deepEqual(tree.children.map(n => n.data.hProperties.dataOiuiFence), ['closed', 'open'])
})
