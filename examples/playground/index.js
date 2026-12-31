import { createSession } from 'open-intelligence-ui'
import { createAGUIStream } from 'open-intelligence-ui/stream'
import { mountNative } from '../a2ui/reader.js'
import { mount } from 'open-intelligence-ui/web'
import { createTerminal } from 'open-intelligence-ui/terminal'
import 'open-intelligence-ui/style.css'
import 'katex/dist/katex.min.css'
import './style.css'
import stars from '../visuals/star-trails.dil'
import cost from '../visuals/cost.dil'
import cooling from '../visuals/cooling.dil'
import dice from '../visuals/dice.dil'

const samples = { stars, cost, cooling, dice }
const edits = { ...samples }
const el = id => document.getElementById(id)
const source = el('source')
const screen = el('screen')
const measure = document.createElement('canvas').getContext('2d')
let sample = 'stars', theme = 'light', mode = 'web'
let session, web, panel, unmount, replay, editDelay, stream

function status(text, state = 'ready') {
  el('status').textContent = text
  el('status').dataset.state = state
}

function onDraft({ text }) {
  el('draft').hidden = false
  el('message').value = text
  el('message').focus()
}

el('close').onclick = () => { el('draft').hidden = true }

function drawTerminal() {
  if (!panel || !screen.clientWidth) return
  // The preview uses a fixed-pitch font. Measure it in this browser.
  measure.font = getComputedStyle(screen).font
  const columns = Math.max(1, Math.floor(screen.clientWidth / measure.measureText('M').width))
  screen.textContent = panel.render(columns).join('\n')
}
new ResizeObserver(drawTerminal).observe(screen)

function terminalError(error) {
  panel?.dispose()
  panel = undefined
  screen.textContent = error.message
  status('Check the source.', 'error')
}

function input(key) {
  try {
    if (panel?.input(key)) drawTerminal()
  } catch (error) {
    terminalError(error)
  }
}
const keys = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'enter', ' ': 'space' }
screen.onkeydown = event => {
  // Leave Tab to browser navigation. Up and Down also move between controls.
  if (!Object.hasOwn(keys, event.key)) return
  event.preventDefault()
  input(keys[event.key])
}
for (const button of el('keys').children) button.onclick = () => input(button.dataset.key)

function stopReplay() {
  clearInterval(replay)
  replay = undefined
  stream?.finish()
  stream = undefined
  el('stream').querySelector('span').textContent = 'Stream'
}

function detach() {
  panel?.dispose()
  web?.dispose()
  unmount?.()
  panel = web = unmount = undefined
  el('draft').hidden = true
  el('diagnostic').hidden = true
}

function render(reset = false) {
  clearTimeout(editDelay)
  stopReplay()
  detach()
  if (reset || session?.source !== source.value) {
    session?.dispose()
    session = undefined
  }
  el('preview').hidden = mode !== 'web'
  el('console').hidden = mode !== 'tui'
  el('native').hidden = el('binding').hidden = mode !== 'a2ui'
  el('stream').hidden = mode !== 'web'
  for (const button of document.querySelectorAll('.switch button')) {
    button.setAttribute('aria-pressed', mode === button.id)
  }
  try {
    // Only one renderer holds event handles at a time. Switching views keeps
    // the QuickJS session and the reader's current inputs.
    session ??= createSession(source.value, { theme })
    if (mode === 'tui') {
      status('Use ↑ ↓ to focus, ← → to adjust and Enter to activate.')
      panel = createTerminal(session, { theme, onDraft })
      drawTerminal()
    } else if (mode === 'a2ui') {
      const live = el('live').checked
      el('native').className = 'a2ui-' + theme
      status(live ? 'A2UI · Changes apply as you edit.' : 'A2UI · Press Update to apply your inputs.')
      unmount = mountNative(el('native'), session, { surfaceId: sample, live, theme, onDraft })
    } else {
      status('Drag a slider, then switch views to keep exploring.')
      web = mount(el('preview'), {
        source: session, theme, onDraft, onError: error => status(error.message, 'error'),
      })
    }
  } catch (error) {
    el('diagnostic').textContent = error.message
    el('diagnostic').hidden = false
    status('Check the source.', 'error')
  }
}

function select(name) {
  sample = name
  for (const button of document.querySelectorAll('[data-example]')) {
    button.setAttribute('aria-pressed', name === button.dataset.example)
  }
  source.value = edits[name]
  source.scrollTop = source.scrollLeft = 0
  lineNumbers()
  render(true)
}

for (const button of document.querySelectorAll('[data-example]')) button.onclick = () => select(button.dataset.example)
el('reset').onclick = () => {
  edits[sample] = samples[sample]
  select(sample)
}
el('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(source.value)
    el('copy').querySelector('span').textContent = 'Copied'
    setTimeout(() => { el('copy').querySelector('span').textContent = 'Copy' }, 1400)
  } catch {
    source.select()
    status('Source selected. Copy it with your keyboard.')
  }
}
el('theme').onclick = () => {
  const dark = document.body.classList.toggle('dark')
  el('theme').setAttribute('aria-pressed', dark)
  theme = dark ? 'dark' : 'light'
  if (web) web.update({ theme })
  else render()
}
for (const button of document.querySelectorAll('.switch button')) {
  button.onclick = () => {
    if (mode === button.id) return
    mode = button.id
    render()
    if (mode === 'tui') screen.focus()
  }
}
el('live').onchange = () => render()

el('stream').onclick = () => {
  if (replay) {
    stopReplay()
    status('Interrupted. The unfinished block stays visible as source.', 'stream')
    return
  }
  clearTimeout(editDelay)
  detach()
  session?.dispose()
  session = undefined
  el('stream').querySelector('span').textContent = 'Stop'
  const text = source.value
  web = mount(el('preview'), { phase: 'preview', source: '', theme })
  stream = createAGUIStream({ onMessage: ({ blocks }) => {
    const block = blocks[0]
    if (block && block.phase !== 'ready') web.update(block)
  } })
  const messageId = 'example'
  stream.push({ type: 'TEXT_MESSAGE_START', messageId })
  const append = delta => stream.push({ type: 'TEXT_MESSAGE_CONTENT', messageId, delta })
  append('~~~dil\n')
  stream.flush()
  let n = 0
  replay = setInterval(() => {
    const end = Math.min(n + Math.ceil(text.length / 30), text.length)
    append(text.slice(n, end))
    n = end
    if (n === text.length) {
      append('\n~~~')
      stream.push({ type: 'TEXT_MESSAGE_END', messageId })
      return render()
    }
    status('AG-UI stream · ' + Math.floor(n / text.length * 100) + '%', 'stream')
  }, 100)
}

function lineNumbers() {
  el('lines').textContent = source.value.split('\n').map((_, i) => i + 1).join('\n')
  el('lines').scrollTop = source.scrollTop
}
source.onscroll = () => { el('lines').scrollTop = source.scrollTop }
source.oninput = () => {
  stopReplay()
  clearTimeout(editDelay)
  edits[sample] = source.value
  lineNumbers()
  editDelay = setTimeout(render, 250)
}
select(sample)
