// ── 5. shapes ────────────────────────────────────────────────────────────────

const partsOf = state => state.set ? [state.set, ...state.added] : state.added;
const sized = (n, size, parts, T = Float32Array) => { const a = new T(n * size); let at = 0; for (const p of parts) { a.set(p, at); at += p.length; } return a; };

// the three directions that are seen, of positions of any dimension; `axes[k]` is -1 where there is none
function project(d, axes) {
  const [n, D] = [d.shape[0], d.shape[1] || 0];
  if (D === 3 && axes.join() === "0,1,2") return d.a;
  const p = new Float32Array(3 * n);
  for (let k = 0; k < 3; k++) { const a = axes[k]; if (a >= 0 && a < D) for (let i = 0; i < n; i++) p[3 * i + k] = d.a[i * D + a]; }
  return p;
}

// What is drawn together: n points, edges or corners of triangles, with the buffers of its attributes ( by place: [ buffer, size ] ), and which element each one belongs to
// ( `of`, null when they are the same ). The colours and the values of the elements are put on the card when they are asked for.
class Layer {
  constructor(made, n, each, of, buffers) { Object.assign(this, { made, n, each, of, buffers, columns: new Map() }); made.layers.push(this); }
  spread(a, size) {
    if (!this.of) return a;
    const r = new a.constructor(this.of.length * size);
    for (let i = 0; i < this.of.length; i++) for (let k = 0; k < size; k++) r[i * size + k] = a[this.of[i] * size + k];
    return r;
  }
  // ( undefined: there is none; null: on its way )
  column(key, size, values) {
    if (!this.columns.has(key)) { const a = values(); if (!a) return a; const b = card.buffer(this.spread(a, size)); this.columns.set(key, b); card.grow(this.made, b.bytes); }
    return this.columns.get(key);
  }
  colours() { return this.column(this.made.view.theme, 4, () => this.made.colours()); }
  values(field) { return this.column("=" + field, 1, () => this.made.values(field)); }
  middles() { return this.column(" middles", 3, () => this.made.middles); }
}

// What was made of one state of an item: its layers, the box it fills, and what its elements say.
class Made {
  constructor(view, parts, counts) { Object.assign(this, { view, parts, counts, n: counts.reduce((a, b) => a + b, 0), layers: [], bytes: 0, box: new Box(), read: new Map(), own: {} }); }
  layer(n, each, of, arrays) {
    const buffers = {};
    for (const place in arrays) { const [a, size] = arrays[place], b = card.buffer(a); buffers[place] = [b, size]; this.bytes += b.bytes; }
    return new Layer(this, n, each, of, buffers);
  }
  free(gl) { for (const l of this.layers) { for (const place in l.buffers) gl.deleteBuffer(l.buffers[place][0].b); for (const c of l.columns.values()) gl.deleteBuffer(c.b); } }

  colours() {
    if (!this.parts.some(p => p.color)) return undefined;
    const { theme } = this.view; if (this.own[theme]) return this.own[theme];
    const all = this.parts.map(p => p.color ? this.view.array(theme === "dark" && p.dark || p.color) : 0); if (all.includes(null)) return null;
    return this.own[theme] = sized(this.n, 4, all.map((c, i) => c ? c.a : new Uint8Array(4 * this.counts[i]).fill(255)), Uint8Array);
  }
  // the values of a field, one per element, NONE where there is none
  values(field) {
    if (!this.parts.some(p => p.fields && field in p.fields)) return undefined;
    if (!this.read.has(field)) {
      const all = this.parts.map(p => p.fields && field in p.fields ? this.view.array(p.fields[field]) : 0); if (all.includes(null)) return null;
      const a = sized(this.n, 1, all.map((c, i) => c ? reals(c) : new Float32Array(this.counts[i]).fill(NONE)));
      for (let i = 0; i < a.length; i++) if (!isFinite(a[i])) a[i] = NONE;
      this.read.set(field, a);
    }
    return this.read.get(field);
  }
  range(field) { return joinRanges(this.parts.map(p => p.range && p.range[field])); }
}
const joinRanges = all => { const r = all.filter(Boolean); return r.length ? [Math.min(...r.map(v => v[0])), Math.max(...r.map(v => v[1]))] : null; };

// real numbers on two bytes
function half(v) { const s = v >> 15 ? -1 : 1, e = v >> 10 & 31, f = v & 1023; return e === 0 ? s * f * 2 ** -24 : e === 31 ? (f ? NaN : s * Infinity) : s * (1 + f / 1024) * 2 ** (e - 15); }
const reals = d => d.type === "f2" ? Float32Array.from(d.a, half) : d.a;

// the arrays `names` of every part, as they are or null where a part has none; null when one is on its way
function arraysOf(view, parts, names) {
  const got = parts.map(p => names.map(n => p[n] === undefined || typeof p[n] === "number" ? null : [view.array(p[n])]));
  return got.flat().some(a => a && !a[0]) ? null : got.map(g => g.map(a => a && a[0]));
}

const MAKERS = {
  cloud(view, item, parts, sight) {
    const got = arraysOf(view, parts, ["position", "radius", "matrix"]); if (!got) return null;
    const m = new Made(view, parts, got.map(([p]) => p.shape[0])), n = m.n;
    m.positions = sized(n, 3, got.map(([p]) => project(p, sight.axes)));
    m.radii = parts.some(p => p.radius !== undefined) ? sized(n, 1, got.map(([p, r], i) => r ? reals(r) : new Float32Array(p.shape[0]).fill(parts[i].radius || 0))) : null;
    const matrix = got.some(g => g[2]) && sight.flat ? sized(n, 4, got.map(([p, , a]) => a ? a.a : new Float32Array(4 * p.shape[0]))) : null;
    for (let i = 0; i < n; i++) {
      const x = m.positions[3 * i], y = m.positions[3 * i + 1], z = m.positions[3 * i + 2], r = m.radii ? m.radii[i] : 0;
      if (isFinite(x + y + z)) m.box.add([x - r, y - r, z - r], [x + r, y + r, z + r]); else if (m.radii) m.radii[i] = 0;
    }
    m.typical = m.radii && n ? Float32Array.from(m.radii).sort()[n >> 1] : 0;
    m.points = m.layer(n, 1, null, { 0: [m.positions, 3], ...(m.radii ? { 2: [m.radii, 1] } : {}), ...(matrix ? { 5: [matrix, 4] } : {}) });
    return m;
  },

  edges(view, item, parts, sight) {
    const got = arraysOf(view, parts, ["position", "edge"]); if (!got) return null;
    const m = new Made(view, parts, got.map(([, e]) => e.a.length / 2)), a = [], b = [];
    got.forEach(([p, e]) => { const q = project(p, sight.axes), [x, y] = ends(q, e.a, m.box); a.push(x); b.push(y); });
    const l = lines(m, null, sized(m.n, 3, a), sized(m.n, 3, b)); m.middles = l.a.map((v, i) => (v + l.b[i]) / 2);
    return m;
  },

  faces(view, item, parts, sight) {
    const got = arraysOf(view, parts, ["position", "corner", "start"]); if (!got) return null;
    const m = new Made(view, parts, got.map(([, , s]) => Math.max(0, s.a.length - 1))), t = new Triangles(m.box), a = [], b = [], of = []; let first = 0; m.middles = new Float32Array(3 * m.n);
    got.forEach(([p, c, s], k) => {
      const q = project(p, sight.axes), at = i => [q[3 * i], q[3 * i + 1], q[3 * i + 2]], sides = new Set(), nb = q.length / 3;
      for (let f = 0; f < m.counts[k]; f++) {
        const i0 = s.a[f], i1 = s.a[f + 1]; m.middles.set(middleOf(Array.from(c.a.subarray(i0, i1), at)), 3 * (first + f));
        for (let i = i0 + 1; i + 1 < i1; i++) t.add(at(c.a[i0]), at(c.a[i]), at(c.a[i + 1]), first + f);
        if (item.options.edges) for (let i = i0; i < i1; i++) {                                   // ( once each )
          const u = c.a[i], v = c.a[i + 1 < i1 ? i + 1 : i0], key = Math.min(u, v) * nb + Math.max(u, v); if (sides.has(key)) continue;
          sides.add(key); a.push(...at(u)); b.push(...at(v)); of.push(first + f);
        }
      }
      first += m.counts[k];
    });
    t.into(m); if (a.length) lines(m, Int32Array.from(of), Float32Array.from(a), Float32Array.from(b)).contour = true;
    return m;
  },

  cells(view, item, parts, sight) {
    const got = arraysOf(view, parts, ["direction", "offset", "start"]); if (!got) return null;
    const m = new Made(view, parts, got.map(([, , s]) => Math.max(0, s.a.length - 1))), t = new Triangles(m.box), a = [], b = [], of = [], around = sight.box.wider(.05); let first = 0; m.middles = new Float32Array(3 * m.n);
    got.forEach(([d, o, s], k) => {
      for (let c = 0; c < m.counts[k]; c++) {
        const planes = slice(d, o.a, s.a[c], s.a[c + 1], sight), solid = planes && (sight.axes[2] < 0 ? polygon(planes, around) : polyhedron(planes, around)); if (!solid) continue;
        m.middles.set(middleOf(solid.corners), 3 * (first + c));
        for (const f of solid.faces) for (let i = 1; i + 1 < f.length; i++) t.add(solid.corners[f[0]], solid.corners[f[i]], solid.corners[f[i + 1]], first + c);
        if (!item.options.bare) for (const [u, v] of solid.edges) { a.push(...solid.corners[u]); b.push(...solid.corners[v]); of.push(first + c); }
      }
      first += m.counts[k];
    });
    t.into(m); if (a.length) lines(m, Int32Array.from(of), Float32Array.from(a), Float32Array.from(b)).contour = true;
    return m;
  },
};

function ends(q, e, box) {
  const n = e.length / 2, a = new Float32Array(3 * n), b = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) { a[3 * i + k] = q[3 * e[2 * i] + k]; b[3 * i + k] = q[3 * e[2 * i + 1] + k]; }
    let ok = true; for (let k = 0; k < 3; k++) if (!isFinite(a[3 * i + k] + b[3 * i + k])) ok = false;
    if (ok) box.add(a.subarray(3 * i, 3 * i + 3)).add(b.subarray(3 * i, 3 * i + 3)); else { a.fill(0, 3 * i, 3 * i + 3); b.fill(0, 3 * i, 3 * i + 3); }      // ( a line interrupted )
  }
  return [a, b];
}
const middleOf = corners => corners.reduce((s, p) => plus(s, p, 1 / corners.length), [0, 0, 0]);
function lines(m, of, a, b) { const l = m.lines = m.layer(a.length / 3, 1, of, { 0: [a, 3], 1: [b, 3] }); l.a = a; l.b = b; return l; }

class Triangles {                            // each with its own corners: the light is that of a flat face
  constructor(box) { this.box = box; this.p = []; this.n = []; this.of = []; }
  add(a, b, c, element) {
    const n = cross(plus(b, a, -1), plus(c, a, -1)), l = Math.hypot(...n); if (!isFinite(l)) return;
    const u = l > 0 ? [n[0] / l, n[1] / l, n[2] / l] : [0, 0, 1];
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); this.n.push(...u, ...u, ...u); this.of.push(element, element, element); this.box.add(a).add(b).add(c);
  }
  into(m) { if (!this.of.length) return; const p = Float32Array.from(this.p); m.faces = m.layer(this.of.length, 0, Int32Array.from(this.of), { 0: [p, 3], 1: [Float32Array.from(this.n), 3] }); m.faces.p = p; }
}

// ── what is shown, as plain arrays, for another program: { scene, camera, stamp: what it depends on, but for the camera }. A cut that takes whole elements is done here
function solidsOf(s, cameraOnly) {
  const c = s.camera, camera = { eye: c.eye, right: c.right, up: c.up, front: c.front, parallel: c.parallel, half: c.half, opening: OPENING }; if (cameraOnly) return { camera };
  const { look, cut } = s, entire = cut.on && cut.entire, pixel = c.pixel(c.far), a = (array, ...shape) => ({ array, shape }), scene = { faces: [], balls: [], edges: [], cut: cut.on && !entire ? { at: cut.at.slice(), side: cut.side } : null, background: s.background.slice(0, 3), radius: s.box.radius };
  const gone = (made, e) => { const middles = made.middles || made.positions; if (!middles) return false; for (let k = 0; k < 3; k++) if (!((middles[3 * e + k] - cut.at[k]) * cut.side[k] > 0)) return false; return true; };
  for (const t of s.things) {
    const { made } = t; if (!made.parts) continue;
    const own = made.colours(), value = s.field && made.values(s.field), colour = e => { const v = value ? value[e] : NONE, rgb = v > NONE / 2 ? rampAt(s.ramp, (v - s.range[0]) / (s.range[1] - s.range[0])) : own ? [0, 1, 2].map(k => own[4 * e + k] / 255) : t.colour.slice(0, 3); return [...rgb, t.colour[3] * (own && !(v > NONE / 2) ? own[4 * e + 3] / 255 : 1)]; };
    const left = (n, of) => { const l = []; for (let i = 0; i < n; i++) if (!entire || !gone(made, of(i))) l.push(i); return l; };
    const taken = (from, size, l) => { const r = new Float32Array(size * l.length); l.forEach((i, j) => r.set(from.subarray(size * i, size * i + size), size * j)); return a(r, ...(size === 1 ? [l.length] : size === 9 ? [3 * l.length, 3] : [l.length, size])); };
    const coloured = (l, of, more = c => c) => { const r = new Float32Array(4 * l.length); l.forEach((i, j) => r.set(more(colour(of(i))), 4 * j)); return a(r, l.length, 4); };
    if (made.faces) { const { p, of } = made.faces, e = i => of[3 * i], l = left(p.length / 9, e); if (l.length) scene.faces.push({ corners: taken(p, 9, l), colours: coloured(l, e, c => [...c.slice(0, 3), c[3] * look.opacity]) }); }
    if (made.positions) { const e = i => i, l = left(made.n, e), dot = look.dot * pixel, r = Float32Array.from(l, i => (made.radii && made.radii[i] || dot) * look.size); if (l.length) scene.balls.push({ centres: taken(made.positions, 3, l), radii: a(r, l.length), colours: coloured(l, e) }); }
    if (made.lines && !(made.lines.contour && look.hidden === "none")) {
      const { a: from, b: to, of, contour } = made.lines, e = i => of ? of[i] : i, l = left(from.length / 3, e), ink = s.dark ? s.background : [0, 0, 0];
      if (l.length) scene.edges.push({ from: taken(from, 3, l), to: taken(to, 3, l), width: (t.item.options.width || 1.6) * pixel, colours: coloured(l, e, c => contour ? [...c.slice(0, 3).map((v, k) => .35 * v + .65 * ink[k]), 1] : c) });
    }
  }
  return { scene, camera, stamp: [...s.things.map(t => t.made), JSON.stringify([cut, look, s.field, s.range, s.ramp, s.background, s.things.map(t => t.colour), scene.edges.length || s.things.some(t => t.made.positions && !t.made.radii) ? pixel.toPrecision(2) : 0])] };
}

// ── the cells, from what bounds them
// { x: dir · x <= off } seen in the subspace of the three directions, the other coordinates being those of `sight.slice`: again half-spaces. null: it does not go there
function slice(d, off, first, last, sight) {
  const D = d.shape[1], out = [];
  for (let i = first; i < last; i++) {
    const n = sight.axes.map(a => a >= 0 && a < D ? d.a[i * D + a] : 0); let o = off[i];
    for (let k = 0; k < D; k++) if (!sight.axes.includes(k)) o -= d.a[i * D + k] * (sight.slice[k] || 0);
    const l = Math.hypot(...n);
    if (l < 1e-12) { if (o < -1e-9) return null; continue; }
    out.push([n[0] / l, n[1] / l, n[2] / l, o / l]);
  }
  return out;
}

// A convex polyhedron, from the box around the scene cut by one plane after the other: each face is a list of corners in order, and the plane that carries it. What the box
// closes is not a part of the cell: the edges it makes are not given
function polyhedron(planes, box) {
  const c = box.corners, eps = 1e-6 * box.radius;
  let faces = [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]].map(f => ({ ours: false, p: f.map(i => c[i]) }));
  for (const [x, y, z, o] of planes) {
    const height = p => x * p[0] + y * p[1] + z * p[2] - o, made = [], kept = []; let cut = false;
    for (const f of faces) {
      const h = f.p.map(height);
      if (h.every(v => v <= eps)) { kept.push(f); continue; }
      cut = true; const p = [];
      for (let i = 0; i < h.length; i++) {
        const j = (i + 1) % h.length, a = f.p[i], b = f.p[j];
        if (h[i] <= eps) { p.push(a); if (h[i] >= -eps) made.push(a); }
        if ((h[i] < -eps && h[j] > eps) || (h[i] > eps && h[j] < -eps)) { const q = plus(a, plus(b, a, -1), h[i] / (h[i] - h[j])); p.push(q); made.push(q); }
      }
      if (p.length > 2) kept.push({ ours: f.ours, p });
    }
    if (!cut) continue;
    if (!kept.length) return null;
    const q = distinct(made, 4 * eps); faces = kept;
    if (q.length > 2) {
      const n = [x, y, z], m = q.reduce((s, p) => plus(s, p, 1 / q.length), [0, 0, 0]), u = unit(across(Math.abs(x) < .9 ? [1, 0, 0] : [0, 1, 0], n)), v = cross(n, u), angle = p => Math.atan2(dot(plus(p, m, -1), v), dot(plus(p, m, -1), u));
      faces.push({ ours: true, p: q.map(p => [angle(p), p]).sort((s, t) => s[0] - t[0]).map(s => s[1]) });
    }
  }
  return joined(faces, 4 * eps);
}
function polygon(planes, box) {
  let p = [[box.lo[0], box.lo[1], 0], [box.hi[0], box.lo[1], 0], [box.hi[0], box.hi[1], 0], [box.lo[0], box.hi[1], 0]], ours = [false, false, false, false];      // ours[ i ]: the side from p[ i ] to the next one
  for (const [x, y, , o] of planes) {
    const h = p.map(q => x * q[0] + y * q[1] - o), q = [], side = [];
    for (let i = 0; i < p.length; i++) {
      const j = (i + 1) % p.length, cross = () => plus(p[i], plus(p[j], p[i], -1), h[i] / (h[i] - h[j]));
      if (h[i] <= 0) { q.push(p[i]); side.push(ours[i]); if (h[j] > 0) { q.push(cross()); side.push(true); } }
      else if (h[j] <= 0) { q.push(cross()); side.push(ours[i]); }
    }
    p = q; ours = side; if (p.length < 3) return null;
  }
  return { corners: p, faces: [p.map((_, i) => i)], edges: p.map((_, i) => [i, (i + 1) % p.length]).filter((_, i) => ours[i]) };
}
const distinct = (points, eps) => { const out = []; for (const p of points) if (!out.some(q => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < eps)) out.push(p); return out; };
function joined(faces, eps) {                // the corners once each, and the edges that are between two faces of the cell
  const corners = [], index = p => { const i = corners.findIndex(q => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < eps); return i < 0 ? corners.push(p) - 1 : i; }, sides = new Map(), out = [];
  for (const f of faces) {
    const g = f.p.map(index).filter((v, i, a) => v !== a[(i + 1) % a.length]); if (g.length < 3) continue;
    out.push(g);
    g.forEach((u, i) => { const v = g[(i + 1) % g.length], key = u < v ? `${u},${v}` : `${v},${u}`, s = sides.get(key); sides.set(key, { e: [u, v], ours: f.ours && (!s || s.ours) }); });
  }
  return out.length < 4 ? null : { corners, faces: out, edges: [...sides.values()].filter(s => s.ours).map(s => s.e) };
}
