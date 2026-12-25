#!/usr/bin/env node
/* Renders every page's link-preview card (1200 x 630 PNG) into a built site: opens /make/?render=1 in each language, where
   scripts/site/cards.js draws, and saves PQCards.png(job) for each job that scripts/build_site.py wrote to og/jobs.json.
   The cards are made at deploy time and never committed; their folder is named by a fingerprint of what they show.

   Usage: node scripts/site/og_cards.js <built site folder> [base path]      (OG_JOBS=<file>: draw these jobs instead)
   Called by scripts/og_cards.py. Needs Chrome (CHROME=path, else the usual install) and Node 22 or newer (WebSocket). */
"use strict";
const fs = require("fs");
const path = require("path");
const { serve, chrome, cdp, stop } = require("./cdp.js");

const [site, base = "/post-quantum-blockchains/"] = process.argv.slice(2);
if (!site) { console.error("usage: og_cards.js <site> [base]"); process.exit(2); }
/* OG_JOBS=<file> draws another list of jobs (to look at the images while designing them) */
const { jobs } = JSON.parse(fs.readFileSync(process.env.OG_JOBS || path.join(site, "og", "jobs.json"), "utf8"));
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

(async () => {
  const cuts = [];
  const srv = await serve(site, base);
  const origin = `http://127.0.0.1:${srv.address().port}`;
  const br = await chrome();
  const c = await cdp(br.ws);
  try {
    /* one tab per language, drawing at the same time */
    await Promise.all(["en", "zh"].map(async (lang) => {
      const { targetId } = await c.send("Target.createTarget", { url: "about:blank" });
      const { sessionId: S } = await c.send("Target.attachToTarget", { targetId, flatten: true });
      const ev = (expr) => c.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, S).then((r) => {
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text);
        return r.result.value;
      });
      await c.send("Page.enable", {}, S);
      /* keep the page's errors, to say why it did not get ready */
      await c.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__errs = []; addEventListener("error", (e) => __errs.push(e.message || (e.target && e.target.src) || "error"), true); addEventListener("unhandledrejection", (e) => __errs.push(String(e.reason)));` }, S);
      await c.send("Page.navigate", { url: `${origin}${base}${lang === "zh" ? "zh/" : ""}make/?render=1` }, S);
      let ready = false;
      for (let t = 0; t < 240 && !ready; t++) { await sleep(250); ready = await ev(`document.documentElement.dataset.cards === "ready"`).catch(() => false); }
      if (!ready) throw new Error(`the ${lang} image maker did not load its fonts and drawing code (make/?render=1): app ${await ev(`location.href + " " + document.readyState + " " + document.documentElement.dataset.app + " " + JSON.stringify(window.__errs)`).catch((e) => e.message)}`);
      await ev("PQCards.fontWait = 120000"); // the build waits for the fonts (a browser reader waits 3 s): every card must come out the same
      const mine = jobs.filter((j) => j.lang === lang);
      for (const j of mine) {
        const url = await ev(`PQCards.png(${JSON.stringify(j.job)})`);
        /* a shared image never cuts a sentence nor prints one text over another: cards.js records both */
        for (const t of await ev("PQCards.cuts")) cuts.push(`${j.file}: ${t}`);
        /* and the text that goes with it: what the page's share buttons send (say.js) */
        if (j.job.f) for (const t of await ev(`PQSay.faults(PQSay.of(${JSON.stringify(j.job.f)}))`)) cuts.push(`${j.file}, share text: ${t}`);
        const dest = path.resolve(site, j.file);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
      }
      console.log(`${lang}: ${mine.length} cards`);
    }));
  } finally {
    await stop(c, srv, br);
  }
  if (cuts.length) { console.error(`${cuts.length} fault(s) in share images or texts (a text that does not fit whole, meets another or is too small, our own stage words, a post over 280):\n  ${cuts.join("\n  ")}`); process.exit(1); }
})().catch((e) => { console.error(e.stack || String(e)); process.exit(1); });
