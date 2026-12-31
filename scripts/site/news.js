/* One search over everything that happened and every post on X (0.7.60): the box on Updates, the header's dialog and the box on Attention all call PQNews.find, so the
   same words give the same entries. Plain ES5 like search.js, which it uses for the names of coins; tests/test_news_search.mjs runs it in Node over the built index.

   What it does with the words:
   - a coin, by any name search.js knows (比特币, btc, bitcion, bitebi), narrows the list to that coin; a coin that only the sentence names counts after it;
   - words that ask rather than name (什么时候, 怎么样, when, which) are left out;
   - the rest must all be in the entry, in either language: an entry that has the words as typed comes first (newest first), then those that have another word
     for the same thing, under a heading that says which word it was;
   - a day, a month, "yesterday" or "this week", as people write them (2026-12-29, 12-29, 12/29, 12月29日, Dec 29, December 2026; since 0.7.64 also 2026.12, 12.29, 2026), keeps the entries of that time (0.7.63);
   - nothing fits all of it: `drop` says what each condition alone keeps out, so that the page can offer to take it away (0.7.64);
   - a Latin word nothing has, one or two letters from a word the entries do have, is read as that word, and the page says so. */
(function (root) {
  "use strict";
  var S = root.PQSearch || (typeof require === "function" ? require("./search.js") : null);
  /* words for one thing. Kept apart on purpose: a Ledger is not every hardware wallet, Coinbase is not Binance, a roadmap is not a plan */
  var G = [
    ["审计", "审核", "审计报告", "代码审查", "audit", "audits", "audited", "auditor"], ["测试网", "试验网", "测试网络", "testnet", "testnets", "test network", "devnet"], ["主网", "正式网", "mainnet"],
    ["钱包", "wallet", "wallets"], ["硬件钱包", "冷钱包", "hardware wallet", "hardware wallets", "cold wallet"], ["硬分叉", "分叉", "hard fork", "hardfork", "fork"], ["升级", "upgrade", "upgrades", "upgraded"],
    ["提案", "提议", "草案", "proposal", "proposals", "draft", "bip", "eip"], ["投票", "表决", "vote", "votes", "voting", "voted"], ["治理", "governance"],
    ["格密码", "格基", "lattice", "lattice-based"], ["哈希签名", "hash-based", "hash-based signature", "hash-based signatures"],
    ["ml-dsa", "mldsa", "dilithium", "fips 204", "fips204", "fips-204"], ["falcon", "猎鹰", "fn-dsa", "fndsa", "fips 206", "fips-206"], ["slh-dsa", "slhdsa", "sphincs+", "sphincs", "fips 205", "fips-205"], ["ml-kem", "mlkem", "kyber", "fips 203", "fips-203"],
    ["路线图", "roadmap", "road map"], ["计划", "plan", "plans", "planned"], ["隐私", "隐私币", "匿名币", "privacy", "privacy coin", "privacy coins"],
    ["漏洞", "bug", "bugs", "vulnerability", "vulnerabilities", "exploit", "flaw"], ["攻破", "被攻破", "破解", "被破解", "broken", "broke", "cracked", "forged", "forgery", "伪造"], ["攻击", "attack", "attacks"],
    ["停链", "停机", "停网", "宕机", "停止出块", "主网停了", "暂停", "halt", "halted", "chain halt", "outage", "paused", "stopped producing"], ["上线", "启用", "激活", "launch", "launched", "launches", "activated", "activation", "activates", "goes live", "went live"],
    ["谷歌", "google"], ["论文", "paper", "papers", "eprint"], ["研究", "research", "researchers"], ["开发者", "developer", "developers"], ["密钥", "私钥", "公钥", "key", "keys", "private key", "public key"],
    ["验证者", "验证人", "validator", "validators"], ["质押", "staking", "stake"], ["v神", "维塔利克", "布特林", "vitalik", "vitalik buterin", "buterin"], ["中本聪", "satoshi", "satoshi nakamoto"],
    ["智能合约", "合约", "smart contract", "smart contracts", "contract", "contracts"], ["二层", "二层网络", "layer 2", "layer2", "l2", "rollup", "rollups"], ["量子计算机", "量子电脑", "quantum computer", "quantum computers"],
    ["交易所", "exchange", "exchanges"], ["币安", "binance"], ["地址", "address", "addresses"], ["迁移", "migration", "migrate", "migrating"], ["零知识", "零知识证明", "zero-knowledge", "zero knowledge", "zk proof", "zk proofs", "stark", "snark"],
    ["截止", "期限", "最后期限", "deadline"], ["美国", "united states"], ["签名", "signature", "signatures"], ["共识", "consensus"], ["节点", "node", "nodes"], ["冻结", "freeze", "frozen"], ["旧地址", "老地址", "旧币", "old addresses", "old coins", "legacy addresses"]
  ];
  var ASK = /什么时候|什么时间|怎么样|怎样|如何|什么|哪些|哪个|哪条|哪一条|怎么|多少|有没有|是不是|能不能|会不会|支持|最近|最新|消息|新闻|动态|进展|情况|[的了吗呢吧和与在有会能]|抗量子|区块链|条链|[链币]/g;
  var STOP = {}; "when what which how who whose where why is are was were does do did the a an to for of in on at by and or with will would can could has have had it its this that about any all latest recent recently news update updates chain chains coin coins crypto blockchain blockchains token status progress happening now new support supports supported quantum post-quantum pq".split(" ").forEach(function (w) { STOP[w] = 1; });
  var CJK = /[㐀-鿿]/;
  function fold(s) { return String(s == null ? "" : s).normalize("NFKC").toLowerCase().replace(/[㐀-鿿]/g, function (ch) { var i = S.TRAD.indexOf(ch); return i < 0 ? ch : S.SIMP[i]; }).replace(/[\u2010-\u2015]/g, "-").replace(/\s+/g, " ").trim(); }
  var esc = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); };
  /* a Latin word counts from its start (audit in audited, never in "preaudit"), three letters or fewer only whole; bip360 is bip-360 */
  var RX = {};
  function rx(w) { return RX[w] || (RX[w] = new RegExp("(?:^|[^a-z0-9])" + esc(w).replace(/[ -]/g, "[ -]?").replace(/^([a-z]{2,5})(\d{2,})$/, "$1[ -]?$2") + (w.length <= 3 || /\d$/.test(w) ? "(?![a-z0-9])" : ""))); }
  function has(t, w) { if (w === "停机") t = t.split("零停机").join(" "); return CJK.test(w) ? t.indexOf(w) >= 0 : rx(w).test(t) || (/[a-z]{4}s$/.test(w) && rx(w.slice(0, -1)).test(t)); } /* audits finds audit */
  var WORDS = null;
  function group(w) { if (!WORDS) { WORDS = {}; G.forEach(function (g) { g.forEach(function (x) { WORDS[x] = g; }); }); } return WORDS[w] || null; }
  /* every other way an entry may write a term: its group, both languages. A longer word that has the typed one in it adds nothing (wallet: hardware wallet) */
  function alts(w) { var g = group(w) || (/s$/.test(w) && group(w.slice(0, -1))) || (w.length > 2 && /^[a-z]+$/.test(w) && group(w + "s")) || []; return g.filter(function (x) { return x !== w; }); }

  /* the coins and the words of a text. chains: as search.js reads them */
  function read(chains, text, opt) {
    var q = fold(text), coins = [], terms = [], fix = [], names = [];
    if (!q) return { coins: coins, terms: terms, fix: fix };
    /* the whole text first: "比特币", "bitcion"; then known words, longest first; then a coin's name inside a Chinese line; then word by word */
    var coin = function (w, loose) {
      if (group(w) || STOP[w] || w.length < 2) return null;
      var r = S.find(chains, w, { lang: opt.lang, tokens: null });
      if (r.exact) { var ex = r.hits.filter(function (h) { return h.tier <= 1; }); return ex.length && ex.length < 4 ? ex.map(function (h) { return h.c; }) : null; }
      if (loose && r.go) { fix.push([w, opt.lang === "zh" ? r.go.zh_name || r.go.name : r.go.name]); return [r.go]; }
      return null;
    };
    var hit = coin(q, false); if (hit) return { coins: hit, terms: [], fix: fix, whole: true };
    chains.forEach(function (c) { [c.zh_name].concat(c.aliases || []).forEach(function (n) { n = fold(n || ""); if (CJK.test(n) && n.length > 1 && !group(n)) names.push([n, c]); }); });
    var known = Object.keys(WORDS).concat([]); known.sort(function (a, b) { return b.length - a.length; }); names.sort(function (a, b) { return b[0].length - a[0].length; });
    if (CJK.test(q)) names.forEach(function (x) { if (q.indexOf(x[0]) >= 0) { if (coins.indexOf(x[1]) < 0) coins.push(x[1]); q = q.split(x[0]).join(" "); } });
    known.forEach(function (k) {
      if (CJK.test(k) ? q.indexOf(k) >= 0 : (/[ ]/.test(k) || k.length > 3) && new RegExp("(^|[^a-z0-9-])" + esc(k) + "($|[^a-z0-9-])").test(q)) {
        if (STOP[k]) return;
        terms.push(k); q = CJK.test(k) ? q.split(k).join(" ") : q.replace(new RegExp("(^|[^a-z0-9-])" + esc(k) + "(?=$|[^a-z0-9-])", "g"), "$1 ");
      }
    });
    q = q.replace(/([a-z0-9])(?=[㐀-鿿])|([㐀-鿿])(?=[a-z0-9])/g, "$& ").replace(ASK, " ");
    q.split(/[\s,，。.？?!！、/;；:：()（）"'“”「」]+/).forEach(function (w) {
      w = w.replace(/^[#$@]+/, ""); if (!w || STOP[w]) return;
      var c = coin(w, false); if (c) { c.forEach(function (x) { if (coins.indexOf(x) < 0) coins.push(x); }); return; }
      if (terms.indexOf(w) < 0) terms.push(w);
    });
    return { coins: coins, terms: terms, fix: fix, coin: coin };
  }

  /* the time a text names: {t: does this day belong, rest: the other words}, or null. A day without a year is that day of any year; 29/12 is read as 12/29 */
  var MON = "jan feb mar apr may jun jul aug sep oct nov dec".split(" "), ME = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
  function when(q, now) {
    var two = function (n) { return (n < 10 ? "0" : "") + +n; }, iso = function (d) { return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()); }, back = function (n) { var d = new Date(now || Date.now()); d.setDate(d.getDate() - n); return iso(d); };
    var B = "(^|[\\s,，])", E = "(?=$|[\\s,，]|[㐀-鿿])", mm = function (w) { return MON.indexOf(w.slice(0, 3)) + 1; };
    var is = function (f, k) { f.k = k; return f; }; /* what the page writes on the tag: a day, a month, a year; "this week" keeps the words typed */
    var day = function (y, m, d) { if (m > 12 && d <= 12) { var x = m; m = d; d = x; } return m >= 1 && m <= 12 && d >= 1 && d <= 31 ? is(function (e) { return y ? e === y + "-" + two(m) + "-" + two(d) : e.slice(4) === "-" + two(m) + "-" + two(d); }, { y: +y, m: m, d: d }) : null; };
    var month = function (y, m) { return m >= 1 && m <= 12 ? is(function (e) { return y ? e.slice(0, 7) === y + "-" + two(m) : e.slice(4, 7) === "-" + two(m); }, { y: +y, m: m }) : null; };
    var P = [
      [B + "(20\\d\\d)\\s*[-/.年]\\s*(\\d{1,2})\\s*[-/.月]\\s*(\\d{1,2})\\s*[日号]?" + E, function (m) { return day(m[2], +m[3], +m[4]); }],
      [B + "(20\\d\\d)\\s*[-/.年]\\s*(\\d{1,2})\\s*月?份?" + E, function (m) { return month(m[2], +m[3]); }],
      ["(^|[^\\d])(\\d{1,2})\\s*月\\s*(\\d{1,2})\\s*[日号]?" + E, function (m) { return day("", +m[2], +m[3]); }],
      ["(^|[^\\d])(\\d{1,2})\\s*月份?" + E, function (m) { return month("", +m[2]); }],
      [B + "(\\d{1,2})[-/](\\d{1,2})" + E, function (m) { return day("", +m[2], +m[3]); }], [B + "(\\d{1,2})\\.(\\d{2})" + E, function (m) { return day("", +m[2], +m[3]); }], /* 12.29 is a day, 8.1 a version */
      [B + ME + "\\s*(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(20\\d\\d))?" + E, function (m) { return day(m[4] || "", mm(m[2]), +m[3]); }],
      [B + "(\\d{1,2})(?:st|nd|rd|th)?\\s*" + ME + "(?:,?\\s*(20\\d\\d))?" + E, function (m) { return day(m[4] || "", mm(m[3]), +m[2]); }],
      [B + ME + ",?\\s*(20\\d\\d)" + E, function (m) { return month(m[3], mm(m[2])); }],
      [B + "(january|february|april|june|july|august|september|october|november|december)" + E, function (m) { return month("", mm(m[2])); }],
      ["(今天|\\btoday\\b)", function () { var d = back(0); return function (e) { return e === d; }; }], ["(昨天|\\byesterday\\b)", function () { var d = back(1); return function (e) { return e === d; }; }],
      ["(这周|本周|这一周|\\bthis week\\b)", function () { var d = back((new Date(back(0) + "T00:00:00Z").getUTCDay() + 6) % 7); return function (e) { return e >= d; }; }], /* a week starts on Monday here */
      ["(近一周|最近一周|过去一周|\\bpast week\\b|\\blast 7 days\\b)", function () { var d = back(6); return function (e) { return e >= d; }; }], ["(这个月|本月|\\bthis month\\b)", function () { return month(back(0).slice(0, 4), +back(0).slice(5, 7)); }],
      [B + "(20[12]\\d)\\s*年?" + E, function (m) { return is(function (e) { return e.slice(0, 4) === m[2]; }, { y: +m[2] }); }]];
    for (var i = 0; i < P.length; i++) { var m = q.match(new RegExp(P[i][0])), t = m && P[i][1](m); if (t) return { t: t, k: t.k || null, raw: m[0].trim(), rest: q.replace(m[0], " ") }; }
    return null;
  }

  /* find(index, text, {lang, chains}) → {lit: [entry], near: [entry], via: [word], fix: [[typed, read as]], coins: [chain], terms: [word], none: bool}
     index: [{c: [chain ids], d: day, s: everything it says, in both languages, folded, …}], newest first */
  function find(index, text, opt) {
    var r = look(index, text, opt); if (!r.none || r.empty) return r;
    if (opt.open) { var half = typing(index, text, opt); if (half) return half; }
    /* without the time; without the words; without the coin: how many there are, and the first and the last day of them */
    var try1 = function (what) { var o = {}, k; for (k in opt) o[k] = opt[k]; o.no = what; var x = look(index, text, o); if (x.empty) return null; var es = x.lit.concat(x.near); return es.length ? { what: what, n: es.length, last: es[0].d, first: es.reduce(function (m, e) { return e.d < m ? e.d : m; }, es[0].d) } : null; };
    var parts = (r.wh ? 1 : 0) + (r.asked.length ? 1 : 0) + (r.coins.length ? 1 : 0);
    r.drop = parts > 1 ? [r.wh && try1("when"), r.asked.length && try1("terms"), r.coins.length && try1("coins")].filter(Boolean) : [];
    if (parts > 2 && !r.drop.length && r.coins.length) { var o = {}, k; for (k in opt) o[k] = opt[k]; o.no = "rest"; var x = look(index, text, o); if (x.lit.length) r.drop = [{ what: "rest", n: x.lit.length, last: x.lit[0].d, first: x.lit[x.lit.length - 1].d }]; }
    return r;
  }
  /* a word that is still being typed: "ap" is the beginning of Aptos, "strk 202" of a year. Until Enter is pressed it stands for what begins with it,
     and half a number for nothing yet: every coin's name went through "not found" on its way (0.7.64) */
  function typing(index, text, opt) {
    var m = String(text).match(/^([^]*?)([A-Za-z0-9.\/-]+)$/); if (!m) return null;
    var w = fold(m[2]), head = m[1].trim(), r = null;
    if (/^[a-z][a-z0-9-]*$/.test(w)) {
      var ids = opt.chains.filter(function (c) { return [c.name, c.ticker].concat(c.aliases || []).some(function (n) { return n && fold(n).indexOf(w) === 0; }); }).map(function (c) { return c.id; }), rx = new RegExp("(^|[^a-z0-9])" + esc(w));
      var es = index.filter(function (e) { return rx.test(e.s) || e.c.some(function (x) { return ids.indexOf(x) >= 0; }); });
      r = head ? look(es, head, opt) : { lit: es, near: [], also: [], via: [], fix: [], coins: [], terms: [w], asked: [], wh: null, none: !es.length };
      if (!r.none) r.asked = (r.asked || []).concat(m[2]);
    } else if (/^\d{1,3}$/.test(w) && head) r = look(index, head, opt);
    else if (/^20\d\d[.\/-]$/.test(w)) r = look(index, head + " " + w.slice(0, 4), opt);
    return r && !r.none ? r : null;
  }
  function look(index, text, opt) {
    var none = { lit: [], near: [], via: [], fix: [], coins: [], terms: [], none: true, empty: true };
    group("");
    var wh = when(fold(text), opt.now), r = read(opt.chains, wh ? wh.rest : text, opt), asked = r.terms.slice();
    if (opt.no === "when" || opt.no === "rest") wh = null; if (opt.no === "terms" || opt.no === "rest") r.terms = []; if (opt.no === "coins") r.coins = [];
    if (!r.coins.length && !r.terms.length && !wh) return none;
    var inCoin = function (e) { return !r.coins.length || r.coins.some(function (c) { return e.c.indexOf(c.id) >= 0; }); };
    var said = r.coins.map(function (c) { return [c.name, c.zh_name].filter(Boolean).map(fold).filter(function (n) { return CJK.test(n) || n.length > 3; }); });
    /* a word no entry has, in any form: a coin with a letter wrong, else the word it is nearest to */
    var terms = [], lost = [];
    r.terms.forEach(function (w) {
      var a = alts(w); if (index.some(function (e) { return has(e.s, w) || a.some(function (x) { return has(e.s, x); }); })) { terms.push([w, a]); return; }
      var c = r.coin && r.coin(w, true); if (c) { r.coins = r.coins.concat(c); return; }
      if (/^[a-z][a-z0-9+-]{3,}$/.test(w)) {
        var V = vocab(index), best = null, lim = w.length < 7 ? 1 : 2; Object.keys(V).forEach(function (v) { if (v[0] !== w[0]) return; var d = S.ed(w, v, lim); if (d <= lim && (!best || d < best[0] || (d === best[0] && V[v] > best[1]))) best = [d, V[v], v]; });
        if (best) { r.fix.push([w, best[2]]); terms.push([best[2], alts(best[2])]); return; }
      }
      lost.push(w);
    });
    if (lost.length) return { lit: [], near: [], also: [], via: [], fix: r.fix, coins: r.coins, terms: r.terms, asked: asked, wh: wh, none: true };
    var lit = [], near = [], via = [], also = [];
    index.forEach(function (e) {
      if (wh && !wh.t(e.d)) return;
      var own = inCoin(e), by = !own && terms.length === 0 && said.some(function (ns) { return ns.some(function (n) { return has(e.s, n); }); });
      if (!own && !by) return;
      var w = [], ok = terms.every(function (t) { if (has(e.s, t[0])) return true; var a = t[1].filter(function (x) { return has(e.s, x); }), zh = opt.lang === "zh"; if (!a.length) return false;
        /* the word named above the list is one this page's reader can read in the entry */
        w.push(a.filter(function (x) { return CJK.test(x) === zh; })[0] || (zh ? a[0] : "")); return true; });
      if (!ok) return;
      if (by) also.push(e); else if (w.length) { near.push(e); w.forEach(function (x) { if (x && via.indexOf(x) < 0) via.push(x); }); } else lit.push(e);
    });
    return { lit: lit, near: near, also: also, via: via, fix: r.fix, coins: r.coins, terms: terms.map(function (t) { return t[0]; }), asked: asked, wh: wh, none: !lit.length && !near.length && !also.length };
  }
  var VOC = null, VOF = null;
  function vocab(index) { if (VOF !== index) { VOF = index; VOC = {}; index.forEach(function (e) { (e.s.match(/[a-z][a-z0-9+-]{3,}/g) || []).forEach(function (w) { VOC[w] = (VOC[w] || 0) + 1; }); }); } return VOC; }

  var api = { find: find, read: function (chains, text, opt) { group(""); var wh = when(fold(text), opt.now), r = read(chains, wh ? wh.rest : text, opt); r.wh = wh; return r; }, fold: fold, G: G };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.PQNews = api;
})(globalThis);
