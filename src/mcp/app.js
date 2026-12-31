import { App, applyHostStyleVariables } from '@modelcontextprotocol/ext-apps'

const app = new App({ name: 'open-intelligence-ui', version: OIUI_VERSION }, {}, { autoResize: true })
const visual = document.querySelector('oiui-visual')
const status = document.querySelector('[role=status]')
const fallback = document.querySelector('details')
const draft = document.querySelector('section')
const field = draft.querySelector('textarea')
let text = ''
let failed = false, initial

function notice(message) {
  status.hidden = !message
  status.textContent = message
}

function showText(message, detail = '') {
  notice(message)
  visual.hidden = true
  visual.source = ''
  fallback.hidden = !detail
  fallback.open = true
  fallback.querySelector('pre').textContent = detail
  draft.hidden = true
}

function hostStyle() {
  const { theme, styles } = app.getHostContext() ?? {}
  if (styles?.variables) applyHostStyleVariables(styles.variables)
  if (theme) {
    document.documentElement.style.colorScheme = theme
    visual.setAttribute('theme', theme)
  }
}

function showSnapshot() {
  if (!initial || visual.snapshot) return showText('Interactive view unavailable.', text)
  notice('Snapshot · Controls are unavailable in this view.')
  draft.hidden = true
  fallback.hidden = !text
  fallback.open = false
  fallback.querySelector('pre').textContent = text
  visual.hidden = false
  visual.setAttribute('role', 'img')
  visual.setAttribute('aria-label', text)
  visual.snapshot = initial
}

visual.addEventListener('oiui-error', () => {
  failed = true
  showSnapshot()
})
visual.addEventListener('oiui-ready', () => {
  if (!visual.snapshot) notice('')
})
visual.addEventListener('oiui-draft', ({ detail }) => {
  draft.querySelector('label').textContent = detail.title
  field.value = detail.text
  draft.hidden = false
  field.focus()
  field.select()
})
draft.querySelector('button').onclick = () => {
  draft.hidden = true
  visual.shadowRoot.querySelector('[data-dil=follow-up]')?.focus()
}

app.addEventListener('hostcontextchanged', hostStyle)
app.addEventListener('toolinputpartial', ({ arguments: args }) => {
  if (failed || !args?.source) return
  notice('Drawing preview…')
  visual.setAttribute('phase', 'preview')
  visual.source = args.source
})
app.addEventListener('toolinput', ({ arguments: args }) => {
  if (!args?.source) return
  text = args.summary ?? ''
  if (failed) return showSnapshot()
  visual.source = args.source
  visual.setAttribute('phase', 'ready')
})
app.addEventListener('toolresult', result => {
  text = result.content?.filter(item => item.type === 'text').map(item => item.text).join('\n') || text
  if (result.isError) return showText('Unable to draw this visual.', text)
  initial = result._meta?.oiui?.snapshot
  if (failed) return showSnapshot()
  const fullInput = visual.getAttribute('phase') === 'ready' ? visual.source : undefined
  const source = result._meta?.oiui?.source ?? fullInput
  if (!source) return showText('', text)
  visual.source = source
  visual.setAttribute('phase', 'ready')
})
app.addEventListener('toolcancelled', () => showText('Visual cancelled.'))
app.onteardown = async () => {
  visual.remove()
  draft.remove()
  return {}
}
try {
  await app.connect()
  hostStyle()
} catch (error) {
  showText('Could not connect to the chat host.', error.message)
}
