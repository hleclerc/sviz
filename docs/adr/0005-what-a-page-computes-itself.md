# 0005. What a page can compute itself is not a service

2026-12-16. sdot's viewer asked three servers, through errand: the ambient occlusion, the cells of a region, pictures by Blender.

- **Ambient occlusion** is made on the card: the depths of the scene seen from 64 directions, once for a state, then for each pixel seen the part of them from which nothing hides it. It needs no
  server, no authorization, works on a static site, and for balls as well as for faces. A million balls: 0.36 s for the 64 directions, then nothing more to turn. The former one cast rays in C++,
  up to a distance ( `radius` ), and kept one value per corner.
- **The cells of a region** were rebuilt by a server since a store held the sites alone. A view holds what bounds each cell, and the page builds them: a region is a choice among them. `entire` makes the
  cut take whole elements.
- **Blender** stays a service: no page can do it. See 0006.
