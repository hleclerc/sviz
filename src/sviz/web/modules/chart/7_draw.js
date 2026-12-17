// ── 7. what is drawn ─────────────────────────────────────────────────────────

const svg = (tag, a, parent, t) => { const e = document.createElementNS(SVG, tag); for (const k in a) e.setAttribute(k, a[k]); if (t !== undefined) e.textContent = t; parent.append(e); return e; };

// A drawing has a place on the plot: { W, H, L, R, B, slanted, every } in pixels, the extent `e`, and X, Y from a value to a pixel
function placed(e, W, H, room) {
  const { L, R, B } = room, w = W - L - R, h = H - T - B;
  const PX = f => L + (f - e.x0) / (e.x1 - e.x0) * w, PY = f => T + (e.y1 - f) / (e.y1 - e.y0) * h;      // what is after the scale
  return {
    ...room, W, H, w, h, e, PX, PY, X: v => PX(e.fx(v)), Y: v => PY(e.fy(v)),
    fx: px => e.x0 + (Math.max(L, Math.min(W - R, px)) - L) / w * (e.x1 - e.x0), fy: py => e.y1 - (Math.max(T, Math.min(H - B, py)) - T) / h * (e.y1 - e.y0),
  };
}

function axes(p, root) {
  const { e, W, H, L, R, B, X, Y } = p, down = H - B, dim = "var(--sviz-dim)";
  if (e.ynames) e.ynames.forEach((t, j) => { const y = Y(j); if (j % p.every[1] === 0 && y >= T && y <= down) svg("text", { x: L - 8, y: y + 4, "text-anchor": "end" }, root, within(t, L - 12)); });
  else { const ticks = e.yl ? decades(e.y0, e.y1, H / 45) : even(e.y0, e.y1, H / 50).filter(v => !e.yranks || Number.isInteger(v)); labels(ticks).forEach((t, i) => { const y = Y(ticks[i]); svg("line", { x1: L, x2: W - R, y1: y, y2: y, stroke: "var(--sviz-line)" }, root); svg("text", { x: L - 8, y: y + 4, "text-anchor": "end" }, root, t); }); }
  if (e.xnames) return e.xnames.forEach((t, i) => {
    const x = X(i); if (i % p.every[0] || x < L || x > W - R) return;
    if (p.slanted) svg("text", { x: x + 4, y: down + 14, "text-anchor": "end", transform: `rotate(-40 ${x + 4} ${down + 14})` }, root, within(t, 130)); else svg("text", { x, y: down + 17, "text-anchor": "middle" }, root, t);
  });
  const ticks = middles(e, W) || (e.xl ? decades(e.x0, e.x1, W / 80) : even(e.x0, e.x1, Math.min(10, W / 90)).filter(v => !e.xranks || Number.isInteger(v)));
  labels(ticks).forEach((t, i) => { const x = X(ticks[i]); svg("line", { x1: x, x2: x, y1: down, y2: down + 4, stroke: dim }, root); svg("text", { x, y: down + 17, "text-anchor": "middle" }, root, t); });
}

// ── maps
function gradient(root, id, map, upwards) {
  const g = svg("linearGradient", { id, x1: 0, y1: upwards ? 1 : 0, x2: upwards ? 0 : 1, y2: 0 }, root), stops = RAMPS[map];
  stops.forEach((c, k) => svg("stop", { offset: k / (stops.length - 1), "stop-color": rgb(c) }, g)); return `url(#${id})`;
}
function graduated(scale, H) {               // the scale of colours at the right of the plot: where its graduations are, and their texts
  const ticks = (scale.log ? decades(Math.log10(scale.lo), Math.log10(scale.hi), H / 45) : even(scale.lo, scale.hi, H / 50)).filter(v => { const t = scale.at(v); return t > -1e-9 && t < 1 + 1e-9; });
  return { scale, ticks, texts: labels(ticks) };
}
function colourBar(p, bar, root, id) {
  const x = p.W - p.R + 14, dim = "var(--sviz-dim)", g = svg("g", { class: "sviz-scale" }, root);
  svg("rect", { x, y: T, width: 10, height: Math.max(0, p.h), fill: gradient(g, id, bar.scale.map, true) }, g);
  bar.ticks.forEach((v, i) => { const y = T + (1 - bar.scale.at(v)) * p.h; svg("line", { x1: x + 10, x2: x + 14, y1: y, y2: y, stroke: dim }, g); svg("text", { x: x + 18, y: y + 4 }, g, bar.texts[i]); });
}

// the cells one by one while they are few, which stays sharp at any size; else one picture
function drawMap(p, m, root) {
  const { d, ex, ey, scale } = m, { e, L, w, h, PX, PY } = p, inner = svg("svg", { x: L, y: T, width: w, height: h, viewBox: `${L} ${T} ${w} ${h}`, class: "sviz-cells" }, root);
  const across = (edges, P, lo, hi) => { const all = []; for (let i = 0; i + 1 < edges.length; i++) { const a = Math.max(lo, Math.min(P(edges[i]), P(edges[i + 1]))), b = Math.min(hi, Math.max(P(edges[i]), P(edges[i + 1]))); if (b > a) all.push([i, a, b]); } return all; };
  const xs = across(ex, PX, L, L + w), ys = across(ey, PY, T, T + h);
  if (xs.length * ys.length > RECTS) {
    const k = Math.min(2, devicePixelRatio || 1), key = [d.stamp, w, h, k, e.x0, e.x1, e.y0, e.y1, e.xl, e.yl, scale.map, scale.log, scale.lo, scale.hi].join();
    if (!m.s.picture || m.s.picture.key !== key || m.s.picture.d !== d) m.s.picture = { key, d, url: raster(d, scale, ex, ey, f => (PX(f) - L) * k, f => (PY(f) - T) * k, Math.round(w * k), Math.round(h * k)).toDataURL() };
    return svg("image", { x: L, y: T, width: w, height: h, preserveAspectRatio: "none", href: m.s.picture.url }, inner);
  }
  const apart = (d.x.names || d.y.names) && w / xs.length > 14 && h / ys.length > 14 ? 1 : 0;      // cells that have a name stand apart
  for (const [i, x0, x1] of xs) for (const [j, y0, y1] of ys) {
    const v = d.v.a[i * d.ny + j], c = colourAt(scale, v); if (!c) continue;
    svg("rect", { x: +(x0 + apart).toFixed(2), y: +(y0 + apart).toFixed(2), width: +(x1 - x0 - 2 * apart).toFixed(2), height: +(y1 - y0 - 2 * apart).toFixed(2), fill: rgb(c), ...(apart ? { rx: 2 } : { "shape-rendering": "crispEdges" }) }, inner);
    const t = m.s.look.numbers && y1 - y0 >= 14 && text(v, 3);
    if (t && wide(t) + 6 <= x1 - x0) svg("text", { x: (x0 + x1) / 2, y: (y0 + y1) / 2 + 4, "text-anchor": "middle", style: `fill:${pale(c) ? "#000" : "#fff"}` }, inner, t);
  }
}

// ── curves
function drawCurve(p, { s, d }, root, over) { // `over` a map: with an edge of the colour of the page, to be seen on any colour
  const { e, X, Y, H } = p, a = e.xl ? 10 ** e.x0 : e.x0, b = e.xl ? 10 ** e.x1 : e.x1;
  if (s.item.kind === "line") {
    if (d.errors) band(p, d, s, a, b, root);
    const line = d.path(d.y, X, Y, a, b), shape = { d: line, fill: "none", "stroke-linejoin": "round", "stroke-linecap": "round" };
    if (over) svg("path", { ...shape, stroke: "var(--sviz-bg)", "stroke-width": 5, "stroke-opacity": .7 }, root);
    svg("path", { ...shape, stroke: s.color, "stroke-width": 2, ...(s.dash ? { "stroke-dasharray": "7 5" } : {}) }, root);
    if (d.n === 1) svg("circle", { cx: X(d.x.a[0]), cy: Y(d.y.a[0]), r: 4, fill: s.color }, root);
    return;
  }
  const [i0, i1] = d.range(a, b), dots = [], bars = [];
  for (let i = i0; i < i1; i++) {
    const x = X(d.x.a[i]), y = Y(d.y.a[i]); if (!isFinite(x) || !isFinite(y)) continue;
    dots.push(`M${x.toFixed(1)} ${y.toFixed(1)}h0`);
    if (d.low.a[i] !== d.high.a[i]) { const yl = Y(d.low.a[i]); bars.push(`M${x.toFixed(1)} ${(isFinite(yl) ? yl : H).toFixed(1)}V${Y(d.high.a[i]).toFixed(1)}`); }
  }
  const size = dots.length > 2000 ? 3 : dots.length > 300 ? 5 : 8;
  if (bars.length) svg("path", { d: bars.join(""), stroke: s.color, "stroke-width": 1.5 }, root);
  if (size > 3 || over) svg("path", { d: dots.join(""), stroke: "var(--sviz-bg)", "stroke-width": size + 3, "stroke-linecap": "round" }, root);
  svg("path", { d: dots.join(""), stroke: s.color, "stroke-width": size, "stroke-linecap": "round", class: "sviz-dots" }, root);
}
function band({ X, Y, H }, d, s, a, b, root) { // between the two bounds; below what a log scale shows, down to the bottom
  const low = v => { const y = Y(v); return isFinite(y) || v !== v ? y : H; };
  const up = d.path(d.high, X, Y, a, b), down = d.path(d.low, X, low, a, b, true);
  if (up && down) svg("path", { d: up + "L" + down.slice(1) + "Z", fill: s.color, "fill-opacity": .2, class: "sviz-band" }, root);
}
