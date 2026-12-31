---
name: open-intelligence-ui
description: Draw inline diagrams, charts and interactive calculations in Markdown replies for hosts that render Open Intelligence UI (DIL).
---

Place a fenced `dil` block beside the idea it explains. Give the main insight in the surrounding Markdown so it survives in a text transcript. If the host provides `render_visual` for this purpose, call it with that insight in `summary` and the raw program in `source`. Omit the Markdown fences and show the visual only once. Use ordinary Markdown for prose, source links, code and static lookup tables.

Choose a useful initial state. Show the reader what changes when they change one input. Label units and assumptions, distinguish estimates from measurements and derive all related values from the same inputs.

## Write a visual

Use one JSX element or synchronous JavaScript followed by `return` and a single JSX root. Each block runs locally with its own state. Keep it self-contained. No imports, network, files, DOM or custom CSS. Use expressions inside braces. For literal braces, quote the text inside an expression such as `{"read({ id })"}`.

```dil
const [people, setPeople] = useState(5);
return <card gap={3}>
  <slider label="Guests" value={people} min={1} max={12} onChange={setPeople}/>
  <metric label="Pizzas to order" value={Math.ceil(people * 3 / 8)}/>
  <caption>Allow three slices per guest and eight slices per pizza.</caption>
</card>
```

## Choose the simplest useful view

- Compare quantities with adjacent `bar` elements on a shared scale. Use `chart` to show a trend. [Charts and metrics](references/charts.md)
- Show a shape, route or mechanism with `svg`. Provide a short `ariaLabel` and put important results outside the drawing. [SVG](references/svg.md)
- Make the result easy to find with `metric`. Use a `card` for the figure and a responsive `grid` to lay out related results. [Layout and color](references/components.md)
- Use a labeled `slider` for a quantity, `select` for named choices and `checkbox` for a switch. Event handlers receive values directly. [Controls and state](references/controls.md)

For A2UI hosts, use controlled fields with `onChange`. Put buttons outside drawings. Use a text label for each control and place its units in the label or suffix. A host can apply several field changes together.

For text terminals, prefer metrics, bars, tables and keyboard controls. A terminal may show only the description of a drawing. Keep essential information visible without hover or animation.

When the host supports drafts, a `follow-up` can offer to discuss the current selection. Include the selected values in the question. The reader decides whether to send it.
