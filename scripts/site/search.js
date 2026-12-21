/* One chain search for every box on the site (0.7.4, 12-09): the home "Check a coin" box, the table filter and the 404
   page all call PQSearch.find, so the same words give the same chains in the same order, in English and Chinese, on
   phones and desktops. Plain ES5, no dependencies: build_site.py puts it in front of app.js and inlines it in 404.html,
   and tests/test_search.mjs runs it in Node against tests/fixtures/search-cases.json.

   What it does with what the reader typed:
   - folds case, width and accents, and ignores spaces, hyphens, underscores, slashes, dots and brackets ("RA Q" = raq,
     "Gate/Layer" = gatelayer);
   - drops a trailing generic word (network, chain, protocol, coin, token, ledger; 链, 币, 网络), also when it has one
     letter wrong, so "Sei Network" and "Sei Netwrok" are Sei;
   - ranks: the ticker, name or id exactly (tier 0); an alias, Chinese name or pinyin exactly (1); the start of a name (2);
     inside a name (3); one or two letters wrong (5); the algorithm or a label (6; only a whole word of it once a name matches); two-letter pinyin initials such as
     "bk", on Chinese pages only and after everything else (7). Within a tier: fewer letters wrong, then market-cap rank.
   - decides Enter: open a chain only when exactly one chain matches exactly, or when nothing matches exactly and exactly
     one chain is one letter away from a whole name (four letters or more, or three Chinese characters). Otherwise Enter
     opens nothing and the list stays, headed "Did you mean". It never opens a chain whose name and ticker do not match. */
(function (root) {
  "use strict";
  var GENERIC = ["network", "chain", "protocol", "coin", "token", "ledger"];
  var GENERIC_ZH = ["网络", "链", "币"];
  var SEP = /[\s\-_./\\·'’()（）,，、]+/g;
  var CJK = /[㐀-鿿]/;

  function fold(s) {
    return String(s == null ? "" : s).normalize("NFKD").replace(/[̀-ͯ]/g, "").normalize("NFKC").toLowerCase();
  }
  function norm(s) { return fold(s).replace(SEP, ""); }

  function ed(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var p2 = null, p = [], i, j;
    for (j = 0; j <= b.length; j++) p.push(j);
    for (i = 1; i <= a.length; i++) {
      var c = [i];
      for (j = 1; j <= b.length; j++) {
        c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (p2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
      }
      p2 = p; p = c;
    }
    return p[b.length];
  }

  /* the forms a text is matched in: whole, and without a trailing generic word ("Sei Network" → sei) */
  function forms(s, loose) {
    var f = fold(s).trim(), out = [norm(f)];
    var words = f.split(SEP).filter(Boolean);
    if (words.length > 1) {
      var last = words[words.length - 1];
      var gen = GENERIC.some(function (g) { return last === g || (loose && last.length >= 5 && ed(last, g, 1) <= 1); });
      if (gen) out.push(words.slice(0, -1).join(""));
    }
    var n = out[0];
    for (var i = 0; i < GENERIC_ZH.length; i++) {
      var g = GENERIC_ZH[i];
      if (CJK.test(n) && n.length > g.length + 1 && n.slice(-g.length) === g) out.push(n.slice(0, -g.length));
    }
    return out.filter(function (x, k) { return x && out.indexOf(x) === k; });
  }

  /* letters a reader can be forgiven: by length, in Latin letters and digits or in Chinese characters */
  function tol(q) {
    if (CJK.test(q)) return q.length >= 3 ? 1 : 0;
    if (!/^[a-z0-9]+$/.test(q)) return 0;
    return q.length >= 8 ? 2 : q.length >= 3 ? 1 : 0;
  }
  var canGuess = function (q) { return CJK.test(q) ? q.length >= 3 : q.length >= 4; };

  /* a near miss between two keys of one length: how far apart the two differing keys sit on a QWERTY keyboard ("sai" is
     nearer "sei" than "sui"); used only to order near misses with the same count of wrong letters */
  var ROWS = ["1234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm"];
  function pos(ch) { for (var r = 0; r < ROWS.length; r++) { var c = ROWS[r].indexOf(ch); if (c >= 0) return [r, c + r * 0.5]; } return null; }
  /* Chinese characters that look alike, typed one for the other (比特市, 门罗市 for 币) */
  var LOOKALIKE = { "市": "币", "巿": "币", "帀": "币" };
  function keyGap(a, b) {
    if (a.length !== b.length) return 9;
    var diff = -1;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) { if (diff >= 0) return 9; diff = i; }
    if (diff < 0) return 0;
    if (LOOKALIKE[a[diff]] === b[diff] || LOOKALIKE[b[diff]] === a[diff]) return 0.5;
    var x = pos(a[diff]), y = pos(b[diff]);
    return x && y ? Math.sqrt(Math.pow(x[0] - y[0], 2) + Math.pow(x[1] - y[1], 2)) : 9;
  }

  /* a chain's keys, by kind: 0 ticker, name, id; 1 aliases, Chinese name, pinyin, "name ticker"; 7 two-letter initials.
     Pinyin initials (three letters or fewer: ggb, btb) match whole or from the start only, never inside or with a wrong letter */
  function keys(c) {
    if (c._sk) return c._sk;
    var out = [];
    var add = function (s, kind, ini) { forms(s, false).forEach(function (f) { out.push({ k: f, kind: kind, ini: ini }); }); };
    [c.ticker, c.name, c.id].forEach(function (s) { if (s) add(s, 0); });
    [c.zh_name].concat(c.aliases || []).forEach(function (s) { if (s) add(s, 1); });
    /* pinyin matches whole or from the start only, never inside ("shib" is inside 达世币's dashibi, not a spelling of Dash) */
    (c.pinyin || []).forEach(function (s) { if (s) add(s, /^[a-z]{2}$/.test(s) ? 7 : 1, true); });
    if (c.name && c.ticker) add(c.name + " " + c.ticker, 1);
    if (c.zh_name && c.ticker) add(c.zh_name + " " + c.ticker, 1);
    return (c._sk = out);
  }

  /* find(chains, text, {lang, hay}) → {hits: [{c, tier, d}], go: chain or null, exact: count, guess: bool}
     hay(c), if given, is the chain's algorithm and label text (matched as tier 4) */
  function find(chains, text, opt) {
    opt = opt || {};
    var zh = opt.lang === "zh";
    var qs = forms(text, true);
    if (!qs.length) return { hits: [], go: null, exact: 0, guess: false };
    var res = [];
    chains.forEach(function (c) {
      var best = null;
      var whole1 = false;
      var lo = false; /* the hit came only from a shortened form of the text (比特币 without 币 is 比特) */
      var take = function (tier, d, gap) {
        if (!best || tier < best.tier || (tier === best.tier && (d < best.d || (d === best.d && gap < best.gap)))) best = { c: c, tier: tier, d: d, gap: gap, lo: lo };
      };
      keys(c).forEach(function (o) {
        qs.forEach(function (q, qi) {
          lo = qi > 0;
          if (o.kind === 7) { if (zh && o.k === q) take(7, 0, 0); return; }
          if (o.k === q) return take(o.kind, 0, 0);
          if (q.length >= (o.ini ? 2 : 1) && o.k.indexOf(q) === 0) return take(2, 0, 0);
          if (o.ini) return;
          if (q.length >= 2 && o.k.indexOf(q) > 0) return take(3, 0, 0);
          var t = tol(q);
          if (!t) return;
          var whole = ed(q, o.k, t);
          var part = o.k.length > q.length ? ed(q, o.k.slice(0, q.length), t) : t + 1;
          var d = Math.min(whole, part);
          if (d <= t) take(5, d, whole <= t ? keyGap(q, o.k) : 9);
          /* a long word with its last two letters wrong still finds names on the same stem (quantum → Quantaureum) */
          else if (/^[a-z]{6,}$/.test(q) && o.k.indexOf(q.slice(0, -2)) === 0) take(5, 2, 9);
          if (whole <= 1) whole1 = true;
        });
      });
      /* the algorithm and labels, word by word (so "ML-DSA in" is mldsa and in, never "sai"), after every name */
      if (!best && opt.hay) {
        var words = c._hw || (c._hw = fold(opt.hay(c)).split(/[\s|,;:/()（）；，、]+/).map(norm).filter(Boolean));
        if (qs.some(function (q) { return (q.length >= 2 || CJK.test(q)) && words.some(function (w) { return w.indexOf(q) >= 0; }); }))
          best = { c: c, tier: 6, d: 0, gap: 0, hw: qs.some(function (q) {
            var parts = c._hp || (c._hp = fold(opt.hay(c)).split(/[\s|,;:/()（）；，、\-\u2010-\u2013]+/).map(norm).filter(Boolean));
            return words.concat(parts).some(function (w) { return w.indexOf(q) === 0 && !/^(s|es|ed|ing|al|ally|ly)$/.test(w.slice(q.length)); }); }) };
      }
      if (best) { best.whole = whole1; res.push(best); }
    });
    /* 0.7.26: once a name matches, a label matches only at the start of a word or of a hyphenated word's part, and not as another
       form of the same word ("classic" finds Ethereum Classic and Terra Classic, not every chain whose notes say "classical
       signatures"; "quantum" still finds "post-quantum" and Quantumroot) */
    if (res.some(function (r) { return r.tier <= 3; })) res = res.filter(function (r) { return r.tier !== 6 || r.hw; });
    var exact = res.filter(function (r) { return r.tier <= 1; });
    /* a token that is not a chain (USDT, Tether, SHIB, Chainlink): named exactly, it is that token, not a near miss of some chain.
       opt.tokens: [[name, Chinese name, symbol, reason]] from the data's list of coins left out */
    var token = null;
    if (opt.tokens && !exact.length) {
      var qn = qs[0];
      for (var ti = 0; ti < opt.tokens.length && !token; ti++) {
        var tk = opt.tokens[ti];
        if ([tk[0], tk[1], tk[2]].some(function (x) { return x && forms(x, false).indexOf(qn) >= 0; })) token = tk;
      }
      if (token) res = res.filter(function (r) { return r.tier <= 2; });
    }
    /* a near miss is only a guess: once a name matches exactly, the guesses go */
    if (exact.length) res = res.filter(function (r) { return r.tier !== 5 && !(r.lo && r.tier > 1); }); /* A11: 比特币 names Bitcoin; 比特流 (BitTorrent) shares only 比特 */
    var rank = function (r) { return r.c.rank || 9999; };
    res.sort(function (a, b) {
      return a.tier - b.tier || a.d - b.d || a.gap - b.gap || rank(a) - rank(b) || (b.c.stage || 0) - (a.c.stage || 0) || String(a.c.name).localeCompare(String(b.c.name));
    });
    var go = null;
    if (exact.length === 1) go = exact[0].c;
    else if (!exact.length) {
      var q0 = qs[0];
      /* one near miss, or one that is clearly the nearest: a neighbouring key or a look-alike character, the next one not */
      var near = res.filter(function (r) { return r.tier === 5 && r.d === 1 && r.whole; });
      var others = res.filter(function (r) { return r.tier === 2 || r.tier === 3; });
      var clear = near.length > 1 && near[0].gap <= 1 && near[1].gap > near[0].gap;
      if (canGuess(q0) && (near.length === 1 || clear) && !others.length) go = near[0].c;
    }
    return { hits: res, go: go, exact: exact.length, guess: !go && res.length > 0, token: token };
  }

  var api = { norm: norm, forms: forms, find: find, ed: ed };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.PQSearch = api;
})(globalThis);
