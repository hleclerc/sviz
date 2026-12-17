// ── 3. Samples ───────────────────────────────────────────────────────────────

class Samples {
  constructor(view) { for (const c of ["x", "y", "low", "high"]) this[c] = view.column(); this.view = view; this.done = 0; this.begun = false; this.sorted = true; this.errors = false; }

  // what the journal said since the last time; false while a file is on its way
  fold(state) {
    if (!this.begun) { if (state.set && !this.extend(state.set)) return false; this.begun = true; }
    for (; this.done < state.added.length; this.done++) {
      const a = state.added[this.done];
      if (!Array.isArray(a)) { if (!this.extend(a)) return false; } else this.push(...a.map(v => v === null ? NaN : v));
      state.added[this.done] = null;
    }
    return true;
  }
  push(x, y, low = y, high = y) {
    if (this.x.n && !(x >= this.x.a[this.x.n - 1])) this.sorted = false;
    if (low !== high) this.errors = true;
    this.x.push(x); this.y.push(y); this.low.push(low); this.high.push(high);
  }
  extend(set) {
    const c = {}; let missing = false;
    for (const k in set) if (!(c[k] = this.view.numbers(set[k]))) missing = true;      // ( all are asked at once )
    if (missing) return false;
    for (let i = 0; i < c.x.length; i++) if (this.x.n + i && !(c.x[i] >= (i ? c.x[i - 1] : this.x.a[this.x.n - 1]))) { this.sorted = false; break; }
    if (c.low) this.errors = true;
    this.x.extend(c.x); this.y.extend(c.y); this.low.extend(c.low || c.y); this.high.extend(c.high || c.y);
    for (const k in set) this.view.forget(set[k]);
    return true;
  }
  get n() { return this.x.n; }

  below(x) { let a = 0, b = this.n; const X = this.x.a; while (a < b) { const m = (a + b) >> 1; if (X[m] < x) a = m + 1; else b = m; } return a; }      // ( sorted )
  range(x0, x1) { return this.sorted ? [Math.max(0, this.below(x0) - 1), Math.min(this.n, this.below(x1) + 2)] : [0, this.n]; }

  // the line through one column; where there are many more samples than pixels, only what each pixel shows: first, lowest, highest, last
  path(c, X, Y, x0, x1, reverse) {
    const [a, b] = this.range(x0, x1), x = this.x.a, v = c.a, out = []; let pen = false;
    const point = i => { const px = X(x[i]), py = Y(v[i]); if (isFinite(px) && isFinite(py)) { out.push((pen ? "L" : "M") + px.toFixed(1) + " " + py.toFixed(1)); pen = true; } else pen = false; };
    if (reverse) { for (const i of this.thin(c, X, a, b).reverse()) point(i); return out.join(""); }
    for (const i of this.thin(c, X, a, b)) point(i);
    return out.join("");
  }
  thin(c, X, a, b) {
    const x = this.x.a, v = c.a, all = [];
    if (!this.sorted || b - a < 4000) { for (let i = a; i < b; i++) all.push(i); return all; }
    for (let i = a; i < b;) {
      const px = Math.round(X(x[i])); let j = i, low = -1, high = -1, hole = -1;
      do {
        if (v[j] !== v[j]) hole = j;
        else { if (low < 0 || v[j] < v[low]) low = j; if (high < 0 || v[j] > v[high]) high = j; }
        j++;
      } while (j < b && Math.round(X(x[j])) === px);
      all.push(...[...new Set([i, low, high, hole, j - 1])].filter(k => k >= 0).sort((p, q) => p - q));
      i = j;
    }
    return all;
  }
  nearest(x) {
    if (!this.n) return -1;
    if (this.sorted) { const i = this.below(x); return i === this.n ? i - 1 : i && x - this.x.a[i - 1] <= this.x.a[i] - x ? i - 1 : i; }
    let b = 0; for (let i = 1; i < this.n; i++) if (Math.abs(this.x.a[i] - x) < Math.abs(this.x.a[b] - x)) b = i;
    return b;
  }
}
