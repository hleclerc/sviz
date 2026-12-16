// sviz, the scenes: points, images, edges, faces, cells and volumes, in 2D and in 3D. This module is the files of `scene/`, one after the
// other:
//
//   1_maths     vectors, rotations, boxes
//   2_camera    the point of view, and what a gesture does to it
//   3_programs  what runs on the card
//   4_card      the one WebGL context of the page: programs, buffers, textures, and what they cost
//   5_shapes    clouds, edges, faces, cells: from the arrays of a state to what is drawn
//   6_pictures  images and volumes; the scales of colour
//   7_paint     one picture of a scene
//   8_window    open: the canvas, the gestures, the tools

const WORDS = {
  en: { whole: "whole", cut: "cut", settings: "settings", spheres: "balls", onCut: "on the cut", sum: "sum", through: "through", cloud: "cloud", volume: "volume", difference: "difference", colour: "colour", own: "own colours", depth: "depth",
    size: "size of the points", opacity: "opacity of the faces", hidden: "hidden edges", ghost: "pale", removed: "removed", all: "all seen", none: "no edge", relief: "relief", contact: "contact shadows", flat: "no perspective",
    scale: "colour scale", here: "this instant", ever: "all", typed: "typed", top: "top of the sums", lines: "level lines", rims: "outlines", box: "edges of the box", axes: "axes", display: "display", colours: "colours", map: "colour map", auto: "automatic", shown: "shown", from: "of", old: "This browser has no WebGL 2.", at: "at",
    help: "drag: turn ( in 2D: move ) · shift or right button: move · double click: the whole · with the navigation on, wheel: move, pinch or ctrl + wheel: closer" },
  fr: { whole: "tout voir", cut: "coupe", settings: "réglages", spheres: "boules", onCut: "sur la coupe", sum: "somme", through: "à travers", cloud: "nuage", volume: "volume", difference: "différence", colour: "couleur", own: "couleurs propres", depth: "profondeur",
    size: "taille des points", opacity: "opacité des faces", hidden: "arêtes cachées", ghost: "pâles", removed: "enlevées", all: "toutes vues", none: "aucune arête", relief: "relief", contact: "ombres de contact", flat: "sans perspective",
    scale: "échelle des couleurs", here: "cet instant", ever: "tous", typed: "à la main", top: "haut des sommes", lines: "lignes de niveau", rims: "contours", box: "arêtes de la boîte", axes: "axes", display: "affichage", colours: "couleurs", map: "palette", auto: "automatique", shown: "vu", from: "de", old: "Ce navigateur n'a pas WebGL 2.", at: "à",
    help: "glisser : tourner ( en 2D : déplacer ) · maj ou bouton droit : déplacer · double clic : tout voir · navigation allumée, molette : déplacer, pincer ou ctrl + molette : approcher" },
};

// ── 1. maths ─────────────────────────────────────────────────────────────────

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const plus = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const across = (v, u) => plus(v, u, -dot(v, u));                           // v without its part along the unit vector u

// rotations are quaternions [ x, y, z, w ]
const turnAfter = (a, b) => [                                               // b first, then a
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const turnAround = (axis, angle) => { const s = Math.sin(angle / 2); return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)]; };
const turned = (q, v) => { const t = cross(q, v).map(x => 2 * x); return plus(plus(v, t, q[3]), cross(q, t)); };
function turnTo(right, up, back) {                                          // the rotation that takes x, y, z there
  const m = [right, up, back], trace = m[0][0] + m[1][1] + m[2][2];
  if (trace > 0) { const s = 2 * Math.sqrt(trace + 1); return [(m[1][2] - m[2][1]) / s, (m[2][0] - m[0][2]) / s, (m[0][1] - m[1][0]) / s, s / 4]; }
  const i = m[0][0] > m[1][1] && m[0][0] > m[2][2] ? 0 : m[1][1] > m[2][2] ? 1 : 2, j = (i + 1) % 3, k = (i + 2) % 3, s = 2 * Math.sqrt(1 + m[i][i] - m[j][j] - m[k][k]), q = [0, 0, 0, (m[j][k] - m[k][j]) / s];
  q[i] = s / 4; q[j] = (m[j][i] + m[i][j]) / s; q[k] = (m[k][i] + m[i][k]) / s;
  return q;
}

// matrices by columns, as WebGL takes them
function product(a, b) {
  const r = new Float32Array(16);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) r[4 * j + i] = a[i] * b[4 * j] + a[4 + i] * b[4 * j + 1] + a[8 + i] * b[4 * j + 2] + a[12 + i] * b[4 * j + 3];
  return r;
}

class Box {                                                                 // in the three directions that are seen
  constructor() { this.lo = [Infinity, Infinity, Infinity]; this.hi = [-Infinity, -Infinity, -Infinity]; }
  add(lo, hi = lo) { for (let k = 0; k < 3; k++) { if (lo[k] < this.lo[k]) this.lo[k] = lo[k]; if (hi[k] > this.hi[k]) this.hi[k] = hi[k]; } return this; }
  join(b) { return b && !b.empty ? this.add(b.lo, b.hi) : this; }
  get empty() { return this.lo.some((v, k) => !(v <= this.hi[k])); }
  get centre() { return this.lo.map((v, k) => (v + this.hi[k]) / 2); }
  get radius() { return Math.max(Math.hypot(...this.lo.map((v, k) => this.hi[k] - v)) / 2, 1e-30); }
  get corners() { return Array.from({ length: 8 }, (_, m) => [0, 1, 2].map(k => (m >> k) & 1 ? this.hi[k] : this.lo[k])); }
  wider(part) { const d = part * Math.max(...this.lo.map((v, k) => this.hi[k] - v)); return new Box().add(this.lo.map(v => v - d), this.hi.map(v => v + d)); }
  get key() { return this.lo.concat(this.hi).join(); }
}
