#!/usr/bin/env node
/* Renders the downloadable images of one built site: every home chart (PNG at twice the size, and SVG) and every chain's
   share card (1200 x 630 PNG, and SVG), in English and Chinese, each with the credit lines, the chart ID and the logo that
   the home page lays out under ?shot=1 (scripts/site/app.js, buildShots).

   Usage: node scripts/site/shots.js <built site folder> <output folder> [base path]
   Called by scripts/archive.py. Needs Chrome (CHROME=path, else the usual install) and Node 22 or newer (WebSocket). */
"use strict";
const fs = require("fs");
const path = require("path");
const http = require("http");
const os = require("os");
const { spawn } = require("child_process");

const [site, outDir, base = "/post-quantum-blockchains/"] = process.argv.slice(2);
if (!site || !outDir) { console.error("usage: shots.js <site> <out> [base]"); process.exit(2); }
const CHROME = process.env.CHROME || (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "google-chrome");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".xml": "application/xml", ".txt": "text/plain" };

/* the built site, served at its base path, so its absolute links resolve */
function serve() {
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
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), "pq-shots-"));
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

/* DOM to SVG, run inside the page: boxes, borders, rings, inline SVG, images and text lines, positioned as laid out.
   Text keeps its measured width (textLength), so the layout holds where the reader lacks the font. */
function toSVG(root) {
  const R = root.getBoundingClientRect(), ox = R.left, oy = R.top, W = Math.ceil(R.width), H = Math.ceil(R.height);
  const out = [], defs = [];
  let clips = 0;
  const f = (n) => Math.round(n * 100) / 100;
  const xe = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const cv = document.createElement("canvas"); cv.width = cv.height = 1;
  const cx = cv.getContext("2d", { willReadFrequently: true }), memo = {};
  const col = (c) => {
    if (!c || c === "transparent" || c === "none") return null;
    if (c in memo) return memo[c];
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1);
    const d = cx.getImageData(0, 0, 1, 1).data;
    return (memo[c] = d[3] === 0 ? null : { hex: "#" + [d[0], d[1], d[2]].map((x) => x.toString(16).padStart(2, "0")).join(""), a: Math.round((d[3] / 255) * 1000) / 1000 });
  };
  const paint = (k, c, op) => c ? ` ${k}="${c.hex}"${c.a * op < 0.999 ? ` ${k}-opacity="${f(c.a * op)}"` : ""}` : "";
  const radius = (v, w, h) => { const n = parseFloat(v) || 0; return Math.min(String(v).endsWith("%") ? (n / 100) * Math.min(w, h) : n, w / 2, h / 2); };
  const rect = (x, y, w, h, rx, attrs) => `<rect x="${f(x)}" y="${f(y)}" width="${f(Math.max(0, w))}" height="${f(Math.max(0, h))}"${rx > 0 ? ` rx="${f(rx)}"` : ""}${attrs}/>`;
  /* box-shadow rings ("0 0 0 2px colour", optionally inset); blurred shadows are left out */
  const rings = (bs) => bs && bs !== "none" ? bs.split(/,(?![^(]*\))/).map((s) => {
    const c = (/(rgba?|color|oklch|lab|lch|hsla?)\([^)]*\)|#[0-9a-f]{3,8}/i.exec(s) || [""])[0];
    const n = s.replace(c, "").trim().split(/\s+/).filter((x) => /px$/.test(x)).map(parseFloat);
    return n.length >= 4 && !n[0] && !n[1] && !n[2] && n[3] > 0 ? { c: col(c), spread: n[3], inset: /inset/.test(s) } : null;
  }).filter((r) => r && r.c) : [];
  function walk(el, op) {
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || cs.visibility === "collapse") return;
    op *= +cs.opacity;
    if (op < 0.01) return;
    const r = el.getBoundingClientRect(), x = r.left - ox, y = r.top - oy, w = r.width, h = r.height;
    if (el instanceof SVGSVGElement) {
      const c = el.cloneNode(true);
      [["x", x], ["y", y], ["width", w], ["height", h]].forEach(([k, v]) => c.setAttribute(k, f(v)));
      c.removeAttribute("class"); c.removeAttribute("style"); c.removeAttribute("aria-hidden"); c.removeAttribute("focusable");
      const s = new XMLSerializer().serializeToString(c).replace(/currentColor/g, (col(cs.color) || { hex: "#000000" }).hex);
      out.push(op < 0.999 ? `<g opacity="${f(op)}">${s}</g>` : s);
      return;
    }
    const rx = radius(cs.borderTopLeftRadius, w, h), rs = rings(cs.boxShadow);
    rs.filter((g) => !g.inset).reverse().forEach((g) => out.push(rect(x - g.spread, y - g.spread, w + 2 * g.spread, h + 2 * g.spread, rx ? rx + g.spread : 0, paint("fill", g.c, op))));
    const bg = col(cs.backgroundColor);
    if (bg && w > 0 && h > 0) out.push(rect(x, y, w, h, rx, paint("fill", bg, op)));
    rs.filter((g) => g.inset).forEach((g) => out.push(rect(x + g.spread / 2, y + g.spread / 2, w - g.spread, h - g.spread, Math.max(0, rx - g.spread / 2), ` fill="none" stroke-width="${f(g.spread)}"${paint("stroke", g.c, op)}`)));
    const sides = ["Top", "Right", "Bottom", "Left"].map((S) => {
      const st = cs[`border${S}Style`];
      return { w: parseFloat(cs[`border${S}Width`]) || 0, c: st === "none" || st === "hidden" ? null : col(cs[`border${S}Color`]), dash: st === "dashed" ? " stroke-dasharray=\"4 3\"" : st === "dotted" ? " stroke-dasharray=\"1 2\"" : "" };
    });
    const s0 = sides[0];
    if (sides.every((s) => s.w && s.c && s.w === s0.w && s.c.hex === s0.c.hex && s.c.a === s0.c.a)) {
      out.push(rect(x + s0.w / 2, y + s0.w / 2, w - s0.w, h - s0.w, Math.max(0, rx - s0.w / 2), ` fill="none" stroke-width="${f(s0.w)}"${paint("stroke", s0.c, op)}${s0.dash}`));
    } else {
      sides.forEach((s, i) => {
        if (!s.w || !s.c) return;
        const L = [[x, y + s.w / 2, x + w, y + s.w / 2], [x + w - s.w / 2, y, x + w - s.w / 2, y + h], [x, y + h - s.w / 2, x + w, y + h - s.w / 2], [x + s.w / 2, y, x + s.w / 2, y + h]][i];
        out.push(`<line x1="${f(L[0])}" y1="${f(L[1])}" x2="${f(L[2])}" y2="${f(L[3])}" stroke-width="${f(s.w)}"${paint("stroke", s.c, op)}${s.dash}/>`);
      });
    }
    if (el instanceof HTMLImageElement && el.naturalWidth) {
      try {
        const c = document.createElement("canvas"); c.width = el.naturalWidth; c.height = el.naturalHeight;
        c.getContext("2d").drawImage(el, 0, 0);
        let cp = "";
        if (rx) { const idn = `k${++clips}`; defs.push(`<clipPath id="${idn}">${rect(x, y, w, h, rx, "")}</clipPath>`); cp = ` clip-path="url(#${idn})"`; }
        out.push(`<image x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" preserveAspectRatio="xMidYMid slice" xlink:href="${c.toDataURL("image/png")}"${cp}${op < 0.999 ? ` opacity="${f(op)}"` : ""}/>`);
      } catch (e) { /* an image from another origin cannot be copied; it is left out */ }
    }
    for (const n of el.childNodes) {
      if (n.nodeType === 3) text(n, cs, op);
      else if (n.nodeType === 1) walk(n, op);
    }
  }
  function text(n, cs, op) {
    const t = n.nodeValue;
    if (!t.trim()) return;
    const c = col(cs.color);
    if (!c) return;
    const rg = document.createRange(), lines = [];
    let cur = null;
    for (let i = 0; i < t.length; i++) {
      const wide = t.charCodeAt(i) >= 0xd800 && t.charCodeAt(i) < 0xdc00;
      rg.setStart(n, i); rg.setEnd(n, i + (wide ? 2 : 1));
      const ch = t.slice(i, i + (wide ? 2 : 1));
      if (wide) i++;
      const b = rg.getClientRects()[0];
      if (!b || (!b.width && /\s/.test(ch))) continue;
      if (!cur || Math.abs(b.top - cur.top) > b.height / 2) { cur = { top: b.top, bottom: b.bottom, left: null, right: null, s: "" }; lines.push(cur); }
      if (!/\s/.test(ch)) { if (cur.left === null) cur.left = b.left; cur.right = b.right; }
      cur.s += ch; cur.bottom = Math.max(cur.bottom, b.bottom);
    }
    const fs = parseFloat(cs.fontSize), tt = cs.textTransform;
    const ls = cs.letterSpacing && cs.letterSpacing !== "normal" && parseFloat(cs.letterSpacing) ? ` letter-spacing="${f(parseFloat(cs.letterSpacing))}"` : "";
    for (const L of lines) {
      let s = L.s.replace(/\s+/g, " ").trim();
      if (!s || L.left === null) continue;
      if (tt === "uppercase") s = s.toUpperCase(); else if (tt === "lowercase") s = s.toLowerCase();
      out.push(`<text x="${f(L.left - ox)}" y="${f(L.bottom - oy - fs * 0.22)}" font-family="${xe(cs.fontFamily)}" font-size="${f(fs)}" font-weight="${cs.fontWeight}"${cs.fontStyle === "italic" ? ' font-style="italic"' : ""}${ls}${paint("fill", c, op)} textLength="${f(L.right - L.left)}" lengthAdjust="spacingAndGlyphs">${xe(s)}</text>`);
    }
  }
  walk(root, 1);
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs.length ? `<defs>${defs.join("")}</defs>` : ""}${out.join("")}</svg>\n`;
}

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const pngSize = (b) => [b.readUInt32BE(16), b.readUInt32BE(20)];

(async () => {
  const srv = await serve();
  const origin = `http://127.0.0.1:${srv.address().port}`;
  const br = await chrome();
  const c = await cdp(br.ws);
  const files = new Set(), dims = {};
  try {
    const { targetId } = await c.send("Target.createTarget", { url: "about:blank" });
    const { sessionId: S } = await c.send("Target.attachToTarget", { targetId, flatten: true });
    const ev = (expr) => c.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, S).then((r) => {
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text);
      return r.result.value;
    });
    await c.send("Page.enable", {}, S);
    await c.send("Emulation.setDeviceMetricsOverride", { width: 1100, height: 1000, deviceScaleFactor: 2, mobile: false }, S);
    /* the home page holds most charts and every share card; the milestones page holds the charts shown only there */
    for (const lang of ["en", "zh"]) for (const pg of ["", "milestones/"]) {
      const sfx = lang === "zh" ? "-zh" : "";
      await c.send("Page.navigate", { url: `${origin}${base}${lang === "zh" ? "zh/" : ""}${pg}?shot=1` }, S);
      let shots = null;
      for (let t = 0; t < 120 && !shots; t++) { await sleep(250); shots = await ev("window.SHOTS ? JSON.stringify(window.SHOTS) : null").catch(() => null); }
      if (!shots) throw new Error(`the ${lang} ${pg || "home"} page did not lay out its images (?shot=1)`);
      await ev(`window.__toSVG = ${toSVG.toString()}; true`);
      for (const { name, theme } of JSON.parse(shots)) {
        const card = name.startsWith("cards/");
        const box = await ev(`(async () => { document.documentElement.setAttribute("data-theme", ${JSON.stringify(theme)});
          await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
          const e = document.querySelector('[data-shot="${name}"]'); const r = e.getBoundingClientRect();
          return [r.left + scrollX, r.top + scrollY, r.width, r.height]; })()`);
        const shot = await c.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, fromSurface: true,
          clip: { x: box[0], y: box[1], width: box[2], height: box[3], scale: card ? 0.5 : 1 } }, S);
        const png = Buffer.from(shot.data, "base64"), dest = path.join(outDir, name + sfx);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest + ".png", png);
        fs.writeFileSync(dest + ".svg", await ev(`window.__toSVG(document.querySelector('[data-shot="${name}"]'))`));
        dims[name + sfx] = pngSize(png);
        files.add(name);
      }
      console.log(`${lang} ${pg || "home"}: ${JSON.parse(shots).length} images`);
    }
    fs.writeFileSync(path.join(outDir, "shots.json"), JSON.stringify({ files: [...files], dims }, null, 1));
  } finally {
    c.close(); srv.close();
    await new Promise((ok) => { br.cp.once("exit", ok); br.cp.kill(); setTimeout(ok, 5000); });
    try { fs.rmSync(br.prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { /* the system cleans its temp folder */ }
  }
})().catch((e) => { console.error(e.stack || String(e)); process.exit(1); });
