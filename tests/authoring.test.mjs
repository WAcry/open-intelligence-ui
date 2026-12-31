import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import { compile, LocalRunner } from '../src/core/index.js'
import { getInstructions } from '../src/prompt.js'

const skill = new URL('../skills/open-intelligence-ui/', import.meta.url)
const examples = new URL('../examples/visuals/', import.meta.url)

function blocks(markdown) {
  return Array.from(markdown.matchAll(/^```dil\r?\n([\s\S]*?)^```$/gm), match => match[1])
}

function nodes(frame, type) {
  const found = []
  function visit(node) {
    if (node.type === type) found.push(node.props)
    node.children?.forEach(visit)
  }
  visit(frame.tree)
  return found
}

for (const options of [{}, { target: 'terminal' }, { target: 'a2ui' }, { followUp: true }, { target: 'terminal', followUp: true }]) {
  test(`the instruction example runs with the host's draft setting ${JSON.stringify(options)}`, t => {
    const prompt = getInstructions(options)
    assert.equal(prompt.includes('terminals'), options.target === 'terminal')
    const [source] = blocks(prompt)
    const runner = new LocalRunner(compile(source))
    t.after(() => runner.dispose())
    const [slider] = nodes(runner.getSnapshot(), 'slider')
    const next = runner.dispatch(slider.onChange, 5)
    assert.equal(nodes(next, 'metric')[0].value, 10)
    const drafts = nodes(next, 'follow-up')
    assert.equal(drafts.length, options.followUp ? 1 : 0)
    if (options.followUp) assert.match(drafts[0].prompt, /5 boxes/)
  })
}

for (const name of readdirSync(skill, { recursive: true }).filter(name => name.endsWith('.md'))) {
  const snippets = blocks(readFileSync(new URL(name, skill), 'utf8'))
  snippets.forEach((source, index) => {
    test(`Skill snippet ${index + 1} runs offline in ${name}`, () => {
      new LocalRunner(compile(source)).dispose()
    })
  })
}

for (const name of readdirSync(examples).filter(name => name.endsWith('.dil'))) {
  test(`${name} keeps a readable result outside graphics when inputs change`, t => {
    const runner = new LocalRunner(compile(readFileSync(new URL(name, examples), 'utf8')))
    t.after(() => runner.dispose())
    const first = runner.getSnapshot()
    for (const svg of nodes(first, 'svg')) assert.ok(svg.ariaLabel)
    const [slider] = nodes(first, 'slider')
    if (!slider) return
    const step = slider.step ?? 1
    const delta = slider.value + step > slider.max ? -step : step
    const updated = runner.dispatch(slider.onChange, slider.value + delta)
    assert.notDeepEqual(nodes(updated, 'metric'), nodes(first, 'metric'))
  })
}
