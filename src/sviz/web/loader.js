// What a page holds itself: take the modules, from the first address that gives the file this page was made with.
(() => {
  const pin = JSON.parse(document.getElementById("sviz").textContent), loaded = {};

  // dark, light, or that of who shows the page: the background around it, when it is in the page of the same site, which becomes the one here too; else the
  // system. Followed as it changes
  const wanted = new URLSearchParams(location.search).get("theme") || pin.theme, root = document.documentElement, themed = dark => { root.dataset.svizTheme = dark ? "dark" : "light"; };
  if (wanted !== "auto") themed(wanted !== "light");
  else {
    let host = pin.embedded ? document : null; try { if (!host && parent !== window) host = parent.document; } catch { }
    const system = matchMedia("(prefers-color-scheme: dark)");
    const read = () => {
      for (const e of host ? [host.body, host.documentElement] : []) {
        const c = e && /^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/.exec(getComputedStyle(e).backgroundColor);
        if (!c || c[4] === "0") continue;
        if (!pin.embedded) for (const name of ["--sviz-bg", "background"]) root.style.setProperty(name, `rgb(${c.slice(1, 4)})`);
        return themed(+c[1] + +c[2] + +c[3] < 382);
      }
      themed(system.matches);
    };
    read(); system.addEventListener("change", read);
    if (host) { new MutationObserver(() => { read(); setTimeout(read, 400); }).observe(host.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-theme"] }); if (!host.body) host.addEventListener("DOMContentLoaded", read); }
  }

  // the browser compares the content with `integrity` and refuses any other, wherever it comes from; once it is taken, `import`
  // gives that same module, without another request
  const script = (url, integrity) => new Promise((ok, no) => {
    const s = document.createElement("script");
    Object.assign(s, { type: "module", crossOrigin: "anonymous", integrity, src: url, onload: ok, onerror: no });
    document.head.append(s);
  });

  const load = name => loaded[name] ??= (async () => {
    const m = pin.modules[name];
    if (!m) throw new Error(`no module "${name}" in this page`);
    const tried = pin.from.map(from => new URL(from + m.file, document.baseURI).href);
    for (const url of tried) {
      try { await script(url, m.integrity); } catch { continue; }
      return import(url);
    }
    throw new Error(`module "${name}": absent, or not the file this page was made with ( ${tried.join(" , ")} )`);
  })();

  const say = text => {
    const places = document.querySelectorAll(".sviz-place");
    for (const p of places.length ? places : pin.embedded ? [] : [document.body])
      p.insertAdjacentHTML("beforeend", "<pre class=sviz-said style='white-space:pre-wrap;padding:1em;color:#ff8a7a'></pre>"), p.lastChild.textContent = text;
  };

  const start = () => {
    if (location.protocol === "file:") {
      const dir = decodeURIComponent(location.pathname.replace(/\/[^/]*$/, ""));
      return say(pin.lang === "fr"
        ? `Cette page lit ses données à côté d'elle : il lui faut un serveur.\n\n    errand open "${dir}"\n\nou\n\n    python3 -m http.server --bind 127.0.0.1 --directory "${dir}"`
        : `This page reads its data beside it: it needs a server.\n\n    errand open "${dir}"\n\nor\n\n    python3 -m http.server --bind 127.0.0.1 --directory "${dir}"`);
    }
    load("core").then(core => core.start(pin, load)).catch(e => { console.error(e); say(e.message); });
  };
  document.readyState === "loading" ? addEventListener("DOMContentLoaded", start) : start();
})();
