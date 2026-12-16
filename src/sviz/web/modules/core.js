// sviz, the core: follows the journal, opens the windows, keeps the instants, loads the module of a kind when that kind appears.
//
//   1. Column       a growing array of doubles
//   2. Clock, bar   the instants of one or several windows, and what moves them
//   3. Item, Frame  what the journal said of an item, of a window
//   4. View         the page
//   5. follow       the journal, as it gets longer
//
// A module of windows exports `open( w )`, with
//   w.body, w.tools      the elements it fills: the window, the right of its title
//   w.options, w.settings, w.clock, w.view
// and gives back { item( i ), draw( instant ) }. `item` is called once per item, before its data or with what it already has; `draw` after
// anything that changed, at most once per frame. An item gives its data by `i.state( instant )`: { set, added }, or null when nothing is
// seen then. An instant is a list, one number per axis of the view.

const WORDS = {
  en: { running: "running", quiet: "no news for", gone: "the server does not answer", again: "This page was written again.", reload: "Load it", play: "play", large: "the whole page",
    navOn: "the wheel, the pinch and the fingers move the scenes; a click gives them back to the page", navOff: "the wheel, the pinch and the fingers are for the page; a click gives them to the scenes" },
  fr: { running: "en cours", quiet: "sans nouvelles depuis", gone: "le serveur ne répond plus", again: "Cette page a été réécrite.", reload: "La recharger", play: "dérouler", large: "toute la page",
    navOn: "la molette, le pincement et les doigts bougent les scènes ; un clic les rend à la page", navOff: "la molette, le pincement et les doigts sont pour la page ; un clic les donne aux scènes" },
};

const CSS = `
:where(:root){--sviz-bg:#000;--sviz-fg:#d6d6d6;--sviz-strong:#fff;--sviz-dim:#9c9c9c;--sviz-line:#262626;--sviz-panel:#0b0b0b;--sviz-accent:#7fb4ff;--sviz-bad:#ff8a7a;
  --sviz-1:#338ced;--sviz-2:#e76624;--sviz-3:#00a888;--sviz-4:#d28e05;--sviz-5:#e24d8b;--sviz-6:#0aac23;--sviz-7:#9887ef;--sviz-8:#eb6263}
.sviz-page{box-sizing:border-box;min-height:100%;height:100%;display:flex;flex-direction:column;gap:8px;padding:8px}
.sviz-grid{flex:1;min-height:0;display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr));grid-auto-rows:minmax(260px,1fr)}
@media (min-width:914px) and (max-width:1362px){.sviz-grid>:last-child:nth-child(2n+3){grid-column:1/-1}}
.sviz-window{box-sizing:border-box;min-width:0;display:flex;flex-direction:column;border:1px solid var(--sviz-line);border-radius:8px;background:var(--sviz-bg);color:var(--sviz-fg);
  font:13px/1.4 -apple-system,system-ui,sans-serif;position:relative}
.sviz-window.large{position:fixed;inset:8px;z-index:8;height:auto} .sviz-large{margin-left:auto!important}
.sviz-place{margin:1em 0}
.sviz-head{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;padding:6px 10px 2px}
.sviz-title{font-weight:600;color:var(--sviz-strong)} .sviz-title:empty{display:none}
.sviz-tools{display:contents} .sviz-news{color:var(--sviz-dim);font-size:12px} .sviz-news:empty{display:none}
.sviz-news.live::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:5px;background:var(--sviz-accent)}
.sviz-body{flex:1;min-height:0;position:relative}
.sviz-bar{display:flex;align-items:center;gap:10px;padding:4px 10px;color:var(--sviz-fg);font:13px -apple-system,system-ui,sans-serif} .sviz-bar input{flex:1;min-width:0;accent-color:var(--sviz-accent)}
.sviz-bar output{min-width:6em;font-variant-numeric:tabular-nums}
.sviz-window button,.sviz-bar button,.sviz-again button{font:12px -apple-system,system-ui,sans-serif;color:var(--sviz-dim);background:none;border:1px solid var(--sviz-line);border-radius:5px;padding:1px 8px;margin:0;cursor:pointer}
.sviz-window button:hover,.sviz-bar button:hover,.sviz-again button:hover{color:var(--sviz-fg);border-color:var(--sviz-dim)}
.sviz-window button[aria-pressed=true]{color:var(--sviz-strong);border-color:var(--sviz-accent)}
.sviz-window .sviz-nav{padding:1px 4px;line-height:0} .sviz-nav svg{width:14px;height:14px} .sviz-window .sviz-nav.pulse{color:var(--sviz-strong);border-color:var(--sviz-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--sviz-accent) 45%,transparent)}
.sviz-said{margin:0;padding:1em;white-space:pre-wrap;color:var(--sviz-bad);background:none}
.sviz-again{position:fixed;right:16px;bottom:16px;z-index:9;display:flex;gap:10px;align-items:center;padding:8px 12px;border:1px solid var(--sviz-accent);border-radius:8px;background:var(--sviz-panel);color:var(--sviz-fg);font:13px -apple-system,system-ui,sans-serif}
`;

export const element = (tag, name, parent, text) => {
  const e = document.createElement(tag);
  if (name) e.className = name;
  if (text !== undefined) e.textContent = text;
  if (parent) parent.append(e);
  return e;
};
const sleep = ms => new Promise(ok => setTimeout(ok, ms));
const short = v => String(+v.toPrecision(6));
const TYPES = { f8: Float64Array, f4: Float32Array, f2: Uint16Array, i4: Int32Array, u2: Uint16Array, u1: Uint8Array }, KEPT = 400e6;      // ( bytes of arrays kept in memory )

// the content of a file of `data/`, as the journal says it is written
async function decoded(c, bytes) {
  const T = TYPES[c.type];
  if (c.pack) {                              // deflated, the first byte of every number, then the second…
    const b = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer()), k = T.BYTES_PER_ELEMENT, n = b.length / k, o = new Uint8Array(b.length);
    for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) o[i * k + j] = b[j * n + i];
    bytes = o.buffer;
  }
  const a = new T(bytes);
  if (!c.step) return { a, type: c.type, shape: c.shape };
  const v = new Float32Array(a.length), d = c.step.length;
  for (let i = 0; i < a.length; i++) v[i] = a[i] === 65535 ? NaN : c.lo[i % d] + c.step[i % d] * a[i];
  return { a: v, type: "f4", shape: c.shape };
}

// ── 1. Column ────────────────────────────────────────────────────────────────

class Column {
  constructor() { this.a = new Float64Array(64); this.n = 0; }
  room(n) { if (this.n + n > this.a.length) { const b = new Float64Array(Math.max(2 * this.a.length, this.n + n)); b.set(this.a.subarray(0, this.n)); this.a = b; } }
  push(v) { this.room(1); this.a[this.n++] = v; }
  extend(values) { this.room(values.length); this.a.set(values, this.n); this.n += values.length; }
}

// ── 2. Clock, bar ────────────────────────────────────────────────────────────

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
    Object.assign(slider, { type: "range", min: 0, step: 1 }); slider.setAttribute("aria-label", name || "instant"); play.setAttribute("aria-label", view.words.play);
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
    view.redraw();
  };
  const toggle = k => {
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

// ── 3. Item, Frame ───────────────────────────────────────────────────────────

class Item {                                 // a state is seen from its instant on, until the next: the last one that is not after `now`, on any axis
  constructor(line) { const { id, item, of, name, ...options } = line; Object.assign(this, { id, kind: item, name, options, states: [], frames: [] }); }
  take(line) {
    if ("set" in line) {
      const s = { at: "at" in line ? [line.at].flat() : [], set: line.set, added: [] }; let k = this.states.length;
      while (k && earlier(this.states[k - 1], s) > 0) k--;
      this.states.splice(k && !earlier(this.states[k - 1], s) ? k - 1 : k, k && !earlier(this.states[k - 1], s) ? 1 : 0, s);
      this.last = s;
    } else {
      if (!this.last) this.states.push(this.last = { at: [], set: null, added: [] });
      this.last.added.push(line.add);
    }
  }
  state(now) {
    for (let i = this.states.length - 1; i >= 0; i--) if (this.states[i].at.every((v, k) => v === null || (now[k] !== null && v <= now[k]))) return this.states[i];
    return null;
  }
}
const earlier = (a, b) => a.at.length && b.at.length ? before(a.at, b.at) : a.at.length - b.at.length;       // ( the one of always is the first )

class Frame {                                // a window: its title, its tools, what its module draws
  constructor(view, line) {
    const { id, window: kind, title, ...options } = line;
    Object.assign(this, { id, view, kind, options, items: [], module: null });
    const place = view.pin.embedded ? document.querySelector(`.sviz-place[data-window="${id}"]`) : view.grid;
    if (!place) { console.warn(`sviz: no place in the page for the window ${id} ( ${title} )`); return; }
    this.box = element("section", "sviz-window", place);
    const head = element("div", "sviz-head", this.box);
    view.write(element("span", "sviz-title", head), title);
    this.news = element("span", "sviz-news", head); this.tools = element("div", "sviz-tools", head); this.body = element("div", "sviz-body", this.box);
    if (kind !== "chart" || !view.pin.embedded) {
      const large = element("button", "sviz-large", head, "⤢"); large.title = view.words.large; large.type = "button";
      large.onclick = () => { large.setAttribute("aria-pressed", this.box.classList.toggle("large")); view.redraw(); };
    }
    this.settings = { ...view.pin.profile[view.pin.kinds[kind]] };
    if (view.clock) this.clock = view.clock; else bar(this.clock = new Clock(view.pin.axes), view, this.box);
    view.load(view.pin.kinds[kind]).then(m => { this.module = m.open(this); this.items.forEach(i => this.module.item(i)); view.redraw(); })
      .catch(e => { console.error(e); this.body.textContent = ""; element("pre", "sviz-said", this.body, e.message); });
  }
  show(i) { this.items.push(i); i.frames.push(this); if (this.clock) for (const s of i.states) if (s.at.length) this.clock.add(s.at); if (this.module) this.module.item(i); }
  draw() { if (this.module) try { this.module.draw(this.clock.now); } catch (e) { console.error(e); } }
}

// ── 4. View ──────────────────────────────────────────────────────────────────

class View {
  constructor(pin, load) {
    Object.assign(this, { pin, load, words: WORDS[pin.lang] || WORDS.en, lang: WORDS[pin.lang] ? pin.lang : "en", frames: new Map(), items: new Map(), files: new Map(), lists: new WeakMap(), bytes: 0, turn: 0, missing: 0, waiting: false });
    this.navigates = !pin.embedded && window.self === window.top; this.switches = []; document.documentElement.dataset.svizNav = this.navigates;
    element("style", "", document.head, CSS);
    if (pin.embedded) return;                // each window has its own instants there, the whole page has the same here
    const page = element("div", "sviz-page", document.body);
    this.grid = element("div", "sviz-grid", page); bar(this.clock = new Clock(pin.axes), this, page);
  }

  column() { return new Column(); }
  element(...args) { return element(...args); }

  // Who has the wheel, the pinch and the fingers: the page, which scrolls, or the windows. One switch for the page, shown in each window that
  // moves with them; off at the start, unless the view is alone in its page. A window that fills the page has them anyway
  navigation(parent) {
    const b = element("button", "sviz-nav", parent); b.type = "button"; this.switches.push(b);
    b.innerHTML = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2v16M2 10h16M7.5 4.5 10 2l2.5 2.5M7.5 15.5 10 18l2.5-2.5M4.5 7.5 2 10l2.5 2.5M15.5 7.5 18 10l-2.5 2.5"/></svg>';
    const show = () => { document.documentElement.dataset.svizNav = this.navigates; for (const o of this.switches) { o.setAttribute("aria-pressed", this.navigates); o.title = this.navigates ? this.words.navOn : this.words.navOff; o.setAttribute("aria-label", o.title); } };
    b.onclick = () => { this.navigates = !this.navigates; show(); };
    let rest = 0; show();
    return { on: () => this.navigates || !!b.closest(".sviz-window.large"), pulse: () => { b.classList.add("pulse"); clearTimeout(rest); rest = setTimeout(() => b.classList.remove("pulse"), 700); } };
  }

  // a text of the program, with its formulas
  write(e, text) {
    e.textContent = text || "";
    if (/\\\(|\$\$/.test(text || "")) this.load("math").then(m => m.render(e)).catch(x => console.error(x));
    return e;
  }

  // the array that the journal says, itself or the file it is in: { a, type, shape }, or null until it is there, and then everything is
  // drawn again. Those not asked for since the longest time are forgotten first. `early`: it is for later, nobody waits for it
  array(c, early = false) {
    if (Array.isArray(c)) {
      if (!this.lists.has(c)) {
        const shape = []; for (let v = c; Array.isArray(v); v = v[0]) shape.push(v.length);
        this.lists.set(c, { a: Float64Array.from(c.flat(Infinity), v => v === null ? NaN : v), type: "f8", shape });
      }
      return this.lists.get(c);
    }
    let f = this.files.get(c.file);
    if (!f) {
      this.files.set(c.file, f = { data: null, bytes: 0 });
      fetch(c.file).then(r => { if (!r.ok) throw new Error(`${c.file}: HTTP ${r.status}`); return r.arrayBuffer(); }).then(b => decoded(c, b))
        .then(data => { f.data = data; this.bytes += f.bytes = data.a.byteLength; this.redraw(); })
        .catch(e => { console.error(e); setTimeout(() => { this.files.delete(c.file); this.redraw(); }, 2000); });
    } else { this.files.delete(c.file); this.files.set(c.file, f); }
    f.turn = this.turn;
    if (!f.data && !early) this.missing++;
    return f.data;
  }
  numbers(c) { const d = this.array(c); return d && d.a; }                // one column: its numbers alone
  forget(c) { const f = c.file && this.files.get(c.file); if (f) { this.bytes -= f.bytes; this.files.delete(c.file); } }

  redraw() {
    if (this.waiting) return;
    this.waiting = true;
    requestAnimationFrame(() => {
      this.waiting = false; this.missing = 0; this.turn++;
      for (const f of this.frames.values()) f.draw();
      for (const [file, f] of this.files) { if (this.bytes < KEPT) break; if (f.data && f.turn < this.turn - 2) { this.bytes -= f.bytes; this.files.delete(file); } }
    });
  }

  take(line) {
    if (line.window) { const f = new Frame(this, line); this.frames.set(line.id, f); for (const i of line.items || []) f.show(this.items.get(i)); }
    else if (line.item) { const i = new Item(line); this.items.set(line.id, i); this.frames.get(line.of).show(i); }
    else if (line.to) { const i = this.items.get(line.to); i.take(line); if ("at" in line) for (const clock of new Set(i.frames.map(f => f.clock))) clock?.add([line.at].flat()); }
  }

  say(text, live) { for (const f of this.frames.values()) if (f.news && f.news.textContent !== text) { f.news.textContent = text; f.news.classList.toggle("live", !!live); } }
}

// ── 5. follow ────────────────────────────────────────────────────────────────

const duration = s => s < 100 ? `${Math.round(s)} s` : s < 6000 ? `${Math.round(s / 60)} min` : s < 172800 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 86400)} d`;

// the page and its journal were written again: the new page is loaded once it is there; a page with answers being written is asked first
// ( "reload" renews the copy the browser keeps: a server that dates files to the second would say an index.html just written again is
// the same as before )
async function again(view) {
  for (let pause = 1000; ; await sleep(pause = Math.min(10000, pause * 1.3))) {
    try {
      const first = (await (await fetch("view.jsonl", { cache: "no-store" })).text()).split("\n")[0], id = JSON.parse(first).id;
      if (id === view.pin.id || !(await (await fetch(location.href, { cache: "reload" })).text()).includes(id)) continue;
    } catch { continue; }
    if (!view.pin.embedded) return location.reload();
    const box = element("div", "sviz-again", document.body, view.words.again);
    element("button", "", box, view.words.reload).onclick = () => location.reload();
    return;
  }
}

async function follow(view) {
  const OVERLAP = 64;                        // bytes asked again each time: the same as before, or it is another journal
  let tail = new Uint8Array(0), at = 0, rest = new Uint8Array(0), pause = 300, checked = false;
  for (; ;) {
    let grown = false, age = null;
    try {
      const r = await fetch("view.jsonl", { headers: { Range: `bytes=${at - tail.length}-` }, cache: "no-store" });
      if (r.status === 404 || r.status === 416) { if (at) return again(view); throw new Error("no journal yet"); }
      if (!r.ok) throw new Error(`view.jsonl: HTTP ${r.status}`);
      let b = new Uint8Array(await r.arrayBuffer());
      if (r.status !== 206) b = b.subarray(at - tail.length);      // a server without ranges gives it all each time
      if (b.length < tail.length || tail.some((v, i) => v !== b[i])) return again(view);
      const modified = Date.parse(r.headers.get("Last-Modified")), now = Date.parse(r.headers.get("Date"));
      if (modified && now) age = (now - modified) / 1000;
      b = b.subarray(tail.length);
      if (b.length) {
        grown = true; at += b.length;
        const seen = new Uint8Array(tail.length + b.length); seen.set(tail); seen.set(b, tail.length); tail = seen.slice(-OVERLAP);
        const all = new Uint8Array(rest.length + b.length); all.set(rest); all.set(b, rest.length);
        const cut = all.lastIndexOf(10) + 1; rest = all.slice(cut);             // a line still being written waits for its end
        for (const text of new TextDecoder().decode(all.subarray(0, cut)).split("\n")) {
          if (!text) continue;
          const line = JSON.parse(text);
          if (!checked) { checked = true; if (line.id !== view.pin.id) return again(view); }
          else if (line.end) { view.say("", false); view.redraw(); document.documentElement.dataset.sviz = "ended"; return; }
          else view.take(line);
        }
        view.redraw();
      }
      const quiet = age !== null && age > 60;
      view.say(quiet ? `${view.words.quiet} ${duration(age)}` : view.words.running, !quiet);
    } catch (e) {
      if (e instanceof SyntaxError) throw e;
      view.say(view.words.gone, false);
    }
    pause = grown ? 300 : Math.min(5000, pause * 1.3);
    await sleep(document.hidden ? 5000 : pause);
  }
}

export async function start(pin, load) {
  const view = new View(pin, load);
  for (const name of Object.keys(pin.profile)) load(name).then(m => m.start && m.start(view, pin.profile[name])).catch(e => console.error(e));
  if (pin.id) await follow(view);
}
