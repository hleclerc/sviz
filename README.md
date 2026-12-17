# sviz

Curves, images, 3D and volumes, in a directory that any HTTP server shows, while the program that computes them still runs.

    pip install sviz

```python
import sviz

view  = sviz.View( "run.view", "My run" )
chart = view.chart( "Convergence", log = True, xlabel = "passes" )
gap   = chart.line( "gap" )

for p in range( 100 ):
    gap.add( p, 0.9 ** p )          # the open page gets it
```

    errand open run.view            # or: python -m sviz show run.view

`sviz.show( view )` does it from the program: in a notebook, in a frame; else in the browser. Any HTTP server will do ( `python3 -m http.server --bind 127.0.0.1 --directory run.view` ); opened as a
file, the page cannot read its data.

The curves need Python alone, the scenes numpy. The page needs no network, and a browser with WebGL 2 for the scenes.

## The objects

A **view** is the directory, a **window** is what is seen in one place of it, an **item** is what data is given to. Each call gives
back what it made.

| | |
|---|---|
| `View( path, title )` | closes by itself at the end of the program, or of a `with` |
| `view.chart( title, log, xlog, xlabel, ylabel, stacked, height, x_is_instant )` | a window of curves, measures, bars and maps of values |
| `chart.line( name )` | samples joined by a line; their errors are a band |
| `chart.points( name )` | samples one by one; their errors are bars |
| `chart.bars( name, numbers )` | bars from 0, by name, by number, or by interval: a histogram; several stand side by side, or are `stacked` |
| `chart.heatmap( name, map, log, between, numbers )` | values over the two axes, as colours; under the curves |
| `view.scene( title, cut, camera, show, axes, … )` | a window in 2D or in 3D: what is put in it says which |
| `scene.cloud( name, color, field, density )` | points, discs, ellipses or balls |
| `scene.image( name, corners, map, between )` | values on a grid of the plane, or of a slice of the space; a photograph |
| `scene.edges( name )`, `scene.faces( name )` | segments, polygons |
| `scene.cells( name )` | convex cells, given by the half-spaces that bound them; in dimension 4 and above, their cut |
| `scene.volume( name, corners, levels )` | values on a grid of the space |

Two verbs for the data:

- `add( x, y )` makes it longer, by one sample or by arrays;
- `set( x, y )` replaces it. With `at`, the state is the one seen from this instant on, until the next one: a slider appears in the page.

```python
scene = view.scene( "The balls", cut = True )                       # a corner taken away, to see inside
balls = scene.cloud( "balls", field = "t" )
balls.set( positions, radius = radii, fields = { "t": temperatures }, at = step )
```

An instant may have several axes: `View( …, instant = ( "mass", "step" ) )`, then `at = ( 0.1, 30 )`, or `at = { "mass": 0.1 }` for what does not depend
on the step. A slider each, the last one running fastest.

**Bars** are placed by names, by numbers, or by edges, as `numpy.histogram` gives them. The same name is the same place for all the bars of a chart; curves are drawn over them:

```python
times = view.chart( "Time", ylabel = "seconds" )
times.bars( "read"  ).set( [ 1.2, 0.8 ], [ "direct", "multigrid" ] )
times.bars( "solve" ).set( [ 12.4, 3.1 ], [ "direct", "multigrid" ], err = [ 1, 0.4 ] )     # then .add( 6.2, "gradient" ): one more bar

view.chart( "Residuals" ).bars( "count" ).set( *numpy.histogram( residuals, 60 ) )
```

**A map of values** says where its cells are by their middles, their edges ( one more ), or names, and may grow a column at a time:

```python
errors = view.chart( "Error", xlabel = "method", ylabel = "case" ).heatmap( "error", map = "coolwarm", numbers = True )
errors.set( values, [ "direct", "multigrid" ], [ "ring", "disc", "cloud" ] )            # values[ i, j ] at x[ i ], y[ j ]; names along y are read downwards

counts = view.chart( "Residuals", xlabel = "pass" ).heatmap( "cells", log = True )       # log: that of the colours; that of the axes is said by the chart
counts.add( histogram, 0, edges )                                                        # then counts.add( histogram, p )
```

**The same item in several windows**: `view.scene( "Whole", items = [ balls ], camera = scene )`, from the same point of view; the data is written once.

**Seeing inside.** `cut = True` takes a corner away; `entire = True` takes whole balls and cells, instead of going through them; `occlusion = True` lights the scene from everywhere, so that
hollows are dark. All three are in the panel too, and need nothing but the page.

**Colours by a value.** `field` says which value colours an item; `view.scene( map = "cyclic", between = ( 0, 60 ) )` says the colours and their two ends. `cyclic` ends where it starts: for angles and phases.

**Graduated axes.** `axes = True`, or their names, `axes = ( "x ( mm )", "t ( s )", "energy" )`: a grid behind the scene and graduations along the outline of its box; in 2D, along the borders of the window.

**Pictures by Blender.** In the panel of a scene in 3D, when the page is served by this machine: the same view, with the light computed ( Cycles ). errand starts Blender, once you authorized it, here or on another
machine. By hand: `python -m sviz blender --port 8123`, then `?blender=http://127.0.0.1:8123` at the end of the address. Images and volumes are not in these pictures yet.

**Densities.** `scene.cloud( density = "rho" )` says that each ball is a particle of density `rho ( 1 - r² / R² )`. The scene can then show their sum, exactly, pixel by pixel: in
the plane, on the faces of the cut ( `show = "cut"` ) or along the lines of sight ( `"through"` ); and beside a `volume`, the difference of the two.

**Room.** An array is written with the precision it comes with, 4 bytes at most: give `float16` for less, or `View( compact = True )`.

**On another machine.** In a run of [errand](https://github.com/errand-run/errand), the view is named again as it grows, so that what is new comes back while it runs.

An error is `err = …` ( on each side ), or `low = …, high = …`. A value that is not finite is a hole in the curve. `\( … \)` is a formula in
every title, name and label.

## In the page

Over a window, its title, then the names of its curves or its scales of colours. A click on the title opens the panel, where everything that can be set is; at its top, the choice of what the window shows.
At the top right of the page, what is common to the windows: which ones are seen, the layout of the start and what is saved of the whole page; then, when the page scrolls, the switch that gives the wheel and
the fingers to the windows or to the page ( in each window, when they are in a text ).

- **In a scene**, a drag turns ( in 2D: moves ); with Shift or the right button, it moves; a double click shows the whole. A pinch or Ctrl + wheel gets closer; with the switch on, the wheel moves.
- **In a chart**, a drag sideways zooms ( over a map, a drag takes a part of both axes ), a double click shows the whole. The pointer over the bars of a place says them all, and their sum when they are stacked. A pinch or Ctrl + wheel zooms; with the switch on, the wheel moves.

- **The windows move** by their title. The others take the room at once, as they will be, and a frame shows the place to come; Escape puts it back. Onto the middle of another one, in its place; near an edge, half of it; nearer still, beside its whole row or column; at the edge of the page, the whole height or width.
  The gap between two of them sets their sizes. From the panel, a window is made large, floats, is put away, or is duplicated ( another point of view, another field ). The browser keeps all this; `View( layout = [ [ "Balls", "Object" ], "Loss" ] )` says the start, `layout = False` a plain grid.
- **A scale of colours** goes from the title to anywhere over its scene, and back when it is dropped on the title; a click on it chooses the field, the colours and their range; another click closes that.
- **Saved**, one window from its panel, the page as it is arranged from its corner: PNG at one, two or four times the size; SVG and CSV for a chart; GIF or WebM along an axis of instants.

## Light, dark

`View( theme = "dark" )` is the default; `"light"`; `"auto"` takes the one of the page that shows the view in a frame, with its background, and follows it, else the one of the system. `?theme=light` in the address says it
too. A colour may differ: `color = "light-dark( #a33, #f88 )"`, or a pair `colors = ( on light, on dark )` for colours given one by one.

## For a site

`View( one_file = True, compact = True )` keeps all the arrays in one file, of which the page only asks for the parts it shows. `playable = False` draws the slider without its button,
`view.chart( …, away = True )` leaves a window out, to be shown from the corner of the page, `scene.image( …, shown = False )` an item to be shown from the panel.

After an update of sviz, `python -m sviz refresh DIRECTORY` gives the new JavaScript to the views of a site, without computing them again.

## In a page of one's own

```python
view  = sviz.View( directory, embedded = True )       # writes no index.html
chart = view.chart( "Convergence" )
html  = f"<p>It converges:</p>{ chart.place() }<p>…</p>{ view.head() }"
```

Each window has its own slider there, and a page written again asks before it is loaded again.

## For ParaView

    sviz.write_vtk( "run.view", "for_paraview" )           # or: python -m sviz vtk run.view for_paraview

writes what the scenes of a view show, one series per item ( `balls.pvd` and its files, with their times ), also while the program still runs, or from another one. A *Glyph* of spheres scaled by
`radius`, scale factor 2, shows the balls. Images and volumes are kept on two bytes in a view, so about three digits of them come out; positions and fields come out in single precision
( 1/65000 of their range in a `compact` view ).

`sviz.Record( "run.view" )` reads a view back in Python: its items, their states, their arrays, their curves.

## More

- `docs/format.md`: what the directory holds
- `docs/modules.md`: the JavaScript, the profiles, a module of one's own
- `docs/adr`: why it is so

## Working on it

    PYTHONPATH=src python -m pytest       # the pages are opened in Electron: npm install electron, or $SVIZ_ELECTRON; skipped without it
