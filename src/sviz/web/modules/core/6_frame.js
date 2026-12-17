// ── 6. Item, Frame ───────────────────────────────────────────────────────────

const ICONS = Object.fromEntries(Object.entries({
  all: "M3 4h14v12H3zM3 8.6h14M9.5 8.6V16",
  nav: "M10 2v16M2 10h16M7.5 4.5 10 2l2.5 2.5M7.5 15.5 10 18l2.5-2.5M4.5 7.5 2 10l2.5 2.5M15.5 7.5 18 10l-2.5 2.5",
  small: "M17 3l-6 6M11 4v5h5M3 17l6-6M9 16v-5H4",
  large: "M12 3h5v5M17 3l-6 6M8 17H3v-5M3 17l6-6",
  float: "M3 5h10v8H3zM16 8v8H7",
  tile: "M3 4h14v12H3zM10 4v12",
  twin: "M3 4h14v12H3zM10 4v12M13.5 8v4M11.8 10h3.4",
  save: "M4 16h12M10 4v8M6.5 8.8 10 12.2l3.5-3.4",
  away: "M4 14h12",
  gone: "M5 5l10 10M15 5 5 15",
  first: "M4 4v4h4M4.6 8A6.2 6.2 0 1 1 4 11.5",
}).map(([k, d]) => [k, `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`]));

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
    const { words } = view, head = element("div", "sviz-head", this.box), icons = element("div", "sviz-icons", this.box), icon = (name, svg, title, click) => { const b = element("button", "sviz-icon " + name, icons); b.type = "button"; b.innerHTML = svg; b.title = title; b.setAttribute("aria-label", title); b.onclick = click; return b; };
    this.head = head; this.title = view.write(element("span", "sviz-title", head), title); this.name = title || ""; this.title.tabIndex = 0; this.title.title = words.panel; this.title.setAttribute("role", "button");
    this.title.onclick = () => { this.panel.toggle(undefined, 8, this.title.offsetTop + this.title.offsetHeight + 6); if (this.panel.open) view.load("export").catch(() => { }); };
    this.title.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); this.title.onclick(); } };
    icon("sviz-small", ICONS.small, words.back, () => this.enlarge(false));
    this.nav = view.navigation(view.band ? view.band.nav : icon("sviz-nav", ICONS.nav, "", () => view.navigate(!view.navigates)), this);
    this.news = element("span", "sviz-news", head); this.tools = element("div", "sviz-tools", head); this.body = element("div", "sviz-body", this.box);
    this.panel = new Panel(this, title || "");
    this.settings = { ...view.pin.profile[view.pin.kinds[kind]] };
    if (view.clock) this.clock = view.clock; else bar(this.clock = new Clock(view.pin.axes), view, this.box);
    view.load(view.pin.kinds[kind]).then(m => { this.module = m.open(this); this.common(); this.items.forEach(i => this.module.item(i)); view.redraw(); })
      .catch(e => { console.error(e); this.body.textContent = ""; element("pre", "sviz-said", this.body, e.message); });
  }
  show(i) { this.items.push(i); i.frames.push(this); if (this.clock) for (const s of i.states) if (s.at.length) this.clock.add(s.at); if (this.module) this.module.item(i); }
  // ── what every window has: its size and its place, and what can be saved of it
  common() {
    const { view, panel } = this, { words } = view, m = this.module, saved = m.picture || m.svg || m.csv ? saves(this, words.exports) : null;
    panel.section("", kit => { const row = kit.buttons(); kit.icon("large", words.large, () => { this.enlarge(); panel.fill(); }, row, this.box.classList.contains("large")); if (view.desk) view.desk.tools(this, kit, row); if (saved) kit.icon("save", words.exports, () => saved.toggle(undefined, 280, 34), row); }, true, true);
  }
  enlarge(on = !this.box.classList.contains("large")) { this.box.classList.toggle("large", on); this.view.redraw(); }
  draw() { if (this.module) try { this.module.draw(this.clock.now); } catch (e) { console.error(e); } }
}
