import { readFile } from 'node:fs/promises'

export async function renderDocument(source, theme) {
  const template = await readFile(new URL('../../dist/viewer.html', import.meta.url), 'utf8')
  const program = JSON.stringify({ source, theme }).replaceAll('<', '\\u003c')
  return template.replace('__PROGRAM__', () => program)
}

export async function renderPng(html, width) {
  const { chromium } = await import('playwright').catch(error => {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error
    throw new Error('Image export requires Playwright. Install playwright and run npx playwright install chromium.')
  })
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: { width, height: 600 }, offline: true, reducedMotion: 'reduce' })
    await page.setContent(html)
    await page.locator('main[data-ready]').waitFor({ state: 'attached', timeout: 10000 })
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all(Array.from(document.images, image => image.decode()))
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    })
    const failure = await page.locator('main').getAttribute('data-error')
    if (failure) throw new Error(failure)
    return await page.screenshot({ fullPage: true, animations: 'disabled',
      clip: await page.evaluate(() => ({
        x: 0, y: 0, width: innerWidth,
        height: Math.ceil(document.querySelector('main').getBoundingClientRect().bottom) + 16,
      })) })
  } finally {
    await browser.close()
  }
}

// Only a caller that owns the terminal should explicitly request escape sequences.
export function imageOutput(png, format) {
  if (format === 'png') return png
  const data = png.toString('base64')
  if (format === 'acp') return JSON.stringify({ type: 'image', mimeType: 'image/png', data }) + '\n'
  if (format === 'iterm2') return '\x1b]1337;File=inline=1;size=' + png.length + ':' + data + '\x07\n'
  if (format !== 'kitty') throw new Error('Unknown image format')
  let output = ''
  for (let i = 0; i < data.length; i += 4096) {
    const params = i === 0 ? 'a=T,f=100,q=2,' : ''
    const more = Number(i + 4096 < data.length)
    output += '\x1b_G' + params + 'm=' + more + ';' + data.slice(i, i + 4096) + '\x1b\\'
  }
  return output + '\n'
}
