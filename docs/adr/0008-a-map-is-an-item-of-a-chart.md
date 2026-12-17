# 0008. A map of values is an item of a chart

2026-12-17.

- **Not a kind of window, nor the image of a scene.** Curves are drawn over a map ( the best setting for each size ), on the same axes, graduated, logarithmic if need be; what saves a chart saves it.
  An image in a scene keeps the proportions of the space; a map fills its axes.
- **The cells are placed as they are drawn**: between two middles, half way on the scale of the axis. Middles that multiply on a logarithmic axis give cells of the same width.
- **`values[ i, j ]` is at `x[ i ]`, `y[ j ]`**, as for an image. Names along y go downwards, as the rows of a table.
- **The same colours at all the instants** by default: otherwise two instants cannot be compared. The panel gives each its own.
- **Rectangles while there are few cells** ( 4000 ), which stay sharp in an SVG; past that, one picture, where a pixel has the mean of its cells.
- **Stored in single precision**, not on two bytes as an image is: one reads the values under the pointer, and in the CSV.
