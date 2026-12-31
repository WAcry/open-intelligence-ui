import assert from 'node:assert/strict'
import { test } from 'node:test'
import width from 'string-width'
import { createTerminal } from 'open-intelligence-ui/terminal'

function open(t, source, options) {
  const terminal = createTerminal(source, options)
  t.after(() => terminal.dispose())
  return terminal
}

test('keyed control focus survives sibling insertion and uses fresh callbacks before repaint', t => {
  const drafts = []
  const view = open(t, `
    const [n,set] = useState(1)
    return <card>
      <button onClick={()=>set(0)}>Reset</button>
      {n>1 && <caption>More than one</caption>}
      <slider key="q" label="Units" min={0} max={4} value={n} onChange={set}/>
      <metric label="Total" prefix="$" value={4*n}/>
      <follow-up title="Ask" prompt={"Why "+n+"?"}>Discuss</follow-up>
    </card>
  `, { onDraft: draft => drafts.push(draft) })
  assert.equal(view.input('left'), false)
  for (const key of ['tab', 'right', 'right']) assert.equal(view.input(key), true)
  assert.match(view.render(40).join('\n'), /More than one\n› Units  3 .*\nTotal  \$12/)
  assert.equal(view.snapshot().tree.children[0].children[2].props.value, 3)
  view.input('down')
  assert.deepEqual(drafts, [])
  view.input('enter')
  assert.deepEqual(drafts, [{ title: 'Ask', text: 'Why 3?' }])
  view.input('shift-tab')
  view.input('up')
  view.input('space')
  assert.ok(view.render(40).includes('Total  $0'))
})

test('choice controls send typed values and skip disabled options and buttons', t => {
  const view = open(t, `
    const [checked,setChecked]=useState(false)
    const [amount,setAmount]=useState(1)
    return <card>
      <checkbox checked={checked} onChange={setChecked}>Enable</checkbox>
      <button disabled onClick={()=>setAmount(99)}>Unavailable</button>
      <select options={[1,{value:2,disabled:true},{value:3,label:"Large"}]}
        label="Plan" value={amount} onChange={setAmount}/>
      <metric label={typeof checked} value={amount+1}/>
      <follow-up prompt="Unavailable">Private</follow-up>
    </card>
  `)
  view.input('enter')
  view.input('tab')
  view.input('right')
  const text = view.render(40).join('\n')
  assert.match(text, /\[x\] Enable/)
  assert.match(text, /› Plan  ‹ Large ›\nboolean  4/)
  assert.doesNotMatch(text, /Private/)
  view.input('left')
  assert.ok(view.render(40).includes('boolean  2'))
})

test('fractional sliders snap relative to min and stop at the bounds', t => {
  const view = open(t, `
    const [n,set]=useState(0.18)
    return <slider min={0.1} max={0.34} step={0.1} value={n} onChange={set}/>
  `)
  for (const [key, n] of [['right', 0.2], ['right', 0.3], ['right', 0.3], ['left', 0.2]]) {
    view.input(key)
    assert.equal(view.snapshot().tree.children[0].props.value, n)
  }
})

test('text fits terminal columns and controls cannot emit escape sequences', t => {
  const view = open(t, String.raw`
    <card>
      <text>{"中文👩‍💻e\u0301\n\x1b[31mRED\x9b\x07\r"}</text>
      <bar label={"Line\nbreak"} value={3} max={4}/>
      <svg><title>Short</title><desc>Network diagram</desc><text>Interior</text></svg>
      <image alt="Sample"/>
    </card>
  `)
  for (const columns of [1, 4, 12, 80]) {
    const lines = view.render(columns)
    for (const line of lines) {
      assert.ok(width(line) <= columns)
      assert.doesNotMatch(line, /[\x00-\x1f\x7f-\x9f]/)
    }
    if (columns >= 4) assert.match(lines.join(''), /中文👩‍💻e\u0301/)
  }
  assert.deepEqual(view.render(80).slice(-2), ['Network diagram', 'Sample'])
  assert.equal(view.input('tab'), false)
})

test('text-only views retain unlabeled diagram text and prefer an authored description', t => {
  const view = open(t, `
    <card>
      <svg><text>Open</text><g><text>Closed</text><text>Open</text></g></svg>
      <svg ariaLabel="Weekly totals"><text>Monday</text></svg>
    </card>`)
  assert.deepEqual(view.render(48), ['Open · Closed', 'Weekly totals'])
})

test('charts preserve categories, numeric labels, negative values and table column alignment', t => {
  const view = open(t, `
    <card>
      <chart xAxis="city" data={[{city:"北京",a:-2,b:0},{city:"Paris",a:5,b:6}]}
        series={[{dataKey:"a",label:"Old"},{dataKey:"b",label:"New"}]}/>
      <pie-chart data={[{label:"Used",value:1},{label:"Free",value:3}]}/>
      <table><table-row><table-cell>Label</table-cell><table-cell>Total</table-cell></table-row>
        <table-row><table-cell>东</table-cell><table-cell>7</table-cell></table-row></table>
    </card>
  `)
  const lines = view.render(40)
  assert.deepEqual(lines.slice(0, 3), ['city   Old  New', '北京   -2   0', 'Paris  5    6'])
  assert.match(lines[3], /^Used  1  ━+┄+$/)
  assert.match(lines[4], /^Free  3  ━+$/)
  assert.deepEqual(lines.slice(-2), ['Label  Total', '东     7'])
  assert.ok(view.render(8).every(line => width(line) <= 8))
})
