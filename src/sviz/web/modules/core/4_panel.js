// ── 4. Kit, Panel ────────────────────────────────────────────────────────────

class Kit {                                  // the rows of a panel; what is chosen rebuilds it, what slides does not
  constructor(parent, again) { this.box = element("div", "sviz-fields", parent); this.again = again; }
  row(name) { const r = element("label", "sviz-row", this.box); element("span", "", r, name); return r; }
  check(name, on, change) { const i = element("input", "", this.row(name)); i.type = "checkbox"; i.checked = on; i.onchange = () => { change(i.checked); this.again(); }; return i; }
  range(name, lo, hi, value, change) { const i = element("input", "", this.row(name)); Object.assign(i, { type: "range", min: lo, max: hi, step: "any" }); i.value = value; i.oninput = () => change(+i.value); return i; }
  number(parent, value, change) { const i = element("input", "", parent); Object.assign(i, { type: "number", step: "any", value: +value.toPrecision(4) }); i.onchange = () => { if (i.value !== "") change(+i.value); }; return i; }
  select(name, choices, value, change, parent = this.row(name)) { const e = element("select", "", parent); for (const [v, text] of choices) element("option", "", e, text).value = v; e.value = value; e.setAttribute("aria-label", name); e.onchange = () => { change(e.value); this.again(); }; return e; }
  choice(choices, value, change) { const g = element("div", "sviz-group", this.box); for (const [v, text] of choices) { const b = this.button(text, () => { change(v); this.again(); }, g); b.setAttribute("aria-pressed", v === value); b.dataset.value = v; } return g; }
  button(text, click, parent = this.box, pressed) { const b = element("button", "", parent, text); b.type = "button"; b.onclick = click; if (pressed !== undefined) b.setAttribute("aria-pressed", pressed); return b; }
  icon(name, title, click, parent = this.box, pressed) { const b = this.button("", click, parent, pressed); b.className = "sviz-tool"; b.dataset.tool = name; b.innerHTML = ICONS[name]; b.title = title; b.setAttribute("aria-label", title); return b; }
  buttons() { return element("div", "sviz-buttons", this.box); }
  text(t) { return element("p", "", this.box, t); }
}

class Panel {                                // over a window, moved by its top
  constructor(frame, title, corner = false) { Object.assign(this, { frame, title, corner, box: null, sections: [], closed: new Set() }); }
  section(name, fill, open = true, first = false) { this.sections[first ? "unshift" : "push"]({ name, fill }); if (!open) this.closed.add(name); this.fill(); this.within(); }
  get open() { return !!this.box; }
  toggle(on = !this.box, x, y) {
    const main = this === this.frame.panel;
    if (!on) { if (this.box) this.box.remove(); this.box = null; if (main) this.frame.box.classList.remove("open"); return; }
    if (this.box) return;
    this.box = element("div", "sviz-panel", this.frame.box); this.box.addEventListener("keydown", e => { if (e.key === "Escape") { e.stopPropagation(); this.toggle(false); } });
    const grip = element("div", "sviz-grip", this.box), { view } = this.frame; this.head = element("span", "", grip); this.content = element("div", "", this.box);
    const close = element("button", "", grip, "✕"); close.type = "button"; close.title = view.words.close; close.setAttribute("aria-label", close.title); close.onclick = () => this.toggle(false);
    drag(grip, { start: () => [this.box.offsetLeft, this.box.offsetTop], move: (dx, dy, [a, b]) => Object.assign(this.box.style, { left: a + dx + "px", top: b + dy + "px", right: "auto", bottom: "auto" }) });
    if (main) this.frame.box.classList.add("open");
    this.fill(); this.place(x, y);
  }
  place(x = Infinity, y = 34) {                     // it may go past a low window, not past the page one sees
    const r = this.frame.box.getBoundingClientRect(); if (this.corner) { const b = this.frame.icons.getBoundingClientRect().bottom; return Object.assign(this.box.style, { top: b - r.top + 6 + "px", right: 0, maxHeight: innerHeight - b - 14 + "px" }); }
    const high = Math.max(r.height - y - 8, 340), top = Math.min(y, Math.max(8 - r.top, innerHeight - 8 - r.top - Math.min(high, this.box.scrollHeight + 2)));
    Object.assign(this.box.style, { maxHeight: Math.min(high, innerHeight - 16) + "px", top: top + "px", left: Math.max(4, Math.min(x, r.width - this.box.offsetWidth - 8)) + "px", right: "auto" });
  }
  within() {                                 // a section that comes once it is open makes it longer: up, if the page no longer holds it
    if (!this.box || this.corner) return; const past = this.box.getBoundingClientRect().bottom - (innerHeight - 8); if (past > 0) this.box.style.top = this.box.offsetTop - past + "px";
  }
  fill() {
    if (!this.box) return; const top = this.box.scrollTop, { view } = this.frame, main = this === this.frame.panel; this.content.textContent = "";
    const shows = main && view.desk && view.desk.contents(this.frame); if (shows) { if (shows.outerHTML !== this.head.outerHTML) { this.head.replaceWith(shows); this.head = shows; } } else view.write(this.head, this.title);
    for (const s of this.sections) {
      let parent = this.content;
      if (s.name) { parent = element("details", "", this.content); element("summary", "", parent, s.name); parent.open = !this.closed.has(s.name); parent.ontoggle = () => { parent.open ? this.closed.delete(s.name) : this.closed.add(s.name); }; }
      const kit = new Kit(parent, () => this.fill()); s.fill(kit); if (!kit.box.childElementCount) (s.name ? parent : kit.box).remove();
    }
    this.box.scrollTop = top;
  }
}
