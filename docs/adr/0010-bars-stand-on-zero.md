# 0010. Bars stand on zero

2026-12-17.

- **An item of a chart**, as a map is: a histogram goes under the curve that is compared to it, on the same axes.
- **From 0, always**: the height of a bar is its value, so the axis holds 0. On a logarithmic scale there is no 0: bars start from the decade under the least value, and only their ends can be compared.
- **Placed as the cells of a map**: ranks, names, middles or edges ( `along.py`, `Along` in the page ). `numpy.histogram` gives what `set` takes, in its order.
- **The same name is the same place** for all the bars of a chart, whatever the order each one gives them in. One that has no value there leaves its room empty: a colour keeps its side.
- **Side by side or stacked is a choice of the window**, not of an item: it is about all of them. Not on a logarithmic scale, where a sum of heights means nothing; the errors are then only under the pointer.
- **Nothing is hidden when there are more bars than pixels**: a pixel shows all that its bars cover, so a single high one is seen.
- **Their numbers are written for all the bars of an item, or for none**: a few of them would look chosen.
- **No bars lying down yet**: long names are slanted, as those of a map.
