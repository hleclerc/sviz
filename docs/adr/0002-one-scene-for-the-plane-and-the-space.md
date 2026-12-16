# 2. One scene for the plane and the space, one card for the page

Accepted, 2026-12-16.

The viewer of sdot drew one scene per page: a pool of vertices, points, edges and faces in common lists, cut in frames, with views, layers and windows of images added beside it one after the other.
Its code is in `legacy/sdot-viz`, with its history. What is kept from it is what the card does and what the gestures do; the rest is said again with the three levels of
sviz ( view, window, item ).

- **An image is a scene with an image in it.** There is no other window for images, and no layer: an item is shown or hidden by its name.
- **What was a view beside another is a window.** The items and the point of view are shared by name ( `items`, `camera` ), so the data is written once.
- **Points are balls seen by their rays.** A ball, its section by the cut and the sum of the densities are exact at each pixel; nothing is meshed.
- **The journal says what the page needs before any array**: the box and the range of the values of each state. The picture does not jump while a film is played, and only what is
  seen is loaded.
- **One WebGL context for the page.** A browser gives about sixteen and takes back the first ones; a report may hold more scenes. The card draws, the windows are plain canvases.
- **An instant has axes.** The state seen is the last one that is after the instant on no axis: an item that does not depend on an axis says nothing of it.

Not taken over: the studio floor and its shadow, the baked occlusion, Blender, the region service, films as GIF, VTK. They come with the move of sdot and otrec, or are dropped then.
