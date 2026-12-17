// ── 8 a. axes ────────────────────────────────────────────────────────────────
//
// In 3D, the box of the scene: the three faces at the back have a grid, drawn first since all the rest is in front of it, and the graduations go along edges
// that are on the outline of the box, where nothing hides them. In the plane, they go along the borders of the window, whatever part is seen.
//
// A layout is { grid: [ [ a, b ] ] segments of the world, key, marks: [ [ x0, y0, x1, y1 ] ], texts: [ { t, x, y, align, base, name } ] }, in pixels of the page

const NEAR = 6, ROOMY = 40, BOLD = "600 12px -apple-system, system-ui, sans-serif";                  // from the edge to its texts; what the axes need around the box

function axesOf(camera, box, names, w, h) { return camera.flat ? bordersOf(camera, names, w, h) : boxAxes(camera, box, names, w, h); }

function boxAxes(camera, box, names, w, h) {
  const { all } = camera.matrices(box), { lo, hi, centre } = box, from = camera.eye, ends = [lo, hi];
  const on = q => { const z = all[3] * q[0] + all[7] * q[1] + all[11] * q[2] + all[15]; return z > 0 ? [((all[0] * q[0] + all[4] * q[1] + all[8] * q[2] + all[12]) / z + 1) / 2 * w, (1 - (all[1] * q[0] + all[5] * q[1] + all[9] * q[2] + all[13]) / z) / 2 * h] : null; };
  const back = [0, 1, 2].map(k => +(camera.parallel ? camera.front[k] > 0 : from[k] < centre[k])), middle = on(centre),
    faces = (k, u) => camera.parallel ? u ? camera.front[k] < 0 : camera.front[k] > 0 : u ? from[k] > hi[k] : from[k] < lo[k], out = { grid: [], marks: [], texts: [] };      // back: 1 when the face at `hi` is the farthest; faces( k, u ): whether that one is seen from outside
  const ticks = [0, 1, 2].map(k => alongEdge(k, edgeOf(k), out));

  const along = k => [lo[k], ...ticks[k].filter(v => Math.min(v - lo[k], hi[k] - v) > .02 * (hi[k] - lo[k])), hi[k]];      // ( not beside a side of the box )
  for (let k = 0; k < 3; k++) {              // the face across k: its sides, and a line at each graduation of the two others
    const i = (k + 1) % 3, j = (k + 2) % 3, at = (u, v) => { const q = [0, 0, 0]; q[k] = ends[back[k]][k]; q[i] = u; q[j] = v; return q; };
    for (const u of along(i)) out.grid.push([at(u, lo[j]), at(u, hi[j])]);
    for (const v of along(j)) out.grid.push([at(lo[i], v), at(hi[i], v)]);
  }
  out.key = [box.key, back, ...ticks].join(); out.texts = apart(out.texts); return out;

  // the edge along k that has its graduations: of those between a face seen and a face at the back, the lowest one, or the one at the left when they stand
  function edgeOf(k) {
    const i = (k + 1) % 3, j = (k + 2) % 3, edges = [[0, 0], [0, 1], [1, 0], [1, 1]].filter(([u, v]) => faces(i, u) !== faces(j, v)).map(([u, v]) => { const at = t => { const q = [0, 0, 0]; q[k] = t; q[i] = ends[u][i]; q[j] = ends[v][j]; return q; }; return { at, p: on(at(lo[k])), q: on(at(hi[k])) }; }).filter(e => e.p && e.q);
    if (!edges.length) return null; const stands = edges.every(({ p, q }) => Math.abs(q[1] - p[1]) > 1.2 * Math.abs(q[0] - p[0])), far = ({ p, q }) => stands ? -p[0] - q[0] : p[1] + q[1];
    return edges.sort((a, b) => far(b) - far(a))[0];
  }
  function alongEdge(k, edge, { marks, texts }) {
    const long = edge && Math.hypot(edge.q[0] - edge.p[0], edge.q[1] - edge.p[1]); if (!long || long < 30 || !middle) return [];
    const d = [(edge.q[0] - edge.p[0]) / long, (edge.q[1] - edge.p[1]) / long], side = (edge.p[0] + edge.q[0] - 2 * middle[0]) * -d[1] + (edge.p[1] + edge.q[1] - 2 * middle[1]) * d[0] < 0 ? -1 : 1, n = [-d[1] * side, d[0] * side];      // `n`: out of the box
    const align = n[0] > .4 ? "left" : n[0] < -.4 ? "right" : "center", base = n[1] > .4 ? "top" : n[1] < -.4 ? "bottom" : "middle", put = (t, [x, y], by, name) => texts.push({ t, x: x + n[0] * by, y: y + n[1] * by, align, base, name });
    let all = [], said = [], at = [];
    for (let nb = Math.ceil(long / 40); nb > 0; nb--) {      // as many as have room
      all = even(lo[k], hi[k], nb); said = labels(all); at = all.map(v => on(edge.at(v))); const most = Math.max(...said.map(t => wide(t)));
      if (at.every((p, m) => p && (!m || Math.abs(p[0] - at[m - 1][0]) > most + 8 || Math.abs(p[1] - at[m - 1][1]) > 14))) break;
    }
    if (at.some(p => !p)) return [];
    at.forEach((p, m) => { marks.push([p[0], p[1], p[0] + 4 * n[0], p[1] + 4 * n[1]]); put(said[m], p, NEAR); });
    if (names[k]) { put(names[k], [(edge.p[0] + edge.q[0]) / 2, (edge.p[1] + edge.q[1]) / 2], NEAR + 8 + Math.abs(n[0]) * Math.max(0, ...said.map(t => wide(t))) + Math.abs(n[1]) * 13, true); within(texts.at(-1), edge); }
    return all;
  }
  function within(name, { p, q }) {          // a name that would go out of the window: over the top of its edge, where there are no graduations
    const long = wide(name.t, BOLD), left = { left: 0, center: long / 2, right: long }[name.align], fits = x => x >= 4 && x + long <= w - 4; if (fits(name.x - left)) return;
    const [x, y] = p[1] < q[1] ? p : q; if (!(x >= 0 && x <= w && y >= 20 && y <= h)) return;
    Object.assign(name, { x: Math.max(4, Math.min(w - 4 - long, x - long / 2)), y: y - 12, align: "left", base: "bottom" });
  }
}

// where two texts meet, a name is kept rather than a graduation, then those of the first edge
function apart(texts) {
  const kept = [], box = ({ t, x, y, align, base, name }) => { const w = (name ? wide(t, BOLD) : wide(t)) + 8, l = align === "left" ? x : align === "right" ? x - w : x - w / 2, u = base === "top" ? y : base === "bottom" ? y - 13 : y - 6.5; return [l, u, l + w, u + 13]; };
  return [...texts.filter(t => t.name), ...texts.filter(t => !t.name)].filter(t => { const b = box(t); if (kept.some(k => b[0] < k[2] && k[0] < b[2] && b[1] < k[3] && k[1] < b[3])) return false; kept.push(b); return true; });
}

function bordersOf(camera, names, w, h) {
  const [x0, y0] = camera.onTarget(0, h), [x1, y1] = camera.onTarget(w, 0), xs = even(x0, x1, w / 90), ys = even(y0, y1, h / 55), tx = labels(xs), ty = labels(ys), marks = [], texts = [];
  xs.forEach((v, i) => { const x = (v - x0) / (x1 - x0) * w; if (x < 44 || x > w - 12) return; marks.push([x, h, x, h - 5]); texts.push({ t: tx[i], x, y: h - 7, align: "center", base: "bottom" }); });
  ys.forEach((v, i) => { const y = (y1 - v) / (y1 - y0) * h; if (y < 40 || y > h - 26) return; marks.push([0, y, 5, y]); texts.push({ t: ty[i], x: 8, y, align: "left", base: "middle" }); });
  if (names[0]) texts.push({ t: names[0], x: w - 8, y: h - 22, align: "right", base: "bottom", name: true });
  if (names[1]) texts.push({ t: names[1], x: 8, y: 38, align: "left", base: "bottom", name: true });
  return { grid: [], key: "", marks, texts };
}

// the texts, `k` pixels of `to` for one of the page, each on a little of the background: they are read over anything
function writeAxes(to, { marks, texts }, k, dark, background) {
  to.save(); to.scale(k, k); to.strokeStyle = dark ? "#aaa" : "#555"; to.lineWidth = 1; to.beginPath(); for (const [a, b, c, d] of marks) { to.moveTo(a, b); to.lineTo(c, d); } to.stroke();
  to.lineJoin = "round"; to.lineWidth = 3; to.strokeStyle = `rgb(${background.slice(0, 3).map(v => Math.round(255 * v)).join()})`;
  for (const { t, x, y, align, base, name } of texts) {
    to.font = `${name ? "600 " : ""}12px -apple-system, system-ui, sans-serif`; to.textAlign = align; to.textBaseline = base; to.fillStyle = name ? dark ? "#fff" : "#000" : dark ? "#bbb" : "#444";
    to.globalAlpha = .8; to.strokeText(t, x, y); to.globalAlpha = 1; to.fillText(t, x, y);
  }
  to.restore();
}

// the grid on the card, kept until it changes
class GridLines {
  draw(axes, uniforms, s) {
    if (axes.key !== this.key) { this.free(); this.key = axes.key; this.n = axes.grid.length; this.ends = [0, 1].map(e => card.buffer(new Float32Array(axes.grid.flatMap(l => l[e])))); }
    if (!this.n) return; const { gl } = card, grey = s.dark ? .62 : .42;
    this.ends.forEach((b, p) => card.attribute(p, b, 3, 1)); for (const p of [2, 5, 7]) card.attribute(p, null); card.attribute(3, null, 4, 1, true); card.attribute(4, [NONE], 1, 1);
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    card.use("edges", { ...uniforms, uCut: 0, uEntire: 0, uPaint: 0, uCol: [grey, grey, grey, 1], uRamp: card.ramp(s.ramp), uRange: [0, 1], uTint: [0, 0, 0, 0], uWidth: s.ratio, uDash: 0, uAlpha: .45 }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.n);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
  }
  free() { for (const b of this.ends || []) card.gl.deleteBuffer(b.b); this.ends = null; this.key = null; }
}
