import { PNG } from 'pngjs'
import { image2sixel } from 'sixel'
export { renderDocument } from '../cli/viewer.js'
export { renderPng, createPngRenderer } from '../cli/export.js'

// Never probe the terminal or consume a host application's keystrokes.
// Explicit host capabilities take precedence over this optional CLI hint.
export function terminalFormat({ isTTY = process.stdout.isTTY, env = process.env } = {}) {
  const { TERM, TERM_PROGRAM, TMUX, STY, KITTY_WINDOW_ID } = env
  if (!isTTY || TMUX || STY || TERM === 'dumb' || /^(screen|tmux)(-|$)/.test(TERM)) return 'text'
  if (TERM === 'xterm-kitty' || KITTY_WINDOW_ID) return 'kitty'
  if (TERM_PROGRAM === 'iTerm.app') return 'iterm2'
  if (TERM === 'xterm-sixel' || TERM === 'sixel') return 'sixel'
  return 'text'
}

const base64 = bytes => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64')

export function acpImage(png) {
  return { type: 'image', mimeType: 'image/png', data: base64(png) }
}

export function terminalImage(png, format, { columns } = {}) {
  if (columns != null && (!Number.isInteger(columns) || columns < 1 || columns > 4096)) {
    throw new RangeError('Expected 1–4096 columns')
  }
  if (format === 'sixel') {
    const { data, width, height } = PNG.sync.read(Buffer.from(png))
    return image2sixel(data, width, height)
  }

  const data = base64(png)
  let output = ''
  if (format === 'iterm2') {
    const config = 'inline=1;size=' + png.byteLength + (columns ? ';width=' + columns : '')
    const osc = payload => '\x1b]1337;' + payload + '\x07'
    // iTerm2 3.5 limits each control sequence to 1 MiB.
    if (data.length + config.length + 16 <= 1048576) return osc('File=' + config + ':' + data)
    output = osc('MultipartFile=' + config)
    for (let i = 0; i < data.length; i += 65536) output += osc('FilePart=' + data.slice(i, i + 65536))
    return output + osc('FileEnd')
  }
  if (format !== 'kitty') throw new Error('Unknown terminal image format')
  const header = 'a=T,f=100,q=2,' + (columns ? 'c=' + columns + ',' : '')
  for (let i = 0; i < data.length; i += 4096) {
    const more = Number(i + 4096 < data.length)
    output += '\x1b_G' + (i ? '' : header) + 'm=' + more + ';' + data.slice(i, i + 4096) + '\x1b\\'
  }
  return output
}
