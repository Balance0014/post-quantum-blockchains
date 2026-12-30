/* One chain search for every box on the site (0.7.4, 12-09): the home "Check a coin" box, the table filter and the 404
   page all call PQSearch.find, so the same words give the same chains in the same order, in English and Chinese, on
   phones and desktops. Plain ES5, no dependencies: build_site.py puts it in front of app.js and inlines it in 404.html,
   and tests/test_search.mjs runs it in Node against tests/fixtures/search-cases.json.

   What it does with what the reader typed:
   - folds case, width, accents and traditional Chinese characters (比特幣 = 比特币), and ignores spaces, hyphens, underscores,
     slashes, dots, brackets and the $ or # before a ticker ("RA Q" = raq, "Gate/Layer" = gatelayer, "$BTC" = btc);
   - drops a trailing generic word (network, chain, protocol, coin, token, ledger; 链, 币, 网络), also when it has one
     letter wrong, so "Sei Network" and "Sei Netwrok" are Sei;
   - ranks: the ticker, name or id exactly (tier 0); an alias, Chinese name or pinyin exactly (1); the start of a name (2);
     inside a name (3); one or two letters wrong (5); the algorithm or a label (6; once a name matches, only a word at the start of a
     label, never one its algorithm text mentions: "bitcoin" does not list Litecoin); pinyin initials such as "bk"
     and "mtl", on Chinese pages only and after everything else (7; "ggb", of a name ending in 币, is as good as the name). Within a tier: fewer letters wrong, then market-cap rank.
   - says when the text names a coin that is not a chain (USDT, 泰达币, Wrapped Bitcoin): .token, the coin itself, before any near miss.
   - decides Enter: open a chain only when exactly one chain matches exactly, or when nothing matches exactly and exactly
     one chain is one letter away from a whole name, both six Latin letters or more. Shorter names sit one letter from another
     coin's (Nano and Zano, Kava and Kaia, WBTC and BTC), and three Chinese characters or fewer one character from another coin's
     (泰达币 is USDT, 艾达币 is Cardano: until 0.7.41 the first opened the second), so those are asked, or not found, never guessed.
     Otherwise Enter opens nothing and the list stays, headed "Did you mean". It never opens a chain whose name and ticker do not match. */
(function (root) {
  "use strict";
  var GENERIC = ["network", "chain", "protocol", "coin", "token", "ledger"];
  var GENERIC_ZH = ["网络", "链", "币"];
  var SEP = /[\s\-_./\\·'’()（）,，、$#]+/g;
  var CJK = /[㐀-鿿]/;
  /* traditional characters in the names of coins, and the simplified ones the data writes, in the same order (tests/test_search.py checks every name) */
  var TRAD = "幣餅鏈鍊鍵場門羅現萊達爾諾協議聯網計機庫區馬樹圖頓歐經領穩電貨鎖雲銀鑽黃標級蟻團購臺灣證債權應錢園龍島風夢愛猶飛聖蘇裡裏後無為壽恆裝鵝蘭報納";
  var SIMP = "币饼链链键场门罗现莱达尔诺协议联网计机库区马树图顿欧经领稳电货锁云银钻黄标级蚁团购台湾证债权应钱园龙岛风梦爱犹飞圣苏里里后无为寿恒装鹅兰报纳";

  function fold(s) {
    return String(s == null ? "" : s).normalize("NFKD").replace(/[̀-ͯ]/g, "").normalize("NFKC").toLowerCase()
      .replace(/[㐀-鿿]/g, function (ch) { var i = TRAD.indexOf(ch); return i < 0 ? ch : SIMP[i]; });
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
    /* a character that looks like 币 typed for it (比特市, 门罗市) */
    if (loose && /.[^\x00-\x7f][市巿帀]$/.test(n)) out.push(n.slice(0, -1) + "币");
    return out.filter(function (x, k) { return x && out.indexOf(x) === k; });
  }

  /* letters a reader can be forgiven: by length, in Latin letters and digits or in Chinese characters */
  function tol(q) {
    if (CJK.test(q)) return q.length >= 4 ? 1 : 0;
    if (!/^[a-z0-9]+$/.test(q)) return 0;
    return q.length >= 8 ? 2 : q.length >= 3 ? 1 : 0;
  }
  /* one wrong letter that can only be a slip, so the chain can be opened for it: Latin letters, six or more, the same first letter, and not
     the whole name with a letter of another coin's after it (BitcoinZ; "moneroo" and "bitcoins" are slips) */
  var slip = function (q, k) { return !CJK.test(q + k) && Math.min(q.length, k.length) >= 6 && q[0] === k[0] && (q.slice(0, -1) !== k || q.slice(-1) === "s" || q.slice(-1) === k.slice(-1)); };

  /* a near miss between two keys of one length: how far apart the two differing keys sit on a QWERTY keyboard ("sai" is
     nearer "sei" than "sui"); used only to order near misses with the same count of wrong letters */
  var ROWS = ["1234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm"];
  function pos(ch) { for (var r = 0; r < ROWS.length; r++) { var c = ROWS[r].indexOf(ch); if (c >= 0) return [r, c + r * 0.5]; } return null; }
  function keyGap(a, b) {
    if (a.length !== b.length) return 9;
    var diff = -1;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) { if (diff >= 0) return 9; diff = i; }
    if (diff < 0) return 0;
    var x = pos(a[diff]), y = pos(b[diff]);
    return x && y ? Math.sqrt(Math.pow(x[0] - y[0], 2) + Math.pow(x[1] - y[1], 2)) : 9;
  }

  /* a chain's keys, by kind: 0 ticker, name, id; 1 aliases, Chinese name, pinyin, "name ticker"; 7 pinyin initials.
     Initials (three letters or fewer: ggb, btb) match whole only, on Chinese pages. Those of a name ending in 币 open its chain; the rest
     are listed and open nothing: MTL and BAL are other coins' tickers too */
  function keys(c) {
    if (c._sk) return c._sk;
    var out = [];
    var add = function (s, kind, ini) { forms(s, false).forEach(function (f) { out.push({ k: f, kind: kind, ini: ini }); }); };
    [c.ticker, c.name, c.id].forEach(function (s) { if (s) add(s, 0); });
    [c.zh_name].concat(c.aliases || []).forEach(function (s) { if (s) add(s, 1); });
    /* pinyin matches whole or from the start only, never inside ("shib" is inside 达世币's dashibi, not a spelling of Dash) */
    (c.pinyin || []).forEach(function (s) { if (s) add(s, /^[a-z]{2,3}$/.test(s) ? 7 : 1, true); });
    if (c.name && c.ticker) add(c.name + " " + c.ticker, 1);
    if (c.zh_name && c.ticker) add(c.zh_name + " " + c.ticker, 1);
    return (c._sk = out);
  }

  /* find(chains, text, {lang, hay, tokens}) → {hits: [{c, tier, d}], go: chain or null, exact: count, guess: bool, token: row or null}
     hay(c), if given, is the chain's text "algorithm in English|in Chinese|label|label…" (matched as tier 6) */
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
          if (o.kind === 7) { if (zh && o.k === q) take(/^[a-z]{2}b$/.test(q) ? 1 : 7, 0, 0); return; } /* ggb, btb: a name ending in 币, as good as its name */
          if (o.k === q) return take(o.kind, 0, 0);
          if (q.length >= (o.ini ? 2 : 1) && o.k.indexOf(q) === 0) return take(2, 0, 0);
          if (o.ini) return;
          if (q.length >= 2 && o.k.indexOf(q) > 0) return take(3, 0, 0);
          var t = tol(q);
          if (!t || (CJK.test(q) && o.k.length < 4)) return;
          var whole = ed(q, o.k, t);
          var part = o.k.length > q.length ? ed(q, o.k.slice(0, q.length), t) : t + 1;
          var d = Math.min(whole, part);
          if (d <= t && (d < 2 || q[0] === o.k[0])) take(5, d, whole <= t ? keyGap(q, o.k) : 9);
          /* a long word with its last two letters wrong still finds names on the same stem (quantum → Quantaureum) */
          else if (/^[a-z]{6,}$/.test(q) && o.k.indexOf(q.slice(0, -2)) === 0) take(5, 2, 9);
          if (whole <= 1 && slip(q, o.k)) whole1 = true;
        });
      });
      /* the algorithm and labels, word by word (so "ML-DSA in" is mldsa and in, never "sai"), after every name */
      if (!best && opt.hay) {
        var cut = function (t, re) { return fold(t).split(re).map(norm).filter(Boolean); };
        var words = c._hw || (c._hw = cut(opt.hay(c), /[\s|,;:/()（）；，、]+/));
        if (qs.some(function (q) { return (q.length >= 2 || CJK.test(q)) && words.some(function (w) { return w.indexOf(q) >= 0; }); }))
          best = { c: c, tier: 6, d: 0, gap: 0, hw: qs.some(function (q) {
            var lab = c._hp || (c._hp = [/[\s|,;:/()（）；，、]+/, /[\s|,;:/()（）；，、\-\u2010-\u2013]+/].reduce(function (a, re) { return a.concat(cut(opt.hay(c).split("|").slice(2).join("|"), re)); }, []));
            return lab.some(function (w) { return w.indexOf(q) === 0 && !/^(s|es|ed|ing|al|ally|ly)$/.test(w.slice(q.length)); }); }) };
      }
      if (best) { best.whole = whole1; res.push(best); }
    });
    /* 0.7.26: once a name matches, a label matches only at the start of a word or of a hyphenated word's part, and not as another
       form of the same word ("classic" finds Ethereum Classic and Terra Classic, not every chain whose notes say "classical
       signatures"); 0.7.41: and what only the algorithm's text says does not count ("bitcoin" listed Litecoin, whose text names it) */
    if (res.some(function (r) { return r.tier <= 3; })) res = res.filter(function (r) { return r.tier !== 6 || r.hw; });
    var exact = res.filter(function (r) { return r.tier <= 1; });
    /* a token that is not a chain (USDT, Tether, 泰达币, SHIB): named exactly, it is that token, not a near miss of some chain.
       opt.tokens: [[name, Chinese name, symbol, reason, note, [other names]]]: the data's list of coins left out and scripts/site/token-names.json */
    var token = null;
    if (opt.tokens && !exact.some(function (r) { return !r.lo; })) {
      /* where the coin is held is no part of its name: USDT TRC20, usdt-erc20 */
      var ts = qs.concat(qs[0].replace(/^(?:erc|trc|bep)20|(?:(?:erc|trc|bep)20|spl)$/, "")).filter(Boolean);
      ts.some(function (q, qi) {
        if (qi && exact.length) return false;
        return opt.tokens.some(function (tk) {
          var hit = [tk[0], tk[1], tk[2], tk[0] + tk[2], tk[2] + tk[0]].concat(tk[5] || []).some(function (x) { return x && forms(x, false).indexOf(q) >= 0; });
          if (hit) token = tk;
          return hit;
        });
      });
      if (token) {
        exact = []; res = res.filter(function (r) { return r.tier <= 2 && !r.lo; });
        /* 0.7.41: "usdt trc20" says where it is held: that chain is the answer */
        var std = /^(erc|trc|bep)20|(?:(erc|trc|bep)20|(spl))$/.exec(qs[0]), at = std && { erc: "ethereum", trc: "tron", bep: "bnb-chain", spl: "solana" }[std[1] || std[2] || std[3]];
        var home = at && chains.filter(function (c) { return c.id === at; })[0];
        if (home) return { hits: [{ c: home, tier: 0, d: 0, gap: 0, whole: true }], go: home, exact: 0, guess: false, token: token };
      }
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
      /* one near miss, or one that is clearly the nearest: a neighbouring key, the next one not */
      var near = res.filter(function (r) { return r.tier === 5 && r.d === 1 && r.whole; });
      var others = res.filter(function (r) { return r.tier === 2 || r.tier === 3; });
      var clear = near.length > 1 && near[0].gap <= 1 && near[1].gap > near[0].gap;
      if ((near.length === 1 || clear) && !others.length) go = near[0].c;
    }
    return { hits: res, go: go, exact: exact.length, guess: !go && res.length > 0, token: token };
  }

  /* "did you mean": up to three names close to a text that matched nothing. Three letters or fewer are close to everything ("en" is one letter from ETH) */
  function suggest(chains, text) {
    var n = norm(text), zh = CJK.test(n), lim = zh ? 1 : Math.min(n.length < 12 ? 2 : 3, Math.floor(n.length / 3));
    if (n.length < 4) return [];
    return chains.map(function (c) {
      return [c, Math.min.apply(null, keys(c).map(function (o) { var k = o.k, d = o.kind === 7 || (zh && k.length < 4) ? 9 : Math.min(ed(n, k, 3), k.length > n.length ? ed(n, k.slice(0, n.length), 3) : 9); return d > 1 && n[0] !== k[0] ? 9 : d; }))];
    }).filter(function (x) { return x[1] <= lim; }).sort(function (a, b) { return a[1] - b[1] || (a[0].rank || 999) - (b[0].rank || 999); }).slice(0, 3).map(function (x) { return x[0]; });
  }

  /* a pasted address or key of any chain, not a coin: a digit in it, no space, 25 letters and digits or more (behind a prefix such as kaspa: too),
     40 or more when it has - _ + / of its own (TON, base64), so "SPHINCS+-SHAKE-128s-simple" stays a signature; or a Hedera account (0.0.1234), or a NEAR one (root.near) */
  function isAddr(q) { return /^\s*(?:(?=\S*\d)(?:(?:[a-z0-9]{2,16}:)?[a-z0-9]{25,}|[\w:+/=-]{40,})|0\.0\.\d{2,}|[a-z0-9_.-]+\.near)\s*$/i.test(q); }

  var api = { norm: norm, forms: forms, find: find, ed: ed, suggest: suggest, isAddr: isAddr, TRAD: TRAD, SIMP: SIMP };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.PQSearch = api;
})(globalThis);
