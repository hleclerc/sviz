// ── 3. Along ─────────────────────────────────────────────────────────────────

// the cells along one axis, of a map or of bars: ranks ( 0, 1, 2… ), names, middles, or edges, one more than there are cells
class Along {
  constructor(view) { this.n = 0; this.at = view.column(); this.names = null; }
  extend(n, numbers, names) { this.n += n; if (numbers) this.at.extend(numbers); if (names) this.names = (this.names || []).concat(names); }
  get how() { return this.names ? "names" : !this.at.n ? "ranks" : this.at.n === this.n + 1 ? "edges" : "middles"; }

  // the n + 1 edges where they are drawn: `f` is the scale of the axis. Between two middles, half way as it is drawn
  edges(f) {
    const n = this.n, e = new Float64Array(n + 1), at = i => f(this.middle(i));
    if (this.how === "edges") { for (let i = 0; i <= n; i++) e[i] = f(this.at.a[i]); return e; }
    for (let i = 1; i < n; i++) e[i] = (at(i - 1) + at(i)) / 2;
    if (n > 1) { e[0] = 2 * at(0) - e[1]; e[n] = 2 * at(n - 1) - e[n - 1]; } else if (n) { e[0] = at(0) - .5; e[1] = at(0) + .5; }
    return e;
  }
  middle(i) { const a = this.at.a, how = this.how; return how === "edges" ? (a[i] + a[i + 1]) / 2 : how === "middles" ? a[i] : i; }
  said(i) {                                  // the cell i: its name, its two edges or its middle
    const a = this.at.a, how = this.how;
    return how === "names" ? this.names[i] : how === "edges" ? `${text(a[i], 7)} … ${text(a[i + 1], 7)}` : text(this.middle(i), 7);
  }
}
