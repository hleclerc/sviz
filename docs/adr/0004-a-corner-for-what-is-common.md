# 0004. A corner of the page for what is common to its windows

2026-12-16. Completes 0003, whose icon of navigation in each window and shelf of hidden windows go.

- **While a window is moved, the others are shown where they will be without it.** The place to come is computed from that layout; seen on the former one, nobody could tell where to point.
  They do not move again until the window is let go. Escape puts it back.
- **At the bottom right of the page, two icons**: which windows are seen ( with the number of those that are not ), and the navigation, always visible since it is one switch for all.
  On the line of the slider when there is one, over the windows when there is none.
- **The whole page is saved from there**, as it is arranged: the picture of each window, as it saves it itself, put at its place. So a module that has `picture` has nothing more to do.
- In a text ( `embedded` ), the windows have no page of their own: each keeps its icon.
