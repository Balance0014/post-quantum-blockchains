/* A stylesheet or script that did not load (12-16): asked for once more after 0.6 s, at an address of its own each time (in CI,
   WebKit on Linux failed the same address again after a reload without asking the host), then one short line at the top of the
   page with a link that reloads it; what the page already shows stays readable. Inlined in every page's head and in the 404
   page, after window.pqT = [text, link text]; k is "css" or "js", u the file's address. The second failure is counted (pqN, scripts/site/err.js) */
window.pqE = function (k, u) {
  var R = window.pqR = window.pqR || {}, d = document;
  if (k === "old") R.old = 1; /* the script arrived but did not run (a browser too old to parse it): only the line, no retry */
  if (!R[k]) {
    R[k] = 1;
    var v = u + (u.indexOf("?") < 0 ? "?" : "&") + "r=" + Date.now().toString(36);
    setTimeout(function () {
      var n;
      if (k === "css") { n = d.createElement("link"); n.rel = "preload"; n.as = "style"; n.onload = function () { n.onload = null; n.rel = "stylesheet"; }; n.href = v; n.onerror = function () { pqE(k, u); }; d.head.appendChild(n); }
      else { n = d.createElement("script"); n.src = v; n.onerror = function () { pqE(k, u); }; d.body.appendChild(n); }
    }, 600);
    return;
  }
  pqN("no-" + (k === "old" ? "run" : k));
  d.documentElement.classList.remove("q-wait"); /* the list as it was built is better than none */
  if (k === "js") d.documentElement.setAttribute("data-app", "failed");
  if (R.shown) return;
  R.shown = 1;
  var show = function () {
    var m = d.createElement("p"), a = d.createElement("a");
    m.id = "pq-fail"; m.setAttribute("role", "status");
    m.style.cssText = "margin:0;padding:10px 16px;background:#2a2938;color:#fff;font:14px/1.4 system-ui,sans-serif;text-align:center";
    a.href = location.href.split("#")[0]; a.onclick = function (ev) { ev.preventDefault(); location.reload(); }; a.textContent = pqT[1]; a.style.cssText = "color:#fff;text-decoration:underline;margin-left:.5em";
    m.textContent = pqT[k === "old" ? 2 : 0]; if (k !== "old") m.appendChild(a); d.body.insertBefore(m, d.body.firstChild);
  };
  if (d.body) show(); else d.addEventListener("DOMContentLoaded", show);
};
