# SVG drawings

Choose a coordinate system around 320 to 400 units wide. Use a `viewBox` so the drawing fits its container. Include a short description and a separate result that works on a text terminal.

```dil
const [lit, setLit] = useState(3);
return <card gap={3}>
  <svg viewBox="0 0 320 76" ariaLabel="A battery with five equal charge segments">
    <rect x="6" y="6" width="294" height="64" rx="10" fill="none" stroke="secondary" strokeWidth="2"/>
    <rect x="305" y="26" width="10" height="24" rx="4" fill="secondary"/>
    {Array.from({length:5}, (_, i) =>
      <rect key={i} x={14 + i * 56} y="14" width="54" height="48" rx="4"
        fill={i < lit ? "accent" : "surface-secondary"}/>)}
  </svg>
  <slider label="Lit segments" min={0} max={5} value={lit} onChange={setLit}/>
  <metric label="Charge" value={20 * lit} suffix="%"/>
</card>
```

Use `g`, `rect`, `circle`, `ellipse`, `path`, `line`, `polygon`, `polyline`, `text` and `tspan`. Set `fill`, `stroke`, `strokeWidth`, `strokeLinecap`, `strokeDasharray`, `opacity` and `transform` directly on the shapes. Named colors adapt to the reader's theme. Hex colors work well for scenes.

- Center a label with `textAnchor="middle" dominantBaseline="central"`. Start with `fontSize="12"`. Leave room for long or wide labels, especially on phones. Draw labels last.
- Run connectors from edge to edge. Leave space above or below the connector if its label would cover a shape.
- In `defs`, use `linearGradient`, `radialGradient`, `stop`, `clipPath` and `marker` with local references such as `markerEnd="url(#tip)"`.
- For interaction use keyboard controls outside the drawing. A shape can also take `onClick` or `onHover`. Hover receives a boolean.
