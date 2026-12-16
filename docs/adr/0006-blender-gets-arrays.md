# 0006. Blender gets arrays, not a view

2026-12-16. The former service read the store of the view on the disk: it had to run where the files were, and to know their format, the states, the fields, the colours, the cut.

- **The page sends what it shows**, as plain arrays: corners, centres, radii, colours, the corner taken away. `python -m sviz blender` knows nothing of views, and may run on any machine: the one of the card,
  while the view is here.
- **The scene is sent once**, the camera each time. The server keeps the last scene; it answers 409 when asked for another one, which the page then sends again.
- **A picture goes as soon as the scene is drawn again** ( turned, another instant, another colour ): it would no longer be a picture of it. 8 samples first, at half the size, then those asked.
- **errand starts it**, once a person authorized it on that machine: the page describes the program, its version of sviz ( from PyPI ) and where Blender is found or fetched, with its SHA-256. Nothing of it is asked
  before the button is pressed, nor offered by a page that comes from elsewhere than this machine. Without errand: `python -m sviz blender --port P`, and `?blender=http://127.0.0.1:P` in the address.
- The server only answers pages of this machine: any site may send a request to a local port.

Not done: images and volumes of the space, the colour by depth.
