// ── 5. saves ─────────────────────────────────────────────────────────────────

// what saves what is seen of `of`, a window or the whole page: a small window over it, opened by a button
function saves(of, title, corner = false) {
  const { view, module: m } = of, { words } = view, panel = new Panel(of, title, corner), o = { scale: 2, light: !!m.svg, axis: of.clock.axes.length - 1 }; let said = "";
  const save = kind => async () => {
    if (of.saving) return; of.saving = true; const say = t => { said = t; panel.fill(); }; say(words.busy);
    try { await (await view.load("export")).save(of, kind, { ...o, say }); say(""); } catch (e) { console.error(e); say(e.message); } finally { of.saving = false; }
  };
  panel.section("", kit => {
    const films = of.clock.axes.map((name, k) => [k, name || "instant"]).filter(([k]) => of.clock.choices(k).length > 1); if (films.length && !films.some(([k]) => k === o.axis)) o.axis = films.at(-1)[0];
    if (m.picture) kit.select(words.size, [1, 2, 4].map(k => [k, "× " + k]), o.scale, v => { o.scale = +v; });
    if (m.svg) kit.check(words.light, o.light, v => { o.light = v; });
    if (m.picture && films.length > 1) kit.select(words.along, films, o.axis, v => { o.axis = +v; });
    const row = kit.buttons(), kinds = [m.picture && "png", m.svg && "svg", m.csv && "csv", ...(m.picture && films.length ? ["gif", "webm"] : [])].filter(Boolean);
    for (const kind of kinds) kit.button(kind === "webm" ? "WebM" : kind.toUpperCase(), save(kind), row);
    if (said) kit.text(said);
  });
  addEventListener("pointerdown", e => { if (panel.open && !of.saving && !panel.box.contains(e.target) && !e.target.closest("[data-tool=save]")) panel.toggle(false); }, true);
  return panel;
}
