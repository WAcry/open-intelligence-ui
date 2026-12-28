# Controls and state

Display the result next to its controls. Define initial values with `useState` and calculate the output directly from those values on each render.

```dil
const [size, setSize] = useState("Large");
const [extra, setExtra] = useState(false);
const ounces = size === "Large" ? 14 : 10;
return <card gap={3}>
  <select label="Cup size" options={["Small", "Large"]} value={size} onChange={setSize}/>
  <checkbox label="Add a 1 fl oz espresso shot" checked={extra} onChange={setExtra}/>
  <metric label="Drink volume" value={ounces + (extra ? 1 : 0)} suffix=" fl oz"/>
</card>
```

- Give controls visible labels. `onChange` receives a value directly. A `slider` sends a number. Set `min`, `max`, `step` and `value`. It displays the value automatically. Set units with `suffix`.
- A `checkbox` uses `checked` and sends a boolean. A `select` sends the chosen value. Give it an array of strings or objects like `{label:"Large", value:"L"}`. On the web, `segmented-control` and `radio-group` accept the same options.
- On the web, `input` and `textarea` send strings. Even for `inputType="number"`, keep the text in state and convert with `Number` for calculations.
- Use `<button onClick={() => setSize("Small")}>Use small cup</button>` for an action. Set `disabled` if needed.
- When the host offers a draft action, use `<follow-up prompt={"Suggest a recipe for a " + size + " cup."}>Ask for a recipe</follow-up>`. Include all relevant inputs. The host handles editing and sending.
- Other hooks include `useMemo(fn, deps)`, `useCallback(fn, deps)`, `useRef(value)`, `useId()` and `useEffect(fn, deps)`. For web layouts, `useTheme().isDark` and `useIsMobile()` help adapt a drawing. For a web animation `useNow(playing, 100)` returns the current time in milliseconds. The shortest refresh interval is 50 ms.
