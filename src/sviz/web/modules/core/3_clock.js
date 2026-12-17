// ── 3. Clock, bar ────────────────────────────────────────────────────────────

const before = (a, b) => { for (let k = 0; k < a.length; k++) { const x = a[k] ?? -Infinity, y = b[k] ?? -Infinity; if (x !== y) return x - y; } return 0; };

class Clock {                                // `now`: one value per axis, null for an axis that has none yet
  constructor(axes) { Object.assign(this, { axes, all: [], said: new Set(), now: axes.map(() => null), following: true, playing: -1, phase: 0, smooth: false, changed: () => {} }); }

  add(at) {                                  // while the last one is shown, a new one is shown as it comes
    const key = at.join();
    if (this.said.has(key)) return;
    this.said.add(key); this.all.push(at); this.known = null;
    if (this.following) this.now = this.last();
    this.changed();
  }
  // the values one can go to on the axis k: those said with the same values on the axes before it
  choices(k, now = this.now) {
    const key = k + ":" + now.slice(0, k).join(), known = this.known ??= new Map();
    if (!known.has(key)) {
      const on = all => [...new Set(all.map(a => a[k]).filter(v => v !== null))].sort((a, b) => a - b), here = on(this.all.filter(a => a.slice(0, k).every((v, j) => v === null || v === now[j])));
      known.set(key, here.length ? here : on(this.all));
    }
    return known.get(key);
  }
  last() { const now = []; this.axes.forEach((_, k) => now.push(this.choices(k, now).at(-1) ?? null)); return now; }
  index(k) { return this.choices(k).indexOf(this.now[k]); }
  at(k, i) {                                 // the instant of this index on the axis k: on the next ones, the same value, or the nearest
    const now = this.now.slice(), c = this.choices(k);
    now[k] = c[Math.max(0, Math.min(c.length - 1, i))] ?? null;
    for (let j = k + 1; j < now.length; j++) now[j] = near(this.choices(j, now), now[j]);
    return now;
  }
  go(k, i) { this.phase = 0; this.now = this.at(k, i); this.following = !before(this.now, this.last()); this.changed(); }
  nearest(value, k = this.axes.length - 1) { const c = this.choices(k); if (c.length) this.go(k, c.indexOf(near(c, value))); }

  // what comes after `now` on the axis that is played, else on the last one; null at its end
  get next() { const k = this.playing < 0 ? this.axes.length - 1 : this.playing, i = this.index(k); return i + 1 < this.choices(k).length ? this.at(k, i + 1) : null; }
}
const near = (values, v) => values.reduce((b, x) => v !== null && b !== null && Math.abs(x - v) < Math.abs(b - v) ? x : b, values.at(v === null ? -1 : 0) ?? null);

function bar(clock, view, parent) {          // one row per axis
  const rows = clock.axes.map((name, k) => {
    const box = element("div", "sviz-bar", parent), play = element("button", "", box), slider = element("input", "", box), label = element("output", "", box);
    Object.assign(slider, { type: "range", min: 0, step: 1 }); slider.setAttribute("aria-label", name || "instant"); play.setAttribute("aria-label", view.words.play); if (view.pin.playable && !view.pin.playable[k]) play.style.display = "none";
    box.style.display = "none";
    slider.oninput = () => { clock.playing = -1; clock.go(k, +slider.value); };
    play.onclick = () => toggle(k);
    return { box, play, slider, label, name };
  });
  const show = () => {
    rows.forEach((r, k) => {
      const c = clock.choices(k), v = clock.now[k];
      if (c.length > 1) r.box.style.display = "";
      r.slider.max = c.length - 1; r.slider.value = clock.index(k); r.play.textContent = clock.playing === k ? "❚❚" : "▶"; r.label.textContent = `${r.name} ${v === null ? "" : short(v)}`.trim();
    });
    parent.dataset.bars = rows.filter(r => r.box.style.display !== "none").length; view.redraw();
  };
  const toggle = k => {
    if (view.pin.playable && !view.pin.playable[k]) return;
    const n = clock.choices(k).length;
    if (clock.playing >= 0 || n < 2) { clock.playing = -1; clock.phase = 0; return show(); }
    if (clock.index(k) === n - 1) clock.go(k, 0);
    clock.playing = k; show();
    const rate = view.pin.fps || Math.max(3, Math.min(25, n / 6));     // all the instants in six seconds, never slower than three per second
    let then = performance.now(), phase = 0;
    requestAnimationFrame(function turn(now) {
      if (clock.playing !== k) return;
      if (!view.missing) phase += Math.min(1, (now - then) / 1000 * rate); then = now;      // an instant that is on its way is waited for
      if (phase >= 1) {
        const i = clock.index(k) + 1; phase = 0;
        if (i >= clock.choices(k).length - 1) clock.playing = -1;
        clock.go(k, i);
      } else if (clock.smooth) { clock.phase = phase; view.redraw(); }
      requestAnimationFrame(turn);
    });
  };
  clock.changed = show; clock.toggle = (k = clock.axes.length - 1) => toggle(k);
}
