// sviz, the charts: curves, measures, bars and maps of values over two axes.
//
//   1. words      the texts, the style
//   2. texts      what there is room for ( the numbers and their graduations are in `numbers.js` )
//   3. Along      the cells along an axis, for the maps and the bars
//      Samples    the columns of one state of a curve, and what is drawn of them
//   4. Bars       the values of one state of bars, their places and their heights
//      Grid       the values of one state of a map
//   5. colours    what is drawn of a map
//   6. axes       what the axes go through, the room of the names
//   7. draw       the bars; the axes, the maps and their scale, the curves
//   8. rows       the same data as rows: on the page, in CSV
//      saved      the same drawing, complete in itself
//      told       what the pointer is over
//   9. open       the window: what is seen, the gestures

const WORDS = {
  en: { log: "log", table: "table", whole: "whole", out: n => `${n} value${n > 1 ? "s" : ""} ≤ 0 not shown`, display: "display", low: "low", high: "high", rows: (a, b, first) => `the ${first ? "first" : "last"} ${a} rows of ${b}`, at: "at", colours: "colours", mapLog: "logarithmic colours", ever: "same colours for all the instants", numbers: "values in the cells", stacked: "bars one on the other", ends: "values of the bars", total: "total", cols: (a, b) => `the first ${a} columns of ${b}` },
  fr: { log: "log", table: "tableau", whole: "tout voir", out: n => `${n} valeur${n > 1 ? "s" : ""} ≤ 0 non affichée${n > 1 ? "s" : ""}`, display: "affichage", low: "bas", high: "haut", rows: (a, b, first) => `les ${a} ${first ? "premières" : "dernières"} lignes sur ${b}`, at: "à", colours: "couleurs", mapLog: "couleurs logarithmiques", ever: "mêmes couleurs à tous les instants", numbers: "valeurs dans les cases", stacked: "barres empilées", ends: "valeurs des barres", total: "total", cols: (a, b) => `les ${a} premières colonnes sur ${b}` },
};

const CSS = `
.sviz-legend{margin-left:4px} .sviz-chart{position:absolute;inset:0;display:flex;flex-direction:column} .sviz-chart.fixed{position:relative}
.sviz-legend{display:flex;flex-wrap:wrap;gap:2px 12px;flex:1;min-width:0}
.sviz-window .sviz-legend button{border:0;padding:0;color:var(--sviz-fg);font-size:13px;display:inline-flex;align-items:center;gap:6px} .sviz-window .sviz-legend button[aria-pressed=false]{color:var(--sviz-dim);text-decoration:line-through}
.sviz-key{width:14px;height:0;border-top:3px solid;flex:none} .sviz-key.dash{border-top-style:dashed} .sviz-key.points{width:9px;height:9px;border:0;border-radius:50%}
.sviz-key.bars{width:11px;height:11px;border:0;border-radius:2px} .sviz-key.map{width:16px;height:9px;border:0;border-radius:2px}
.sviz-ylabel,.sviz-xlabel,.sviz-note{color:var(--sviz-dim);font-size:12px} .sviz-ylabel{padding:0 10px} .sviz-xlabel{text-align:center;padding:0 10px 6px} .sviz-note{padding:0 10px 4px} .sviz-ylabel:empty,.sviz-xlabel:empty,.sviz-note:empty{display:none}
.sviz-plot{flex:1;min-height:0;position:relative} .sviz-plot svg{position:absolute;inset:0;display:block;touch-action:pan-y;cursor:crosshair;overflow:hidden;user-select:none;-webkit-user-select:none}
.sviz-plot text{fill:var(--sviz-dim);font:12px -apple-system,system-ui,sans-serif;font-variant-numeric:tabular-nums}
.sviz-tip{position:absolute;z-index:2;display:none;pointer-events:none;white-space:nowrap;background:var(--sviz-panel);border:1px solid var(--sviz-edge);border-radius:6px;padding:5px 9px;color:var(--sviz-fg);font-size:12px}
.sviz-tip div{display:flex;align-items:center;gap:6px} .sviz-tip b{color:var(--sviz-strong);font-variant-numeric:tabular-nums} .sviz-tip .dim{color:var(--sviz-dim)}
.sviz-table{position:absolute;inset:0;overflow:auto} .sviz-table table{border-collapse:collapse;margin:0;width:auto;min-width:50%;font-size:12px;font-variant-numeric:tabular-nums}
.sviz-table th,.sviz-table td{text-align:right;padding:3px 12px;border-bottom:1px solid var(--sviz-line);color:var(--sviz-fg)} .sviz-table th{position:sticky;top:0;background:var(--sviz-bg);color:var(--sviz-dim);font-weight:500}
`;
let styled = false;
const built = new WeakMap();                // the Samples, the Bars or the Grid of each state, whatever the number of windows that show it

const T = 10, ROWS = 1000, COLUMNS = 200, RECTS = 4000, SVG = "http://www.w3.org/2000/svg";
