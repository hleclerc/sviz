// sviz, the core: follows the journal, opens the windows, keeps the instants, loads the module of a kind when that kind appears.
//
//   2. Column       a growing array of doubles
//   3. Clock, bar   the instants of one or several windows, and what moves them
//   4. Kit, Panel   a small window over a window, where everything that can be set is
//   5. saves        the one that saves what is seen
//   6. Item, Frame  what the journal said of an item, of a window
//   7. Band         what is common to the windows of a page: its instants, the navigation, which ones are seen, what is saved of them all
//   8. View         the page
//   9. follow       the journal, as it gets longer
//
// A module of windows exports `open( w )`, with
//   w.body, w.tools      the elements it fills: the window, the right of its title ( names of curves, scales of colours )
//   w.panel              `w.panel.section( name, kit => … )`: what is set for this window
//   w.nav                `w.nav.takes(e)`: this wheel is for the window, always when it is a pinch; else it is for the page, and `w.nav.pulse()` says it; `w.nav.on()`: the fingers too
//   w.options, w.settings, w.clock, w.view
// and gives back { item( i ), draw( instant ) }. `item` is called once per item, before its data or with what it already has; `draw` after
// anything that changed, at most once per frame. An item gives its data by `i.state( instant )`: { set, added }, or null when nothing is
// seen then. An instant is a list, one number per axis of the view. What it may give back too:
//   picture( { scale, light, film } )   a canvas, or the promise of one: images and films can then be saved
//   svg( { light } ), csv()             the same as texts
//   settled()                           false while something that is seen is on its way
//   twin()                              the options of another window that would show the same as this one now
//   close()                             the window goes away

const WORDS = {
  en: { running: "running", quiet: "no news for", gone: "the server does not answer", again: "This page was written again.", reload: "Load it", play: "play", large: "the whole page",
    panel: "click: the settings of this window", back: "back to its size ( Esc )", exports: "save", size: "size", light: "light background", along: "film along", busy: "a moment…", close: "close", page: "all the windows, and what is saved of the whole page", windows: "windows", whole: "save the whole page", hidden: "not shown",
    navOn: "the wheel and the fingers move the scenes; a click gives them back to the page", navOff: "the wheel and the fingers are for the page; a click gives them to the scenes ( a pinch always zooms )" },
  fr: { running: "en cours", quiet: "sans nouvelles depuis", gone: "le serveur ne répond plus", again: "Cette page a été réécrite.", reload: "La recharger", play: "dérouler", large: "toute la page",
    panel: "clic : les réglages de cette fenêtre", back: "reprendre sa taille ( Échap )", exports: "enregistrer", size: "taille", light: "fond clair", along: "film selon", busy: "un instant…", close: "fermer", page: "toutes les fenêtres, et ce qu'on enregistre de la page entière", windows: "fenêtres", whole: "enregistrer la page entière", hidden: "non affichées",
    navOn: "la molette et les doigts bougent les scènes ; un clic les rend à la page", navOff: "la molette et les doigts sont pour la page ; un clic les donne aux scènes ( le pincement agrandit toujours )" },
};

const CSS = `
:where(:root){--sviz-bg:#000;--sviz-fg:#d6d6d6;--sviz-strong:#fff;--sviz-dim:#9c9c9c;--sviz-line:#262626;--sviz-panel:#0b0b0b;--sviz-accent:#7fb4ff;--sviz-bad:#ff8a7a;--sviz-edge:#3a3a3a;
  --sviz-1:#338ced;--sviz-2:#e76624;--sviz-3:#00a888;--sviz-4:#d28e05;--sviz-5:#e24d8b;--sviz-6:#0aac23;--sviz-7:#9887ef;--sviz-8:#eb6263}
:where(:root[data-sviz-theme=light]){--sviz-bg:#fff;--sviz-fg:#222;--sviz-strong:#000;--sviz-dim:#555;--sviz-line:#ddd;--sviz-panel:#f7f7f7;--sviz-accent:#2266cc;--sviz-bad:#b3261e;--sviz-edge:#bbb}
.sviz-page,.sviz-window{color-scheme:dark} :where(:root[data-sviz-theme=light]) :is(.sviz-page,.sviz-window){color-scheme:light}
.sviz-page{box-sizing:border-box;min-height:100%;display:flex;flex-direction:column;gap:8px;padding:8px}
.sviz-grid{flex:1;min-height:0;display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr));grid-auto-rows:minmax(260px,1fr)}
@media (min-width:914px) and (max-width:1362px){.sviz-grid>:last-child:nth-child(2n+3){grid-column:1/-1}}
.sviz-window{box-sizing:border-box;min-width:0;display:flex;flex-direction:column;border:1px solid var(--sviz-line);border-radius:8px;background:var(--sviz-bg);color:var(--sviz-fg);
  font:13px/1.4 -apple-system,system-ui,sans-serif;position:relative}
.sviz-window.large{position:fixed!important;inset:calc(8px + var(--sviz-top,0px)) 8px 8px!important;z-index:60!important;width:auto!important;height:auto!important}
.sviz-place{margin:1em 0}
.sviz-head{display:flex;flex-wrap:wrap;align-items:center;gap:3px 6px;padding:6px 8px 2px;min-height:24px;box-sizing:border-box;z-index:4}
.sviz-place .sviz-window:not(.over) .sviz-head{padding-right:40px} .sviz-window.large:not(.over) .sviz-head{padding-right:72px} .sviz-icons{position:absolute;right:7px;top:6px;z-index:5;display:flex;gap:5px}
.sviz-window.over .sviz-head{position:absolute;left:0;top:0;max-width:calc(100% - 40px);pointer-events:none} .sviz-window.over.large .sviz-head{max-width:calc(100% - 72px)} .sviz-window.over .sviz-head>*{pointer-events:auto}
.sviz-title{font-weight:600;color:var(--sviz-strong);padding:1px 7px;border-radius:5px;background:color-mix(in srgb,var(--sviz-bg) 70%,transparent);cursor:pointer;user-select:none;-webkit-user-select:none} .sviz-title:focus-visible{outline:1px solid var(--sviz-dim)}
.sviz-title::after{content:"▾";margin-left:5px;font-weight:400;color:var(--sviz-dim);opacity:0;transition:opacity .12s} .sviz-title:empty::after{content:"⠿";margin:0} .sviz-window:hover .sviz-title::after,.sviz-title:focus-visible::after,.sviz-window.open .sviz-title::after{opacity:1} @media (hover:none){.sviz-title::after{opacity:1}}
.sviz-window .sviz-icon{padding:2px 5px;line-height:0;opacity:0;transition:opacity .12s;background:color-mix(in srgb,var(--sviz-bg) 70%,transparent)} .sviz-icon svg{width:14px;height:14px}
.sviz-window:hover .sviz-icon,.sviz-icon:focus-visible,.sviz-window .sviz-icon.pulse,.sviz-window.open .sviz-icon,.sviz-window.large .sviz-icon{opacity:1} @media (hover:none){.sviz-window .sviz-icon{opacity:1}} .sviz-window:not(.large) .sviz-small{display:none}
.sviz-tools{display:contents} .sviz-news{color:var(--sviz-dim);font-size:12px} .sviz-news:empty{display:none}
.sviz-panel{position:absolute;right:8px;top:34px;z-index:30;display:flex;flex-direction:column;width:264px;max-width:calc(100% - 16px);overflow:auto;scrollbar-width:thin;scrollbar-color:var(--sviz-line) transparent;box-sizing:border-box;padding:0 12px 10px;
  background:color-mix(in srgb,var(--sviz-panel) 94%,transparent);border:1px solid var(--sviz-edge);border-radius:8px;box-shadow:0 6px 22px #0007;color:var(--sviz-fg);font:12px/1.4 -apple-system,system-ui,sans-serif}
.sviz-grip{position:sticky;top:0;z-index:1;display:flex;align-items:center;justify-content:space-between;margin:0 -12px;padding:5px 8px 5px 12px;cursor:grab;touch-action:none;background:var(--sviz-panel);color:var(--sviz-dim);user-select:none;-webkit-user-select:none} .sviz-panel .sviz-grip button{border:0;padding:0 4px} .sviz-panel .sviz-grip select{border:0;padding:0;background:none;color:var(--sviz-strong);font-weight:600;max-width:80%;field-sizing:content;cursor:pointer}
.sviz-panel details{display:block;margin:0;padding:0;border:0;background:none} .sviz-panel summary{cursor:pointer;color:var(--sviz-strong);font-weight:600;padding:5px 0 3px;margin:0} .sviz-fields{display:flex;flex-direction:column;gap:6px;padding:2px 0 6px}
.sviz-row{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0;color:var(--sviz-fg);font-size:12px;font-weight:400} .sviz-row>span:first-child:empty{display:none}
.sviz-panel input[type=range]{width:120px;accent-color:var(--sviz-accent);margin:0} .sviz-panel input[type=checkbox]{accent-color:var(--sviz-accent);margin:0}
.sviz-panel input[type=number]{width:72px} .sviz-panel input[type=number],.sviz-panel select{font:12px -apple-system,system-ui,sans-serif;color:var(--sviz-fg);background:var(--sviz-bg);border:1px solid var(--sviz-line);border-radius:5px;padding:1px 4px;margin:0;max-width:12em}
.sviz-panel .sviz-buttons .sviz-tool{padding:3px 5px;line-height:0} .sviz-tool svg{width:15px;height:15px;display:block} .sviz-panel p{margin:2px 0 0;color:var(--sviz-dim)} .sviz-buttons{display:flex;flex-wrap:wrap;gap:5px}
.sviz-group{display:inline-flex} .sviz-panel .sviz-group button{border-radius:0;margin-left:-1px} .sviz-panel .sviz-group button:first-child{border-radius:5px 0 0 5px} .sviz-panel .sviz-group button:last-child{border-radius:0 5px 5px 0} .sviz-panel .sviz-group button[aria-pressed=true]{position:relative;z-index:1}
.sviz-news.live::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:5px;background:var(--sviz-accent)}
.sviz-body{flex:1;min-height:0;position:relative}
.sviz-bar{display:flex;align-items:center;gap:10px;padding:4px 10px;color:var(--sviz-fg);font:13px -apple-system,system-ui,sans-serif} .sviz-bar input{flex:1;min-width:0;accent-color:var(--sviz-accent)}
.sviz-top{position:sticky;top:8px;z-index:45;display:flex;align-items:flex-start;gap:8px;background:var(--sviz-bg);color-scheme:inherit} .sviz-bars{flex:1;min-width:0} .sviz-common{display:flex;gap:5px;padding:4px 2px} .sviz-common.still .sviz-nav,.sviz-window.large .sviz-nav{display:none}
.sviz-top .sviz-icon span:empty{display:none} .sviz-top .sviz-icon{display:flex;align-items:center;gap:4px;padding:2px 5px;min-height:20px;background:color-mix(in srgb,var(--sviz-bg) 70%,transparent)} .sviz-top:has([data-bars="0"]){height:0;margin-bottom:-8px} .sviz-top:has([data-bars="0"]) .sviz-common{position:absolute;right:5px;top:3px}
.sviz-top:has([data-bars="0"])~.sviz-grid .sviz-window.corner:not(.large):not(.over) .sviz-head{padding-right:76px} .sviz-top:has([data-bars="0"])~.sviz-grid .sviz-window.corner:not(.large).over .sviz-head{max-width:calc(100% - 76px)}
.sviz-bar output{min-width:6em;font-variant-numeric:tabular-nums}
:is(.sviz-window,.sviz-top,.sviz-again) button{font:12px -apple-system,system-ui,sans-serif;color:var(--sviz-dim);background:none;border:1px solid var(--sviz-line);border-radius:5px;padding:1px 8px;margin:0;cursor:pointer}
:is(.sviz-window,.sviz-top,.sviz-again) button:hover{color:var(--sviz-fg);border-color:var(--sviz-dim)}
:is(.sviz-window,.sviz-top) button[aria-pressed=true]{color:var(--sviz-strong);border-color:var(--sviz-accent)}
:is(.sviz-window,.sviz-top) .sviz-nav.pulse{color:var(--sviz-strong);border-color:var(--sviz-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--sviz-accent) 45%,transparent)}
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

// what is dragged by `e`: `move( dx, dy, what `start` gave, the event )`, then `end`; `click` when it did not move. The buttons in it stay buttons
export function drag(e, { start, move, end, click }) {
  e.style.touchAction = "none";
  e.addEventListener("pointerdown", d => {
    if (d.button || d.target !== e && d.target.closest("button,select,input,a")) return;
    const from = start ? start(d) : null; if (from === false) return; d.preventDefault(); d.stopPropagation(); let far = false;
    const go = m => { if (m.pointerId !== d.pointerId) return; far ||= Math.hypot(m.clientX - d.clientX, m.clientY - d.clientY) > 4; if (far && move) move(m.clientX - d.clientX, m.clientY - d.clientY, from, m); };
    const stop = m => { if (m.pointerId !== d.pointerId) return; for (const k of ["pointermove", "pointerup", "pointercancel"]) removeEventListener(k, k === "pointermove" ? go : stop); if (far) { hush(); if (end) end(m, from); } else if (click && m.type === "pointerup") click(m); };
    addEventListener("pointermove", go); addEventListener("pointerup", stop); addEventListener("pointercancel", stop);
  });
}

const hush = () => { const no = e => { e.stopPropagation(); e.preventDefault(); }; addEventListener("click", no, true); setTimeout(() => removeEventListener("click", no, true)); };      // the click that a browser makes of the end of a drag

const sleep = ms => new Promise(ok => setTimeout(ok, ms));
const short = v => String(+v.toPrecision(6));
const TYPES = { f8: Float64Array, f4: Float32Array, f2: Uint16Array, i4: Int32Array, u2: Uint16Array, u1: Uint8Array }, KEPT = 400e6;      // ( bytes of arrays kept in memory )

// the content of a file of `data/`, as the journal says it is written
async function decoded(c, bytes) {
  const T = TYPES[c.type];
  if (c.pack) {                              // deflated, the first byte of every number, then the second…
    const b = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer()), k = T.BYTES_PER_ELEMENT, n = b.length / k, o = new Uint8Array(b.length);
    for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) o[i * k + j] = b[j * n + i];
    bytes = o.buffer;
  }
  const a = new T(bytes);
  if (!c.step) return { a, type: c.type, shape: c.shape };
  const v = new Float32Array(a.length), d = c.step.length;
  for (let i = 0; i < a.length; i++) v[i] = a[i] === 65535 ? NaN : c.lo[i % d] + c.step[i % d] * a[i];
  return { a: v, type: "f4", shape: c.shape };
}

const named = c => c.from === undefined ? c.file : `${c.file} ${c.from}`;
const bytesOf = (r, file) => { if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`); return r.arrayBuffer(); };
