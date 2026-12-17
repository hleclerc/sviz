// ── 9. follow ────────────────────────────────────────────────────────────────

const duration = s => s < 100 ? `${Math.round(s)} s` : s < 6000 ? `${Math.round(s / 60)} min` : s < 172800 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 86400)} d`;

// the page and its journal were written again: the new page is loaded once it is there; a page with answers being written is asked first
// ( "reload" renews the copy the browser keeps: a server that dates files to the second would say an index.html just written again is
// the same as before )
async function again(view) {
  for (let pause = 1000; ; await sleep(pause = Math.min(10000, pause * 1.3))) {
    try {
      const first = (await (await fetch("view.jsonl", { cache: "no-store" })).text()).split("\n")[0], id = JSON.parse(first).id;
      if (id === view.pin.id || !(await (await fetch(location.href, { cache: "reload" })).text()).includes(id)) continue;
    } catch { continue; }
    if (!view.pin.embedded) return location.reload();
    const box = element("div", "sviz-again", document.body, view.words.again);
    element("button", "", box, view.words.reload).onclick = () => location.reload();
    return;
  }
}

async function follow(view) {
  const OVERLAP = 64;                        // bytes asked again each time: the same as before, or it is another journal
  let tail = new Uint8Array(0), at = 0, rest = new Uint8Array(0), pause = 300, checked = false;
  for (; ;) {
    let grown = false, age = null;
    try {
      const r = await fetch("view.jsonl", { headers: { Range: `bytes=${at - tail.length}-` }, cache: "no-store" });
      if (r.status === 404 || r.status === 416) { if (at) return again(view); throw new Error("no journal yet"); }
      if (!r.ok) throw new Error(`view.jsonl: HTTP ${r.status}`);
      let b = new Uint8Array(await r.arrayBuffer());
      if (r.status !== 206) b = b.subarray(at - tail.length);      // a server without ranges gives it all each time
      if (b.length < tail.length || tail.some((v, i) => v !== b[i])) return again(view);
      const modified = Date.parse(r.headers.get("Last-Modified")), now = Date.parse(r.headers.get("Date"));
      if (modified && now) age = (now - modified) / 1000;
      b = b.subarray(tail.length);
      if (b.length) {
        grown = true; at += b.length;
        const seen = new Uint8Array(tail.length + b.length); seen.set(tail); seen.set(b, tail.length); tail = seen.slice(-OVERLAP);
        const all = new Uint8Array(rest.length + b.length); all.set(rest); all.set(b, rest.length);
        const cut = all.lastIndexOf(10) + 1; rest = all.slice(cut);             // a line still being written waits for its end
        for (const text of new TextDecoder().decode(all.subarray(0, cut)).split("\n")) {
          if (!text) continue;
          const line = JSON.parse(text);
          if (!checked) { checked = true; if (line.id !== view.pin.id) return again(view); }
          else if (line.end) { view.say("", false); view.redraw(); document.documentElement.dataset.sviz = "ended"; return; }
          else view.take(line);
        }
        view.redraw();
      }
      const quiet = age !== null && age > 60;
      view.say(quiet ? `${view.words.quiet} ${duration(age)}` : view.words.running, !quiet);
    } catch (e) {
      if (e instanceof SyntaxError) throw e;
      view.say(view.words.gone, false);
    }
    pause = grown ? 300 : Math.min(5000, pause * 1.3);
    await sleep(document.hidden ? 5000 : pause);
  }
}

export async function start(pin, load) {
  const view = window.svizView = new View(pin, load);
  for (const name of Object.keys(pin.profile)) load(name).then(m => m.start && m.start(view, pin.profile[name])).catch(e => console.error(e));
  if (pin.id) await follow(view);
}
