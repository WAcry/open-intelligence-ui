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
let sample = 'stars', theme = 'light', terminal = false
let web, panel, replay, editDelay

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
  el('stream').querySelector('span').textContent = 'Stream'
}

function render() {
  clearTimeout(editDelay)
  stopReplay()
  panel?.dispose()
  web?.dispose()
  panel = web = undefined
  el('draft').hidden = true
  el('preview').hidden = terminal
  el('console').hidden = !terminal
  el('stream').hidden = terminal
  el('web').setAttribute('aria-pressed', !terminal)
  el('tui').setAttribute('aria-pressed', terminal)
  status(terminal ? 'Use ↑ ↓ to focus, ← → to adjust and Enter to activate.' : 'Edit the source to update the preview.')
  if (terminal) {
    try {
      panel = createTerminal(source.value, { theme, onDraft })
      drawTerminal()
    } catch (error) {
      terminalError(error)
    }
  } else {
    web = mount(el('preview'), {
      source: source.value, theme, onDraft,
      onError: () => status('Check the source.', 'error'),
    })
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
  render()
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
  if (terminal) render()
  else web.update({ theme })
}
el('web').onclick = () => { terminal = false; render() }
el('tui').onclick = () => { terminal = true; render(); screen.focus() }

el('stream').onclick = () => {
  if (replay) {
    stopReplay()
    web.update({ phase: 'interrupted' })
    status('Interrupted. The unfinished block stays visible as source.', 'stream')
    return
  }
  clearTimeout(editDelay)
  el('draft').hidden = true
  el('stream').querySelector('span').textContent = 'Stop'
  const text = source.value
  let n = 0
  web.update({ source: '', phase: 'preview' })
  replay = setInterval(() => {
    n += Math.ceil(text.length / 30)
    if (n >= text.length) return render()
    status('Streaming · ' + Math.floor(n / text.length * 100) + '%', 'stream')
    web.update({ source: text.slice(0, n) })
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
