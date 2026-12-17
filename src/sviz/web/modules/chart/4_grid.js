// ── 4. Grid ──────────────────────────────────────────────────────────────────

// the values of one state of a map: the one at x[ i ], y[ j ] in v[ i ny + j ]
class Grid {
  constructor(view) { Object.assign(this, { view, v: view.column(), x: new Along(view), y: new Along(view), done: 0, begun: false, stamp: 0 }); }
  get nx() { return this.x.n; }
  get ny() { return this.y.n; }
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
    this.v.extend(values.a); this.stamp++;
    this.x.extend(values.shape[0], x, a.xnames); if (!this.ny) this.y.extend(values.shape[1], y, a.ynames);
    for (const c of [a.values, a.x, a.y]) if (c) this.view.forget(c);
    return true;
  }

  negative() {                               // how many values a logarithm leaves out
    if (this.counted !== this.stamp) { this.counted = this.stamp; this.left = 0; for (let k = 0; k < this.n; k++) if (this.v.a[k] <= 0) this.left++; }
    return this.left;
  }
}

function cellAt(edges, v) {                  // the cell that holds v, among edges that go one way or the other; -1 outside
  for (let i = 0; i + 1 < edges.length; i++) if ((v - edges[i]) * (v - edges[i + 1]) <= 0) return i;
  return -1;
}
