# Layout and color

Group related values with spacing and alignment. Let narrow screens stack the columns.

```dil
const distances = [2, 5, 10];
return <card gap={3}>
  <title>Walking at 5 km/h</title>
  <grid minChildWidth={120} gap={3}>
    {distances.map(km =>
      <metric key={km} label={km + " km"} value={60 * km / 5} suffix=" min"/>)}
  </grid>
</card>
```

- Use `col` to stack children. For a row, try `<row align="center" justify="between" wrap gap={2}>`. Numeric `gap` and `padding` use 4 px units. Numeric `width` and `height` are pixels. Percentage widths such as `width="75%"` are also available.
- Use `grid` with `minChildWidth` for flexible columns. Use `columns` for a fixed count. Repeated items should have a stable `key`.
- Use `title`, `text` and `caption` for headings, content and assumptions. Set `size`, `weight`, `color` or `textAlign` directly on these elements. For rich content use `bold`, `italic`, `code`, `blockquote`, `markdown` or `<math value="x^2" block/>`.
- For data that changes with an input, use `table`, `table-row` and `table-cell`. A cell can take `header` or `align="right"`.
- Text colors are `primary`, `secondary` and `tertiary`. Pick `neutral` for baselines, `accent` for emphasis and `accent-2` for a second category. Other options are `success`, `warning` and `danger`. Use a pale fill such as `accent-soft` or `surface-secondary` behind text. For a solid `accent` background use `on-accent` text.
- Images require embedded raster data and an `alt` description. A `link` can target a local ID such as `href="#details"`. Keep external links in Markdown.
