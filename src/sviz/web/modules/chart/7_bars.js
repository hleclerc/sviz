// ── 7 b. the bars ────────────────────────────────────────────────────────────

const THICK = 36, ROUND = 3;                 // in pixels: the widest bar that is not an interval, the corners of its end

// the place in pixels of the bar i of the k-th of n series: what it holds, [ left, right ], and the room it has for a number
function slot(p, { d, spans }, i, k, n) {
  const a = p.PX(spans.lo[i]), b = p.PX(spans.hi[i]), full = b - a, group = d.x.how === "edges" ? full : Math.min(.8 * full, n * THICK), each = group / n;
  const left = (a + b - group) / 2 + k * each, gap = each > 8 ? 2 : each > 3 ? 1 : 0;
  return { left: left + gap / 2, right: left + each - gap / 2, room: n === 1 ? full : each };
}

// one bar from the height `y0` to the height `y1`, its end rounded
function barPath(x0, x1, y0, y1, r) {
  const up = y1 < y0 ? 1 : -1; r = Math.min(r, (x1 - x0) / 3, Math.abs(y1 - y0)); const f = v => v.toFixed(1);
  if (!(r >= 1)) return `M${f(x0)} ${f(y0)}V${f(y1)}H${f(x1)}V${f(y0)}Z`;
  const s = f(y1 + up * r); return `M${f(x0)} ${f(y0)}V${s}Q${f(x0)} ${f(y1)} ${f(x0 + r)} ${f(y1)}H${f(x1 - r)}Q${f(x1)} ${f(y1)} ${f(x1)} ${s}V${f(y0)}Z`;
}

function drawBars(p, root) {
  const { e: { bars, stacked, x0, x1, yl }, H, B, Y } = p, bottom = H - B, height = v => { const y = Y(v); return isFinite(y) || v !== v ? y : bottom; };      // ( on a log scale, 0 is at the bottom )
  bars.forEach((b, k) => {
    const { s, d, spans, from, to } = b, n = stacked ? 1 : bars.length, shapes = [], errors = [], thin = new Map(), numbers = []; let crowded = false;
    for (let i = 0; i < d.n; i++) {
      if (!(spans.hi[i] > x0 && spans.lo[i] < x1) || !isFinite(to[i]) || yl && to[i] <= 0) continue;
      const { left, right, room } = slot(p, b, i, stacked ? 0 : k, n), low = height(from[i]), high = height(to[i]);
      if (right - left < 1) {                // several bars on one pixel: all that they cover
        const q = Math.floor((left + right) / 2), c = thin.get(q), [t, u] = [Math.min(low, high), Math.max(low, high)]; if (c) { c[0] = Math.min(c[0], t); c[1] = Math.max(c[1], u); } else thin.set(q, [t, u]); continue;
      }
      const up = high < low ? 1 : -1, apart = from[i] && Math.abs(high - low) > 4 ? 2 * up : 0;      // a line of the page between two that are stacked
      shapes.push(barPath(left, right, low - apart, high, b.last[i] && d.x.how !== "edges" ? ROUND : 0));
      const middle = (left + right) / 2, wrong = d.errors && !stacked && d.low.a[i] !== d.high.a[i];
      if (wrong) errors.push(`M${middle.toFixed(1)} ${height(d.low.a[i]).toFixed(1)}V${height(d.high.a[i]).toFixed(1)}`);
      const t = s.look.numbers && text(d.y.a[i], 3); if (!t) continue;
      if (!stacked && wide(t) + 4 > room) crowded = true;      // all of them, or none
      if (!stacked) numbers.push([middle, up > 0 ? (wrong ? height(d.high.a[i]) : high) - 5 : (wrong ? height(d.low.a[i]) : high) + 14, t]);
      if (stacked && wide(t) + 4 <= right - left && Math.abs(high - low) >= 16) numbers.push([middle, (low - apart + high) / 2 + 4, t]);
    }
    for (const [q, [t, u]] of thin) shapes.push(`M${q} ${u.toFixed(1)}V${t.toFixed(1)}h1V${u.toFixed(1)}Z`);
    svg("path", { d: shapes.join(""), fill: s.color, ...(s.dash ? { "fill-opacity": .5 } : {}), class: "sviz-standing" }, root);
    if (errors.length) svg("path", { d: errors.join(""), stroke: "var(--sviz-fg)", "stroke-width": 1.5, class: "sviz-errors" }, root);
    if (!crowded) for (const [x, y, t] of numbers) svg("text", { x, y, "text-anchor": "middle", ...(stacked ? { style: "fill:var(--sviz-bg)" } : {}) }, root, t);
  });
  const zero = yl ? bottom : Y(0); if (bars.length && zero >= T && zero <= bottom) svg("line", { x1: p.L, x2: p.L + p.w, y1: zero, y2: zero, stroke: "var(--sviz-dim)", class: "sviz-zero" }, root);
}
