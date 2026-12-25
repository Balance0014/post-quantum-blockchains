/* A page that breaks for a reader (0.7.41, P311): which page and which kind of error, counted the way images made and arrivals are
   (hit() in app.js: one hidden visit to a marker page that holds only the Cloudflare Web Analytics script). Inlined in every page's
   head in front of fail.js, so an error before or inside app.js counts too; the 404 page has it as well. The address check page
   does not have it: that page counts nothing (fail_script in build_site.py; a daily check of the live page says whether it works).
   What goes out is "<kind>/<page>" and nothing else. The kind is one of the eight words below. The page is window.pqP, written at
   build time, never the address bar: no ?query, no #hash, and the 404 page is "/404/" whatever was typed. The error's text is read
   here to choose the kind and goes nowhere. It reaches the marker page behind a #, which no request carries, and the marker page
   writes it into its own path before the counting script reads it (ERR_MARKER in build_site.py).
   Kinds: type, reference, syntax, range, other (the script's own error names); no-js, no-css (a file did not load, twice);
   no-run (the script arrived and did not start).
   Not counted: a reader with Do Not Track or Global Privacy Control on; the same kind on the same page twice in a day (UTC, the
   day Cloudflare counts by), remembered in localStorage pq-err and so not counted at all where storage is off; an error of an
   extension or of another site's script. It waits for the page's own load event, so a slow or blocked counter holds nothing up.
   Plain old syntax: the browsers that cannot read app.js have to read this. */
(function (w, d, n) {
  w.pqN = function (k) {
    var t = n.doNotTrack || w.doNotTrack || n.msDoNotTrack;
    if (n.globalPrivacyControl || t === "1" || t === "yes" || n.onLine === false) return;
    var go = function () {
      try {
        var day = new Date().toISOString().slice(0, 10), v = k + w.pqP[1], s = localStorage.getItem("pq-err") || "", f = d.createElement("iframe");
        if (s.slice(0, 10) !== day) s = day;
        if ((s + " ").indexOf(" " + v + " ") > 0) return;
        localStorage.setItem("pq-err", s + " " + v);
        f.hidden = true; f.setAttribute("aria-hidden", "true"); f.tabIndex = -1; f.referrerPolicy = "origin";
        f.src = w.pqP[0] + "_/err/#" + v;
        d.body.appendChild(f);
        setTimeout(function () { d.body.removeChild(f); }, 15000);
      } catch (e) {}
    };
    if (d.readyState === "complete") setTimeout(go, 0); else w.addEventListener("load", function () { setTimeout(go, 0); });
  };
  /* after every other listener: an event the page has dealt with itself (preventDefault, as for a skipped view transition) is no error */
  var late = function (e, s) { setTimeout(function () { if (!e.defaultPrevented) w.pqN((/(Type|Reference|Syntax|Range)Error/.exec(s) || ["", "other"])[1].toLowerCase()); }, 0); };
  w.addEventListener("error", function (e) {
    if ((e.filename || "").indexOf(location.origin + "/") !== 0 || (!e.error && /ResizeObserver/.test(e.message))) return;
    late(e, e.error && e.error.name || e.message);
  });
  w.addEventListener("unhandledrejection", function (e) {
    var r = e.reason || {};
    if (!/-extension:|masked-url/.test(r.stack)) late(e, r.name);
  });
})(window, document, navigator);
