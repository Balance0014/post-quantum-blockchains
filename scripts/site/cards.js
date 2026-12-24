/* Post-Quantum Blockchains · the image drawer. Draws every share image on a canvas: the link-preview card of each page
   (1200 x 630, drawn once per deploy by scripts/og_cards.py in headless Chrome), the news items' ready images, and the images a
   reader makes on /make/ (X landscape 1200 x 675, Telegram square 1080 x 1080).

   2026-12-16 design. One card says one thing: a short headline with the conclusion, at most one supporting line, one figure.
   The figure is the staircase of our logo: a chain's icon stands on the step it has reached, the steps below it are lit and
   the steps above are dark. Orange: holders cannot use it yet; green: they can today; purple: neutral. The footer is one line:
   the logo mark and the page's address. The words are PQSay's (say.js), the same ones the share text says; this file only
   lays them out. Nothing is ever cut: a text that does not fit whole is recorded in PQCards.cuts, and scripts/site/og_cards.js
   and the browser tests fail on it.

   Loaded only on /make/ (app.js adds it when the page opens), never on other pages. */
"use strict";
(function () {
  const SIZES = { og: [1200, 630], x: [1200, 675], tg: [1080, 1080] };
  const C = { bg: "#0d0c15", ink: "#f3f2fa", ink2: "#cbc8dc", bold: "#ffffff", foot: "#b9b5cf", label: "#a19db8", dark: "#211f30", lit: ["#8d7cf0", "#5a4bb0"], idle: "#3a3658", tile: "#1b1928", tileOn: "#123527" };
  const TONE = { no: ["#ffb066", "#b5651f"], yes: ["#54e0a0", "#1f8f5e"], v: ["#b9adff", "#6a5bd0"] };
  const LOGO = [["#5a4d9c", 5], ["#6f5dc2", 9], ["#8873e0", 13], ["#a596f4", 17], ["#c5bcfd", 21], ["#ece8ff", 26]];
  const FONT = '"Space Grotesk", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", Arial, sans-serif';
  const zh = () => lang === "zh";
  const byId = () => { if (!byId.m) byId.m = new Map((D.chains || []).map((c) => [c.id, c])); return byId.m; };
  const chainOf = (id) => byId().get(id) || ((D.scatter && D.scatter.chains || []).find((c) => c.id === id)) || (D.names && D.names[id] && { id, name: D.names[id].en, icon: D.names[id].icon, ticker: id });

  /* what the tests read after each image: the smallest text size, the texts that did not fit, every text drawn, the empty band */
  let MIN = Infinity, CUTS = [], TEXTS = [], FOOT = null, ECO = null, MARKED = false; /* ECO: what the ecosystem map showed, MARKED: a chart was drawn with the handle in it, for the tests */
  /* no text under 24 px on a 1200-px wide image, the same share of the width on the square */
  const floorOf = (W) => Math.round(24 * W / 1200);
  const fnt = (x, wt, px, sp = 0) => { MIN = Math.min(MIN, px); x.font = `${wt} ${px}px ${FONT}`; if ("letterSpacing" in x) x.letterSpacing = `${sp}px`; return px; };
  const text = (x, t, X, Y) => { if (t) TEXTS.push(t); x.fillText(t, X, Y); };

  /* where a line may break (专页 12-10): Chinese only between words, by the browser's word segmenter (never 「方/案」), never
     between a number and its unit (「2,050 万枚」, "20.5 million"), never between a label and its number ("round 2", 「第 2 轮」),
     never after an opening bracket, and never with a closing mark at a line start */
  const SEG = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter("zh", { granularity: "word" }) : null, segC = new Map();
  const wordStarts = (s) => { let b = segC.get(s); if (!b) { b = new Set(); for (const g of SEG.segment(s)) b.add(g.index); segC.set(s, b); } return b; };
  const UNIT = /^[万亿千百枚个条项套人轮级年月日天倍%％]/, UNIT_EN = /^(million|billion|thousand|trillion|times|BTC|ETH|posts|blockchains?|people)\b/i;
  const LBL = /(?:^|[^A-Za-z])(?:[Ss]tage|[Ss]tep|[Pp]hase|[Vv]ersion|[Ll]evel|[Rr]ound|[Cc]ategory|[Tt]op|[Tt]hese|[Oo]ther|No\.|[A-Z]{2,6})\s+$/, LBL_ZH = /(?:阶段|第|版本|级别|等级|前|这|近)\s*$/, NUM_START = /^(?:[#№]?\d|v\d)/, OF = /(?:^|\s)(?:\d+|None|All) (?:of (?:the )?)?$/; /* "17 of the top 20", "None of these 4": one count */
  function toksOf(s) {
    const raw = s.match(/[　-鿿＀-￯][，。、；：？！）」』》”]*|[^\s　-鿿＀-￯]+[，。、；：？！）」』》”]*\s*|\s+/g) || [];
    const b = SEG && /[一-鿿]/.test(s) ? wordStarts(s) : null, out = []; let off = 0;
    for (const t of raw) {
      const prev = out[out.length - 1];
      const glue = prev != null && ((b && /^[一-鿿]/.test(t) && /[一-鿿]$/.test(prev) && !b.has(off))
        || (/\d\s*$/.test(prev) && (UNIT.test(t) || UNIT_EN.test(t))) || (UNIT.test(t) && /[万亿千百]$/.test(prev))
        || (/抗$/.test(prev) && /^量/.test(t)) || (/抗量子$/.test(prev) && /^[签的]/.test(t)) || (/^\s+$/.test(t) && LBL_ZH.test(prev)) || ((LBL.test(prev) || LBL_ZH.test(prev)) && NUM_START.test(t)) || (OF.test(prev) && /^(?:of|the|top|these) $/.test(t)) || /[（「『《【“(\[]$/.test(prev));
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
  const setF = (x, s) => fnt(x, s.wt, s.px, s.sp || 0);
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
  /* the lines of a marked text at a width; null when a word is wider than the width */
  function flow(x, src, maxW, sty0) {
    const memo = new Map(), sty = (m) => { if (!memo.has(m)) memo.set(m, sty0(m)); return memo.get(m); };
    const at = (toks, W) => { const ls = []; let cur = [];
      for (const t of toks) { const nx = merge([...cur, ...t]); if (!cur.length || widthOf(x, trimEnd(nx)) <= W) { cur = nx; continue; } ls.push(trimEnd(cur)); cur = merge(t.map((p, i) => i ? p : [p[0].trimStart(), p[1]])); }
      if (cur.length) ls.push(trimEnd(cur)); return ls; };
    const out = []; let open = "";
    for (const para of String(src).split("\n")) {
      const toks = pieces(para, sty, open); open = toks.open; let ls = at(toks, maxW);
      if (ls.some((l) => widthOf(x, l) > maxW + 0.5)) return null;
      if (ls.length > 1) ls = even(x, toks, maxW, ls.length) || ls;
      out.push(...ls);
    }
    return out;
  }
  function drawLines(x, ls, X, Y, lh) {
    ls.forEach((l, i) => { let cx = X; TEXTS.push(l.map((p) => p[0]).join("")); for (const [t, s] of l) { setF(x, s); x.fillStyle = s.fill; x.fillText(t, cx, Y + i * lh); cx += x.measureText(t).width; } });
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
  const DIM = new Map();
  function dim(id, i) {
    if (!i || DIM.has(id)) return; const n = 32, c = document.createElement("canvas"); c.width = c.height = n; const x = c.getContext("2d"); x.drawImage(i, 0, 0, n, n);
    const d = x.getImageData(0, 0, n, n).data; let a = 0, l = 0, r = 0;
    for (let k = 0; k < d.length; k += 4) { a += d[k + 3]; l += d[k + 3] * (0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2]) / 255; const q = k / 4; if (d[k + 3] > 40) r = Math.max(r, Math.abs(q % n - n / 2 + 0.5), Math.abs(Math.floor(q / n) - n / 2 + 0.5)); }
    DIM.set(id, a < 0.75 * 255 * n * n && l / (a || 1) < 0.42 ? Math.max(0.5, (r + 0.5) * 2 / n) : 0); /* how much of the file the mark fills */
  }
  const IC = new Map(); /* the icons this image needs, loaded before it is drawn */
  /* a chain's mark, round or as a rounded square; a chain without an icon shows its ticker, or its first letter when the
     ticker does not fit (a mark like an icon, not a text to read: it is outside the size floor) */
  function mark(x, id, X, Y, s, round, grey) {
    const c = chainOf(id), i = IC.get(id), r = round ? s / 2 : s * 0.26;
    x.save(); rr(x, X, Y, s, s, r); x.clip();
    if (grey && "filter" in x) x.filter = "grayscale(1)";
    if (grey) x.globalAlpha = 0.6;
    if (i && DIM.get(id)) { x.fillStyle = "#e6e3f5"; x.fillRect(X, Y, s, s); const k = s * 0.66 / DIM.get(id); x.drawImage(i, X + (s - k) / 2, Y + (s - k) / 2, k, k); }
    else if (i) x.drawImage(i, X, Y, s, s);
    else {
      x.fillStyle = "#39345c"; x.fillRect(X, Y, s, s); const tk = ((c && (c.ticker || c.name)) || "?").toUpperCase();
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
  /* two lines: at the space nearest the middle, or (Chinese, no space) after two thirds: 暂无公开 / 进展 */
  function split2(t) { const m = t.length / 2; let k = -1; for (let i = 0; i < t.length; i++) if (t[i] === " " && (k < 0 || Math.abs(i - m) < Math.abs(k - m))) k = i; return k < 0 ? [t.slice(0, Math.ceil(t.length * 2 / 3)), t.slice(Math.ceil(t.length * 2 / 3))] : [t.slice(0, k), t.slice(k + 1)]; }
  /* a label centred under a step; one wider than its step gets its letters closer, then (a wide fallback font) a smaller size */
  function label(x, t, cx, Y, maxW, col, px, floor, wt = 700) {
    for (const [p, sp] of [[px, 0], [px, -1], [px, -2], [Math.max(floor, px - 2), -2], [Math.max(floor, px - 4), -2.5]]) { fnt(x, wt, p, sp); if (x.measureText(t).width <= maxW) break; }
    x.fillStyle = col; x.textAlign = "center"; text(x, t, cx, Y); x.textAlign = "left"; if ("letterSpacing" in x) x.letterSpacing = "0px";
  }

  /* ---------- figures: each fills the box B {X, Y, W, H}; its labels are inside the box ---------- */
  /* 0.7.31 (P206): the maker's handle, faint, in the middle of a chart's plot area, two fifths of its width, drawn before the data (the same as on the page's own charts, app.js wmText) */
  function handle(x, X, Y, W, H) { const px = Math.min(W * 0.4 / 7.1, H * 0.5); x.save(); fnt(x, 700, px); x.globalAlpha = 0.085; x.fillStyle = C.ink; x.textAlign = "center"; x.fillText("@balance0014", X + W / 2, Y + H / 2 + px * 0.35); x.restore(); MARKED = true; }
  const FIG = {
    /* the six steps: `at` is the step reached (null: none, all lit), the icon stands on it */
    stairs(x, B, f, tone, fl) { return FIG.steps(x, B, { labels: PQSay.STEPS(), at: f.at, id: f.id, all: f.at == null }, tone, fl); },
    steps(x, B, f, tone, fl) {
      const n = f.labels.length, gap = Math.round(B.W * 0.019), w = (B.W - gap * (n - 1)) / n, lp = B.W > 800 ? 30 : 24;
      /* A13 (0.7.26): a label keeps within its own step (a gap between neighbours). 0.7.25: a stage name too wide for its step even at the smallest size (the pages' names, "No public work") goes on two lines */
      /* A13: when a name does not fit its step even at the smallest size, the names take two rows in turn (each then has its
         neighbours' room), one line each, so no two run into each other */
      const fits = (t) => { fnt(x, 700, Math.max(fl, lp - 4), -2.5); return x.measureText(t).width <= w - 8; };
      const zig = !f.small && n > 3 && !f.labels.every(fits);
      const lines = f.labels.map((t) => { if (zig) return [t]; const sp = / /.test(t); fnt(x, 700, sp ? lp : Math.max(fl, lp - 4), sp ? -1 : -2.5); return x.measureText(t).width > w - 8 && (sp || /[^\x00-\x7f]/.test(t)) ? split2(t) : [t]; }), two = zig || lines.some((l) => l.length > 1);
      const room = zig ? 2 * w + gap - 8 : w - 8;
      const lh = f.small ? lp * 2.5 : two ? lp * 2.8 : lp * 1.75, base = B.Y + B.H - lh;
      const d = f.id ? Math.min(Math.round(w * 0.92), 110) : 0, hi0 = B.H - lh - (d ? d + 24 : 0), lo = hi0 * 0.145;
      /* under a wide figure the steps above the icon may rise past it: no empty band over a chain on a low step */
      const hi = d && B.W > 800 && f.at ? Math.min(B.H - lh, lo + (hi0 - lo) * (n - 1) / f.at) : hi0, hOf = (i) => lo + (hi - lo) * i / (n - 1);
      for (let i = 0; i < n; i++) {
        const X = B.X + i * (w + gap), h = hOf(i), on = i === f.at;
        step(x, X, base - h, w, h, on ? TONE[tone] : f.all || i < f.at ? C.lit : C.dark);
        lines[i].forEach((t, j) => label(x, t, X + w / 2, base + lp * (1.4 + (j + (zig && i % 2 ? 1 : 0)) * 1.1), room, on ? TONE[tone][0] : C.label, lp, fl));
        if (f.small) label(x, f.small[i], X + w / 2, base + lp * 2.5, w - 8, on ? TONE[tone][0] : C.label, lp, fl, 500);
        if (on && f.id) stand(x, f.id, X + w / 2, base - h, d, TONE[tone][0]);
      }
      return true;
    },
    /* several chains on the steps they have reached, or in labelled groups: icons stand in rows on each step */
    cols(x, B, f, tone, fl) {
      const cs = f.cols, n = cs.length, gap = Math.round(B.W * 0.015), w = (B.W - gap * (n - 1)) / n, lp = B.W > 900 && n > 5 && !f.flat ? 28 : 28, base = B.Y + B.H - lp * 1.75;
      const most = Math.max(...cs.map((c) => c.ids.length));
      for (const d of [...(n < 3 ? [150, 130, 120, 110, 100] : []), 92, 84, 74, 64, 56, 50, 44, 38, 34]) {
        const g = Math.round(d * 0.11) + 1, per = Math.max(1, Math.floor((w + g) / (d + g))), rows = Math.ceil(most / per); if (d > 56 && rows > (n < 3 ? 4 : 2) && most > 4) continue;
        if (rows > 1 && n > 2 && [92, 84, 74, 64].some((e) => e < d && most * (e + e * 0.11 + 1) <= w + 8)) continue; /* a little smaller, side by side (with one or two columns the bigger icons in two rows are kept: 10 chains in one column fill the image) */
        const need = (c) => c.ids.length ? Math.ceil(c.ids.length / per) * (d + g) + 8 : 0;
        const room = base - B.Y, lo = Math.max(18, room * 0.07), top = room * (n > 3 ? 0.8 : 0.45);
        /* the steps rise as far as the icons on them leave room */
        let hi = top; cs.forEach((c, i) => { if (i) hi = Math.min(hi, lo + (room - need(c) - lo) * (n - 1) / i); });
        if (room - need(cs[0]) < lo || hi < lo + (n - 1) * 8) continue;
        if (w < d) continue;
        cs.forEach((c, i) => {
          const X = B.X + i * (w + gap), h = n > 1 ? lo + (hi - lo) * i / (n - 1) : lo, yes = c.yes;
          step(x, X, base - h, w, h, yes ? TONE.yes : C.lit);
          label(x, c.l, X + w / 2, base + lp * 1.4, w + gap - 4, yes ? TONE.yes[0] : C.label, lp, fl);
          const k = Math.min(per, c.ids.length);
          c.ids.forEach((id, j) => { const row = Math.floor(j / per), inRow = row === Math.floor((c.ids.length - 1) / per) ? c.ids.length - row * per : k;
            mark(x, id, X + w / 2 - (inRow * (d + g) - g) / 2 + (j % per) * (d + g), base - h - 12 - d - row * (d + g), d, true); });
        });
        return true;
      }
      return false;
    },
    /* the chains as tiles; `on`: the ones that can are lit, the others grey. More than fit: three dots for the rest */
    grid(x, B, f, tone) {
      const all = f.ids, total = f.all || all.length; if (!all.length) return FIG.logo(x, B, {}, tone);
      let best = null;
      for (let c = 1; c <= 12; c++) { const n = total, r = Math.ceil(n / c), g = 13, w = (B.W - g * (c - 1)) / c, h = (B.H - g * (r - 1)) / r, s = Math.min(w, h * 1.12, 190); if (!best || s > best.s + 0.5) best = { s, c, r }; }
      let { s, c, r } = best, n = total;
      if (n === 2 && B.W < 700) { c = 1; r = 2; s = Math.min(B.W, (B.H - 13) / 2 * 1.12, 240); } /* two: one above the other, large */
      if (s < 74 && B.W < 700) { c = 4; r = 5; s = Math.min((B.W - 39) / 4, (B.H - 52) / 5 * 1.12); n = Math.min(total, 20); }
      n = Math.min(n, all.length < total ? all.length : total);
      if (total > n) all.splice(0, all.length, ...PQSay.shownIds(all, n - 1), ...all.slice(n - 1)); /* the featured chains stay among the tiles shown (say.js FEATURED_NATIVE) */
      const g = 13, w = s, h = s / 1.12, gw = c * w + (c - 1) * g, rows = Math.ceil(n / c), gh = rows * h + (rows - 1) * g, X0 = B.X + (B.W - gw) / (gw > B.W * 0.8 && B.W < 700 ? 1 : 2), Y0 = B.Y + (B.H - gh) / 2, on = f.on && new Set(f.on);
      for (let i = 0; i < n; i++) {
        const X = X0 + (i % c) * (w + g), Y = Y0 + Math.floor(i / c) * (h + g), lit = !on || on.has(all[i]), rest = i === n - 1 && total > n;
        if (on && lit) { x.fillStyle = TONE.yes[0]; rr(x, X - 4, Y - 4, w + 8, h + 8, w * 0.19 + 4); x.fill(); }
        x.fillStyle = on && lit ? C.tileOn : C.tile; rr(x, X, Y, w, h, w * 0.19); x.fill();
        if (rest) { x.fillStyle = C.foot; for (const k of [-1, 0, 1]) { x.beginPath(); x.arc(X + w / 2 + k * w * 0.17, Y + h / 2, w * 0.05, 0, 7); x.fill(); } continue; }
        const d = h * 0.72; mark(x, all[i], X + (w - d) / 2, Y + (h - d) / 2, d, true, !lit);
      }
      return true;
    },
    /* 0.7.16: the ecosystem map. Every blockchain as its logo with its ticker under it, in titled boxes (f.boxes: [{k, l, ids, pre}],
       the title with the count of the box). Tickers are never smaller than the card's smallest text size; logos and cells are as
       large as everything fits at that. A card that cannot hold every chain at a legible size shows the first of each box (market
       cap order) and ends the box with "+N" (the biggest boxes give up chains first). `pre` ids (main network not live) have a
       dashed ring, explained by f.legend. Boxes sit in rows ("shelves") of whole boxes in a fixed order; the split into rows that
       needs the least height is used */
    eco(x, B, f, tone, fl) {
      const boxes = f.boxes.filter((b) => b.ids.length), G = 12, PX = 12, U = 12; let tp = fl + 2; /* the titles' size: the smallest text size plus 2 px, the smallest only as a last resort */
      const pre = new Set(boxes.flatMap((b) => b.pre || [])), anyPre = boxes.some((b) => b.ids.some((id) => pre.has(id)));
      const cwC = new Map(), cw = (t, px, wt) => { const k = `${t}|${px}|${wt}`; if (cwC.has(k)) return cwC.get(k); x.font = `${wt} ${px}px ${FONT}`; if ("letterSpacing" in x) x.letterSpacing = "0px"; const w = x.measureText(t).width; cwC.set(k, w); return w; };
      /* two chains with one ticker (QTC) would read as one project: those two show a short name instead, at every size */
      const tk0 = (id) => { const c = chainOf(id); return ((c && (c.ticker || c.name)) || "?").toUpperCase().split(" ")[0]; };
      const seenTk = new Map(); boxes.forEach((b) => b.ids.forEach((id) => seenTk.set(tk0(id), (seenTk.get(tk0(id)) || 0) + 1)));
      const tick = (id) => { const t = tk0(id); if (seenTk.get(t) < 2) return t; const c = chainOf(id), n = ((c && c.name) || t).trim(); return n.slice(0, 9); };
      const titlesAt = () => boxes.map((b) => cw(b.l, tp, 700) + 14 + cw(String(b.ids.length), tp, 700) + PX * 2);
      /* one layout at a ticker size, a logo size and the chains each box shows */
      function layout(px, d, cut, H) {
        const titles = titlesAt(), D = d + 8, ch = D + 3 + Math.round(px * 1.2) + 2, tH = Math.round(tp * 1.35) + 4, gx = 6;
        const bs = boxes.map((b, i) => { const n = b.ids.length, shown = cut[i] ? PQSay.shownIds(b.ids, n - cut[i]) : b.ids.slice(), cells = shown.map((id) => ({ id, w: Math.max(D, cw(tick(id), px, 700)) + gx })); if (cut[i]) cells.push({ plus: cut[i], w: Math.max(D, cw(`+${cut[i]}`, px, 700)) + gx });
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
      for (let p = fl + 6; p >= fl + 2; p -= 2) for (let k = 2.5; k >= 1.3; k -= 0.1) tiers.push([p, Math.round(p * k)]); /* tickers: the smallest text size of the card plus 2 px, the smallest legible on a phone's feed */
      /* tickers larger than the floor only while the logo stays about twice their height */
      let L2 = null, cut = boxes.map(() => 0);
      for (const [p, d] of tiers) { L2 = layout(p, d, cut, H); if (L2) break; }
      /* too much for the smallest legible tier: leave chains out, from the biggest box, down to a chain or two in each (and, for a
         card too small or a font too wide for that, tickers at the card's smallest size, no smaller) */
      for (const [p, d, least] of [[tiers[tiers.length - 1][0], tiers[tiers.length - 1][1], 2], [fl, Math.round(fl * 1.2), 1]]) {
        if (L2) break; cut = boxes.map(() => 0); tp = least === 1 ? fl : tp;
        for (let g = 0; g < 300 && !L2; g++) { let bi = 0; boxes.forEach((b, i) => { const v = b.ids.length - cut[i]; if (v >= boxes[bi].ids.length - cut[bi]) bi = i; }); if (boxes[bi].ids.length - cut[bi] <= least) break; cut[bi] = cut[bi] ? cut[bi] + 1 : 2; L2 = layout(p, d, cut, H); } }
      if (!L2) return false;
      /* chains were left out: give chains back, to the box with the smallest share shown, for as long as everything still fits */
      if (cut.some((c) => c)) { const [p, d] = [L2.px, L2.D - 8];
        for (let g = 0; g < 200; g++) { let done = true;
          const order = boxes.map((b, i) => i).filter((i) => cut[i]).sort((i, j) => (boxes[i].ids.length - cut[i]) / boxes[i].ids.length - (boxes[j].ids.length - cut[j]) / boxes[j].ids.length);
          for (const i of order) { const was = cut[i]; cut[i] = was === 2 ? 0 : was - 1; const t = layout(p, d, cut, H); if (t) { L2 = t; done = false; break; } cut[i] = was; }
          if (done) break; } }
      ECO = { px: L2.px, logo: L2.D - 8, key: L2.ring, boxes: boxes.map((b, i) => ({ k: b.k, n: b.ids.length, shown: b.ids.length - cut[i], plus: cut[i] })), ticks: boxes.flatMap((b, i) => b.ids.slice(0, b.ids.length - cut[i]).map((id) => [id, tick(id)])) };
      const extra = Math.max(0, H - (L2.ring ? KEY : 0) - L2.h), stretch = Math.min(extra / L2.sh.length, L2.ch * 0.6);
      let Y = B.Y + Math.max(0, (extra - stretch * L2.sh.length) / 2);
      for (const s of L2.sh) {
        const sh = s.h + stretch; let X = B.X;
        s.list.forEach((b, j) => {
          const bx = boxes[b.i], w = s.w[j], acc = b.i < 2 ? TONE.yes[0] : TONE.no[0], grey = bx.k === "none";
          x.fillStyle = C.tile; rr(x, X, Y, w, sh, 14); x.fill(); x.strokeStyle = acc; x.globalAlpha = 0.5; x.lineWidth = 2; rr(x, X + 1, Y + 1, w - 2, sh - 2, 13); x.stroke(); x.globalAlpha = 1;
          fnt(x, 700, tp); x.fillStyle = C.ink; x.textAlign = "left"; const ty = Y + L2.tH * 0.72 + 4; text(x, bx.l, X + PX, ty);
          x.fillStyle = acc; text(x, String(bx.ids.length), X + PX + x.measureText(bx.l).width + 14, ty);
          const inner = w - PX * 2, rowH = L2.ch + (stretch ? stretch * 0.9 / s.rows : 0); let cx = 0, cy = Y + L2.tH + 2;
          for (const c of b.cells) {
            if (cx && cx + c.w > inner + L2.gx) { cx = 0; cy += rowH; }
            const mx = X + PX + cx + (c.w - L2.gx) / 2;
            if (c.plus) { fnt(x, 700, L2.px); x.fillStyle = C.foot; x.textAlign = "center"; x.fillText(`+${c.plus}`, mx, cy + L2.D / 2 + L2.px * 0.35); TEXTS.push(`+${c.plus}`); }
            else {
              mark(x, c.id, mx - L2.D / 2 + 4, cy + 4, L2.D - 8, true, grey);
              if (pre.has(c.id)) { x.save(); x.setLineDash([5, 4]); x.lineWidth = 3; x.strokeStyle = TONE.no[0]; x.beginPath(); x.arc(mx, cy + L2.D / 2, L2.D / 2 - 0.5, 0, 7); x.stroke(); x.restore(); }
              fnt(x, 700, L2.px); x.fillStyle = grey ? C.label : C.ink2; x.textAlign = "center"; x.fillText(tick(c.id), mx, cy + L2.D + 6 + L2.px * 0.9);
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
      const v = f.v, n = v.length, COL = ["#8d7cf0", "#4ec9e0", "#7c78a0"], px = fl;
      if (n < 2) return true;
      const tot = v.map((r) => r[0] + r[1] + r[2]), mx = Math.max(...tot, 1), raw = mx / 3, p10 = Math.pow(10, Math.floor(Math.log10(raw)));
      const stp = [1, 2, 5, 10].map((m) => m * p10).find((q) => q >= raw), top = Math.ceil(mx / stp) * stp, ticks = [];
      for (let t = 0; t <= top + 1e-9; t += stp) ticks.push(t);
      const lab = (t) => t >= 1000 ? `${+(t / 1000).toFixed(1)}k` : String(t);
      fnt(x, 500, px); const ml = Math.max(...ticks.map((t) => x.measureText(lab(t)).width)) + 14;
      /* the key, over the top left */
      let kx = B.X; const sw = Math.round(px * 0.8);
      f.key.forEach((k, i) => { x.fillStyle = COL[i]; rr(x, kx, B.Y + px * 0.84 - sw, sw, sw, 4); x.fill(); kx += sw + 10; fnt(x, 500, px); x.fillStyle = C.ink2; text(x, k, kx, B.Y + px * 0.84); kx += x.measureText(k).width + 30; });
      const Y0 = B.Y + px * 1.7, Y1 = B.Y + B.H - px * 1.5, X0 = B.X + ml, X1 = B.X + B.W - 4, xs = (i) => X0 + i / (n - 1) * (X1 - X0), ys = (q) => Y1 - q / top * (Y1 - Y0);
      x.lineWidth = 1; x.strokeStyle = "#2a2740"; fnt(x, 500, px); x.fillStyle = C.label;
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
      const v = f.v, n = v.length, gap = Math.round(B.W * 0.014), w = (B.W - gap * (n - 1)) / n, lp = 28, base = B.Y + B.H - lp * 1.75, H = base - B.Y, m = v[n - 1][1]; handle(x, B.X, B.Y, B.W, H);
      v.forEach(([y, k], i) => { const h = Math.max(16, k / m * H), X = B.X + i * (w + gap), on = i === n - 1; step(x, X, base - h, w, h, on ? TONE[tone] : C.lit); label(x, String(y), X + w / 2, base + lp * 1.4, w + gap - 4, on ? TONE[tone][0] : C.label, lp, fl); });
      return true;
    },
    /* our mark, large; a sign in a circle stands on it where the page asks or offers something */
    logo(x, B, f, tone) {
      const n = LOGO.length, gap = B.W * 0.03, w = (B.W - gap * (n - 1)) / n, d = f.g ? Math.round(w * 1.5) : 0, H = Math.min(B.H, B.W * 0.82), at = 3;
      LOGO.forEach(([col, k], i) => { const h = k / 26 * H, X = B.X + i * (w + gap); x.fillStyle = col; rr(x, X, B.Y + B.H - h, w, h, 12, 4); x.fill(); });
      if (d) { const cx = B.X + at * (w + gap) + w / 2 - (w + gap) * 1.5, cy = B.Y + B.H - LOGO[2][1] / 26 * H - 30 - d / 2; x.fillStyle = TONE[tone][0]; x.beginPath(); x.arc(cx, cy, d / 2, 0, 7); x.fill();
        x.fillStyle = C.bg; x.strokeStyle = C.bg; x.lineWidth = d * 0.09; x.lineCap = "round"; x.lineJoin = "round"; const u = d * 0.2;
        if (f.g === "+") { x.beginPath(); x.moveTo(cx - u, cy); x.lineTo(cx + u, cy); x.moveTo(cx, cy - u); x.lineTo(cx, cy + u); x.stroke(); }
        else if (f.g === "↓") { x.beginPath(); x.moveTo(cx, cy - u * 1.2); x.lineTo(cx, cy + u * 1.1); x.moveTo(cx - u * 0.9, cy + u * 0.25); x.lineTo(cx, cy + u * 1.15); x.lineTo(cx + u * 0.9, cy + u * 0.25); x.stroke(); }
        else { fnt(x, 700, Math.round(d * 0.62)); x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(f.g, cx, cy + d * 0.03); x.textAlign = "left"; x.textBaseline = "alphabetic"; } }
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
      const COL = { "lattice-based": "#6ea8ff", "hash-based": "#ffb066", multivariate: "#54e0a0", classical: "#a19db8" };
      const ticks = (lo, hi) => { const a = Math.ceil(lo), b = Math.floor(hi), o = []; for (let e = a; e <= b; e++) o.push(10 ** e); return o; };
      const lab = (v) => v >= 1e6 ? (v / 1e6) + "M" : v >= 1e3 ? (v / 1e3) + "k" : String(v);
      x.lineWidth = 1; x.strokeStyle = "rgba(255,255,255,0.12)";
      for (const v of ticks(xmin, xmax)) { const px = X(v); x.beginPath(); x.moveTo(px, B.Y + Ty); x.lineTo(px, B.Y + Ty + PH); x.stroke(); }
      for (const v of ticks(ymin, ymax)) { const py = Y(v); x.beginPath(); x.moveTo(B.X + Lx, py); x.lineTo(B.X + Lx + PW, py); x.stroke(); }
      x.strokeStyle = "rgba(255,255,255,0.38)"; x.lineWidth = 1.5;
      x.beginPath(); x.moveTo(B.X + Lx, B.Y + Ty); x.lineTo(B.X + Lx, B.Y + Ty + PH); x.lineTo(B.X + Lx + PW, B.Y + Ty + PH); x.stroke();
      x.lineWidth = 1.25;
      for (const v of ticks(xmin, xmax)) { const px = X(v); x.beginPath(); x.moveTo(px, B.Y + Ty + PH); x.lineTo(px, B.Y + Ty + PH + 6); x.stroke(); }
      for (const v of ticks(ymin, ymax)) { const py = Y(v); x.beginPath(); x.moveTo(B.X + Lx - 6, py); x.lineTo(B.X + Lx, py); x.stroke(); }
      fnt(x, 500, Math.max(fl, 24)); x.fillStyle = "#cbd5e1"; x.textAlign = "center";
      for (const v of ticks(xmin, xmax)) text(x, lab(v), X(v), B.Y + Ty + PH + 26);
      x.textAlign = "right";
      for (const v of ticks(ymin, ymax)) text(x, lab(v), B.X + Lx - 10, Y(v) + 7);
      x.textAlign = "left";
      fnt(x, 600, Math.max(fl, 24)); x.fillStyle = C.ink; x.textAlign = "center";
      text(x, zh() ? "公钥（字节）" : "Public key (bytes)", B.X + Lx + PW / 2, B.Y + B.H - 4);
      x.save(); x.translate(B.X + 18, B.Y + Ty + PH / 2); x.rotate(-Math.PI / 2); text(x, zh() ? "签名（字节）" : "Signature (bytes)", 0, 0); x.restore();
      x.textAlign = "left";
      handle(x, B.X + Lx, B.Y + Ty, PW, PH);
      for (const p of pts) {
        const r = 9 + Math.sqrt(p.n || 0) * 1.4;
        const col = COL[p.fam] || COL.classical;
        x.beginPath(); x.arc(X(p.pk), Y(p.sig), r, 0, 2 * Math.PI);
        x.fillStyle = p.n ? col : C.bg; x.fill();
        x.strokeStyle = p.n ? C.bg : col; x.lineWidth = 2; x.stroke();
      }
      return true;
    },
    bubble(x, B, f, tone, fl) {
      const ids = [...(f.ids || [])];
      if (ids.includes("raqcoin")) { ids.splice(ids.indexOf("raqcoin"), 1); ids.unshift("raqcoin"); }
      return FIG.grid(x, B, { ids, all: ids.length }, tone);
    },
  };
  const WIDE = { cols: 1, bars: 1, years: 1, lines: 1, eco: 1, scatter: 1, bubble: 1 };

  /* ---------- the card ---------- */
  function logoMark(x, X, Y, s) { LOGO.forEach(([c, h], i) => { x.fillStyle = c; rr(x, X + (1 + i * 5.2) / 32 * s, Y + (29 - h) / 32 * s, 4.4 / 32 * s, h / 32 * s, 1.5, 0.5); x.fill(); }); }
  /* the footer, one line: the logo mark and the page's address. An address too long for the line even with smaller, closer
     letters gives the list it belongs to, else the site: always a page that opens */
  function foot(x, W, H, pad, path) {
    const root = D.public_root.replace(/^https?:\/\//, "") + (zh() ? "zh/" : ""), up = /^(compare|designers|view|changes)\//.exec(path || ""), fl = floorOf(W);
    const s = 44, X = pad + s + 16, y = H - 47; logoMark(x, pad, H - 80, s); x.fillStyle = C.foot;
    for (const a of [root + (path || ""), up && root + up[0], root].filter(Boolean)) for (const [px, sp] of [[27, 0], [26, 0], [24, 0], [24, -1], [fl, 0], [fl, -1], [fl, -1.6]]) {
      fnt(x, 500, px, sp); if (x.measureText(a).width > W - X - pad) continue;
      TEXTS.push(a); FOOT = { text: a, lines: 1 }; x.fillText(a, X, y); if ("letterSpacing" in x) x.letterSpacing = "0px"; return;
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
      const inset = 30, width = CW - inset * 2, maxHeight = H - 287;
      let lead = [], px = 44, lh = 0;
      for (const size of [44, 40, 36, 32, 28, fl]) {
        fnt(x, 700, size);
        const lines = wrap(x, scrub(event), width);
        const lineHeight = Math.round(size * 1.3);
        if (lines.length && lines.length * lineHeight <= maxHeight) { lead = lines; px = size; lh = lineHeight; break; }
      }
      if (!lead.length) { lead = [en ? "Read the latest milestone and its source" : "查看最近一条进展与出处"]; px = 36; lh = 47; }
      const top = 142, bottom = H - (R.rows.length > 1 ? 130 : 108);
      x.fillStyle = C.tile; rr(x, pad, top, CW, bottom - top, 12); x.fill();
      const start = top + Math.max(48, (bottom - top - lead.length * lh) / 2);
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
    const COL = { "lattice-based": "#6ea8ff", "hash-based": "#ffb066", multivariate: "#54e0a0", classical: "#a19db8" };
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
    for (const k of Object.keys(COL)) { x.fillStyle = COL[k]; x.beginPath(); x.arc(lx + 7, y + 10, 7, 0, 7); x.fill(); x.fillStyle = C.ink2; text(x, FAM[k], lx + 18, y + 16); lx += 18 + x.measureText(FAM[k]).width + 22; }
    y += 30;
    const bottom = H - (sq ? 110 : 96), want = Math.round(H * 0.54), top = Math.max(y + 6, Math.round(H * 0.27));
    const figH = Math.min(bottom - top, Math.max(want, bottom - top));
    FIG.scatter(x, { X: pad, Y: bottom - figH, W: CW, H: figH }, o.fig, o.tone, fl);
  }
  function card(x, W, H, job) {
    if (job.rows) return rowsCard(x, W, H, job);
    const o = PQSay.of(job.f); if (o.fig && o.fig.k === "scatter") return scatterCard(x, W, H, job, o);
    const tone = o.tone, en = !zh(), sq = H >= W, pad = sq ? 64 : 60, CW = W - pad * 2, fl = floorOf(W), eco = o.fig.k === "eco", bottom = H - (eco ? (sq ? 104 : 94) : sq ? 118 : 104);
    x.fillStyle = C.bg; x.fillRect(0, 0, W, H);
    foot(x, W, H, pad, job.path);
    let top = sq ? 72 : 52;
    /* the maker's name, small, above the card's own words: never on the footer line */
    let byRoom = 0; /* the ecosystem map keeps its name in the top right corner, beside the headline, to leave the room to the chains */
    if (job.by) { fnt(x, 500, 26); x.fillStyle = C.foot; x.textAlign = "right"; x.fillText(job.by, W - pad, top + 12); x.textAlign = "left"; if (eco && x.measureText(job.by).width + 30 < CW * 0.3) byRoom = x.measureText(job.by).width + 30; else if (!o.who) top += 44; }
    let fig = o.fig, wide = WIDE[fig.k];
    const col = o.warn ? TONE.no[0] : TONE[tone][0];
    const hs = (m, px) => ({ wt: en ? 700 : 900, px, sp: en ? -px * 0.025 : 0, fill: m === "[" ? col : C.ink, keep: m === "[" });
    const ss = (m, px) => m === "{" ? { wt: 700, px: Math.round(px * 1.36), sp: 0, fill: TONE[tone][0] } : { wt: 500, px, sp: 0, fill: m === "*" ? C.bold : C.ink2 };
    const lhH = en ? 1.1 : 1.24, lhS = 1.46;
    const build = () => {
      const sideW = sq || wide ? 0 : fig.k === "grid" ? 407 : fig.k === "steps" ? 440 : fig.k === "logo" ? 400 : 530, TW = sideW ? CW - sideW - (fig.k === "grid" ? 30 : 26) : CW - byRoom;
      const region = eco ? (bottom - top) * (sq ? 0.2 : 0.3) : wide ? (bottom - top) * (sq ? 0.5 : fig.k === "cols" ? 0.47 : 0.5) : sq ? (bottom - top) * 0.52 : bottom - top;
      const whoH = o.who ? 110 : 0, bigT = o.big && fitText(x, o.big, sideW ? CW : TW, sizesFrom(sq ? 120 : 104, 40, 4), 1.1, sq ? 2 : 1, 280, (m, px) => ({ wt: 700, px, sp: -px * 0.03, fill: C.ink }));
      if (o.big && !bigT) CUTS.push(o.big);
      const bigH = bigT ? bigT.h + 18 : 0, subs = o.sub ? [].concat(o.sub) : [];
      const maxH = o.big ? (sq ? 64 : 46) : eco ? (sq ? 56 : 48) : sq ? (en ? 104 : 108) : wide ? (en ? 72 : 76) : en ? 78 : 78;
      const minH = o.big ? 34 : 40;
      /* the headline as large as it goes with the supporting line at a readable size under it */
      let best = null;
      const own = o.h.split("\n").length, most = o.big ? 4 : eco ? (sq ? 3 : 2) : wide ? (sq ? 4 : 2) : sq ? 4 : 5;
      for (const sub of subs.length ? subs : [""]) {
        /* first as the headline is written, line for line, if that can be large enough; else wrapped */
        for (const [n, px] of [...(own > 1 ? sizesFrom(maxH, Math.min(maxH, o.big ? 34 : own === 2 && !en ? 62 : 50), 2).map((p) => [own, p]) : []), ...sizesFrom(maxH, minH, 2).map((p) => [most, p])]) {
          const h = fitText(x, o.h, TW, [px], lhH, n, region, hs); if (!h) continue;
          const left = region - whoH - bigH - h.h - (sub ? 22 : 0); if (left < 0) continue;
          const S = sub && fitText(x, sub, TW, sizesFrom(sq ? 44 : 36, sq ? 36 : 32, 2), lhS, 5, left, ss);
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
    const few = fig.k === "cols" && fig.cols.length < 3, figH = stacked ? (eco ? spare : Math.min(spare, sq ? (few ? 480 : 620) : 400)) : 0; if (stacked) Y = top + Math.max(0, (spare - figH) / (few ? 2 : 3));
    if (o.who) {
      const c = chainOf(o.who), nm2 = (job.f.c ? job.f.c.n : c.name); mark(x, o.who, pad, Y, 76, false); let px = 46;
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
    const B = stacked ? { X: pad, Y: bottom - figH, W: CW, H: figH } : fig.k === "grid" ? { X: W - pad - sideW, Y: job.by ? 106 : 66, W: sideW, H: bottom - (job.by ? 106 : 66) } : fig.k === "logo" ? { X: W - pad - sideW, Y: 110, W: sideW, H: bottom - 110 - 40 } : { X: W - pad - sideW, Y: o.big ? 200 : job.by ? 96 : 64, W: sideW, H: bottom - (o.big ? 200 : job.by ? 96 : 64) };
    if (sq && fig.k === "logo") { const w = Math.min(CW, B.H * 1.22); B.W = Math.min(w, 640); B.X = W - pad - B.W; }
    if (!FIG[fig.k](x, B, fig, tone, fl)) FIG.grid(x, B, { ids: [...new Set(fig.cols.flatMap((c) => c.ids))] }, tone);
  }

  /* the tallest empty band between the first and the last thing drawn, as a share of the height (专页 12-10; the browser tests
     keep it under a limit for every image) */
  function band(x, W, H) {
    const d = x.getImageData(0, 0, W, H).data, b = [13, 12, 21]; let first = -1, run = 0, max = 0;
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
  const idsOf = (o) => [o.who, o.fig.id, ...(o.fig.ids || []), ...(o.fig.cols || []).flatMap((c) => c.ids), ...(o.fig.boxes || []).flatMap((b) => b.ids), ...(o.fig.pts || []).flatMap((p) => p.ids || [])].filter(Boolean);
  /* draw one image: job {f: facts for PQSay, size: og|x|tg, path: the page's address after the site's root, by}; returns the canvas */
  async function draw(job, canvas) {
    const until = Date.now() + api.fontWait; /* the fonts, the slices that arrive late and every redraw together wait this long, no longer */
    const ids = job.rows ? [job.rows.chain] : idsOf(PQSay.of(job.f));
    /* the icons are fetched together, before drawing: drawn one by one they were fetched one by one (20 chains took 4 s) */
    await Promise.all([fonts(), ...ids.map(chainOf).filter(iconSrc).map((c) => img(iconSrc(c)).then((i) => { IC.set(c.id, i); dim(c.id, i); }))]);
    const [W, H] = SIZES[job.size] || SIZES.og, cv = canvas || document.createElement("canvas");
    /* the web fonts come in slices by character range (Noto Sans SC in about a hundred), and a slice loads only when a
       character from it is first drawn: until then the canvas draws that character in a fallback font (12-10: 14 of 788
       link-preview cards came out different between two identical builds). So when drawing started a font load, wait for it
       and draw again: the same card is then the same pixels every time */
    const loaded = () => [...document.fonts].filter((f) => f.status === "loaded").length;
    let x;
    for (let pass = 0; pass < 4; pass++) {
      const had = loaded(); MIN = Infinity; CUTS = []; TEXTS = []; FOOT = null; ECO = null; MARKED = false;
      cv.width = W; cv.height = H; x = cv.getContext("2d"); x.textBaseline = "alphabetic"; x.textAlign = "left";
      card(x, W, H, job);
      await within(document.fonts.ready, Math.max(0, until - Date.now()));
      if (loaded() === had || Date.now() >= until) break;
    }
    /* no text of ours names our own stages or says "safe" (say.js, JARGON), and none is under the smallest size */
    const bad = TEXTS.filter((t) => t !== (FOOT && FOOT.text) && PQSay.JARGON.test(t)).map((t) => `site wording: ${t}`);
    if (MIN < floorOf(W)) bad.push(`text at ${MIN}px, under ${floorOf(W)}px`);
    const empty = band(x, W, H);
    Object.assign(api, { minFont: MIN, floor: floorOf(W), cuts: [...CUTS, ...bad], band: empty, texts: TEXTS, foot: FOOT, eco: ECO, handle: MARKED });
    return cv;
  }
  const api = window.PQCards = { fontWait: 3000, minFont: 0, floor: 24, cuts: [], band: 0, texts: [], foot: null, draw, SIZES, colors: { ...C, TONE }, wrapAt: (t, maxW, px = 22) => { const c = document.createElement("canvas").getContext("2d"); c.font = `500 ${px}px ${FONT}`; return wrap(c, t, maxW); },
    /* for scripts/og_cards.py: one job in, a PNG data URL out */
    png: async (job) => (await draw(job)).toDataURL("image/png") };
})();
