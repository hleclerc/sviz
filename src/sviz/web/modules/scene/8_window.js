// ── 8. window ────────────────────────────────────────────────────────────────

const CSS = `
.sviz-scene{position:absolute;inset:0;overflow:hidden;border-radius:0 0 8px 8px} .sviz-scene.fixed{position:relative} .sviz-scene canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none;cursor:grab} .sviz-scene canvas:active{cursor:grabbing}
.sviz-names{display:flex;flex-wrap:wrap;gap:2px 12px} .sviz-window .sviz-names button{border:0;padding:0;color:var(--sviz-fg);font-size:13px;display:inline-flex;align-items:center;gap:6px} .sviz-window .sviz-names button[aria-pressed=false]{color:var(--sviz-dim);text-decoration:line-through}
.sviz-dot{width:9px;height:9px;border-radius:50%;flex:none} .sviz-dot.grid{border-radius:2px}
.sviz-window select{font:12px -apple-system,system-ui,sans-serif;color:var(--sviz-fg);background:var(--sviz-panel);border:1px solid var(--sviz-line);border-radius:5px;padding:1px 4px;margin:0;max-width:14em}
.sviz-group{display:inline-flex} .sviz-window .sviz-group button{border-radius:0;margin-left:-1px} .sviz-window .sviz-group button:first-child{border-radius:5px 0 0 5px} .sviz-window .sviz-group button:last-child{border-radius:0 5px 5px 0} .sviz-window .sviz-group button[aria-pressed=true]{position:relative;z-index:1}
.sviz-scales{position:absolute;left:10px;bottom:8px;display:flex;flex-direction:column;gap:5px;font-size:12px;pointer-events:none;font-variant-numeric:tabular-nums} .sviz-scales div{display:flex;align-items:center;gap:7px;width:max-content;padding:2px 6px;margin-left:-6px;border-radius:4px;color:var(--sviz-fg);background:color-mix(in srgb,var(--sviz-bg) 72%,transparent)} .sviz-scales i{width:110px;height:9px;border-radius:2px}
.sviz-panel{position:absolute;right:8px;top:6px;z-index:3;display:none;flex-direction:column;gap:6px;width:270px;max-width:calc(100% - 16px);max-height:calc(100% - 12px);overflow:auto;scrollbar-width:thin;scrollbar-color:var(--sviz-line) transparent;box-sizing:border-box;padding:10px 12px;background:var(--sviz-panel);border:1px solid var(--sviz-line);border-radius:8px;font-size:12px}
.sviz-panel label{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0;color:var(--sviz-fg);font-size:12px} .sviz-panel input[type=range]{width:120px;accent-color:var(--sviz-accent);margin:0} .sviz-panel input[type=checkbox]{accent-color:var(--sviz-accent);margin:0}
.sviz-panel input[type=number]{width:72px;font:12px -apple-system,system-ui,sans-serif;color:var(--sviz-fg);background:var(--sviz-bg);border:1px solid var(--sviz-line);border-radius:5px;padding:1px 4px} .sviz-panel p{margin:4px 0 0;color:var(--sviz-dim)}
.sviz-value{position:absolute;z-index:2;display:none;pointer-events:none;white-space:pre;background:var(--sviz-panel);border:1px solid #3a3a3a;border-radius:6px;padding:4px 8px;color:var(--sviz-fg);font-size:12px;font-variant-numeric:tabular-nums}
`;
let styled = false;
const rigs = new Map();                      // of each window: the point of view and the cut, which several may share
const short = (v, p = 4) => { const a = Math.abs(v); return v === 0 ? "0" : a >= 1e5 || a < 1e-3 ? (+v.toPrecision(p)).toExponential() : String(+v.toPrecision(p)); };

const cutOf = o => ({ on: !!o.cut, at: Array.isArray(o.cut) ? o.cut.slice() : [0, 0, 0], moved: Array.isArray(o.cut), side: [...(o.octant || "+++")].map(c => c === "+" ? 1 : -1) });
function rigOf(w) {
  const o = w.options, rig = typeof o.camera === "number" && rigs.get(o.camera) || { scenes: new Set(), camera: null, dims: 0, axes: [0, 1, -1], slice: [], box: new Box(), key: "", start: typeof o.camera === "object" && o.camera || {}, cut: cutOf(o), waiting: false };
  rigs.set(w.id, rig);
  return rig;
}

export function open(w) {
  const { view, clock } = w, words = WORDS[view.lang], options = { ...w.settings, ...w.options }, rig = rigOf(w), cut = typeof options.camera === "number" && (options.cut !== undefined || options.uncut) ? cutOf(options) : rig.cut, things = [], element = view.element;
  if (!styled) { styled = true; element("style", "", document.head, CSS); }
  if (options.smooth) clock.smooth = true;
  const button = (name, parent, click) => { const b = element("button", "", parent, name); b.type = "button"; b.onclick = click; return b; };
  const select = (parent, choices, value, change) => { const e = element("select", "", parent); for (const [v, name] of choices) element("option", "", e, name).value = v; e.value = value; e.onchange = () => { change(e.value); update(); }; return e; };

  const names = element("div", "sviz-names", w.tools), bar = element("span", "sviz-group", w.tools), bWhole = button(words.whole, w.tools, () => { whole(); rig.refresh(); }), bCut = button(words.cut, w.tools, () => { cut.on = !cut.on; rig.refresh(); });
  const bSet = button("⚙", w.tools, () => { panel.style.display = panel.style.display === "flex" ? "none" : "flex"; fill(); }); bSet.title = words.settings; bSet.setAttribute("aria-label", words.settings);
  const box = element("div", "sviz-scene", w.body), canvas = element("canvas", "", box), scales = element("div", "sviz-scales", box), panel = element("div", "sviz-panel", box), tip = element("div", "sviz-value", box), ink = canvas.getContext("2d");
  const height = options.height || (view.pin.embedded ? 420 : 0); if (height) { box.classList.add("fixed"); box.style.height = height + "px"; }
  canvas.tabIndex = 0; canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", w.box.querySelector(".sviz-title").textContent); canvas.title = "";

  const s = {
    options, things: [], look: { size: 1, dot: 3, opacity: 1, hidden: "ghost", relief: true, contact: true, byDepth: false, show: options.show || "spheres", source: options.source || null, top: 0, lines: true, rims: false, box: true },
    field: null, scale: "here", typed: [0, 1], range: null, ramp: "onDark", top: {}, phase: 0, settled: false, background: [0, 0, 0, 1], dark: true, ratio: 1,
    get camera() { return rig.camera; }, cut, get box() { return rig.box; }, get flat() { return rig.dims < 3; },
    mapOf: t => t.item.options.map || "grey",
    rangeOf(t) { const r = t.item.options.between || (s.scale === "ever" ? everOf(t.item) : t.made.range) || [0, 1]; return !t.item.options.between && s.mapOf(t) === "coolwarm" ? even(r) : r[1] > r[0] ? r : [r[0], r[0] + 1]; },
    again() { last = null; draw(); },
  };
  const even = r => { const a = Math.max(Math.abs(r[0]), Math.abs(r[1])) || 1; return [-a, a]; };
  const everOf = (item, field) => joinRanges(item.states.flatMap(x => partsOf(x).map(p => field ? p.range && p.range[field] : p.range)));

  let last = null, size = "", onScreen = true, chosen = false, fields = [], counted = "", cost = null, fine = 0, held = null, shownPaths = null;
  scenes.add(s); rig.scenes.add({ paint: () => paintNow(), boxes, things });
  rig.refresh = () => { if (rig.waiting) return; rig.waiting = true; requestAnimationFrame(() => { rig.waiting = false; for (const o of rig.scenes) o.paint(); }); };

  // ── what there is: dimensions, box, fields, from what the journal says of every state, without any of their arrays
  function boxes() {
    const b = new Box(), names = new Set(); let dims = 0;
    for (const { item } of things) for (const state of item.states) for (const p of partsOf(state)) {
      const shape = p.position || p.direction || p.values, D = item.kind === "image" ? (item.options.corners ? item.options.corners[0].length : 2) : shape ? shapeOf(shape)[item.kind === "volume" ? "length" : 1] || 0 : 0;
      dims = Math.max(dims, D); for (const f in p.fields || {}) names.add(f);
      if (item.options.unframed) continue;
      if (p.values) b.join(boxOf(item, p, item.kind === "volume")); else if (p.box) b.add(...p.box.map(c => rig.axes.map(a => c[a] ?? 0)));
    }
    return { b, dims, names };
  }
  function count() {
    const key = [...rig.scenes].flatMap(o => o.things).map(({ item }) => `${item.id}:${item.states.length}:${item.states.reduce((n, x) => n + x.added.length, 0)}`).join() + rig.axes;
    if (key === counted) return; counted = key;
    const own = boxes(); fields = [...own.names].sort();
    if (!chosen) { const t = things.find(t => t.item.options.field); s.field = t && fields.includes(t.item.options.field) ? t.item.options.field : null; }
    const all = [...rig.scenes].map(o => o.boxes()), dims = Math.max(...all.map(a => a.dims));
    if (dims !== rig.dims) {
      rig.dims = dims; rig.axes = [0, 1, dims > 2 ? 2 : -1]; rig.slice = new Array(dims).fill(0); rig.camera = null; counted = "";
      return count();
    }
    const b = all.reduce((x, a) => x.join(a.b), new Box()); if (b.empty) b.add([-1, -1, dims > 2 ? -1 : 0], [1, 1, dims > 2 ? 1 : 0]);
    rig.box = b; 
    if (!rig.camera) rig.camera = new Camera(dims < 3, rig.start);
    if (b.key !== rig.key || !rig.camera.box) { rig.key = b.key; if (!rig.camera.touched) whole(); }
  }
  function whole() { if (rig.camera && !rig.box.empty) { rig.camera.size = [canvas.clientWidth || 1, canvas.clientHeight || 1]; rig.camera.fit(rig.box); } }

  // ── what is seen now
  const make = (item, state) => {
    const parts = partsOf(state); if (!parts.length) return null;
    if (item.kind === "image" || item.kind === "volume") return card.keep(state, state.added.length, () => pictureOf(view, item, parts.at(-1)));
    return card.keep(state, `${parts.length}|${rig.axes}` + (item.kind === "cells" ? rig.slice + rig.box.key : ""), () => MAKERS[item.kind](view, item, parts, { axes: rig.axes, slice: rig.slice, flat: s.flat, box: rig.box }));
  };
  const early = state => { for (const p of state ? partsOf(state) : []) for (const v of [...Object.entries(p).filter(([k]) => k !== "fields").map(e => e[1]), p.fields && p.fields[s.field]]) if (v && v.file) view.array(v, true); };
  function look() {
    if (!cut.moved) cut.at = rig.box.centre;
    const seen = []; s.settled = true; s.phase = clock.smooth ? clock.phase : 0;
    for (const t of things) {
      if (t.hidden) continue;
      const state = t.item.state(clock.now); if (!state) { t.shown = null; continue; }
      let made = make(t.item, state); if (made) t.shown = state; else { s.settled = false; made = card.still(t.shown); }
      if (!made) continue;
      const after = clock.playing >= 0 && clock.next && t.item.state(clock.next); if (after && after !== state) early(after);
      const asked = made.parts ? [made.colours(), s.field ? made.values(s.field) : 0, typeof t.item.options.density === "string" ? made.values(t.item.options.density) : 0] : [], late = asked.filter(a => a === null).length; if (late) s.settled = false;
      const next = s.phase > 0 && after && after !== state ? make(t.item, after) : null;
      seen.push({ item: t.item, made, next, late, colour: [...t.colour.slice(0, 3), t.colour[3] * (t.item.options.opacity ?? 1)] });
    }
    return seen;
  }

  // called for anything that changed in the page: nothing is drawn again unless it is seen here
  function draw() {
    if (!card) try { card = new Card(); } catch (e) { box.textContent = words.old; return; }
    count(); card.turn++;
    const seen = look(), now = [canvas.clientWidth, canvas.clientHeight, devicePixelRatio].join(), same = last && size === now && last.length === seen.length && seen.every((t, i) => t.made === last[i].made && t.next === last[i].next && t.late === last[i].late) && !s.phase && s.settled === s.wasSettled;
    s.things = seen; s.wasSettled = s.settled; if (same) return;
    if (size !== now) { size = now; if (!rig.camera.touched) whole(); }
    last = seen; cost = null; paintNow(); card.clean();
  }
  function paintNow(scale = fine ? coarse() : 1) {
    if (!onScreen || !canvas.clientWidth || !card || !rig.camera) { last = null; return; }
    const full = [canvas.clientWidth, canvas.clientHeight].map(v => Math.max(1, Math.round(v * devicePixelRatio))), [W, H] = full.map(v => Math.max(1, Math.round(v * scale)));
    if (canvas.width !== full[0] || canvas.height !== full[1]) { canvas.width = full[0]; canvas.height = full[1]; }
    rig.camera.size = [canvas.clientWidth, canvas.clientHeight]; rig.camera.aim = (x, y) => pick(x, y)?.p;
    s.background = colourOf(options.background || "var(--sviz-bg)", box); s.dark = s.background[0] + s.background[1] + s.background[2] < 1.5; s.ratio = devicePixelRatio * scale;
    const seen = s.things.map(t => s.field && t.made.range && t.made.parts ? t.made.range(s.field) : null), ever = s.field && joinRanges(things.map(t => everOf(t.item, s.field))), both = ever && ever[0] < 0 && ever[1] > 0;
    s.ramp = both ? "coolwarm" : s.dark ? "onDark" : "onLight"; s.range = s.scale === "typed" ? s.typed : s.scale === "ever" ? ever : joinRanges(seen); if (s.range && s.scale !== "typed" && both) s.range = even(s.range); if (s.range && !(s.range[1] > s.range[0])) s.range = [s.range[0], s.range[0] + 1];
    card.room(W, H); const { all, sums } = paint(s, W, H);
    ink.imageSmoothingEnabled = scale < 1; ink.drawImage(card.canvas, 0, card.canvas.height - H, W, H, 0, 0, full[0], full[1]);
    if (!s.flat && sums && s.look.box) {
      const [seenEdges, hiddenEdges] = boxPaths(rig.camera, all, rig.box, cut, full[0], full[1]); ink.strokeStyle = s.dark ? "#aaa" : "#555"; ink.lineWidth = devicePixelRatio;
      ink.globalAlpha = .9; ink.setLineDash([]); ink.stroke(new Path2D(seenEdges)); ink.globalAlpha = .45; ink.setLineDash([4 * devicePixelRatio, 4 * devicePixelRatio]); ink.stroke(new Path2D(hiddenEdges)); ink.globalAlpha = 1; ink.setLineDash([]);
    }
    sync(sums); box.dataset.drawn = +(box.dataset.drawn || 0) + 1; box.dataset.settled = s.settled;
  }

  // while it moves, fewer pixels when a whole picture is slow here: its cost is measured on the machine that shows the page
  const coarse = () => { const k = Math.max(.25, Math.sqrt(14 / Math.max(cost, 1e-3))); return k < .85 ? k : 1; };
  function moved() {
    if (cost === null && card) { const t = performance.now(); paintNow(1); card.gl.bindFramebuffer(card.gl.FRAMEBUFFER, null); card.gl.readPixels(0, 0, 1, 1, card.gl.RGBA, card.gl.UNSIGNED_BYTE, new Uint8Array(4)); cost = performance.now() - t; }
    clearTimeout(fine); fine = setTimeout(() => { fine = 0; rig.refresh(); }, 220); rig.refresh(); tip.style.display = "none";
  }
  const update = () => { s.top = s.look.source + s.look.show === s.shownKey ? s.top : {}; s.shownKey = s.look.source + s.look.show; paintNow(); fill(); };

  // ── what is under a pixel: the faces first, exactly, then the edges and the points near enough: { p, t, element }
  function pick(x, y, near = 18) {
    const { o, d } = rig.camera.ray(x, y), gone = p => !s.flat && cut.on && p.every((v, k) => (v - cut.at[k]) * cut.side[k] > 0); let best = Infinity, found = null;
    const take = (far, t, element) => { best = far; found = { p: plus(o, d, far), t, element }; };
    for (const t of s.things) if (t.made.faces) {
      const l = t.made.faces, p = l.p;
      for (let i = 0; i < p.length; i += 9) {
        const ax = p[i], ay = p[i + 1], az = p[i + 2], ux = p[i + 3] - ax, uy = p[i + 4] - ay, uz = p[i + 5] - az, vx = p[i + 6] - ax, vy = p[i + 7] - ay, vz = p[i + 8] - az, hx = d[1] * vz - d[2] * vy, hy = d[2] * vx - d[0] * vz, hz = d[0] * vy - d[1] * vx, det = ux * hx + uy * hy + uz * hz;
        if (det === 0) continue;
        const wx = o[0] - ax, wy = o[1] - ay, wz = o[2] - az, u = (wx * hx + wy * hy + wz * hz) / det; if (u < 0 || u > 1) continue;
        const qx = wy * uz - wz * uy, qy = wz * ux - wx * uz, qz = wx * uy - wy * ux, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (v < 0 || u + v > 1) continue;
        const far = (vx * qx + vy * qy + vz * qz) / det; if (far > 0 && far < best && !gone(plus(o, d, far))) take(far, t, l.of[i / 3]);
      }
    }
    for (const t of s.things) if (t.item.kind === "image" && !s.flat) {
      const { o: c, axes: [i, j, k], box: b } = t.made, far = (c[k] - o[k]) / d[k], q = plus(o, d, far); if (far > 0 && far < best && q[i] >= b.lo[i] && q[i] <= b.hi[i] && q[j] >= b.lo[j] && q[j] <= b.hi[j] && !gone(q)) take(far, t, -1);
    }
    for (const t of s.things) if (t.made.points) {
      const p = t.made.positions, r = t.made.radii;
      for (let i = 0; i < t.made.n; i++) {
        const ax = p[3 * i] - o[0], ay = p[3 * i + 1] - o[1], az = p[3 * i + 2] - o[2], b = ax * d[0] + ay * d[1] + az * d[2], R = r ? r[i] * s.look.size : 0, off = Math.sqrt(Math.max(0, ax * ax + ay * ay + az * az - b * b)), far = off < R && !s.flat ? b - Math.sqrt(R * R - off * off) : b;
        if (far > 0 && (far < best || s.flat && off < best2(far)) && off < R + near * rig.camera.pixel(b) && !gone([p[3 * i], p[3 * i + 1], p[3 * i + 2]])) { take(far, t, i); found.off = off; }
      }
    }
    function best2(far) { return found && found.off !== undefined ? found.off : far <= best ? Infinity : 0; }      // ( in the plane all are as far: the nearest to the pointer )
    if (!found) for (const t of s.things) if (t.made.lines) {
      const { a, b, of } = t.made.lines;
      for (let i = 0; i < a.length; i += 3) {
        const v = [b[i] - a[i], b[i + 1] - a[i + 1], b[i + 2] - a[i + 2]], q = [o[0] - a[i], o[1] - a[i + 1], o[2] - a[i + 2]], bb = dot(d, v), cc = dot(v, v), den = cc - bb * bb, k = Math.max(0, Math.min(1, Math.abs(den) < 1e-12 * cc ? 0 : (dot(v, q) - bb * dot(d, q)) / den)), p = [a[i] + k * v[0], a[i + 1] + k * v[1], a[i + 2] + k * v[2]], far = dot(plus(p, o, -1), d);
        if (far > 0 && far < best && Math.hypot(...plus(p, plus(o, d, far), -1)) < near * rig.camera.pixel(far)) take(far, t, of ? of[i / 3] : i / 3);
      }
    }
    return found;
  }

  // the value at the pointer, once it rests
  let resting = 0;
  function say(x, y) {
    const lines = []; let hit = pick(x, y, 4);
    if (s.flat && (!hit || hit.element < 0)) {
      const p = rig.camera.pointAt(x, y, rig.camera.far), t = s.things.filter(t => t.item.kind === "image" && p[0] >= t.made.box.lo[0] && p[0] < t.made.box.hi[0] && p[1] >= t.made.box.lo[1] && p[1] < t.made.box.hi[1]).at(-1); hit = t ? { p, t, element: -1 } : null;
    }
    if (!hit) { tip.style.display = "none"; return; }
    const { t, element: e, p } = hit, where = q => "( " + q.slice(0, s.flat ? 2 : 3).map(v => short(v)).join(" , ") + " )";
    if (e < 0) {                             // an image
      const { axes: [i, j], box: b, shape } = t.made, at = [i, j].map((k, n) => Math.min(shape[n] - 1, Math.floor((p[k] - b.lo[k]) / (b.hi[k] - b.lo[k]) * shape[n])));
      lines.push(t.made.rgb ? where(p) : `${short(t.made.value(...at), 3)}   ${words.at} ${where(p)}`);
    } else {
      lines.push(`${t.item.name || t.item.kind} ${e}` + (t.made.positions ? `   ${words.at} ${where([...t.made.positions.subarray(3 * e, 3 * e + 3)])}` : ""));
      for (const f of fields) { const v = t.made.read && t.made.read.get(f); if (v && v[e] > NONE) lines.push(`${f} ${short(v[e])}`); }
      if (t.made.radii) lines.push(`r ${short(t.made.radii[e])}`);
    }
    tip.textContent = lines.join("\n"); tip.style.display = "block";
    tip.style.left = Math.max(0, x + 14 + tip.offsetWidth > box.clientWidth ? x - 14 - tip.offsetWidth : x + 14) + "px"; tip.style.top = Math.max(0, Math.min(box.clientHeight - tip.offsetHeight, y + 12)) + "px";
  }

  // ── the gestures
  const at = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, fingers = new Map();
  canvas.addEventListener("contextmenu", e => e.preventDefault());
  canvas.addEventListener("pointerdown", e => {
    if (!rig.camera) return; canvas.setPointerCapture(e.pointerId); canvas.focus({ preventScroll: true }); const [x, y] = at(e); fingers.set(e.pointerId, [x, y]); rig.camera.stale = true; clearTimeout(resting);
    const move = s.flat || e.shiftKey || e.button === 1 || e.button === 2;
    if (fingers.size === 2) { const [a, b] = [...fingers.values()], c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; held = { two: true, apart: Math.hypot(a[0] - b[0], a[1] - b[1]), x: c[0], y: c[1], depth: rig.camera.depthAt(...c) }; }
    else held = { move, x, y, depth: move ? rig.camera.depthAt(x, y) : 0 };                                   // ( that of the point held, for the whole gesture )
  });
  canvas.addEventListener("pointermove", e => {
    const [x, y] = at(e); if (!rig.camera) return;
    if (!held) { clearTimeout(resting); tip.style.display = "none"; resting = setTimeout(say, 80, x, y); return; }
    if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, [x, y]);
    if (held.two) {
      const [a, b] = [...fingers.values()]; if (!b) return; const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], apart = Math.hypot(a[0] - b[0], a[1] - b[1]);
      held.depth *= rig.camera.closer(held.apart / Math.max(apart, 1), ...c, held.depth); rig.camera.move(c[0] - held.x, c[1] - held.y, held.depth); Object.assign(held, { apart, x: c[0], y: c[1] });
    } else { if (held.move) rig.camera.move(x - held.x, y - held.y, held.depth); else rig.camera.orbit(x - held.x, y - held.y); held.x = x; held.y = y; }
    moved();
  });
  for (const kind of ["pointerup", "pointercancel"]) canvas.addEventListener(kind, e => { fingers.delete(e.pointerId); held = null; });
  canvas.addEventListener("pointerleave", () => { clearTimeout(resting); tip.style.display = "none"; if (view.pin.embedded && !held) canvas.blur(); });
  canvas.addEventListener("dblclick", () => { whole(); rig.refresh(); });
  let aimed = { x: 1e9, y: 1e9, time: -1e9, depth: 1 };
  canvas.addEventListener("wheel", e => {    // in the page of someone else, the wheel is for the page, until one clicks here
    if (!rig.camera || (!e.ctrlKey && !e.metaKey && view.pin.embedded && document.activeElement !== canvas)) return;
    e.preventDefault(); const [x, y] = at(e);
    if (Math.hypot(x - aimed.x, y - aimed.y) > 8 || e.timeStamp - aimed.time > 250) aimed.depth = rig.camera.depthAt(x, y); Object.assign(aimed, { x, y, time: e.timeStamp });
    if (e.ctrlKey || e.metaKey) aimed.depth *= rig.camera.closer(Math.exp(e.deltaY * .01), x, y, aimed.depth); else rig.camera.move(-e.deltaX, -e.deltaY, aimed.depth);
    moved();
  }, { passive: false });
  canvas.addEventListener("keydown", e => {
    const c = rig.camera, k = e.shiftKey ? 40 : 12, [X, Y] = [canvas.clientWidth / 2, canvas.clientHeight / 2]; if (!c || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = { ArrowLeft: () => c.orbit(-k, 0), ArrowRight: () => c.orbit(k, 0), ArrowUp: () => c.orbit(0, -k), ArrowDown: () => c.orbit(0, k), "+": () => c.closer(1 / 1.2, X, Y), "=": () => c.closer(1 / 1.2, X, Y), "-": () => c.closer(1.2, X, Y), 0: whole, x: () => bCut.click(), o: () => { if (!s.flat) c.parallel = !c.parallel; },
      "[": () => { s.look.size /= 1.15; }, "]": () => { s.look.size *= 1.15; }, " ": () => clock.toggle && clock.toggle() }[e.key];
    if (key) { e.preventDefault(); key(); moved(); }
  });

  // ── the tools
  const group = (parent, choices, value, change) => { for (const [v, name] of choices) { const b = button(name, parent, () => { change(v); update(); }); b.setAttribute("aria-pressed", v === value); b.dataset.value = v; } };
  let built = "", colourBy = null, sourceOf = null;
  function sync(sums) {
    const clouds = things.some(t => t.item.kind === "cloud" && t.item.options.density !== undefined), volume = things.some(t => t.item.kind === "volume"), key = [s.flat, clouds, volume, fields, s.look.show, s.look.source, s.field, !!sums, s.things.length].join("|");
    bCut.style.display = s.flat ? "none" : ""; bCut.setAttribute("aria-pressed", cut.on); bWhole.style.display = rig.camera.touched ? "" : "none";
    if (key !== built) {
      built = key; bar.textContent = ""; if (colourBy) colourBy.remove(); if (sourceOf) sourceOf.remove(); colourBy = sourceOf = null;
      if (clouds || volume && !s.flat) group(bar, [clouds && ["spheres", words.spheres], ["cut", s.flat ? words.sum : words.onCut], !s.flat && ["through", words.through]].filter(Boolean), s.look.show, v => { s.look.show = v; if (v === "cut" && !s.flat) cut.on = true; });
      if (clouds && volume) { sourceOf = select(null, [["cloud", words.cloud], ["volume", words.volume], ["difference", words.difference]], s.look.source || "difference", v => { s.look.source = v; }); bWhole.before(sourceOf); }
      if (fields.length && !(sums && s.things.every(t => !t.made.parts || sums.clouds.includes(t)))) { colourBy = select(null, [["", words.own], ...fields.map(f => ["=" + f, f])], s.field ? "=" + s.field : "", v => { chosen = true; s.field = v.slice(1) || null; }); colourBy.setAttribute("aria-label", words.colour); bWhole.before(colourBy); }
    }
    const rows = []; if (s.field && s.range && !(sums && sums.clouds.length)) rows.push([s.ramp, s.range, s.field]);
    for (const t of s.things) if (t.item.kind === "image" && !t.made.rgb) rows.push([s.mapOf(t), s.rangeOf(t), t.item.name]);
    if (sums) rows.push(sums.source === 2 ? ["linear-gradient(90deg,#5999ff,transparent,#ff664d)", [-s.shownTop, s.shownTop], words.difference] : ["inferno", [0, s.shownTop], ""]);
    const text = JSON.stringify(rows); if (text === scales.dataset.said) return; scales.dataset.said = text; scales.textContent = "";
    for (const [map, [lo, hi], name] of rows) { const r = element("div", "", scales); element("span", "", r, short(lo, 3)); element("i", "", r).style.background = RAMPS[map] ? rampStyle(map) : map; element("span", "", r, short(hi, 3)); if (name) view.write(element("span", "", r), name); }
  }
  function fill() {                          // the panel of the settings: what has a meaning for what is there
    if (panel.style.display !== "flex" || !rig.camera) return;
    const { look } = s, has = f => things.some(f), row = name => element("label", "", panel, name), check = (name, on, change) => { const i = element("input", "", row(name)); i.type = "checkbox"; i.checked = on; i.onchange = () => { change(i.checked); paintNow(); rig.refresh(); }; };
    const range = (name, lo, hi, value, change) => { const i = element("input", "", row(name)); Object.assign(i, { type: "range", min: lo, max: hi, step: "any" }); i.value = value; i.oninput = () => { change(+i.value); moved(); }; return i; };
    panel.textContent = "";
    if (has(t => t.item.kind === "cloud")) range(words.size, -1.5, 1.5, Math.log10(look.size), v => { look.size = 10 ** v; });
    if (has(t => t.item.kind === "faces" || t.item.kind === "cells")) { range(words.opacity, .05, 1, look.opacity, v => { look.opacity = v; }); select(row(words.hidden), [["ghost", words.ghost], ["removed", words.removed], ["all", words.all], ["none", words.none]], look.hidden, v => { look.hidden = v; }); }
    if (fields.length || has(t => t.item.kind === "image")) {
      select(row(words.scale), [["here", words.here], ["ever", words.ever], ...(s.field ? [["typed", words.typed]] : [])], s.scale, v => { if (v === "typed") s.typed = [...(s.range || [0, 1])]; s.scale = v; });
      if (s.field && s.scale === "typed") { const r = row(""); s.typed.forEach((v, k) => { const i = element("input", "", r); i.type = "number"; i.step = "any"; i.value = +v.toPrecision(4); i.onchange = () => { if (i.value !== "") { s.typed[k] = +i.value; paintNow(); } }; }); }
    }
    if (!s.flat) {
      if (has(t => t.item.kind === "cloud")) check(words.depth, look.byDepth, v => { look.byDepth = v; });
      check(words.relief, look.relief, v => { look.relief = v; }); check(words.contact, look.contact, v => { look.contact = v; }); check(words.flat, rig.camera.parallel, v => { rig.camera.parallel = v; });
      if (cut.on) "xyz".split("").forEach((name, k) => {
        const r = range("", rig.box.lo[k], rig.box.hi[k], cut.at[k], v => { cut.at[k] = v; cut.moved = true; }), b = button("", r.parentNode, () => { cut.side[k] *= -1; rig.refresh(); fill(); }); b.textContent = `${name} ${cut.side[k] > 0 ? ">" : "<"}`; r.before(b);
      });
    }
    const balls = has(t => t.item.options.density !== undefined), volume = has(t => t.item.kind === "volume");
    if (balls || volume) { range(words.top, -2, 2, look.top, v => { look.top = v; }); if (balls) check(words.rims, look.rims, v => { look.rims = v; }); if (volume) check(words.lines, look.lines, v => { look.lines = v; }); if (!s.flat) check(words.box, look.box, v => { look.box = v; }); }
    if (rig.dims > 3) {                      // three directions seen, the others cut somewhere
      const all = Array.from({ length: rig.dims }, (_, k) => [k, "x" + k]), r = row(words.axes), change = () => { counted = ""; for (const o of scenes) o.again(); }, seen = [0, 1, 2].map(k => select(r, all, rig.axes[k], v => { const other = rig.axes.indexOf(+v); if (other >= 0) rig.axes[other] = rig.axes[k]; rig.axes[k] = +v; rig.camera.touched = false; rig.key = ""; change(); }));
      for (const [k, name] of all) if (!rig.axes.includes(k)) { const lohi = extentAlong(k); range(name, ...lohi, rig.slice[k] || 0, v => { rig.slice[k] = v; last = null; view.redraw(); }); }
    }
    button(words.save, panel, () => canvas.toBlob(b => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `${canvas.getAttribute("aria-label") || "scene"}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); }));
    element("p", "", panel, words.help);
  }
  const extentAlong = k => { let lo = Infinity, hi = -Infinity; for (const o of rig.scenes) for (const { item } of o.things) for (const x of item.states) for (const p of partsOf(x)) if (p.box && p.box[0][k] !== undefined) { lo = Math.min(lo, p.box[0][k]); hi = Math.max(hi, p.box[1][k]); } return lo < hi ? [lo, hi] : [-1, 1]; };

  new ResizeObserver(() => view.redraw()).observe(canvas);
  new IntersectionObserver(seen => { const now = seen.at(-1).isIntersecting; if (now && !onScreen) last = null; onScreen = now; if (now) view.redraw(); }, { rootMargin: "200px" }).observe(canvas);
  return {
    item(item) {
      const grid = item.kind === "image" || item.kind === "volume", k = things.filter(t => !t.grid).length, css = item.options.color || (grid ? "var(--sviz-dim)" : `var(--sviz-${(item.hue ??= k) % 8 + 1})`), t = { item, grid, hidden: false, shown: null, colour: colourOf(css, box) };
      things.push(t); if (!item.name) return;
      const b = button("", names, () => { t.hidden = !t.hidden; b.setAttribute("aria-pressed", !t.hidden); last = null; view.redraw(); }); b.setAttribute("aria-pressed", true); element("i", "sviz-dot" + (grid ? " grid" : ""), b).style.background = grid ? rampStyle(item.options.map || "grey") : css; view.write(element("span", "", b), item.name);
    },
    draw,
  };
}

export const inside = { Box, Camera, half, toHalf, polygon, polyhedron };      // for the tests
