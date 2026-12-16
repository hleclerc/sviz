// sviz, the desk: the windows of a view that has its own page, as tiles one moves by their title, or floating over the others.
//
//   a title dragged onto the edge of a tile: beside it; onto its middle: they change places; the gap between two tiles: their sizes. Nearer to an edge that is also
//   the one of a group of tiles, beside the group; at the very edge of the page, all along the page.
//   While it is in the hand, the others are where they will be without it, and do not move under the pointer
//   in the panel of a window, which a click on the title opens: what it shows, at its top; make it float, put it away ( the corner of the page brings it back ), another one on the same things
//
// What one does is kept by the browser, for this page. Until then the windows are where the program said ( `layout`, rows of titles ), and in
// rows as they come for the others.
//
// A tile is { w } or { across, parts, sizes }, w the key of a window: its number and its title.


// ── 1. tree: how the room of the page is shared, without a page: only numbers and names

const GAP = 8, LEAST = 90, LOW = 140, BAND = 18;      // between two tiles, the least size one gives a tile, the height below which the page scrolls instead, how near to an edge each group is

const leaves = n => !n ? [] : n.w !== undefined ? [n.w] : n.parts.flatMap(leaves);
const pruned = (n, keep) => {              // without the windows that are not there, and without rows of one tile
  if (!n || n.w !== undefined) return n && keep(n.w) ? { ...n } : null;
  const parts = [], sizes = []; n.parts.forEach((p, i) => { const q = pruned(p, keep); if (q) { parts.push(q); sizes.push(n.sizes[i]); } });
  return parts.length > 1 ? { across: n.across, parts, sizes } : parts[0] || null;
};
// `w` beside the tile or the group made of the windows `at`: half of a tile, a third of a group, or an equal part where the tiles already go that way
const beside = (t, w, at, side) => {
  const across = side === "left" || side === "right", first = side === "left" || side === "top", is = n => { const l = leaves(n); return l.length === at.length && l.every(k => at.includes(k)); };
  const go = n => {
    if (is(n)) {
      if (n.parts && n.across === across) { n.sizes[first ? "unshift" : "push"](n.sizes.reduce((a, b) => a + b) / n.sizes.length); n.parts[first ? "unshift" : "push"]({ w }); return n; }
      const left = n.parts ? 2 : 1; return { across, parts: first ? [{ w }, n] : [n, { w }], sizes: first ? [1, left] : [left, 1] };
    }
    if (!n.parts) return n;
    const i = n.across === across ? n.parts.findIndex(is) : -1; if (i < 0) { n.parts = n.parts.map(go); return n; }
    const size = n.sizes[i] / (n.parts[i].parts ? 3 : 2); n.sizes[i] -= size; n.sizes.splice(first ? i : i + 1, 0, size); n.parts.splice(first ? i : i + 1, 0, { w });
    return n;
  };
  return t ? go(t) : { w };
};
const swap = (tree, a, b) => { const go = n => { if (n.w !== undefined) n.w = n.w === a ? b : n.w === b ? a : n.w; else n.parts.forEach(go); }; if (tree) go(tree); };
const rows = list => list.length < 2 ? list[0] || null : { across: false, parts: list, sizes: list.map(() => 1) }, row = ws => ws.length < 2 ? { w: ws[0] } : { across: true, parts: ws.map(w => ({ w })), sizes: ws.map(() => 1) };

const need = n => !n ? 0 : n.w !== undefined ? LOW : n.across ? Math.max(...n.parts.map(need)) : n.parts.reduce((h, p) => h + need(p), GAP * (n.parts.length - 1));
// the place of every tile and group: [ { n, x, y, w, h, groups: those it is in, the largest first } ], and what is between them: `gap( group, i, unit, x, y, w, h )`
function places(tree, W, H, gap = () => { }) {
  const all = [], lay = (n, x, y, w, h, groups) => {
    const me = { n, x, y, w, h, groups }; all.push(me); if (n.w !== undefined) return;
    const sum = n.sizes.reduce((a, b) => a + b), room = (n.across ? w : h) - GAP * (n.parts.length - 1); let at = n.across ? x : y;
    n.parts.forEach((p, i) => {
      const size = room * n.sizes[i] / sum, inside = [...groups, me]; n.across ? lay(p, at, y, size, h, inside) : lay(p, x, at, w, size, inside); at += size;
      if (i + 1 < n.parts.length) n.across ? gap(n, i, sum / room, at, y, GAP, h) : gap(n, i, sum / room, x, at, w, GAP);
      at += GAP;
    });
  };
  if (tree) lay(tree, 0, 0, W, H, []);
  return all;
}
