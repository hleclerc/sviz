// ── 8. paint ─────────────────────────────────────────────────────────────────
//
// One picture of a scene `s`: what it shows ( s.things: { item, made, next, colour } ), from where ( s.camera ), and how ( s.look ). It is left in the canvas of the card, from its
// lower left corner, w × h pixels.

// the radius of what has none, in pixels: 3, less in the plane when they are many for the room there is, so that a dense cloud still shows its dots
function dotRadius({ things, flat, look, ratio }, w, h) {
  const nb = flat ? things.reduce((nb, t) => nb + (t.item.kind === "cloud" && !t.made.radii ? t.made.n : 0), 0) : 0;
  return ratio * Math.max(look.least, Math.min(look.dot, .08 * Math.sqrt(w * h / Math.max(1, nb)) / ratio));
}

// the three planes of the corner taken away, for a camera
function cutPlanes(cut, view) {
  return cut ? [0, 1, 2].flatMap(k => { const n = [0, 1, 2].map(r => cut.side[k] * view[4 * k + r]), q = [0, 1, 2].map(r => view[r] * cut.at[0] + view[4 + r] * cut.at[1] + view[8 + r] * cut.at[2] + view[12 + r]); return [...n, dot(n, q)]; }) : new Array(12).fill(0);
}

function paint(s, w, h) {
  const { gl } = card, { camera, things, look, flat } = s, box = things.reduce((b, t) => b.join(t.made.box), new Box().join(s.box));
  if (box.empty) box.add([-1, -1, flat ? 0 : -1], [1, 1, flat ? 0 : 1]);
  const m = camera.matrices(box), cut = !flat && s.cut.on, pixels = camera.parallel ? h / 2 / camera.half : h / 2 / Math.tan(OPENING / 2), of = kind => things.filter(t => t.item.kind === kind);
  const entire = cut && s.cut.entire;         // ( the cut takes whole elements: a ball is there or not, then nothing cuts it )
  const size = [w, h], all = { uAll: m.all, uView: m.view, uP: m.P, uPixels: pixels, uParallel: +camera.parallel, uHalf: [w / 2, h / 2], uSize: size, uDepth: m.depth, uCut: +cut, uCutS: s.cut.side, uCutC: s.cut.at, uCutP: cutPlanes(cut && s.cut, m.view), uEntire: +entire,
    uBall: +!flat, uFlat: +flat, uBoxLo: flat ? [-1e30, -1e30, -1e30] : s.box.lo, uBoxHi: flat ? [1e30, 1e30, 1e30] : s.box.hi, uScale: look.size, uDot: dotRadius(s, w, h) * look.size, uMix: 0, uGrow: 0, uByDepth: 0, uAlpha: 1, uDash: 0 };
  const sums = sumOf(s, cut), shaded = !flat && (look.relief || look.contact || look.occlusion) && !sums, last = shaded ? card.target("picture").f : null;

  // what stops the light: the faces one does not see through, and the balls
  const light = shaded && look.occlusion ? lightOf(s, box, cut, sight => {
    for (const t of things) for (const l of [t.made.faces, t.made.radii && t.made.points]) {
      if (!l || l === t.made.faces && t.colour[3] * look.opacity < .5) continue;
      for (const p of [0, 1, 2, 3, 4, 5]) card.attribute(p, ...(p !== 1 && l.buffers[p] || [null]), l.each); if (entire) card.attribute(7, l.middles() || null, 3, l.each);
      const ball = l === t.made.points; card.use(ball ? "points" : "faces", { ...all, ...sight, uCut: +(cut && !(ball && entire)), uPaint: 0, uCol: [1, 1, 1, 1] });
      if (ball) gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, l.n); else gl.drawArrays(gl.TRIANGLES, 0, l.n);
    }
  }) : null;

  gl.bindFramebuffer(gl.FRAMEBUFFER, last); gl.viewport(0, 0, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, w, h);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(...s.background.slice(0, 3), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  // the attributes of a layer, and the uniforms its colours ask for
  const dress = (layer, thing) => {
    for (const p of [0, 1, 2, 5]) if (layer.buffers[p]) card.attribute(p, ...layer.buffers[p], layer.each); else if (p) card.attribute(p, null);
    if (entire) card.attribute(7, layer.middles() || null, 3, layer.each);
    const own = layer.colours(), value = s.field && layer.values(s.field);
    card.attribute(3, own || null, 4, layer.each, true); card.attribute(4, value || [NONE], 1, layer.each);
    return { uPaint: (own ? 1 : 0) + (value ? 2 : 0), uCol: thing.colour, uRamp: card.ramp(s.ramp), uRange: s.range || [0, 1] };
  };

  if (s.axes && s.axes.grid.length) (s.grid ??= new GridLines()).draw(s.axes, all, s);

  // images: in the plane, under all the rest
  if (flat) { gl.disable(gl.DEPTH_TEST); gl.depthMask(false); }
  for (const t of of("image")) {
    const r = s.rangeOf(t), u = t.made.unit;
    card.use("image", { ...all, uO: t.made.o, uU: t.made.u, uV: t.made.v, uTex: t.made.texture, uRgb: +t.made.rgb, uRamp: card.ramp(s.mapOf(t)), uRange: [r[0] / u, r[1] / u], uAlpha: t.item.options.opacity ?? 1 });
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }
  gl.enable(gl.DEPTH_TEST); gl.depthMask(true);

  // faces: first their depths alone, which is what hides the edges and the faces behind, even when they let the light through
  const solids = things.filter(t => t.made.faces);
  gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1);
  for (const depths of [true, false]) {
    gl.colorMask(!depths, !depths, !depths, !depths); gl.depthMask(depths);
    for (const t of solids) {
      const own = dress(t.made.faces, t); own.uCol = [...own.uCol.slice(0, 3), own.uCol[3] * look.opacity];
      card.use("faces", { ...all, ...own }); gl.drawArrays(gl.TRIANGLES, 0, t.made.faces.n);
    }
  }
  gl.disable(gl.POLYGON_OFFSET_FILL); gl.depthMask(true);

  // clouds; those that are summed are not drawn. In the plane, discs are surfaces, under the edges, and dots are marks, over them
  const points = (t, more = {}) => {
    const l = t.made.points, own = dress(l, t), next = s.phase > 0 && t.next && t.next !== t.made && t.next.n === t.made.n ? t.next.points : null;
    if (next) card.attribute(1, ...next.buffers[0], 1);
    return { ...all, ...own, uMix: next ? s.phase : 0, uByDepth: +(!flat && look.byDepth && !(own.uPaint & 2)), uCut: +(cut && !entire), ...more };
  };
  const under = t => flat && !!t.made.radii, clouds = when => {
    for (const t of of("cloud")) if (when(t) && !(sums && sums.clouds.includes(t))) { card.use("points", points(t)); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, t.made.n); }
  };
  clouds(under);

  // edges; the hidden ones pale, by a first pass that no depth stops
  for (const t of things.filter(t => t.made.lines)) {
    const l = t.made.lines, own = dress(l, t), width = (t.item.options.width || 1.6) * s.ratio, dash = t.item.options.dashed ? 9 * s.ratio : 0;
    own.uTint = l.contour ? [...s.dark ? s.background.slice(0, 3) : [0, 0, 0], .65] : [0, 0, 0, 0];
    const hidden = l.contour || solids.length ? look.hidden : "removed"; if (hidden === "none" && l.contour) continue;
    gl.depthMask(false);
    if (hidden === "ghost" || hidden === "all") {
      gl.disable(gl.DEPTH_TEST); card.use("edges", { ...all, ...own, uWidth: width, uDash: dash, uAlpha: hidden === "all" ? 1 : .22 }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, l.n); gl.enable(gl.DEPTH_TEST);
    }
    if (hidden !== "all") { card.use("edges", { ...all, ...own, uWidth: width, uDash: dash, uAlpha: 1 }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, l.n); }
    gl.depthMask(true);
  }

  clouds(t => !under(t));

  if (sums) {
    const sliced = { uCut: +cut, uEntire: 0 }, through = +sums.through, into = card.target("sums", true), balls = sums.source === 1 ? [] : sums.clouds, v = sums.volume && sums.volume.made;
    const amp = t => { const d = t.item.options.density, a = typeof d === "string" ? t.made.points.values(d) : [d ?? 1]; card.attribute(6, a || [0], 1, 1); };
    gl.bindFramebuffer(gl.FRAMEBUFFER, into.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE);
    for (const t of balls) { card.use("sum", points(t, { ...sliced, uThrough: through, uPower: t.item.options.power || 1, uGrow: .15, uScale: 1 })); amp(t); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, t.made.n); }
    if (!s.top[sums.key] && s.settled) s.top[sums.key] = v ? (through && v.through || Math.max(...v.range.map(Math.abs))) : largest(w, h);      // ( what is compared to a volume is in its unit )
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.DEPTH_TEST); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const level = v && look.lines && !through ? sums.volume.item.options.levels || [.15 * v.range[1], .6 * v.range[1]] : [], lo = v && [...v.box.lo], hi = v && [...v.box.hi];
    if (v && lo[2] === hi[2]) { lo[2] -= 1; hi[2] += 1; }                   // ( in the plane )
    s.shownTop = (s.options.top || s.top[sums.key] || 1) * 10 ** look.top;
    card.use("shown", { ...all, uThrough: through, uSum: into.colour, uRamp: card.ramp("inferno"), uTop: s.shownTop, uDark: +s.dark, uSource: sums.source, uVolume: v ? v.texture : card.empty ??= card.texture(new Uint8Array(1), "u1", [1, 1, 1]).t, uUnit: v ? v.unit : 0,
      uVolumeLo: lo || [0, 0, 0], uVolumeHi: hi || [1, 1, 1], uLevels: [0, 1, 2, 3].map(k => level[k] ?? 0), uNbLevels: Math.min(4, level.length) });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (look.rims) for (const t of balls) { gl.disable(gl.DEPTH_TEST); card.use("rims", points(t, { ...sliced, uThrough: through, uGrow: .15, uScale: 1 })); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, t.made.n); }
  }

  if (shaded) {
    const from = card.target("picture"), typical = Math.max(0, ...of("cloud").map(t => t.made.typical));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    card.use("relief", { ...all, uPicture: from.colour, uDepths: from.depths, uNear: m.near, uFar: m.far, uRef: box.radius, uRelief: look.relief ? 200 : 0, uStep: 1.5 * s.ratio, uContact: look.contact && !light ? .55 : 0, uSky: light && light.depths, uSkyNb: light ? light.done : 0, uSkyTo: SKY_TO.flat(), uSkyBall: light ? [...light.box.centre, light.box.radius] : [0, 0, 0, 1], uReach: typical ? 5 * typical * look.size : .06 * box.radius });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  gl.disable(gl.SCISSOR_TEST);
  return { all: m.all, sums };
}

// what is summed: the clouds that have a density, the volume, or the first minus the second. null: the balls are drawn as they are
function sumOf(s, cut) {
  const clouds = s.things.filter(t => t.item.kind === "cloud" && t.item.options.density !== undefined), volume = s.things.filter(t => t.item.kind === "volume").at(-1);
  if (!card.canFloat || !clouds.length && !volume) return null;
  let show = s.look.show;
  if (clouds.length && (show === "spheres" || show === "cut" && !cut && !s.flat) && !(s.look.source === "volume" && volume)) return null;
  if (show !== "through" || s.flat) show = cut || s.flat ? "cut" : "through";      // ( a volume has no balls: on the cut, else through )
  const source = !volume ? 0 : !clouds.length || s.look.source === "volume" ? 1 : s.look.source === "cloud" ? 0 : 2;
  return { clouds, volume, source, through: show === "through", key: show + source };
}
function largest(w, h) {                     // of the sums just drawn, but for one pixel out of a hundred: a few hot ones would leave all the rest dark
  const { gl } = card, a = new Float32Array(4 * w * h); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, a);
  const some = []; for (let i = 0, step = 4 * Math.ceil(w * h / 4e5); i < a.length; i += step) if (a[i] > 0) some.push(a[i]);
  some.sort((x, y) => x - y); return some.length ? some[Math.floor(.99 * (some.length - 1))] : 0;
}

// the edges of the box of the scene and those of the cut: [ the ones seen, the ones that the solid left hides ], as paths in a picture of w × h
function boxPaths(camera, all, box, cut, w, h) {
  const { lo, hi } = box, far = cut.side.map((v, k) => v > 0 ? hi[k] : lo[k]), a0 = far.map((v, k) => Math.min(v, cut.at[k])), a1 = far.map((v, k) => Math.max(v, cut.at[k])), eps = 1e-6 * box.radius, segments = [];
  const gone = q => cut.on && q.every((v, k) => v >= a0[k] - eps && v <= a1[k] + eps), real = cut.on && a1.every((v, k) => v - a0[k] > eps && a0[k] < hi[k] && a1[k] > lo[k]);
  for (const [l, u, ofCut] of real ? [[lo, hi, false], [a0, a1, true]] : [[lo, hi, false]]) for (let k = 0; k < 3; k++) for (let c = 0; c < 4; c++) {
    const i = (k + 1) % 3, j = (k + 2) % 3, p = [0, 0, 0], at = t => { const q = p.slice(); q[k] = t; return q; }; p[i] = c & 1 ? u[i] : l[i]; p[j] = c & 2 ? u[j] : l[j];
    if (ofCut) { if (Math.abs(p[i] - far[i]) >= eps || Math.abs(p[j] - far[j]) >= eps) segments.push([at(l[k]), at(u[k])]); continue; }      // ( those that are on the solid left )
    const stops = real && cut.at[k] > lo[k] && cut.at[k] < hi[k] ? [lo[k], cut.at[k], hi[k]] : [lo[k], hi[k]];
    for (let n = 0; n + 1 < stops.length; n++) if (!real || !gone(at((stops[n] + stops[n + 1]) / 2))) segments.push([at(stops[n]), at(stops[n + 1])]);
  }
  const span = (q, d, l, u) => {             // where the half-line from q along d is in a box
    let t0 = eps, t1 = 1e300;
    for (let k = 0; k < 3; k++) {
      if (Math.abs(d[k]) < 1e-12) { if (q[k] <= l[k] + eps || q[k] >= u[k] - eps) return [0, -1]; continue; }
      const x = (l[k] - q[k]) / d[k], y = (u[k] - q[k]) / d[k]; t0 = Math.max(t0, Math.min(x, y)); t1 = Math.min(t1, Math.max(x, y));
    }
    return [t0, t1];
  };
  const eye = camera.eye, front = camera.front, hidden = q => {
    const d = unit(camera.parallel ? front.map(v => -v) : plus(eye, q, -1)), [a, b] = span(q, d, lo, hi); if (!(b - a > 10 * eps)) return false;
    let left = b - a; if (real) { const [x, y] = span(q, d, a0, a1); left -= Math.max(0, Math.min(b, y) - Math.max(a, x)); }
    return left > 10 * eps;
  };
  const on = q => { const z = all[3] * q[0] + all[7] * q[1] + all[11] * q[2] + all[15]; return z > 0 ? `${((all[0] * q[0] + all[4] * q[1] + all[8] * q[2] + all[12]) / z + 1) / 2 * w} ${(1 - (all[1] * q[0] + all[5] * q[1] + all[9] * q[2] + all[13]) / z) / 2 * h}` : null; };
  const paths = ["", ""], end = [null, null];
  for (const [a, b] of segments) for (let i = 0; i < 24; i++) {
    const at = t => plus(a, plus(b, a, -1), t), x = on(at(i / 24)), y = on(at((i + 1) / 24)), k = +hidden(at((i + .5) / 24)); if (!x || !y) continue;
    paths[k] += (end[k] === x ? "L" : "M" + x + "L") + y; end[k] = y;
  }
  return paths;
}
