// ── 2. Column ────────────────────────────────────────────────────────────────

class Column {
  constructor() { this.a = new Float64Array(64); this.n = 0; }
  room(n) { if (this.n + n > this.a.length) { const b = new Float64Array(Math.max(2 * this.a.length, this.n + n)); b.set(this.a.subarray(0, this.n)); this.a = b; } }
  push(v) { this.room(1); this.a[this.n++] = v; }
  extend(values) { this.room(values.length); this.a.set(values, this.n); this.n += values.length; }
}
