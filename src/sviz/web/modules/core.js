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
// and gives back { item( i ), draw( instant ), table? }. `item` is called once per item, before its data; `draw` after anything that
// changed, at most once per frame. An item gives its data by `i.state( instant )`: { set, added }, or null when nothing is seen then.

const WORDS = {
  en: { running: "running", quiet: "no news for", gone: "the server does not answer", again: "This page was written again.", reload: "Load it", play: "play" },
  fr: { running: "en cours", quiet: "sans nouvelles depuis", gone: "le serveur ne répond plus", again: "Cette page a été réécrite.", reload: "La recharger", play: "dérouler" },
};

const CSS = `
:where(:root){--sviz-bg:#000;--sviz-fg:#d6d6d6;--sviz-strong:#fff;--sviz-dim:#9c9c9c;--sviz-line:#262626;--sviz-panel:#0b0b0b;--sviz-accent:#7fb4ff;--sviz-bad:#ff8a7a;
  --sviz-1:#338ced;--sviz-2:#e76624;--sviz-3:#00a888;--sviz-4:#d28e05;--sviz-5:#e24d8b;--sviz-6:#0aac23;--sviz-7:#9887ef;--sviz-8:#eb6263}
.sviz-page{box-sizing:border-box;min-height:100%;height:100%;display:flex;flex-direction:column;gap:8px;padding:8px}
.sviz-grid{flex:1;min-height:0;display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr));grid-auto-rows:minmax(260px,1fr)}
.sviz-window{box-sizing:border-box;min-width:0;display:flex;flex-direction:column;border:1px solid var(--sviz-line);border-radius:8px;background:var(--sviz-bg);color:var(--sviz-fg);
  font:13px/1.4 -apple-system,system-ui,sans-serif;position:relative}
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

// ── 1. Column ────────────────────────────────────────────────────────────────

class Column {
  constructor() { this.a = new Float64Array(64); this.n = 0; }
  room(n) { if (this.n + n > this.a.length) { const b = new Float64Array(Math.max(2 * this.a.length, this.n + n)); b.set(this.a.subarray(0, this.n)); this.a = b; } }
  push(v) { this.room(1); this.a[this.n++] = v; }
  extend(values) { this.room(values.length); this.a.set(values, this.n); this.n += values.length; }
}

// ── 2. Clock, bar ────────────────────────────────────────────────────────────

class Clock {
  constructor() { this.instants = []; this.i = -1; this.following = true; this.changed = () => {}; }
  get now() { return this.i < 0 ? null : this.instants[this.i]; }
  add(at) {                                  // while the last one is shown, a new one is shown as it comes
    let k = this.instants.length;
    while (k && this.instants[k - 1] >= at) k--;
    if (this.instants[k] === at) return;
    this.instants.splice(k, 0, at);
    if (this.following) this.i = this.instants.length - 1; else if (k <= this.i) this.i++;
    this.changed();
  }
  go(i) { this.i = Math.max(0, Math.min(this.instants.length - 1, i)); this.following = this.i === this.instants.length - 1; this.changed(); }
  nearest(at) { let b = 0; this.instants.forEach((v, i) => { if (Math.abs(v - at) < Math.abs(this.instants[b] - at)) b = i; }); this.go(b); }
}

function bar(clock, view, parent) {
  const box = element("div", "sviz-bar", parent), play = element("button", "", box), slider = element("input", "", box), label = element("output", "", box);
  let timer = null;
  Object.assign(slider, { type: "range", min: 0, step: 1 }); slider.setAttribute("aria-label", view.pin.instant || "instant");
  box.style.display = "none"; play.setAttribute("aria-label", view.words.play);
  const stop = () => { clearInterval(timer); timer = null; show(); };
  const show = () => {
    if (clock.instants.length > 1) box.style.display = "";
    slider.max = clock.instants.length - 1; slider.value = clock.i; play.textContent = timer ? "❚❚" : "▶";
    label.textContent = `${view.pin.instant} ${clock.now === null ? "" : short(clock.now)}`.trim();
    view.redraw();
  };
  slider.oninput = () => { if (timer) stop(); clock.go(+slider.value); };
  play.onclick = () => {
    if (timer) return stop();
    if (clock.i === clock.instants.length - 1) clock.go(0);
    const n = clock.instants.length;         // all the instants in six seconds, never slower than three per second
    timer = setInterval(() => { clock.go(clock.i + 1); if (clock.i === clock.instants.length - 1) stop(); }, Math.max(40, Math.min(330, 6000 / n)));
    show();
  };
  clock.changed = show;
}

// ── 3. Item, Frame ───────────────────────────────────────────────────────────

class Item {
  constructor(line) { const { id, item, of, name, ...options } = line; Object.assign(this, { id, kind: item, name, options, states: [] }); }
  take(line) {
    if ("set" in line) {
      const s = { at: "at" in line ? line.at : null, set: line.set, added: [] }, k = this.states.findIndex(o => o.at === s.at);
      if (k >= 0) this.states[k] = s; else { this.states.push(s); this.states.sort((a, b) => (a.at ?? -Infinity) - (b.at ?? -Infinity)); }
      this.last = s;
    } else {
      if (!this.last) this.states.push(this.last = { at: null, set: null, added: [] });
      this.last.added.push(line.add);
    }
  }
  state(now) { let s = null; for (const o of this.states) if (o.at === null || (now !== null && o.at <= now)) s = o; return s; }
}

class Frame {                                // a window: its title, its tools, what its module draws
  constructor(view, line) {
    const { id, window: kind, title, ...options } = line;
    Object.assign(this, { view, kind, options, items: [], module: null });
    const place = view.pin.embedded ? document.querySelector(`.sviz-place[data-window="${id}"]`) : view.grid;
    if (!place) { console.warn(`sviz: no place in the page for the window ${id} ( ${title} )`); return; }
    this.box = element("section", "sviz-window", place);
    const head = element("div", "sviz-head", this.box);
    view.write(element("span", "sviz-title", head), title);
    this.news = element("span", "sviz-news", head); this.tools = element("div", "sviz-tools", head); this.body = element("div", "sviz-body", this.box);
    this.settings = { ...view.pin.profile[view.pin.kinds[kind]] };
    if (view.clock) this.clock = view.clock; else bar(this.clock = new Clock(), view, this.box);
    view.load(view.pin.kinds[kind]).then(m => { this.module = m.open(this); this.items.forEach(i => this.module.item(i)); view.redraw(); })
      .catch(e => { console.error(e); this.body.textContent = ""; element("pre", "sviz-said", this.body, e.message); });
  }
  item(line) { const i = new Item(line); this.items.push(i); if (this.module) this.module.item(i); return i; }
  draw() { if (this.module) this.module.draw(this.clock.now); }
}

// ── 4. View ──────────────────────────────────────────────────────────────────

class View {
  constructor(pin, load) {
    Object.assign(this, { pin, load, words: WORDS[pin.lang] || WORDS.en, lang: WORDS[pin.lang] ? pin.lang : "en", frames: new Map(), items: new Map(), files: new Map(), waiting: false });
    element("style", "", document.head, CSS);
    if (pin.embedded) return;                // each window has its own instants there, the whole page has the same here
    const page = element("div", "sviz-page", document.body);
    this.grid = element("div", "sviz-grid", page); bar(this.clock = new Clock(), this, page);
  }

  column() { return new Column(); }
  element(...args) { return element(...args); }

  // a text of the program, with its formulas
  write(e, text) {
    e.textContent = text || "";
    if (/\\\(|\$\$/.test(text || "")) this.load("math").then(m => m.render(e)).catch(x => console.error(x));
    return e;
  }

  // the numbers of one column, [ … ] or { file, type, shape }: null until they are there, and then everything is drawn again
  numbers(c) {
    if (Array.isArray(c)) return Float64Array.from(c, v => v === null ? NaN : v);
    if (!this.files.has(c.file)) {
      this.files.set(c.file, null);
      fetch(c.file).then(r => { if (!r.ok) throw new Error(`${c.file}: HTTP ${r.status}`); return r.arrayBuffer(); })
        .then(b => { this.files.set(c.file, new { f8: Float64Array, f4: Float32Array }[c.type](b)); this.redraw(); })
        .catch(e => { console.error(e); setTimeout(() => { this.files.delete(c.file); this.redraw(); }, 2000); });
    }
    return this.files.get(c.file);
  }
  forget(c) { if (c.file) this.files.delete(c.file); }

  redraw() {
    if (this.waiting) return;
    this.waiting = true;
    requestAnimationFrame(() => { this.waiting = false; for (const f of this.frames.values()) f.draw(); });
  }

  take(line) {
    if (line.window) this.frames.set(line.id, new Frame(this, line));
    else if (line.item) { const f = this.frames.get(line.of), i = f.item(line); i.frame = f; this.items.set(line.id, i); }
    else if (line.to) { const i = this.items.get(line.to); i.take(line); if ("at" in line && i.frame.clock) i.frame.clock.add(line.at); }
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
