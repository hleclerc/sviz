// ── 8. the same data as rows ─────────────────────────────────────────────────

// what is seen of the curves, one row per x, in order: [ [ x, [ a value or nothing per column ] ] ]
function joined(columns) {                   // [ [ d, c ] ]: the column c of the samples d
  const all = new Map();
  columns.forEach(([d, c], k) => { for (let i = 0; i < d.n; i++) { const x = d.x.a[i]; if (!all.has(x)) all.set(x, []); all.get(x)[k] = c.a[i]; } });
  return [...all.keys()].sort((a, b) => a - b).map(x => [x, all.get(x)]);
}
const nothing = v => v === undefined || v !== v;

// the tables of the page: a map has one row per y and one column per x; then the curves
function tables(view, parent, list, o, words) {
  const said = [], top = parent.scrollTop; parent.textContent = "";
  const table = heads => {
    const t = view.element("table", "", parent), head = view.element("tr", "", view.element("thead", "", t)), body = view.element("tbody", "", t);
    for (const h of heads) view.write(view.element("th", "", head), h);
    return cells => { const r = view.element("tr", "", body); for (const c of cells) view.element("td", "", r, c); };
  };
  for (const { s, d } of list.filter(({ s }) => s.map)) {
    const nx = Math.min(d.nx, COLUMNS), ny = Math.min(d.ny, ROWS), xs = Array.from({ length: nx }, (_, i) => i);
    const row = table([plain(s.item.name) || " ", ...xs.map(i => d.said("x", i))]);
    for (let j = 0; j < ny; j++) row([d.said("y", j), ...xs.map(i => { const v = d.v.a[i * d.ny + j]; return v === v ? text(v, 6) : ""; })]);
    if (nx < d.nx) said.push(words.cols(nx, d.nx)); if (ny < d.ny) said.push(words.rows(ny, d.ny, true));
  }
  const curves = list.filter(({ s }) => !s.map);
  if (curves.length) {
    const rows = joined(curves.map(({ d }) => [d, d.y])), cut = rows.slice(-ROWS), row = table([o.xlabel || "x", ...curves.map(({ s }) => s.item.name || "y")]);
    for (const [x, v] of cut) row([text(x, 10), ...curves.map((_, k) => nothing(v[k]) ? "" : text(v[k], 6))]);
    if (cut.length < rows.length) said.push(words.rows(cut.length, rows.length));
  }
  parent.scrollTop = top; return said.join(" · ");
}

// the same in CSV: a hole where there is nothing; an empty line between a map and what follows it
function csvOf(list, o, words) {
  const quoted = t => /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t, said = v => nothing(v) ? "" : typeof v === "string" ? quoted(v) : String(v), parts = [];
  for (const { d } of list.filter(({ s }) => s.map)) {
    const along = (axis, n) => Array.from({ length: n }, (_, i) => d[axis + "names"] ? d[axis + "names"][i] : d.middle(axis, i)), lines = [[`${plain(o.ylabel) || "y"} \\ ${plain(o.xlabel) || "x"}`, ...along("x", d.nx)]];
    along("y", d.ny).forEach((y, j) => lines.push([y, ...Array.from({ length: d.nx }, (_, i) => +d.v.a[i * d.ny + j].toPrecision(8))]));      // ( single precision: no digits that mean nothing )
    parts.push(lines);
  }
  const columns = [];
  for (const { s, d } of list.filter(({ s }) => !s.map)) { const name = plain(s.item.name) || "y"; columns.push([name, d, d.y]); if (d.errors) columns.push([`${name} ${words.low}`, d, d.low], [`${name} ${words.high}`, d, d.high]); }
  if (columns.length) parts.push([[plain(o.xlabel) || "x", ...columns.map(c => c[0])], ...joined(columns.map(([, d, c]) => [d, c])).map(([x, v]) => [x, ...columns.map((_, k) => v[k])])]);
  return parts.map(lines => lines.map(l => l.map(said).join() + "\n").join("")).join("\n");
}
