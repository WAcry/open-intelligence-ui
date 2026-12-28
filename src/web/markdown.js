import katex from 'katex'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { markdown } from './markdown-options.js'

export function formula(el, text, block) {
  katex.render(String(text), el, {
    displayMode: !!block, throwOnError: false, trust: false, strict: 'ignore', maxExpand: 500, maxSize: 25,
  })
}

const tags = { paragraph: 'p', strong: 'strong', emphasis: 'em', delete: 'del',
  blockquote: 'blockquote', code: 'pre', inlineCode: 'code', table: 'table', tableRow: 'tr',
  tableCell: 'td', listItem: 'li', thematicBreak: 'hr', break: 'br', link: 'u', linkReference: 'u' }

// Nested markdown is data, never an additional executable reply.
export function richText(el, text) {
  function render(n) {
    if (n.type === 'text') return document.createTextNode(n.value)
    if (n.type === 'image' || n.type === 'imageReference') return document.createTextNode(n.alt ?? '')
    const name = n.type === 'heading' ? 'h' + n.depth : n.type === 'list' ? (n.ordered ? 'ol' : 'ul') : tags[n.type] ?? 'span'
    const part = document.createElement(name)
    if (n.type === 'math' || n.type === 'inlineMath') formula(part, n.value, n.type === 'math')
    else if (n.children) for (const child of n.children) part.append(render(child))
    else if (n.value) part.textContent = n.value
    return part
  }
  el.replaceChildren(...fromMarkdown(text, markdown).children.map(render))
}
