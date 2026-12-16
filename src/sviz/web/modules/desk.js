// sviz, the desk: the windows of a view that has its own page, as tiles one moves by their title, or floating over the others.
//
//   a title dragged onto the edge of a tile: beside it; onto its middle: they change places; the gap between two tiles: their sizes
//   in the panel of a window: make it float, put it away ( its name stays below ), another one on the same things, all as at the start
//
// What one does is kept by the browser, for this page. Until then the windows are where the program said ( `layout`, rows of titles ), and in
// rows as they come for the others.
//
// A tile is { w } or { across, parts, sizes }, w the key of a window: its number and its title.

const WORDS = {
  en: { float: "float", tile: "among the tiles", away: "put away", gone: "remove", twin: "duplicate", first: "layout of the start", move: "move" },
  fr: { float: "détacher", tile: "remettre dans les tuiles", away: "ranger", gone: "supprimer", twin: "dupliquer", first: "disposition d'origine", move: "déplacer" },
};
const CSS = `
.sviz-grid.sviz-desk{display:block;position:relative;flex:1 0 auto} .sviz-desk>.sviz-window{position:absolute}
.sviz-desk .sviz-title{cursor:grab;user-select:none;-webkit-user-select:none} .sviz-desk .sviz-title:empty{display:inline} .sviz-desk .sviz-title:empty::before{content:"⠿"} .sviz-window.large .sviz-title{cursor:default}
.sviz-desk>.sviz-window.floating{box-shadow:0 6px 26px #000c;border-color:#3a3a3a} .sviz-desk>.sviz-window.open{z-index:40!important}
.sviz-grow{position:absolute;right:0;bottom:0;width:16px;height:16px;cursor:nwse-resize;z-index:5;display:none} .sviz-window.floating:not(.large) .sviz-grow{display:block}
.sviz-gap{position:absolute;z-index:2;border-radius:3px} .sviz-gap:hover{background:var(--sviz-accent);opacity:.5}
.sviz-target{position:absolute;z-index:50;pointer-events:none;background:color-mix(in srgb,var(--sviz-accent) 22%,transparent);border:2px solid var(--sviz-accent);border-radius:8px;box-sizing:border-box;display:none}
.sviz-away{display:flex;flex-wrap:wrap;gap:8px} .sviz-away:empty{display:none} .sviz-away button{font:12px -apple-system,system-ui,sans-serif;color:var(--sviz-fg);background:none;border:1px solid var(--sviz-line);border-radius:5px;padding:2px 10px;cursor:pointer}
`;
const GAP = 8, LEAST = 90, LOW = 200;        // between two tiles, the least size one gives a tile, the height below which the page scrolls instead

export function start(view, { layout } = {}) {
  if (!view.grid) return;                    // in a page written by someone else, a window stays where its text is
  const { element, grid: desk } = view, words = WORDS[view.lang], place = "sviz.desk " + location.pathname;
  element("style", "", document.head, CSS); desk.classList.add("sviz-desk");
  const target = element("div", "sviz-target", desk), shelf = element("div", "sviz-away"); desk.after(shelf);
  const known = new Map(), keys = new Map(); let chosen = null, tree = null, floats = {}, away = [], twins = [], rects = new Map(), gaps = [], top = 10;
  try { chosen = JSON.parse(localStorage.getItem(place)); } catch { }

  // ── the tree
  const leaves = n => !n ? [] : n.w !== undefined ? [n.w] : n.parts.flatMap(leaves);
  const pruned = (n, keep) => {              // without the windows that are not there, and without rows of one tile
    if (!n || n.w !== undefined) return n && keep(n.w) ? { ...n } : null;
    const parts = [], sizes = []; n.parts.forEach((p, i) => { const q = pruned(p, keep); if (q) { parts.push(q); sizes.push(n.sizes[i]); } });
    return parts.length > 1 ? { across: n.across, parts, sizes } : parts[0] || null;
  };
  const beside = (w, at, side) => {
    const across = side === "left" || side === "right", first = side === "left" || side === "top";
    const go = n => {
      if (n.w !== undefined) return n.w !== at ? n : { across, parts: first ? [{ w }, n] : [n, { w }], sizes: [1, 1] };
      const i = n.parts.findIndex(p => p.w === at);
      if (i >= 0 && n.across === across) { const half = n.sizes[i] / 2; n.sizes.splice(i, 1, half, half); n.parts.splice(first ? i : i + 1, 0, { w }); } else n.parts = n.parts.map(go);
      return n;
    };
    tree = tree ? go(tree) : { w };
  };
  const take = w => { tree = pruned(tree, k => k !== w); delete floats[w]; away = away.filter(k => k !== w); };
  const swap = (a, b) => { const go = n => { if (n.w !== undefined) n.w = n.w === a ? b : n.w === b ? a : n.w; else n.parts.forEach(go); }; go(tree); };
  const last = w => { const at = leaves(tree).at(-1); at === undefined ? tree = { w } : beside(w, at, "right"); };
  const rows = list => list.length < 2 ? list[0] || null : { across: false, parts: list, sizes: list.map(() => 1) }, row = ws => ws.length < 2 ? { w: ws[0] } : { across: true, parts: ws.map(w => ({ w })), sizes: ws.map(() => 1) };

  // where the windows are, from what was chosen, else from what the program said; the others in rows below
  function arrange() {
    const named = new Set(), byTitle = t => { for (const [k, f] of known) if (f.name === t && !named.has(k) && !f.twin) { named.add(k); return k; } return null; };
    const base = chosen || { tree: rows((layout || []).map(r => r.map(byTitle).filter(k => k)).filter(r => r.length).map(row)), floats: {}, away: [] };
    floats = Object.fromEntries(Object.entries(base.floats).filter(([k]) => known.has(k)).map(([k, f]) => [k, { ...f, z: ++top }])); away = base.away.filter(k => known.has(k)); tree = pruned(structuredClone(base.tree), k => known.has(k) && !floats[k] && !away.includes(k));
    const there = new Set([...leaves(tree), ...Object.keys(floats), ...away]), fresh = [...known.keys()].filter(k => !there.has(k)), n = desk.clientWidth < 700 ? 1 : fresh.length <= 4 ? 2 : 3, more = [];
    for (let i = 0; i < fresh.length; i += n) more.push(row(fresh.slice(i, i + n)));
    if (more.length) { const below = rows(more); tree = !tree ? below : { across: false, parts: [tree, below], sizes: [tree.across === false ? tree.parts.length : 1, more.length] }; }
    draw();
  }
  function keep() { chosen = { tree, floats, away, twins }; try { localStorage.setItem(place, JSON.stringify(chosen)); } catch { } draw(); }

  const need = n => !n ? 0 : n.w !== undefined ? LOW : n.across ? Math.max(...n.parts.map(need)) : n.parts.reduce((h, p) => h + need(p), GAP * (n.parts.length - 1));
  function draw() {
    for (const g of gaps) g.remove(); gaps = []; rects = new Map(); desk.style.minHeight = need(tree) + "px"; const W = desk.clientWidth, H = desk.clientHeight;
    const lay = (n, x, y, w, h) => {
      if (n.w !== undefined) { rects.set(n.w, { x, y, w, h }); return; }
      const all = n.sizes.reduce((a, b) => a + b), room = (n.across ? w : h) - GAP * (n.parts.length - 1); let at = n.across ? x : y;
      n.parts.forEach((p, i) => {
        const size = room * n.sizes[i] / all; n.across ? lay(p, at, y, size, h) : lay(p, x, at, w, size); at += size;
        if (i + 1 < n.parts.length) { const g = element("div", "sviz-gap", desk); g.style.cssText = n.across ? `left:${at}px;top:${y}px;width:${GAP}px;height:${h}px;cursor:col-resize` : `left:${x}px;top:${at}px;width:${w}px;height:${GAP}px;cursor:row-resize`; gaps.push(g); resize(g, n, i, all / room); }
        at += GAP;
      });
    };
    if (tree) lay(tree, 0, 0, W, H);
    for (const [k, f] of known) {
      const o = floats[k], r = rects.get(k) || o && { x: Math.max(0, Math.min(o.x, W - 60)), y: Math.max(0, Math.min(o.y, H - 40)), w: Math.min(o.w, W), h: Math.min(o.h, H) }; f.box.style.display = r ? "" : "none"; f.box.classList.toggle("floating", !!o);
      if (r) Object.assign(f.box.style, { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px", zIndex: o ? o.z : 1 });
    }
    shelf.textContent = ""; for (const k of away) { const b = element("button", "", shelf, "+ " + known.get(k).title.textContent); b.type = "button"; b.onclick = () => { take(k); last(k); keep(); }; }
    view.redraw();
  }
  const resize = (g, n, i, unit) => view.drag(g, {       // ( the gap that is held is drawn again at each move: what follows the pointer is the page )
    start: () => n.sizes.slice(), end: keep,
    move: (dx, dy, from) => { const least = LEAST * unit, s = from[i] + from[i + 1], a = Math.max(Math.min(least, s / 2), Math.min(s - Math.min(least, s / 2), from[i] + (n.across ? dx : dy) * unit)); n.sizes[i] = a; n.sizes[i + 1] = s - a; draw(); },
  });

  // the tile under the pointer, and which part of it
  const under = (m, w) => {
    const o = desk.getBoundingClientRect(), x = m.clientX - o.left, y = m.clientY - o.top;
    for (const [k, r] of rects) if (k !== w && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) { const u = (x - r.x) / r.w, v = (y - r.y) / r.h, d = { left: u, right: 1 - u, top: v, bottom: 1 - v }, side = Object.keys(d).reduce((a, b) => d[a] < d[b] ? a : b); return { k, r, side: d[side] < .28 ? side : "middle" }; }
    return null;
  };
  const show = hit => {
    target.style.display = hit ? "block" : "none"; if (!hit) return; const { r, side } = hit, across = side === "left" || side === "right", half = side !== "middle";
    Object.assign(target.style, { left: r.x + (side === "right" ? r.w / 2 : 0) + "px", top: r.y + (side === "bottom" ? r.h / 2 : 0) + "px", width: (half && across ? r.w / 2 : r.w) + "px", height: (half && !across ? r.h / 2 : r.h) + "px" });
  };

  function adopt(f) {
    const k = `${f.id} ${f.name}`; known.set(k, f); keys.set(f, k); let hit = null;
    f.box.addEventListener("pointerdown", () => { if (floats[k]) f.box.style.zIndex = floats[k].z = ++top; }, true);
    f.title.title = words.move;
    view.drag(f.title, {
      start: () => !f.box.classList.contains("large") && { ...floats[k], floating: !!floats[k] },
      move: (dx, dy, from, m) => { if (from.floating) { floats[k].x = from.x + dx; floats[k].y = from.y + dy; draw(); } else show(hit = under(m, k)); },
      end: (m, from) => { show(null); if (hit && !from.floating) { if (hit.side === "middle") swap(k, hit.k); else { take(k); beside(k, hit.k, hit.side); } } hit = null; keep(); },
    });
    view.drag(element("div", "sviz-grow", f.box), { start: () => ({ ...floats[k] }), move: (dx, dy, from) => { floats[k].w = Math.max(180, from.w + dx); floats[k].h = Math.max(120, from.h + dy); draw(); }, end: keep });
  }
  view.desk = {
    come(f) {                                // and with it the ones that were made from it
      if (known.has(`${f.id} ${f.name}`)) return; adopt(f);
      if (!f.twin) for (const t of chosen && chosen.twins || []) if (t.of === f.id && !twins.includes(t)) { twins.push(t); adopt(view.twin(f, t.id, t.options)); }
      arrange();
    },
    tools(f, kit, row) {
      const k = keys.get(f), act = change => () => { change(); keep(); f.panel.fill(); }; if (!k || f.box.classList.contains("large")) return;
      kit.button("⧉ " + (floats[k] ? words.tile : words.float), act(() => { if (floats[k]) { take(k); last(k); } else { const r = rects.get(k); take(k); floats[k] = { x: r.x + 24, y: r.y + 24, w: Math.min(r.w, 440), h: Math.min(r.h, 330), z: ++top }; } }), row);
      kit.button("◫ " + words.twin, () => {
        const n = 1 + Math.max(0, ...twins.map(t => +t.id.slice(1))), t = view.twin(f, "d" + n); twins.push(t.twin); adopt(t); const key = keys.get(t);
        if (rects.has(k)) beside(key, k, "right"); else last(key); keep();
      }, row);
      kit.button("✕ " + (f.twin ? words.gone : words.away), () => {
        f.panel.toggle(false); take(k); if (f.twin) { known.delete(k); twins = twins.filter(t => t.id !== f.id); view.remove(f); } else away.push(k); keep();
      }, row);
      if (chosen) kit.button(words.first, () => { f.panel.toggle(false); chosen = null; try { localStorage.removeItem(place); } catch { } for (const [key, o] of [...known]) if (o.twin) { known.delete(key); view.remove(o); } twins = []; arrange(); }, row);
    },
  };
  for (const f of [...view.frames.values()]) if (f.box) view.desk.come(f);
  let width = 0; new ResizeObserver(() => { const w = desk.clientWidth; if (!chosen && width && (w < 700) !== (width < 700)) { width = w; arrange(); } else { width = w; draw(); } }).observe(desk);
}
