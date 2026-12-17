// ── 5. the colours of a map ──────────────────────────────────────────────────

// the scale of colours: what it begins and ends with, and the place of a value between the two
function scaleOf(item, look, states) {
  const log = look.log, parts = states.flatMap(s => [s.set, ...s.added]).filter(p => p && p.range);
  let lo = Infinity, hi = -Infinity;
  for (const { range: [a, b], least } of parts) { const low = log && a <= 0 ? least : a; if (low !== undefined && low < lo) lo = low; if (b > hi) hi = b; }
  if (item.options.between) [lo, hi] = item.options.between;
  else if (look.map === "coolwarm" && !log) { hi = Math.max(Math.abs(lo), Math.abs(hi)); lo = -hi; }
  if (!isFinite(lo) || !isFinite(hi) || log && !(lo > 0 && hi > 0)) return null;
  if (lo === hi) { const d = log ? 0 : Math.abs(lo) * .05 || .5; if (d) { lo -= d; hi += d; } else { lo /= 2; hi *= 2; } }
  const f = log ? Math.log10 : v => v, a = f(lo), b = f(hi);
  return { map: look.map, log, lo, hi, at: v => (f(v) - a) / (b - a) };      // ( not a number where there is no colour )
}

const colourAt = (scale, v) => { const t = scale.at(v); return isFinite(t) ? rampAt(scale.map, t) : null; };
const rgb = c => `rgb(${c.map(v => Math.round(255 * v)).join()})`;
const pale = c => .2126 * c[0] ** 2.2 + .7152 * c[1] ** 2.2 + .0722 * c[2] ** 2.2 > .18;

// the cells under each pixel: the one that holds its middle, and those too thin to hold the middle of any
function under(edges, P, size) {
  const first = new Int32Array(size).fill(-1), last = new Int32Array(size).fill(-2);
  const take = (p, i) => { if (p < 0 || p >= size) return; if (first[p] < 0) first[p] = last[p] = i; else { first[p] = Math.min(first[p], i); last[p] = Math.max(last[p], i); } };
  for (let i = 0; i + 1 < edges.length; i++) {
    const a = P(edges[i]), b = P(edges[i + 1]), lo = Math.min(a, b), hi = Math.max(a, b); if (!(hi >= 0 && lo <= size)) continue;
    const p = Math.max(0, Math.ceil(lo - .5)), q = Math.min(size, Math.ceil(hi - .5));
    if (p < q) for (let k = p; k < q; k++) take(k, i); else take(Math.floor((lo + hi) / 2), i);
  }
  return [first, last];
}

// a picture of the map, one colour per pixel: the mean of the cells that share it
function raster(grid, scale, ex, ey, PX, PY, W, H) {
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const to = c.getContext("2d"), image = to.createImageData(W, H), out = new Uint32Array(image.data.buffer), colours = new Uint32Array(1024);
  colours.forEach((_, k) => { const [r, g, b] = rampAt(scale.map, k / 1023).map(v => Math.round(255 * v)); colours[k] = (255 << 24 | b << 16 | g << 8 | r) >>> 0; });
  const [x0, x1] = under(ex, PX, W), [y0, y1] = under(ey, PY, H), v = grid.v.a, ny = grid.ny;
  for (let p = 0; p < W; p++) for (let q = 0; q < H; q++) {
    let sum = 0, n = 0;
    for (let i = x0[p]; i >= 0 && i <= x1[p]; i++) for (let j = y0[q]; j >= 0 && j <= y1[q]; j++) { const a = v[i * ny + j]; if (a === a && (!scale.log || a > 0)) { sum += a; n++; } }
    const t = n ? scale.at(sum / n) : NaN; if (isFinite(t)) out[q * W + p] = colours[Math.round(1023 * Math.max(0, Math.min(1, t)))];
  }
  to.putImageData(image, 0, 0); return c;
}
