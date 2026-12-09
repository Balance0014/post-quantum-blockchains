/* Post-Quantum Blockchains · the image maker (0.7.5). Draws every share image on a canvas from the page's own data:
   the link-preview card of each page, chain, filtered view and comparison (1200 x 630, drawn once per deploy by
   scripts/og_cards.py in headless Chrome), and the images a reader makes on /make/ (X portrait 1080 x 1350, Telegram
   square 1080 x 1080). One drawer for both, so a preview card and a made image always say what the site says.

   Loaded only on /make/ (app.js adds it when the page opens), never on other pages. It uses app.js's own words and
   helpers (L, T, name, stageName, ssText, fmtDate, host), so a line on an image is the line on the page.
   Neutral by rule: only our stages 0-5 and their names; inside a stage, chains go by market cap (stated on the image);
   no scores, stars, "best" or advice. */
"use strict";
(function () {
  const SIZES = { og: [1200, 630], x: [1080, 1350], tg: [1080, 1080] };
  const C = { bg: "#0f0e18", panel: "#17161f", line: "#292934", ink: "#eeeef5", ink2: "#bdbccc", ink3: "#9796a6", acc: "#b0a8fc", acc2: "#c3bdff",
    yes: "#7fd6a4", no: "#f0a58c", mid: "#e6c87a" };
  const SBG = ["#3d4045", "#535075", "#6b61a9", "#8f84dd", "#b4adf4", "#dcd9fe"], SFG = ["#eeecf6", "#eeecf6", "#eeecf6", "#0f0e18", "#0f0e18", "#0f0e18"];
  const SANS = 'Inter, "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
  const HEAD = '"Space Grotesk", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
  const MONO = '"JetBrains Mono", "Noto Sans SC", "PingFang SC", monospace';
  const zh = () => lang === "zh";
  /* the words that are the image's own (labels, hooks); every fact comes from the chain's record as the page shows it */
  const W = {
    en: {
      brand: "POST-QUANTUM BLOCKCHAINS", checked: (d) => `Checked ${d}`, ver: (v) => `data v${v}`, by: (n) => `made by ${n}`, lic: "CC BY 4.0",
      src: "Source: Post-Quantum Blockchains", fix: "Missing or misplaced? Send the source:", order: "Inside a stage: by market cap",
      every: "Every line links to its source on the chain page", page: "Chain page",
      s01: "Stage", s02: "Can holders use it today?", s03: "Signature scheme and standard", s04: "Still exposed", s05: "Next to watch", s06: "Government deadline",
      up: "moved up a stage in the last 30 days", none_row: "none",
      top20: (k, names, me) => `Among the 20 largest chains by market cap, ${k} can use post-quantum signatures today${names ? ` (${names})` : ""}${me}`,
      top20_me: (n, yes) => ` · ${n}: ${yes ? "yes" : "no"}`,
      hook_low: (n) => `What would move ${n} up a stage?`, hook_4: "Who can switch today, and how?", hook_5: "See where its evidence stops, line by line",
      hook_expo: "Which address types are exposed? Check yours",
      t_use: (k, n) => k === 0 ? `None of these ${n} chains lets holders use post-quantum signatures today` : `${k} of these ${n} chains ${k === 1 ? "lets" : "let"} holders use post-quantum signatures today`,
      t_top: (k) => k === 0 ? "None of the 20 largest chains lets holders use post-quantum signatures today" : `Only ${k} of the 20 largest chains ${k === 1 ? "lets" : "let"} holders use post-quantum signatures today`,
      t_native: (n) => `${n} chains were built post-quantum from the first block`,
      sub: (u, z, n) => [u ? `${u} moved up a stage in the last 30 days ▲` : "", z ? `${z} of ${n} show no public work` : ""].filter(Boolean).join(" · "),
      hook_list: (n) => `Your coin not here? All ${n} chains, each stage with its source`,
      cmp_t: (names) => `${names}: where each stands on post-quantum signatures`, cmp_hook: "Whose next step is closest? Sources for every cell",
      c_stage: "Stage", c_use: "Use today", c_scheme: "Scheme · standard", c_exp: "Still exposed", c_next: "Next to watch", c_dl: "Deadline",
      since: (d) => `since ${d}`, num_top: "of the 20 largest chains: post-quantum signatures on mainnet today", num_view: (n) => `of ${n} chains tracked`, hook_view: "Which ones, and the source behind each stage",
    },
    zh: {
      brand: "抗量子区块链进度表", checked: (d) => `核对于 ${d}`, ver: (v) => `数据版本 v${v}`, by: (n) => `制图 ${n}`, lic: "CC BY 4.0",
      src: "数据来源：抗量子区块链进度表", fix: "漏了或放错了？带出处告诉我们：", order: "同一阶段内按市值排序",
      every: "每一行在链页上都链到出处", page: "链页",
      s01: "阶段", s02: "持币人今天能用吗？", s03: "签名方案和标准", s04: "还暴露什么", s05: "下一步看什么", s06: "政府期限",
      up: "近 30 天升了一个阶段", none_row: "暂无",
      top20: (k, names, me) => `市值最大的 20 条链里，今天能用抗量子签名的有 ${k} 条${names ? `（${names}）` : ""}${me}`,
      top20_me: (n, yes) => ` · ${n}：${yes ? "能" : "不能"}`,
      hook_low: (n) => `${n} 要怎样才能升一个阶段？`, hook_4: "今天谁能换、怎么换？", hook_5: "证据到哪一步为止，逐条看",
      hook_expo: "哪些地址类型已经暴露？查你的",
      t_use: (k, n) => k === 0 ? `这 ${n} 条链里，今天还没有一条能用抗量子签名` : `这 ${n} 条链里，今天能用抗量子签名的有 ${k} 条`,
      t_top: (k) => k === 0 ? "市值最大的 20 条链，今天还没有一条能用抗量子签名" : `市值最大的 20 条链里，只有 ${k} 条今天能用抗量子签名`,
      t_native: (n) => `${n} 条链从第一个区块起就是抗量子的`,
      sub: (u, z, n) => [u ? `近 30 天 ${u} 条升了阶段 ▲` : "", z ? `${n} 条里 ${z} 条暂无公开进展` : ""].filter(Boolean).join(" · "),
      hook_list: (n) => `你的币不在图上？${n} 条链，每个阶段都有出处`,
      cmp_t: (names) => `${names}：抗量子签名各走到哪一步`, cmp_hook: "谁的下一步最近？每一格都有出处",
      c_stage: "阶段", c_use: "今天能用", c_scheme: "方案 · 标准", c_exp: "还暴露什么", c_next: "下一步看什么", c_dl: "期限",
      since: (d) => `${d} 起`, num_top: "市值最大的 20 条链里，主网今天能用抗量子签名的", num_view: (n) => `收录的 ${n} 条链里`, hook_view: "是哪几条？每个阶段背后的出处",
    },
  };
  const w = (k) => W[zh() ? "zh" : "en"][k];
  const SITE = () => D.public_root.replace(/^https?:\/\//, "") + (zh() ? "zh/" : "");
  const pageAddr = (p) => SITE() + p;

  /* ---------- facts per chain, the way its page says them ---------- */
  const byId = () => { if (!byId.m) byId.m = new Map(D.chains.map((c) => [c.id, c])); return byId.m; };
  const chainOf = (id) => byId().get(id);
  const canUse = (c) => c.stage >= 4;
  /* the facts come from app.js (FACT), the same lines the comparison page and the chain page show */
  const lead = FACT.lead, scheme = FACT.scheme, nextStep = FACT.next, deadline = FACT.deadline;
  const exposed = (c) => { const e = FACT.exposed(c); return { big: e.big, text: e.text, src: e.srcL || "" }; };
  const byCap = (a, b) => (a.rank == null) - (b.rank == null) || (a.rank || 0) - (b.rank || 0) || name(a).localeCompare(name(b));
  const upRecent = (c) => !!(c.card && c.card.up30);
  const hookOf = (c) => c.card && c.card.expo ? w("hook_expo") : c.stage <= 3 ? w("hook_low")(name(c)) : c.stage === 4 ? w("hook_4") : w("hook_5");

  /* ---------- drawing helpers ---------- */
  /* images to post (1080 wide) never use text under 22 px, so it stays legible in a phone feed (requirement 0.7.5);
     draw() sets the floor and keeps the smallest size used, which the browser tests read (PQCards.minFont) */
  let FLOOR = 0, MIN = Infinity;
  const fnt = (x, wt, px, fam) => { px = Math.max(px, FLOOR); MIN = Math.min(MIN, px); x.font = `${wt} ${px}px ${fam}`; };
  const CJK = /[　-鿿＀-￯]/;
  /* lines of text that fit maxW: words for Latin text, characters for Chinese; never a lone closing mark at a line start */
  function wrap(x, text, maxW) {
    const toks = String(text || "").match(/[　-鿿＀-￯][，。、；：？！）」』》]?|[^\s　-鿿＀-￯]+\s*|\s+/g) || [];
    const lines = []; let cur = "";
    for (const t of toks) {
      const nx = cur + t;
      if (x.measureText(nx.trimEnd()).width <= maxW || !cur) { cur = nx; continue; }
      lines.push(cur.trimEnd()); cur = t.trimStart();
    }
    if (cur.trim()) lines.push(cur.trimEnd());
    return lines;
  }
  /* at most n lines; the last one ends in "…" when the text is longer (the page has it whole) */
  function clamp(x, text, maxW, n) {
    const ls = wrap(x, text, maxW);
    if (ls.length <= n) return ls;
    const out = ls.slice(0, n); let last = out[n - 1];
    while (last && x.measureText(last + "…").width > maxW) last = last.slice(0, -1);
    out[n - 1] = last.replace(/[\s,;，；、]+$/, "") + "…";
    return out;
  }
  /* the largest of the sizes at which the text fits in n lines (the smallest size clamps); sets the font */
  function fit(x, text, maxW, n, sizes, wt, fam) {
    for (const px of sizes) { fnt(x, wt, px, fam); const ls = wrap(x, text, maxW); if (ls.length <= n) return { ls, px }; }
    const px = sizes[sizes.length - 1]; fnt(x, wt, px, fam); return { ls: clamp(x, text, maxW, n), px };
  }
  function lines(x, ls, X, Y, lh) { ls.forEach((l, i) => x.fillText(l, X, Y + i * lh)); return Y + ls.length * lh; }
  function rr(x, X, Y, w2, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w2, Y, X + w2, Y + h, r); x.arcTo(X + w2, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w2, Y, r); x.closePath(); }
  const IMG = new Map();
  function img(src) {
    if (!IMG.has(src)) IMG.set(src, new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }));
    return IMG.get(src);
  }
  const iconSrc = (c) => c.icon ? `${D.base}assets/icons/${c.id}.png` : null;
  const logoSrc = () => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(D.logo_svg.replace(' class="logo"', ' xmlns="http://www.w3.org/2000/svg"'));
  /* a chain's mark: its icon, else its initial on the stage colour */
  async function mark(x, c, X, Y, s) {
    const i = iconSrc(c) && await img(iconSrc(c));
    if (i) { x.save(); rr(x, X, Y, s, s, s * 0.22); x.clip(); x.drawImage(i, X, Y, s, s); x.restore(); return; }
    x.fillStyle = SBG[c.stage]; rr(x, X, Y, s, s, s * 0.22); x.fill();
    x.fillStyle = SFG[c.stage]; fnt(x, 600, Math.round(s * 0.5), HEAD); x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText((c.ticker || c.name).slice(0, 1).toUpperCase(), X + s / 2, Y + s / 2 + 1); x.textAlign = "left"; x.textBaseline = "alphabetic";
  }
  function pill(x, s, X, Y, h, withName) {
    const t = withName ? `${s} · ${stageName(s)}` : String(s);
    fnt(x, 600, Math.round(h * 0.5), withName ? SANS : MONO);
    const tw = x.measureText(t).width + h * 0.8;
    x.fillStyle = SBG[s]; rr(x, X, Y, tw, h, h / 2); x.fill();
    x.fillStyle = SFG[s]; x.textBaseline = "middle"; x.fillText(t, X + h * 0.4, Y + h / 2 + 1); x.textBaseline = "alphabetic";
    return tw;
  }
  /* the six-step scale, the current step lit */
  function scale(x, s, X, Y, wd, h) {
    const g = 6, cw = (wd - g * 5) / 6;
    for (let i = 0; i < 6; i++) {
      x.fillStyle = i === s ? SBG[i] : i < s ? SBG[i] + "88" : "#23222c"; rr(x, X + i * (cw + g), Y, cw, h, 6); x.fill();
      fnt(x, 600, Math.round(h * 0.42), MONO); x.fillStyle = i === s ? SFG[i] : C.ink3; x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText(String(i), X + i * (cw + g) + cw / 2, Y + h / 2 + 1);
    }
    x.textAlign = "left"; x.textBaseline = "alphabetic";
  }
  /* flat colour, no gradient: a link card stays near 100 KB instead of 600 (every pixel of a gradient is its own colour) */
  function bg(x, W2, H) {
    x.fillStyle = C.bg; x.fillRect(0, 0, W2, H);
    x.fillStyle = C.acc; x.fillRect(0, 0, W2, 6);
  }
  /* the head: our mark and name, the date on the right */
  async function head(x, W2, pad, date, eyebrow) {
    const l = await img(logoSrc()), s = Math.round(pad * 0.62);
    if (l) x.drawImage(l, pad, pad - 4, s, s);
    fnt(x, 600, Math.round(s * 0.52), MONO); x.fillStyle = C.acc2; x.fillText(w("brand") + (eyebrow ? `  ·  ${eyebrow}` : ""), pad + s + 14, pad - 4 + s * 0.68);
    if (date) { x.textAlign = "right"; x.fillStyle = C.ink3; x.fillText(date, W2 - pad, pad - 4 + s * 0.68); x.textAlign = "left"; }
    return pad + s + 10;
  }
  /* the foot every image carries: the hook and the address it lands on, then our source, date and version (always), the maker's
     name (when given) and where to report a missing or misplaced chain */
  function foot(x, W2, H, pad, o) {
    const fs = W2 === 1200 ? 24 : 30, small = W2 === 1200 ? 17 : 22;
    /* stacked from the bottom up, one baseline per line */
    let y = H - pad * 0.8;
    fnt(x, 500, small, SANS); x.fillStyle = C.ink3;
    const credit = [w("src"), w("checked")(fmtDate(D.asof)), w("ver")(D.release.data_version), w("lic")].join(" · ");
    x.fillText(credit, pad, y);
    if (o.by) { /* the maker's name on the credit line, or on its own line above when both do not fit */
      const cw = x.measureText(credit).width; fnt(x, 600, small, SANS); const by = w("by")(o.by);
      if (pad + cw + 24 + x.measureText(by).width > W2 - pad) y -= small * 1.6;
      x.textAlign = "right"; x.fillStyle = C.ink2; x.fillText(by, W2 - pad, y); x.textAlign = "left"; }
    y -= small * 1.75;
    if (o.fix !== false) { fnt(x, 500, small, SANS); x.fillStyle = C.ink3; const f = `${w("fix")} `, fw = x.measureText(f).width; fnt(x, 500, small, MONO); const fa = pageAddr("fix/"), one = fw + x.measureText(fa).width <= W2 - pad * 2;
      x.fillStyle = C.ink2; x.fillText(fa, one ? pad + fw : pad, y); if (!one) y -= small * 1.5;
      fnt(x, 500, small, SANS); x.fillStyle = C.ink3; x.fillText(f, pad, y); y -= small * 1.75; }
    fnt(x, 500, Math.round(fs * 0.78), MONO); x.fillStyle = C.ink2;
    let a1 = o.addr, a2 = "";
    if (x.measureText(a1).width > W2 - pad * 2) { let i = a1.length; while (i > 1 && (x.measureText(a1.slice(0, i)).width > W2 - pad * 2 || !/[\/?,]/.test(a1[i - 1]))) i--; a2 = a1.slice(i); a1 = a1.slice(0, i); }
    if (a2) { x.fillText(clamp(x, a2, W2 - pad * 2, 1)[0], pad, y); y -= fs * 1.05; }
    x.fillText(a1, pad, y);
    y -= fs * 1.4;
    fnt(x, 600, fs, SANS); x.fillStyle = C.acc;
    x.fillText(clamp(x, o.hook + " →", W2 - pad * 2, 1)[0], pad, y);
    y -= fs * 1.3;
    x.strokeStyle = C.line; x.lineWidth = 2; x.beginPath(); x.moveTo(pad, y); x.lineTo(W2 - pad, y); x.stroke();
    return y - 16; /* the lowest y the body may use */
  }

  /* ---------- the kinds ---------- */
  /* a page's preview card: its conclusion, one key number, the hook (text from scripts/build_site.py, page_cards) */
  async function drawPage(x, W2, H, j) {
    bg(x, W2, H); const pad = 56;
    let y = await head(x, W2, pad, j.date ? fmtDate(j.date) : fmtDate(D.asof), j.eyebrow);
    const bottom = foot(x, W2, H, pad, { hook: j.hook, addr: pageAddr(j.path || ""), fix: false });
    const numW = j.num ? 300 : 0;
    const t = fit(x, j.title, W2 - pad * 2 - numW - 40, 3, [52, 48, 44, 40], 600, HEAD); x.fillStyle = C.ink;
    y = lines(x, t.ls, pad, y + t.px * 1.2, Math.round(t.px * (zh() ? 1.24 : 1.18)));
    if (j.sub) { fnt(x, 500, 22, SANS); x.fillStyle = C.ink2; y = lines(x, clamp(x, j.sub, W2 - pad * 2 - numW - 40, 2), pad, y + 6, 31); }
    if (j.num) {
      fnt(x, 600, j.num.length > 4 ? 76 : 96, MONO); x.fillStyle = C.acc; x.textAlign = "right";
      x.fillText(j.num, W2 - pad, 230); fnt(x, 500, 20, SANS); x.fillStyle = C.ink2;
      clamp(x, j.num_l || "", numW, 3).forEach((l, i) => x.fillText(l, W2 - pad, 272 + i * 27)); x.textAlign = "left";
    }
    const ids = (j.icons || []).map(chainOf).filter(Boolean);
    if (ids.length) { const s = 40, room = Math.floor((W2 - pad * 2) / (s + 10)); let X = pad; const iy = Math.min(bottom - s - 6, y + 22);
      for (const c of ids.slice(0, room)) { await mark(x, c, X, iy, s); X += s + 10; }
      if (ids.length > room) { fnt(x, 600, 20, MONO); x.fillStyle = C.ink3; x.fillText(`+${ids.length - room + 1}`, X - s - 4, iy + 27); } }
  }

  /* a filtered view's preview: the view page's own heading, the count, its definition and the chains' marks */
  async function drawView(x, W2, H, j) {
    let cs, title, def;
    if (j.k === "top") { cs = top20(); title = L("vw_top")(cs.filter(canUse).length); def = L("vw_top_d"); }
    else { cs = D.chains.filter((c) => F[j.k].test(c, j.v)).sort(byCap); title = L("vw_h")(cs.length, D.chain_count, F[j.k].lab(j.v)); def = F[j.k].def(j.v) || ""; }
    const yes = cs.filter(canUse).length;
    return drawPage(x, W2, H, { eyebrow: L("vw_eyebrow").toUpperCase(), title, sub: def, num: j.k === "top" ? `${yes}/20` : String(cs.length), num_l: j.k === "top" ? w("num_top") : w("num_view")(D.chain_count),
      hook: w("hook_view"), path: `view/${j.slug}/`, icons: cs.map((c) => c.id) });
  }

  /* one chain: OCT-style sections, each fact as the chain page has it */
  async function drawChain(x, W2, H, j) {
    const c = chainOf(j.id); bg(x, W2, H);
    const og = W2 === 1200, pad = og ? 52 : 64;
    let y = await head(x, W2, pad, fmtDate(c.reviewed));
    const addr = pageAddr(`chains/${c.id}/`);
    const bottom = foot(x, W2, H, pad, { hook: hookOf(c), addr, by: j.by, fix: !og });
    const ex = exposed(c), dl = deadline(c), nx = nextStep(c);
    const lab = (t, X, Y) => { fnt(x, 600, og ? 15 : 19, MONO); x.fillStyle = C.ink3; x.fillText(t.toUpperCase(), X, Y); };
    const src = (t, X, Y) => { if (!t) return; fnt(x, 500, og ? 14 : 18, SANS); x.fillStyle = C.ink3; x.fillText((zh() ? "出处：" : "Source: ") + t, X, Y); };
    const ms = og ? 56 : 72;
    await mark(x, c, pad, y + 14, ms);
    fnt(x, 600, og ? 46 : 60, HEAD); x.fillStyle = C.ink;
    const nm = name(c) + (c.ticker ? "" : "");
    x.fillText(clamp(x, nm, W2 / (og ? 2.4 : 1.6), 1)[0], pad + ms + 18, y + 14 + ms * 0.62);
    fnt(x, 500, og ? 20 : 26, MONO); x.fillStyle = C.ink3; x.fillText(c.ticker || "", pad + ms + 20, y + 14 + ms * 0.62 + (og ? 30 : 38));
    if (og) {
      /* left: stage, scale, can-use; right: scheme, exposed, next, deadline */
      const L0 = pad, LW = 430, R0 = pad + LW + 40, RW = W2 - R0 - pad;
      let ly = y + 14 + ms + 46;
      lab(w("s01"), L0, ly); scale(x, c.stage, L0, ly + 12, LW, 40);
      fnt(x, 600, 24, SANS); x.fillStyle = C.ink; x.fillText(`${L("stage_word")} ${c.stage} · ${stageName(c.stage)}`, L0, ly + 88);
      ly += 128; lab(w("s02"), L0, ly);
      fnt(x, 600, 30, HEAD); x.fillStyle = canUse(c) ? C.yes : c.stage === 3 ? C.mid : C.no; ly = lines(x, clamp(x, lead(c), LW, 2), L0, ly + 40, 36);
      fnt(x, 500, 18, SANS); x.fillStyle = C.ink2; lines(x, clamp(x, FACT.today(c), LW, Math.max(1, Math.floor((bottom - ly - 4) / 25))), L0, ly + 4, 25);
      let ry = y + 30;
      const block = (label, text, n, s2, big) => {
        lab(label, R0, ry); ry += 30;
        if (big) { fit(x, big, RW, 1, [34, 30, 26, 22], 600, MONO); x.fillStyle = C.acc; x.fillText(big, R0, ry + 6); ry += 40; }
        fnt(x, 500, 21, SANS); x.fillStyle = C.ink; ry = lines(x, clamp(x, text, RW, n), R0, ry, 28);
        if (s2) { src(s2, R0, ry + 2); ry += 22; }
        ry += 16;
      };
      block(w("s03"), scheme(c), 1, "");
      block(w("s04"), ex.text, ex.big ? 1 : 2, ex.src, ex.big);
      if (nx) block(w("s05"), nx, 2, "");
      if (ry < bottom - 60) block(w("s06"), dl.text, 2, dl.src);
      return;
    }
    /* portrait and square: numbered sections down the page */
    y += 14 + ms + (W2 === H ? 30 : 46);
    const full = W2 - pad * 2, tight = H === W2;
    const sec = (no, label, draw) => { fnt(x, 600, 19, MONO); x.fillStyle = C.acc2; x.fillText(`0${no}`, pad, y); lab(label, pad + 46, y); y += tight ? 14 : 20; y = draw(y); y += tight ? 26 : 38; };
    sec(1, w("s01"), (Y) => { scale(x, c.stage, pad, Y, full, tight ? 44 : 54); fnt(x, 600, 28, SANS); x.fillStyle = C.ink; x.fillText(`${L("stage_word")} ${c.stage} · ${stageName(c.stage)}`, pad, Y + (tight ? 84 : 98)); return Y + (tight ? 84 : 98); });
    sec(2, w("s02"), (Y) => { fnt(x, 600, 36, HEAD); x.fillStyle = canUse(c) ? C.yes : c.stage === 3 ? C.mid : C.no; let yy = lines(x, clamp(x, lead(c), full, 1), pad, Y + 34, 44);
      fnt(x, 500, 24, SANS); x.fillStyle = C.ink2; return lines(x, clamp(x, FACT.today(c), full, tight ? 1 : 2), pad, yy + 2, 33) - 24; });
    sec(3, w("s03"), (Y) => { fnt(x, 500, 26, SANS); x.fillStyle = C.ink; return lines(x, clamp(x, scheme(c), full, tight ? 1 : 2), pad, Y + 28, 35) - 26; });
    sec(4, w("s04"), (Y) => { let yy = Y + 28; if (ex.big) { fit(x, ex.big, full, 1, [44, 40, 36, 32, 28], 600, MONO); x.fillStyle = C.acc; x.fillText(ex.big, pad, yy + 14); yy += 54; }
      fnt(x, 500, 26, SANS); x.fillStyle = C.ink; yy = lines(x, clamp(x, ex.text, full, tight ? 1 : 2), pad, yy, 35); src(ex.src, pad, yy + 2); return ex.src ? yy + 6 : yy - 6; });
    if (!tight || y < bottom - 200) sec(5, w("s05"), (Y) => { fnt(x, 500, 26, SANS); x.fillStyle = C.ink; let yy = lines(x, clamp(x, nx, full, tight ? 1 : 2), pad, Y + 28, 35);
      fnt(x, 500, 22, SANS); x.fillStyle = C.ink2; yy = lines(x, clamp(x, `${w("s06")}${zh() ? "：" : ": "}${dl.text}`, full, tight ? 1 : 2), pad, yy + 8, 30); return yy - 22; });
    if (!tight && y < bottom - 60) {
      const t = top20(), yes = t.filter(canUse), me = c.rank != null && t.includes(c) ? w("top20_me")(name(c), canUse(c)) : "";
      fnt(x, 500, 22, SANS); x.fillStyle = C.ink2; lines(x, clamp(x, w("top20")(yes.length, yes.map(name).join(zh() ? "、" : ", "), me), full, 2), pad, Math.min(y + 6, bottom - 40), 30);
    }
  }

  /* many chains on one image: rows by stage (tier) or grouped lines with scheme and source (list) */
  function titleFor(j, ids) {
    const cs = ids.map(chainOf), k = cs.filter(canUse).length;
    if (j.scope === "top20") return w("t_top")(k);
    if (j.scope === "native") return w("t_native")(cs.length);
    return w("t_use")(k, cs.length);
  }
  function scopeIds(j) {
    if (j.scope === "top20") return top20().map((c) => c.id);
    if (j.scope === "native") return D.chains.filter((c) => c.category === "native").sort(byCap).map((c) => c.id);
    return (j.ids || []).filter(chainOf);
  }
  async function drawMany(x, W2, H, j) {
    const ids = scopeIds(j), cs = ids.map(chainOf); bg(x, W2, H);
    const pad = W2 === 1200 ? 52 : 60;
    let y = await head(x, W2, pad, fmtDate(D.asof));
    const landing = j.addr || (j.scope === "top20" ? pageAddr("view/top-20/") : j.scope === "native" ? pageAddr("view/cat-native/") : pageAddr("make/"));
    const bottom = foot(x, W2, H, pad, { hook: w("hook_list")(D.chain_count), addr: landing, by: j.by, fix: W2 !== 1200 });
    const t = fit(x, titleFor(j, ids), W2 - pad * 2, 2, W2 === 1200 ? [40, 36, 32] : [50, 46, 42, 38], 600, HEAD); x.fillStyle = C.ink;
    y = lines(x, t.ls, pad, y + Math.round(t.px * 1.08), Math.round(t.px * 1.2));
    const u = cs.filter(upRecent).length, z = cs.filter((c) => c.stage === 0).length;
    fnt(x, 500, W2 === 1200 ? 19 : 24, SANS); x.fillStyle = C.ink2; const sb = w("sub")(u, z, cs.length);
    if (sb) { x.fillText(clamp(x, sb, W2 - pad * 2, 1)[0], pad, y + 4); y += 34; }
    fnt(x, 500, W2 === 1200 ? 15 : 18, SANS); x.fillStyle = C.ink3; x.fillText(w("order"), pad, y + 6); y += 26;
    const rows = [5, 4, 3, 2, 1, 0].map((s) => [s, cs.filter((c) => c.stage === s).sort(byCap)]).filter(([s, r]) => r.length || j.kind === "tier");
    if (j.kind === "list") return list(x, W2, pad, y, bottom, rows);
    /* tier rows: the stage tab on the left, chains as icon + name, shrinking until every chain fits */
    const tab = W2 === 1200 ? 190 : 250, X0 = pad + tab + 14, RW = W2 - pad - X0;
    /* the largest size at which every chain fits, then the space left is shared out between the rows */
    const s1 = W2 === 1200 ? 1 : 1.5;
    for (let st = 0; ; st++) {
      const s0 = s1 - st * 0.05, last = s0 <= 0.5;
      const ic = Math.round(40 * s0), fs = Math.round(24 * s0), gap = Math.round(10 * s0), rowP = Math.round(12 * s0);
      const k = Math.min(Math.max(s0, 0.7), 1.2), nP = Math.round(34 * k), lP = Math.max(Math.round(17 * k), FLOOR), nW = Math.round(nP * 0.75) + 14, tabL = (s) => { fnt(x, 600, lP, SANS); return clamp(x, stageName(s), tab - 30 - nW, 2); },
        tabH = (s) => Math.round(Math.max(nP, tabL(s).length * lP * 1.25) + 26);
      const lay = rows.map(([s, r]) => { fnt(x, 500, fs, SANS); let X = 0, ln = 1; const pos = r.map((c) => { const wd = ic + 8 + x.measureText(name(c) + (upRecent(c) ? " ▲" : "")).width + gap * 2;
        if (X + wd > RW && X > 0) { X = 0; ln++; } const p = [X, ln - 1]; X += wd; return p; });
        const inner = Math.max(1, ln) * (ic + rowP) + rowP; return { s, r, pos, inner, h: Math.max(inner, tabH(s)) }; });
      const tot = lay.reduce((a, b) => a + b.h + 8, 0);
      if (y + tot > bottom && !last) continue;
      const extra = Math.max(0, Math.min(Math.floor((bottom - y - tot) / lay.length), Math.round(60 * s0)));
      let Y = y;
      for (const row of lay) {
        row.h += extra; const off = Math.round((row.h - row.inner) / 2);
        x.fillStyle = SBG[row.s]; rr(x, pad, Y, tab, row.h, 12); x.fill();
        x.fillStyle = SFG[row.s]; fnt(x, 600, nP, MONO); x.fillText(String(row.s), pad + 16, Y + row.h / 2 + nP * 0.36);
        const tl = tabL(row.s), ty = Y + row.h / 2 - (tl.length - 1) * lP * 0.625 + lP * 0.36; x.fillStyle = SFG[row.s];
        tl.forEach((l, i) => x.fillText(l, pad + 16 + nW, ty + i * lP * 1.25));
        x.fillStyle = "#1a1924"; rr(x, X0 - 6, Y, RW + 6, row.h, 12); x.fill();
        if (!row.r.length) { fnt(x, 500, fs, SANS); x.fillStyle = C.ink3; x.fillText(w("none_row"), X0 + 8, Y + row.h / 2 + fs * 0.35); }
        for (let i = 0; i < row.r.length; i++) {
          const c = row.r[i], [px, ln] = row.pos[i], X = X0 + px + gap / 2, YY = Y + off + rowP + ln * (ic + rowP);
          await mark(x, c, X, YY, ic);
          fnt(x, 500, fs, SANS); x.fillStyle = C.ink; x.fillText(name(c), X + ic + 8, YY + ic * 0.68);
          if (upRecent(c)) { const nw = x.measureText(name(c)).width; x.fillStyle = C.yes; x.fillText(" ▲", X + ic + 8 + nw, YY + ic * 0.68); }
        }
        Y += row.h + 8;
      }
      return;
    }
  }
  function list(x, W2, pad, y, bottom, rows) {
    const items = []; rows.forEach(([s, r]) => { items.push({ s, n: r.length }); r.forEach((c) => items.push({ c })); });
    for (let s0 = 1; s0 >= 0.5; s0 -= 0.05) {
      const fs = Math.round(22 * s0), lh = Math.round(fs * 1.5), hh = Math.round(fs * 1.9);
      const h = items.reduce((a, it) => a + (it.c ? lh : hh), 0);
      const cols = y + h <= bottom ? 1 : y + h / 2 + hh <= bottom ? 2 : 0;
      if (!cols && s0 > 0.51) continue;
      const nc = cols || 2, cw = (W2 - pad * 2 - (nc - 1) * 24) / nc;
      let col = 0, Y = y; const lim = h / nc;
      let used = 0;
      for (const it of items) {
        const step = it.c ? lh : hh;
        if (nc > 1 && col === 0 && used >= lim && !it.c) { col = 1; Y = y; }
        const X = pad + col * (cw + 24);
        if (!it.c) { const pw = pill(x, it.s, X, Y + 6, Math.round(fs * 1.3), true); fnt(x, 500, Math.round(fs * 0.85), SANS); x.fillStyle = C.ink3; x.fillText(`× ${it.n}`, X + pw + 10, Y + 6 + fs); }
        else { const c = it.c; fnt(x, 600, fs, SANS); x.fillStyle = C.ink; const nm = name(c) + (upRecent(c) ? " ▲" : ""); x.fillText(nm, X, Y + fs);
          const nw = x.measureText(nm).width + 12; fnt(x, 500, Math.round(fs * 0.82), SANS); x.fillStyle = C.ink2;
          const tail = [scheme(c), c.since ? w("since")(fmtDate(c.since.date)) : "", c.card && c.card.src ? host(c.card.src) : ""].filter(Boolean).join(" · ");
          x.fillText(clamp(x, tail, cw - nw, 1)[0] || "", X + nw, Y + fs); }
        Y += step; used += step;
        if (nc > 1 && col === 0 && Y > bottom - lh) { col = 1; Y = y; }
      }
      return;
    }
  }

  /* 2-4 chains side by side, row by row */
  async function drawCompare(x, W2, H, j) {
    const cs = (j.ids || []).map(chainOf).filter(Boolean).slice(0, 4); bg(x, W2, H);
    const og = W2 === 1200, pad = og ? 48 : 56;
    let y = await head(x, W2, pad, fmtDate(D.asof));
    const addr = j.addr || pageAddr(cs.length === 2 && cs.every((c) => c.rank != null) ? `compare/${cs.map((c) => c.id).join("-vs-")}/` : `compare/?c=${cs.map((c) => c.id).join(",")}`);
    const bottom = foot(x, W2, H, pad, { hook: w("cmp_hook"), addr, by: j.by, fix: !og });
    fnt(x, 600, og ? 34 : 44, HEAD); x.fillStyle = C.ink;
    y = lines(x, clamp(x, w("cmp_t")(cs.map(name).join(zh() ? "、" : ", ")), W2 - pad * 2, og ? 1 : 2), pad, y + (og ? 46 : 54), og ? 42 : 54) + (og ? 4 : 14);
    const labW = og ? 170 : 0, gap = 18, cw = (W2 - pad * 2 - labW - gap * (cs.length - 1)) / cs.length;
    const X = (i) => pad + labW + i * (cw + gap);
    for (let i = 0; i < cs.length; i++) { const ms = og ? 34 : 44; await mark(x, cs[i], X(i), y, ms); fnt(x, 600, og ? 22 : 28, HEAD); x.fillStyle = C.ink; x.fillText(clamp(x, name(cs[i]), cw - ms - 10, 1)[0], X(i) + ms + 10, y + ms * 0.7); }
    y += (og ? 34 : 44) + 14;
    const rowsDef = [["c_stage", (c) => null], ["c_use", (c) => lead(c)], ["c_scheme", scheme], ["c_exp", (c) => exposed(c).big || exposed(c).text], ["c_next", nextStep], ["c_dl", (c) => deadline(c).text]];
    const fs = og ? 16 : 22, lh = Math.round(fs * 1.32), labH = og ? 0 : 34, stageH = og ? 40 : 52, gapR = og ? 12 : 20;
    /* each row as tall as its longest cell, trimmed from the longest rows down until all six fit */
    fnt(x, 500, fs, SANS);
    const need = rowsDef.map(([k, f]) => k === "c_stage" ? 0 : Math.max(...cs.map((c) => wrap(x, f(c) || "—", cw).length)));
    const caps = need.map((n) => Math.min(n, og ? 2 : 4));
    const height = () => rowsDef.reduce((a, [k], r) => a + (k === "c_stage" ? stageH : labH + caps[r] * lh + gapR), 0);
    while (height() > bottom - y && caps.some((n) => n > 1)) { const m = Math.max(...caps); caps[caps.lastIndexOf(m)]--; }
    const extra = Math.max(0, Math.min(og ? 8 : 24, Math.floor((bottom - y - height()) / rowsDef.length)));
    rowsDef.forEach(([k, f], r) => {
      const h = (k === "c_stage" ? stageH : labH + caps[r] * lh + gapR) + extra;
      if (y + h > bottom + extra) return;
      x.strokeStyle = C.line; x.lineWidth = 1; x.beginPath(); x.moveTo(pad, y - 6); x.lineTo(W2 - pad, y - 6); x.stroke();
      if (k === "c_stage") { cs.forEach((c, i) => pill(x, c.stage, X(i), y + 2, og ? 28 : 36, true)); y += h; return; }
      if (og) { fnt(x, 600, 13, MONO); x.fillStyle = C.ink3; clamp(x, w(k).toUpperCase(), labW - 14, 2).forEach((l, i) => x.fillText(l, pad, y + 14 + i * 17)); }
      else { fnt(x, 600, 22, MONO); x.fillStyle = C.ink3; x.fillText(w(k).toUpperCase(), pad, y + 22); }
      cs.forEach((c, i) => {
        fnt(x, k === "c_use" ? 600 : 500, fs, SANS); x.fillStyle = k === "c_use" ? (canUse(c) ? C.yes : c.stage === 3 ? C.mid : C.no) : C.ink;
        lines(x, clamp(x, f(c) || "—", cw, caps[r]), X(i), y + labH + fs + 2, lh);
      });
      y += h;
    });
  }

  const KINDS = { view: drawView, page: drawPage, chain: drawChain, tier: drawMany, list: drawMany, compare: drawCompare };
  let fontsP = null;
  /* the fonts the images use, loaded once (Chinese glyphs from Noto Sans SC, so every machine draws the same image) */
  function fonts() {
    if (fontsP) return fontsP;
    const l = document.createElement("link"); l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Inter:wght@500;600&family=JetBrains+Mono:wght@500;600&family=Space+Grotesk:wght@600&family=Noto+Sans+SC:wght@500;600&display=block";
    document.head.appendChild(l);
    const sample = zh() ? "抗量子区块链进度表阶段持币人今天能用吗主网测试网提案研究暂无公开进展默认可选" : "Post-Quantum 0123456789";
    fontsP = new Promise((ok) => { l.onload = ok; l.onerror = ok; setTimeout(ok, 6000); })
      .then(() => Promise.all(["500 20px Inter", "600 20px Inter", "500 20px 'JetBrains Mono'", "600 20px 'JetBrains Mono'", "600 20px 'Space Grotesk'", "500 20px 'Noto Sans SC'", "600 20px 'Noto Sans SC'"]
        .map((f) => document.fonts.load(f, sample).catch(() => null))));
    return fontsP;
  }
  /* draw one image: job {kind, size: og|x|tg, ...}; returns the canvas */
  async function draw(job, canvas) {
    await fonts();
    const [W2, H] = SIZES[job.size] || SIZES.og;
    FLOOR = W2 === 1200 ? 0 : 22; MIN = Infinity;
    const cv = canvas || document.createElement("canvas");
    cv.width = W2; cv.height = H;
    const x = cv.getContext("2d");
    x.textBaseline = "alphabetic"; x.textAlign = "left";
    await KINDS[job.kind](x, W2, H, job);
    api.minFont = MIN;
    return cv;
  }
  const api = window.PQCards = { minFont: 0, draw, SIZES, scopeIds, titleFor, top20, chainOf, lead, scheme, exposed, nextStep, deadline, canUse, hookOf, upRecent,
    /* for scripts/og_cards.py: one job in, a PNG data URL out */
    png: async (job) => (await draw(job)).toDataURL("image/png") };
})();
