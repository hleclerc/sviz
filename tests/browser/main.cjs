// A browser for the tests: the Chromium of Electron, its window hidden, its profile empty and thrown away. One JSON order per line on
// the standard input, one answer per line on the standard output.
const { app, BrowserWindow } = require("electron"), fs = require("fs"), os = require("os"), path = require("path"), readline = require("readline");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "sviz-tests-"));
app.setPath("userData", profile); app.dock && app.dock.hide();
app.on("window-all-closed", () => { }); app.on("quit", () => fs.rmSync(profile, { recursive: true, force: true }));

app.whenReady().then(() => {
  let win, said = [];
  const orders = {
    async open({ url, width = 900, height = 600 }) {
      if (win) win.destroy();
      said = []; win = new BrowserWindow({ show: false, width, height, useContentSize: true, webPreferences: { backgroundThrottling: false, sandbox: true, partition: "t" + Math.random() } });
      win.webContents.on("console-message", e => { if (e.level === "error" || e.level === "warning") said.push(e.message); });
      await win.loadURL(url);
    },
    js: ({ code }) => win.webContents.executeJavaScript(code),
    mouse: ({ events }) => { for (const e of events) win.webContents.sendInputEvent(e); },
    said: () => said,
    async shot({ file }) { fs.writeFileSync(file, (await win.webContents.capturePage()).toPNG()); },
  };
  console.log("SVIZ " + JSON.stringify({ ok: true }));
  readline.createInterface({ input: process.stdin }).on("line", async line => {
    const o = JSON.parse(line); let r;
    try { r = { ok: true, value: await orders[o.do](o) }; } catch (e) { r = { ok: false, error: String(e.message || e) }; }
    console.log("SVIZ " + JSON.stringify(r));
  }).on("close", () => app.quit());
});
