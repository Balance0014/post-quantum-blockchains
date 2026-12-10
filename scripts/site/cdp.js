/* Shared by shots.js and og_cards.js: the built site served at its base path, a headless Chrome, and a minimal DevTools client.
   Needs Chrome (CHROME=path, else the usual install) and Node 22 or newer (WebSocket). */
"use strict";
const fs = require("fs");
const path = require("path");
const http = require("http");
const os = require("os");
const { spawn } = require("child_process");

const CHROME = process.env.CHROME || (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "google-chrome");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".xml": "application/xml", ".txt": "text/plain" };

/* the built site, served at its base path, so its absolute links resolve */
function serve(site, base) {
  site = path.resolve(site);
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]);
    if (!p.startsWith(base)) { res.writeHead(404); return res.end(); }
    p = path.join(site, p.slice(base.length));
    if (!p.startsWith(path.resolve(site))) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, "index.html");
    if (!fs.existsSync(p)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": TYPES[path.extname(p)] || "application/octet-stream" });
    fs.createReadStream(p).pipe(res);
  });
  return new Promise((ok) => srv.listen(0, "127.0.0.1", () => ok(srv)));
}

function chrome() {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), "pq-chrome-"));
  const cp = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${prof}`, "--hide-scrollbars", "--no-first-run",
    "--no-default-browser-check", "--disable-gpu", "--font-render-hinting=none", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  return new Promise((ok, fail) => {
    let err = "";
    const t = setTimeout(() => fail(new Error("Chrome did not start:\n" + err)), 30000);
    cp.stderr.on("data", (d) => {
      err += d;
      const m = /DevTools listening on (ws:\/\/\S+)/.exec(err);
      if (m) { clearTimeout(t); ok({ cp, ws: m[1], prof }); }
    });
    cp.on("exit", (c) => fail(new Error(`Chrome exited (${c}):\n${err}`)));
  });
}

/* a minimal DevTools client: one page session over the browser's socket */
function cdp(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const wait = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && wait.has(m.id)) { const [ok, fail] = wait.get(m.id); wait.delete(m.id); m.error ? fail(new Error(JSON.stringify(m.error))) : ok(m.result); }
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, fail) => { const i = ++id; wait.set(i, [ok, fail]); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
  return new Promise((ok) => { ws.onopen = () => ok({ send, close: () => ws.close() }); });
}

/* stop Chrome and the server, and remove Chrome's profile */
async function stop(c, srv, br) {
  c.close(); srv.close();
  await new Promise((ok) => { br.cp.once("exit", ok); br.cp.kill(); setTimeout(ok, 5000); });
  try { fs.rmSync(br.prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { /* the system cleans its temp folder */ }
}

module.exports = { serve, chrome, cdp, stop };
