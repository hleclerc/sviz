// ── 2. camera ────────────────────────────────────────────────────────────────
//
// Its orientation is a rotation, not two angles: there is no ground here and no "up". A gesture turns the scene around an axis of the SCREEN,
// the same way whatever the orientation was, with no pole and no stop.

const OPENING = Math.PI / 4, MARGIN = .04, LINES = 8;

class Camera {
  constructor(flat, start = {}) {
    Object.assign(this, { flat, start, target: [0, 0, 0], far: 3, turn: [0, 0, 0, 1], parallel: flat || !!start.parallel, box: null, touched: false, stale: true, pivot: 3, lines: [], size: [1, 1] });
    this.room = 0;                                                          // pixels kept around the box, for its axes
    this.aim = () => null;                                                  // the point of the scene under a pixel, or null: given by the window
  }

  get right() { return turned(this.turn, [1, 0, 0]); }
  get up() { return turned(this.turn, [0, 1, 0]); }
  get front() { return turned(this.turn, [0, 0, -1]); }
  get eye() { return plus(this.target, this.front, -this.far); }
  get half() { return this.far * Math.tan(OPENING / 2); }                   // half the height of what is seen at the target

  // the whole box in the picture: its corners seen in the starting orientation, as near as the farthest one allows
  fit(box) {
    this.box = box; this.touched = false; this.stale = true; this.lines = [];
    const s = this.start;
    if (this.flat) this.turn = [0, 0, 0, 1];
    else if (s.toward) {
      const back = unit(s.toward.map(v => -v)); let side = cross(s.up || [0, 0, 1], back);
      if (Math.hypot(...side) < 1e-6) side = cross(Math.abs(back[0]) < .9 ? [1, 0, 0] : [0, 1, 0], back);
      side = unit(side); this.turn = turnTo(side, cross(back, side), back);
    } else this.turn = turnAfter(turnAround([0, 1, 0], .6), turnAround([1, 0, 0], -.35));
    const wide = this.size[0] / Math.max(this.size[1], 1), axes = [this.right, this.up, this.front], seen = box.corners.map(p => axes.map(a => dot(a, p)));
    const mid = [0, 1, 2].map(k => (Math.min(...seen.map(q => q[k])) + Math.max(...seen.map(q => q[k]))) / 2), t = Math.tan(OPENING / 2) * (1 - Math.max(MARGIN, Math.min(.4, 2 * this.room / Math.min(...this.size))));
    this.target = plus(plus(plus([0, 0, 0], axes[0], mid[0]), axes[1], mid[1]), axes[2], mid[2]);
    this.far = Math.max(1e-6 * box.radius, ...seen.map(q => {
      const x = Math.abs(q[0] - mid[0]), y = Math.abs(q[1] - mid[1]), z = this.flat || this.parallel ? 0 : mid[2] - q[2];
      return Math.max(z + x / (t * wide), z + y / t);
    }));
    if (s.target) this.target = [...s.target, 0].slice(0, 3);
    if (s.distance) this.far = s.distance;
    this.pivot = this.far;
  }

  // from the world to the camera, and from there to the picture; `ball`: what has to be between the two planes
  matrices(box) {
    const [r, u, f] = [this.right, this.up, this.front], e = this.eye, wide = this.size[0] / Math.max(this.size[1], 1), R = box.radius, d = dot(plus(box.centre, e, -1), f);
    const view = new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, e), -dot(u, e), dot(f, e), 1]);
    const near = this.parallel ? d - 1.5 * R : Math.max(d - 1.5 * R, 1e-3 * R), far = Math.max(d + 1.5 * R, near + R), P = new Float32Array(16), t = 1 / Math.tan(OPENING / 2);
    if (this.parallel) { P[0] = 1 / (this.half * wide); P[5] = 1 / this.half; P[10] = -2 / (far - near); P[14] = -(far + near) / (far - near); P[15] = 1; }
    else { P[0] = t / wide; P[5] = t; P[10] = -(far + near) / (far - near); P[11] = -1; P[14] = -2 * far * near / (far - near); }
    return { view, P, all: product(P, view), near, far, depth: [d - R, d + R] };
  }

  // ── a pixel and the world
  onTarget(x, y) {                                                          // the point of this pixel in the plane of the target
    const [w, h] = this.size, k = this.half;
    return plus(plus(this.target, this.right, (2 * x / w - 1) * k * w / h), this.up, (1 - 2 * y / h) * k);
  }
  ray(x, y) {
    const p = this.onTarget(x, y);
    return this.parallel ? { o: plus(p, this.front, -this.far), d: this.front } : { o: this.eye, d: unit(plus(p, this.eye, -1)) };
  }
  pixel(far) { return 2 * (this.parallel ? this.half : Math.tan(OPENING / 2) * far) / this.size[1]; }      // its size in the world, that far
  depthAt(x, y) { const p = this.aim(x, y); return p ? Math.max(1e-30, dot(plus(p, this.eye, -1), this.front)) : this.far; }
  pointAt(x, y, depth) { const r = this.ray(x, y), f = this.front; return plus(r.o, r.d, (depth - dot(plus(r.o, this.eye, -1), f)) / dot(r.d, f)); }

  // ── the gestures, in pixels
  move(dx, dy, depth = this.depthOfPivot()) {                               // at the depth of what is held, which then follows the pointer
    const k = this.pixel(depth);
    this.target = plus(plus(this.target, this.right, -dx * k), this.up, dy * k);
    this.touched = this.stale = true;
  }
  closer(factor, x, y, depth = this.depthAt(x, y)) {                        // the point of this pixel stays where it is
    const p = this.pointAt(x, y, depth), before = this.far;
    this.far = Math.max(1e-30, Math.min(before * factor, 1e30));
    const k = this.far / before;
    this.target = plus(p, plus(this.target, p, -1), k);
    this.touched = this.stale = true;
    return k;
  }
  orbit(dx, dy) {                                                           // around the point at the middle of the picture, which stays there
    if (this.flat) return this.move(dx, dy);
    const z = this.depthOfPivot(true), p = plus(this.eye, this.front, z), q = turnAfter(this.turn, turnAfter(turnAround([0, 1, 0], -dx * .008), turnAround([1, 0, 0], -dy * .008))), l = Math.hypot(...q);
    this.turn = q.map(v => v / l);
    this.target = plus(p, this.front, this.far - z);
    this.touched = true;
  }

  // The depth of what one turns around. One puts what matters at the middle, turns, puts it back at the middle: the lines through the middle at the
  // start of each turn then cross at that very point, which says its depth. Else what is seen at the middle; else the depth of the target.
  depthOfPivot(starts = false) {
    if (!this.stale) return this.pivot;
    this.stale = false;
    const o = this.eye, d = this.front, crossing = this.crossing(o, d);
    if (starts) {
      const last = this.lines.at(-1);
      if (last && dot(last.d, d) > .99999 && Math.hypot(...across(plus(o, last.o, -1), last.d)) < 1e-3 * this.box.radius) this.lines.pop();
      this.lines.push({ o, d }); if (this.lines.length > LINES) this.lines.shift();
    }
    return this.pivot = crossing ?? this.depthAt(this.size[0] / 2, this.size[1] / 2);
  }
  crossing(o, d) {                                                          // least squares; the lines that pass far from the others count less and less
    const n = this.lines.length, R = this.box ? this.box.radius : 1, recent = this.lines.map((_, i) => .8 ** (n - 1 - i)); let w = recent, t = 0;
    if (!n) return null;
    for (let turn = 0; turn < 4; turn++) {
      let a = 0, b = 0;
      this.lines.forEach((l, i) => { const p = across(d, l.d); a -= w[i] * dot(across(plus(o, l.o, -1), l.d), p); b += w[i] * dot(p, p); });
      if (b < .03) return null;                                             // they are nearly parallel
      t = a / b;
      w = this.lines.map((l, i) => { const q = across(plus(plus(o, d, t), l.o, -1), l.d); return recent[i] / (1 + dot(q, q) / (.03 * R) ** 2); });
    }
    return t > 0 && t < 20 * (this.far + R) ? t : null;
  }
}
