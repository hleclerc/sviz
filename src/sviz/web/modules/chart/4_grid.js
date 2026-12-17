// ── 4. Grid ──────────────────────────────────────────────────────────────────

// the values of one state of a map: the one at x[ i ], y[ j ] in v[ i ny + j ]
class Grid {
  constructor(view) { Object.assign(this, { view, v: view.column(), x: view.column(), y: view.column(), xnames: null, ynames: null, nx: 0, ny: 0, done: 0, begun: false, stamp: 0 }); }
  get n() { return this.nx * this.ny; }

  fold(state) {                              // as for the samples
    if (!this.begun) { if (state.set && !this.extend(state.set)) return false; this.begun = true; }
    for (; this.done < state.added.length; this.done++) {
      const a = state.added[this.done]; if (!this.extend(a)) return false;
      state.added[this.done] = { range: a.range, least: a.least };      // what the scale of colours needs of it
    }
    return true;
  }
  extend(a) {
    const values = this.view.array(a.values), x = a.x && this.view.numbers(a.x), y = a.y && this.view.numbers(a.y);
    if (!values || a.x && !x || a.y && !y) return false;
    this.v.extend(values.a); this.nx += values.shape[0]; this.ny = values.shape[1] || this.ny; this.stamp++;
    if (x) this.x.extend(x); if (y) this.y.extend(y);
    if (a.xnames) this.xnames = (this.xnames || []).concat(a.xnames); if (a.ynames) this.ynames = a.ynames;
    for (const c of [a.values, a.x, a.y]) if (c) this.view.forget(c);
    return true;
  }

  // the n + 1 edges along an axis, where they are drawn: `f` is the scale of the axis. Between two middles, half way as it is drawn
  edges(axis, f) {
    const n = axis === "x" ? this.nx : this.ny, c = this[axis], e = new Float64Array(n + 1);
    if (c.n === n + 1) { for (let i = 0; i <= n; i++) e[i] = f(c.a[i]); return e; }
    const at = i => f(c.n ? c.a[i] : i);
    for (let i = 1; i < n; i++) e[i] = (at(i - 1) + at(i)) / 2;
    if (n > 1) { e[0] = 2 * at(0) - e[1]; e[n] = 2 * at(n - 1) - e[n - 1]; } else if (n) { e[0] = at(0) - .5; e[1] = at(0) + .5; }
    return e;
  }
  negative() {                               // how many values a logarithm leaves out
    if (this.counted !== this.stamp) { this.counted = this.stamp; this.left = 0; for (let k = 0; k < this.n; k++) if (this.v.a[k] <= 0) this.left++; }
    return this.left;
  }

  // what says the cell i along an axis: its name, its two edges or its middle
  said(axis, i) {
    const names = this[axis + "names"], c = this[axis], n = axis === "x" ? this.nx : this.ny;
    return names ? names[i] : c.n === n + 1 ? `${text(c.a[i], 7)} … ${text(c.a[i + 1], 7)}` : text(c.n ? c.a[i] : i, 7);
  }
  middle(axis, i) { const c = this[axis], n = axis === "x" ? this.nx : this.ny; return c.n === n + 1 ? (c.a[i] + c.a[i + 1]) / 2 : c.n ? c.a[i] : i; }
}

function cellAt(edges, v) {                  // the cell that holds v, among edges that go one way or the other; -1 outside
  for (let i = 0; i + 1 < edges.length; i++) if ((v - edges[i]) * (v - edges[i + 1]) <= 0) return i;
  return -1;
}
