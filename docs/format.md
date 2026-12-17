# The directory of a view

    index.html       the title, the modules and their fingerprints; no data
    view.jsonl       the journal
    data/000001.bin  the large arrays
    modules/*.js     the JavaScript

Any name may end the directory; `.view` is the habit, and what `errand` knows.

## The journal

One JSON object per line, in the order things were said. The file only gets longer, and a line counts once its end of line is there. The
page asks for what follows what it has ( `Range: bytes=N-` ); a server without ranges gives it all each time, which works too.

| line | |
|---|---|
| `{"sviz":1,"id":"…"}` | the first one: the version of this format, and the identity that `index.html` says too |
| `{"id":1,"window":"chart","title":"…", …options}` | a window, of this kind |
| `{"id":2,"item":"line","of":1,"name":"…", …options}` | an item, in the window 1 |
| `{"to":2,"add":…}` | the last state of the item 2 gets longer |
| `{"to":2,"set":…,"at":3}` | a new state, seen from the instant 3 on; without `at`, always. `[0.1,30]` with two axes, `[0.1,null]` where the second one does not matter |
| `{"show":5,"in":2}` | the item 5 is also seen in the window 2, from now on |
| `{"end":true}` | nothing more will come |

Options that are off, empty or not given are not written.

For `line` and `points`, `add` is one sample `[ x, y ]` or `[ x, y, low, high ]`, or columns as in `set`:
`{"x":…,"y":…,"low":…,"high":…}`. A column is a list, or `{"file":"data/000001.bin","type":"f8","shape":[1000]}`: numbers one after the other,
little endian, written before the line that names them. `null` is a value that is not finite.

For `heatmap`, `set` is `values` [ nx, ny ], the last direction the fastest, and for each axis nothing ( 0, 1, 2… ), `x` ( nx middles, or nx + 1 edges ) or `xnames`; `range`, the extreme values,
and `least`, the smallest positive one when the lowest is not. `add` has the next columns, with their `x` or `xnames`.

For `bars`, `set` and `add` are `values` [ n ], `low` and `high` when there is an error, and nothing, `x` or `xnames`, as for a map; `"stacked":true` is an option of their window.

A program that is killed writes no `end`. The page then says for how long the journal has been silent, from the dates the server gives.

A window may say `"items":[2,5]`: items of other windows, seen there too; and `"away":true`: it waits on the shelf. An item may say `"hidden":true`: the panel of its window shows it. Items of the same
name in a window are shown and hidden together.

### Which state is seen

Among the states that are after the instant shown on no axis, the last one, the first axis deciding first. A state without `at` comes before all the others.

### Scenes

| item | `set` ( and `add`, for a cloud ) |
|---|---|
| `cloud` | `position` [ n, d ], `radius` a number or [ n ], `matrix` [ n, 4 ] ( the ellipses, row by row ) |
| `edges` | `position`, `edge` [ m, 2 ] |
| `faces` | `position`, `corner` [ k ]: the positions of the corners of every face, one after the other; `start` [ faces + 1 ]: where each one begins |
| `cells` | `direction` [ m, d ], `offset` [ m ]: `direction · x <= offset`; `start` [ cells + 1 ] |
| `image`, `volume` | `values`, the last direction the fastest, in the unit `unit`; -2 where there is none. `[ nx, ny, 3 ]` bytes: a photograph. `through`: the largest sum of a volume along an axis |

and for the four first ones `color` [ n, 4 ] bytes, `dark` the same on a dark page when they differ, `fields` { name: [ n ] }, `range` { name: [ low, high ] } without the extreme values, `box` [ lowest, highest corner ]. The page frames a scene,
and scales its colours over all the instants, from `box` and `range` alone: it only loads the arrays of what it shows, and forgets the oldest ones.

The `box` is what the camera has in the picture: that of the positions, unless it was said otherwise; `null`, nothing of them. The same array is written once: several lines may name one file.

An array is nested lists, or `{"file":…,"type":…,"shape":[…]}`, with `"from"` and `"bytes"` when it is a part of a file that holds several ( `one_file` ), of type `f8`, `f4`, `f2`, `i4`, `u2` or `u1`. With `"pack":true`, the file is deflated, after the first byte of every number, then the second, and so on. With
`lo` and `step`, the numbers are `lo + step × code`, column by column, and the code 65535 is not a number.

## Written again

Opening a `View` on a directory takes the place of the view that was there: its journal, its `data/NNNNNN.bin`, its modules of other versions. Nothing
else in the directory is touched. A page open on the old view sees that the bytes it has are no longer the same, and loads itself again ( or asks, when it is
embedded: someone may be writing in it ).
