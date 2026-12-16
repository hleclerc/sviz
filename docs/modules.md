# The modules

A module is one JavaScript file, complete in itself: it imports nothing. `core` follows the journal and opens the windows; the others draw.

| module | size | loaded when |
|---|---|---|
| `core` | 16 kB | always |
| `chart` | 20 kB | a chart appears |
| `math` | 650 kB | a `\( … \)` appears in a text; KaTeX, its style and its fonts |

`index.html` holds the SHA-256 of each one, and the browser refuses any other content. Where a file comes from therefore does not matter: a copy in the
view by default, or `View( modules_from = [ "../shared/", "https://…/" ] )`, the first address that gives the right file. `View.copy_modules( DIR )`
fills such a place.

A **profile** loads modules from the start, with settings if need be: `View( profile = "report" )`, or `profile = { "chart": { "height": 240 } }`.

## A module of one's own

```python
class Region( sviz.Window ):
    kind = "region"

sviz.modules.add( "region", "web/region.js", kinds = [ "region" ] )       # before the view is made
Region( view, "Cells of a region", radius = 3 )
```

```js
export const open = w => {
  // w.body, w.tools       the elements to fill: the window, the right of its title
  // w.options             what Python gave; w.settings: those of the profile
  // w.view, w.clock       the page ( element, write, numbers, redraw ), the instants
  return {
    item(i) { },           // once per item, before its data: i.kind, i.name, i.options
    draw(instant) { },     // after anything that changed, at most once per frame; i.state(instant) gives { set, added } or null
  };
};
export const start = (view, settings) => { };      // optional: called when a profile names the module
```

Large arrays go through `view.numbers( column )`, which gives `null` until they are there and then has everything drawn again.

Colours are the variables `--sviz-…` of the page ( `core.js` gives the default ones ).
