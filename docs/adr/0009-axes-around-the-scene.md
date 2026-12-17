# 0009. The axes of a scene are around it, never in it

2026-12-17.

- **In 3D, a grid on the faces of the box at the back**, drawn before all the rest: what is in the box is in front of it, with no test of depth.
- **The graduations go along the outline of the box**, the edges between a face one sees and one that is hidden: nothing of the scene is under them, whatever the point of view. When it turns, they may go from one edge to another.
- **In 2D, they go along the borders of the window**, so that they are still there when one is close to a detail.
- **Off by default**: many scenes have no unit, and the axes take room around them.
- A picture by Blender has no axes: it is what is in the box.
