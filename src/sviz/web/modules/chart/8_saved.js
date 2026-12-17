// ── 8 b. what is saved: the same drawing, complete in itself: its colours said, its title, its names ──

const LIGHT = { "--sviz-bg": "#ffffff", "--sviz-fg": "#222222", "--sviz-strong": "#000000", "--sviz-dim": "#555555", "--sviz-line": "#dddddd", "--sviz-accent": "#2266cc" };
const SAVED = "Helvetica, Arial, sans-serif";

// `root` as it was just drawn at the place `p`, under the title `name` and the names of the `series` seen. `light`: whatever the page; `film`: with the instant
function savedOf(root, p, { name, series, xlabel, ylabel, light, film }) {
  const { W, H } = p, style = getComputedStyle(root), colour = v => v.replace(/var\((--[\w-]+)\)/g, (_, n) => light && LIGHT[n] || style.getPropertyValue(n).trim());
  const top = 30 + (ylabel ? 18 : 0), all = top + H + (xlabel ? 22 : 0), copy = root.cloneNode(true), out = document.createElementNS(SVG, "svg");
  for (const [k, v] of Object.entries({ xmlns: SVG, width: W, height: all, viewBox: `0 0 ${W} ${all}`, "font-family": SAVED, "font-size": 12 })) out.setAttribute(k, v);
  svg("rect", { width: W, height: all, fill: "var(--sviz-bg)" }, out);
  let x = 10;
  const write = (t, more) => { svg("text", { x, y: 19, fill: "var(--sviz-fg)", "font-size": 13, ...more }, out, plain(t)); x += wide(plain(t), `${more ? "bold " : ""}13px ${SAVED}`) + 14; };
  if (name) write(name, { fill: "var(--sviz-strong)", "font-weight": "bold" });
  series.forEach((s, k) => {
    if (s.map) svg("rect", { x, y: 10, width: 16, height: 9, rx: 2, fill: gradient(out, `sviz-key-${k}`, s.look.map) }, out);
    else if (s.bars) svg("rect", { x: x + 1, y: 9, width: 11, height: 11, rx: 2, fill: s.color, ...(s.dash ? { "fill-opacity": .5 } : {}) }, out);
    else if (s.item.kind === "points") svg("circle", { cx: x + 7, cy: 15, r: 4.5, fill: s.color }, out);
    else svg("path", { d: `M${x} 15h14`, stroke: s.color, "stroke-width": 3, ...(s.dash ? { "stroke-dasharray": "5 3" } : {}) }, out);
    x += 20; write(s.item.name);
  });
  if (ylabel) svg("text", { x: 10, y: 38, fill: "var(--sviz-dim)" }, out, plain(ylabel));
  if (xlabel) svg("text", { x: p.L + p.w / 2, y: all - 8, fill: "var(--sviz-dim)", "text-anchor": "middle" }, out, plain(xlabel));
  for (const e of copy.querySelectorAll(film ? ".sviz-mark" : ".sviz-mark,.sviz-now")) e.remove(); for (const a of ["style", "role", "aria-label"]) copy.removeAttribute(a);
  for (const t of copy.querySelectorAll("text")) t.setAttribute("fill", "var(--sviz-dim)"); copy.setAttribute("y", top); out.append(copy);
  for (const e of out.querySelectorAll("*")) for (const a of ["fill", "stroke"]) if (e.hasAttribute(a)) e.setAttribute(a, colour(e.getAttribute(a)));
  return { text: new XMLSerializer().serializeToString(out), W, H: all };
}

async function painted({ text, W, H }, k) {  // on a canvas, k times the size
  const url = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" })), i = new Image(), c = document.createElement("canvas");
  try { i.src = url; await i.decode(); } finally { URL.revokeObjectURL(url); }
  c.width = Math.round(W * k); c.height = Math.round(H * k); c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); return c;
}
