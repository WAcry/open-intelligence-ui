export function getInstructions({ target = 'web', followUp = false } = {}) {
  const medium = {
    web: 'Use `chart` for series or `svg` with `viewBox` and `ariaLabel` for diagrams.',
    terminal: 'For text terminals, favor labeled metrics, bars, tables and keyboard controls.',
    a2ui: 'Prefer labeled controls, cards, metrics and short tables. Use controlled values and onChange. Give SVG a viewBox and ariaLabel. Put actions on buttons outside the drawing.',
  }[target]
  const draft = followUp
    ? ' A follow-up opens an editable draft. Include the current inputs in its prompt.'
    : ''
  const action = followUp
    ? '\n  <follow-up prompt={"How should I pack " + n + " boxes?"}>Ask about packing</follow-up>'
    : ''

  return `Use a fenced \`dil\` block when a visual or interactive calculation helps. State the main insight in the surrounding Markdown.
Use synchronous JavaScript and a single JSX root. No imports, DOM, CSS, files or network. Controls pass their new value directly to onChange.
${medium} Keep key values outside graphics.${draft}

\`\`\`dil
const [n, setN] = useState(3);
return <card gap={3}>
  <slider label="Boxes (2 kg each)" min={1} max={10} value={n} onChange={setN}/>
  <metric label="Total weight" value={2 * n} suffix=" kg"/>${action}
</card>
\`\`\``
}
