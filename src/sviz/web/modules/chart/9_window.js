// ── 9. open ──────────────────────────────────────────────────────────────────

export function open(w) {
  const { view, clock } = w, words = WORDS[view.lang], o = { ...w.settings, ...w.options }, series = [];
  if (!styled) { styled = true; view.element("style", "", document.head, CSS); }
  const toggle = (b, on) => b.setAttribute("aria-pressed", on);

  const legend = view.element("div", "sviz-legend", w.tools);
  const box = view.element("div", "sviz-chart", w.body), height = o.height || (view.pin.embedded ? 280 : 0);
  if (height) { box.classList.add("fixed"); box.style.height = height + "px"; }
  view.write(view.element("div", "sviz-ylabel", box), o.ylabel);
  const plot = view.element("div", "sviz-plot", box), note = view.element("div", "sviz-note", box); view.write(view.element("div", "sviz-xlabel", box), o.xlabel);
  const root = svg("svg", { role: "img" }, plot), tip = view.element("div", "sviz-tip", plot), sheet = view.element("div", "sviz-table", plot);
  root.setAttribute("aria-label", w.name);

  const axis = typeof o.x_is_instant === "string" ? clock.axes.indexOf(o.x_is_instant) : clock.axes.length - 1;
  let log = !!o.log, stacked = !!o.stacked, zoom = [null, null], table = false, at = null, from = null, over = null;      // `at`: the place of what is drawn, see `placed`
  const whole = () => { zoom = [null, null]; view.redraw(); };

  // ── the panel
  w.panel.section(words.display, kit => {
    const row = kit.buttons(), named = at && at.e.ynames; if (!named) kit.button(words.log, () => { log = !log; zoom[1] = null; kit.again(); view.redraw(); }, row, log); kit.button(words.table, () => { table = !table; kit.again(); view.redraw(); }, row, table);
    kit.button(words.whole, whole, row);
    const bars = series.filter(s => s.bars && !s.hidden);
    if (bars.length > 1 && !log) kit.check(words.stacked, stacked, v => { stacked = v; view.redraw(); });
    if (bars.length) kit.check(words.ends, bars[0].look.numbers, v => { for (const s of series) if (s.bars) s.look.numbers = v; view.redraw(); });
    const s = series.findLast(s => s.map && !s.hidden); if (!s) return;
    const set = k => v => { s.look[k] = v; view.redraw(); };
    kit.select(words.colours, Object.keys(RAMPS).map(m => [m, m]), s.look.map, v => { s.look.map = v; for (const i of s.keys) i.style.background = rampStyle(v); view.redraw(); });
    kit.check(words.mapLog, s.look.log, set("log"));
    if (s.item.states.length > 1 && !s.item.options.between) kit.check(words.ever, s.look.ever, set("ever"));
    kit.check(words.numbers, s.look.numbers, set("numbers"));
  });

  // ── what is seen now, one entry per visible series that has something
  const seen = () => series.flatMap(s => {
    const state = !s.hidden && s.item.state(clock.now); if (!state) return [];
    if (!built.has(state)) built.set(state, new (s.map ? Grid : s.bars ? Bars : Samples)(view));
    const d = built.get(state); if (d.fold(state)) [s.shown, s.state] = [d, state];      // while a file is on its way, what was there stays
    return s.shown && s.shown.n ? [{ s, d: s.shown, scale: s.map && scaleOf(s.item, s.look, s.look.ever ? s.item.states : [s.state]) }] : [];
  });

  function draw() {
    const list = seen(); root.style.display = table ? "none" : ""; sheet.style.display = table ? "" : "none"; note.textContent = ""; at = null; told.none();
    if (table) { note.textContent = tables(view, sheet, list, o, words); return; }
    const e = extentOf(list, zoom, { xlog: o.xlog, log, stacked }), m = e.maps.at(-1);
    const out = e.out + e.maps.reduce((n, m) => n + (m.s.look.log ? m.d.negative() : 0), 0); if (out && !e.empty) note.textContent = words.out(out);      // ( before the sizes are read: it takes some room )
    const W = plot.clientWidth, H = plot.clientHeight, bar = m && m.scale && graduated(m.scale, H); root.setAttribute("width", W); root.setAttribute("height", H); root.textContent = "";
    if (W < 80 || H < 60 || e.empty) return;
    const { X, L, w: wide, h: high, R, B } = at = placed(e, W, H, roomOf(e, W, H, bar));

    axes(at, root);
    for (const m of e.maps) if (m.scale) drawMap(at, m, root);
    if (bar) colourBar(at, bar, root, `sviz-scale-${w.id}`);
    const inner = svg("svg", { x: L, y: 0, width: wide, height: H - B, viewBox: `${L} 0 ${wide} ${H - B}` }, root);
    drawBars(at, inner);
    for (const c of e.curves) drawCurve(at, c, inner, !!m || e.bars.length > 0);
    if (o.x_is_instant && clock.now[axis] !== null) svg("line", { x1: X(clock.now[axis]), x2: X(clock.now[axis]), y1: T, y2: H - B, stroke: "var(--sviz-accent)", class: "sviz-now" }, inner);
    told.mark(at, inner); if (over) hover(over);
  }

  const told = new Told(view, tip, o, words, (s, parent) => key(s, parent)), hover = p => { if (!at) return; if (from) select(p); told.over(p); };

  // ── the gestures: a drag takes a part of x, and of y too over a map, unless it goes one way only
  const where = e => { const r = root.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const taken = ([x, y]) => { const sideways = Math.abs(x - from[0]) > 8, upright = !!at.e.maps.length && Math.abs(y - from[1]) > 8; return [sideways || !upright ? [from[0], x].sort((a, b) => a - b) : null, upright ? [from[1], y].sort((a, b) => a - b) : null, sideways || upright]; };
  function select(p) { const [x, y] = taken(p), [x0, x1] = x || [at.L, at.L + at.w], [y0, y1] = y || [T, T + at.h]; show(told.marks.select, { x: x0, width: x1 - x0, y: y0, height: Math.max(0, y1 - y0) }); }
  root.addEventListener("pointerdown", e => { if (e.button || !at) return; from = where(e); root.setPointerCapture(e.pointerId); });
  root.addEventListener("pointermove", e => hover(over = where(e)));
  root.addEventListener("pointerleave", () => { over = null; told.leave(); });
  root.addEventListener("pointercancel", () => { from = null; view.redraw(); });
  root.addEventListener("pointerup", e => {
    if (!from || !at) return;
    const [x, y, far] = taken(where(e)), f = at.fx(where(e)[0]); from = null;
    if (far) zoom = [x ? x.map(at.fx) : zoom[0], y ? [at.fy(y[1]), at.fy(y[0])] : zoom[1]]; else if (o.x_is_instant) clock.nearest(at.e.xl ? 10 ** f : f, axis);
    view.redraw();
  });
  root.addEventListener("dblclick", whole);
  root.addEventListener("wheel", e => {
    if (!at) return; if (!w.nav.takes(e)) return w.nav.pulse();
    const { x0, x1, y0, y1, maps } = at.e, [px, py] = where(e), closer = (a, b, c, k) => [c - (c - a) * k, c + (b - c) * k];
    if (e.ctrlKey || e.metaKey) { const k = Math.exp(e.deltaY * .01); zoom = [closer(x0, x1, at.fx(px), k), maps.length ? closer(y0, y1, at.fy(py), k) : zoom[1]]; }
    else if (zoom[0] || zoom[1]) {           // ( when all of it is there, the wheel is for the page )
      const dx = (zoom[1] ? e.deltaX : e.deltaX + e.deltaY) / at.w * (x1 - x0), dy = e.deltaY / at.h * (y1 - y0); zoom = [zoom[0] && [x0 + dx, x1 + dx], zoom[1] && [y0 - dy, y1 - dy]];
    } else return;
    e.preventDefault(); view.redraw();
  }, { passive: false });

  // ── the names, what is saved
  const key = (s, parent) => {
    const points = s.item.kind === "points", k = view.element("i", "sviz-key" + (s.map ? " map" : s.bars ? " bars" : points ? " points" : s.dash ? " dash" : ""), parent);
    if (s.bars && s.dash) k.style.opacity = .5; k.style[s.map || s.bars || points ? "background" : "borderColor"] = s.map ? rampStyle(s.look.map) : s.color; return k;
  };
  function saved({ light, film } = {}) {
    const was = table; table = false; draw();
    try { return savedOf(root, at || { W: plot.clientWidth, H: plot.clientHeight, L: 0, w: 0 }, { ...o, name: w.name, series: series.filter(s => !s.hidden && s.item.name), light, film }); } finally { if (was) { table = true; draw(); } }
  }

  new ResizeObserver(() => view.redraw()).observe(plot);
  return {
    item(item) {                             // eight hues for the curves, in a fixed order; past them the same ones, dashed
      const map = item.kind === "heatmap", k = series.filter(s => !s.map).length, s = { item, map, hidden: false, shown: null, plain: plain(item.name), keys: [] }; series.push(s);
      if (map) { const { map: colours, log, numbers } = item.options; s.look = { map: colours, log: !!log, numbers: !!numbers, ever: true }; w.panel.fill(); }
      else Object.assign(s, { bars: item.kind === "bars", look: { numbers: !!item.options.numbers }, color: item.options.color || `var(--sviz-${k % 8 + 1})`, dash: k >= 8 });
      if (s.bars) w.panel.fill();
      if (!item.name) return;
      const b = view.element("button", "", legend); b.type = "button"; b.onclick = () => { s.hidden = !s.hidden; toggle(b, !s.hidden); w.panel.fill(); view.redraw(); }; toggle(b, true); s.keys.push(key(s, b)); view.write(view.element("span", "", b), item.name);
    },
    draw, svg: a => saved(a).text, picture: async ({ scale = 1, ...a } = {}) => painted(saved(a), scale), csv: () => csvOf(seen(), o, words),
    settled: () => seen().length > 0 || !series.length, twin: () => ({ ...w.options, log, stacked, x_is_instant: o.x_is_instant }),
  };
}
