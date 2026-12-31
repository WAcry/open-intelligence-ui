import { viewer } from './viewer.js'

// Keep the renderer warm for a TUI that repaints after keyboard input. One
// renderer owns one page. The host chooses which frames to paint, in order.
export async function createPngRenderer() {
  const { chromium } = await import('playwright').catch(error => {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error
    throw new Error('Image export requires Playwright. Install playwright and run npx playwright install chromium.')
  })
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ offline: true, reducedMotion: 'reduce' })
    await page.setContent(await viewer('', '', 'main{max-width:none}'))
    async function paint(input, { width = 640, theme = 'light' } = {}) {
      if (!Number.isInteger(width) || width < 160 || width > 4096) throw new Error('Expected 160–4096 pixels')
      if (typeof input === 'string' ? !input.trim() : !input?.tree) throw new Error('Expected a DIL program or snapshot')
      if (page.viewportSize().width !== width) await page.setViewportSize({ width, height: 600 })
      await page.evaluate(async ({ input, theme }) => {
        await customElements.whenDefined('oiui-visual')
        const main = document.querySelector('main')
        const visual = document.createElement('oiui-visual')
        document.documentElement.style.colorScheme = theme
        visual.setAttribute('theme', theme)
        await new Promise((resolve, reject) => {
          visual.addEventListener('oiui-error', ({ detail }) => reject(new Error(detail.message)), { once: true })
          visual.addEventListener('oiui-ready', resolve, { once: true })
          if (typeof input === 'string') visual.source = input
          else visual.snapshot = input
          main.replaceChildren(visual)
        })
        const images = visual.shadowRoot.querySelectorAll('img[src]')
        await Promise.all(Array.from(images, image => image.decode()))
        await document.fonts.ready
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      }, { input, theme })
      return page.screenshot({ fullPage: true, animations: 'disabled',
        clip: await page.evaluate(() => ({
          x: 0, y: 0, width: innerWidth,
          height: Math.ceil(document.querySelector('main').getBoundingClientRect().bottom) + 16,
        })) })
    }
    async function render(input, options) {
      try {
        return await paint(input, options)
      } finally {
        // Release timers and the VM between frames, even after a failed draw.
        await page.evaluate(() => document.querySelector('main').replaceChildren())
      }
    }
    return { render, dispose: () => browser.close() }
  } catch (error) {
    await browser.close()
    throw error
  }
}

export async function renderPng(input, options) {
  const renderer = await createPngRenderer()
  try {
    return await renderer.render(input, options)
  } finally {
    await renderer.dispose()
  }
}
