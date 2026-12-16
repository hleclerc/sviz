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
| `{"to":2,"set":…,"at":3}` | a new state, seen from the instant 3 on; without `at`, always |
| `{"end":true}` | nothing more will come |

Options that are off, empty or not given are not written.

For `line` and `points`, `add` is one sample `[ x, y ]` or `[ x, y, low, high ]`, or columns as in `set`:
`{"x":…,"y":…,"low":…,"high":…}`. A column is a list, or `{"file":"data/000001.bin","type":"f8","shape":[1000]}`: numbers one after the other,
little endian, written before the line that names them. `null` is a value that is not finite.

A program that is killed writes no `end`. The page then says for how long the journal has been silent, from the dates the server gives.

## Written again

Opening a `View` on a directory takes the place of the view that was there: its journal, its `data/NNNNNN.bin`, its modules of other versions. Nothing
else in the directory is touched. A page open on the old view sees that the bytes it has are no longer the same, and loads itself again ( or asks, when it is
embedded: someone may be writing in it ).
