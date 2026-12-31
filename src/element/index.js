import { validateTree } from '../core/grammar.js'

// The standalone script registers once, including when a host loads it lazily.
if (globalThis.customElements && !customElements.get('oiui-visual')) {
  // Delay DOM-dependent dependencies on the server. The drawing layer also
  // works in WebViews that cannot start a WebAssembly session.
  const { createRenderer } = await import('../web/renderer.js')
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(OIUI_STYLES)
  // Browsers resolve @font-face at the document level even inside a shadow root.
  const fonts = new CSSStyleSheet()
  for (const rule of sheet.cssRules) {
    if (rule.type === CSSRule.FONT_FACE_RULE) fonts.insertRule(rule.cssText)
  }
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, fonts]

  class VisualElement extends HTMLElement {
    static observedAttributes = ['theme', 'phase', 'drafts']

    #source = ''
    #view
    #snapshot
    #still
    #mount
    #pending = false
    #system = matchMedia('(prefers-color-scheme: dark)')

    constructor() {
      super()
      this.attachShadow({ mode: 'open' }).adoptedStyleSheets = [sheet]
      // A framework can set the property before the module finishes loading.
      if (Object.hasOwn(this, 'source')) {
        this.#source = this.source
        delete this.source
      }
      if (Object.hasOwn(this, 'snapshot')) {
        this.#snapshot = this.snapshot
        delete this.snapshot
      }
    }

    get source() { return this.#source }
    set source(value) {
      this.#source = value ?? ''
      this.#snapshot = undefined
      this.#update()
    }

    get snapshot() { return this.#snapshot }
    set snapshot(value) {
      this.#source = ''
      this.#snapshot = value
      this.#update()
    }

    connectedCallback() {
      this.#system.addEventListener('change', this.#update)
      this.#update()
    }

    disconnectedCallback() {
      this.#system.removeEventListener('change', this.#update)
      // Moving a card within the transcript can disconnect and reconnect it
      // synchronously. Only release its session if it really left the view.
      queueMicrotask(() => {
        if (!this.isConnected) this.#clear()
      })
    }

    attributeChangedCallback() { this.#update() }

    #clear() {
      this.#view?.dispose()
      this.#still?.dispose()
      this.#view = this.#still = undefined
      this.shadowRoot.replaceChildren()
    }

    #emit(name, detail) {
      this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }))
    }

    // A host often sets the phase and source together. Coalesce those writes
    // so the final phase can never run against the previous partial program.
    #update = () => {
      if (!this.isConnected || this.#pending) return
      this.#pending = true
      queueMicrotask(async () => {
        let failure
        try {
          if (this.isConnected && this.#source && !this.#mount) {
            this.#mount = (await import('../web/index.js')).mount
          }
        } catch (error) {
          failure = error
        }
        this.#pending = false
        if (!this.isConnected) return
        if (failure && this.#source) {
          this.shadowRoot.textContent = 'This view needs WebAssembly to run an interactive visual.'
          // An error listener can immediately supply a static frame.
          return this.#emit('oiui-error', { message: failure.message })
        }
        this.#draw()
      })
    }

    #draw() {
      const explicit = this.getAttribute('theme')
      const theme = explicit === 'light' || explicit === 'dark' ? explicit : this.#system.matches ? 'dark' : 'light'
      if (this.#snapshot) {
        // A still frame needs no VM, clock, event handles or draft access.
        this.#clear()
        const pane = document.createElement('div')
        pane.className = 'dil-root'
        pane.inert = true
        pane.dataset.theme = theme
        pane.dataset.still = ''
        this.shadowRoot.append(pane)
        const report = error => this.#emit('oiui-error', { message: error.message })
        try {
          validateTree(this.#snapshot.tree)
          this.#still = createRenderer(pane, () => {}, report)
          this.#still.draw(this.#snapshot.tree, theme === 'dark')
        } catch (error) {
          this.#clear()
          return report(error)
        }
        this.#emit('oiui-ready')
        return
      }
      if (!this.#source) return this.#clear()
      if (this.#still) this.#clear()
      const options = {
        source: this.#source, theme, phase: this.getAttribute('phase') ?? 'ready',
        onDraft: this.hasAttribute('drafts') ? draft => this.#emit('oiui-draft', draft) : undefined,
        onError: error => this.#emit('oiui-error', { message: error.message }),
        onReady: () => this.#emit('oiui-ready'),
      }
      if (this.#view) this.#view.update(options)
      else this.#view = this.#mount(this.shadowRoot, options)
    }
  }

  customElements.define('oiui-visual', VisualElement)
}
