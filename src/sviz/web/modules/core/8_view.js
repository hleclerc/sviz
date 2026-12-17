// ── 8. View ──────────────────────────────────────────────────────────────────

class View {
  constructor(pin, load) {
    Object.assign(this, { pin, load, words: WORDS[pin.lang] || WORDS.en, lang: WORDS[pin.lang] ? pin.lang : "en", frames: new Map(), items: new Map(), files: new Map(), lists: new WeakMap(), whole: new Map(), asked: [], bytes: 0, turn: 0, missing: 0, waiting: false });
    new MutationObserver(() => this.redraw()).observe(document.documentElement, { attributes: true, attributeFilter: ["data-sviz-theme"] });
    this.navigates = !pin.embedded && window.self === window.top; this.switches = []; document.documentElement.dataset.svizNav = this.navigates;
    element("style", "", document.head, CSS);
    addEventListener("keydown", e => { if (e.key === "Escape") for (const f of this.frames.values()) if (f.box && f.box.classList.contains("large")) f.enlarge(false); });
    if (pin.embedded) return;                // each window has its own instants there, the whole page has the same here
    const page = element("div", "sviz-page", document.body);
    this.clock = new Clock(pin.axes); this.band = new Band(this, page); this.grid = element("div", "sviz-grid", page); bar(this.clock, this, this.band.bars);
  }

  get theme() { return document.documentElement.dataset.svizTheme || "dark"; }
  column() { return new Column(); }
  drag(...args) { return drag(...args); }
  panel(frame, title) { return new Panel(frame, title); }
  element(...args) { return element(...args); }

  // Who has the wheel and the fingers: the page, which scrolls, or the windows; a pinch ( for the browser, a wheel with Ctrl ) is always for the window under it. One switch for the page, at its top; in each window when
  // they are in a text; off at the start, unless the view is alone in its page. A window that fills the page has them anyway, and all of them
  // when there is nothing to scroll: no switch is shown then
  navigation(b, frame) {
    let rest = 0; if (!this.switches.includes(b)) { this.switches.push(b); this.navigate(this.navigates); }
    const on = () => this.navigates || frame.box.classList.contains("large") || !!this.band && this.band.still;
    return { on, takes: wheel => on() || wheel.ctrlKey || wheel.metaKey, pulse: () => { b.classList.add("pulse"); clearTimeout(rest); rest = setTimeout(() => b.classList.remove("pulse"), 700); } };
  }
  navigate(on) {
    this.navigates = on; document.documentElement.dataset.svizNav = on;
    for (const b of this.switches) { b.setAttribute("aria-pressed", on); b.title = on ? this.words.navOn : this.words.navOff; b.setAttribute("aria-label", b.title); }
  }

  // another window on the same items, made by the one who looks
  twin(frame, id, options = frame.module && frame.module.twin ? frame.module.twin() : frame.options) {
    const f = new Frame(this, { ...options, id, window: frame.kind, title: frame.name, items: undefined }); f.twin = { id, of: frame.twin ? frame.twin.of : frame.id, options }; this.frames.set(id, f);
    for (const i of frame.items) f.show(i);
    return f;
  }
  remove(f) { if (f.module && f.module.close) f.module.close(); f.box.remove(); this.frames.delete(f.id); for (const i of f.items) i.frames = i.frames.filter(o => o !== f); }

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
    const key = named(c); let f = this.files.get(key);
    if (!f) {
      this.files.set(key, f = { data: null, bytes: 0 });
      this.content(c).then(b => decoded(c, b))
        .then(data => { f.data = data; this.bytes += f.bytes = data.a.byteLength; this.redraw(); })
        .catch(e => { console.error(e); setTimeout(() => { this.files.delete(key); this.redraw(); }, 2000); });
    } else { this.files.delete(key); this.files.set(key, f); }
    f.turn = this.turn;
    if (!f.data && !early) this.missing++;
    return f.data;
  }
  numbers(c) { const d = this.array(c); return d && d.a; }                // one column: its numbers alone
  forget(c) { const f = c.file && this.files.get(named(c)); if (f) { this.bytes -= f.bytes; this.files.delete(named(c)); } }

  // the bytes of an array: a file, or a part of one. The parts asked for together that follow each other make one request; a server that does not give parts gives
  // the whole file, which is then kept
  async content(c) {
    if (c.from === undefined) return bytesOf(await fetch(c.file), c.file);
    return new Promise((ok, no) => {
      this.asked.push({ c, ok, no }); if (this.asked.length > 1) return;
      queueMicrotask(() => {
        const all = this.asked.sort((a, b) => a.c.file < b.c.file ? -1 : a.c.file > b.c.file ? 1 : a.c.from - b.c.from), groups = []; this.asked = [];
        for (const a of all) { const g = groups.at(-1); if (g && g.file === a.c.file && a.c.from <= g.to + 4096) { g.to = Math.max(g.to, a.c.from + a.c.bytes); g.parts.push(a); } else groups.push({ file: a.c.file, from: a.c.from, to: a.c.from + a.c.bytes, parts: [a] }); }
        for (const g of groups) this.part(g).then(([b, at]) => { for (const { c, ok } of g.parts) ok(b.slice(c.from - at, c.from - at + c.bytes)); }, e => { for (const { no } of g.parts) no(e); });
      });
    });
  }
  async part({ file, from, to }) {           // [ bytes, where they begin in the file ]
    if (this.whole.has(file)) return [await this.whole.get(file), 0];
    const r = await fetch(file, { headers: { Range: `bytes=${from}-${to - 1}` } }); if (r.status === 206) return [await bytesOf(r, file), from];
    if (!this.whole.has(file)) this.whole.set(file, bytesOf(r, file)); else r.body?.cancel();
    const b = await this.whole.get(file); if (b.byteLength < to) this.whole.delete(file); return [b, 0];      // ( it got longer since )
  }

  redraw() {
    if (this.waiting) return;
    this.waiting = true;
    requestAnimationFrame(() => {
      this.waiting = false; this.missing = 0; this.turn++;
      for (const f of this.frames.values()) f.draw();
      for (const [key, f] of this.files) { if (this.bytes < KEPT) break; if (f.data && f.turn < this.turn - 2) { this.bytes -= f.bytes; this.files.delete(key); } }
    });
  }

  take(line) {
    if (line.window) { const f = new Frame(this, line); this.frames.set(line.id, f); for (const i of line.items || []) f.show(this.items.get(i)); if (this.desk && f.box) this.desk.come(f); }
    else if (line.item) { const i = new Item(line); this.items.set(line.id, i); this.frames.get(line.of).show(i); }
    else if (line.show) { const i = this.items.get(line.show), f = this.frames.get(line.in); if (!f.items.includes(i)) f.show(i); for (const t of this.frames.values()) if (t.twin && t.twin.of === line.in && !t.items.includes(i)) t.show(i); }
    else if (line.to) { const i = this.items.get(line.to); i.take(line); if ("at" in line) for (const clock of new Set(i.frames.map(f => f.clock))) clock?.add([line.at].flat()); }
  }

  say(text, live) { for (const f of this.frames.values()) if (f.news && f.news.textContent !== text) { f.news.textContent = text; f.news.classList.toggle("live", !!live); } }
}
