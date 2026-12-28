# Charts and metrics

For a trend, supply one record per observation. Set `xAxis` to the field holding the label. Each item in `series` names a numeric `dataKey`. Include units and a textual takeaway.

```dil
const samples = [17, 24, 21, 35, 32];
const data = samples.map((count, i) => ({ day: "Day " + (i + 1), count }));
return <card gap={2}>
  <title>Daily orders</title>
  <chart data={data} xAxis="day" height={185} showDots
    series={[{type:"line", dataKey:"count", label:"Orders", color:"accent", curve:"linear"}]}/>
  <metric label="Most orders in a day" value={Math.max(...samples)}/>
</card>
```

- Use `type: "bar"` for categories, `"line"` or `"area"` for a series over time, and `"scatter"` for pairs with numeric x and y. Set `curve: "linear"` for straight segments. Use the same `stackId` for bars to stack.
- For horizontal bars, set `layout="vertical"` on the chart. Control the range with `yAxis={{min:0, max:100}}`. Other chart options include `showLegend`, `showGrid`, `showTooltip` and `showYAxis`.
- For parts of a whole use `<pie-chart data={[{label:"Used",value:7},{label:"Free",value:3}]} innerRadius="60%" height={185}/>`. Use `segmented-bar-chart` with the same data for a compact strip.
- For a short comparison, place labeled bars together with one maximum. For example, `<bar label="Before" value={48} max={60} suffix=" ms" color="neutral"/>` followed by `<bar label="After" value={27} max={60} suffix=" ms"/>`. Use `valueLabel` to override the number shown without changing the length.
- Use a metric for a single result, such as `<metric label="Time saved" value={21} suffix=" ms" note="Per request"/>`. Round computed numbers for display.
