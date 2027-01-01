/* Post-Quantum Blockchains · the image drawer. Draws every share image on a canvas: the link-preview card of each page
   (1200 x 630, drawn once per deploy by scripts/og_cards.py in headless Chrome), the news items' ready images, and the images a
   reader makes on /make/ (X landscape 1200 x 675, Telegram square 1080 x 1080).

   2026-12-16 design. One card says one thing: a short headline with the conclusion, at most one supporting line, one figure.
   The figure is the staircase of our logo: a chain's icon stands on the step it has reached, the steps below it are lit and
   the steps above are dark. Orange: holders cannot use it yet; green: they can today; purple: neutral. The footer is one line:
   the logo mark and the page's address. The words are PQSay's (say.js), the same ones the share text says; this file only
   lays them out. Nothing is ever cut or printed over another text: either is recorded in PQCards.cuts, and scripts/site/og_cards.js
   and the browser tests fail on it.

   Loaded only on /make/ (app.js adds it when the page opens), never on other pages. */
"use strict";
(function () {
  const SIZES = { og: [1200, 630], x: [1200, 675], tg: [1080, 1080], board: [1080, 1440] }; /* board: 3:4, the tallest a post on X shows whole */
  const DARK = { bg: "#0d0c15", ink: "#f3f2fa", ink2: "#cbc8dc", bold: "#ffffff", foot: "#b9b5cf", label: "#a19db8", dark: "#211f30", lit: ["#8d7cf0", "#5a4bb0"], idle: "#3a3658", tile: "#1b1928", tileOn: "#123527" };
  const TONE_D = { no: ["#ffb066", "#b5651f"], yes: ["#54e0a0", "#1f8f5e"], v: ["#b9adff", "#6a5bd0"] };
  const LOGO_D = [["#5a4d9c", 5], ["#6f5dc2", 9], ["#8873e0", 13], ["#a596f4", 17], ["#c5bcfd", 21], ["#ece8ff", 26]];
  /* 0.7.37: the light card (the two styles that offer it: said, steps), from the site's own light colours (style.css :root) */
  const LIGHT = { bg: "#ffffff", ink: "#14131f", ink2: "#363448", bold: "#14131f", foot: "#4d4c5f", label: "#4d4c5f", dark: "#e9e9f1", lit: ["#7561d1", "#5530be"], idle: "#c9c8d6", tile: "#f2f2f7", tileOn: "#dff3e8" };
  const TONE_L = { no: ["#8a4b08", "#c9771f"], yes: ["#146c40", "#2f9d68"], v: ["#5935be", "#8f7ee6"] };
  const LOGO_L = [["#d3ccf6", 5], ["#bcb3e9", 9], ["#9789df", 13], ["#7561d1", 17], ["#5530be", 21], ["#330e7d", 26]];
  let C = DARK, TONE = TONE_D, LOGO = LOGO_D; /* set for each image (draw) */
  const FONT = '"Space Grotesk", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", Arial, sans-serif';
  const zh = () => lang === "zh";
  const byId = () => { if (!byId.m) byId.m = new Map((D.chains || []).map((c) => [c.id, c])); return byId.m; };
  const chainOf = (id) => byId().get(id) || (D.watch || []).find((c) => c.id === id) || ((D.scatter && D.scatter.chains || []).find((c) => c.id === id)) || (D.names && D.names[id] && { id, name: D.names[id].en, icon: D.names[id].icon, ticker: id });

  /* what the tests read after each image: the smallest text size, the texts that did not fit, every text drawn, the empty band */
  let MIN = Infinity, CUTS = [], TEXTS = [], BOXES = [], BREAKS = [], FOOT = null, ECO = null, BOARD = null, MARKED = false, ALT = ""; /* ALT: the image in words, for a screen reader (said, steps); BOARD: the rows a board or a list of changes shows, ECO: what the ecosystem map showed, MARKED: a chart was drawn with the handle in it, for the tests */
  /* no text under 24 px on a 1200-px wide image, the same share of the width on the square */
  const floorOf = (W) => Math.round(24 * W / 1200);
  const RUN = FONT.replace('"Space Grotesk", ', ""); /* running text on the board: Noto Sans SC's Latin letters are narrower, so the text can be larger */
  const fnt = (x, wt, px, sp = 0, fam = FONT) => { MIN = Math.min(MIN, px); x.font = `${wt} ${px}px ${fam}`; if ("letterSpacing" in x) x.letterSpacing = `${sp}px`; return px; };
  const text = (x, t, X, Y) => { if (t) TEXTS.push(t); put(x, t, X, Y); };
  /* 0.7.41: every text leaves the box its ink fills. Two boxes on one height with less than 4 px between them are a fault like a cut text (draw), so a card whose words run into the
     names under the steps is never published. The handle behind a chart and the letters of a mark are no texts to read: they leave no box */
  function put(x, t, X, Y, row) { /* row: the pieces of one line, one box */
    x.fillText(t, X, Y); if (!String(t).trim()) return;
    const m = x.measureText(t), T = x.getTransform(), P = [[X - m.actualBoundingBoxLeft, Y - m.actualBoundingBoxAscent], [X + m.actualBoundingBoxRight, Y + m.actualBoundingBoxDescent]].map(([a, b]) => [T.a * a + T.c * b + T.e, T.b * a + T.d * b + T.f]);
    const b = { t, a: Math.min(P[0][0], P[1][0]), b: Math.min(P[0][1], P[1][1]), c: Math.max(P[0][0], P[1][0]), d: Math.max(P[0][1], P[1][1]) };
    if (row && row.b) { const r = row.b; r.t += t; r.a = Math.min(r.a, b.a); r.b = Math.min(r.b, b.b); r.c = Math.max(r.c, b.c); r.d = Math.max(r.d, b.d); } else { if (row) row.b = b; BOXES.push(b); }
  }
  const meet = () => { const out = []; BOXES.forEach((p, i) => { for (const q of BOXES.slice(i + 1)) { const w = Math.min(p.c, q.c) - Math.max(p.a, q.a), h = Math.min(p.d, q.d) - Math.max(p.b, q.b); if (w > -4 && h > 2) out.push(`two texts meet (${Math.round(w)} x ${Math.round(h)} px): "${p.t.trim()}" and "${q.t.trim()}"`); } }); return out; };

  /* where a line may break (专页 12-10): Chinese only between words, by the browser's word segmenter (never 「方/案」), never
     between a number and its unit (「2,050 万枚」, "20.5 million"), never between a label and its number ("round 2", 「第 2 轮」),
     never after an opening bracket, and never with a closing mark at a line start */
  const SEG = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter("zh", { granularity: "word" }) : null, segC = new Map();
  /* 0.7.38: our own terms, which the word segmenter does not know (it split 「真/币」「测试/网」「密/钥」): no line breaks inside one */
  const TERMS = /区块链|助记词|所有权|第[一二三四]季度|中下旬|付过款|后继|写明|抗量子|测试网|开发网|以太坊|比特币|币安|基金会|验证者|持有者|持币人|真币|隐私币|密钥|公钥|私钥|哈希|格密码|零知识|验签|多签|预编译|代码库|正式版|开发版|新地址|旧地址|硬分叉|软分叉|手续费|质押|跨链|桥接|二层|出块|区块|上线|链上|待收录|收录|评级|用不上|用得上|还没有|还没|花费|换上|能用|现在/g;
  /* 0.7.41: nor inside a chain's Chinese name (「互联网/计算机」) */
  let ZH_NAMES = null; const zhNames = () => ZH_NAMES || (ZH_NAMES = new RegExp([...new Set((D.chains || []).map((c) => c.zh_name).filter((n) => /[一-鿿]{2}/.test(n || "")))].sort((a, b) => b.length - a.length).join("|") || "(?!)", "g"));
  const wordStarts = (s) => { let b = segC.get(s); if (!b) { b = new Set(); for (const g of SEG.segment(s)) b.add(g.index); for (const re of [TERMS, zhNames()]) for (const m of s.matchAll(re)) for (let k = 1; k < m[0].length; k++) b.delete(m.index + k); segC.set(s, b); } return b; };
  const UNIT = /^[万亿千百枚个条项套人轮级年月日天倍%％]/, UNIT_EN = /^(million|billion|thousand|trillion|times|BTC|ETH|posts|blockchains?|people)\b/i;
  const LBL = /(?:^|[^A-Za-z])(?:[Ss]tage|[Ss]tep|[Pp]hase|[Vv]ersion|[Ll]evel|[Rr]ound|[Cc]ategory|[Tt]op|[Tt]hese|[Oo]ther|No\.|[A-Z]{2,6})\s+$/, LBL_ZH = /(?:阶段|第|版本|级别|等级|前|这|近)\s*$/, NUM_START = /^(?:[#№]?\d|v\d)/, OF = /(?:^|\s)(?:\d+|None|All) (?:of (?:the )?)?$/; /* "17 of the top 20", "None of these 4": one count */
  function toksOf(s) {
    const raw = s.match(/[　-鿿＀-￯][，。、；：？！）」』》”]*|[^\s　-鿿＀-￯]+[，。、；：？！）」』》”]*\s*|\s+/g) || [];
    const b = SEG && /[一-鿿]/.test(s) ? wordStarts(s) : null, out = []; let off = 0;
    for (const t of raw) {
      const prev = out[out.length - 1];
      const glue = prev != null && ((b && /^[一-鿿]/.test(t) && /[一-鿿]$/.test(prev) && (!b.has(off) || /^(?:[的了]|里(?!程碑))/.test(s.slice(off, off + 3)))) /* 0.7.41: nor does a line start with 的, 了 or 里 (「115 条区块链 / 里，」) */
        || (/\d\s*$/.test(prev) && (UNIT.test(t) || UNIT_EN.test(t))) || (UNIT.test(t) && /[万亿千百]$/.test(prev))
        || (/主$/.test(prev) && /^网/.test(t)) || (/抗$/.test(prev) && /^量/.test(t)) || (/抗量子$/.test(prev) && /^[签的]/.test(t)) || (/^\s+$/.test(t) && LBL_ZH.test(prev)) || ((LBL.test(prev) || LBL_ZH.test(prev)) && NUM_START.test(t)) || (OF.test(prev) && /^(?:of|the|top|these) $/.test(t)) || /[（「『《【“(\[]$/.test(prev));
      if (glue) out[out.length - 1] = prev + t; else out.push(t);
      off += t.length;
    }
    return out;
  }
  /* for the tests: a plain text wrapped at a width */
  function wrap(x, t, maxW) {
    const lines = []; let cur = "";
    for (const k of toksOf(String(t || ""))) { const nx = cur + k; if (x.measureText(nx.trimEnd()).width <= maxW || !cur) { cur = nx; continue; } lines.push(cur.trimEnd()); cur = k.trimStart(); }
    if (cur.trim()) lines.push(cur.trimEnd());
    lines.slice(1).forEach((q, i) => BREAKS.push([lines[i], q]));
    return lines;
  }

  /* ---------- marked text ("[coloured] {big} *bold*", say.js) ---------- */
  function runsOf(line, st = "") { /* st: the mark still open from the line before */
    const out = [];
    for (const m of line.matchAll(/([[\]{}*])|([^[\]{}*]+)/g)) {
      if (m[1]) st = m[1] === "[" || m[1] === "{" ? m[1] : m[1] === "*" ? (st === "*" ? "" : "*") : "";
      else out.push([m[2], st]);
    }
    out.open = st; return out;
  }
  /* sty(mark) → {wt, px, fill}: the pieces of one token, each in its own font */
  const setF = (x, s) => fnt(x, s.wt, s.px, s.sp || 0, s.fam);
  function pieces(line, sty, open) {
    const runs = runsOf(line, open), full = runs.map((r) => r[0]).join(""), toks = toksOf(full), out = []; let ri = 0, ro = 0;
    for (const t of toks) { const ps = []; let n = t.length;
      while (n > 0) { const [rt, rs] = runs[ri], k = Math.min(n, rt.length - ro); ps.push([rt.slice(ro, ro + k), sty(rs)]); ro += k; n -= k; if (ro === rt.length) { ri++; ro = 0; } }
      out.push(ps); }
    out.open = runs.open; return out;
  }
  const widthOf = (x, ps) => ps.reduce((w, [t, s]) => { setF(x, s); return w + x.measureText(t).width; }, 0);
  const trimEnd = (ps) => { const o = ps.map((p) => p.slice()); while (o.length) { const l = o[o.length - 1]; l[0] = l[0].trimEnd(); if (l[0]) break; o.pop(); } return o; };
  const merge = (ps) => ps.reduce((o, [t, s]) => { const l = o[o.length - 1]; if (l && l[1] === s) l[0] += t; else o.push([t, s]); return o; }, []);
  /* the same number of lines, as even as they can be (no orphaned word), and a coloured phrase kept on one line when it can be */
  function even(x, toks, maxW, k) {
    const n = toks.length, line = (i, j) => trimEnd(merge(toks.slice(i, j).flatMap((t, q) => q ? t : t.map((p, r) => r ? p : [p[0].trimStart(), p[1]])))), memo = new Map();
    const cost = (i, j) => { const key = i * 1000 + j; if (!memo.has(key)) { const w = widthOf(x, line(i, j)), a = toks[j - 1], b = toks[j]; const split = b && a[a.length - 1][1] === b[0][1] && b[0][1].keep;
      memo.set(key, w > maxW + 0.5 ? Infinity : ((maxW - w) / maxW) ** 2 + (split ? 0.15 : 0) + (k > 1 && w < maxW * 0.34 ? 0.35 : 0)); /* not a lone short word either */ } return memo.get(key); };
    let best = Array.from({ length: n + 1 }, (_, i) => i ? null : [0, []]);
    for (let l = 0; l < k; l++) { const nx = Array(n + 1).fill(null);
      for (let i = 0; i < n; i++) if (best[i]) for (let j = i + 1; j <= n; j++) { const c = cost(i, j); if (c === Infinity) break; const t = best[i][0] + c; if (!nx[j] || t < nx[j][0]) nx[j] = [t, [...best[i][1], [i, j]]]; }
      best = nx; }
    return best[n] && best[n][1].map(([i, j]) => line(i, j));
  }
  /* 「12 月 25 日」 stays on one line (the pairs of said) */
  const wholeDays = (toks) => toks.reduce((o, t) => { const p = o[o.length - 1], end = p && p.map((q) => q[0]).join(""); if (p && /月\s*$/.test(end) && /^(?:\s+$|\d)/.test(t[0][0])) o[o.length - 1] = [...p, ...t]; else o.push(t); return o; }, []);
  /* the lines of a marked text at a width; null when a word is wider than the width */
  function flow(x, src, maxW, sty0, full) { /* full: running text, each line as full as it goes (a headline's lines are evened out) */
    const memo = new Map(), sty = (m) => { if (!memo.has(m)) memo.set(m, sty0(m)); return memo.get(m); };
    const at = (toks, W) => { const ls = []; let cur = [];
      for (const t of toks) { const nx = merge([...cur, ...t]); if (!cur.length || widthOf(x, trimEnd(nx)) <= W) { cur = nx; continue; } ls.push(trimEnd(cur)); cur = merge(t.map((p, i) => i ? p : [p[0].trimStart(), p[1]])); }
      if (cur.length) ls.push(trimEnd(cur)); return ls; };
    const out = []; let open = "";
    for (const para of String(src).split("\n")) {
      let toks = pieces(para, sty, open); open = toks.open; if (full === 2) toks = wholeDays(toks); let ls = at(toks, maxW);
      if (ls.some((l) => widthOf(x, l) > maxW + 0.5)) return null;
      if (ls.length > 1 && !full) ls = even(x, toks, maxW, ls.length) || ls;
      out.push(...ls);
    }
    return out;
  }
  function drawLines(x, ls, X, Y, lh) {
    const t = ls.map((l) => l.map((p) => p[0]).join("")); t.slice(1).forEach((q, i) => BREAKS.push([t[i], q]));
    ls.forEach((l, i) => { let cx = X; TEXTS.push(l.map((p) => p[0]).join("")); const row = {}; for (const [t, s] of l) { setF(x, s); x.fillStyle = s.fill; put(x, t, cx, Y + i * lh, row); cx += x.measureText(t).width; } });
  }
  /* the largest of the sizes at which the text takes at most n lines (or one line per line of its own) and h high */
  function fitText(x, src, maxW, sizes, lhK, n, h, sty) {
    for (const px of sizes) { const ls = flow(x, src, maxW, (m) => sty(m, px)), lh = Math.round(px * lhK); if (ls && ls.length <= n && ls.length * lh <= h) return { ls, px, lh, h: ls.length * lh }; }
    return null;
  }

  /* ---------- shapes ---------- */
  function rr(x, X, Y, w, h, r, b = r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, b); x.arcTo(X, Y + h, X, Y, b); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
  const grad = (x, Y, h, [a, b]) => { const g = x.createLinearGradient(0, Y, 0, Y + h); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
  function step(x, X, Y, w, h, fill) { x.fillStyle = typeof fill === "string" ? fill : grad(x, Y, h, fill); rr(x, X, Y, w, h, Math.min(12, h / 2, w / 4), Math.min(4, h / 2)); x.fill(); }
  const IMG = new Map();
  function img(src) {
    if (!IMG.has(src)) IMG.set(src, new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }));
    return IMG.get(src);
  }
  const iconSrc = (c) => c && c.icon ? `${D.base}assets/icons/${c.id}.png` : null;
  /* a dark mark on a transparent ground (Ethereum, Algorand) would vanish on the dark card: it gets a light ground */
  const DIM = new Map(), PALE = new Map(); /* PALE: the other way round, a white mark on a transparent ground, for the light card */
  function dim(id, i) {
    if (!i || DIM.has(id)) return; const n = 32, c = document.createElement("canvas"); c.width = c.height = n; const x = c.getContext("2d"); x.drawImage(i, 0, 0, n, n);
    const d = x.getImageData(0, 0, n, n).data; let a = 0, l = 0, r = 0;
    for (let k = 0; k < d.length; k += 4) { a += d[k + 3]; l += d[k + 3] * (0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2]) / 255; const q = k / 4; if (d[k + 3] > 40) r = Math.max(r, Math.abs(q % n - n / 2 + 0.5), Math.abs(Math.floor(q / n) - n / 2 + 0.5)); }
    DIM.set(id, a < 0.75 * 255 * n * n && l / (a || 1) < 0.42 ? Math.max(0.5, (r + 0.5) * 2 / n) : 0); /* how much of the file the mark fills */
    PALE.set(id, a < 0.75 * 255 * n * n && l / (a || 1) > 0.8 ? Math.max(0.5, (r + 0.5) * 2 / n) : 0);
  }
  const IC = new Map(); /* the icons this image needs, loaded before it is drawn */
  /* a chain's mark, round or as a rounded square; a chain without an icon shows its ticker, or its first letter when the
     ticker does not fit (a mark like an icon, not a text to read: it is outside the size floor) */
  function mark(x, id, X, Y, s, round, grey, nm) { /* nm: the name of a chain this page's data does not carry */
    const c = chainOf(id), i = IC.get(id), r = round ? s / 2 : s * 0.26;
    x.save(); rr(x, X, Y, s, s, r); x.clip();
    if (grey && "filter" in x) x.filter = "grayscale(1)";
    if (grey) x.globalAlpha = 0.6;
    if (i && DIM.get(id)) { x.fillStyle = "#e6e3f5"; x.fillRect(X, Y, s, s); const k = s * 0.66 / DIM.get(id); x.drawImage(i, X + (s - k) / 2, Y + (s - k) / 2, k, k); }
    else if (i && C === LIGHT && PALE.get(id)) { x.fillStyle = "#1c1630"; x.fillRect(X, Y, s, s); const k = s * 0.66 / PALE.get(id); x.drawImage(i, X + (s - k) / 2, Y + (s - k) / 2, k, k); }
    else if (i) x.drawImage(i, X, Y, s, s);
    else {
      x.fillStyle = "#39345c"; x.fillRect(X, Y, s, s); const tk = ((c && (c.ticker || c.name)) || nm || "?").toUpperCase();
      x.fillStyle = "#f3f2fa"; x.textAlign = "center"; x.textBaseline = "middle"; if ("letterSpacing" in x) x.letterSpacing = "0px";
      let t = tk.slice(0, 1), px = s * 0.5; if (tk.length <= 4) { x.font = `700 ${s * 0.33}px ${FONT}`; if (x.measureText(tk).width <= s * 0.86) { t = tk; px = s * 0.33; } }
      x.font = `700 ${px}px ${FONT}`; x.fillText(t, X + s / 2, Y + s / 2 + px * 0.05);
    }
    x.restore();
  }
  /* an icon standing on a step: round, with a ring in the card's colour */
  function stand(x, id, cx, top, d, col) {
    const Y = top - 14 - d; x.fillStyle = col; x.beginPath(); x.arc(cx, Y + d / 2, d / 2 + 9, 0, 7); x.fill();
    x.fillStyle = C.bg; x.beginPath(); x.arc(cx, Y + d / 2, d / 2 + 5, 0, 7); x.fill(); mark(x, id, cx - d / 2, Y, d, true);
  }
  /* 0.7.39: a chain is never a logo alone: its name stands beside it. A name too long for its place loses a last word that says only what it
     is (Canton Network), then its letters close up, and only then the ticker takes its place */
  const nameOf = (id) => { const c = chainOf(id) || {}; return ((lang === "zh" && c.zh_name) || c.name || id).replace(/ Protocol$/, ""); };
  const shortName = (id) => nameOf(id).replace(/ (?:Network|Chain|Blockchain|Finance)$/, "");
  function fitName(x, id, maxW, px, min, wt = 700, fam = FONT) {
    const c = chainOf(id) || {}, full = nameOf(id), forms = [...new Set([full, shortName(id), (c.ticker || full).toUpperCase()])];
    for (const t of forms) for (const [p, sp] of [[px, 0], [Math.max(min, px - 2), 0], [min, 0], [min, -0.6]]) { fnt(x, wt, p, sp, fam); const w = x.measureText(t).width; if (w <= maxW) { if ("letterSpacing" in x) x.letterSpacing = "0px"; return { t, px: p, sp, wt, fam, w }; } }
    CUTS.push(full); fnt(x, wt, min, 0, fam); return { t: forms[forms.length - 1], px: min, sp: 0, wt, fam, w: maxW };
  }
  const putName = (x, n, X, Y, fill, mid) => { fnt(x, n.wt, n.px, n.sp, n.fam); x.fillStyle = fill; if (mid) x.textAlign = "center"; text(x, n.t, X, Y); x.textAlign = "left"; if ("letterSpacing" in x) x.letterSpacing = "0px"; };
  /* two lines: at the space nearest the middle, or (Chinese, no space) after two thirds: 暂无公开 / 进展 */
  function split2(t) { const m = t.length / 2; let k = -1; for (let i = 0; i < t.length; i++) if (t[i] === " " && (k < 0 || Math.abs(i - m) < Math.abs(k - m))) k = i; return k < 0 ? [t.slice(0, Math.ceil(t.length * 2 / 3)), t.slice(Math.ceil(t.length * 2 / 3))] : [t.slice(0, k), t.slice(k + 1)]; }
  /* a label centred under a step; one wider than its step gets its letters closer, then (a wide fallback font) a smaller size */
  function label(x, t, cx, Y, maxW, col, px, floor, wt = 700) {
    for (const [p, sp] of [[px, 0], [px, -1], [px, -2], [Math.max(floor, px - 2), -2], [Math.max(floor, px - 4), -2.5]]) { fnt(x, wt, p, sp); if (x.measureText(t).width <= maxW) break; }
    x.fillStyle = col; x.textAlign = "center"; text(x, t, cx, Y); x.textAlign = "left"; if ("letterSpacing" in x) x.letterSpacing = "0px";
  }

  /* the same, set from the left */
  function label2(x, t, X, Y, maxW, col, px, floor, wt = 700) { let p = Math.max(px, floor); for (; p > floor; p = Math.max(floor, p - 2)) { fnt(x, wt, p); if (x.measureText(t).width <= maxW) break; } /* 0.7.41: an odd size stepped to 23, under the smallest */ for (const s of [0, -0.6, -1.2]) { fnt(x, wt, p, s); if (x.measureText(t).width <= maxW) break; } if (x.measureText(t).width > maxW) CUTS.push(t); x.fillStyle = col; text(x, t, X, Y); if ("letterSpacing" in x) x.letterSpacing = "0px"; }

  /* ---------- figures: each fills the box B {X, Y, W, H}; its labels are inside the box ---------- */
  /* 0.7.31 (P206): the maker's handle, faint, in the middle of a chart's plot area, two fifths of its width, drawn before the data (the same as on the page's own charts, app.js wmText) */
  function handle(x, X, Y, W, H) { const px = Math.min(W * 0.4 / 7.1, H * 0.5); x.save(); fnt(x, 700, px); x.globalAlpha = 0.085; x.fillStyle = C.ink; x.textAlign = "center"; x.fillText("@balance0014", X + W / 2, Y + H / 2 + px * 0.35); x.restore(); MARKED = true; }
  /* a handful of chains stand on the staircase; more of them, or groups that are no steps, are read in rows */
  const staired = (f) => !!f.steps && f.cols.reduce((a, c) => a + c.ids.length, 0) <= 5 && Math.max(...f.cols.map((c) => c.ids.length)) <= 4;
  const FIG = {
    /* the six steps: `at` is the step reached (null: none, all lit), the icon stands on it */
    stairs(x, B, f, tone, fl) { return FIG.steps(x, B, { labels: PQSay.STEPS(), at: f.at, id: f.id, all: f.at == null, num: 1 }, tone, fl); },
    chainSteps(x, B, f, tone, fl) {
      const labels = PQSay.STEPS(), px = 38, row = 92, gap = 14; /* 11.4 px on a phone 360 wide; a name on two lines stays closer to itself than to the next row */
      const cols = B.W > 800 ? 3 : 2, w = (B.W - gap * (cols - 1)) / cols;
      const start = B.Y + B.H - row * Math.ceil(labels.length / cols);
      const plot = { ...B, H: start - B.Y - 12 };
      if (plot.H < 108) { CUTS.push("chain stage legend"); return true; }
      FIG.steps(x, plot, { labels, at: f.at, id: f.id, num: 1, legend: true }, tone, fl);
      labels.forEach((t, i) => {
        const X = B.X + i % cols * (w + gap), Y = start + Math.floor(i / cols) * row;
        const fill = i === f.at ? TONE[tone][0] : C.label;
        const lines = fitText(x, t, w - 40, [px], 1, 2, row, () => ({ wt: 700, px, fill }));
        if (!lines) { CUTS.push(t); return; }
        fnt(x, 700, px); x.fillStyle = fill; text(x, String(i), X, Y + px);
        drawLines(x, lines.ls, X + 36, Y + px, lines.lh);
      });
      return true;
    },
    steps(x, B, f, tone, fl) {
      const n = f.labels.length, gap = Math.round(B.W * 0.019), w = (B.W - gap * (n - 1)) / n, lp = B.W > 800 ? 30 : 24;
      /* A13 (0.7.26): a label keeps within its own step (a gap between neighbours). 0.7.25: a stage name too wide for its step even at the smallest size (the pages' names, "No public work") goes on two lines */
      /* A13: when a name does not fit its step even at the smallest size, the names take two rows in turn (each then has its
         neighbours' room), one line each, so no two run into each other */
      const fits = (t) => { fnt(x, 700, Math.max(fl, lp - 4), -2.5); return x.measureText(t).width <= w - 8; };
      const zig = !f.small && n > 3 && !f.labels.every((t) => fits(t) || (/ /.test(t) && split2(t).every(fits))); /* 0.7.39: a wide figure has room for "Mainnet / opt-in" on the step itself */
      const lines = f.labels.map((t) => { if (zig) return [t]; const sp = / /.test(t); fnt(x, 700, sp ? lp : Math.max(fl, lp - 4), sp ? -1 : -2.5); return x.measureText(t).width > w - 8 && (sp || /[^\x00-\x7f]/.test(t)) ? split2(t) : [t]; }), two = zig || lines.some((l) => l.length > 1);
      const room = zig ? 2 * w + gap - 8 : w - 8;
      /* the names on mainnet are two words long in English: where two rows are not enough, a name takes two lines of its row */
      if (zig) lines.forEach((l, i) => { fnt(x, 700, Math.max(fl, lp - 4), -1); if (x.measureText(l[0]).width > room && / /.test(l[0])) lines[i] = split2(l[0]); });
      const odd = zig ? Math.max(...lines.filter((l, i) => !(i % 2)).map((l) => l.length)) : 0, deep = zig ? odd + Math.max(...lines.filter((l, i) => i % 2).map((l) => l.length)) : 0;
      const lh = f.small ? lp * 2.5 : zig ? lp * (0.6 + deep * 1.1) : two ? lp * 2.8 : lp * 1.75, base = B.Y + B.H - lh;
      const d = f.id ? Math.min(Math.round(w * 0.92), f.legend ? 54 : 110) : 0, hi0 = B.H - (f.legend ? 0 : lh) - (d ? d + 24 : 0), lo = f.legend ? Math.min(40, hi0 * 0.8) : hi0 * 0.145;
      const floorY = f.legend ? B.Y + B.H : base;
      /* under a wide figure the steps above the icon may rise past it: no empty band over a chain on a low step */
      const hi = d && B.W > 800 && f.at ? Math.min(B.H - (f.legend ? 0 : lh), lo + (hi0 - lo) * (n - 1) / f.at) : hi0, hOf = (i) => lo + (hi - lo) * i / (n - 1);
      for (let i = 0; i < n; i++) {
        const X = B.X + i * (w + gap), h = hOf(i), on = i === f.at;
        step(x, X, floorY - h, w, h, on ? TONE[tone] : f.all || i < f.at ? C.lit : C.dark);
        /* a long name under the first or last step keeps to the figure's own edges when the figure is as wide as the picture */
        /* 0.7.40: the step says which one it is, as on the picture of all chains */
        if (f.num) { fnt(x, 700, fl + 2, 0); x.fillStyle = on || f.all || i < f.at ? "#ffffff" : C.label; x.textAlign = "center"; text(x, String(i), X + w / 2, floorY - Math.max(9, Math.min(16, (h - fl) / 2))); x.textAlign = "left"; }
        const mid = (t) => { if (B.W < 800) return X + w / 2; fnt(x, 700, lp, 0); const half = Math.min(x.measureText(t).width, room) / 2; return Math.max(B.X + half, Math.min(B.X + B.W - half, X + w / 2)); };
        if (!f.legend) lines[i].forEach((t, j) => label(x, t, mid(t), base + lp * (1.4 + (j + (zig && i % 2 ? odd : 0)) * 1.1), room, on ? TONE[tone][0] : C.label, lp, fl));
        if (f.small) label(x, f.small[i], X + w / 2, base + lp * 2.5, w - 8, on ? TONE[tone][0] : C.label, lp, fl, 500);
        if (on && f.id) stand(x, f.id, X + w / 2, floorY - h, d, TONE[tone][0]);
      }
      return true;
    },
    /* 0.7.39: a few chains on the steps they have reached. A step says which one it is on itself, its name and how many stand there under it
       ("0 chains" where none does): its height is how far it is, never a count. Each chain stands on its step with its name */
    cols(x, B, f, tone, fl) {
      if (!staired(f)) return FIG.ladder(x, B, f, tone, fl);
      const cs = f.cols, n = cs.length, gap = Math.round(B.W * 0.013), w = (B.W - gap * (n - 1)) / n, lp = 28, np = 28;
      const lines = cs.map((c) => { fnt(x, 700, Math.max(fl, lp - 3), -1); return x.measureText(c.l).width > w + gap - 6 && / /.test(c.l) ? split2(c.l) : [c.l]; }), deep = Math.max(...lines.map((l) => l.length));
      const base = B.Y + B.H - lp * (0.7 + (deep + 1) * 1.16), room = base - B.Y, lo = 50;
      const own = (id) => { const t = shortName(id); fnt(x, 700, fl, 0); return x.measureText(t).width > w + gap - 12 && / /.test(t) ? split2(t) : [t]; }; /* a chain alone on its step: a long name on two lines */
      const beside = (c) => c.ids.length > 1, rowOf = (d) => Math.max(d * 0.62, np + 8), need = (c, d) => (c.ids.length ? (beside(c) ? c.ids.length * rowOf(d) : d + np * 1.1 * own(c.ids[0]).length + 13) + 10 : 0);
      const rise = (d) => cs.reduce((hi, c, i) => (i ? Math.min(hi, lo + (room - need(c, d) - lo) * (n - 1) / i) : room - need(c, d) < lo ? 0 : hi), room * 0.82);
      /* the largest logos that still leave a staircase one sees climbing; with none, the steepest there is */
      const sizes = [96, 88, 80, 72, 64, 56, 48, 42], d = sizes.find((v) => rise(v) - lo >= Math.min(150, room * 0.5)) || sizes[sizes.length - 1], hi = rise(d), rowH = rowOf(d);
      /* two on one step stand beside their logos: where the ticker would have to take a name's place, the rows are used, which have the room */
      const named = cs.every((c) => !beside(c) || c.ids.every((id) => [nameOf(id), shortName(id)].includes(fitName(x, id, w + gap - 50, fl + 1, fl).t)));
      if (named && hi - lo >= (n - 1) * 9) {
        cs.forEach((c, i) => {
          const X = B.X + i * (w + gap), h = lo + (hi - lo) * i / (n - 1), cx = X + w / 2;
          step(x, X, base - h, w, h, c.yes ? TONE.yes : C.lit);
          fnt(x, 700, fl + 2, 0); x.fillStyle = "#ffffff"; x.textAlign = "center"; text(x, c.at, cx, base - 16); x.textAlign = "left";
          lines[i].forEach((t, k) => label(x, t, cx, base + lp * (1.24 + k * 1.16), w + gap - 4, c.yes ? TONE.yes[0] : C.ink2, lp, fl));
          label(x, c.n, cx, base + lp * (1.24 + deep * 1.16), w + gap - 4, C.label, fl + 1, fl, 500);
          let Y = base - h - 12;
          c.ids.slice().reverse().forEach((id) => {
            if (beside(c)) { const m = fitName(x, id, w + gap - 50, fl + 1, fl), k = Math.min(rowH - 8, w + gap - 22 - m.w), L0 = cx - (k + 8 + m.w) / 2; mark(x, id, L0, Y - k, k, true); putName(x, m, L0 + k + 8, Y - k / 2 + m.px * 0.35, C.ink2); Y -= rowH; return; }
            const nl = own(id); nl.forEach((t, k) => label(x, t, cx, Y - 4 - (nl.length - 1 - k) * np * 1.1, w + gap - 12, C.ink2, np, fl)); mark(x, id, cx - d / 2, Y - np * 1.1 * nl.length - 9 - d, d, true); });
        });
        return true;
      }
      return FIG.ladder(x, B, f, tone, fl);
    },
    /* 0.7.39: many chains, or chains in groups: a row for each step (the furthest on top) or group, with its count, then every chain in it by logo
       and name. What does not fit is counted at the end of its row, never dropped in silence */
    ladder(x, B, f, tone, fl) {
      const rows = f.steps ? f.cols.slice().reverse() : f.cols;
      const plan = (px, k, cut) => {
        const lh = Math.round(px * k), d = Math.round(px * 1.22), gx = Math.round(px * 0.72); let aw = 0, lw = 0, nw = 0;
        rows.forEach((r) => { if (r.at) { fnt(x, 500, px - 1 > fl ? px - 1 : fl); aw = Math.max(aw, x.measureText(r.at).width + 14); } fnt(x, 700, px); lw = Math.max(lw, x.measureText(r.l).width); fnt(x, 500, px); nw = Math.max(nw, x.measureText(r.n).width); });
        const X0 = aw + lw + 18 + nw + 26, W = B.W - X0 - 14, out = [];
        rows.forEach((r, i) => {
          const ids = cut[i] ? PQSay.shownIds(r.ids, r.ids.length - cut[i]) : r.ids, cells = ids.map((id) => { const m = fitName(x, id, px * 9.4, px, Math.max(fl, px - 1), 500); return { id, m, w: d + 8 + m.w }; });
          if (cut[i]) { fnt(x, 500, px); cells.push({ more: cut[i], w: x.measureText(PQSay.moreOf(cut[i])).width }); }
          const ls = [[]]; let cur = 0; for (const c of cells) { if (cur && cur + c.w > W) { ls.push([]); cur = 0; } c.x = cur; cur += c.w + gx; ls[ls.length - 1].push(c); }
          out.push({ r, ls, h: Math.max(1, ls.length) * lh });
        });
        const pv = Math.round(px * 0.26), tot = out.reduce((a, o) => a + o.h + pv * 2, 0) + (rows.length - 1) * 5;
        return { px, lh, d, aw, lw, X0, pv, out, tot };
      };
      let P = null; const none = rows.map(() => 0);
      for (let px = 34; px >= fl && !P; px--) { const q = plan(px, 1.46, none); if (q.tot <= B.H) P = q; }
      if (!P) { const q = plan(fl, 1.36, none); if (q.tot <= B.H) P = q; }
      if (!P) { const cut = none.slice(); let q = plan(fl, 1.36, cut); /* only a row of more than one line gives any up, the longest first */
        for (let g = 0; g < 300 && !P; g++) { let b = -1; rows.forEach((r, i) => { const k = q.out[i].ls.length; if (k > 1 && r.ids.length - cut[i] > 1 && (b < 0 || k > q.out[b].ls.length || (k === q.out[b].ls.length && r.ids.length - cut[i] > rows[b].ids.length - cut[b]))) b = i; }); if (b < 0) break; cut[b] = cut[b] ? cut[b] + 1 : 2; q = plan(fl, 1.36, cut); if (q.tot <= B.H) P = q; } }
      if (!P) return false;
      const extra = Math.min((B.H - P.tot) / rows.length, P.lh * 0.7); let Y = B.Y + Math.max(0, (B.H - P.tot - extra * rows.length) / 2);
      for (const { r, ls, h } of P.out) {
        const H = h + P.pv * 2 + extra, y0 = Y + P.pv + extra / 2, by = y0 + P.lh / 2 + P.px * 0.35, acc = r.yes ? TONE.yes[0] : C.ink;
        x.fillStyle = r.yes ? C.tileOn : C.tile; rr(x, B.X, Y, B.W, H, 12); x.fill();
        if (r.at) { fnt(x, 500, Math.max(fl, P.px - 1)); x.fillStyle = C.label; text(x, r.at, B.X + 14, by); }
        fnt(x, 700, P.px); x.fillStyle = acc; text(x, r.l, B.X + 14 + P.aw, by);
        fnt(x, 500, P.px); x.fillStyle = C.label; text(x, r.n, B.X + 14 + P.aw + P.lw + 18, by);
        ls.forEach((l, k) => l.forEach((c) => { const cx = B.X + P.X0 + c.x, cy = y0 + k * P.lh + P.lh / 2;
          if (c.more) { fnt(x, 500, P.px); x.fillStyle = C.label; text(x, PQSay.moreOf(c.more), cx, cy + P.px * 0.35); return; }
          mark(x, c.id, cx, cy - P.d / 2, P.d, true); putName(x, c.m, cx + P.d + 8, cy + c.m.px * 0.35, C.ink2); }));
        Y += H + 5;
      }
      return true;
    },
    /* the chains as tiles, each with its name; `on`: the ones that can are lit, the others grey. More than fit: the last tile counts the rest */
    grid(x, B, f, tone, fl) {
      const all = f.ids, total = f.all || all.length; if (!all.length) return FIG.logo(x, B, {}, tone);
      const on = f.on && new Set(f.on), side = B.W < 700, g = 13;
      const tile = (X, Y, w, h, lit) => { const r = Math.min(w * 0.19, h * 0.28); if (on && lit) { x.fillStyle = TONE.yes[0]; rr(x, X - 3, Y - 3, w + 6, h + 6, r + 3); x.fill(); } x.fillStyle = on && lit ? C.tileOn : C.tile; rr(x, X, Y, w, h, r); x.fill(); };
      if (total <= 6 && all.length >= total) { /* a few, large: the name under the logo */
        const n = total; let best = null;
        for (let c = 1; c <= 6; c++) { const r = Math.ceil(n / c), w = (B.W - g * (c - 1)) / c, h = (B.H - g * (r - 1)) / r, s = Math.min(w, h * 1.12, 190); if (!best || s > best.s + 0.5) best = { s, c, r }; }
        let { s, c } = best; if (n === 2 && side) { c = 1; s = Math.min(B.W, (B.H - 13) / 2 * 1.12, 240); } /* two: one above the other, large */
        const w = s, h = s / 1.12, gw = c * w + (c - 1) * g, rows = Math.ceil(n / c), gh = rows * h + (rows - 1) * g, X0 = B.X + (B.W - gw) / (gw > B.W * 0.8 && side ? 1 : 2), Y0 = B.Y + (B.H - gh) / 2, npx = Math.max(fl, 24);
        all.slice(0, n).forEach((id, i) => { const X = X0 + (i % c) * (w + g), Y = Y0 + Math.floor(i / c) * (h + g), lit = !on || on.has(id), d = Math.min(h * 0.5, h - npx - 34); tile(X, Y, w, h, lit);
          mark(x, id, X + (w - d) / 2, Y + h * 0.12, d, true, !lit); putName(x, fitName(x, id, w - 14, npx, fl), X + w / 2, Y + h * 0.12 + d + (h * 0.88 - d) / 2 + npx * 0.35, lit ? C.ink2 : C.label, true); });
        return true;
      }
      const c = side ? 2 : total > 12 ? 4 : 3, gy = side ? 7 : 12, gx = side ? 10 : 14, least = side ? 40 : 50, cap = Math.max(1, Math.floor((B.H + gy) / (least + gy))) * c;
      const cells = Math.min(cap, all.length + (all.length < total ? 1 : 0)), more = total > cells || all.length < total, ids = more ? PQSay.shownIds(all, cells - 1) : all.slice(0, cells);
      const rows = Math.ceil(cells / c), w = (B.W - gx * (c - 1)) / c, h = Math.min((B.H - gy * (rows - 1)) / rows, side ? 62 : 96), Y0 = B.Y + (B.H - rows * h - (rows - 1) * gy) / 2, d0 = Math.min(h * 0.7, side ? 40 : 56);
      fnt(x, 700, fl, 0); const widest = Math.max(...ids.map((id) => x.measureText(shortName(id)).width)), d = Math.max(Math.min(26, d0), Math.min(d0, w - 28 - widest)); /* the logos give way before a name does */
      /* one size for every name: the largest at which they all fit */
      let px = Math.max(fl, side ? 26 : 30); const fits = (p) => { fnt(x, 700, p, 0); return ids.every((id) => x.measureText(shortName(id)).width <= w - d - 27); }; while (px > fl && !fits(px)) px--;
      for (let i = 0; i < cells; i++) {
        const X = B.X + (i % c) * (w + gx), Y = Y0 + Math.floor(i / c) * (h + gy), rest = more && i === cells - 1, id = ids[i], lit = rest ? !on : !on || on.has(id); tile(X, Y, w, h, lit && !rest);
        if (rest) { label(x, PQSay.moreOf(total - ids.length), X + w / 2, Y + h / 2 + px * 0.35, w - 16, C.ink2, px, fl); continue; }
        mark(x, id, X + 9, Y + (h - d) / 2, d, true, !lit); const m = fitName(x, id, w - d - 27, px, fl); putName(x, m, X + d + 19, Y + h / 2 + m.px * 0.35, lit ? C.ink : C.label);
      }
      return true;
    },
    /* 0.7.16: the ecosystem map. Every blockchain as its logo with its name beside it (0.7.39: a ticker alone, ABEL or M, told a holder
       nothing), in titled boxes (f.boxes: [{k, l, ids, pre}], the title with the count of the box). Names are never smaller than the
       card's smallest text size; logos and cells are as large as everything fits at that. A card that cannot hold every chain at a
       legible size shows the first of each box (market cap order) and ends the box with how many more there are (f.more; the biggest boxes give up chains first). `pre` ids (main network not live) have a
       dashed ring, explained by f.legend. Boxes sit in rows ("shelves") of whole boxes in a fixed order; the split into rows that
       needs the least height is used */
    eco(x, B, f, tone, fl) {
      const boxes = f.boxes.filter((b) => b.ids.length), G = 12, PX = 12, U = 12; let tp = fl + 2; /* the titles' size: the smallest text size plus 2 px, the smallest only as a last resort */
      const pre = new Set(boxes.flatMap((b) => b.pre || []));
      const cwC = new Map(), cw = (t, px, wt) => { const k = `${t}|${px}|${wt}`; if (cwC.has(k)) return cwC.get(k); x.font = `${wt} ${px}px ${FONT}`; if ("letterSpacing" in x) x.letterSpacing = "0px"; const w = x.measureText(t).width; cwC.set(k, w); return w; };
      const nmC = new Map(), nm = (id, px) => { const k = `${id}|${px}`; if (!nmC.has(k)) nmC.set(k, fitName(x, id, px * 9.4, px, px, 500)); return nmC.get(k); }, more = f.more || ((n) => `+${n}`);
      const titlesAt = () => boxes.map((b) => cw(b.l, tp, 700) + 14 + cw(String(b.ids.length), tp, 700) + PX * 2);
      /* one layout at a ticker size, a logo size and the chains each box shows */
      function layout(px, d, cut, H) {
        const titles = titlesAt(), D = d + 6, ch = Math.max(D, Math.round(px * 1.32)) + 3, tH = Math.round(tp * 1.35) + 4, gx = Math.round(px * 0.62);
        const bs = boxes.map((b, i) => { const n = b.ids.length, shown = cut[i] ? PQSay.shownIds(b.ids, n - cut[i]) : b.ids.slice(), cells = shown.map((id) => ({ id, w: D + 5 + nm(id, px).w + gx })); if (cut[i]) cells.push({ plus: cut[i], w: cw(more(cut[i]), px, 700) + gx });
          return { i, cells, minW: Math.max(titles[i], Math.max(...cells.map((c) => c.w)) + PX * 2) }; });
        const rowsOf = (b, w) => { let rows = 1, cur = 0; for (const c of b.cells) { if (cur && cur + c.w > w - PX * 2 + gx) { rows++; cur = 0; } cur += c.w; } return rows; };
        const shelf = (list) => { const tot = Math.floor((B.W - (list.length - 1) * G) / U), w = list.map((b) => Math.ceil(b.minW / U));
          if (w.reduce((a, b) => a + b, 0) > tot) return null;
          for (let left = tot - w.reduce((a, b) => a + b, 0); left > 0; left--) { let bi = 0, br = -1; list.forEach((b, j) => { const r = rowsOf(b, w[j] * U) * 1000 + b.cells.length; if (r > br) { br = r; bi = j; } }); w[bi]++; }
          const rows = Math.max(...list.map((b, j) => rowsOf(b, w[j] * U)));
          return { list, w: w.map((u) => u * U), rows, h: tH + rows * ch + 10 }; };
        let best = null;
        for (let m = 0; m < 1 << (bs.length - 1); m++) {
          const groups = [[bs[0]]]; for (let i = 1; i < bs.length; i++) { if (m >> (i - 1) & 1) groups.push([bs[i]]); else groups[groups.length - 1].push(bs[i]); }
          const sh = groups.map(shelf); if (sh.some((s) => !s)) continue;
          const h = sh.reduce((a, s) => a + s.h, 0) + (sh.length - 1) * G;
          if (!best || h < best.h || (h === best.h && sh.length < best.sh.length)) best = { sh, h };
        }
        const ring = boxes.some((b, i) => b.ids.slice(0, b.ids.length - cut[i]).some((id) => pre.has(id))); /* the key under the boxes only when a ring is shown */
        return best && best.h <= H - (ring ? KEY : 0) ? { ...best, ch, tH, D, gx, px, ring } : null;
      }
      const H = B.H, KEY = Math.round(fl * 1.5) + 8, tiers = [];
      for (let p = fl + 6; p >= fl; p -= 2) for (let k = 1.7; k >= 1.2; k -= 0.1) tiers.push([p, Math.round(p * k)]);
      let L2 = null, cut = boxes.map(() => 0);
      for (const [p, d] of tiers) { L2 = layout(p, d, cut, H); if (L2) break; }
      /* too much at the size a phone's feed can read (the card's smallest plus 2 px): leave chains out, from the biggest box, down to a chain or two in each */
      for (const [p, d, least] of [[fl + 2, fl + 4, 2], [fl, Math.round(fl * 1.2), 2], [fl, fl, 1]]) {
        if (L2) break; cut = boxes.map(() => 0); tp = least === 1 ? fl : tp;
        for (let g = 0; g < 300 && !L2; g++) { let bi = 0; boxes.forEach((b, i) => { const v = b.ids.length - cut[i]; if (v >= boxes[bi].ids.length - cut[bi]) bi = i; }); if (boxes[bi].ids.length - cut[bi] <= least) break; cut[bi] = cut[bi] ? cut[bi] + 1 : 2; L2 = layout(p, d, cut, H); } }
      if (!L2) return false;
      /* chains were left out: give chains back, to the box with the smallest share shown, for as long as everything still fits */
      if (cut.some((c) => c)) { const [p, d] = [L2.px, L2.D - 6];
        for (let g = 0; g < 200; g++) { let done = true;
          const order = boxes.map((b, i) => i).filter((i) => cut[i]).sort((i, j) => (boxes[i].ids.length - cut[i]) / boxes[i].ids.length - (boxes[j].ids.length - cut[j]) / boxes[j].ids.length);
          for (const i of order) { const was = cut[i]; cut[i] = was === 2 ? 0 : was - 1; const t = layout(p, d, cut, H); if (t) { L2 = t; done = false; break; } cut[i] = was; }
          if (done) break; } }
      ECO = { px: L2.px, logo: L2.D - 6, key: L2.ring, boxes: boxes.map((b, i) => ({ k: b.k, n: b.ids.length, shown: b.ids.length - cut[i], plus: cut[i] })), names: L2.sh.flatMap((s) => s.list.flatMap((b) => b.cells.filter((c) => c.id).map((c) => [c.id, nm(c.id, L2.px).t]))) };
      const extra = Math.max(0, H - (L2.ring ? KEY : 0) - L2.h), stretch = Math.min(extra / L2.sh.length, L2.ch * 0.6);
      let Y = B.Y + Math.max(0, (extra - stretch * L2.sh.length) / 2);
      for (const s of L2.sh) {
        const sh = s.h + stretch; let X = B.X;
        s.list.forEach((b, j) => {
          const bx = boxes[b.i], w = s.w[j], acc = b.i < 2 ? TONE.yes[0] : TONE.no[0], grey = bx.k === "none";
          x.fillStyle = C.tile; rr(x, X, Y, w, sh, 14); x.fill(); x.strokeStyle = acc; x.globalAlpha = 0.5; x.lineWidth = 2; rr(x, X + 1, Y + 1, w - 2, sh - 2, 13); x.stroke(); x.globalAlpha = 1;
          fnt(x, 700, tp); x.fillStyle = C.ink; x.textAlign = "left"; const ty = Y + L2.tH * 0.72 + 4; text(x, bx.l, X + PX, ty);
          x.fillStyle = acc; text(x, String(bx.ids.length), X + PX + x.measureText(bx.l).width + 14, ty);
          const inner = w - PX * 2, rowH = L2.ch + (stretch ? stretch * 0.9 / s.rows : 0); /* what is left over goes between the rows */ let cx = 0, cy = Y + L2.tH + 2;
          for (const c of b.cells) {
            if (cx && cx + c.w > inner + L2.gx) { cx = 0; cy += rowH; }
            const lx = X + PX + cx, my = cy + L2.ch / 2;
            if (c.plus) { fnt(x, 700, L2.px); x.fillStyle = C.foot; text(x, more(c.plus), lx, my + L2.px * 0.35); }
            else {
              const r = L2.D / 2, t = nm(c.id, L2.px); mark(x, c.id, lx + 3, my - r + 3, L2.D - 6, true, grey);
              if (pre.has(c.id)) { x.save(); x.setLineDash([5, 4]); x.lineWidth = 3; x.strokeStyle = TONE.no[0]; x.beginPath(); x.arc(lx + r, my, r - 0.5, 0, 7); x.stroke(); x.restore(); }
              putName(x, t, lx + L2.D + 5, my + L2.px * 0.35, grey ? C.label : C.ink2);
            }
            x.textAlign = "left"; cx += c.w;
          }
          X += w + G;
        });
        Y += sh + G;
      }
      if (L2.ring) { const ly = B.Y + B.H - Math.round(fl * 0.4), r = fl * 0.48; x.save(); x.setLineDash([4, 3]); x.lineWidth = 3; x.strokeStyle = TONE.no[0]; x.beginPath(); x.arc(B.X + r + 2, ly - fl * 0.3, r, 0, 7); x.stroke(); x.restore();
        fnt(x, 500, fl); x.fillStyle = C.label; x.textAlign = "left"; text(x, f.legend, B.X + r * 2 + 14, ly); }
      return true;
    },
    /* a year of weeks, one bar each; the last one is the week of the headline */
    bars(x, B, f, tone) {
      /* 0.7.25: the tallest bar carries its date (f.pk its index, f.pkl the words), set above it inside the box */
      const v = f.v, g = 5, w = (B.W - g * (v.length - 1)) / v.length, lab = f.pkl && f.pk != null, top = lab ? 40 : 0, m = Math.max(...v, 1); handle(x, B.X, B.Y + top, B.W, B.H - top);
      v.forEach((k, i) => { const h = Math.max(5, k / m * (B.H - top)), X = B.X + i * (w + g), Y = B.Y + B.H - h; x.fillStyle = i === v.length - 1 ? grad(x, Y, h, TONE[tone]) : C.idle; rr(x, X, Y, w, h, Math.min(3, h / 2), 0); x.fill(); });
      if (lab) { fnt(x, 700, 26); const tw = x.measureText(f.pkl).width, cx = B.X + f.pk * (w + g) + w / 2, L0 = Math.min(Math.max(cx - tw / 2, B.X), B.X + B.W - tw);
        x.fillStyle = f.pk === v.length - 1 ? TONE[tone][0] : C.label; text(x, f.pkl, L0, B.Y + 26); }
      return true;
    },
    /* 0.7.13: the attention chart: posts on X per week or month, stacked by language (English, Chinese, other), with the key above
       it, a few gridlines, the years under it and a dot on the busiest one. f.v: [[english, chinese, other], …], f.yr: [[index, year]],
       f.at: the busiest, f.key: the three names. Text at the floor size or above, like every other figure */
    lines(x, B, f, tone, fl) {
      const v = f.v, n = v.length, COL = C !== LIGHT ? ["#8fb2ff", "#4fd1bf", "#6b61a9"] : ["#2f58cf", "#14917f", "#8e7ff0"], px = fl; /* 0.7.60: the page's own colours of the three languages (style.css, --att-en, --att-zh, --att-o); English was violet here and blue there */
      if (n < 2) return true;
      const tot = v.map((r) => r[0] + r[1] + r[2]), mx = Math.max(...tot, 1), raw = mx / 3, p10 = Math.pow(10, Math.floor(Math.log10(raw))), lg = Math.log10, night = C !== LIGHT; /* 0.7.60: the scale and the theme the reader has on the page */
      const stp = [1, 2, 5, 10].map((m) => m * p10).find((q) => q >= raw), top = f.log ? Math.pow(10, Math.ceil(lg(mx))) : Math.ceil(mx / stp) * stp, ticks = [];
      if (f.log) for (let t = 100; t <= top; t *= 10) ticks.push(t); else for (let t = 0; t <= top + 1e-9; t += stp) ticks.push(t);
      const lab = (t) => zh() && t >= 1e4 ? `${+(t / 1e4).toFixed(1)} 万` : t >= 1e6 ? `${+(t / 1e6).toFixed(1)}M` : t >= 1000 && !zh() ? `${+(t / 1000).toFixed(1)}k` : t >= 1000 ? t.toLocaleString("en-US") : String(t); /* as on the page's own axis */
      fnt(x, 500, px); const ml = Math.max(...ticks.map((t) => x.measureText(lab(t)).width)) + 14;
      /* the key, over the top left */
      let kx = B.X; const sw = Math.round(px * 0.8);
      f.key.forEach((k, i) => { x.fillStyle = COL[i]; rr(x, kx, B.Y + px * 0.84 - sw, sw, sw, 4); x.fill(); kx += sw + 10; fnt(x, 500, px); x.fillStyle = C.ink2; text(x, k, kx, B.Y + px * 0.84); kx += x.measureText(k).width + 30; });
      const Y0 = B.Y + px * 1.7, Y1 = B.Y + B.H - px * 1.5, X0 = B.X + ml, X1 = B.X + B.W - 4, xs = (i) => X0 + i / (n - 1) * (X1 - X0), ys = (q) => Y1 - (f.log ? lg(Math.max(q, 10) / 10) / lg(top / 10) : q / top) * (Y1 - Y0);
      x.lineWidth = 1; x.strokeStyle = night ? "#2a2740" : "#dcdbe6"; fnt(x, 500, px); x.fillStyle = C.label;
      ticks.forEach((t) => { x.beginPath(); x.moveTo(X0, ys(t)); x.lineTo(X1, ys(t)); x.stroke(); if (t > 0) { x.textAlign = "right"; text(x, lab(t), X0 - 10, ys(t) + px * 0.34); x.textAlign = "left"; } });
      handle(x, X0, Y0, X1 - X0, Y1 - Y0);
      const cum = (i, j) => { let q = 0; for (let k = 0; k <= j; k++) q += v[i][k]; return q; };
      for (let j = 0; j < 3; j++) { x.beginPath(); for (let i = 0; i < n; i++) x[i ? "lineTo" : "moveTo"](xs(i), ys(cum(i, j))); for (let i = n - 1; i >= 0; i--) x.lineTo(xs(i), ys(j ? cum(i, j - 1) : 0)); x.closePath(); x.fillStyle = COL[j]; x.fill(); }
      const pk = f.at != null ? f.at : tot.indexOf(mx); x.beginPath(); x.arc(xs(pk), ys(tot[pk]), 7, 0, 7); x.fillStyle = C.bold; x.fill(); x.lineWidth = 3; x.strokeStyle = C.bg; x.stroke();
      /* the years: a label that would run into the next one is left out (the later one stays) */
      fnt(x, 500, px); x.fillStyle = C.label; let next = Infinity; const marks = [];
      for (let k = f.yr.length - 1; k >= 0; k--) { const [i, y] = f.yr[k], w = x.measureText(y).width, at = Math.min(xs(i), B.X + B.W - w); if (at + w + 20 <= next) { marks.push([y, at]); next = at; } }
      marks.forEach(([y, at]) => text(x, y, at, B.Y + B.H - px * 0.3));
      return true;
    },
    /* how many chains there were at the end of each year */
    years(x, B, f, tone, fl) {
      const v = f.v, n = v.length, gap = Math.round(B.W * 0.014), w = (B.W - gap * (n - 1)) / n, lp = 28, base = B.Y + B.H - lp * 1.75, H = base - B.Y, m = Math.max(1, ...v.map((r) => r[1])), best = v.reduce((b, r, i) => (r[1] >= v[b][1] ? i : b), 0); /* the scale and the accent go by the highest year: on 1 January 2027 the newest had none, and no picture of the site could be drawn */ handle(x, B.X, B.Y, B.W, H);
      v.forEach(([y, k], i) => { const h = Math.max(16, k / m * H), X = B.X + i * (w + gap), on = i === best; if (k) step(x, X, base - h, w, h, on ? TONE[tone] : C.lit); /* a year with none has no bar: it stood as high as a year with one */ label(x, String(y), X + w / 2, base + lp * 1.4, w + gap - 4, on ? TONE[tone][0] : C.label, lp, fl); });
      return true;
    },
    /* our mark in a tile, as an app's icon is drawn; a sign in a circle sits on its corner where the page asks or offers something. Without the
       tile its six rising bars read as a chart of six figures (0.7.39) */
    logo(x, B, f, tone) {
      const S = Math.min(B.W * 0.86, B.H * 0.9, 360), X0 = B.X + (B.W - S) / 2, Y0 = B.Y + (B.H - S) / 2, w = S * 0.082, gap = S * 0.03, H = S * 0.56, L0 = X0 + (S - 6 * w - 5 * gap) / 2, d = f.g ? Math.round(S * 0.3) : 0;
      x.fillStyle = grad(x, Y0, S, [C.dark, C.tile]); rr(x, X0, Y0, S, S, S * 0.22); x.fill();
      LOGO.forEach(([col, k], i) => { const h = k / 26 * H; x.fillStyle = col; rr(x, L0 + i * (w + gap), Y0 + S / 2 + H / 2 - h, w, h, w * 0.3, w * 0.12); x.fill(); });
      if (d) { const cx = X0 + S - d * 0.3, cy = Y0 + d * 0.3; x.fillStyle = C.bg; x.beginPath(); x.arc(cx, cy, d / 2 + 8, 0, 7); x.fill(); x.fillStyle = TONE[tone][0]; x.beginPath(); x.arc(cx, cy, d / 2, 0, 7); x.fill();
        x.fillStyle = C.bg; x.strokeStyle = C.bg; x.lineWidth = d * 0.09; x.lineCap = "round"; x.lineJoin = "round"; const u = d * 0.2;
        if (f.g === "+") { x.beginPath(); x.moveTo(cx - u, cy); x.lineTo(cx + u, cy); x.moveTo(cx, cy - u); x.lineTo(cx, cy + u); x.stroke(); }
        else if (f.g === "↓") { x.beginPath(); x.moveTo(cx, cy - u * 1.2); x.lineTo(cx, cy + u * 1.1); x.moveTo(cx - u * 0.9, cy + u * 0.25); x.lineTo(cx, cy + u * 1.15); x.lineTo(cx + u * 0.9, cy + u * 0.25); x.stroke(); }
        else { fnt(x, 700, Math.round(d * 0.62)); x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(f.g, cx, cy + d * 0.03); x.textAlign = "left"; x.textBaseline = "alphabetic"; } }
      return true;
    },
    /* 0.7.39: a designer's schemes, a row each with how far it got: chosen as a standard, still being judged, or out */
    plans(x, B, f, tone, fl) {
      const side = B.W < 700, R = f.rows, gap = side ? 10 : 14, most = Math.max(1, Math.floor((B.H + gap) / ((side ? 76 : 88) + gap))), n = Math.min(R.length, most), more = R.length > n, shown = more ? R.slice(0, n - 1) : R, h = Math.min((B.H - gap * (n - 1)) / n, side ? [0, 250, 170, 130][n] || 104 : [0, 190, 150][n] || 120), k = Math.max(1, side ? Math.min(1.7, h / 104) : Math.min(1.35, h / 120)); /* one or two schemes: larger tiles, not a strip in an empty half */
      let Y = B.Y + Math.max(0, (B.H - n * h - (n - 1) * gap) / 2);
      for (const r of shown) {
        const col = r.st === "yes" ? TONE.yes[0] : r.st === "on" ? TONE.v[0] : C.label; x.fillStyle = r.st === "yes" ? C.tileOn : C.tile; rr(x, B.X, Y, B.W, h, 16); x.fill();
        x.fillStyle = col; rr(x, B.X, Y + h * 0.2, 7, h * 0.6, 3); x.fill();
        if (side) { label2(x, r.n, B.X + 28, Y + h / 2 - 8 * k, B.W - 44, C.ink, Math.round(32 * k), fl); label2(x, r.l, B.X + 28, Y + h / 2 + 28 * k, B.W - 44, col, Math.round(26 * Math.min(k, 1.3)), fl, 500); }
        else { label2(x, r.n, B.X + 32, Y + h / 2 + 13, B.W * 0.5, C.ink, Math.round(38 * k), fl); fnt(x, 500, 32); x.fillStyle = col; x.textAlign = "right"; text(x, r.l, B.X + B.W - 28, Y + h / 2 + 11); x.textAlign = "left"; }
        Y += h + gap;
      }
      if (more) { fnt(x, 500, Math.max(fl, 27)); x.fillStyle = C.ink2; text(x, zh() ? `还有 ${R.length - shown.length} 套` : `+${R.length - shown.length} more`, B.X + 28, Y + h / 2); }
      return true;
    },
    /* 0.7.39: a rule that changes on two dates, on one line of time: the years are to scale, each stretch says what holds in it */
    when(x, B, f, tone, fl) {
      const [a, b, c] = f.y, end = c + (c - a) * 0.36, L0 = B.X, W = B.W - 30, at = (y) => L0 + (y - a) / (end - a) * W, bh = Math.min(118, B.H * 0.42), px = B.W > 1000 ? 32 : 30, tot = 58 + bh + 26 + px * 1.5, Y = B.Y + Math.max(0, (B.H - tot) / 2) + 58, col = [C.lit, ["#c99a5b", "#7d5a2c"], TONE.no];
      [[a, b], [b, c], [c, end]].forEach(([p, q], i) => { const X = at(p) + (i ? 3 : 0), w = at(q) - at(p) - (i ? 3 : 0); x.save(); x.globalAlpha = 0.92; x.fillStyle = grad(x, Y, bh, col[i]); x.beginPath();
        if (i < 2) rr(x, X, Y, w, bh, i ? 3 : 14, i ? 3 : 14); else { x.moveTo(X, Y); x.lineTo(X + w, Y); x.lineTo(X + w + 30, Y + bh / 2); x.lineTo(X + w, Y + bh); x.lineTo(X, Y + bh); x.closePath(); } x.fill(); x.restore();
        fnt(x, 700, px + 4); x.fillStyle = i === 2 ? "#2a1503" : "#ffffff"; label(x, f.l[i], X + w / 2 + (i === 2 ? 8 : 0), Y + bh / 2 + px * 0.4, w - 16, x.fillStyle, px + 4, fl);
        const last = i === 2 ? TONE.no[0] : C.ink2; x.fillStyle = last; x.beginPath(); x.arc(at(p) + (i ? 0 : 9), Y - 22, 9, 0, 7); x.fill(); x.fillRect(at(p) + (i ? -1.5 : 7.5), Y - 22, 3, 22);
        fnt(x, 700, px); text(x, f.at[i], at(p) + (i ? 18 : 28), Y - 12); });
      /* the years under the line, one tick a year */
      const ay = Y + bh + 16; x.strokeStyle = C.label; x.lineWidth = 2; for (let y = a; y <= end; y++) { x.beginPath(); x.moveTo(at(y), ay - 8); x.lineTo(at(y), ay + ([a, b, c].includes(y) ? 6 : 0)); x.stroke(); }
      fnt(x, 500, fl + 1); x.fillStyle = C.label; [a, b, c].forEach((y, i) => { const t = String(y), tw = x.measureText(t).width; text(x, t, i ? at(y) - tw / 2 : at(y), ay + 34); });
      return true;
    },
    scatter(x, B, f, tone, fl) {
      const pts = f.pts || []; if (!pts.length) return false;
      const xs = pts.map((p) => p.pk), ys = pts.map((p) => p.sig);
      const xmin = Math.log10(Math.min(...xs) * 0.7), xmax = Math.log10(Math.max(...xs) * 1.4);
      const ymin = Math.log10(Math.min(...ys) * 0.7), ymax = Math.log10(Math.max(...ys) * 1.4);
      const Lx = 124, By = 70, Ty = 10, Rx = 16, PW = B.W - Lx - Rx, PH = B.H - Ty - By;
      const X = (v) => B.X + Lx + (Math.log10(v) - xmin) / (xmax - xmin) * PW;
      const Y = (v) => B.Y + Ty + PH - (Math.log10(v) - ymin) / (ymax - ymin) * PH;
      const COL = SZ_CARD(), night = C !== LIGHT;
      const ticks = (lo, hi) => { const a = Math.ceil(lo), b = Math.floor(hi), o = []; for (let e = a; e <= b; e++) o.push(10 ** e); return o; };
      const lab = (v) => v >= 1e6 ? (v / 1e6) + "M" : v >= 1e3 ? (v / 1e3) + "k" : String(v);
      x.lineWidth = 1; x.strokeStyle = night ? "rgba(255,255,255,0.12)" : "rgba(20,19,31,0.12)";
      for (const v of ticks(xmin, xmax)) { const px = X(v); x.beginPath(); x.moveTo(px, B.Y + Ty); x.lineTo(px, B.Y + Ty + PH); x.stroke(); }
      for (const v of ticks(ymin, ymax)) { const py = Y(v); x.beginPath(); x.moveTo(B.X + Lx, py); x.lineTo(B.X + Lx + PW, py); x.stroke(); }
      x.strokeStyle = night ? "rgba(255,255,255,0.38)" : "rgba(20,19,31,0.38)"; x.lineWidth = 1.5;
      x.beginPath(); x.moveTo(B.X + Lx, B.Y + Ty); x.lineTo(B.X + Lx, B.Y + Ty + PH); x.lineTo(B.X + Lx + PW, B.Y + Ty + PH); x.stroke();
      x.lineWidth = 1.25;
      for (const v of ticks(xmin, xmax)) { const px = X(v); x.beginPath(); x.moveTo(px, B.Y + Ty + PH); x.lineTo(px, B.Y + Ty + PH + 6); x.stroke(); }
      for (const v of ticks(ymin, ymax)) { const py = Y(v); x.beginPath(); x.moveTo(B.X + Lx - 6, py); x.lineTo(B.X + Lx, py); x.stroke(); }
      fnt(x, 500, Math.max(fl, 24)); x.fillStyle = night ? "#cbd5e1" : C.label; x.textAlign = "center";
      for (const v of ticks(xmin, xmax)) text(x, lab(v), X(v), B.Y + Ty + PH + 26);
      x.textAlign = "right";
      for (const v of ticks(ymin, ymax)) text(x, lab(v), B.X + Lx - 10, Y(v) + 7);
      x.textAlign = "left";
      fnt(x, 600, Math.max(fl, 24)); x.fillStyle = C.ink; x.textAlign = "center";
      text(x, zh() ? "公钥（字节）" : "Public key (bytes)", B.X + Lx + PW / 2, B.Y + B.H - 4);
      x.save(); x.translate(B.X + 18, B.Y + Ty + PH / 2); x.rotate(-Math.PI / 2); text(x, zh() ? "签名（字节）" : "Signature (bytes)", 0, 0); x.restore();
      x.textAlign = "left";
      handle(x, B.X + Lx, B.Y + Ty, PW, PH);
      for (const p of f.on ? [...pts].sort((a, b) => (a.fam === f.on) - (b.fam === f.on)) : pts) {
        const r = 9 + Math.sqrt(p.n || 0) * 1.4;
        const col = COL[p.fam] || COL.classical; x.globalAlpha = f.on && p.fam !== f.on ? .16 : 1; /* the family picked on the page stands out here as it does there (0.7.60) */
        x.beginPath(); x.arc(X(p.pk), Y(p.sig), r, 0, 2 * Math.PI);
        x.fillStyle = p.n ? col : C.bg; x.fill();
        x.strokeStyle = p.n ? C.bg : col; x.lineWidth = 2; x.stroke();
      }
      x.globalAlpha = 1;
      return true;
    },
    bubble(x, B, f, tone, fl) {
      const ids = [...(f.ids || [])];
      return FIG.grid(x, B, { ids, all: ids.length }, tone);
    },
  };
  const WIDE = { cols: 1, when: 1, bars: 1, years: 1, lines: 1, eco: 1, scatter: 1, bubble: 1 };

  /* ---------- the card ---------- */
  function logoMark(x, X, Y, s) { LOGO.forEach(([c, h], i) => { x.fillStyle = c; rr(x, X + (1 + i * 5.2) / 32 * s, Y + (29 - h) / 32 * s, 4.4 / 32 * s, h / 32 * s, 1.5, 0.5); x.fill(); }); }
  /* the footer, one line: the logo mark and the page's address. An address too long for the line even with smaller, closer
     letters gives the list it belongs to, else the site: always a page that opens */
  function foot(x, W, H, pad, path, by) { /* by: the maker's handle at the end of the line (the board, which is meant to be passed on by itself) */
    const root = D.public_root.replace(/^https?:\/\//, "") + (zh() ? "zh/" : ""), up = /^(compare|designers|view|changes)\//.exec(path || ""), fl = floorOf(W);
    const s = 44, X = pad + s + 16, y = H - 47; logoMark(x, pad, H - 80, s); x.fillStyle = C.foot; let free = W - X - pad;
    if (by) { fnt(x, 700, 27); x.textAlign = "right"; text(x, by, W - pad, y); x.textAlign = "left"; free -= x.measureText(by).width + 24; }
    for (const a of [root + (path || ""), up && root + up[0], root].filter(Boolean)) for (const [px, sp] of [[27, 0], [26, 0], [24, 0], [24, -1], [fl, 0], [fl, -1], [fl, -1.6]]) {
      fnt(x, 500, px, sp); if (x.measureText(a).width > free) continue;
      TEXTS.push(a); FOOT = { text: a, lines: 1 }; put(x, a, X, y); if ("letterSpacing" in x) x.letterSpacing = "0px"; return;
    }
    CUTS.push(`address: ${path}`);
  }
  const sizesFrom = (a, b, d) => { const o = []; for (let p = a; p >= b; p -= d) o.push(p); return o; };
  /* a chain page's own section as an image: gold-standard card (headline, one line, a figure that fills the canvas). Dark theme only. */
  function rowsCard(x, W, H, job) {
    const R = job.rows, pad = 60, CW = W - pad * 2, fl = floorOf(W), en = !zh();
    x.fillStyle = C.bg; x.fillRect(0, 0, W, H);
    foot(x, W, H, pad, job.path);
    const o = job.f ? PQSay.of(job.f) : null, tone = (o && o.tone) || "v", col = TONE[tone][0];
    mark(x, R.chain, pad, 40, 64, false);
    fnt(x, 700, 36, -0.4); x.fillStyle = C.ink; text(x, R.name, pad + 80, 68);
    const tk = R.ticker && R.ticker.length <= 6 && R.ticker.toUpperCase() !== String(R.name).toUpperCase() ? "$" + R.ticker.toUpperCase() : "";
    fnt(x, 500, 24); x.fillStyle = C.label; text(x, [tk, R.title].filter(Boolean).join(" · "), pad + 80, 98);
    const scrub = (s) => String(s || "").replace(/抗量子安全/g, "抗量子").replace(/原生抗量子/g, "抗量子").replace(/阶段\s*\d/g, "").replace(/\bstages?\s*\d\b/gi, "").replace(/\bmainnet default\b/gi, "default").replace(/\bopt[- ]in\b/gi, "optional").replace(/\bpost-quantum native\b/gi, "post-quantum").replace(/\b(?:safe|secure)\b/gi, "").replace(/安全/g, "").replace(/\s{2,}/g, " ").trim();
    if (R.kind === "prog" && R.rows && R.rows.length) {
      const [day, event, source] = R.rows[0];
      /* 0.7.41: the sentence gets the height its card has once the day above it and the source under it are set (it ran over one or both on 58 English and 9 Chinese images) */
      const inset = 30, width = CW - inset * 2, top = 142, bottom = H - (R.rows.length > 1 ? 130 : 108), under = source ? 49 : 24, maxHeight = bottom - top - 48 - under;
      let lead = [], px = 44, lh = 0;
      for (const size of [44, 40, 36, 32, 28, fl]) {
        fnt(x, 700, size);
        const lines = wrap(x, scrub(event), width);
        const lineHeight = Math.round(size * 1.3);
        if (lines.length && lines.length * lineHeight <= maxHeight) { lead = lines; px = size; lh = lineHeight; break; }
      }
      if (!lead.length) { lead = [en ? "Read the latest milestone and its source" : "查看最近一条进展与出处"]; px = 36; lh = 47; }
      x.fillStyle = C.tile; rr(x, pad, top, CW, bottom - top, 12); x.fill();
      const start = Math.min(bottom - under - lead.length * lh, top + Math.max(48, (bottom - top - lead.length * lh) / 2));
      fnt(x, 600, 27); x.fillStyle = col; text(x, scrub(day), pad + inset, start - 18);
      fnt(x, 700, px); x.fillStyle = C.ink;
      lead.forEach((line, i) => text(x, line, pad + inset, start + px + i * lh));
      if (source) {
        const label = scrub(source);
        fnt(x, 500, 24); x.fillStyle = C.label;
        text(x, x.measureText(label).width <= width ? label : (en ? "Source on page" : "出处见原页"), pad + inset, Math.min(bottom - 17, start + lead.length * lh + 32));
      }
      if (R.rows.length > 1) {
        fnt(x, 500, 24); x.fillStyle = C.label;
        text(x, en ? `${R.rows.length - 1} earlier on the page` : `此前 ${R.rows.length - 1} 条，见完整进展`, pad, bottom + 30);
      }
      return;
    }
    let y = 128;
    if (o) {
      const hs = (m, px) => ({ wt: en ? 700 : 900, px, sp: en ? -px * 0.025 : 0, fill: m === "[" ? col : C.ink, keep: m === "[" });
      const h = fitText(x, o.h, CW, [48, 44, 40, 36], en ? 1.1 : 1.24, 3, 130, hs);
      if (!h) CUTS.push(PQSay.plain(o.h)); else { drawLines(x, h.ls, pad, y + h.px * 0.9, h.lh); y += h.h + 10; }

    }
    const tiles = R.kind === "sigs"
      ? [[String(R.n || (R.rows || []).length), en ? ((R.n || (R.rows || []).length) === 1 ? "parameter set" : "parameter sets") : "个参数集"], [String(R.std || 0), en ? "standard" : "标准参数"], ...(R.brk === null ? [] : [[R.brk ? String(R.brk) : (en ? "None" : "未发现"), en ? (R.brk === 1 ? "published break found" : "published breaks found") : "公开攻击"]])] /* null: nothing said about breaks (say.js sigs, nb); the page's own words: "None found" / "未发现", never "0 published breaks" */
      : [[String(R.n || (R.rows || []).length), en ? "dated steps" : "步进展"], [R.d ? String(R.d) : "—", en ? "latest step" : "最近一步"]];
    const gap = 16, tw = (CW - gap * (tiles.length - 1)) / tiles.length, th = 92;
    tiles.forEach(([n, lab], i) => {
      const X = pad + i * (tw + gap); x.fillStyle = C.tile; rr(x, X, y, tw, th, 12); x.fill();
      fnt(x, 700, 36); x.fillStyle = col; text(x, n, X + 18, y + 46);
      fnt(x, 500, 24); x.fillStyle = C.label; text(x, lab, X + 18, y + 76);
    });
    y += th + 20;
    const bottom = H - 100, room = bottom - y;
    const midStart = R.kind === "prog" ? 0.23 : 0.47;
    const rows = (R.rows || []).slice(0, 5).map(([a, b, d]) => {
      /* a sigs row's first cell is the scheme, then its parameters on their own line(s), so a name never runs into its sizes */
      const [a0, a1] = String(a || "").split("\n");
      fnt(x, 700, 24); const left = wrap(x, scrub(a0), CW * (midStart - 0.03)), bold = left.length;
      if (a1) { fnt(x, 500, 24); left.push(...wrap(x, scrub(a1), CW * (midStart - 0.03))); }
      left.bold = bold;
      fnt(x, 500, 24); const mid = wrap(x, scrub(b), CW * (0.77 - midStart));
      const host = scrub(d), hostWidth = CW * 0.20;
      const right = x.measureText(host).width <= hostWidth ? host : (host ? (en ? "Source on page" : "出处见原页") : "");
      return { left, mid, right, min: Math.max(52, Math.max(left.length, mid.length) * 28 + 22) };
    });
    const count = (R.rows || []).length;
    const visible = [];
    let used = 0;
    for (const row of rows) {
      const reserve = visible.length + 1 < count ? 28 : 0;
      if (used + row.min + reserve > room) break;
      visible.push(row); used += row.min;
    }
    if (!visible.length && rows.length) {
      const first = rows[0];
      const label = R.kind === "prog" ? (en ? "Read this milestone" : "查看这条进展") : (en ? "See the full parameter details" : "查看完整签名参数");
      const min = 80;
      visible.push({ left: first.left.length <= 2 ? first.left : [], mid: [label], right: first.right, min });
      used = min;
    }
    const overflow = count - visible.length;
    const extra = visible.length ? Math.max(0, Math.floor((room - used - (overflow ? 28 : 0)) / visible.length)) : 0;
    visible.forEach(({ left, mid, right, min }, i) => {
      const rh = min + extra, boxH = rh - 10;
      x.fillStyle = i % 2 ? C.dark : C.tile; rr(x, pad, y, CW, boxH, 10); x.fill();
      const lines = Math.max(left.length, mid.length), ty = y + Math.round((boxH - lines * 28) / 2) + 22;
      left.forEach((l, k) => { const b = left.bold == null || k < left.bold; fnt(x, b ? 700 : 500, 24); x.fillStyle = b ? C.ink : C.ink2; text(x, l, pad + 18, ty + k * 28); });
      fnt(x, 500, 24); x.fillStyle = C.ink2; mid.forEach((l, k) => text(x, l, pad + CW * midStart, ty + k * 28));
      if (right) { fnt(x, 500, 24); x.fillStyle = C.label; x.textAlign = "right"; text(x, right, pad + CW - 18, ty); x.textAlign = "left"; }
      y += rh;
    });
    if (overflow) {
      fnt(x, 500, 24); x.fillStyle = C.label;
      const more = visible.length ? (en ? `See ${overflow} more on the page` : `另有 ${overflow} 条，见页面明细`) : (en ? "Read the entries and their sources on the page" : "查看完整记录和出处");
      text(x, more, pad, y + 20);
    }
    if (!count) CUTS.push("rows: nothing fits");
  }
  /* 0.7.32: six small bars, the reached step in the card's colour: the same scale as the staircase, small enough for a row */
  function bars6(x, X, Y, w, h, at, col) { const g = w * 0.06, b = (w - g * 5) / 6; for (let i = 0; i < 6; i++) { const k = h * (0.24 + 0.76 * i / 5); x.fillStyle = i === at ? col : i < at ? C.lit[0] : "#34314c"; rr(x, X + i * (b + g), Y + h - k, b, k, 3, 1); x.fill(); } }
  const clean = (s) => { const t = String(s || "").replace(/[[\]{}*\n]/g, " ").replace(/\s+/g, " ").trim(); return zh() ? t : t.replace(/[‘’]/g, "'").replace(/[“”]/g, '"'); }; /* the data's own words carry none of the marks of say.js; a curly quote is a full-width sign in Noto Sans SC */
  const dayOf = (d, now) => { if (zh()) return d.slice(0, 4) === now.slice(0, 4) && d.length === 10 ? `${+d.slice(5, 7)} 月 ${+d.slice(8, 10)} 日` : d; const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+d.slice(5, 7) - 1]; return `${d.length === 10 ? +d.slice(8, 10) + " " : ""}${M || ""}${d.slice(0, 4) === now.slice(0, 4) && d.length === 10 ? "" : (M ? " " : "") + d.slice(0, 4)}`; };
  /* 0.7.32: the post-quantum progress board. Every chain has the same row: its mark and name, the step it has reached (the word and six
     bars), its newest step with the date, and the next date with who set it. One text size for all rows, the largest that fits */
  function boardCard(x, W, H, job, o) {
    const en = !zh(), pad = 40, CW = W - pad * 2, fl = floorOf(W), S = PQSay.STEPS(), R = o.fig.rows, now = o.fig.d;
    x.fillStyle = C.bg; x.fillRect(0, 0, W, H); foot(x, W, H, pad, job.path, "@balance0014");
    const h = fitText(x, o.h, CW, sizesFrom(en ? 62 : 68, 40, 2), 1.1, 1, 100, (m, px) => ({ wt: en ? 700 : 900, px, sp: en ? -px * 0.025 : 0, fill: C.ink }));
    const sb = fitText(x, o.sub, CW, sizesFrom(29, fl, 1), 1.3, 1, 60, (m, px) => ({ wt: 500, px, sp: 0, fill: C.label }));
    if (!h || !sb) { CUTS.push(PQSay.plain(o.h)); return; }
    drawLines(x, h.ls, pad, 38 + h.px * 0.9, h.lh); drawLines(x, sb.ls, pad, 38 + h.h + 4 + sb.px, sb.lh);
    if ("letterSpacing" in x) x.letterSpacing = "0px";
    const top = 38 + h.h + 4 + sb.lh + 14, bottom = H - 98, px0 = 20, IW = CW - px0 * 2, READ = 28;
    const lab = en ? ["Latest", "Next"] : ["最近一步", "下一步"];
    const say = (r) => { const [d, t] = r.l || [], g = r.g;
      return [...(r.c ? [`*${clean(r.c)}*`] : []), `[${lab[0]}] ${d ? `{${dayOf(d, now)}} ${t ? clean(t) : en ? "checked, no public work found" : "核对过，没找到公开进展"}` : en ? "nothing on record" : "没有记录"}`,
        `[${lab[1]}] ${g ? `{${clean(g.t)}}${g.p ? (en ? " (this date has passed)" : "（日期已过）") : ""}${g.s ? ` ${clean(g.s)}` : ""}${g.b ? (en ? `, ${clean(g.b)}` : `，${clean(g.b)}`) : ""}` : en ? "no date published" : "还没给出日期"}`]; };
    const sty = (m, px) => ({ wt: m ? 700 : 500, px, sp: 0, fam: RUN, fill: m === "[" ? TONE.v[0] : m === "{" ? C.bold : m === "*" ? TONE.no[0] : C.ink2 });
    let L2 = null;
    /* the texts change every day: where the long ones would push the letters under READ (10 px on a phone), the spacing closes up first, then the icons (0.7.50) */
    const fit = (px, gap, pv, k, ic = 52) => { const lh = Math.round(px * k), ts = R.map((r) => say(r).map((t) => flow(x, t, IW, (m) => sty(m, px), true))); if (ts.some((a) => a.some((l) => !l))) return null;
      const hs = ts.map((a) => pv * 2 + ic + 6 + a.reduce((q, l) => q + l.length, 0) * lh + 4), tot = hs.reduce((a, b) => a + b, 0) + gap * (R.length - 1); return tot <= bottom - top ? { px, lh, ts, hs, gap, pv, ic, left: (bottom - top - tot) / R.length } : null; };
    for (const px of sizesFrom(38, READ, 1)) if ((L2 = fit(px, 10, 12, en ? 1.24 : 1.34))) break;
    for (const px of L2 ? [] : sizesFrom(READ + 1, READ, 1)) if ((L2 = fit(px, 8, 7, en ? 1.19 : 1.28))) break;
    for (const px of L2 ? [] : sizesFrom(READ, fl, 1)) if ((L2 = fit(px, 7, 3, en ? 1.13 : 1.22) || fit(px, 6, 3, en ? 1.13 : 1.22, 40))) break;
    if (!L2) { CUTS.push("board: the rows do not fit"); return; }
    const IC1 = L2.ic, extra = Math.min(L2.left, 26); let Y = top;
    R.forEach((r, i) => {
      const col = TONE[r.s >= 4 ? "yes" : "no"][0], RH = L2.hs[i] + extra, X = pad + px0; let y = Y + L2.pv + extra / 2;
      x.fillStyle = C.tile; rr(x, pad, Y, CW, RH, 18); x.fill();
      mark(x, r.id, X, y, IC1, false);
      bars6(x, pad + CW - px0 - 112, y + 4, 112, IC1 - 10, r.s, col);
      fnt(x, 700, 38, -0.3); const sw = x.measureText(S[r.s]).width; x.fillStyle = col; text(x, S[r.s], pad + CW - px0 - 112 - 18 - sw, y + IC1 / 2 + 13);
      const room = CW - px0 * 2 - 112 - 18 - sw - 24 - IC1 - 18; let np = 42; for (; np > 28; np -= 2) { fnt(x, 700, np, -0.4); if (x.measureText(r.n).width <= room) break; }
      if (x.measureText(r.n).width > room) CUTS.push(r.n); x.fillStyle = C.ink; text(x, r.n, X + IC1 + 18, y + IC1 / 2 + np * 0.35); if ("letterSpacing" in x) x.letterSpacing = "0px";
      y += IC1 + 6;
      L2.ts[i].forEach((ls, k) => { drawLines(x, ls, X, y + (k ? 4 : 0) + L2.px * 0.98, L2.lh); y += ls.length * L2.lh; });
      Y += RH + L2.gap;
    });
    BOARD = { px: L2.px, rows: R.map((r, i) => ({ id: r.id, name: r.n, step: S[r.s], note: r.c || "", lines: L2.ts[i].slice(r.c ? 1 : 0).map((ls) => ls.map((l) => l.map((p) => p[0]).join("")).join(" ")) })) };
  }
  /* 0.7.32: what a dated update changed, a row per chain: its mark and name, then the two steps or the update's short line. The rows that do
     not fit are counted under them, never dropped in silence */
  function changesCard(x, W, H, job, o) {
    const en = !zh(), sq = H >= W, pad = sq ? 64 : 56, CW = W - pad * 2, fl = floorOf(W), S = PQSay.STEPS(), all = o.fig.rows;
    x.fillStyle = C.bg; x.fillRect(0, 0, W, H); foot(x, W, H, pad, job.path);
    const h = fitText(x, o.h, CW, sizesFrom(sq ? 68 : 58, 36, 2), 1.12, 1, 90, (m, px) => ({ wt: en ? 700 : 900, px, sp: en ? -px * 0.025 : 0, fill: m === "[" ? TONE.v[0] : C.ink }));
    if (!h) { CUTS.push(PQSay.plain(o.h)); return; }
    const y0 = sq ? 60 : 40; drawLines(x, h.ls, pad, y0 + h.px * 0.92, h.lh); if ("letterSpacing" in x) x.letterSpacing = "0px";
    const top = y0 + h.h + 20, bottom = H - (sq ? 116 : 98), KEY = 40;
    const line = (r) => r.m ? `{${S[r.m[0]]} →} [${S[r.m[1]]}]` : clean(r.x), up = (r) => r.m && r.m[1] >= 4;
    const layout = (n, px) => { const rows = all.slice(0, n); fnt(x, 700, px, -0.2); const nw = Math.min(CW * 0.4, Math.max(...rows.map((r) => x.measureText(r.n).width)) + 4), ic = Math.round(px * 1.5), TX = ic + 16 + nw + 26, tw = CW - 36 - TX;
      if (rows.some((r) => { fnt(x, 700, px, -0.2); return x.measureText(r.n).width > nw + 1; })) return null;
      const ls = rows.map((r) => flow(x, line(r), tw, (m) => m === "[" ? { wt: 700, px, sp: 0, fill: up(r) ? TONE.yes[0] : TONE.no[0] } : m === "{" ? { wt: 500, px, sp: 0, fill: C.label } : { wt: 500, px, sp: 0, fill: C.ink2 }, true)); if (ls.some((l) => !l || l.length > 2)) return null;
      const lh = Math.round(px * 1.28), hs = ls.map((l) => Math.max(ic, l.length * lh) + 14), tot = hs.reduce((a, b) => a + b, 0) + 8 * (n - 1), room = bottom - top - (o.fig.n > n ? KEY : 0);
      return tot <= room ? { rows, ls, lh, hs, ic, TX, px, left: (room - tot) / n } : null; };
    let L2 = null; const nMax = all.length, ok = Math.max(fl + 4, 28), moves = all.filter((r) => r.m).length;
    /* every row, as large as they go; else as many as fit at a comfortable size (at least three); else smaller */
    for (let px = sq ? 48 : 44; px >= ok && !L2; px--) L2 = layout(nMax, px);
    for (let n = nMax - 1; n >= Math.min(3, nMax) && !L2; n--) L2 = layout(n, ok);
    for (let px = ok - 1; px >= fl && !L2; px--) for (let n = nMax; n >= 1 && !L2; n--) L2 = layout(n, px);
    if (!L2) { CUTS.push("changes: the rows do not fit"); return; }
    const rest = () => { const k = o.fig.n - BOARD.rows.length; BOARD.rest = k; if (k > 0) { fnt(x, 500, Math.max(fl, 26)); x.fillStyle = C.label; text(x, en ? `and ${k} more on the page` : `另有 ${k} 条，见页面`, pad, bottom - 8); } };
    /* more stage changes than rows: they are short, so two columns, each chain's name over its two steps */
    if (moves > L2.rows.length) {
      const rows = all.slice(0, moves), g = 10, k = Math.ceil(rows.length / 2), w = (CW - g) / 2, RH = Math.min(sq ? 150 : 104, (bottom - top - (o.fig.n > rows.length ? KEY : 0) - 8 * (k - 1)) / k), ic = Math.min(64, RH - 26); let px = 30, mx = 28;
      const seg2 = (r) => flow(x, line(r), w - ic - 48, (m) => ({ wt: m === "[" ? 700 : 500, px: mx, sp: 0, fill: m === "[" ? up(r) ? TONE.yes[0] : TONE.no[0] : C.label }));
      for (; mx > fl && rows.some((r) => { const l = seg2(r); return !l || l.length > 1; }); mx--);
      rows.forEach((r, i) => { const X = pad + (i % 2) * (w + g), Y = top + Math.floor(i / 2) * (RH + 8), ls = seg2(r); x.fillStyle = C.tile; rr(x, X, Y, w, RH, 12); x.fill(); mark(x, r.id, X + 16, Y + (RH - ic) / 2, ic, false, false, r.n);
        const tx = X + 16 + ic + 16; let np = px; for (; np > fl; np--) { fnt(x, 700, np, -0.2); if (x.measureText(r.n).width <= w - ic - 48) break; } x.fillStyle = C.ink; text(x, r.n, tx, Y + RH / 2 - 7);
        if (!ls || ls.length > 1) CUTS.push(`${r.n}: ${line(r)}`); else drawLines(x, ls, tx, Y + RH / 2 + mx * 0.98, mx); });
      BOARD = { px: mx, rows: rows.map((r) => ({ id: r.id, name: r.n, line: `${S[r.m[0]]} → ${S[r.m[1]]}` })) }; rest(); return;
    }
    const extra = Math.min(L2.left, 46); let Y = top;
    L2.rows.forEach((r, i) => { const RH = L2.hs[i] + extra; x.fillStyle = C.tile; rr(x, pad, Y, CW, RH, 12); x.fill();
      mark(x, r.id, pad + 18, Y + (RH - L2.ic) / 2, L2.ic, false, false, r.n);
      fnt(x, 700, L2.px, -0.2); x.fillStyle = C.ink; text(x, r.n, pad + 18 + L2.ic + 16, Y + RH / 2 + L2.px * 0.35);
      drawLines(x, L2.ls[i], pad + 18 + L2.TX, Y + (RH - L2.ls[i].length * L2.lh) / 2 + L2.px * 0.98, L2.lh);
      Y += RH + 8; });
    BOARD = { px: L2.px, rows: L2.rows.map((r, i) => ({ id: r.id, name: r.n, line: L2.ls[i].map((l) => l.map((p) => p[0]).join("")).join(" ") })) }; rest();
  }
  /* ---------- 0.7.37: what the project said, and what the original sources show ----------
     Each pair is one row: the project's words with their day on the left, what we found on the right under one of five short verdicts,
     each with a sign of its own shape (never colour alone). One text size for all rows, the largest that fits */
  const words = (l) => l.map((p) => p[0]).join("");
  function sign(x, k, cx, cy, r, col) {
    x.save(); x.lineWidth = r * 0.3; x.lineCap = "round"; x.lineJoin = "round"; x.strokeStyle = col; x.fillStyle = col; x.beginPath();
    if (k === "ok") { x.arc(cx, cy, r, 0, 7); x.fill(); x.strokeStyle = C.bg; x.beginPath(); x.moveTo(cx - r * 0.45, cy + r * 0.02); x.lineTo(cx - r * 0.1, cy + r * 0.38); x.lineTo(cx + r * 0.48, cy - r * 0.34); x.stroke(); }
    else if (k === "off") { x.arc(cx, cy, r * 0.86, 0, 7); x.stroke(); x.beginPath(); x.moveTo(cx - r * 0.4, cy + r * 0.04); x.lineTo(cx - r * 0.08, cy + r * 0.34); x.lineTo(cx + r * 0.42, cy - r * 0.3); x.stroke(); }
    else if (k === "limit") { x.arc(cx, cy, r * 0.86, 0, 7); x.stroke(); x.beginPath(); x.arc(cx, cy, r * 0.34, 0, 7); x.fill(); }
    else if (k === "part") { x.arc(cx, cy, r * 0.86, 0, 7); x.stroke(); x.beginPath(); x.moveTo(cx, cy - r * 0.86); x.arc(cx, cy, r * 0.86, -Math.PI / 2, Math.PI / 2, true); x.fill(); }
    else if (k === "plan") { x.setLineDash([r * 0.5, r * 0.62]); x.arc(cx, cy, r * 0.86, 0, 7); x.stroke(); }
    else { x.arc(cx, cy, r * 0.86, 0, 7); x.stroke(); x.beginPath(); x.moveTo(cx - r * 0.36, cy); x.lineTo(cx + r * 0.36, cy); x.stroke(); }
    x.restore();
  }
  const maker = (x, by, X, Y, px) => { fnt(x, 500, px); x.fillStyle = C.foot; x.textAlign = "right"; put(x, by, X, Y); x.textAlign = "left"; return x.measureText(by).width; };
  /* a last line of a word or two is evened out: the same number of lines, a little narrower */
  const evened = (x, src, w, st) => { let l = flow(x, src, w, st, 2); if (!l || l.length < 2) return l; for (let k = 0.95; k > 0.6 && widthOf(x, l[l.length - 1]) < 0.4 * Math.max(...l.map((q) => widthOf(x, q))); k -= 0.05) { const m = flow(x, src, w * k, st, 2); if (!m || m.length > l.length) break; l = m; } return l; };
  function saidCard(x, W, H, job, o) {
    const en = !zh(), sq = H >= W, pad = sq ? 56 : 52, CW = W - pad * 2, fl = floorOf(W), R = o.fig.rows, n = R.length;
    x.fillStyle = C.bg; x.fillRect(0, 0, W, H); foot(x, W, H, pad, job.path);
    let y = sq ? 56 : 30; const by = job.by ? maker(x, job.by, W - pad, y + 14, fl) : 0;
    const ic = sq ? 92 : 64, TW = CW - ic - 22, h = fitText(x, o.h, TW, sizesFrom(sq ? 56 : 48, 34, 2), en ? 1.12 : 1.22, sq ? (en ? 3 : 2) : 1, sq ? (en ? 180 : 140) : 70, (m, px) => ({ wt: en ? 700 : 900, px, sp: en ? -px * 0.02 : 0, fill: m === "[" ? TONE.v[0] : C.ink, keep: m === "[" }))
      || fitText(x, o.h, TW, sizesFrom(sq ? 48 : 36, fl + 2, 1), en ? 1.12 : 1.22, 2, sq ? 140 : 84, (m, px) => ({ wt: en ? 700 : 900, px, sp: en ? -px * 0.02 : 0, fill: m === "[" ? TONE.v[0] : C.ink }));
    if (!h) { CUTS.push(PQSay.plain(o.h)); return; }
    if (by && pad + ic + 22 + widthOf(x, h.ls[0]) + 24 > W - pad - by) y += sq ? 34 : 26; /* the maker's name stands beside the headline where there is room, over it where there is not */
    const hH = Math.max(ic, h.h); mark(x, o.fig.id, pad, y + (hH - ic) / 2, ic, false); drawLines(x, h.ls, pad + ic + 22, y + (hH - h.h) / 2 + h.px * (en ? 0.88 : 0.96), h.lh); if ("letterSpacing" in x) x.letterSpacing = "0px";
    y += hH + (sq ? 40 : 14);
    const gap = sq ? 20 : 24, hp = sq ? 30 : 26, IX = sq ? 22 : 20;
    const yh = y + hp * 0.9; y += hp + (sq ? 16 : 9);
    const bottom = H - (sq ? 122 : 92), g = sq ? 16 : 10, room = bottom - y - g * (n - 1), col = { ok: TONE.yes[0], off: TONE.no[0], part: TONE.v[0], limit: TONE.v[0], plan: TONE.no[0], none: C.label }; /* green only where nothing is held back: what is not on mainnet is amber, what holds in part violet */
    let L2 = null;
    for (const px of sizesFrom(sq ? 40 : 36, fl, 1)) { let tp = Math.max(fl, Math.min(px - 4, sq ? 30 : 27)); const lh = Math.round(px * (en ? 1.24 : 1.34)), pv = sq ? 18 : px > fl + 2 ? 12 : 9, st = () => ({ wt: 500, px, sp: 0, fam: RUN, fill: C.ink });
      for (const part of [0.5, 0.46, 0.42, 0.54]) { /* what was found usually takes more words: its column is wider where that makes the text larger */
      const w1 = Math.round((CW - gap) * part), w2 = CW - gap - w1; let hq = hp; for (; hq > fl; hq--) { fnt(x, 700, hq); if (x.measureText(o.fig.heads[0]).width <= w1 && x.measureText(o.fig.heads[1]).width <= w2) break; }
      fnt(x, 700, hq); if (part !== 0.5 && x.measureText(o.fig.heads[0]).width > w1) continue; const ts = R.map((r) => [evened(x, r.s, w1 - IX * 2, st), evened(x, r.f, w2 - IX * 2, st)]); if (ts.some((a) => a.some((l) => !l))) continue;
      for (; tp > fl; tp--) { fnt(x, 700, tp, 0, RUN); if (R.every((r) => x.measureText(r.v).width <= w2 - IX * 2 - tp * 0.88 - 10)) break; }
      const hs = ts.map((a) => pv * 2 + tp + 6 + Math.max(a[0].length, a[1].length) * lh), tot = hs.reduce((a, b) => a + b, 0); if (tot > room) continue;
      L2 = { px, tp, lh, pv, ts, hs, w1, w2, hq, left: (room - tot) / n }; break; }
      if (L2) break; }
    if (!L2) { CUTS.push(`said: the rows do not fit (${o.fig.id})`); return; }
    const { w1, w2 } = L2, X2 = pad + w1 + gap; fnt(x, 700, L2.hq); if (x.measureText(o.fig.heads[0]).width > w1 + gap) CUTS.push(o.fig.heads[0]); x.fillStyle = C.label; text(x, o.fig.heads[0], pad, yh); text(x, o.fig.heads[1], X2, yh);
    const extra = Math.min(L2.left, sq ? 60 : 34); y += Math.max(0, (L2.left - extra) * n / 3);
    R.forEach((r, i) => { const RH = L2.hs[i] + extra, ty = y + L2.pv + extra / 2, c1 = col[r.k];
      x.fillStyle = C.tile; rr(x, pad, y, w1, RH, 14); x.fill(); rr(x, X2, y, w2, RH, 14); x.fill();
      x.save(); rr(x, X2, y, w2, RH, 14); x.clip(); x.fillStyle = c1; x.fillRect(X2, y, 6, RH); x.restore();
      fnt(x, 500, L2.tp, 0, RUN); x.fillStyle = C.label; text(x, r.d, pad + IX, ty + L2.tp * 0.9);
      const sr = L2.tp * 0.44; sign(x, r.k, X2 + IX + sr, ty + L2.tp * 0.56, sr, c1); fnt(x, 700, L2.tp, 0, RUN); x.fillStyle = c1; const tx = X2 + IX + sr * 2 + 10; if (x.measureText(r.v).width > w2 - (tx - X2) - IX) CUTS.push(r.v); text(x, r.v, tx, ty + L2.tp * 0.9);
      L2.ts[i].forEach((ls, k) => drawLines(x, ls, (k ? X2 : pad) + IX, ty + L2.tp + 6 + L2.px * (en ? 0.92 : 0.98), L2.lh));
      y += RH + g; });
    BOARD = { px: L2.px, rows: R.map((r, i) => ({ said: L2.ts[i][0].map(words).join(en ? " " : ""), found: L2.ts[i][1].map(words).join(en ? " " : ""), k: r.k })) };
    ALT = `${PQSay.plain(en ? o.h : o.h.replace(/\n/g, "："))}${en ? ". " : "。"}${R.map((r) => (en ? `${o.fig.heads[0]}, ${r.d}: ${r.s} ${o.fig.heads[1]}: ${r.v}. ${r.f}` : `${o.fig.heads[0]}，${r.d}：${r.s}${o.fig.heads[1]}：${r.v}。${r.f}`)).join(en ? " " : "")}`;
  }
  /* ---------- 0.7.37: several chains on one time axis ----------
     A row per chain. A full dot is a step it has reached, on its day, with the step's name; an outlined, dashed one is a date the project or a
     draft has named, as long as the time that date can mean (Q1 2027 is three months); the vertical line is the day of the data. Names that
     would run into each other move apart and keep a thin line to their dot. Only days on record are drawn; nothing is placed by guess */
  const dayFull = (d, now) => (!zh() || (d.slice(0, 4) === now.slice(0, 4) && d.length === 10) ? dayOf(d, now) : `${+d.slice(0, 4)} 年${d.length > 4 ? ` ${+d.slice(5, 7)} 月` : ""}${d.length > 7 ? ` ${+d.slice(8, 10)} 日` : ""}`);
  const ymd = (d, end) => { const m = /^(\d{4})(?:-(\d\d))?(?:-(\d\d))?$/.exec(d); return Date.UTC(+m[1], m[2] ? +m[2] - 1 + (end && !m[3] ? 1 : 0) : end ? 12 : 0, m[3] ? +m[3] : 1) / 864e5 - (end && !m[3] ? 1 : 0); };
  function stepsCard(x, W, H, job, o) {
    const en = !zh(), sq = H >= W, pad = sq ? 60 : 52, CW = W - pad * 2, fl = floorOf(W), R = o.fig.rows, n = R.length, now = o.fig.d, F = o.fig;
    x.fillStyle = C.bg; x.fillRect(0, 0, W, H); foot(x, W, H, pad, job.path);
    let y = sq ? 54 : 34; const by = job.by ? maker(x, job.by, W - pad, y + 14, fl) : 0;
    const hs = (m, px) => ({ wt: en ? 700 : 900, px, sp: en ? -px * 0.02 : 0, fill: m === "[" ? TONE[o.tone][0] : C.ink, keep: m === "[" }), src = sq ? o.h : F.one; /* one line where the picture is wide */
    const h = fitText(x, src, CW, sizesFrom(sq ? 58 : 48, 36, 2), en ? 1.12 : 1.22, sq ? 3 : 1, sq ? 190 : 66, hs) || fitText(x, src, CW, sizesFrom(sq ? 48 : 40, fl + 4, 2), en ? 1.12 : 1.22, sq ? 4 : 2, sq ? 210 : 98, hs);
    if (!h) { CUTS.push(PQSay.plain(o.h)); return; }
    if (by && pad + widthOf(x, h.ls[0]) + 24 > W - pad - by) y += sq ? 34 : 26;
    drawLines(x, h.ls, pad, y + h.px * (en ? 0.88 : 0.96), h.lh); if ("letterSpacing" in x) x.letterSpacing = "0px"; y += h.h + (sq ? 24 : 12);
    /* the key */
    const kp = sq ? 27 : 26, r0 = sq ? 13 : 11, goal = TONE.v[0], done = C.lit[0], yes = TONE.yes[0];
    let kx = pad; const ky = y + kp * 0.52; fnt(x, 500, kp, 0, RUN);
    const keyW = () => F.key.reduce((s, k) => s + r0 * 2 + 10 + x.measureText(k).width + 30, 0); if (keyW() > CW + 30) { fnt(x, 500, fl, -0.4, RUN); if (keyW() > CW + 30) CUTS.push(F.key.join(" ")); }
    F.key.forEach((k, i) => { if (!i) { x.fillStyle = done; x.beginPath(); x.arc(kx + r0, ky, r0, 0, 7); x.fill(); } else if (i === 1) ring(kx + r0, kx + r0, ky, r0); else { nowLine(kx + r0, ky - r0 - 3, ky + r0 + 3); } x.fillStyle = C.ink2; text(x, k, kx + r0 * 2 + 10, y + kp * 0.88); kx += r0 * 2 + 10 + x.measureText(k).width + 30; });
    if ("letterSpacing" in x) x.letterSpacing = "0px"; y += kp + (sq ? 22 : 12);
    function ring(a, b, cy, r) { x.save(); x.lineWidth = 3; x.strokeStyle = goal; x.fillStyle = C.bg; x.setLineDash([6, 5]); x.beginPath(); x.arc(a, cy, r - 1.5, Math.PI / 2, Math.PI * 1.5); x.arc(b, cy, r - 1.5, -Math.PI / 2, Math.PI / 2); x.closePath(); x.fill(); x.stroke(); x.restore(); }
    function nowLine(X, a, b) { x.save(); x.strokeStyle = C.label; x.lineWidth = 2; x.setLineDash([3, 5]); x.beginPath(); x.moveTo(X, a); x.lineTo(X, b); x.stroke(); x.restore(); }
    const bottom = H - (sq ? 120 : 96), tk = sq ? 26 : 25, top = y, base = bottom - tk - 10, RH = (base - top) / n;
    /* the names: beside the row in the landscape, over it in the square */
    const sp = sq ? (n > 4 ? 25 : 28) : 26, mIc = 50, mp = 31; let LW = 0;
    if (!sq) { for (const r of R) { fnt(x, 700, mp, -0.3); LW = Math.max(LW, x.measureText(r.n).width); fnt(x, 700, sp, 0, RUN); LW = Math.max(LW, x.measureText(r.w).width); } /* a name too long for one line takes two, at the smallest size; the column grows only when even that is too wide (a wider fallback font) */
      const need = Math.max(...R.map((r) => { fnt(x, 700, fl, -0.3); const ws = r.n.split(" "); let best = x.measureText(r.n).width; for (let i = 1; i < ws.length; i++) best = Math.min(best, Math.max(x.measureText(ws.slice(0, i).join(" ")).width, x.measureText(ws.slice(i).join(" ")).width)); return best; }));
      LW = Math.min(LW, Math.max(210, need - 12)) + mIc + 14 + 26; }
    const X0 = pad + LW + r0 + 4, X1 = W - pad - r0 - 4;
    /* the scale: from the first dot to the last day a goal can mean, with a little air */
    const N0 = ymd(now), T0 = Math.min(...R.flatMap((r) => r.m.map((m) => ymd(m[1]))), ymd(now) - 300), T1 = Math.max(ymd(now) + 40, ...R.map((r) => r.g && !r.g.p ? ymd(r.g.b) : 0));
    /* a chain that started years before the rest: the years before the last one share a quarter of the width, and the axis shows a break there */
    const K = Date.UTC(+now.slice(0, 4), 0, 1) / 864e5, brk = K - T0 > 700 ? X0 + (X1 - X0) * 0.27 : 0, at = (t) => (!brk ? X0 + (t - T0) / (T1 - T0) * (X1 - X0) : t < K ? X0 + (t - T0) / (K - T0) * (brk - X0) : brk + (t - K) / (T1 - K) * (X1 - brk));
    /* the years (the quarters where the whole span is short) */
    const y0 = +new Date(T0 * 864e5).getUTCFullYear(), y1 = +new Date(T1 * 864e5).getUTCFullYear(), marks = [];
    for (let q = y0; q <= y1; q++) { const t = Date.UTC(q, 0, 1) / 864e5; if (t >= T0 && t <= T1) marks.push([t, String(q)]); if (y1 - y0 < 3 || (brk && q >= +now.slice(0, 4))) { const t2 = Date.UTC(q, 6, 1) / 864e5; if (t2 >= T0 && t2 <= T1) marks.push([t2, en ? `Jul ${q}` : `${q} 年 7 月`]); } }
    fnt(x, 500, tk, 0, RUN); let edge = Infinity; const used = [];
    marks.sort((a, b) => a[0] - b[0]);
    for (const [t, l] of marks.slice().reverse()) { const tw = x.measureText(l).width, L0 = Math.max(X0 - r0, Math.min(at(t) - tw / 2, W - pad - tw)); used.push([t, l, L0, L0 + tw + 22 <= edge]); if (L0 + tw + 22 <= edge) edge = L0; }
    used.forEach(([, l, L0, show]) => { if (show) { x.fillStyle = C.label; text(x, l, L0, bottom - 2); } });
    const out = [], boxes = []; /* boxes: the words, dots and bars the lines of the years and of today go behind */
    R.forEach((r, i) => {
      const Y = top + i * RH, on = r.s >= 4, tone = on ? TONE.yes[0] : TONE.no[0]; if (i) { x.fillStyle = C.dark; x.fillRect(pad, Y, CW, 2); }
      /* one step smaller where the row is low (five chains); what is left over is shared out between the lines */
      const kinds = sq ? [[46, 34, 28, 27, 13], [42, 32, 26, 25, 12], [36, 29, 24, 23, 11], [32, 27, fl, fl, 10]] : [[0, 0, 28, 25, 12], [0, 0, 26, fl, 11], [0, 0, fl, fl, 9]], need = sq ? 5 : 4;
      const [nIc, np, lp0, gp0, r0] = kinds.find((k) => RH - k[0] - k[2] * 0.95 - k[4] * 2 - k[3] >= need * (sq ? 8 : 6)) || kinds[kinds.length - 1]; let lp = lp0; const gp = gp0;
      const over = RH - nIc - lp * 0.95 - r0 * 2 - gp, sl = Math.max(2, Math.min(over / need, sq ? 16 : 12)), nY = Y + sl + Math.max(0, (over - sl * need) / 2), ly = nY + (sq ? nIc + sl : 0) + lp * 0.86, cy = ly + lp * 0.09 + sl + r0, gy = cy + r0 + sl + gp * 0.84;
      /* who it is, and where it stands now */
      if (sq) { mark(x, r.id, pad, nY, nIc, false); fnt(x, 700, np, -0.3); x.fillStyle = C.ink; text(x, r.n, pad + nIc + 14, nY + nIc / 2 + np * 0.35); boxes.push([pad, pad + nIc + 14 + x.measureText(r.n).width, nY, nY + nIc]); fnt(x, 700, sp, 0, RUN); x.fillStyle = tone; x.textAlign = "right"; text(x, r.w, W - pad, nY + nIc / 2 + sp * 0.35); boxes.push([W - pad - x.measureText(r.w).width, W - pad, nY, nY + nIc]); x.textAlign = "left"; }
      else { const nIc = mIc, my = Y + (RH - nIc) / 2; mark(x, r.id, pad, my, nIc, false); let p = mp; for (; p > fl; p--) { fnt(x, 700, p, -0.3); if (x.measureText(r.n).width <= LW - nIc - 40) break; } 
        /* a name longer than the column takes two lines, broken between words, never cut */
        const room = LW - nIc - 28, ws = r.n.split(" "); let n1 = ws.length; while (n1 > 1 && x.measureText(ws.slice(0, n1).join(" ")).width > room) n1--; const nl = [ws.slice(0, n1).join(" "), ws.slice(n1).join(" ")].filter(Boolean); if (nl.some((l) => x.measureText(l).width > room + 14)) CUTS.push(r.n);
        x.fillStyle = C.ink; const two = nl.length > 1, mid = my + nIc / 2, low = RH < 92; /* five chains: two lines of name and the step share a low row, clear of the line under it (0.7.42) */ nl.forEach((l, k) => text(x, l, pad + nIc + 14, two ? (low ? mid - 23 + k * 24 : mid - 19 + k * 25) : mid - 3)); if ("letterSpacing" in x) x.letterSpacing = "0px"; fnt(x, 700, sp, 0, RUN); x.fillStyle = tone; text(x, r.w, pad + nIc + 14, two ? mid + (low ? 28 : 35) : mid + sp + 1); }
      if ("letterSpacing" in x) x.letterSpacing = "0px";
      x.fillStyle = C.dark; rr(x, X0 - r0, cy - 2, X1 - X0 + r0 * 2, 4, 2); x.fill();
      const said = []; let lx = null;
      if (r.m.length) {
        const ds = r.m.map(([l, d, k]) => ({ l, d, k, X: at(ymd(d)) })), last = ds[ds.length - 1]; lx = last.X;
        x.fillStyle = done; if (ds.length > 1) { rr(x, ds[0].X, cy - 4, last.X - ds[0].X, 8, 4); x.fill(); boxes.push([ds[0].X, last.X, cy - 4, cy + 4]); }
        /* labels: over their dots, moved apart where they would meet */
        let G = 26, brief = false; const day = (d) => dayFull(brief ? d.slice(0, 7) : d, now), lay = () => { fnt(x, 500, lp, 0, RUN); ds.forEach((d) => { fnt(x, 700, lp, 0, RUN); d.a = x.measureText(d.l).width + lp * 0.32; fnt(x, 500, lp, 0, RUN); d.w = d.a + x.measureText(day(d.d)).width; d.p = Math.max(X0 - r0, Math.min(d.X - d.w / 2, X1 + r0 - d.w)); });
          for (let t = 0; t < 40; t++) for (let q = 1; q < ds.length; q++) { const o2 = ds[q - 1].p + ds[q - 1].w + G - ds[q].p; if (o2 > 0.5) { ds[q - 1].p = Math.max(X0 - r0, ds[q - 1].p - o2 / 2); ds[q].p = Math.min(X1 + r0 - ds[q].w, ds[q].p + o2 / 2); } }
          for (let q = 1; q < ds.length; q++) ds[q].p = Math.max(ds[q].p, ds[q - 1].p + ds[q - 1].w + G);
          ds[ds.length - 1].p = Math.min(ds[ds.length - 1].p, X1 + r0 - ds[ds.length - 1].w); for (let q = ds.length - 2; q >= 0; q--) ds[q].p = Math.min(ds[q].p, ds[q + 1].p - ds[q].w - G); return ds[0].p >= X0 - r0 - 1; };
        /* at the smallest size and still too long (0.7.41: Nervos, four steps with their years): closer together, then the month without its day */
        while (!lay() && lp > fl) lp--; const off = () => ds[0].p < X0 - r0 - 1; if (off()) { G = 14; lay(); } if (off()) { brief = true; lay(); } if (off()) CUTS.push(`${r.n}: the steps do not fit`);
        ds.forEach((d) => { const c1 = d.k >= 4 ? yes : done, off = d.X < d.p ? d.p - d.X : Math.max(0, d.X - d.p - d.w); if (off > 4 && off < 34) { /* further away a line would run flat under the words: their order and the colour of a step in use tell which is which */ const ex = d.X < d.p ? d.p + 8 : d.p + d.w - 8; x.strokeStyle = C.label; x.lineWidth = 1.5; x.beginPath(); x.moveTo(ex, ly + 6); x.lineTo(d.X, cy - r0); x.stroke(); }
          x.fillStyle = C.bg; x.beginPath(); x.arc(d.X, cy, r0 + 3, 0, 7); x.fill(); x.fillStyle = c1; x.beginPath(); x.arc(d.X, cy, r0, 0, 7); x.fill();
          fnt(x, 700, lp, 0, RUN); x.fillStyle = d.k >= 4 ? yes : C.ink; put(x, d.l, d.p, ly); fnt(x, 500, lp, 0, RUN); x.fillStyle = C.ink2; put(x, day(d.d), d.p + d.a, ly); TEXTS.push(`${d.l} ${day(d.d)}`); said.push(`${d.l} ${day(d.d)}`); boxes.push([d.p, d.p + d.w, ly - lp, ly + lp * 0.3], [d.X - r0 - 3, d.X + r0 + 3, cy - r0 - 3, cy + r0 + 3]); });
      } else if (r.z) { fnt(x, 500, lp, 0, RUN); x.fillStyle = C.label; text(x, r.z, X0 - r0, ly); boxes.push([X0 - r0, X0 - r0 + x.measureText(r.z).width, ly - lp, ly + lp * 0.3]); said.push(r.z); }
      /* under the line: the date it has published */
      let gx = X1 + r0;
      if (r.g) { const g = r.g; if (g.a) { const a = at(ymd(g.a)), b = Math.max(a, at(ymd(g.b, true))), A = Math.min(a + r0, X1), Bx = Math.max(A, Math.min(b - r0, X1));
          if (lx != null && A - r0 > lx + r0) { x.save(); x.strokeStyle = goal; x.lineWidth = 3; x.setLineDash([6, 7]); x.beginPath(); x.moveTo(lx + r0 + 3, cy); x.lineTo(A - r0, cy); x.stroke(); x.restore(); }
          ring(A, Bx, cy, r0); boxes.push([A - r0, Bx + r0, cy - r0, cy + r0]); gx = (A + Bx) / 2; }
        let ok = false; const lim = X1 + r0 - (X0 - r0);
        for (const t of g.t) { for (let p = gp; p >= fl && !ok; p--) { const l = flow(x, t, 9999, (m) => ({ wt: m === "[" ? 700 : 500, px: p, sp: 0, fam: RUN, fill: m === "[" ? goal : C.ink2 }), true); const tw = l && widthOf(x, l[0]); if (tw <= lim) { ok = true; const tx = Math.max(X0 - r0, Math.min(gx - tw / 2, X1 + r0 - tw)); drawLines(x, l, tx, gy, gp); boxes.push([tx, tx + tw, gy - gp, gy + gp * 0.3]); said.push(words(l[0])); } } if (ok) break; }
        if (!ok) CUTS.push(`${r.n}: ${PQSay.plain(g.t[g.t.length - 1])}`); }
      out.push({ id: r.id, name: r.n, step: r.w, lines: said });
    });
    /* the years and today, only in the gaps the words, dots and bars leave: no line runs through a word */
    const gaps = (X, line) => { let a = top; for (const [, , b0, b1] of boxes.filter((b) => b[0] - 8 < X && b[1] + 8 > X).sort((p, q) => p[2] - q[2]).concat([[0, 0, base + 3, base]])) { if (b0 - 3 > a + 4) line(X, a, b0 - 3); a = Math.max(a, b1 + 3); } };
    used.forEach(([t, , , show]) => { if (!brk || show) gaps(at(t), (X, a, b) => { x.strokeStyle = C.dark; x.lineWidth = 2; x.beginPath(); x.moveTo(X, a); x.lineTo(X, b); x.stroke(); }); });
    gaps(at(N0), nowLine);
    if (brk) { const by2 = base; x.save(); x.strokeStyle = C.label; x.lineWidth = 2; for (const q of [-4, 4]) { x.beginPath(); x.moveTo(brk + q - 5, by2 + 6); x.lineTo(brk + q + 5, by2 - 10); x.stroke(); } x.restore(); }
    BOARD = { rows: out }; ALT = `${PQSay.plain(o.h)}${en ? ". " : "。"}${out.map((r) => (en ? `${r.name}, ${r.step}: ${r.lines.join("; ")}.` : `${r.name}，${r.step}：${r.lines.join("；")}。`)).join(en ? " " : "")}`;
  }
  /* the families' colours in the size chart: the page's own by day, brighter ones by night */
  function SZ_CARD() { return C === LIGHT ? { "lattice-based": "#2866b2", "hash-based": "#b84d21", multivariate: "#157952", classical: "#69647b" } : { "lattice-based": "#6ea8ff", "hash-based": "#ffb066", multivariate: "#54e0a0", classical: "#a19db8" }; }
  function scatterCard(x, W, H, job, o) {
    const en = !zh(), sq = H >= W, pad = sq ? 64 : 56, CW = W - pad * 2, fl = floorOf(W), col = TONE[o.tone][0];
    x.fillStyle = C.bg; x.fillRect(0, 0, W, H);
    foot(x, W, H, pad, job.path);
    const hs = (m, px) => ({ wt: en ? 700 : 900, px, sp: en ? -px * 0.025 : 0, fill: m === "[" ? col : C.ink, keep: m === "[" });
    let y = sq ? 52 : 36, h = null;
    for (const px of sizesFrom(sq ? 52 : 48, fl + 4, 2)) { h = fitText(x, o.h, CW, [px], en ? 1.08 : 1.16, 1, 64, hs); if (h) break; }
    if (!h) { CUTS.push(PQSay.plain(o.h)); return; }
    drawLines(x, h.ls, pad, y + h.px * 0.92, h.lh); y += h.h + 8;
    const sub = Array.isArray(o.sub) ? o.sub[0] : o.sub;
    const COL = SZ_CARD();
    const FAM = zh() ? { "lattice-based": "格密码", "hash-based": "哈希签名", multivariate: "多变量", classical: "传统对照" } : { "lattice-based": "Lattice", "hash-based": "Hash-based", multivariate: "Multivariate", classical: "Classical" };
    const subPx = Math.max(fl, 26), legPx = Math.max(fl, 24);
    fnt(x, 500, legPx); let legW = 0; for (const k of Object.keys(COL)) legW += 18 + x.measureText(FAM[k]).width + 22;
    const line = sub ? PQSay.plain(sub) : "";
    fnt(x, 500, subPx); const subW = line ? x.measureText(line).width : 0;
    const oneRow = line && subW + 28 + legW <= CW;
    if (line) { fnt(x, 500, subPx); x.fillStyle = C.ink2; text(x, line, pad, y + 24); }
    let lx = oneRow ? pad + CW - legW : pad;
    if (!oneRow && line) y += 32;
    fnt(x, 500, legPx);
    for (const k of Object.keys(COL)) { x.globalAlpha = o.fig.on && k !== o.fig.on ? .4 : 1; x.fillStyle = COL[k]; x.beginPath(); x.arc(lx + 7, y + 10, 7, 0, 7); x.fill(); x.fillStyle = C.ink2; text(x, FAM[k], lx + 18, y + 16); lx += 18 + x.measureText(FAM[k]).width + 22; }
    x.globalAlpha = 1; y += 30;
    const bottom = H - (sq ? 110 : 96), want = Math.round(H * 0.54), top = Math.max(y + 6, Math.round(H * 0.27));
    const figH = Math.min(bottom - top, Math.max(want, bottom - top));
    FIG.scatter(x, { X: pad, Y: bottom - figH, W: CW, H: figH }, o.fig, o.tone, fl);
  }
  function card(x, W, H, job) {
    if (job.rows) return rowsCard(x, W, H, job);
    const o = PQSay.of(job.f); if (o.fig && o.fig.k === "scatter") return scatterCard(x, W, H, job, o); if (o.fig && o.fig.k === "board") return boardCard(x, W, H, job, o); if (o.fig && o.fig.k === "rows") return changesCard(x, W, H, job, o); if (o.fig && o.fig.k === "said") return saidCard(x, W, H, job, o); if (o.fig && o.fig.k === "tl") return stepsCard(x, W, H, job, o);
    const tone = o.tone, en = !zh(), sq = H >= W, pad = sq ? 64 : 60, CW = W - pad * 2, fl = floorOf(W), eco = o.fig.k === "eco", bottom = H - (eco ? (sq ? 104 : 94) : sq ? 118 : 104);
    x.fillStyle = C.bg; x.fillRect(0, 0, W, H);
    foot(x, W, H, pad, job.path);
    let top = sq ? 72 : 52;
    /* the maker's name, small, above the card's own words: never on the footer line */
    let byRoom = 0; /* the ecosystem map keeps its name in the top right corner, beside the headline, to leave the room to the chains */
    if (job.by) { fnt(x, 500, 26); x.fillStyle = C.foot; x.textAlign = "right"; put(x, job.by, W - pad, top + 12); x.textAlign = "left"; if (eco && x.measureText(job.by).width + 30 < CW * 0.3) byRoom = x.measureText(job.by).width + 30; else if (!o.who) top += 44; }
    let fig = o.fig, wide = WIDE[fig.k];
    const col = o.warn ? TONE.no[0] : TONE[tone][0];
    const hs = (m, px) => ({ wt: en ? 700 : 900, px, sp: en ? -px * 0.025 : 0, fill: m === "[" ? col : C.ink, keep: m === "[" });
    const ss = (m, px) => m === "{" ? { wt: 700, px: Math.round(px * 1.36), sp: 0, fill: TONE[tone][0] } : { wt: 500, px, sp: 0, fill: m === "*" ? C.bold : C.ink2 };
    const lhH = en ? 1.1 : 1.24, lhS = 1.46;
    /* many chains by name need the room: a tiled list its width, the rows of the ladder their height, so the headline over them is smaller */
    const longName = (id) => { fnt(x, 700, fl, -0.6); const w = x.measureText(shortName(id)).width; if ("letterSpacing" in x) x.letterSpacing = "0px"; return w > 160; };
    const many = fig.k === "grid" && (fig.all || fig.ids.length) > 6, rowsUp = fig.k === "cols" && !staired(fig), headline = rowsUp && !en && !sq ? o.h.replace(/\n/g, "") : o.h;
    const build = () => {
      const sideW = sq || wide ? 0 : fig.k === "grid" ? (many ? (fig.ids.slice(0, 20).some(longName) ? 512 : 452) : 407) : fig.k === "plans" ? 440 : fig.k === "logo" ? 400 : 530, TW = sideW ? CW - sideW - (fig.k === "grid" ? 30 : 26) : CW - byRoom;
      const region = eco ? (bottom - top) * (sq ? 0.2 : 0.3) : wide ? (bottom - top) * (rowsUp ? (sq ? 0.36 : 0.35) : sq ? 0.5 : fig.k === "cols" ? 0.42 : 0.5) : sq ? (bottom - top) * 0.52 : bottom - top;
      const whoH = o.who ? 110 : 0, bigT = o.big && fitText(x, o.big, sideW ? CW : TW, sizesFrom(sq ? 120 : 104, 40, 4), 1.1, sq ? 2 : 1, 280, (m, px) => ({ wt: 700, px, sp: -px * 0.03, fill: C.ink }));
      if (o.big && !bigT) CUTS.push(o.big);
      const bigH = bigT ? bigT.h + 18 : 0, subs = o.sub ? [].concat(o.sub) : [];
      const maxH = o.big ? (sq ? 64 : 46) : eco ? (sq ? 56 : 48) : rowsUp ? (sq ? 72 : 50) : fig.k === "cols" && !sq ? 60 : sq ? (en ? 104 : 108) : wide ? (en ? 72 : 76) : en ? 78 : 78;
      const minH = o.big ? 34 : 40;
      /* the headline as large as it goes with the supporting line at a readable size under it */
      let best = null;
      const own = headline.split("\n").length, most = o.big ? 4 : eco ? (sq ? 3 : 2) : wide ? (sq ? 4 : 2) : sq ? 4 : 5;
      for (const sub of subs.length ? subs : [""]) {
        /* first as the headline is written, line for line, if that can be large enough; else wrapped */
        for (const [n, px] of [...(own > 1 ? sizesFrom(maxH, Math.min(maxH, o.big ? 34 : own === 2 && !en ? 62 : 50), 2).map((p) => [own, p]) : []), ...sizesFrom(maxH, minH, 2).map((p) => [most, p])]) {
          const h = fitText(x, headline, TW, [px], lhH, n, region, hs); if (!h) continue;
          const left = region - whoH - bigH - h.h - (sub ? 22 : 0); if (left < 0) continue;
          const S = sub && fitText(x, sub, TW, sizesFrom(sq ? (rowsUp ? 38 : 44) : rowsUp ? 32 : 36, sq ? (rowsUp ? 32 : 36) : rowsUp ? 28 : 32, 2), rowsUp ? 1.3 : lhS, 5, left, ss);
          if (sub && !S) continue;
          best = { h, S, whoH, bigT, bigH, sideW, TW, region }; break;
        }
        if (best) break;
      }
      return best;
    };
    let L2 = build();
    if (!L2) { /* a wide fallback font (a browser without the web fonts): smaller steps, still at the floor or above */
      for (const sub of [].concat(o.sub || "")) { const TW = sq || wide ? CW : CW - 560, h = fitText(x, o.h, TW, sizesFrom(60, fl + 4, 2), lhH, 7, bottom - top - 250, hs), S = h && sub ? fitText(x, sub, TW, sizesFrom(32, fl, 2), 1.36, 7, bottom - top - h.h - (o.who ? 120 : 20) - (o.big ? 120 : 0), ss) : null;
        if (h && (S || !sub)) { const bigT = o.big && fitText(x, o.big, CW, sizesFrom(80, 30, 2), 1.1, 2, 200, (m, px) => ({ wt: 700, px, sp: 0, fill: C.ink })); L2 = { h, S, whoH: o.who ? 110 : 0, bigT, bigH: bigT ? bigT.h + 18 : 0, sideW: sq || wide ? 0 : 530, TW, region: bottom - top - (sq || wide ? 250 : 0) }; break; } }
    }
    if (!L2) { CUTS.push(PQSay.plain(o.h)); return; }
    const { h, S, whoH, bigT, bigH, sideW } = L2, textH = whoH + bigH + h.h + (S ? 22 + S.h : 0);
    /* the text: beside the figure it sits in the middle of the free height (a chain's name stays at the top); above a wide
       figure it starts at the top */
    const full = bottom - top, stacked = sq || wide;
    let Y = top; if (!stacked && o.big) Y = top + 20; else if (!stacked && !o.who) Y = top + Math.max(0, (full - textH) / 2 - 6); else if (!stacked) Y = top;
    const spare = stacked ? Math.max(0, full - textH - (sq ? 36 : 22)) : 0;
    const figH = stacked ? (eco || rowsUp ? spare : Math.min(spare, fig.k === "when" ? 300 : sq ? 620 : 400)) : 0; if (stacked) Y = top + Math.max(0, (spare - figH) / 3);
    if (o.who) {
      const c = chainOf(o.who), nm2 = o.nm || (job.f.c ? job.f.c.n : c.name); mark(x, o.who, pad, Y, 76, false, false, o.nm); let px = 46;
      const room = (job.by ? CW * 0.6 : stacked ? CW : Math.max(L2.TW, CW * 0.62)) - 98;
      for (; px > 30; px -= 2) { fnt(x, 700, px, -0.4); if (x.measureText(nm2).width <= room) break; }
      fnt(x, 700, px, -0.4); if (x.measureText(nm2).width > room) CUTS.push(nm2); x.fillStyle = C.ink; text(x, nm2, pad + 98, Y + 38 + px * 0.36); if ("letterSpacing" in x) x.letterSpacing = "0px";
    }
    let ty = Y + whoH;
    /* a chain's headline and line share the height under its name evenly with the figure beside them */
    if (o.who && !stacked) ty += Math.max(0, Math.min(40, (full - textH) / 3 - 8));
    if (bigT) { drawLines(x, bigT.ls, pad, ty + bigT.px * 0.9, bigT.lh); ty += bigH; }
    drawLines(x, h.ls, pad, ty + h.px * (en ? 0.88 : 0.98), h.lh); ty += h.h;
    if (S) { ty += 22; drawLines(x, S.ls, pad, ty + S.px * 1.08, S.lh); ty += S.h; }
    if ("letterSpacing" in x) x.letterSpacing = "0px";
    const figY = o.big ? (job.by ? 244 : 200) : job.by ? 96 : 64; /* 0.7.41: a maker's name moves the big line down 44 px, so the figure under it as well */
    const B = stacked ? { X: pad, Y: bottom - figH, W: CW, H: figH } : fig.k === "grid" ? { X: W - pad - sideW, Y: job.by ? 106 : 66, W: sideW, H: bottom - (job.by ? 106 : 66) } : fig.k === "logo" ? { X: W - pad - sideW, Y: 110, W: sideW, H: bottom - 110 - 40 } : { X: W - pad - sideW, Y: figY, W: sideW, H: bottom - figY };
    if (sq && fig.k === "logo") { const w = Math.min(CW, B.H * 1.22); B.W = Math.min(w, 640); B.X = W - pad - B.W; }
    if (job.f.t === "chain" && fig.k === "stairs") { FIG.chainSteps(x, B, fig, tone, fl); return; }
    if (!FIG[fig.k](x, B, fig, tone, fl)) FIG.grid(x, B, { ids: [...new Set(fig.cols.flatMap((c) => c.ids))] }, tone);
  }

  /* the tallest empty band between the first and the last thing drawn, as a share of the height (专页 12-10; the browser tests
     keep it under a limit for every image) */
  function band(x, W, H, light) {
    const d = x.getImageData(0, 0, W, H).data, b = light ? [255, 255, 255] : [13, 12, 21]; let first = -1, run = 0, max = 0;
    for (let r = 0; r < H; r++) {
      let empty = true;
      for (let c = 0, i = r * W * 4; c < W; c += 2, i += 8) if (Math.abs(d[i] - b[0]) + Math.abs(d[i + 1] - b[1]) + Math.abs(d[i + 2] - b[2]) > 24) { empty = false; break; }
      if (empty) { if (first >= 0) run++; } else { if (first < 0) first = r; else if (run > max) max = run; run = 0; }
    }
    return Math.round(max / H * 1000) / 1000;
  }
  let fontsP = null;
  /* a promise, or giving up after ms (a number or a function of it, read when the wait starts) */
  const within = (p, ms) => Promise.race([p, new Promise((ok) => setTimeout(ok, typeof ms === "function" ? ms() : ms))]);
  /* the fonts the images use, loaded once (Chinese glyphs from Noto Sans SC, so every machine draws the same image) */
  function fonts() {
    if (fontsP) return fontsP;
    const l = document.createElement("link"); l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&family=Noto+Sans+SC:wght@500;700;900&display=block";
    document.head.appendChild(l);
    const sample = zh() ? "抗量子签名还没有今天就能用主网前大区块链没计划研究中有提案测试网能用了全员用" : "Post-Quantum 0123456789";
    /* 0.7.14 (A12): a font service that does not answer must not hold an image back: the stylesheet and the font files together
       get api.fontWait (about 3 s in a browser), then the image is drawn in the system font; the build jobs (og_cards, og_image)
       raise it, because their images must come out the same every time */
    fontsP = within(new Promise((ok) => { l.onload = ok; l.onerror = ok; })
      .then(() => Promise.all(["500 20px 'Space Grotesk'", "700 20px 'Space Grotesk'", "500 20px 'Noto Sans SC'", "700 20px 'Noto Sans SC'", "900 20px 'Noto Sans SC'"]
        .map((f) => document.fonts.load(f, sample).catch(() => null)))), () => api.fontWait);
    return fontsP;
  }
  const idsOf = (o) => [o.who, o.fig.id, ...(o.fig.ids || []), ...(o.fig.cols || []).flatMap((c) => c.ids), ...(o.fig.boxes || []).flatMap((b) => b.ids), ...(o.fig.rows || []).map((r) => r.id), ...(o.fig.pts || []).flatMap((p) => p.ids || [])].filter(Boolean);
  /* draw one image: job {f: facts for PQSay, size: og|x|tg, path: the page's address after the site's root, by}; returns the canvas */
  async function draw(job, canvas, first) {
    const until = Date.now() + api.fontWait; /* the fonts, the slices that arrive late and every redraw together wait this long, no longer */
    const ids = job.rows ? [job.rows.chain] : idsOf(PQSay.of(job.f));
    /* the icons are fetched together, before drawing: drawn one by one they were fetched one by one (20 chains took 4 s) */
    let ready = false;
    const all = Promise.all([fonts(), ...ids.map(chainOf).filter(iconSrc).map((c) => img(iconSrc(c)).then((i) => { IC.set(c.id, i); dim(c.id, i); }))]).then(() => { ready = true; });
    const lt = job.theme === "light"; /* the colours are set again before every pass: another picture may have been drawn while this one waited for a font */
    const [W, H] = SIZES[job.size] || SIZES.og, cv = canvas || document.createElement("canvas");
    /* the web fonts come in slices by character range (Noto Sans SC in about a hundred), and a slice loads only when a
       character from it is first drawn: until then the canvas draws that character in a fallback font (12-10: 14 of 788
       link-preview cards came out different between two identical builds). So when drawing started a font load, wait for it
       and draw again: the same card is then the same pixels every time */
    let x;
    const pass = () => {
      MIN = Infinity; CUTS = []; TEXTS = []; BOXES = []; BREAKS = []; FOOT = null; ECO = null; BOARD = null; MARKED = false; ALT = "";
      C = lt ? LIGHT : DARK; TONE = lt ? TONE_L : TONE_D; LOGO = lt ? LOGO_L : LOGO_D;
      cv.width = W; cv.height = H; x = cv.getContext("2d"); x.textBaseline = "alphabetic"; x.textAlign = "left";
      card(x, W, H, job);
    };
    /* 0.7.56: the maker page showed "Drawing…" for as long as the fonts took (up to 3 s and more on a phone). After half a second it is
       handed the picture as it is, in the fonts at hand; the finished one replaces it, and only that one can be saved */
    if (first) { await within(all, 500); if (!ready) { try { pass(); first(cv); } catch { /* the finished one still comes */ } } }
    await all;
    const loaded = () => [...document.fonts].filter((f) => f.status === "loaded").length;
    for (let n = 0; n < 4; n++) {
      const had = loaded(); pass();
      await within(document.fonts.ready, Math.max(0, until - Date.now()));
      if (loaded() === had || Date.now() >= until) break;
    }
    /* no text of ours names our own stages or says "safe" (say.js, JARGON), and none is under the smallest size */
    const bad = TEXTS.filter((t) => t !== (FOOT && FOOT.text) && PQSay.JARGON.test(t)).map((t) => `site wording: ${t}`);
    bad.push(...meet());
    if (MIN < floorOf(W)) bad.push(`text at ${MIN}px, under ${floorOf(W)}px`);
    const empty = band(x, W, H, lt);
    Object.assign(api, { minFont: MIN, floor: floorOf(W), cuts: [...CUTS, ...bad], band: empty, texts: TEXTS, breaks: BREAKS, foot: FOOT, eco: ECO, board: BOARD, handle: MARKED, alt: ALT });
    return cv;
  }
  const api = window.PQCards = { fontWait: 3000, minFont: 0, floor: 24, cuts: [], band: 0, texts: [], foot: null, draw, SIZES, colors: { ...DARK, TONE: TONE_D }, light: { ...LIGHT, TONE: TONE_L }, wrapAt: (t, maxW, px = 22) => { const c = document.createElement("canvas").getContext("2d"); c.font = `500 ${px}px ${FONT}`; return wrap(c, t, maxW); },
    /* for scripts/og_cards.py: one job in, a PNG data URL out */
    png: async (job) => (await draw(job)).toDataURL("image/png") };
})();
