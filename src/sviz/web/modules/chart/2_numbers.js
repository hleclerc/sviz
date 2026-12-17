// ── 2. numbers ───────────────────────────────────────────────────────────────

const text = (v, p = 5) => { const a = Math.abs(v); return v === 0 ? "0" : a >= 1e7 || a < 1e-4 ? (+v.toPrecision(p)).toExponential() : String(+v.toPrecision(p)); };

// the same number of digits for all of them, the smallest that says each one exactly
function labels(ticks) {
  for (let p = 1; p < 16; p++) if (ticks.every(v => Math.abs(+v.toPrecision(p) - v) <= 1e-9 * Math.abs(v))) return ticks.map(v => text(v, p));
  return ticks.map(v => text(v, 15));
}

function even(a, b, n) {                     // graduations at 1, 2 or 5 times a power of ten
  const r = (b - a) / Math.max(1, n), p = 10 ** Math.floor(Math.log10(r)), m = r / p, s = (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p, t = [];
  if (!(s > 0) || !isFinite(s)) return [a];
  for (let k = Math.ceil(a / s - 1e-9); k * s <= b + 1e-9 * s; k++) t.push(+(k * s).toPrecision(12));
  return t;
}

function decades(a, b, n) {                  // a and b are exponents
  const span = b - a, every = Math.max(1, Math.ceil(span / Math.max(1, n))), t = [];
  for (let e = Math.floor(a); e <= b; e++) for (const m of span > 3 ? [1] : [1, 2, 5]) {
    const x = e + Math.log10(m);
    if (x >= a && x <= b && (span <= 3 || e % every === 0)) t.push(+`${m}e${e}`);
  }
  return t.length > 1 ? t : even(10 ** a, 10 ** b, n).filter(v => v > 0);
}

const inked = document.createElement("canvas").getContext("2d");
const wide = (t, font = "12px -apple-system, system-ui, sans-serif") => { inked.font = font; return inked.measureText(t).width; };
function within(t, width) {                  // the beginning of a text, as much as there is room for
  if (wide(t) <= width) return t;
  while (t && wide(t + "…") > width) t = t.slice(0, -1);
  return t + "…";
}
const plain = t => (t || "").replace(/\\\(|\\\)|\$\$/g, "").trim();      // a text without its marks of formulas
