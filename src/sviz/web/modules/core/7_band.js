// ── 7. Band ──────────────────────────────────────────────────────────────────

class Band {                                 // at the top of the page; it holds what a window holds ( view, clock, name, module, panel ), for all of them together
  constructor(view, page) {
    const { words } = view, box = element("div", "sviz-top", page), shown = f => f.box && f.box.style.display !== "none"; this.bars = element("div", "sviz-bars", box); this.bars.dataset.bars = 0;
    const icons = element("div", "sviz-common", box), icon = (name, title, click) => { const b = element("button", "sviz-icon sviz-" + name, icons); b.type = "button"; b.innerHTML = ICONS[name]; b.title = title; b.setAttribute("aria-label", title); b.onclick = click; return b; };
    Object.assign(this, { view, box, icons, name: document.title, clock: view.clock, panel: new Panel(this, words.windows, true) });
    this.all = icon("all", words.page, () => { this.saved.toggle(false); this.panel.toggle(); }); this.number = element("span", "", this.all); this.nav = icon("nav", "", () => view.navigate(!view.navigates));
    this.module = { picture: async o => (await view.load("export")).page(view, o), settled: () => [...view.frames.values()].every(f => !shown(f) || !f.module || !f.module.settled || f.module.settled()) };
    this.panel.section("", kit => { if (view.desk) view.desk.list(kit); const b = kit.button(words.whole, () => { this.panel.toggle(false); this.saved.toggle(true); }); b.dataset.tool = "save"; }); this.saved = saves(this, words.whole, true);
    const still = () => { icons.classList.toggle("still", this.still = window.self === window.top && document.documentElement.scrollHeight <= innerHeight + 1); }; new ResizeObserver(() => requestAnimationFrame(still)).observe(page); new ResizeObserver(() => requestAnimationFrame(() => page.style.setProperty("--sviz-top", box.offsetHeight ? box.offsetHeight + 8 + "px" : "0px"))).observe(box);      // ( a window that takes all the page leaves the instants )
    addEventListener("resize", still); still();
  }
  count(n) { this.number.textContent = n || ""; this.all.title = this.view.words.page + (n ? ` ( ${n} ${this.view.words.hidden} )` : ""); }
}
