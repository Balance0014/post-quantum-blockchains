/* 0.7.15: from a list to a chain page the clicked chain's logo and name move into the page heading, and back again on Back
   (cross-document view transitions; the stylesheet turns navigation:auto on only without reduced motion). Only the clicked row's logo and name carry a
   view-transition-name, set at the click and cleared when the transition has ended or the page is shown again; the chain page heading carries the
   same two names (style.css), so a name is never on two elements. A browser without view transitions just navigates. Inline in the head, because
   app.js is asked for after the first paint. */
(function () {
  var R = /\/chains\/([^\/?#]+)\/?$/, N = ["chain-logo", "chain-name"];
  var still = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };
  var clear = function () { document.querySelectorAll("[data-vt]").forEach(function (e) { e.style.viewTransitionName = ""; e.removeAttribute("data-vt"); }); };
  var mark = function (e, n) { clear(); if (e) { e.style.viewTransitionName = n; e.setAttribute("data-vt", n); } };
  var pick = function (a, id) {
    var root = a.closest("tr, li, .nmr, .card") || a, all = [].slice.call(a.querySelectorAll(".cic")).concat([].slice.call(root.querySelectorAll(".cic")));
    var logo = all.filter(function (i) { return a.contains(i) || (i.tagName === "IMG" && (i.getAttribute("src") || "").indexOf("/icons/" + id + ".png") > -1); })[0];
    var name = a.querySelector(":scope > span:not(.cic)") || a;
    return [logo, name];
  };
  var apply = function (a, id) { var p = pick(a, id); clear(); if (p[0] && p[0] !== p[1] && !p[0].contains(p[1]) && !p[1].contains(p[0])) { [p[0], p[1]].forEach(function (e, i) { e.style.viewTransitionName = N[i]; e.setAttribute("data-vt", N[i]); }); } else if (p[1]) { mark(p[1], N[1]); } };
  if (!("startViewTransition" in document)) return;
  document.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || still()) return;
    var a = e.target.closest && e.target.closest("a[href]"), m = a && !a.target && a.origin === location.origin && R.exec(a.pathname);
    if (m && !document.querySelector(".dhead h1 > .dh-n") && a.closest("main, #app, .page") && !a.closest("header, nav")) apply(a, m[1]); /* a chain page already carries the two names; the header is not a list */
  }, true);
  addEventListener("pageshow", clear);
  addEventListener("pagereveal", function (e) {
    var t = e.viewTransition, act = window.navigation && navigation.activation;
    if (!t || still() || !act || act.navigationType !== "traverse" || !act.from) return;
    var m = R.exec(new URL(act.from.url).pathname); if (!m) return;
    var as = [].slice.call(document.querySelectorAll("a[href]")).filter(function (a) { return R.test(a.pathname) && R.exec(a.pathname)[1] === m[1]; });
    var a = as.filter(function (a) { var r = a.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; })[0];
    if (a) apply(a, m[1]);
    t.finished.then(clear, clear);
  });
})();
