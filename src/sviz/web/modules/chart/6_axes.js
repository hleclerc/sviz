// ── 5 b. the extent, the axes ────────────────────────────────────────────────

const kinds = list => ({ maps: list.filter(({ s }) => s.map), bars: list.filter(({ s }) => s.bars), curves: list.filter(({ s }) => !s.map && !s.bars) });
const around = () => ({ lo: Infinity, hi: -Infinity, take(v) { if (isFinite(v)) { if (v < this.lo) this.lo = v; if (v > this.hi) this.hi = v; } } });

// what the axes go through: `list` is what is seen, `zoom` what was chosen ( [ [ x0, x1 ] or null, [ y0, y1 ] or null ] ), as it is drawn: after `fx` and `fy`.
// The maps are given their edges there, the bars their places and their heights
function extentOf(list, zoom, { xlog, log, stacked }) {
  const { maps, bars, curves } = kinds(list), xnames = namesOf(maps, bars), ynames = maps.map(({ d }) => d.y.names).find(n => n) || null, xl = xlog && !xnames, yl = log && !ynames;
  const ranks = cells => cells.length > 0 && cells.every(c => c.how === "ranks");      // 0, 1, 2…: nothing in between
  const fx = xl ? Math.log10 : v => v, fy = ynames ? v => -v : yl ? Math.log10 : v => v;      // ( the names along y are read downwards )
  const x = around(), y = around(), cells = around(), places = new Map((xnames || []).map((t, i) => [t, i])), piled = stacked && !yl && bars.length > 1; let out = 0;
  for (const m of maps) { m.ex = m.d.x.edges(fx); m.ey = m.d.y.edges(fy); m.ex.forEach(v => x.take(v)); m.ey.forEach(v => cells.take(v)); }
  for (const b of bars) { b.spans = b.d.spans(fx, places); for (const c of [b.spans.lo, b.spans.hi]) c.forEach(v => x.take(v)); } raise(bars, piled);
  for (const { d } of curves) for (let i = 0; i < d.n; i++) x.take(fx(d.x.a[i]));
  const empty = x.lo > x.hi; if (x.lo === x.hi) { x.lo -= .5; x.hi += .5; }
  const [a, b] = zoom[0] || [x.lo, x.hi];
  for (const { d } of curves) {
    const [i0, i1] = xl ? [0, d.n] : d.range(a, b);
    for (let i = i0; i < i1; i++) {
      const at = fx(d.x.a[i]); if (!(at >= a && at <= b)) continue;
      if (yl && d.y.a[i] <= 0 || xl && d.x.a[i] <= 0) out++;
      for (const c of d.errors ? [d.low, d.high, d.y] : [d.y]) y.take(fy(c.a[i]));
    }
  }
  for (const { d, spans, from, to } of bars) for (let i = 0; i < d.n; i++) {
    if (!(spans.hi[i] > a && spans.lo[i] < b)) continue;
    if (yl && to[i] <= 0) out++; y.take(fy(from[i])); y.take(fy(to[i])); if (d.errors && !piled) { y.take(fy(d.low.a[i])); y.take(fy(d.high.a[i])); }
  }
  const [y0, y1] = zoom[1] || padded(y, cells, bars.length > 0, yl);
  return { x0: a, x1: b, y0, y1, fx, fy, xl, yl, xnames, ynames, places, xranks: ranks([...maps, ...bars].map(({ d }) => d.x)), yranks: ranks(maps.map(({ d }) => d.y)), out, empty, maps, bars, curves, stacked: piled };
}
function namesOf(maps, bars) {               // those of a map, then those of the bars that are not there yet
  const all = new Set(maps.map(({ d }) => d.x.names).find(n => n)); for (const { d } of bars) for (const t of d.x.names || []) all.add(t);
  return all.size ? [...all] : null;
}
function padded(y, cells, standing, log) {   // some room around the curves, none around the cells, none under the bars, that start from 0
  let { lo, hi } = y; if (lo > hi) [lo, hi] = cells.lo > cells.hi ? [0, 1] : [cells.lo, cells.hi];
  if (standing && log) lo = Math.floor(lo - .1);
  const pad = .06 * (hi - lo) || Math.abs(lo) * .05 || .5, inside = cells.lo <= lo && cells.hi >= hi, below = standing && (log || lo === 0) ? 0 : pad, above = standing && !log && hi === 0 && lo < 0 ? 0 : pad;
  return inside ? [cells.lo, cells.hi] : [Math.min(lo - below, cells.lo), Math.max(hi + above, cells.hi)];
}
function middles(e, W) {                     // the graduations of a few bars are their middles
  if (!e.bars.length || e.maps.length || e.bars.some(({ d }) => d.x.how !== "middles" || d.n > 100)) return null;
  const all = [...new Set(e.bars.flatMap(({ d }) => Array.from({ length: d.n }, (_, i) => d.x.middle(i))))].sort((a, b) => a - b);
  return all.length <= W / 45 ? all.filter(v => e.fx(v) >= e.x0 && e.fx(v) <= e.x1) : null;
}

// the room that the names take around the plot, and one name out of how many has some
function roomOf(e, W, H, bar) {
  const longest = names => Math.max(...names.map(t => wide(t))), shown = (names, a, b) => Math.max(1, Math.min(names.length, Math.abs(b - a)));
  const L = e.ynames ? Math.min(longest(e.ynames) + 14, .4 * W) : 58, R = bar ? 36 + Math.max(...bar.texts.map(t => wide(t))) : 16; let B = 24, slanted = false, every = [1, 1];
  if (e.xnames) {
    const each = (W - L - R) / shown(e.xnames, e.x0, e.x1), long = longest(e.xnames); slanted = long + 8 > each;
    if (slanted) { B = Math.min(.4 * H, 22 + .64 * Math.min(long, 130)); every[0] = Math.ceil(15 / each); }
  }
  if (e.ynames) every[1] = Math.ceil(14 / ((H - T - B) / shown(e.ynames, e.y0, e.y1)));
  return { L, R, B, slanted, every };
}
