import { fromMarkdown } from 'mdast-util-from-markdown'

// EOF can close a Markdown code node without a closing delimiter. Track the
// delimiter tokens on each code node, including those inside quotes and lists.
const fenceExtension = {
  exit: {
    codeFencedFenceSequence() {
      const code = this.stack.find(node => node.type === 'code')
      if (!code) return
      const data = code.data ??= {}
      const props = data.hProperties ??= {}
      props.dataOiuiFence = props.dataOiuiFence === 'open' ? 'closed' : 'open'
    },
  },
}

export function remarkVisuals() {
  const extensions = this.data().fromMarkdownExtensions ??= []
  extensions.push(fenceExtension)
}

export function extractVisuals(markdown, { streaming = false } = {}) {
  const blocks = []
  function visit(node) {
    const fence = node.data?.hProperties?.dataOiuiFence
    if (fence && node.type === 'code' && node.lang === 'dil') {
      const phase = fence === 'closed' ? 'ready' : streaming ? 'preview' : 'interrupted'
      blocks.push({ source: node.value, phase })
    }
    node.children?.forEach(visit)
  }
  visit(fromMarkdown(markdown, { mdastExtensions: [fenceExtension] }))
  return blocks
}
