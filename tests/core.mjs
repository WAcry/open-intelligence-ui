import assert from 'node:assert/strict'
import test from 'node:test'
import { compile, createSession, previewSource } from 'open-intelligence-ui/core'
import { serializeSvg } from 'open-intelligence-ui/svg'

test('previews keep complete children and skip partial attributes and map expressions', () => {
  const start = 'const xs=[1,2]; return (<card><title>Data</title>'
  const rows = '{xs.map(x => <text key={x}>{x < 2 ? `a${x}` : "</card>"}</text>)}'
  assert.equal(previewSource(start + rows.slice(0, -1)), start + '</card>)')
  assert.equal(previewSource(start + rows + '<bar label="incomp'), start + rows + '</card>)')
  assert.equal(previewSource('const example="<metric/>"; return <card>'), null)
})

test('callbacks expire after a frame, keys survive a layout change and siblings are independent', t => {
  const source = `
    const [n,setN] = useState(4)
    return <card>
      {n>4 && <text>Higher</text>}
      <slider key="qty" label="Units" value={n} onChange={setN}/>
      <metric label="Total" value={n*2}/>
    </card>`
  const a = createSession(source), b = createSession(source)
  t.after(() => { a.dispose(); b.dispose() })
  const slider = session => session.snapshot().tree.children[0].children.find(node => node.type === 'slider')
  const old = slider(a)
  a.dispatch(old.props.onChange, 7)
  assert.equal(slider(a).localKey, old.localKey)
  assert.equal(slider(a).props.value, 7)
  assert.equal(slider(b).props.value, 4)
  assert.throws(() => a.dispatch(old.props.onChange, 8), /expired callback/)
  assert.equal(a.refresh({ theme: 'dark' }).tree.children[0].children.at(-1).props.value, 14)
})

test('limits a failed program to its own block', () => {
  assert.throws(() => compile('const p=0;\n<text>{missing+p}</text>'), /2:\d+ Unknown offline name missing/)
  assert.throws(() => createSession('while (true) {} return <text/>'), /interrupted/i)
  assert.throws(() => createSession('const [v,f]=useState(0); useEffect(()=>f(v+1)); return <text/>'), /Too many synchronous/)
  assert.throws(() => createSession('const p={oops:1}; <text {...p}/>'), /Unsupported attribute/)
  assert.throws(() => createSession('const path="/a.png"; <image src={path}/>'), /embedded raster/)
  assert.throws(() => compile('<svg style="width:100%"/>'), /sizing object/)
  const good = createSession('<text>{(1.005).toLocaleString("en-US",{maximumFractionDigits:2})}</text>')
  assert.deepEqual(good.snapshot().tree.children[0].children, ['1.01'])
  good.dispose()
})

test('serializes one validated SVG with concrete colors, text, local references and no event handles', t => {
  const visual = createSession(`<svg viewBox="0 0 100 80" style={{width:"100%"}} ariaLabel="A &amp; B">
    <defs><linearGradient id="sky"><stop offset="0%" stopColor="accent"/></linearGradient></defs>
    <rect width={100} height={80} fill="url(#sky)" onClick={()=>{}}/>
    <text x={10} y={25} fontSize={12}>{"x < y"}</text>
  </svg>`)
  t.after(() => visual.dispose())
  const svg = visual.snapshot().tree.children[0]
  const xml = serializeSvg(svg)
  assert.match(xml, /viewBox="0 0 100 80"/)
  assert.match(xml, /aria-label="A &amp; B"/)
  assert.match(xml, /fill="url\(#sky\)"/)
  assert.match(xml, /font-size="12">x &lt; y/)
  assert.doesNotMatch(xml, /onClick|style=/)
  const dark = serializeSvg(svg, 'dark')
  assert.match(dark, /color="#eef3fa" fill="currentColor"/)
  assert.notEqual(xml, dark)
})

test('dense non-overlapping SVG cells fit within the component budget', t => {
  const session = createSession(`
    const [size,setSize]=useState(8);
    return <card>
      <slider value={size} onChange={setSize}/>
      <svg>{Array.from({length:320/size},(_,x) =>
        Array.from({length:56/size},(_,y) =>
          <rect x={x*size} y={y*size} width={size} height={size} fill={(x+y)%2?"#abc":"#123"}/>
        ))}</svg>
    </card>`)
  t.after(() => session.dispose())
  const handle = session.snapshot().tree.children[0].children[0].props.onChange
  const marks = session.dispatch(handle, 2).tree.children[0].children[1].children
  assert.deepEqual(marks.map(node => node.props.d.match(/M/g).length), [2240,2240])
})

test('a partial theme refresh preserves the active breakpoints', () => {
  const session = createSession('<text>{useBreakpoint("sm") ? useTheme().theme : "narrow"}</text>', {activeBreakpoints: ['sm']})
  assert.deepEqual(session.refresh({theme:'dark'}).tree.children[0].children, ['dark'])
  session.dispose()
  assert.throws(() => session.snapshot(), /disposed/)
})
