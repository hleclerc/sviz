// ── 2. texts ─────────────────────────────────────────────────────────────────

function within(t, width) {                  // the beginning of a text, as much as there is room for
  if (wide(t) <= width) return t;
  while (t && wide(t + "…") > width) t = t.slice(0, -1);
  return t + "…";
}
const plain = t => (t || "").replace(/\\\(|\\\)|\$\$/g, "").trim();      // a text without its marks of formulas
