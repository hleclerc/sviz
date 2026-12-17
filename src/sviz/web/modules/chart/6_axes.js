// ── 5 b. the extent, the axes ────────────────────────────────────────────────

// what the axes go through: `list` is what is seen, `zoom` what was chosen ( [ [ x0, x1 ] or null, [ y0, y1 ] or null ] ), as it is drawn: after `fx` and `fy`
function extentOf(list, zoom, xlog, ylog) {
  const maps = list.filter(({ s }) => s.map), curves = list.filter(({ s }) => !s.map), names = axis => maps.map(({ d }) => d[axis + "names"]).find(n => n) || null;
  const ranks = axis => maps.length > 0 && maps.every(({ d }) => !d[axis].n && !d[axis + "names"]);      // 0, 1, 2…: nothing in between
  const xnames = names("x"), ynames = names("y"), xl = xlog && !xnames, yl = ylog && !ynames;
  const fx = xl ? Math.log10 : v => v, fy = ynames ? v => -v : yl ? Math.log10 : v => v;      // ( the names along y are read downwards )
  const around = () => ({ lo: Infinity, hi: -Infinity, take(v) { if (isFinite(v)) { if (v < this.lo) this.lo = v; if (v > this.hi) this.hi = v; } } }), x = around(), y = around(), cells = around(); let out = 0;
  for (const m of maps) { m.ex = m.d.edges("x", fx); m.ey = m.d.edges("y", fy); m.ex.forEach(v => x.take(v)); m.ey.forEach(v => cells.take(v)); }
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
  const [y0, y1] = zoom[1] || padded(y, cells);
  return { x0: a, x1: b, y0, y1, fx, fy, xl, yl, xnames, ynames, xranks: ranks("x"), yranks: ranks("y"), out, empty, maps, curves };
}
function padded(y, cells) {                  // some room around the curves, none around the cells
  let { lo, hi } = y; if (lo > hi) [lo, hi] = cells.lo > cells.hi ? [0, 1] : [cells.lo, cells.hi];
  const pad = .06 * (hi - lo) || Math.abs(lo) * .05 || .5, inside = cells.lo <= lo && cells.hi >= hi;
  return inside ? [cells.lo, cells.hi] : [Math.min(lo - pad, cells.lo), Math.max(hi + pad, cells.hi)];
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
