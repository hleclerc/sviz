# The modules

A module is one JavaScript file, complete in itself: it imports nothing. `core` follows the journal and opens the windows; the others draw.

| module | size | loaded when |
|---|---|---|
| `core` | 45 kB | always |
| `desk` | 17 kB | the view has its own page: tiles, floating windows |
| `export` | 14 kB | a panel is opened: PNG, GIF, WebM |
| `chart` | 60 kB | a chart appears: curves, measures, bars, maps of values |
| `scene` | 126 kB | a scene appears: points, images, faces, cells, volumes |
| `blender` | 9 kB | the panel of a scene in 3D is opened, in a page served by this machine: pictures by Blender |
| `math` | 650 kB | a `\( … \)` appears in a text; KaTeX, its style and its fonts |

`index.html` holds the SHA-256 of each one, and the browser refuses any other content. Where a file comes from therefore does not matter: a copy in the
view by default, or `View( modules_from = [ "../shared/", "https://…/" ] )`, the first address that gives the right file. `View.copy_modules( DIR )`
fills such a place.

A **profile** loads modules from the start, with settings if need be: `View( profile = "report" )`, or `profile = { "chart": { "height": 240 } }`.

A module may load another one by `view.load( name )`. It says so when it is added, `sviz.modules.add( …, brings = [ "blender" ] )`, so that the copy in a view holds both.

The sources of `core`, `chart`, `scene` and `desk` are cut in several files, put one after the other in the order of their names: `Module( path = a directory )`, or a list of files and directories, as for the scales of
colours and the graduations that `chart` and `scene` both hold. Nothing else is done to them.

All the scenes of a page are drawn by one WebGL context, then copied to their windows: a browser gives few of them. The same item in two windows is on the card once.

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
  // w.panel               w.panel.section( "display", kit => { kit.check( "axes", on, v => … ); … } ): check, range, select, choice, button, text
  // w.nav                 w.nav.takes( e ): this wheel is for the window ( always, if it is a pinch ); else leave it to the page, and w.nav.pulse() shows the switch
  // w.options             what Python gave; w.settings: those of the profile
  // w.view, w.clock       the page ( element, write, numbers, redraw ), the instants
  return {
    item(i) { },           // once per item, before its data: i.kind, i.name, i.options
    picture({ scale }) { },      // optional: a canvas; PNG, GIF and WebM are then offered. Also svg(), csv(), settled(), twin(), close(): see `core/1_page.js`
    draw(instant) { },     // after anything that changed, at most once per frame; i.state(instant) gives { set, added } or null. An instant is a list, one number per axis
  };
};
export const start = (view, settings) => { };      // optional: called when a profile names the module
```

Large arrays go through `view.array( a )`, `{ a, type, shape }`, or `view.numbers( column )` for the numbers alone: both give `null` until they are there, and then have everything drawn again.

Colours are the variables `--sviz-…` of the page ( `core` gives the default ones, for a light and a dark page ); `view.theme` is `light` or `dark`, and all is drawn again when it changes. An item's
colour may be `light-dark( #a33, #f88 )`.
