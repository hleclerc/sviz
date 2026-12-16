# 0001. A directory, a journal, and pinned modules

2026-12-16, accepted by Hugo.

## Context

sviz comes from `sdot.viz`, whose page is one HTML file of 280 kB written by Python, with the data inside or in a `.sviz` store. It showed no curve
without a scene, its index was written whole at each instant, and it named sdot. It has to serve everywhere, answer pages included, and follow
computations that run.

## Decisions

- **A view is a directory**, with no extension of its own, and no server of its own. A single file is an export, to be decided later.
- **View, window, item; `add` and `set( …, at = )`.** This replaces `new_frame` ( everything that follows falls into an instant ) and `shared = True`: what does not
  move is given once, and each item goes at its own pace.
- **A journal that only gets longer**, and one file per large array. The cost of an instant does not depend on those before.
- **Modules pinned by fingerprint**, copied in the view by default. A view opens in ten years and without network; a site is trusted for what it sends, not for
  what it is.
- **The fingerprint is checked by the browser** ( `integrity` ), not by `crypto.subtle`, which pages served over plain HTTP from another machine do not have.
- **Charts are our own**, in SVG: 20 kB, and the same windows as the rest.
- **The page names no project.** A project adds a module.

## Consequences

Opened from the disk without a server, a view shows the command to type. `sdot.Visualizer` becomes a facade over these objects, then goes. Until
images, 3D and volumes are modules here, `sdot.viz` only gets corrections.
