// ── 8 c. what the pointer is over ────────────────────────────────────────────

const hide = e => e.setAttribute("visibility", "hidden"), show = (e, a) => { for (const k in a) e.setAttribute(k, a[k]); e.setAttribute("visibility", "visible"); };
const named = (t, or) => t && !/\\\(/.test(t) ? t : or;

// Says in `tip` the cell of the map, the bars of one place, the samples of the curves nearest by x, the same for all of them.
// `key` draws the mark of a series
class Told {
  constructor(view, tip, o, words, key) { Object.assign(this, { view, tip, o, words, key, marks: null }); }

  // the marks of a drawing, above it
  mark(at, inner) {
    const { e, H, B } = at, add = (tag, a) => svg(tag, { class: "sviz-mark", visibility: "hidden", ...a }, inner);
    this.at = at;
    this.marks = {
      select: add("rect", { fill: "var(--sviz-accent)", "fill-opacity": .15 }), line: add("line", { y1: T, y2: H - B, stroke: "var(--sviz-dim)" }),
      cell: add("rect", { fill: "none", stroke: "var(--sviz-strong)", "stroke-width": 1.5 }), place: add("rect", { fill: "var(--sviz-strong)", "fill-opacity": .08, y: T, height: Math.max(0, at.h) }),
      dots: e.curves.map(({ s }) => add("circle", { r: 4.5, fill: s.color, stroke: "var(--sviz-bg)", "stroke-width": 2 })),
    };
  }
  none() { this.marks = null; this.tip.style.display = "none"; }
  leave() { this.tip.style.display = "none"; if (this.marks) [this.marks.line, this.marks.cell, this.marks.place, ...this.marks.dots].forEach(hide); }

  over([px, py]) {
    const { at, tip } = this, { e, W, H } = at; this.leave(); tip.textContent = "";
    const inside = px >= at.L && px <= W - at.R, cell = inside && this.cell(px, py), place = !cell && inside ? this.bars(px) : null, x = this.samples(px, place);
    if (!cell && !place && x === null) return;
    tip.style.display = "block"; const beside = cell ? px : place ? place.right : at.X(x), other = cell ? px : place ? place.left : beside, left = beside + 14;
    tip.style.left = (left + tip.offsetWidth > W ? Math.max(0, other - 14 - tip.offsetWidth) : left) + "px"; tip.style.top = (cell ? Math.max(0, Math.min(py + 14, H - tip.offsetHeight)) : T + 4) + "px";
  }
  head(axis, t) { this.view.element("div", "dim", this.tip, `${named(this.o[axis + "label"], axis)} ${t}`); }
  row(s, v, low = v, high = v) {             // the mark, the value, its error, the name
    const { view, tip } = this, row = view.element("div", "", tip); if (s) this.key(s, row); view.element("b", "", row, isFinite(v) ? text(v) : "—");
    if (low !== high && isFinite(v)) view.element("span", "dim", row, `[ ${text(low, 4)} , ${text(high, 4)} ]`);
    view.element("span", "", row, s ? s.plain : this.words.total); return row;
  }

  cell(px, py) {                             // the one of the map above the others
    const { at, marks } = this, m = at.e.maps.at(-1); if (!m) return false;
    const { s, d, ex, ey } = m, i = cellAt(ex, at.fx(px)), j = cellAt(ey, at.fy(py)); if (i < 0 || j < 0) return false;
    const sorted = (a, b, lo, hi) => [a, b].sort((a, b) => a - b).map(v => Math.max(lo, Math.min(hi, v)));
    const [x0, x1] = sorted(at.PX(ex[i]), at.PX(ex[i + 1]), at.L, at.L + at.w), [y0, y1] = sorted(at.PY(ey[j]), at.PY(ey[j + 1]), T, T + at.h);
    show(marks.cell, { x: x0, y: y0, width: x1 - x0, height: y1 - y0 });
    this.head("x", d.x.said(i)); this.head("y", d.y.said(j)); this.row(s, d.v.a[i * d.ny + j]); return true;
  }

  bars(px) {                                 // all those of the place under the pointer: what it holds in pixels, and its x
    const { at, marks } = this, { e } = at, f = at.fx(px), held = [];
    for (const { s, d, spans } of e.bars) for (let i = 0; i < d.n; i++) if (f >= spans.lo[i] && f < spans.hi[i]) { held.push({ s, d, spans, i }); break; }
    if (!held.length) return null;
    const { d, spans, i } = held[0], left = Math.max(at.L, at.PX(spans.lo[i])), right = Math.min(at.L + at.w, at.PX(spans.hi[i]));
    show(marks.place, { x: left, width: right - left }); this.head("x", d.x.said(i));
    for (const { s, d, i } of held) this.row(s, d.y.a[i], d.low.a[i], d.high.a[i]);
    if (e.stacked && held.length > 1) this.row(null, held.reduce((sum, { d, i }) => sum + (isFinite(d.y.a[i]) ? d.y.a[i] : 0), 0));
    return { left, right, x: d.x.names ? e.places.get(d.x.names[i]) : d.x.middle(i) };
  }

  samples(px, place) {                       // the x they are told at, or null; that of the bars, when there are some there
    const { at, marks, words } = this, { X, Y, e, W } = at, f = at.fx(px), x = place ? place.x : e.xl ? 10 ** f : f, list = e.curves; let here = null;
    const near = list.map(({ d }) => { const i = d.nearest(x); return i < 0 || !(X(d.x.a[i]) >= at.L - 1 && X(d.x.a[i]) <= W - at.R + 1) ? -1 : i; });
    list.forEach(({ d }, k) => { if (near[k] >= 0 && (here === null || Math.abs(d.x.a[near[k]] - x) < Math.abs(here - x))) here = d.x.a[near[k]]; });
    if (here === null) return null;
    if (place) here = x; else { show(marks.line, { x1: X(here), x2: X(here) }); this.head("x", e.xnames && e.xnames[here] || text(here, 7)); }
    list.forEach(({ s, d }, k) => {
      const i = near[k]; if (i < 0) return; const y = Y(d.y.a[i]); if (isFinite(y)) show(marks.dots[k], { cx: X(d.x.a[i]), cy: y });
      const row = this.row(s, d.y.a[i], d.low.a[i], d.high.a[i]); if (d.x.a[i] !== here) this.view.element("span", "dim", row, `( ${words.at} ${text(d.x.a[i], 7)} )`);
    });
    return here;
  }
}
