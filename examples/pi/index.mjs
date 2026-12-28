import { readFile } from 'node:fs/promises'
import { parseKey, replaceControlCharacters, truncateToWidth } from '@earendil-works/pi-tui'

async function chooseVisual(ctx) {
  const { extractVisuals } = await import('../../src/remark/index.js')
  const choices = new Map()
  const branch = ctx.sessionManager.getBranch()
  recent: for (let i = branch.length - 1; i >= 0; i--) {
    const entry = branch[i]
    if (entry.type !== 'message' || entry.message.role !== 'assistant') continue
    for (const part of entry.message.content) {
      if (part.type !== 'text' || !part.text.includes('dil')) continue
      for (const { source, phase } of extractVisuals(part.text)) {
        if (phase !== 'ready') continue
        // Show a hint without running every program in the conversation.
        const hint = source.match(/<title\b[^>]*>([^<{]+)<\/title>/)?.[1] ?? source.trim().split('\n')[0]
        const label = truncateToWidth(replaceControlCharacters(hint), 56)
        choices.set(`${choices.size + 1}. ${label}`, source)
        if (choices.size === 10) break recent
      }
    }
  }
  if (choices.size === 0) {
    ctx.ui.notify('No closed dil blocks in assistant replies. Try /oiui demo.', 'info')
    return
  }
  if (choices.size === 1) return choices.values().next().value
  const choice = await ctx.ui.select('Open a visual · newest replies first', [...choices.keys()])
  return choices.get(choice)
}

async function showVisual(ctx, source) {
  const { createTerminal } = await import('../../src/terminal/index.js')
  const result = await ctx.ui.custom((tui, theme, keys, done) => {
    const panel = createTerminal(source, { onDraft: done })
    return {
      render(columns) {
        const help = 'Esc close · Tab focus · ← → change · Enter activate'
        return [...panel.render(columns), '', theme.fg('dim', truncateToWidth(help, columns))]
      },
      handleInput(data) {
        const key = parseKey(data)
        if (keys.matches(data, 'tui.select.cancel') || key === 'ctrl+c') return done()
        try {
          if (panel.input(key === 'shift+tab' ? 'shift-tab' : key)) tui.requestRender()
        } catch (error) {
          done({ error })
        }
      },
      invalidate() {},
      dispose: panel.dispose,
    }
  })
  if (result?.error) throw result.error
  if (result?.text) {
    const previous = ctx.ui.getEditorText()
    ctx.ui.setEditorText(previous ? previous + '\n' + result.text : result.text)
  }
}

export default function register(pi) {
  pi.registerCommand('oiui', {
    description: 'Open a visual from an assistant reply or run /oiui demo',
    async handler(args, ctx) {
      if (ctx.mode !== 'tui') return
      if (args && args !== 'demo') return ctx.ui.notify('Use /oiui or /oiui demo.', 'info')
      try {
        const source = args === 'demo'
          ? await readFile(new URL('../visuals/star-trails.dil', import.meta.url), 'utf8')
          : await chooseVisual(ctx)
        if (source !== undefined) await showVisual(ctx, source)
      } catch (error) {
        ctx.ui.notify(replaceControlCharacters(error.message), 'error')
      }
    },
  })
}
