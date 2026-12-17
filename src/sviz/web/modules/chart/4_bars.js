// ── 4 b. Bars ────────────────────────────────────────────────────────────────

// the values of one state of bars, and the cell of each along x
class Bars {
  constructor(view) { Object.assign(this, { view, x: new Along(view), y: view.column(), low: view.column(), high: view.column(), errors: false, done: 0, begun: false }); }
  get n() { return this.x.n; }

  fold(state) {                              // as for the samples
    if (!this.begun) { if (state.set && !this.extend(state.set)) return false; this.begun = true; }
    for (; this.done < state.added.length; this.done++) { if (!this.extend(state.added[this.done])) return false; state.added[this.done] = null; }
    return true;
  }
  extend(a) {
    const c = {}; let missing = false;
    for (const k of ["values", "low", "high", "x"]) if (a[k] && !(c[k] = this.view.numbers(a[k]))) missing = true;
    if (missing) return false;
    if (c.low) this.errors = true;
    this.x.extend(c.values.length, c.x, a.xnames); this.y.extend(c.values); this.low.extend(c.low || c.values); this.high.extend(c.high || c.values);
    for (const k in c) this.view.forget(a[k]);
    return true;
  }

  // where the cell of each bar begins and ends, as it is drawn; a name has the place that `places` gives it
  spans(f, places) {
    const lo = new Float64Array(this.n), hi = new Float64Array(this.n), e = !this.x.names && this.x.edges(f);
    for (let i = 0; i < this.n; i++) if (e) { lo[i] = e[i]; hi[i] = e[i + 1]; } else { const k = places.get(this.x.names[i]); lo[i] = k - .5; hi[i] = k + .5; }
    return { lo, hi };
  }
}

// where each bar begins and ends along y: from 0; stacked, from the end of the one before, what is negative downwards. `bars` is completed
function raise(bars, stacked) {
  const ends = new Map();
  for (const b of bars) {
    const { n, y: { a: v } } = b.d, { lo, hi } = b.spans; b.from = new Float64Array(n); b.to = new Float64Array(n); b.last = new Uint8Array(n).fill(1);
    for (let i = 0; i < n; i++) {
      b.to[i] = v[i]; if (!stacked || !isFinite(v[i]) || !v[i]) continue;
      const key = `${lo[i].toPrecision(10)} ${hi[i].toPrecision(10)} ${v[i] < 0}`, under = ends.get(key);
      if (under) { b.from[i] = under.b.to[under.i]; b.to[i] += b.from[i]; under.b.last[under.i] = 0; }
      ends.set(key, { b, i });
    }
  }
}
