// ── 6. pictures ──────────────────────────────────────────────────────────────

const RAMPS = {
  grey: [[0, 0, 0], [1, 1, 1]],
  viridis: [[.267, .005, .329], [.283, .141, .458], [.254, .265, .530], [.207, .372, .553], [.164, .471, .558], [.128, .567, .551], [.135, .659, .518], [.267, .749, .441], [.478, .821, .318], [.741, .873, .150], [.993, .906, .144]],
  inferno: [[0, 0, .016], [.259, .039, .408], [.576, .149, .404], [.867, .318, .227], [.988, .647, .039], [.988, 1, .643]],
  coolwarm: [[.230, .299, .754], [.552, .690, .996], [.865, .865, .865], [.958, .604, .482], [.706, .016, .150]],
};
// the values carried by balls, faces and cells: the part of viridis that stands out from the background, whose other end would be lost in it once shaded
RAMPS.onDark = RAMPS.viridis.slice(3); RAMPS.onLight = RAMPS.viridis.slice(0, 9);
function rampAt(name, t) { const r = RAMPS[name], x = Math.max(0, Math.min(1, t)) * (r.length - 1), i = Math.min(r.length - 2, Math.floor(x)); return r[i].map((v, k) => v + (x - i) * (r[i + 1][k] - v)); }
const rampStyle = name => `linear-gradient(90deg,${RAMPS[name].map(c => `rgb(${c.map(v => Math.round(255 * v)).join()})`).join()})`;

// a colour of CSS, as four numbers between 0 and 1: said to an element of the page, which knows its variables and its theme, then drawn on a pixel
const sample = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
function colourOf(css, place) {
  const e = document.createElement("i"); e.style.color = "#888"; e.style.color = css; place.append(e); const said = getComputedStyle(e).color; e.remove();
  sample.clearRect(0, 0, 1, 1); sample.fillStyle = said; sample.fillRect(0, 0, 1, 1);
  return [...sample.getImageData(0, 0, 1, 1).data].map(v => v / 255);
}

const shapeOf = values => { if (!Array.isArray(values)) return values.shape; const s = []; for (let v = values; Array.isArray(v); v = v[0]) s.push(v.length); return s; };

// the box a grid fills: said by the item, or one unit per value
function boxOf(item, set, volume) {
  const shape = shapeOf(set.values), [lo, hi] = item.options.corners || [[0, 0, 0], volume ? shape : shape.slice(0, 2)];
  return new Box().add([0, 1, 2].map(k => lo[k] ?? 0), [0, 1, 2].map(k => hi[k] ?? 0));
}

function pictureOf(view, item, set) {
  const d = view.array(set.values); if (!d) return null;
  const rgb = item.kind === "image" && d.shape.length === 3, shape = d.shape.length === 2 && item.kind === "volume" ? [...d.shape, 1] : d.shape, box = boxOf(item, set, item.kind === "volume");
  const listed = d.type === "f8", type = !listed ? d.type : rgb ? "u1" : "f2", a = !listed ? d.a : rgb ? Uint8Array.from(d.a) : Uint16Array.from(d.a, v => toHalf(v === v ? v : -2));      // ( a few values, said in the journal itself )
  const { t, bytes } = card.texture(a, type, shape, rgb), unit = (set.unit || 1) * (type === "u1" ? 255 : 1);               // ( a byte is read between 0 and 1 )
  const m = { box, bytes, texture: t, unit, rgb, shape, range: set.range, through: set.through, free: gl => gl.deleteTexture(t) };
  m.value = (...at) => { const i = at.reduce((s, v, k) => s * shape[k] + v, 0), v = type === "u1" ? a[i] : half(a[i]); return type !== "u1" && v < -1.5 ? NaN : v * (set.unit || 1); };
  if (item.kind === "image") {                // its two directions, in order; the third one is where it stands
    const size = box.hi.map((v, k) => v - box.lo[k]), flat = size[2] === 0 ? 2 : size[1] === 0 ? 1 : size[0] === 0 ? 0 : 2, [i, j] = [0, 1, 2].filter(k => k !== flat), side = k => [0, 1, 2].map(q => q === k ? size[k] : 0);
    Object.assign(m, { o: [...box.lo], u: side(i), v: side(j), axes: [i, j, flat] });
  }
  return m;
}
const floats = new Float32Array(1), words = new Uint32Array(floats.buffer);
function toHalf(v) {
  floats[0] = v; const w = words[0], s = w >> 16 & 0x8000, e = (w >> 23 & 255) - 112, f = w & 0x7fffff;
  return e >= 31 ? s | 0x7c00 : e > 0 ? (s | e << 10 | f >> 13) + (f >> 12 & 1) : e < -10 ? s : s | (f | 0x800000) >> 14 - e;
}
