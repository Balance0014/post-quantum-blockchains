// Runs app.js once per page in Node, without a browser, and prints the HTML it would put on the page.
// Used by scripts/build_site.py so that every page is readable before (and without) JavaScript.
// Usage: node scripts/site/prerender.js jobs.json app.js   (jobs.json is a list of window.PQ objects; app.js has its rules filled in, scripts/rules.py)
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

// search.js and say.js go in front of app.js, as on the site (build_site.py)
const script = new vm.Script(["search.js", "say.js"].map((f) => path.join(__dirname, f)).concat(process.argv[3]).map((f) => fs.readFileSync(f, "utf8")).join("\n"), { filename: "app.js" });
const jobs = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const out = jobs.map((data) => {
  const ctx = vm.createContext({ window: { PQ: data }, URL, URLSearchParams });
  script.runInContext(ctx);
  return ctx.OUT;
});
process.stdout.write(JSON.stringify(out));
