// ── 9. window ────────────────────────────────────────────────────────────────

const CSS = `
.sviz-scene{position:absolute;inset:0;overflow:hidden;border-radius:8px} .sviz-scene.fixed{position:relative} .sviz-scene canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none;cursor:grab} [data-sviz-nav=false] .sviz-window:not(.large) .sviz-scene canvas{touch-action:auto} .sviz-scene canvas:active{cursor:grabbing}
.sviz-names{display:flex;flex-wrap:wrap;gap:3px 12px} .sviz-window .sviz-names button{border:0;padding:0;color:var(--sviz-fg);font-size:12px;display:inline-flex;align-items:center;gap:6px} .sviz-window .sviz-names button[aria-pressed=false]{color:var(--sviz-dim);text-decoration:line-through}
.sviz-dot{width:9px;height:9px;border-radius:50%;flex:none} .sviz-dot.grid{border-radius:2px}
.sviz-scales{position:absolute;inset:8px;pointer-events:none;font-size:12px;font-variant-numeric:tabular-nums} .sviz-stack{display:flex;flex-wrap:wrap;gap:3px 6px;min-width:0;font-size:12px;font-variant-numeric:tabular-nums} .sviz-window.over .sviz-stack{pointer-events:none} .sviz-stack:empty{display:none}
.sviz-scale{display:flex;align-items:center;gap:7px;width:max-content;max-width:100%;box-sizing:border-box;padding:2px 7px;border-radius:5px;color:var(--sviz-fg);background:color-mix(in srgb,var(--sviz-bg) 70%,transparent);pointer-events:auto;cursor:pointer;user-select:none;-webkit-user-select:none} .sviz-scale:hover,.sviz-scale:focus-visible{outline:1px solid var(--sviz-dim)}
.sviz-scale.placed{position:absolute} .sviz-scale i{width:84px;height:9px;border-radius:2px;flex:none}
.sviz-value{position:absolute;z-index:2;display:none;pointer-events:none;white-space:pre;background:var(--sviz-panel);border:1px solid var(--sviz-edge);border-radius:6px;padding:4px 8px;color:var(--sviz-fg);font-size:12px;font-variant-numeric:tabular-nums}
`;
let styled = false;
const rigs = new Map();                      // of each window: the point of view and the cut, which several may share
const short = (v, p = 4) => { const a = Math.abs(v); return v === 0 ? "0" : a >= 1e5 || a < 1e-3 ? (+v.toPrecision(p)).toExponential() : String(+v.toPrecision(p)); };

const cutOf = o => ({ on: !!o.cut, entire: !!o.entire, at: Array.isArray(o.cut) ? o.cut.slice() : [0, 0, 0], moved: Array.isArray(o.cut), side: [...(o.octant || "+++")].map(c => c === "+" ? 1 : -1) });
function rigOf(w) {
  const o = w.options, rig = typeof o.camera === "number" && rigs.get(o.camera) || { scenes: new Set(), camera: null, dims: 0, axes: [0, 1, -1], slice: [], box: new Box(), key: "", start: typeof o.camera === "object" && o.camera || {}, cut: cutOf(o), waiting: false };
  rigs.set(w.id, rig);
  return rig;
}

export function open(w) {
  const { view, clock } = w, words = WORDS[view.lang], options = { ...w.settings, ...w.options }, rig = rigOf(w), cut = typeof options.camera === "number" && (options.cut !== undefined || options.uncut) ? cutOf(options) : rig.cut, things = [], element = view.element;
  if (!styled) { styled = true; element("style", "", document.head, CSS); }
  if (options.smooth) clock.smooth = true;
  const nav = w.nav; w.box.classList.add("over");
  const box = element("div", "sviz-scene", w.body), canvas = element("canvas", "", box), scales = element("div", "sviz-scales", box), stack = element("div", "sviz-stack", w.tools), tip = element("div", "sviz-value", box), ink = canvas.getContext("2d");
  const height = options.height || (view.pin.embedded ? 420 : 0); if (height) { box.classList.add("fixed"); box.style.height = height + "px"; }
  canvas.tabIndex = 0; canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", w.name || "scene"); canvas.title = "";

  const s = {
    options, things: [], look: { size: 1, dot: 3, least: 1.25, opacity: options.opacity ?? 1, hidden: "ghost", relief: true, contact: true, occlusion: !!options.occlusion, byDepth: !!options.by_depth, show: options.show || "spheres", map: options.map || "", source: options.source || null, top: 0, lines: true, rims: !!options.rims, box: true, axes: !!options.axes },
    field: null, scale: options.between ? "typed" : "here", typed: [...(options.between || [0, 1])], range: null, ramp: "onDark", top: {}, phase: 0, settled: false, background: [0, 0, 0, 1], dark: true, ratio: 1,
    get camera() { return rig.camera; }, cut, get box() { return rig.box; }, get flat() { return rig.dims < 3; },
    maps: new Map(), mapOf: t => s.maps.get(t.item.id) || t.item.options.map || "grey",
    rangeOf(t) { const r = t.item.options.between || (s.scale === "ever" ? everOf(t.item) : t.made.range) || [0, 1]; return !t.item.options.between && s.mapOf(t) === "coolwarm" ? even(r) : r[1] > r[0] ? r : [r[0], r[0] + 1]; },
    again() { last = null; draw(); }, fully: false, later: () => rig.refresh(),      // ( a picture to save waits for nothing that comes little by little )
  };
  const even = r => { const a = Math.max(Math.abs(r[0]), Math.abs(r[1])) || 1; return [-a, a]; };
  const everOf = (item, field) => joinRanges(item.states.flatMap(x => partsOf(x).map(p => field ? p.range && p.range[field] : p.range)));

  let last = null, size = "", onScreen = true, chosen = false, fields = [], counted = "", cost = null, fine = 0, held = null, shownPaths = null;
  scenes.add(s); rig.scenes.add({ paint: () => paintNow(), boxes, things, axes: () => s.look.axes });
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
    if (!chosen && options.field !== undefined) { chosen = !options.field || fields.includes(options.field); s.field = chosen && options.field || null; }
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
  function whole() { if (rig.camera && !rig.box.empty) { rig.camera.size = [canvas.clientWidth || 1, canvas.clientHeight || 1]; rig.camera.room = [...rig.scenes].some(o => o.axes()) ? ROOMY : 0; rig.camera.fit(rig.box); } }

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
      if (t.hidden) continue; if (t.theme !== view.theme) { t.theme = view.theme; t.colour = colourOf(t.css, box); }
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
    const seen = look(), now = [canvas.clientWidth, canvas.clientHeight, devicePixelRatio, view.theme].join(), same = last && size === now && last.length === seen.length && seen.every((t, i) => t.made === last[i].made && t.next === last[i].next && t.late === last[i].late) && !s.phase && s.settled === s.wasSettled;
    s.things = seen; s.wasSettled = s.settled; if (same) return;
    if (size !== now) { size = now; if (!rig.camera.touched) whole(); }
    last = seen; cost = null; paintNow(); card.clean();
  }
  // the picture, `W` × `H` pixels of the card, put on `to` with the edges of the box
  function render(W, H, to) {
    const { width, height } = to.canvas; card.room(W, H); s.axes = s.look.axes ? axesOf(rig.camera, rig.box, named(), canvas.clientWidth, canvas.clientHeight) : null; const { all, sums } = paint(s, W, H), k = width / canvas.clientWidth;
    to.imageSmoothingEnabled = W !== width; to.drawImage(card.canvas, 0, card.canvas.height - H, W, H, 0, 0, width, height);
    if (!s.flat && sums && s.look.box) {
      const [seenEdges, hiddenEdges] = boxPaths(rig.camera, all, rig.box, cut, width, height); to.strokeStyle = s.dark ? "#aaa" : "#555"; to.lineWidth = k;
      to.globalAlpha = .9; to.setLineDash([]); to.stroke(new Path2D(seenEdges)); to.globalAlpha = .45; to.setLineDash([4 * k, 4 * k]); to.stroke(new Path2D(hiddenEdges)); to.globalAlpha = 1; to.setLineDash([]);
    }
    if (s.axes) writeAxes(to, s.axes, k, s.dark, s.background);
    return sums;
  }
  // the names of the three directions seen: those given, else x, y, z, which say nothing in the plane
  const named = () => rig.axes.map(a => a < 0 ? "" : Array.isArray(options.axes) ? options.axes[a] || "" : s.flat ? "" : rig.dims > 3 ? "x" + a : "xyz"[a]);
  function paintNow(scale = fine ? coarse() : 1) {
    if (!onScreen || !canvas.clientWidth || !card || !rig.camera) { last = null; return; }
    const full = [canvas.clientWidth, canvas.clientHeight].map(v => Math.max(1, Math.round(v * devicePixelRatio))), [W, H] = full.map(v => Math.max(1, Math.round(v * scale)));
    if (canvas.width !== full[0] || canvas.height !== full[1]) { canvas.width = full[0]; canvas.height = full[1]; }
    rig.camera.size = [canvas.clientWidth, canvas.clientHeight]; rig.camera.aim = (x, y) => pick(x, y)?.p;
    s.background = colourOf(options.background || "var(--sviz-bg)", box); s.dark = s.background[0] + s.background[1] + s.background[2] < 1.5; s.ratio = devicePixelRatio * scale;
    const seen = s.things.map(t => s.field && t.made.range && t.made.parts ? t.made.range(s.field) : null), ever = s.field && joinRanges(things.map(t => everOf(t.item, s.field))), both = ever && ever[0] < 0 && ever[1] > 0;
    s.ramp = s.look.map ? s.look.map : both ? "coolwarm" : s.dark ? "onDark" : "onLight"; s.range = s.scale === "typed" ? s.typed : s.scale === "ever" ? ever : joinRanges(seen); if (s.range && s.scale !== "typed" && s.ramp === "coolwarm" && both) s.range = even(s.range); if (s.range && !(s.range[1] > s.range[0])) { const v = s.range[0], e = Math.abs(v) / 2 || .5; s.range = [v - e, v + e]; }      // ( one value: the middle colour )
    const sums = render(W, H, ink);
    sync(sums); box.dataset.drawn = +(box.dataset.drawn || 0) + 1; box.dataset.settled = s.settled;
  }

  // while it moves, fewer pixels when a whole picture is slow here: its cost is measured on the machine that shows the page
  const coarse = () => { const k = Math.max(.25, Math.sqrt(14 / Math.max(cost, 1e-3))); return k < .85 ? k : 1; };
  function moved() {
    if (cost === null && card) { const t = performance.now(); paintNow(1); card.gl.bindFramebuffer(card.gl.FRAMEBUFFER, null); card.gl.readPixels(0, 0, 1, 1, card.gl.RGBA, card.gl.UNSIGNED_BYTE, new Uint8Array(4)); cost = performance.now() - t; }
    clearTimeout(fine); fine = setTimeout(() => { fine = 0; rig.refresh(); }, 220); rig.refresh(); tip.style.display = "none";
  }
  // the same picture, `scale` pixels for each of the page, with its scales of colours
  function picture({ scale: k = 1 } = {}) {
    const out = document.createElement("canvas"), to = out.getContext("2d"), { width: w0, height: h0 } = card.canvas, most = card.gl.getParameter(card.gl.MAX_RENDERBUFFER_SIZE), W = Math.round(canvas.clientWidth * k), H = Math.round(canvas.clientHeight * k);
    if (Math.max(W, H) > most) throw new Error(`${W} × ${H} pixels: this card draws ${most} in a direction`);
    const seen = onScreen; onScreen = true; paintNow(1); out.width = W; out.height = H; s.ratio = k;
    s.fully = true; try { render(W, H, to); } finally { s.fully = false; if (W > w0 || H > h0) { card.canvas.width = w0; card.canvas.height = h0; } onScreen = seen; last = null; }
    to.scale(k, k); to.font = "12px Helvetica, Arial, sans-serif"; to.textBaseline = "middle"; const from = box.getBoundingClientRect(), [fg, bg] = ["--sviz-fg", "--sviz-bg"].map(n => getComputedStyle(box).getPropertyValue(n).trim());
    for (const e of [...stack.children, ...scales.children]) {
      const b = e.getBoundingClientRect(), [x, y] = [b.left - from.left, b.top - from.top]; to.globalAlpha = .7; to.fillStyle = bg; to.beginPath(); to.roundRect(x, y, b.width, b.height, 5); to.fill(); to.globalAlpha = 1;
      for (const c of e.children) {
        const q = c.getBoundingClientRect(), [u, v] = [q.left - from.left, q.top - from.top];
        if (c.tagName === "I") { const g = to.createLinearGradient(u, 0, u + q.width, 0), stops = RAMPS[e.row[0]] ? RAMPS[e.row[0]].map(c => `rgb(${c.map(v => Math.round(255 * v)).join()})`) : ["#5999ff", "#0000", "#ff664d"]; stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); to.fillStyle = g; to.fillRect(u, v, q.width, q.height); }
        else { to.fillStyle = fg; to.fillText(c.textContent.replace(/\\\(|\\\)/g, ""), u, v + q.height / 2); }
      }
    }
    view.redraw(); return out;
  }
  const update = () => { s.top = s.look.source + s.look.show === s.shownKey ? s.top : {}; s.shownKey = s.look.source + s.look.show; paintNow(); };

  // ── what is under a pixel: the faces first, exactly, then the edges and the points near enough: { p, t, element }
  function pick(x, y, near = 18) {
    const { o, d } = rig.camera.ray(x, y), gone = p => !s.flat && cut.on && p.every((v, k) => (v - cut.at[k]) * cut.side[k] > 0); let best = Infinity, found = null;
    const part = (t, e, p) => cut.entire && t.made.middles ? t.made.middles.subarray(3 * e, 3 * e + 3) : p;
    const take = (far, t, element) => { best = far; found = { p: plus(o, d, far), t, element }; };
    for (const t of s.things) if (t.made.faces) {
      const l = t.made.faces, p = l.p;
      for (let i = 0; i < p.length; i += 9) {
        const ax = p[i], ay = p[i + 1], az = p[i + 2], ux = p[i + 3] - ax, uy = p[i + 4] - ay, uz = p[i + 5] - az, vx = p[i + 6] - ax, vy = p[i + 7] - ay, vz = p[i + 8] - az, hx = d[1] * vz - d[2] * vy, hy = d[2] * vx - d[0] * vz, hz = d[0] * vy - d[1] * vx, det = ux * hx + uy * hy + uz * hz;
        if (det === 0) continue;
        const wx = o[0] - ax, wy = o[1] - ay, wz = o[2] - az, u = (wx * hx + wy * hy + wz * hz) / det; if (u < 0 || u > 1) continue;
        const qx = wy * uz - wz * uy, qy = wz * ux - wx * uz, qz = wx * uy - wy * ux, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (v < 0 || u + v > 1) continue;
        const far = (vx * qx + vy * qy + vz * qz) / det; if (far > 0 && far < best && !gone([...part(t, l.of[i / 3], plus(o, d, far))])) take(far, t, l.of[i / 3]);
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
    if (!rig.camera || (e.pointerType === "touch" && !nav.on())) return; canvas.setPointerCapture(e.pointerId); canvas.focus({ preventScroll: true }); const [x, y] = at(e); fingers.set(e.pointerId, [x, y]); rig.camera.stale = true; clearTimeout(resting);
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
  canvas.addEventListener("pointerleave", () => { clearTimeout(resting); tip.style.display = "none"; });
  canvas.addEventListener("dblclick", () => { whole(); rig.refresh(); });
  let aimed = { x: 1e9, y: 1e9, time: -1e9, depth: 1 };
  canvas.addEventListener("wheel", e => {
    if (!nav.takes(e)) return nav.pulse(); if (!rig.camera) return;
    e.preventDefault(); const [x, y] = at(e);
    if (Math.hypot(x - aimed.x, y - aimed.y) > 8 || e.timeStamp - aimed.time > 250) aimed.depth = rig.camera.depthAt(x, y); Object.assign(aimed, { x, y, time: e.timeStamp });
    if (e.ctrlKey || e.metaKey) aimed.depth *= rig.camera.closer(Math.exp(e.deltaY * .01), x, y, aimed.depth); else rig.camera.move(-e.deltaX, -e.deltaY, aimed.depth);
    moved();
  }, { passive: false });
  canvas.addEventListener("keydown", e => {
    const c = rig.camera, k = e.shiftKey ? 40 : 12, [X, Y] = [canvas.clientWidth / 2, canvas.clientHeight / 2]; if (!c || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = { ArrowLeft: () => c.orbit(-k, 0), ArrowRight: () => c.orbit(k, 0), ArrowUp: () => c.orbit(0, -k), ArrowDown: () => c.orbit(0, k), "+": () => c.closer(1 / 1.2, X, Y), "=": () => c.closer(1 / 1.2, X, Y), "-": () => c.closer(1.2, X, Y), 0: whole, x: () => { if (!s.flat) { cut.on = !cut.on; w.panel.fill(); } }, o: () => { if (!s.flat) c.parallel = !c.parallel; },
      "[": () => { s.look.size /= 1.15; }, "]": () => { s.look.size *= 1.15; }, " ": () => clock.toggle && clock.toggle() }[e.key];
    if (key) { e.preventDefault(); key(); moved(); }
  });

  // ── the scales of colours: beside the title, or where one puts them over the scene ( dropped on the title, they go back ); a click says what they show
  const placed = new Map(), pop = view.panel(w, words.colours); pop.section("", kit => colours(kit)); let built = "", sums = null;
  addEventListener("pointerdown", e => { if (pop.open && !pop.box.contains(e.target) && !e.target.closest(".sviz-scale")) pop.toggle(false); }, true);
  function sync(now) {
    sums = now; const key = [s.flat, fields, s.look.show, s.look.source, s.field, !!sums, s.things.length, cut.on, rig.dims].join("|"); if (key !== built) { built = key; w.panel.fill(); pop.fill(); }
    const rows = []; if (s.field && s.range && !(sums && sums.clouds.length)) rows.push([s.ramp, s.range, s.field, "field"]);
    for (const t of s.things) if (t.item.kind === "image" && !t.made.rgb) rows.push([s.mapOf(t), s.rangeOf(t), t.item.name, "image " + t.item.id]);
    if (sums) rows.push(sums.source === 2 ? ["difference", [-s.shownTop, s.shownTop], words.difference, "sums"] : ["inferno", [0, s.shownTop], "", "sums"]);
    const text = JSON.stringify(rows); if (text === scales.dataset.said) return; scales.dataset.said = text; stack.textContent = scales.textContent = "";
    rows.forEach((row, k) => {
      const [map, [lo, hi], name, key] = row, at = placed.get(key), r = element("div", "sviz-scale", at ? scales : stack); r.row = row; r.tabIndex = 0; r.setAttribute("role", "button"); r.setAttribute("aria-label", words.colours);
      element("span", "", r, short(lo, 3)); element("i", "", r).style.background = RAMPS[map] ? rampStyle(map) : "linear-gradient(90deg,#5999ff,transparent,#ff664d)"; element("span", "", r, short(hi, 3)); if (name) view.write(element("span", "", r), name);
      const put = ([x, y]) => { r.classList.add("placed"); Object.assign(r.style, { left: 100 * x + "%", top: 100 * y + "%", transform: `translate(${-100 * x}%,${-100 * y}%)` }); }; if (at) put(at);      // ( parts of the room there is: it follows the size of the window )
      const ask = () => { if (pop.open && pop.of === key) return pop.toggle(false); pop.of = key; const b = r.getBoundingClientRect(), o = w.box.getBoundingClientRect(); pop.toggle(false); pop.toggle(true, b.left - o.left, b.bottom - o.top + 6); };
      view.drag(r, {
        start: () => { const b = r.getBoundingClientRect(), o = scales.getBoundingClientRect(); return { x: b.left - o.left, y: b.top - o.top, w: o.width - b.width, h: o.height - b.height }; },
        move: (dx, dy, f) => { const part = (v, room) => room > 0 ? Math.max(0, Math.min(1, v / room)) : 0, q = [part(f.x + dx, f.w), part(f.y + dy, f.h)]; if (r.parentNode !== scales) scales.append(r); placed.set(key, q); put(q); }, click: ask,
        end: m => { const h = w.title.getBoundingClientRect(); if (m.clientY > h.bottom + 4 || m.clientX > h.right + 160) return; placed.delete(key); r.classList.remove("placed"); r.removeAttribute("style"); stack.append(r); },
      });
      r.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ask(); } };
    });
  }

  // ── what is set: first what is shown, then how
  let asked = false;                         // whether Blender was: only a page of this machine may reach it
  const has = f => things.some(f), MAPS = ["viridis", "inferno", "coolwarm", "cyclic", "grey"].map(m => [m, m]);
  function colours(kit) {
    const clouds = has(t => t.item.kind === "cloud" && t.item.options.density !== undefined), volume = has(t => t.item.kind === "volume"), images = things.filter(t => t.item.kind === "image" && !s.things.some(o => o.item === t.item && o.made.rgb));
    if (clouds || volume && !s.flat) kit.choice([clouds && ["spheres", words.spheres], ["cut", s.flat ? words.sum : words.onCut], !s.flat && ["through", words.through]].filter(Boolean), s.look.show, v => { s.look.show = v; if (v === "cut" && !s.flat) cut.on = true; update(); rig.refresh(); });
    if (clouds && volume && (sums || s.look.show !== "spheres")) kit.select(words.from, [["cloud", words.cloud], ["volume", words.volume], ["difference", words.difference]], s.look.source || "difference", v => { s.look.source = v; update(); });
    const coloured = fields.length && !(sums && s.things.every(t => !t.made.parts || sums.clouds.includes(t)));
    if (coloured) kit.select(words.colour, [["", words.own], ...fields.map(f => ["=" + f, f])], s.field ? "=" + s.field : "", v => { chosen = true; s.field = v.slice(1) || null; last = null; view.redraw(); update(); });
    if (coloured && s.field) kit.select(words.map, [["", words.auto], ...MAPS], s.look.map, v => { s.look.map = v; update(); });
    for (const t of images) kit.select(words.map + (images.length > 1 ? " · " + t.item.name : ""), MAPS, s.mapOf(t), v => { s.maps.set(t.item.id, v); update(); });
    if (coloured && s.field || images.length) {
      kit.select(words.scale, [["here", words.here], ["ever", words.ever], ...(s.field ? [["typed", words.typed]] : [])], s.scale, v => { if (v === "typed") s.typed = [...(s.range || [0, 1])]; s.scale = v; update(); });
      if (s.field && s.scale === "typed") { const r = kit.row(""); s.typed.forEach((v, k) => kit.number(r, v, v => { s.typed[k] = v; paintNow(); })); }
    }
    if (sums) kit.range(words.top, -2, 2, s.look.top, v => { s.look.top = v; moved(); });
  }
  w.panel.section(words.display, kit => {
    if (!rig.camera) return; if (!s.flat && !asked && view.pin.modules.blender && (/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname) || /[?&]blender=/.test(location.search))) { asked = true; view.load("blender").then(m => m.attach(w)).catch(e => console.error(e)); }
    const { look } = s, slide = change => v => { change(v); moved(); }, check = (name, on, change) => kit.check(name, on, v => { change(v); paintNow(); rig.refresh(); });
    const named = things.filter(t => t.item.name); if (named.length) {
      const names = element("div", "sviz-names", kit.box);
      for (const t of named.filter((t, k) => named.findIndex(o => o.item.name === t.item.name) === k)) { const b = kit.button("", () => { const on = t.hidden; for (const o of named) if (o.item.name === t.item.name) o.hidden = !on; b.setAttribute("aria-pressed", !t.hidden); last = null; view.redraw(); }, names, !t.hidden); element("i", "sviz-dot" + (t.grid ? " grid" : ""), b).style.background = t.grid ? rampStyle(s.mapOf(t)) : t.css; view.write(element("span", "", b), t.item.name); }
    }
    colours(kit);
    const row = kit.buttons(); if (!s.flat) kit.button(words.cut, () => { cut.on = !cut.on; kit.again(); rig.refresh(); }, row, cut.on); kit.button(words.whole, () => { whole(); rig.refresh(); }, row);
    if (!s.flat && cut.on) { check(words.entire, cut.entire, v => { cut.entire = v; }); "xyz".split("").forEach((name, k) => { const i = kit.range("", rig.box.lo[k], rig.box.hi[k], cut.at[k], slide(v => { cut.at[k] = v; cut.moved = true; })); i.before(kit.button(`${name} ${cut.side[k] > 0 ? ">" : "<"}`, () => { cut.side[k] *= -1; rig.refresh(); kit.again(); }, i.parentNode)); }); }
    if (rig.dims > 3) {                      // three directions seen, the others cut somewhere
      const all = Array.from({ length: rig.dims }, (_, k) => [k, "x" + k]), r = kit.row(words.axes), change = () => { counted = ""; for (const o of scenes) o.again(); }; [0, 1, 2].map(k => kit.select("", all, rig.axes[k], v => { const other = rig.axes.indexOf(+v); if (other >= 0) rig.axes[other] = rig.axes[k]; rig.axes[k] = +v; rig.camera.touched = false; rig.key = ""; change(); }, r));
      for (const [k, name] of all) if (!rig.axes.includes(k)) kit.range(name, ...extentAlong(k), rig.slice[k] || 0, v => { rig.slice[k] = v; last = null; view.redraw(); });
    }
    if (has(t => t.item.kind === "cloud")) kit.range(words.size, -1.5, 1.5, Math.log10(look.size), slide(v => { look.size = 10 ** v; }));
    if (has(t => t.item.kind === "faces" || t.item.kind === "cells")) { kit.range(words.opacity, .05, 1, look.opacity, slide(v => { look.opacity = v; })); kit.select(words.hidden, [["ghost", words.ghost], ["removed", words.removed], ["all", words.all], ["none", words.none]], look.hidden, v => { look.hidden = v; update(); }); }
    if (!s.flat) {
      if (has(t => t.item.kind === "cloud")) check(words.depth, look.byDepth, v => { look.byDepth = v; });
      check(words.relief, look.relief, v => { look.relief = v; }); check(words.occlusion, look.occlusion, v => { look.occlusion = v; kit.again(); }); if (!look.occlusion) check(words.contact, look.contact, v => { look.contact = v; }); check(words.flat, rig.camera.parallel, v => { rig.camera.parallel = v; });
    }
    check(words.graduated, look.axes, v => { look.axes = v; if (!rig.camera.touched) whole(); });
    if (sums) { if (has(t => t.item.options.density !== undefined)) check(words.rims, look.rims, v => { look.rims = v; }); if (has(t => t.item.kind === "volume")) check(words.lines, look.lines, v => { look.lines = v; }); if (!s.flat) check(words.box, look.box, v => { look.box = v; }); }
  });
  const extentAlong = k => { let lo = Infinity, hi = -Infinity; for (const o of rig.scenes) for (const { item } of o.things) for (const x of item.states) for (const p of partsOf(x)) if (p.box && p.box[0][k] !== undefined) { lo = Math.min(lo, p.box[0][k]); hi = Math.max(hi, p.box[1][k]); } return lo < hi ? [lo, hi] : [-1, 1]; };

  new ResizeObserver(() => view.redraw()).observe(canvas);
  new IntersectionObserver(seen => { const now = seen.at(-1).isIntersecting; if (now && !onScreen) last = null; onScreen = now; if (now) view.redraw(); }, { rootMargin: "200px" }).observe(canvas);
  const me = [...rig.scenes].at(-1);
  return {
    item(item) {
      const grid = item.kind === "image" || item.kind === "volume", k = things.filter(t => !t.grid).length, css = item.options.color || (grid ? "var(--sviz-dim)" : `var(--sviz-${(item.hue ??= k) % 8 + 1})`);
      things.push({ item, grid, css, hidden: !!item.options.hidden, shown: null }); w.panel.fill();
    },
    draw, picture, settled: () => s.settled, solids: cameraOnly => solidsOf(s, cameraOnly),
    twin() { const { camera: c } = rig, { camera, items, uncut, ...more } = w.options; return { ...more, axes: s.look.axes && (options.axes || true), opacity: s.look.opacity, occlusion: s.look.occlusion, entire: cut.entire, by_depth: s.look.byDepth, rims: s.look.rims, map: s.look.map || undefined, between: s.scale === "typed" ? [...s.typed] : undefined, camera: s.flat ? undefined : { toward: c.front, up: c.up, parallel: c.parallel }, cut: cut.on && (cut.moved ? cut.at.slice() : true), octant: cut.side.map(v => v > 0 ? "+" : "-").join(""), show: s.look.show, source: s.look.source, field: s.field || "" }; },
    close() { if (s.grid) s.grid.free(); scenes.delete(s); rig.scenes.delete(me); pop.toggle(false); },
  };
}

export const inside = { Box, Camera, axesOf, half, toHalf, polygon, polyhedron };      // for the tests
