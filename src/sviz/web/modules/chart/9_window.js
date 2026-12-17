// ── 9. open ──────────────────────────────────────────────────────────────────

export function open(w) {
  const { view, clock } = w, words = WORDS[view.lang], o = { ...w.settings, ...w.options }, series = [];
  if (!styled) { styled = true; view.element("style", "", document.head, CSS); }
  const toggle = (b, on) => b.setAttribute("aria-pressed", on), hide = e => e.setAttribute("visibility", "hidden"), show = (e, a) => { for (const k in a) e.setAttribute(k, a[k]); e.setAttribute("visibility", "visible"); };

  const legend = view.element("div", "sviz-legend", w.tools);
  const box = view.element("div", "sviz-chart", w.body), height = o.height || (view.pin.embedded ? 280 : 0);
  if (height) { box.classList.add("fixed"); box.style.height = height + "px"; }
  view.write(view.element("div", "sviz-ylabel", box), o.ylabel);
  const plot = view.element("div", "sviz-plot", box), note = view.element("div", "sviz-note", box); view.write(view.element("div", "sviz-xlabel", box), o.xlabel);
  const root = svg("svg", { role: "img" }, plot), tip = view.element("div", "sviz-tip", plot), sheet = view.element("div", "sviz-table", plot);
  root.setAttribute("aria-label", w.name);

  const axis = typeof o.x_is_instant === "string" ? clock.axes.indexOf(o.x_is_instant) : clock.axes.length - 1;
  let log = !!o.log, zoom = [null, null], table = false, at = null, marks = null, from = null, over = null;      // `at`: the place of what is drawn, see `placed`
  const whole = () => { zoom = [null, null]; view.redraw(); };

  // ── the panel
  w.panel.section(words.display, kit => {
    const row = kit.buttons(), named = at && at.e.ynames; if (!named) kit.button(words.log, () => { log = !log; zoom[1] = null; kit.again(); view.redraw(); }, row, log); kit.button(words.table, () => { table = !table; kit.again(); view.redraw(); }, row, table);
    kit.button(words.whole, whole, row);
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
    if (!built.has(state)) built.set(state, s.map ? new Grid(view) : new Samples(view));
    const d = built.get(state); if (d.fold(state)) [s.shown, s.state] = [d, state];      // while a file is on its way, what was there stays
    return s.shown && s.shown.n ? [{ s, d: s.shown, scale: s.map && scaleOf(s.item, s.look, s.look.ever ? s.item.states : [s.state]) }] : [];
  });

  function draw() {
    const list = seen(); root.style.display = table ? "none" : ""; sheet.style.display = table ? "" : "none"; note.textContent = ""; at = marks = null;
    if (table) { tip.style.display = "none"; note.textContent = tables(view, sheet, list, o, words); return; }
    const W = plot.clientWidth, H = plot.clientHeight; root.setAttribute("width", W); root.setAttribute("height", H); root.textContent = "";
    const e = extentOf(list, zoom, o.xlog, log), m = e.maps.at(-1), bar = m && m.scale && graduated(m.scale, H);
    if (W < 80 || H < 60 || e.empty) { tip.style.display = "none"; return; }
    const out = e.out + e.maps.reduce((n, m) => n + (m.s.look.log ? m.d.negative() : 0), 0); if (out) note.textContent = `${out} ${words.out}`;
    const { X, L, w: wide, h: high, R, B } = at = placed(e, W, H, roomOf(e, W, H, bar));

    axes(at, root);
    for (const m of e.maps) if (m.scale) drawMap(at, m, root);
    if (bar) colourBar(at, bar, root, `sviz-scale-${w.id}`);
    const inner = svg("svg", { x: L, y: 0, width: wide, height: H - B, viewBox: `${L} 0 ${wide} ${H - B}` }, root);
    for (const c of e.curves) drawCurve(at, c, inner, !!m);
    if (o.x_is_instant && clock.now[axis] !== null) svg("line", { x1: X(clock.now[axis]), x2: X(clock.now[axis]), y1: T, y2: H - B, stroke: "var(--sviz-accent)", class: "sviz-now" }, inner);

    const mark = (tag, a) => svg(tag, { class: "sviz-mark", visibility: "hidden", ...a }, inner);
    marks = {
      select: mark("rect", { fill: "var(--sviz-accent)", "fill-opacity": .15 }), line: mark("line", { y1: T, y2: H - B, stroke: "var(--sviz-dim)" }), cell: mark("rect", { fill: "none", stroke: "var(--sviz-strong)", "stroke-width": 1.5 }),
      dots: e.curves.map(({ s }) => mark("circle", { r: 4.5, fill: s.color, stroke: "var(--sviz-bg)", "stroke-width": 2 })),
    };
    if (over) hover(over);
  }

  // ── under the pointer: the cell of the map; of the curves, the samples nearest by x, the same for all of them
  function hover([px, py]) {
    if (!at) return; if (from) select([px, py]);
    const { e, W, H } = at, m = e.maps.at(-1), cell = m && [cellAt(m.ex, at.fx(px)), cellAt(m.ey, at.fy(py))]; tip.textContent = ""; leave();
    const held = cell && Math.min(...cell) >= 0 && px >= at.L && px <= W - at.R && told(m, cell), x = samples(px);
    if (!held && x === null) return;
    tip.style.display = "block"; const beside = held ? px : at.X(x), left = beside + 14;
    tip.style.left = (left + tip.offsetWidth > W ? Math.max(0, beside - 14 - tip.offsetWidth) : left) + "px"; tip.style.top = (held ? Math.max(0, Math.min(py + 14, H - tip.offsetHeight)) : T + 4) + "px";
  }
  const named = (t, or) => t && !/\\\(/.test(t) ? t : or;
  function told({ s, d, ex, ey }, [i, j]) {
    const x = [at.PX(ex[i]), at.PX(ex[i + 1])].sort((a, b) => a - b), y = [at.PY(ey[j]), at.PY(ey[j + 1])].sort((a, b) => a - b), v = d.v.a[i * d.ny + j];
    const inside = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), x0 = inside(x[0], at.L, at.L + at.w), x1 = inside(x[1], at.L, at.L + at.w), y0 = inside(y[0], T, T + at.h), y1 = inside(y[1], T, T + at.h);
    show(marks.cell, { x: x0, y: y0, width: x1 - x0, height: y1 - y0 });
    view.element("div", "dim", tip, `${named(o.xlabel, "x")} ${d.said("x", i)}`); view.element("div", "dim", tip, `${named(o.ylabel, "y")} ${d.said("y", j)}`);
    const row = view.element("div", "", tip); key(s, row); view.element("b", "", row, isFinite(v) ? text(v) : "—"); view.element("span", "", row, s.plain); return true;
  }
  function samples(px) {                     // the x they are told at, or null
    const { X, Y, e, W } = at, f = at.fx(px), x = e.xl ? 10 ** f : f, list = e.curves; let here = null;
    const near = list.map(({ d }) => { const i = d.nearest(x); return i < 0 || !(X(d.x.a[i]) >= at.L - 1 && X(d.x.a[i]) <= W - at.R + 1) ? -1 : i; });
    list.forEach(({ d }, k) => { if (near[k] >= 0 && (here === null || Math.abs(d.x.a[near[k]] - x) < Math.abs(here - x))) here = d.x.a[near[k]]; });
    if (here === null) return null;
    show(marks.line, { x1: X(here), x2: X(here) });
    view.element("div", "dim", tip, `${named(o.xlabel, "x")} ${e.xnames && e.xnames[here] || text(here, 7)}`);
    list.forEach(({ s, d }, k) => {
      const i = near[k]; if (i < 0) return; const y = Y(d.y.a[i]); if (isFinite(y)) show(marks.dots[k], { cx: X(d.x.a[i]), cy: y });
      const row = view.element("div", "", tip); key(s, row); view.element("b", "", row, isFinite(d.y.a[i]) ? text(d.y.a[i]) : "—");
      if (d.low.a[i] !== d.high.a[i] && isFinite(d.y.a[i])) view.element("span", "dim", row, `[ ${text(d.low.a[i], 4)} , ${text(d.high.a[i], 4)} ]`);
      view.element("span", "", row, s.plain); if (d.x.a[i] !== here) view.element("span", "dim", row, `( ${words.at} ${text(d.x.a[i], 7)} )`);
    });
    return here;
  }
  function leave() { tip.style.display = "none"; if (marks) [marks.line, marks.cell, ...marks.dots].forEach(hide); }

  // ── the gestures: a drag takes a part of x, and of y too over a map, unless it goes one way only
  const where = e => { const r = root.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const taken = ([x, y]) => { const sideways = Math.abs(x - from[0]) > 8, upright = !!at.e.maps.length && Math.abs(y - from[1]) > 8; return [sideways || !upright ? [from[0], x].sort((a, b) => a - b) : null, upright ? [from[1], y].sort((a, b) => a - b) : null, sideways || upright]; };
  function select(p) { const [x, y] = taken(p), [x0, x1] = x || [at.L, at.L + at.w], [y0, y1] = y || [T, T + at.h]; show(marks.select, { x: x0, width: x1 - x0, y: y0, height: Math.max(0, y1 - y0) }); }
  root.addEventListener("pointerdown", e => { if (e.button || !at) return; from = where(e); root.setPointerCapture(e.pointerId); });
  root.addEventListener("pointermove", e => hover(over = where(e)));
  root.addEventListener("pointerleave", () => { over = null; leave(); });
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
    const points = s.item.kind === "points", k = view.element("i", "sviz-key" + (s.map ? " map" : points ? " points" : s.dash ? " dash" : ""), parent);
    k.style[s.map || points ? "background" : "borderColor"] = s.map ? rampStyle(s.look.map) : s.color; return k;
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
      else Object.assign(s, { color: item.options.color || `var(--sviz-${k % 8 + 1})`, dash: k >= 8 });
      if (!item.name) return;
      const b = view.element("button", "", legend); b.type = "button"; b.onclick = () => { s.hidden = !s.hidden; toggle(b, !s.hidden); w.panel.fill(); view.redraw(); }; toggle(b, true); s.keys.push(key(s, b)); view.write(view.element("span", "", b), item.name);
    },
    draw, svg: a => saved(a).text, picture: async ({ scale = 1, ...a } = {}) => painted(saved(a), scale), csv: () => csvOf(seen(), o, words),
    settled: () => seen().length > 0 || !series.length, twin: () => ({ ...w.options, log, x_is_instant: o.x_is_instant }),
  };
}
