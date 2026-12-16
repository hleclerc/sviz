# sviz

Curves, and soon images, 3D and volumes, in a directory that any HTTP server shows, while the program that computes them still runs.

```python
import sviz

view  = sviz.View( "run.view", "My run" )
chart = view.chart( "Convergence", log = True, xlabel = "passes" )
gap   = chart.line( "gap" )

for p in range( 100 ):
    gap.add( p, 0.9 ** p )          # the open page gets it
```

    errand open run.view            # or: python3 -m http.server --bind 127.0.0.1 --directory run.view

It needs Python alone; numpy is used for what numpy holds. The page needs no network.

## The objects

A **view** is the directory, a **window** is what is seen in one place of it, an **item** is what data is given to. Each call gives
back what it made.

| | |
|---|---|
| `View( path, title )` | closes by itself at the end of the program, or of a `with` |
| `view.chart( title, log, xlog, xlabel, ylabel, height, x_is_instant )` | a window of curves and measures |
| `chart.line( name )` | samples joined by a line; their errors are a band |
| `chart.points( name )` | samples one by one; their errors are bars |

Two verbs for the data:

- `add( x, y )` makes it longer, by one sample or by arrays;
- `set( x, y )` replaces it. With `at`, the state is the one seen from this instant on, until the next one: a slider appears in the page.

An error is `err = …` ( on each side ), or `low = …, high = …`. A value that is not finite is a hole in the curve. `\( … \)` is a formula in
every title, name and label.

## In a page of one's own

```python
view  = sviz.View( directory, embedded = True )       # writes no index.html
chart = view.chart( "Convergence" )
html  = f"<p>It converges:</p>{ chart.place() }<p>…</p>{ view.head() }"
```

Each window has its own slider there, and a page written again asks before it is loaded again.

## More

- [docs/format.md](docs/format.md): what the directory holds
- [docs/modules.md](docs/modules.md): the JavaScript, the profiles, a module of one's own
- [docs/adr](docs/adr): why it is so

## Working on it

    PYTHONPATH=src python -m pytest       # the pages are opened in Electron: npm install electron, or $SVIZ_ELECTRON; skipped without it
