/* Post-Quantum Blockchains · the image maker (0.7.5). Draws every share image on a canvas from the page's own data:
   the link-preview card of each page, chain, filtered view and comparison (1200 x 630, drawn once per deploy by
   scripts/og_cards.py in headless Chrome), the news moment's ready images, and the images a reader makes on /make/
   (X landscape 1200 x 675, Telegram square 1080 x 1080). One drawer for all, so an image always says what the site says.

   Six styles (requirement 0.7.5 §2, 专页 12-10), each a template over the same data: chain (one chain), number (one
   counted or published figure), flash (a stage change or new milestone), compare (2-4 chains), gov (the governments'
   dates for their own systems) and overview (chains grouped by stage, signature family, use today or native/upgrading).
   meta(job) gives each image's top line, hook and address, which the text to post with it reuses word for word.

   Loaded only on /make/ (app.js adds it when the page opens), never on other pages. It uses app.js's own words and
   helpers (L, T, name, stageName, FACT, NUMS, fmtDate, host), so a line on an image is the line on the page.
   Neutral by rule: only our stages 0-5 and their names; inside a stage, chains go by market cap (stated on the image);
   no scores, stars, "best" or advice. Government dates are facts about government systems, never deadlines for chains. */
"use strict";
(function () {
  const SIZES = { og: [1200, 630], x: [1200, 675], tg: [1080, 1080] };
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
      new_b: "Newly listed", brand: "POST-QUANTUM BLOCKCHAINS", checked: (d) => `Checked ${d}`, ver: (v) => `data v${v}`, by: (n) => `made by ${n}`, lic: "CC BY 4.0",
      src: "Source: Post-Quantum Blockchains", fix: "Missing or misplaced?", order: "Inside a row: by market cap", src_l: "Source: ", basis_l: "Basis: ",
      s01: "Stage", s02: "Can holders use it today?", s03: "Signature scheme and standard", s04: "Still exposed", s05: "Next to watch", s06: "Government timeline",
      none_row: "none", more: (n) => `+${n} more`, n_ch: (n) => `${n} chain${n === 1 ? "" : "s"}`,
      hook_low: (n) => `What would move ${n} up a stage?`, hook_4: "Who can switch today, and how?", hook_5: "See where its evidence stops, line by line",
      hook_expo: "Which address types are exposed? Check yours",
      t_use: (k, n) => `Holders can use post-quantum signatures on ${k} of ${n} chains`,
      t_top: (k) => k === 0 ? "None of the 20 largest chains lets holders use post-quantum signatures today" : `Only ${k} of the 20 largest chains ${k === 1 ? "lets" : "let"} holders use post-quantum signatures today`,
      t_native: (n) => `${n} chains were built post-quantum from the first block`,
      sub: (u, z, n) => [u ? `${u} moved up a stage in the last 30 days ▲` : "", z ? `${z} of ${n} show no public work` : ""].filter(Boolean).join(" · "),
      grp: { fam: "By signature family; a chain with two families is in both rows", use: "By whether holders can use it today", cat: "By built post-quantum or upgrading" },
      use_rows: { yes: "Usable today", no: "Not yet" },
      hook_list: (n) => `Your coin not here? All ${n} chains, each stage with its source`,
      cmp_hook: "What each chain still needs, side by side",
      c_next_s: "Next stage",
      exp_s: { all: "All mainnet accounts", unswitched: "Accounts not yet switched", native: "None: post-quantum from the start" },
      use_s: { 5: "Yes, default", opt: "Yes, opt-in", wal: "Possible", nowal: "Possible", note: "No wallet support confirmed yet", 3: "Testnet only", no: "No" },
      c_stage: "Stage", c_use: "Use today", c_scheme: "Scheme", c_exp: "Still exposed", c_next: "Next to watch",
      num_top: "of the 20 largest chains: post-quantum signatures on mainnet today", num_view: (n) => `of ${n} chains tracked`, hook_view: "Which ones, and the source behind each stage",
      dz_eye: "SIGNATURE DESIGNER", dz_at: "At submission", dz_subs: (n) => `Named on ${n} NIST signature submission${n === 1 ? "" : "s"}`,
      dz_n: "tracked chains use these schemes", dz_n1: "tracked chain uses these schemes", dz_none: "No tracked chain uses these schemes yet.",
      dz_more: (n) => `and ${n} more`, dz_team: (k) => (k === 1 ? "sole submitter" : `${k} submitters`), hook_dz: "Where do these schemes run? Every source on the page",
      e_stage: "STAGE CHANGE", e_event: "NEW PROGRESS", e_gov: "GOVERNMENT TIMELINE", moved: (a, b) => `stage ${a} → ${b}`,
      hook_flash: "What changed, with its source", hook_num: "Which chains? Each stage with its source", hook_num_expo: "How it is measured, and by whom",
      gov_t: "Governments plan to retire today's signatures in their own systems by 2030 to 2035",
      gov_s1: "These dates are for government systems, not for blockchains.",
      gov_s2: (k, n) => `${k} of the ${n} upgrading chains we track still sign with classical keys by default.`,
      gov_kind: { start: "start", complete: "complete", deprecated: "deprecated", disallow: "disallowed" }, hook_gov: "Each date with the government's own words",
    },
    zh: {
      new_b: "新收录", brand: "抗量子区块链进度表", checked: (d) => `核对于 ${d}`, ver: (v) => `数据版本 v${v}`, by: (n) => `制图 ${n}`, lic: "CC BY 4.0",
      src: "数据来源：抗量子区块链进度表", fix: "漏了或放错了？", order: "同一行内按市值排序", src_l: "出处：", basis_l: "依据：",
      s01: "阶段", s02: "持币人今天能用吗？", s03: "签名方案和标准", s04: "还暴露什么", s05: "下一步看什么", s06: "政府时间表",
      none_row: "暂无", more: (n) => `还有 ${n} 条`, n_ch: (n) => `${n} 条`,
      hook_low: (n) => `${n} 要怎样才能升一个阶段？`, hook_4: "今天谁能换、怎么换？", hook_5: "证据到哪一步为止，逐条看",
      hook_expo: "哪些地址类型已经暴露？查你的",
      t_use: (k, n) => k === 0 ? `这 ${n} 条链里，今天还没有一条能用抗量子签名` : `这 ${n} 条链里，今天能用抗量子签名的有 ${k} 条`,
      t_top: (k) => k === 0 ? "市值最大的 20 条链，今天还没有一条能用抗量子签名" : `市值最大的 20 条链里，只有 ${k} 条今天能用抗量子签名`,
      t_native: (n) => `${n} 条链从第一个区块起就是抗量子的`,
      sub: (u, z, n) => [u ? `近 30 天 ${u} 条升了阶段 ▲` : "", z ? `${n} 条里 ${z} 条暂无公开进展` : ""].filter(Boolean).join(" · "),
      grp: { fam: "按签名家族分；用两个家族的链两行都有", use: "按持币人今天能不能用分", cat: "按原生抗量子还是升级中分" },
      use_rows: { yes: "今天能用", no: "还不能" },
      hook_list: (n) => `你的币不在图上？${n} 条链，每个阶段都有出处`,
      cmp_hook: "每条链还差什么，并排对比",
      c_next_s: "下一阶段",
      exp_s: { all: "主网所有账户", unswitched: "还没换密钥的账户", native: "无：创世起就用抗量子签名" },
      use_s: { 5: "能，默认", opt: "能，可选", wal: "可行", nowal: "可行", note: "还没核实到钱包支持", 3: "仅测试网", no: "不能" },
      c_stage: "阶段", c_use: "今天能用", c_scheme: "方案", c_exp: "还暴露什么", c_next: "下一步看什么",
      num_top: "市值最大的 20 条链里，主网今天能用抗量子签名的", num_view: (n) => `收录的 ${n} 条链里`, hook_view: "是哪几条？每个阶段背后的出处",
      dz_eye: "签名算法设计者", dz_at: "提交时所在机构", dz_subs: (n) => `署名 NIST 签名方案提交 ${n} 项`,
      dz_n: "条本站收录的链在用这些方案", dz_n1: "条本站收录的链在用这些方案", dz_none: "本站收录的链暂未使用这些方案。",
      dz_more: (n) => `另有 ${n} 项`, dz_team: (k) => (k === 1 ? "独立提交" : `${k} 人合署`), hook_dz: "这些方案在哪些链上跑？逐条看出处",
      e_stage: "阶段变化", e_event: "新进展", e_gov: "政府时间表", moved: (a, b) => `阶段 ${a} → ${b}`,
      hook_flash: "改了什么，出处在这", hook_num: "是哪几条？每个阶段都有出处", hook_num_expo: "怎么算的、谁算的",
      gov_t: "各国政府计划在 2030 到 2035 年间，让自己的系统停用现有签名",
      gov_s1: "这些日期管的是政府系统，不是区块链。",
      gov_s2: (k, n) => `收录的 ${n} 条需要升级的链里，${k} 条默认仍用传统签名。`,
      gov_kind: { start: "开始", complete: "完成", deprecated: "弃用", disallow: "禁用" }, hook_gov: "每个日期都附政府原文",
    },
  };
  const w = (k) => W[zh() ? "zh" : "en"][k];
  const SITE = () => D.public_root.replace(/^https?:\/\//, "") + (zh() ? "zh/" : "");
  const pageAddr = (p) => SITE() + p;
  const CO = () => zh() ? "：" : ": ";

  /* ---------- facts per chain, the way its page says them ---------- */
  const byId = () => { if (!byId.m) byId.m = new Map(D.chains.map((c) => [c.id, c])); return byId.m; };
  const chainOf = (id) => byId().get(id);
  const canUse = (c) => c.stage >= 4;
  /* the facts come from app.js (FACT), the same lines the comparison page and the chain page show */
  const lead = FACT.lead, scheme = FACT.scheme, nextStep = FACT.next, deadline = FACT.deadline, hold = FACT.hold;
  /* "Source:" only for a named publisher; an exposure that follows from the stage gives its basis (专页 12-10) */
  const exposed = (c) => { const e = FACT.exposed(c); return { big: e.big, text: e.text, src: e.basis ? w("basis_l") + e.srcL : e.srcL || "" }; };
  const srcLine = (s) => s.startsWith(w("basis_l")) ? s : w("src_l") + srcOf(s);
  /* short forms written for the comparison image (专页 12-10: every row on every size): the scheme's status and names (never
     "in use" below stage 4), the published figure or the stage rule's own words, the next stage, and the answer to "can
     holders use it today" with its caveat apart */
  const SF = {
    scheme: (c) => { const real = (c.schemes || []).filter(([q]) => q !== "none"); if (c.alab || !real.length || c.stage >= 4) return scheme(c);
      return `${L("algo_pre")[Math.min(Math.max(c.stage, 1), 3)]}${CO()}${[...new Set(real.map(([q]) => schemeName(q)))].join(zh() ? "、" : ", ")}`; },
    exp: (c) => { const e = exposed(c); if (e.big) return zh() ? e.big : e.big.replace(/(\d) million\b/g, "$1M").replace(/(\d) billion\b/g, "$1B"); if (c.category === "native") return w("exp_s").native;
      return c.stage <= 3 ? w("exp_s").all : c.stage === 4 ? w("exp_s").unswitched : e.text; },
    next: (c) => c.stage < 5 ? `${c.stage + 1} · ${stageName(c.stage + 1)}` : "—",
    /* the publisher, without the citation's detail (the chain's page has the full citation) */
    pub: (c) => { const e = exposed(c); return e.big && e.src ? e.src.split(/ \(|（|, |，/)[0] : ""; },
    expSrc: (c) => SF.pub(c) ? `${w("src_l")}${srcOf(SF.pub(c))}` : "",
    use: (c) => { const u = w("use_s"), tool = !!(c.card && c.card.tool), wal = /wallet|钱包/i.test(T(c.card && c.card.today) || "");
      return c.stage === 5 ? [u[5]] : c.stage === 4 ? (tool ? [u.opt] : wal ? [u.wal] : [u.nowal, u.note]) : c.stage === 3 ? [u[3]] : [u.no]; },
  };
  const useCol = (c) => canUse(c) ? C.yes : c.stage === 3 ? C.mid : C.no;
  const byCap = (a, b) => (a.rank == null) - (b.rank == null) || (a.rank || 0) - (b.rank || 0) || name(a).localeCompare(name(b));
  const upRecent = (c) => !!(c.card && c.card.up30);
  const hookOf = (c) => c.card && c.card.expo ? w("hook_expo") : c.stage <= 3 ? w("hook_low")(name(c)) : c.stage === 4 ? w("hook_4") : w("hook_5");
  const flashOf = (slug) => (D.flash || []).find((f) => f.slug === slug) || (D.flash || [])[0];
  const numOf = (id) => { const ns = NUMS(); return ns.find((n) => n.id === id) || ns[0]; };

  /* ---------- drawing helpers ---------- */
  /* images to post never use text under 2% of their width (22 px on the 1080 square, 24 on the 1200 landscape), so they
     stay legible in a phone feed (requirement 0.7.5); draw() sets the floor and keeps the smallest size used, which the
     browser tests read (PQCards.minFont) */
  let FLOOR = 0, MIN = Infinity, SZ = "og";
  const fnt = (x, wt, px, fam) => { px = Math.max(px, FLOOR); MIN = Math.min(MIN, px); x.font = `${wt} ${px}px ${fam}`; return px; };
  /* lines of text that fit maxW: words for Latin text, characters for Chinese; never a lone closing mark at a line start */
  /* where a line may break (专页 12-10): Chinese only between words, by the browser's word segmenter (never 「方/案」),
     never between a number and its unit (「2,050 万枚」, "20.5 million"), never between a label and its number ("stage 2",
     「阶段 2」, "BIP 360"; "#113", "BIP-360", "ML-DSA-65" and "v0.7.5" have no space and stay one word anyway), and never
     after an opening bracket (「（」 never ends a line) */
  const SEG = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter("zh", { granularity: "word" }) : null, segC = new Map();
  const wordStarts = (s) => { let b = segC.get(s); if (!b) { b = new Set(); for (const g of SEG.segment(s)) b.add(g.index); segC.set(s, b); } return b; };
  const UNIT = /^[万亿千百枚个条项年月日天倍%％]/, UNIT_EN = /^(million|billion|thousand|trillion)\b/i;
  const LBL = /(?:^|[^A-Za-z])(?:[Ss]tage|[Ss]tep|[Pp]hase|[Vv]ersion|[Ll]evel|[Rr]ound|[Cc]ategory|No\.|[A-Z]{2,6})\s+$/, LBL_ZH = /(?:阶段|第|版本|级别|等级)\s*$/, NUM_START = /^(?:[#№]?\d|v\d)/;
  function toksOf(s) {
    const raw = s.match(/[　-鿿＀-￯][，。、；：？！）」』》]?|[^\s　-鿿＀-￯]+[，。、；：？！）」』》]?\s*|\s+/g) || [];
    const b = SEG && /[一-鿿]/.test(s) ? wordStarts(s) : null, out = []; let off = 0;
    for (const t of raw) {
      const prev = out[out.length - 1];
      const glue = prev != null && ((b && /^[一-鿿]/.test(t) && /[一-鿿]$/.test(prev) && !b.has(off))
        || (/\d\s*$/.test(prev) && (UNIT.test(t) || UNIT_EN.test(t))) || (UNIT.test(t) && /[万亿千百]$/.test(prev))
        || (/^\s+$/.test(t) && LBL_ZH.test(prev)) || ((LBL.test(prev) || LBL_ZH.test(prev)) && NUM_START.test(t)) || /[（「『《【(\[]$/.test(prev)
        /* a stage number and its name ("2 · Proposal", 「2 · 提案」): never a line ending in "·" */
        || (/^·/.test(t) && /\d\s*$/.test(prev)) || (/\d\s*·\s*$/.test(prev) && /^\S/.test(t)));
      if (glue) out[out.length - 1] = prev + t; else out.push(t);
      off += t.length;
    }
    return out;
  }
  function wrap(x, text, maxW) {
    const toks = toksOf(String(text || ""));
    const lines = []; let cur = "";
    for (const t of toks) {
      const nx = cur + t;
      if (x.measureText(nx.trimEnd()).width <= maxW || !cur) { cur = nx; continue; }
      lines.push(cur.trimEnd()); cur = t.trimStart();
    }
    if (cur.trim()) lines.push(cur.trimEnd());
    return lines;
  }
  /* at most n lines, and never a cut sentence (专页 12-10: a shared image never ends text in "…"): what does not fit keeps
     its first whole sentences, or its first parts between " · "; when not even the first one fits, nothing is drawn and the
     text is recorded in CUTS, which scripts/site/og_cards.js and the browser tests require to stay empty */
  let CUTS = [], HEADY = 0, FOOTY = 0, ROWS = 0, ROLE = {}, SHOWN = new Set();
  /* who published a source, from its address (专页 12-10: a domain is not a source): the repository on GitHub or GitLab,
     the arXiv paper, the chain's block explorer, else the site and its page */
  function pubOf(u, c) {
    try {
      const p = new URL(u), h = p.hostname.replace(/^www\./, ""), seg = p.pathname.split("/").filter(Boolean), par = (t) => zh() ? `（${t}）` : ` (${t})`;
      if ((h === "github.com" || h === "gitlab.com" || h === "raw.githubusercontent.com") && seg.length >= 2) return `${seg[0]}/${seg[1]}${par(h === "gitlab.com" ? "GitLab" : "GitHub")}`;
      if (h === "arxiv.org" && seg[1]) return `arXiv ${seg[1].replace(/v\d+$/, "")}`;
      if (c && seg.some((t) => /^(tx|transaction|txs|block|blocks)$/i.test(t))) return zh() ? `${name(c)} 区块浏览器` : `${name(c)} block explorer`;
      const last = (seg[seg.length - 1] || "").replace(/\.(html?|md|php|pdf)$/, "");
      return last ? `${h}/${last}` : h;
    } catch (e) { return String(u); }
  }
  /* every source an image prints is recorded, so the browser tests can hold it to that rule */
  const srcOf = (t) => { if (t) SHOWN.add(`src:${t}`); return t; }; /* SHOWN: "expo-src:<id>" once a chain's exposure source is drawn */
  /* the smallest size drawn for the image's headline and for its key values (专页 12-10: they stay readable when a 16:9
     or square image shows 360 px wide on a phone); the browser tests hold each to its minimum */
  const role = (r, px) => { ROLE[r] = Math.min(ROLE[r] == null ? Infinity : ROLE[r], px); return px; };
  /* the text whole in n lines; else (trim) its first whole sentences, or the summary before a lead colon ("Nothing
     post-quantum at the protocol level: …"), which the authors write as the claim itself; never part of a sentence, never a
     clause after a semicolon (it is often the caveat); null when neither fits */
  const ABBR = /(^|\s)(al|e\.g|i\.e|etc|vs|cf|approx|ca|no|nos|fig|sec|vol|mr|ms|dr|st|jr|sr|inc|ltd|co|corp|[a-z])$/i;
  function whole(x, text, maxW, n, trim = true) {
    /* a word wider than the width (it cannot break) never fits: the caller picks a wider place or leaves it out */
    const fits = (l2) => l2.length <= n && l2.every((l) => x.measureText(l).width <= maxW + 0.5);
    const ls = wrap(x, text, maxW);
    if (fits(ls)) return ls;
    if (!trim) return null;
    const t0 = String(text), ends = [];
    for (const m of t0.matchAll(/[.!?](?=\s+[^\sa-z])|[。！？](?=.)|[:：](?=.)/g)) {
      const before = t0.slice(0, m.index);
      /* a lead colon only before a whole clause ("…level: Ethereum accounts still sign with …"), never a label before a list
         ("None on mainnet · Researched: ML-DSA") */
      if (/[:：]/.test(m[0])) { const after = t0.slice(m.index + 1);
        if (!/ · /.test(before) && (/\S+\s+\S+/.test(before) || /[\u3400-\u9fff].{3}/.test(before)) && (after.trim().split(/\s+/).length >= 6 || (after.match(/[\u3400-\u9fff]/g) || []).length >= 10)) ends.push([m.index, true]);
        continue; }
      if (m[0] === "." && ABBR.test(before)) continue;
      ends.push([m.index + 1, false]); }
    for (const [e, colon] of ends.reverse()) {
      let t = t0.slice(0, e).trim();
      if (colon) t += /[\u3400-\u9fff]/.test(t) ? "。" : ".";
      const l2 = wrap(x, t, maxW); if (fits(l2)) return l2; }
    return null;
  }
  function clamp(x, text, maxW, n) {
    const ls = whole(x, text, maxW, n);
    if (ls) return ls;
    CUTS.push(String(text).slice(0, 120));
    return [];
  }
  /* the largest of the sizes at which the text fits in n lines (the smallest size clamps); sets the font */
  function fit(x, text, maxW, n, sizes, wt, fam, record = true) {
    for (const px of sizes) { const f = fnt(x, wt, px, fam); const ls = wrap(x, text, maxW); if (ls.length <= n) return { ls, px: f }; }
    if (!record) return { ls: [], px: fnt(x, wt, sizes[sizes.length - 1], fam) };
    /* a heading is never shortened: it fits whole at one of its sizes, or the image records a cut */
    const px = fnt(x, wt, sizes[sizes.length - 1], fam), ls = whole(x, text, maxW, n, false);
    if (!ls) CUTS.push(String(text).slice(0, 120)); return { ls: ls || [], px };
  }
  /* a published figure in the accent face: one line at the largest size that holds it, else two lines (never cut) */
  function bigFig(x, t, maxW, sizes = [38, 34, 30]) {
    for (const px of sizes) { const f = fnt(x, 600, px, MONO), ls = whole(x, t, maxW, 1, false); if (ls) return { ls, px: role("key", f), lh: Math.round(f * 1.2) }; }
    const f = fnt(x, 600, sizes[sizes.length - 1], MONO), ls = whole(x, t, maxW, 2, false) || whole(x, t, maxW, 3, false) || clamp(x, t, maxW, 3); return { ls, px: role("key", f), lh: Math.round(f * 1.2) };
  }
  function lines(x, ls, X, Y, lh) { ls.forEach((l, i) => x.fillText(l, X, Y + i * lh)); return Y + ls.length * lh; }
  /* a paragraph from its first baseline Y, in the current fill colour: as many lines as fit with the last baseline above
     `limit` (at most n); returns the y just under it */
  function para(x, text, X, Y, maxW, px, lh, n, limit, wt = 500, fam = SANS) {
    /* whole at its size, else a step or two smaller (never under the image's floor), else clamp records it */
    let last = 0;
    for (const d of [0, 2, 3]) {
      /* at the image's floor a smaller step is the same size: it only gains the extra line */
      const f = fnt(x, wt, Math.max(px - d, 18), fam), lh2 = Math.max(Math.round(lh * f / Math.max(px, f)), Math.round(f * 1.25));
      if (f === last && d !== 2) continue; last = f;
      const k = Y > limit ? 0 : Math.min(n + (d ? 1 : 0), Math.floor((limit - Y) / lh2) + 1);
      if (!k) return Y - f;
      const ls = whole(x, text, maxW, k);
      if (ls) return lines(x, ls, X, Y, lh2) - lh2 + Math.round(f * 0.45);
    }
    const f = fnt(x, wt, px, fam); lh = Math.max(lh, Math.round(f * 1.25));
    const k = Y > limit ? 0 : Math.min(n, Math.floor((limit - Y) / lh) + 1);
    return k ? lines(x, clamp(x, text, maxW, k), X, Y, lh) - lh + Math.round(f * 0.45) : Y - f;
  }
  function rr(x, X, Y, w2, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w2, Y, X + w2, Y + h, r); x.arcTo(X + w2, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w2, Y, r); x.closePath(); }
  const IMG = new Map();
  function img(src) {
    if (!IMG.has(src)) IMG.set(src, new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }));
    return IMG.get(src);
  }
  const iconSrc = (c) => c.icon ? `${D.base}assets/icons/${c.id}.png` : null;
  const logoSrc = () => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(D.logo_svg.replace(' class="logo"', ' xmlns="http://www.w3.org/2000/svg"'));
  /* a chain's mark: its icon, else its initial on the stage colour (a letter, not text to read: outside the size floor) */
  async function mark(x, c, X, Y, s) {
    const i = iconSrc(c) && await img(iconSrc(c));
    if (i) { x.save(); rr(x, X, Y, s, s, s * 0.22); x.clip(); x.drawImage(i, X, Y, s, s); x.restore(); return; }
    x.fillStyle = SBG[c.stage]; rr(x, X, Y, s, s, s * 0.22); x.fill();
    x.fillStyle = SFG[c.stage]; x.font = `600 ${Math.round(s * 0.5)}px ${HEAD}`; x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText((c.ticker || c.name).slice(0, 1).toUpperCase(), X + s / 2, Y + s / 2 + 1); x.textAlign = "left"; x.textBaseline = "alphabetic";
  }
  function pill(x, s, X, Y, h, withName, px) {
    const t = withName ? `${s} · ${stageName(s)}` : String(s);
    fnt(x, 600, px || Math.round(h * 0.5), withName ? SANS : MONO);
    const tw = x.measureText(t).width + h * 0.8;
    x.fillStyle = SBG[s]; rr(x, X, Y, tw, h, h / 2); x.fill();
    x.fillStyle = SFG[s]; x.textBaseline = "middle"; x.fillText(t, X + h * 0.4, Y + h / 2 + 1); x.textBaseline = "alphabetic";
    return tw;
  }
  /* the six-step scale, the current step lit; `from` (a stage change) is drawn as a dashed outline */
  function scale(x, s, X, Y, wd, h, from) {
    const g = 6, cw = (wd - g * 5) / 6;
    for (let i = 0; i < 6; i++) {
      x.fillStyle = i === s ? SBG[i] : i < s ? SBG[i] + "88" : "#23222c"; rr(x, X + i * (cw + g), Y, cw, h, 6); x.fill();
      if (i === from) { x.strokeStyle = C.acc2; x.lineWidth = 3; x.setLineDash([7, 5]); rr(x, X + i * (cw + g) + 1.5, Y + 1.5, cw - 3, h - 3, 6); x.stroke(); x.setLineDash([]); }
      fnt(x, 600, Math.round(h * 0.42), MONO); x.fillStyle = i === s ? SFG[i] : C.ink3; x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText(String(i), X + i * (cw + g) + cw / 2, Y + h / 2 + 1);
    }
    x.textAlign = "left"; x.textBaseline = "alphabetic";
  }
  /* flat colour, no gradient: a link card stays near 100 KB instead of 600 (every pixel of a gradient is its own colour) */
  /* the tallest empty band between the first and the last thing drawn, as a share of the height (专页 12-10: a square news
     image had ~500 px of nothing in the middle; the browser tests keep it under a limit for every image) */
  function band(x, W2, H) {
    const d = x.getImageData(0, 0, W2, H).data, b = [parseInt(C.bg.slice(1, 3), 16), parseInt(C.bg.slice(3, 5), 16), parseInt(C.bg.slice(5, 7), 16)];
    let first = -1, run = 0, max = 0, start = 0;
    for (let r = 8; r < H; r++) {
      let empty = true;
      for (let c = 0, i = r * W2 * 4; c < W2; c += 2, i += 8) if (Math.abs(d[i] - b[0]) + Math.abs(d[i + 1] - b[1]) + Math.abs(d[i + 2] - b[2]) > 24) { empty = false; break; }
      if (empty) { if (first >= 0) run++; } else { if (first < 0) first = r; else if (run > max) { max = run; start = r - run; } run = 0; }
    }
    return { max, start };
  }
  /* content that ends high leaves its room under it: move it down by half the gap, so it sits between the head and the foot */
  function settle(x, W2, H) {
    let b = band(x, W2, H);
    if (b.max / H > 0.15 && b.start > HEADY + 4 && b.start + b.max >= FOOTY - 24) {
      const sh = Math.floor(b.max / 2), im = x.getImageData(0, HEADY, W2, b.start - HEADY);
      x.fillStyle = C.bg; x.fillRect(0, HEADY, W2, b.start - HEADY + sh); x.putImageData(im, 0, HEADY + sh); b = band(x, W2, H);
    }
    return Math.round(b.max / H * 1000) / 1000;
  }
  function bg(x, W2, H) {
    x.fillStyle = C.bg; x.fillRect(0, 0, W2, H);
    x.fillStyle = C.acc; x.fillRect(0, 0, W2, 6);
  }
  /* the head: our mark and name (and the image's kind), the date on the right */
  async function head(x, W2, pad, date, eyebrow) {
    const l = await img(logoSrc()), s = Math.round(pad * 0.62);
    if (l) x.drawImage(l, pad, pad - 4, s, s);
    fnt(x, 600, Math.round(s * 0.52), MONO); x.fillStyle = C.acc2;
    const dw = date ? x.measureText(date).width + 24 : 0;
    x.fillText(clamp(x, w("brand") + (eyebrow ? `  ·  ${eyebrow}` : ""), W2 - pad * 2 - s - 14 - dw, 1)[0], pad + s + 14, pad - 4 + s * 0.68);
    if (date) { x.textAlign = "right"; x.fillStyle = C.ink3; x.fillText(date, W2 - pad, pad - 4 + s * 0.68); x.textAlign = "left"; }
    HEADY = pad + s + 10; return HEADY;
  }
  /* the foot every image carries, in small type under the content: the hook and the address it lands on, where to report a
     missing or misplaced chain (images to post), then our source, date, version and licence (always) and the maker's name */
  function foot(x, W2, H, pad, o) {
    const [fs, fa, small] = { og: [24, 19, 17], x: [30, 24, 24], tg: [30, 24, 22] }[SZ] || [24, 19, 17];
    let y = H - Math.round(pad * 0.8);
    fnt(x, 500, small, SANS); x.fillStyle = C.ink3;
    const credit = clamp(x, [w("src"), w("checked")(fmtDate(D.asof)), w("ver")(D.release.data_version), w("lic")].join(" · "), W2 - pad * 2, 1)[0];
    x.fillText(credit, pad, y);
    if (o.by) { /* the maker's name on the credit line, or on its own line above when both do not fit */
      const cw = x.measureText(credit).width; fnt(x, 600, small, SANS); const by = clamp(x, w("by")(o.by), W2 - pad * 2, 1)[0];
      if (pad + cw + 24 + x.measureText(by).width > W2 - pad) y -= Math.round(Math.max(small, FLOOR) * 1.5);
      x.textAlign = "right"; x.fillStyle = C.ink2; x.fillText(by, W2 - pad, y); x.textAlign = "left"; }
    y -= Math.round(Math.max(small, FLOOR) * 1.45);
    /* an address on two lines breaks only after / ? , or & (never inside a name); a second line that does not fit is a cut */
    const split = (a) => { const mw = W2 - pad * 2; if (x.measureText(a).width <= mw) return [a, ""];
      let i = a.length; while (i > 1 && (x.measureText(a.slice(0, i)).width > mw || !/[\/?,&]/.test(a[i - 1]))) i--;
      const b = a.slice(i); if (x.measureText(b).width > mw) CUTS.push(a.slice(0, 120)); return [a.slice(0, i), b]; };
    if (o.fix !== false) { fnt(x, 500, small, SANS); const f = `${w("fix")} `, fw = x.measureText(f).width; fnt(x, 500, small, MONO); const fa2 = pageAddr(o.fixId ? `fix/?c=${window.PQShort ? window.PQShort.of(o.fixId) : o.fixId}` : "fix/");
      /* the address beside its label on one line, its letters 1 px closer when that is what it takes */
      let one = fw + x.measureText(fa2).width <= W2 - pad * 2;
      if (!one && "letterSpacing" in x) { x.letterSpacing = "-1px"; one = fw + x.measureText(fa2).width <= W2 - pad * 2; if (!one) x.letterSpacing = "0px"; }
      x.fillStyle = C.ink2; const lhF = Math.round(Math.max(small, FLOOR) * 1.4);
      if (one) { x.fillText(fa2, pad + fw, y); if ("letterSpacing" in x) x.letterSpacing = "0px"; } else { const [f1, f2] = split(fa2); if (f2) { x.fillText(f2, pad, y); y -= lhF; } x.fillText(f1, pad, y); y -= lhF; }
      fnt(x, 500, small, SANS); x.fillStyle = C.ink3; x.fillText(f, pad, y); y -= Math.round(Math.max(small, FLOOR) * 1.45); }
    /* the address on one line (专页 12-10): at its size, its letters 1 px closer, then the image's floor size; else two */
    let a1 = null, a2 = "";
    for (const [px, ls] of [[fa, 0], [fa, -1], [Math.max(FLOOR, fa - 2), 0], [Math.max(FLOOR, fa - 2), -1]]) {
      fnt(x, 500, px, MONO); if ("letterSpacing" in x) x.letterSpacing = `${ls}px`; else if (ls) continue;
      if (x.measureText(o.addr).width <= W2 - pad * 2) { a1 = o.addr; break; } }
    if (a1 == null) { fnt(x, 500, fa, MONO); if ("letterSpacing" in x) x.letterSpacing = "0px"; [a1, a2] = split(o.addr); }
    x.fillStyle = C.ink2; SHOWN.add(`addr:${o.addr}`); SHOWN.add(`addr-lines:${a2 ? 2 : 1}`);
    if (a2) { x.fillText(a2, pad, y); y -= Math.round(Math.max(fa, FLOOR) * 1.3); }
    x.fillText(a1, pad, y); if ("letterSpacing" in x) x.letterSpacing = "0px";
    y -= Math.round(Math.max(fa, FLOOR) * 1.38);
    /* the hook (the question that points back to the site) is a key line: at least 9 px on a 360-px screen (专页 12-10),
       on two lines rather than cut */
    const hpx = role("hook", fnt(x, 600, fs, SANS)), hk = o.hook + " →", hlh = Math.round(hpx * 1.2); x.fillStyle = C.acc;
    const hL = whole(x, hk, W2 - pad * 2, 1) || whole(x, hk, W2 - pad * 2, 2) || clamp(x, hk, W2 - pad * 2, 2);
    for (let i = hL.length - 1; i >= 0; i--) { x.fillText(hL[i], pad, y); if (i) y -= hlh; }
    y -= Math.round(hpx * 1.1);
    x.strokeStyle = C.line; x.lineWidth = 2; x.beginPath(); x.moveTo(pad, y); x.lineTo(W2 - pad, y); x.stroke();
    FOOTY = y; return y - 14; /* the lowest y the body may use */
  }
  /* the name row of one chain: its mark, name and ticker; returns the y under it */
  async function nameRow(x, c, X, Y, ms, px, maxW) {
    await mark(x, c, X, Y, ms);
    const minH = { x: 34, tg: 30 }[SZ] || 0, sz = [px, px - 4, px - 8, px - 12, px - 16].filter((v) => v >= Math.min(px, minH));
    const nf = fit(x, name(c), maxW - ms - 18, 1, sz, 600, HEAD, false);
    if (!nf.ls.length) { /* a long name: two lines at the smallest headline size, no tag or ticker beside it */
      const n2 = fit(x, name(c), maxW - ms - 18, 2, [sz[sz.length - 1]], 600, HEAD); role("head", n2.px); x.fillStyle = C.ink;
      const lh = Math.round(n2.px * 1.12); lines(x, n2.ls, X + ms + 16, Y + n2.px * 0.85, lh); return Math.max(Y + ms, Y + n2.px * 0.85 + lh + Math.round(n2.px * 0.3)); }
    role("head", nf.px); x.fillStyle = C.ink;
    const nm = nf.ls[0] || ""; x.fillText(nm, X + ms + 16, Y + ms * 0.72);
    const nw = x.measureText(nm).width;
    let tx = X + ms + 16 + nw + 16;
    /* first listed in the last 14 days (the site's "New" tag): an outlined tag right after the name, before the ticker */
    if (c.listed && Date.parse(D.asof) - Date.parse(c.listed) <= 14 * 864e5) {
      const fs = fnt(x, 600, Math.round(px * 0.42), SANS), t = w("new_b"), tw = x.measureText(t).width + fs, th = Math.round(fs * 1.6);
      if (tx + tw <= X + maxW) { SHOWN.add(`new:${c.id}`); x.strokeStyle = C.acc; x.lineWidth = 2; rr(x, tx, Y + ms * 0.72 - fs * 1.15, tw, th, th / 2); x.stroke(); x.fillStyle = C.acc; x.fillText(t, tx + fs / 2, Y + ms * 0.72 - fs * 0.05); tx += tw + 16; }
    }
    if (c.ticker) { fnt(x, 500, Math.round(px * 0.55), MONO); x.fillStyle = C.ink3; if (tx + x.measureText(c.ticker).width <= X + maxW) x.fillText(c.ticker, tx, Y + ms * 0.72); }
    return Y + ms;
  }
  /* chains as icon + name, wrapping; at most n lines, the rest as "+N more"; returns the y under them */
  async function chips(x, cs, X, Y, maxW, ic, fs, n) {
    const gap = Math.round(ic * 0.5), lh = ic + Math.round(ic * 0.3);
    fnt(x, 500, fs, SANS);
    const wd = (c) => ic + 8 + x.measureText(name(c)).width + gap;
    let px = 0, ln = 0; const pos = [];
    for (const c of cs) { if (px + wd(c) > maxW && px > 0) { px = 0; ln++; } if (ln >= n) break; pos.push([c, px, ln]); px += wd(c); }
    let rest = cs.length - pos.length;
    while (rest && pos.length) { const [c, lx, ll] = pos[pos.length - 1]; if (ll < n - 1 || lx + wd(c) + x.measureText(w("more")(rest)).width <= maxW) break; pos.pop(); rest++; }
    for (const [c, cx, cl] of pos) { await mark(x, c, X + cx, Y + cl * lh, ic); fnt(x, 500, fs, SANS); x.fillStyle = C.ink; x.fillText(name(c), X + cx + ic + 8, Y + cl * lh + ic * 0.72); }
    const last = pos[pos.length - 1];
    if (rest) { fnt(x, 500, fs, SANS); x.fillStyle = C.ink3; x.fillText(w("more")(rest), X + (last ? last[1] + wd(last[0]) : 0), Y + (last ? last[2] : 0) * lh + ic * 0.72); }
    return Y + ((last ? last[2] : 0) + 1) * lh;
  }

  /* ---------- meta: each image's top line (what it means for holders), the hook and the address it lands on ----------
     /make/ posts the same top line and hook as the text under the image (app.js, mkText) */
  function meta(j) {
    if (j.kind === "chain" || j.kind === "card") { const c = chainOf(j.id); return { line: hold(c), hook: hookOf(c), addr: pageAddr(`chains/${c.id}/`), fixId: c.id }; }
    if (j.kind === "flash") { const f = flashOf(j.e); if (!f) return { line: "", hook: w("hook_flash"), addr: pageAddr("changes/") }; const c = chainOf(f.id);
      /* new progress (0.7.8 item 13): the progress line itself is the headline; src is who published it */
      return { line: f.kind === "stage" ? L("fl_now")(f.to, stageName(f.to)) : T(f), sub: hold(c, true), src: f.kind === "stage" || !f.url ? "" : pubOf(f.url, c), hook: w("hook_flash"), addr: pageAddr(`chains/${c.id}/`), f, c, fixId: c.id }; }
    if (j.kind === "number") { const n = numOf(j.n); return { line: n.line, hook: n.id.startsWith("expo-") ? w("hook_num_expo") : w("hook_num"), addr: pageAddr(n.land), n, fixId: n.id.startsWith("expo-") ? n.id.slice(5) : undefined }; }
    if (j.kind === "compare") { const cs = (j.ids || []).map(chainOf).filter(Boolean).slice(0, 4);
      return { line: w("t_use")(cs.filter(canUse).length, cs.length), hook: w("cmp_hook"), addr: j.addr || pageAddr(cs.length === 2 && cs.every((c) => top20().includes(c)) ? `compare/${cs.map((c) => c.id).join("-vs-")}/` : `compare/?c=${cs.map((c) => window.PQShort ? window.PQShort.of(c.id) : c.id).join(",")}`), cs }; }
    if (j.kind === "designer") { const cs = (j.ids || []).map(chainOf).filter(Boolean);
      return { line: L("dzp_lede")(j.n, (j.g || []).length, cs.length), hook: w("hook_dz"), addr: pageAddr(`designers/${j.slug}/`), cs }; }
    if (j.kind === "gov") { const up = D.chains.filter((c) => c.category === "needs_upgrade");
      return { line: w("gov_t"), sub: w("gov_s1"), sub2: w("gov_s2")(up.filter((c) => c.stage < 5).length, up.length), hook: w("hook_gov"), addr: pageAddr("official/") }; }
    const ids = scopeIds(j);
    return { line: titleFor(j, ids), hook: w("hook_list")(D.chain_count), addr: j.addr || (j.scope === "top20" ? pageAddr("view/top-20/") : j.scope === "native" ? pageAddr("view/cat-native/") : pageAddr("make/")), ids };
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
    /* a definition under the title: whole, or its first whole sentences */
    if (j.sub) { const sw = W2 - pad * 2 - numW - 40; let sb = null, sp = 20;
      for (const px of [22, 21, 20]) { sp = fnt(x, 500, px, SANS); sb = whole(x, j.sub, sw, 3, false); if (sb) break; }
      if (!sb) sb = clamp(x, j.sub, sw, 3);
      x.fillStyle = C.ink2; y = lines(x, sb, pad, y + 6, Math.round(sp * 1.4)); }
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

  /* a signature designer (0.7.8 §6): the name and the affiliation at submission, the NIST signature submissions with the
     round each reached (NIST's record, as the designers page states it), and the tracked chains using those schemes with
     their stages (this site's data). j: {n, a, g: [[scheme, step, fips, published]], ids, slug}; no judgement, only the record */
  async function drawDesigner(x, W2, H, j) {
    bg(x, W2, H); const land = W2 > H, pad = land ? 52 : 60, CW = W2 - pad * 2;
    let y = await head(x, W2, pad, fmtDate(D.asof), w("dz_eye"));
    const bottom = foot(x, W2, H, pad, { hook: w("hook_dz"), addr: pageAddr(`designers/${j.slug}/`), by: j.by, fix: false });
    const t = fit(x, j.n, CW, 1, [56, 52, 48, 44, 40], 600, HEAD); role("key", t.px); x.fillStyle = C.ink;
    y = lines(x, t.ls, pad, y + t.px * 1.15, Math.round(t.px * 1.2));
    /* the affiliation at submission, whole: on one line, else two (three on the square); the longest in NIST's record is 197 characters */
    if (j.a) { const s = `${w("dz_at")}${zh() ? "：" : ": "}${j.a}`; let ls = null, px = 20;
      for (const n of land ? [1, 2] : [1, 2, 3]) { for (const q of [22, 20]) { px = fnt(x, 500, q, SANS); ls = whole(x, s, CW, n, false); if (ls) break; } if (ls) break; }
      if (!ls) ls = clamp(x, s, CW, land ? 2 : 3);
      x.fillStyle = C.ink2; y = lines(x, ls, pad, y + 2, Math.round(px * 1.35)); }
    const st = (g) => (g[1] === "standard" ? `${g[2]} · ${L(g[3] ? "dz_pub" : "dz_drafting")}` : L("dz_step")[g[1]]);
    const cs = (j.ids || []).map(chainOf).filter(Boolean);
    const lab = (s, X, Y, mw) => { fnt(x, 600, land ? 20 : 22, SANS); x.fillStyle = C.ink3; x.fillText(clamp(x, s, mw, 1)[0], X, Y); };
    /* each submission on its own lines: the name, then the round it reached and how many signed it (one line, else two);
       the ones that do not fit are counted ("and 2 more"), never cut. Y is the first name's baseline */
    const subs = (X, Y, mw, lim) => {
      const p1 = fnt(x, 600, land ? 24 : 26, SANS), l1 = Math.round(p1 * 1.3), p2 = fnt(x, 500, land ? 20 : 22, SANS), l2 = Math.round(p2 * 1.35), gap = 12;
      const rows = j.g.map((g) => { fnt(x, 500, p2, SANS); const d = `${st(g)} · ${w("dz_team")(g[4])}`; return [g[0], whole(x, d, mw, 1, false) || whole(x, d, mw, 2, false) || clamp(x, d, mw, 2)]; });
      const ends = []; let yy = Y; for (const r of rows) { ends.push(yy + l1 + (r[1].length - 1) * l2 + Math.round(p2 * 0.3)); yy += l1 + r[1].length * l2 + gap; }
      let n = ends.filter((e) => e <= lim).length;
      if (n < rows.length) while (n > 1 && ends[n - 1] + l2 > lim) n--;
      yy = Y;
      for (const [name, ls] of rows.slice(0, n)) { fnt(x, 600, p1, SANS); x.fillStyle = C.ink; x.fillText(clamp(x, name, mw, 1)[0], X, yy);
        fnt(x, 500, p2, SANS); x.fillStyle = C.ink2; lines(x, ls, X, yy + l1, l2); yy += l1 + ls.length * l2 + gap; }
      if (n < rows.length) { fnt(x, 500, p2, SANS); x.fillStyle = C.ink3; x.fillText(w("dz_more")(rows.length - n), X, yy - gap + Math.round(p2 * 0.4)); }
      return yy;
    };
    /* the tracked chains using these schemes: how many, then each with its stage (highest first); the rest counted. Y is the top */
    const chains = (X, Y, mw, lim) => {
      const num = String(cs.length), np = fnt(x, 600, 60, MONO); x.fillStyle = C.acc; x.fillText(num, X, Y + np * 0.85);
      const nw = x.measureText(num).width + 14, lp = fnt(x, 500, land ? 20 : 22, SANS), lt = w(cs.length === 1 ? "dz_n1" : "dz_n");
      x.fillStyle = C.ink2; lines(x, whole(x, lt, mw - nw, 2, false) || clamp(x, lt, mw - nw, 2), X + nw, Y + np * 0.4, Math.round(lp * 1.3));
      let yy = Y + np + 36; const px = fnt(x, 500, land ? 22 : 24, SANS), lh = Math.round(px * 1.5);
      if (!cs.length) { x.fillStyle = C.ink3; para(x, w("dz_none"), X, yy, mw, px, Math.round(px * 1.4), 2, lim); return; }
      let n = Math.min(cs.length, Math.max(1, Math.floor((lim - yy) / lh) + 1)); if (n < cs.length) n = Math.max(1, n - 1);
      cs.slice(0, n).forEach((c, i) => { const nm = zh() && c.zh_name ? c.zh_name : c.name, sg = `${L("stage_word")} ${c.stage}`;
        fnt(x, 500, px, SANS); const sw = x.measureText(sg).width; x.fillStyle = C.ink2; x.textAlign = "right"; x.fillText(sg, X + mw, yy + i * lh); x.textAlign = "left";
        fnt(x, 600, px, SANS); x.fillStyle = C.ink; x.fillText(clamp(x, nm, mw - sw - 16, 1)[0], X, yy + i * lh); });
      if (n < cs.length) { fnt(x, 500, px, SANS); x.fillStyle = C.ink3; x.fillText(w("dz_more")(cs.length - n), X, yy + n * lh); }
    };
    const top = y + 26;
    if (land) {
      const LW = Math.round(CW * 0.6), R0 = pad + LW + 40, RW = W2 - R0 - pad;
      lab(w("dz_subs")(j.g.length), pad, top + 18, LW); subs(pad, top + 58, LW, bottom - 14);
      chains(R0, top, RW, bottom - 14);
    } else {
      lab(w("dz_subs")(j.g.length), pad, top + 18, CW);
      const mid = subs(pad, top + 58, CW, top + 58 + Math.round((bottom - top) * 0.5));
      chains(pad, mid + 14, CW, bottom - 14);
    }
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

  /* one chain: the top line for holders, then the stage, use today, scheme, what is still exposed and what to watch next */
  async function drawChain(x, W2, H, j) {
    const c = chainOf(j.id), m = meta(j); bg(x, W2, H);
    const land = W2 > H, pad = land ? 48 : 60;
    let y = await head(x, W2, pad, fmtDate(c.reviewed));
    const bottom = foot(x, W2, H, pad, { hook: m.hook, addr: m.addr, by: j.by, fix: SZ !== "og", fixId: m.fixId });
    const ex = exposed(c), dl = deadline(c), nx = nextStep(c);
    const lab = (t, X, Y) => { fnt(x, 600, land ? 21 : 22, SANS); x.fillStyle = C.ink3; x.fillText(t, X, Y); };
    if (land) {
      /* left: name, the top line, the scale and stage, the scheme; right (the wider column, for the longest text): what a
         holder can do today, still exposed, next */
      const L0 = pad, LW = 452, R0 = pad + LW + 44, RW = W2 - R0 - pad;
      let ly = await nameRow(x, c, L0, y + 6, 54, 40, LW) + 12;
      const t0 = fit(x, hold(c, true), LW, 2, [34, 32, 30], 600, HEAD, false), t1 = t0.ls.length ? t0 : fit(x, hold(c, true), LW, 3, [32, 30], 600, HEAD, false), t = t1.ls.length ? t1 : fit(x, hold(c, true), LW, 4, [30], 600, HEAD); role("key", t.px); x.fillStyle = useCol(c);
      ly = lines(x, t.ls, L0, ly + t.px, Math.round(t.px * 1.2)) - Math.round(t.px * 0.2) + 14;
      scale(x, c.stage, L0, ly, LW, 38); ly += 38 + 32;
      role("key", fnt(x, 600, 30, SANS)); x.fillStyle = C.ink; x.fillText(clamp(x, `${L("stage_word")} ${c.stage} · ${stageName(c.stage)}`, LW, 1)[0], L0, ly);
      /* the scheme under the stage when it fits there whole, else first in the right column */
      ly += 34; const sch = scheme(c), sf = fnt(x, 500, 22, SANS), kL = Math.floor((bottom - 4 - (ly + 40)) / Math.max(29, Math.round(sf * 1.25))) + 1;
      const schL = kL >= 1 && whole(x, sch, LW, Math.min(3, kL));
      if (schL) { lab(w("s03"), L0, ly + 8); x.fillStyle = C.ink; para(x, sch, L0, ly + 40, LW, 22, 29, 3, bottom - 4); }
      let ry = y + 24;
      /* each part shows whole or not at all (its label too): a figure in the accent face, its text, its source */
      const fitsR = (text, n, top, lim) => { const f = fnt(x, 500, 23, SANS), lh = Math.max(30, Math.round(f * 1.25)), k = Math.min(n, Math.floor((lim - top) / lh) + 1);
        return k >= 1 ? whole(x, text, RW, k) : null; };
      const srcH = (src) => { if (!src) return 0; const sf = fnt(x, 500, 19, SANS); return 24 + (whole(x, srcLine(src), RW, 1, false) ? 1 : 2) * Math.round(sf * 1.25); };
      const figH = (big) => { if (!big) return 0; const b = bigFig(x, big, RW); return 42 + (b.ls.length - 1) * b.lh; };
      const block = (label, text, n, src, big, lim = bottom, opt = false) => {
        if (ry + 60 > bottom) { if (!opt) CUTS.push(String(text || big).slice(0, 120)); return; }
        const bh = figH(big), sh = srcH(src), tl = text ? fitsR(text, n, ry + 34 + bh, lim - sh) : null;
        if (!tl && text && !opt) CUTS.push(String(text).slice(0, 120));
        if (!tl && !big) return;
        lab(label, R0, ry); ry += 34;
        if (big) { const b = bigFig(x, big, RW); x.fillStyle = C.acc; b.ls.forEach((l, i) => x.fillText(l, R0, ry + 6 + i * b.lh)); ry += bh; }
        if (tl) { x.fillStyle = C.ink; ry = para(x, text, R0, ry, RW, 23, 30, tl.length, bottom); } else ry -= 16;
        if (src && ry + 24 <= bottom) { const sf = fnt(x, 500, 19, SANS), sl = Math.round(sf * 1.25); x.fillStyle = C.ink3; ry = lines(x, clamp(x, srcLine(src), RW, 2), R0, ry + 24, sl) - sl + 2; SHOWN.add(`expo-src:${c.id}`); }
        ry += 40;
      };
      if (!schL) block(w("s03"), sch, 3, "");
      /* what is still exposed keeps room for its figure and source; today's text takes the rest (its lead claim when that is
         all that fits), and the figure's own sentence shows when it still fits whole */
      const exL = (() => { if (!ex.text || ex.big) return ex.big ? 0 : 1; fnt(x, 500, 23, SANS); const l = whole(x, ex.text, RW, 4); return l ? l.length : 4; })();
      const exMin = 34 + figH(ex.big) + exL * 30 + srcH(ex.src) + 40;
      block(w("s02"), FACT.today(c), 6, "", null, bottom - exMin, true);
      block(w("s04"), ex.text, 4, ex.src, ex.big, bottom, !!ex.big);
      if (nx) { fnt(x, 500, 23, SANS); if (whole(x, nx, RW, Math.min(3, Math.floor((bottom - ry - 34) / 30) + 1))) block(w("s05"), nx, 3, ""); }
      return;
    }
    /* square: down the page, each part only while it fits */
    const full = W2 - pad * 2;
    y = await nameRow(x, c, pad, y + 10, 64, 52, full) + 14;
    const t = fit(x, hold(c, true), full, 2, [38, 34, 32, 30], 600, HEAD); role("key", t.px); x.fillStyle = useCol(c);
    y = lines(x, t.ls, pad, y + t.px, Math.round(t.px * 1.22)) - Math.round(t.px * 0.22) + 22;
    scale(x, c.stage, pad, y, full, 46); y += 46 + 38;
    role("key", fnt(x, 600, 28, SANS)); x.fillStyle = C.ink; x.fillText(`${L("stage_word")} ${c.stage} · ${stageName(c.stage)}`, pad, y); y += 8;
    const sec = (label, draw) => { if (y + 80 > bottom) return; y += 38; lab(label, pad, y); y += 34; y = draw(y); };
    sec(w("s02"), (Y) => { x.fillStyle = C.ink2; return para(x, FACT.today(c), pad, Y, full, 24, 32, 2, bottom); });
    sec(w("s03"), (Y) => { x.fillStyle = C.ink; return para(x, scheme(c), pad, Y, full, 25, 33, 2, bottom); });
    sec(w("s04"), (Y) => { let yy = Y; if (ex.big) { role("key", fit(x, ex.big, full, 1, [44, 40, 36, 32], 600, MONO).px); x.fillStyle = C.acc; x.fillText(ex.big, pad, yy + 8); yy += 50; }
      x.fillStyle = C.ink; yy = para(x, ex.text, pad, yy, full, 25, 33, ex.big ? 1 : 2, bottom - (ex.src ? 32 : 0));
      if (ex.src && yy + 30 <= bottom) { fnt(x, 500, 22, SANS); x.fillStyle = C.ink3; x.fillText(clamp(x, srcLine(ex.src), full, 1)[0], pad, yy + 28); yy += 32; SHOWN.add(`expo-src:${c.id}`); } return yy; });
    if (nx && y + 72 + 2 * 33 <= bottom + 33) { fnt(x, 500, 25, SANS); if (whole(x, nx, full, Math.min(2, Math.floor((bottom - y - 72) / 33) + 1))) sec(w("s05"), (Y) => { x.fillStyle = C.ink; return para(x, nx, pad, Y, full, 25, 33, 2, bottom); }); }
    /* a fact about government systems, labelled as such; never this chain's deadline (专页 12-10) */
    if (dl && y + 70 <= bottom) { fnt(x, 500, 22, SANS); x.fillStyle = C.ink3; lines(x, clamp(x, `${w("s06")}${CO()}${dl.text}`, full, 2), pad, y + 44, 30); }
  }

  /* a stage change or a new milestone (the news moment, requirement §8): what changed, what it means for holders, the reason and its source */
  async function drawFlash(x, W2, H, j) {
    const m = meta(j); bg(x, W2, H);
    const land = W2 > H, pad = land ? 48 : 60, full = W2 - pad * 2;
    if (!m.f) { await head(x, W2, pad, fmtDate(D.asof)); foot(x, W2, H, pad, { hook: m.hook, addr: m.addr, by: j.by, fix: SZ !== "og", fixId: m.fixId }); return; }
    const { f, c } = m;
    let y = await head(x, W2, pad, fmtDate(f.date), f.kind === "stage" ? w("e_stage") : w("e_event"));
    const bottom = foot(x, W2, H, pad, { hook: m.hook, addr: m.addr, by: j.by, fix: SZ !== "og", fixId: m.fixId });
    y = await nameRow(x, c, pad, y + 8, land ? 54 : 64, land ? 40 : 50, full) + (land ? 10 : 18);
    if (f.kind !== "stage") return drawProgress(x, W2, H, m, land, pad, full, y, bottom);
    /* the top line: "Now at stage N: name", then what it means for holders */
    const t = fit(x, m.line, full, 1, land ? [40, 36, 32, 30] : [46, 42, 38, 34], 600, HEAD); role("key", t.px); x.fillStyle = C.acc;
    y = lines(x, t.ls, pad, y + t.px, t.px) - Math.round(t.px * 0.7);
    const h2s = land ? [28, 26, 24] : [32, 30, 28], h21 = fit(x, m.sub, full, 1, h2s, 600, HEAD, false), h2 = h21.ls.length ? h21 : fit(x, m.sub, full, 2, h2s, 600, HEAD), h2l = h2.ls.length > 1 ? Math.round(h2.px * 1.2) : h2.px; x.fillStyle = useCol(c);
    y = lines(x, h2.ls, pad, y + Math.round(h2.px * 1.5), h2l) - Math.round(h2.px * 0.7) + (land ? 22 : 30);
    const sw = land ? 520 : full, sh = land ? 38 : 46;
    scale(x, f.kind === "stage" ? f.to : c.stage, pad, y, sw, sh, f.kind === "stage" ? f.from : undefined);
    if (f.kind === "stage") { role("key", fnt(x, 600, 30, MONO)); x.fillStyle = C.acc2; const mv = w("moved")(f.from, f.to);
      if (land) x.fillText(mv, pad + sw + 28, y + sh * 0.72); else { x.fillText(mv, pad, y + sh + 42); y += 52; } }
    y += sh;
    /* the reason, as the stage history (or the chain's timeline) says it, and its source */
    const src = f.url ? `${w("src_l")}${srcOf(pubOf(f.url, chainOf(f.id)))}` : "";
    x.fillStyle = C.ink; y = para(x, T(f), pad, y + (land ? 38 : 46), full, land ? 23 : 25, land ? 30 : 34, land ? 3 : 6, bottom - (src ? 34 : 0));
    if (src && y + 28 <= bottom) { fnt(x, 500, land ? 20 : 22, SANS); x.fillStyle = C.ink3; x.fillText(clamp(x, src, full, 1)[0], pad, y + 30); y += 30; }
    /* the square has room: what it means for holders today, and what to watch next, each only whole */
    if (!land) for (const [label, text] of [[w("s02"), FACT.today(c)], [w("s05"), nextStep(c)]]) {
      if (!text) continue; fnt(x, 500, 25, SANS); const top = y + 50 + 36, k = Math.floor((bottom - top) / 34) + 1;
      if (k < 1 || !whole(x, text, full, Math.min(4, k))) continue;
      y += 50; fnt(x, 600, 22, SANS); x.fillStyle = C.ink3; x.fillText(label, pad, y); x.fillStyle = C.ink; y = para(x, text, pad, y + 36, full, 25, 34, 4, bottom);
    }
  }

  /* new progress (0.7.8 item 13): the progress line is the headline, whole, at the largest size that holds it; then its
     date and who published it; then the chain's stage today, with no arrow (no stage moved) */
  function drawProgress(x, W2, H, m, land, pad, full, y, bottom) {
    const { f, c } = m, sizes = land ? [38, 36, 34] : [44, 42, 40, 38, 36, 34, 32, 30];
    let t = null;
    for (const n of land ? [2, 3, 4, 5] : [3, 4, 5, 6, 7]) { const r = fit(x, m.line, full, n, sizes, 600, HEAD, false); if (r.ls.length) { t = r; break; } }
    if (!t) t = fit(x, m.line, full, land ? 5 : 7, sizes, 600, HEAD); /* longer still: fit records the cut and og_cards.py stops */
    role("head", t.px); x.fillStyle = C.ink;
    y = lines(x, t.ls, pad, y + t.px, Math.round(t.px * 1.22)) - Math.round(t.px * 0.22);
    fnt(x, 500, land ? 22 : 24, SANS); x.fillStyle = C.ink3;
    y += land ? 36 : 44; x.fillText(clamp(x, `${fmtDate(f.date)}${m.src ? ` · ${w("src_l")}${srcOf(m.src)}` : ""}`, full, 1)[0], pad, y);
    /* the key: the chain's stage today, beside the scale (landscape) or under it; the scale only where it has room */
    const sw = land ? 520 : full, sh = land ? 34 : 42, kpx = land ? 30 : 28, now = L("fl_now")(c.stage, stageName(c.stage));
    y += land ? 30 : 40;
    fnt(x, 600, kpx, SANS); const one = land ? whole(x, now, full - sw - 28, 1, false) : null;
    if (one && y + sh <= bottom) { scale(x, c.stage, pad, y, sw, sh); fnt(x, 600, kpx, SANS); role("key", kpx); x.fillStyle = C.acc; x.fillText(one[0], pad + sw + 28, y + sh * 0.74); y += sh; }
    else { if (y + sh + 12 + kpx <= bottom) { scale(x, c.stage, pad, y, sw, sh); y += sh + 12; }
      fnt(x, 600, kpx, SANS); role("key", kpx); x.fillStyle = C.acc; const l = whole(x, now, full, 2, false) || clamp(x, now, full, 2);
      y = lines(x, l, pad, y + kpx, Math.round(kpx * 1.2)) - Math.round(kpx * 1.2) + 6; }
    /* the square has room: what it means for holders today, and what to watch next, each only whole */
    if (!land) for (const [label, text] of [[w("s02"), FACT.today(c)], [w("s05"), nextStep(c)]]) {
      if (!text) continue; fnt(x, 500, 25, SANS); const top = y + 50 + 36, k = Math.floor((bottom - top) / 34) + 1;
      if (k < 1 || !whole(x, text, full, Math.min(4, k))) continue;
      y += 50; fnt(x, 600, 22, SANS); x.fillStyle = C.ink3; x.fillText(label, pad, y); x.fillStyle = C.ink; y = para(x, text, pad, y + 36, full, 25, 34, 4, bottom);
    }
  }

  /* one number counted from the data (or a published figure, credited), with what it counts and the chains it counts */
  async function drawNumber(x, W2, H, j) {
    const m = meta(j), n = m.n; bg(x, W2, H);
    const land = W2 > H, pad = land ? 48 : 60, full = W2 - pad * 2;
    let y = await head(x, W2, pad, fmtDate(D.asof));
    const bottom = foot(x, W2, H, pad, { hook: m.hook, addr: m.addr, by: j.by, fix: SZ !== "og", fixId: m.fixId });
    const t0 = fit(x, n.line, full, 2, land ? [38, 36, 34] : [46, 42, 38, 34], 600, HEAD, false), t = t0.ls.length ? t0 : fit(x, n.line, full, 3, land ? [34] : [34, 32], 600, HEAD); role("head", t.px); x.fillStyle = C.ink;
    y = lines(x, t.ls, pad, y + Math.round(t.px * 1.1), Math.round(t.px * 1.2)) + (land ? 4 : 20);
    /* the number large, what it counts beside it (landscape) or under it (square) */
    /* a published figure is a phrase ("6.04 million BTC (30.2% of issued supply)"): its number goes large, and the whole
       phrase, then what was counted, is the text beside it */
    const core = (String(n.big).match(/[\d][\d.,]*\s*(?:million|billion|万|亿)?\s*枚?\s*[A-Z]{2,6}\b/) || [])[0];
    const bigT = core && core.length < n.big.length ? core.trim() : n.big;
    /* under the figure only what it adds (专页 12-10): the rest of the published figure when it brings a number the
       definition does not already give ("30.2% of issued supply"), then the definition; never the figure again */
    let rest = bigT === n.big ? "" : n.big.replace(core, "").trim().replace(/^[（(]\s*|\s*[）)]$/g, "").trim();
    if (rest && (rest.match(/\d[\d.,]*/g) || []).every((d) => String(n.what).includes(d))) rest = "";
    const what = rest ? `${zh() ? rest : rest[0].toUpperCase() + rest.slice(1)}${zh() ? "。" : ". "}${n.what}` : n.what;
    SHOWN.add(`big:${bigT}`); SHOWN.add(`what:${what}`);
    /* what was counted is drawn in full, never its first sentence alone: where even para's smallest step cannot hold it all,
       the image records a cut (para itself keeps whole sentences and would drop the definition) */
    const allIn = (px, lh, n, Y, limit) => { const f = fnt(x, 500, Math.max(px - 3, 18), SANS), lh2 = Math.max(Math.round(lh * f / Math.max(px, f)), Math.round(f * 1.25));
      const k = Math.min(n + 1, Math.floor((limit - Y) / lh2) + 1); if (!(k > 0 && whole(x, what, full, k, false))) CUTS.push(`number text: ${String(what).slice(0, 100)}`); };
    const big = fit(x, bigT, land ? 560 : full, 1, land ? [170, 150, 130, 110, 96, 84, 72, 64, 56] : [250, 220, 190, 160, 130, 110, 96], 600, MONO); role("key", big.px);
    const bw = x.measureText(bigT).width, base = y + Math.round(big.px * 0.8); x.fillStyle = C.acc; x.fillText(bigT, pad, base);
    const cs = (n.ids || []).map(chainOf).filter(Boolean).sort(byCap);
    /* 16:9: what was counted beside the figure when it fits there whole, else under it */
    if (land) { const X2 = pad + bw + 40, top = y + Math.round(big.px * 0.32); fnt(x, 500, 26, SANS);
      if (W2 - pad - X2 >= 240 && whole(x, what, W2 - pad - X2, Math.min(4, Math.floor((base - top) / 34) + 1), false)) { x.fillStyle = C.ink2; para(x, what, X2, top, W2 - pad - X2, 26, 34, 4, base); y = base + 26; }
      else { allIn(24, 32, 3, base + 44, bottom - 40); x.fillStyle = C.ink2; y = para(x, what, pad, base + 44, full, 24, 32, 3, bottom - 40) + 4; } }
    else { allIn(30, 40, 3, base + 52, bottom - 70); x.fillStyle = C.ink2; y = para(x, what, pad, base + 52, full, 30, 40, 3, bottom - 70) + 22; }
    const srcY = (yy) => Math.min(yy + 32, bottom);
    if (cs.length && !n.id.startsWith("expo-") && y + (land ? 40 : 50) <= bottom - 34) y = await chips(x, cs, pad, y, full, land ? 30 : 38, land ? 23 : 25, land ? 2 : 3);
    /* a published figure is about one chain: where that chain stands, on the scale */
    if (n.id.startsWith("expo-") && cs[0] && y + (land ? 96 : 130) <= bottom - 40) { const c0 = cs[0], sh = land ? 34 : 44;
      y += land ? 30 : 44; fnt(x, 600, land ? 24 : 28, SANS); x.fillStyle = C.ink; x.fillText(`${name(c0)} · ${L("stage_word")} ${c0.stage} · ${stageName(c0.stage)}`, pad, y);
      y += land ? 14 : 18; scale(x, c0.stage, pad, y, land ? 560 : full, sh); y += sh; }
    srcOf(String(n.src).replace(w("src_l"), "")); fnt(x, 500, land ? 20 : 22, SANS); x.fillStyle = C.ink3; lines(x, clamp(x, n.src, full, 2), pad, srcY(y), Math.round(Math.max(land ? 20 : 22, FLOOR) * 1.25));
  }

  /* the governments' own dates for their own systems (verified quotes only): one row per country or region on a year axis */
  async function drawGov(x, W2, H, j) {
    const m = meta(j), R = D.gov || []; bg(x, W2, H);
    const land = W2 > H, pad = land ? 48 : 60, full = W2 - pad * 2;
    let y = await head(x, W2, pad, fmtDate(D.asof), w("e_gov"));
    const bottom = foot(x, W2, H, pad, { hook: m.hook, addr: m.addr, by: j.by, fix: SZ !== "og", fixId: m.fixId });
    const t = fit(x, m.line, full, 2, land ? [36, 34] : [44, 40, 36, 32], 600, HEAD); role("head", t.px); x.fillStyle = C.ink;
    y = lines(x, t.ls, pad, y + Math.round(t.px * 1.1), Math.round(t.px * 1.2)) - Math.round(t.px * 1.2); /* y: the title's last baseline */
    const years = R.flatMap((r) => r.ms.map((q) => q.year)), y0 = Math.min(...years, 2026), y1 = Math.max(...years, 2035);
    const kinds = ["start", "complete", "deprecated", "disallow"], KC = { start: C.ink2, complete: C.acc, deprecated: C.mid, disallow: C.no };
    const rowMin = land ? 26 : 44, step = land ? 32 : 44;
    /* the subtitle: that these are dates for government systems (always), then the count when there is room for every row */
    fnt(x, 500, land ? 22 : 26, SANS); x.fillStyle = C.ink2;
    const s1 = wrap(x, m.sub, full), s2 = wrap(x, m.sub2, full), need = (n) => y + (s1.length + n) * step + step + step + 10 + R.length * rowMin;
    y = lines(x, s1, pad, y + step, step) - step;
    if (need(s2.length) <= bottom) y = lines(x, s2, pad, y + step, step) - step;
    /* the key: one dot per kind of step */
    y += step + 2; let lx = pad; fnt(x, 500, 22, SANS);
    for (const k of kinds) { x.fillStyle = KC[k]; x.beginPath(); x.arc(lx + 9, y - 8, 9, 0, Math.PI * 2); x.fill(); x.fillStyle = C.ink2; x.fillText(w("gov_kind")[k], lx + 26, y); lx += 26 + x.measureText(w("gov_kind")[k]).width + 32; }
    /* the axis: years across, one row per country or region */
    const labW = land ? 236 : 262, X0 = pad + labW + 12, X1 = W2 - pad - 14, xs = (yr) => X0 + (yr - y0) / Math.max(1, y1 - y0) * (X1 - X0);
    y += step; fnt(x, 500, 20, MONO); x.fillStyle = C.ink3; x.textAlign = "center";
    for (let yr = y0; yr <= y1; yr++) if (!land || (yr - y0) % 2 === 0 || yr === y1) x.fillText(String(yr), xs(yr), y);
    x.textAlign = "left"; y += 8;
    const rh = Math.max(rowMin, Math.min(land ? 42 : 66, Math.floor((bottom - y) / Math.max(1, R.length))));
    for (const r of R) {
      if (y + rh > bottom + 6) break;
      const cy = y + rh / 2;
      fnt(x, 500, 22, SANS); x.fillStyle = C.ink; x.fillText(clamp(x, T(r.name), labW, 1)[0], pad, cy + 8);
      x.strokeStyle = C.line; x.lineWidth = 2; x.beginPath(); x.moveTo(X0, cy); x.lineTo(X1, cy); x.stroke();
      for (const q of r.ms) { x.fillStyle = KC[q.kind] || C.ink2; x.beginPath(); x.arc(xs(q.year), cy, land ? 9 : 11, 0, Math.PI * 2); x.fill(); }
      y += rh;
    }
  }

  /* many chains on one image: rows by stage, signature family, use today or native/upgrading (requirement §2, style 6) */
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
  function groups(j, cs) {
    const g = j.group || "stage", by = (f) => cs.filter(f).sort(byCap);
    if (g === "use") return [{ big: "", label: w("use_rows").yes, bg: C.yes, fg: C.bg, r: by(canUse) }, { big: "", label: w("use_rows").no, bg: SBG[0], fg: SFG[0], r: by((c) => !canUse(c)) }].filter((r) => r.r.length);
    if (g === "cat") return [["native", 5], ["needs_upgrade", 2], ["pre_mainnet", 0]].map(([v, s]) => ({ big: "", label: L("cat")[v], bg: SBG[s], fg: SFG[s], r: by((c) => c.category === v) })).filter((r) => r.r.length);
    if (g === "fam") return ["mldsa", "falcon", "slhdsa", "hash", "other", "none"].map((v) => ({ big: "", label: L("fam")[v], bg: "#2c2a3e", fg: C.ink, r: by((c) => (c.fam || []).includes(v)) })).filter((r) => r.r.length);
    /* only stages that have chains, in every size and language alike (专页 12-10: an empty "5 · none" row showed on one) */
    return [5, 4, 3, 2, 1, 0].map((s) => ({ big: String(s), label: stageName(s), bg: SBG[s], fg: SFG[s], r: by((c) => c.stage === s) })).filter((r) => r.r.length);
  }
  async function drawMany(x, W2, H, j) {
    j = Object.assign({}, j, { group: j.kind === "tier" || j.kind === "list" ? "stage" : j.group }); /* the two old styles open as the overview */
    const m = meta(j), ids = m.ids, cs = ids.map(chainOf); bg(x, W2, H);
    const land = W2 > H, pad = land ? 48 : 60;
    let y = await head(x, W2, pad, fmtDate(D.asof));
    const bottom = foot(x, W2, H, pad, { hook: m.hook, addr: m.addr, by: j.by, fix: SZ !== "og", fixId: m.fixId });
    /* the top line on one line when it fits at a legible size (more room for the rows), else two */
    const one = land ? [36, 34] : [48, 44, 40]; fnt(x, 600, one[one.length - 1], HEAD);
    const t = wrap(x, m.line, W2 - pad * 2).length <= 1 ? fit(x, m.line, W2 - pad * 2, 1, one, 600, HEAD) : fit(x, m.line, W2 - pad * 2, 2, land ? [36, 34] : [48, 44, 40, 36], 600, HEAD); role("head", t.px);
    x.fillStyle = C.ink;
    y = lines(x, t.ls, pad, y + Math.round(t.px * 1.08), Math.round(t.px * 1.2)) - Math.round(t.px * 0.2);
    const g = j.group || "stage", u = cs.filter(upRecent).length, z = cs.filter((c) => c.stage === 0).length;
    /* the line under it: the longest of these that fits whole */
    fnt(x, 500, land ? 21 : 24, SANS); x.fillStyle = C.ink2;
    /* a ▲ beside a chain (moved up a stage in the last 30 days) always has its key on this line, in every grouping */
    const upK = u ? w("sub")(u, 0, cs.length) : "";
    const subs = g === "stage" ? [[w("sub")(u, z, cs.length), w("order")], [upK, w("order")], [upK]] : [[w("grp")[g], upK, w("order")], [w("grp")[g], upK], [upK, w("order")], [upK || w("grp")[g]]];
    const sb = subs.map((p) => p.filter(Boolean).join(" · ")).find((t2) => x.measureText(t2).width <= W2 - pad * 2) || upK || w("order");
    if (sb.includes("▲")) SHOWN.add("up-key");
    x.fillText(sb, pad, y + 30); y += land ? 46 : 54;
    let rows = groups(j, cs);
    /* rows: a tab on the left (the stage number and name, or the group's name and count), chains as icon + name; the
       largest size at which every chain fits, then the space left is shared out; when even the smallest does not fit, the
       longest rows end in "+N more" (the address on the image lists them all) */
    const tab = land ? 252 : 262, X0 = pad + tab + 12, RW = W2 - pad - X0 - 10;
    for (let s0 = land ? 1 : 1.3; ; s0 -= 0.05) {
      const last = s0 <= 0.56;
      const ic = Math.round(34 * s0), fs = Math.round(24 * s0), gap = Math.round(12 * s0), rowP = Math.round(9 * s0), k = Math.min(Math.max(s0, 0.8), 1.2);
      /* the stage's number, and the answer when the rows are "can holders use it today", are key values (专页 12-10) */
      const KEY = { x: 30, tg: 27 }[SZ] || 0, nP = Math.max(Math.round(30 * k), FLOOR, KEY), lP = Math.max(Math.round(19 * k), FLOOR, g === "use" ? KEY : 0);
      /* a row's label and its count on one line ("Usable today · 2"), else the count on a line of its own ("2 chains"),
         never "·" at a line's end (专页 12-10) */
      const tabL = (r) => { const t = r.big ? r.label : `${r.label} · ${r.r.length}`, tw = tab - 28 - (r.big ? Math.round(nP * 0.8) + 12 : 0);
        for (const n of land ? [1, 2] : [2, 3]) for (const d of g === "use" ? [0] : [0, 2, 4]) { fnt(x, 600, lP - d, SANS);
          const one = whole(x, t, tw, 1, false), lab = !one && !r.big && n > 1 ? whole(x, r.label, tw, n - 1, false) : null;
          const l = r.big ? whole(x, t, tw, n, false) : one || (lab && [...lab, w("n_ch")(r.r.length)]); if (l) return Object.assign(l, { px: lP - d }); }
        fnt(x, 600, lP, SANS); return clamp(x, r.label, tw, 2); };
      const lay = rows.map((r) => { fnt(x, 500, fs, SANS); let X = 0, ln = 1; const pos = r.r.map((c) => { const wd = ic + 8 + x.measureText(name(c) + (upRecent(c) ? " ▲" : "")).width + gap * 2;
        if (X + wd > RW && X > 0) { X = 0; ln++; } const p = [X, ln - 1]; X += wd; return p; });
        return Object.assign({}, r, { pos, ln, cap: ln, tl: tabL(r) }); });
      const fsE = Math.max(fs, FLOOR), lineH = Math.max(ic, Math.round(fsE * 1.2)) + rowP;
      const rowH = (row) => Math.max(row.cap * lineH + rowP, Math.round(row.tl.length * lP * 1.25 + (land ? 12 : 18)));
      const tot = () => lay.reduce((a, row) => a + rowH(row) + 6, 0);
      if (y + tot() > bottom && !last) continue;
      /* still too tall at the smallest size: first leave out the empty rows ("none"), then shorten the longest rows */
      if (y + tot() > bottom && lay.some((row) => !row.r.length)) { rows = rows.filter((r) => r.r.length); s0 = (land ? 1 : 1.3) + 0.05; continue; }
      while (y + tot() > bottom && lay.some((row) => row.cap > 1)) { const mx = Math.max(...lay.map((row) => row.cap)); lay.find((row) => row.cap === mx).cap--; }
      const extra = Math.max(0, Math.min(Math.floor((bottom - y - tot()) / Math.max(1, lay.length)), Math.round(40 * s0)));
      let Y = y;
      for (const row of lay) {
        const h = rowH(row) + extra, inner = row.cap * lineH + rowP, off = Math.round((h - inner) / 2);
        if (Y + Math.min(h, 34) > bottom + 2) break;
        x.fillStyle = row.bg; rr(x, pad, Y, tab, h, 12); x.fill();
        let tx = pad + 14;
        if (row.big) { x.fillStyle = row.fg; role("key", fnt(x, 600, nP, MONO)); x.fillText(row.big, tx, Y + h / 2 + nP * 0.36); tx += Math.round(nP * 0.8) + 12; }
        const tp = row.tl.px || lP, ty = Y + h / 2 - (row.tl.length - 1) * tp * 0.625 + tp * 0.36; x.fillStyle = row.fg; fnt(x, 600, tp, SANS); if (g === "use") role("key", tp);
        row.tl.forEach((l, i) => { x.fillText(l, tx, ty + i * tp * 1.25); SHOWN.add(`tab:${l}`); });
        x.fillStyle = "#1a1924"; rr(x, X0 - 6, Y, RW + 16, h, 12); x.fill();
        if (!row.r.length) { fnt(x, 500, fs, SANS); x.fillStyle = C.ink3; x.fillText(w("none_row"), X0 + 8, Y + h / 2 + fsE * 0.35); }
        fnt(x, 500, fs, SANS);
        const nmW = (c) => ic + 8 + x.measureText(name(c) + (upRecent(c) ? " ▲" : "")).width + gap * 2;
        let shown = row.r.length;
        if (row.cap < row.ln) { /* the rest of the row as "+N more", in the last line's room */
          shown = row.pos.filter(([, ln]) => ln < row.cap).length;
          while (shown > 0 && row.pos[shown - 1][1] === row.cap - 1 && row.pos[shown - 1][0] + nmW(row.r[shown - 1]) + x.measureText(w("more")(row.r.length - shown)).width > RW) shown--;
        }
        const ty0 = Y + off + rowP, cy = (ln) => ty0 + ln * lineH, ty2 = (ln) => cy(ln) + Math.round((lineH - rowP) / 2 + fsE * 0.36);
        for (let i = 0; i < shown; i++) {
          const c = row.r[i], [px, ln] = row.pos[i], X = X0 + px + gap / 2;
          await mark(x, c, X, cy(ln) + Math.round((lineH - rowP - ic) / 2), ic);
          fnt(x, 500, fs, SANS); x.fillStyle = C.ink; x.fillText(name(c), X + ic + 8, ty2(ln));
          if (upRecent(c)) { const nw = x.measureText(name(c)).width; x.fillStyle = C.yes; x.fillText(" ▲", X + ic + 8 + nw, ty2(ln)); SHOWN.add("up-mark"); }
        }
        if (shown < row.r.length) { const lp = shown ? row.pos[shown - 1] : [0, 0]; fnt(x, 500, fs, SANS);
          const lx = shown ? lp[0] + nmW(row.r[shown - 1]) : 0;
          x.fillStyle = C.ink3; x.fillText(w("more")(row.r.length - shown), X0 + lx + gap / 2, ty2(shown ? lp[1] : 0)); }
        Y += h + 6;
      }
      return;
    }
  }

  /* 2-4 chains side by side, row by row (no government row: it is the same for every chain, a fact about government systems) */
  /* 16:9: one row per chain, so every column the square has fits too (专页 12-10): the chain, its stage and whether holders
     can use it today at the readable size; the scheme, what is still exposed and the next stage in short forms written for
     images (the scheme's status and names; the published figure or the stage rule's own words; the next stage's name) */
  async function cmpLand(x, W2, cs, y, bottom, pad) {
    const K = role("key", SZ === "tg" ? 27 : 30), klh = Math.round(K * 1.15), blh = 27, full = W2 - pad * 2, ms = Math.round(K * 1.1), ph = K + 14;
    /* the lines a text takes at a width (9 when it cannot fit, as a word wider than the width), remembered */
    const memo = new Map(), nL = (t, wd, wt, px, fam, max = 4) => { const key = `${wt}|${px}|${fam}|${wd}|${max}|${t}`; if (memo.has(key)) return memo.get(key);
      fnt(x, wt, px, fam); const l = whole(x, t || "—", wd, max), v = l ? l.length : 9; memo.set(key, v); return v; };
    const wOf = (t, wt, px, fam) => { fnt(x, wt, px, fam); return x.measureText(t).width; };
    const heads = ["", "c_stage", "c_use", "c_scheme", "c_exp", "c_next_s"].map((q) => q ? w(q) : "");
    const data = cs.map((c) => ({ c, nm: name(c), st: stageName(c.stage), use: SF.use(c), t: [SF.scheme(c), SF.exp(c), SF.next(c)], es: SF.expSrc(c), pw: wOf(String(c.stage), 600, K, MONO) + ph * 0.8 }));
    /* the widths tried: the name on one line or two, the stage's name beside its number on one line or two, the use column
       as wide as its answer, and every split of the rest among the three text columns; the shortest table wins */
    const nmW1 = Math.ceil(Math.max(...data.map((d) => wOf(d.nm, 600, K, HEAD)))) + ms + 12;
    const nmWord = Math.ceil(Math.max(...data.flatMap((d) => d.nm.split(/\s+/).map((t) => wOf(t, 600, K, HEAD))))) + ms + 12;
    const nameC = [...new Set([Math.min(nmW1, 260), Math.max(nmWord, Math.ceil(nmW1 * 0.75)), nmWord])].filter((v) => v <= 260 || v === nmWord);
    const pwMax = Math.ceil(Math.max(...data.map((d) => d.pw))), stW1 = Math.ceil(Math.max(...data.map((d) => wOf(d.st, 500, 22, SANS))));
    const hW = (i) => Math.ceil(wOf(heads[i], 600, 21, SANS)) + 2;
    const stageC = [...new Set([pwMax + 10 + Math.min(stW1, 140), pwMax + 10 + Math.min(stW1, 96)].map((v) => Math.max(v, hW(1))))];
    const ansW = Math.ceil(Math.max(...data.map((d) => Math.min(180, wOf(d.use[0], 600, K, SANS))))) + 2;
    const ansWord = Math.ceil(Math.max(...data.flatMap((d) => d.use[0].split(/\s+/).map((t) => wOf(t, 600, K, SANS))))) + 2;
    const hdWord = Math.max(...heads[2].split(/\s+/).map((t) => Math.ceil(wOf(t, 600, 21, SANS)) + 2));
    const useC = [...new Set([Math.max(hW(2), ansW), Math.max(ansW, hdWord), Math.max(ansWord, hdWord)])]; /* its label and answer on one line or two */
    const rowH = (d, wd) => Math.max(nL(d.nm, wd[0] - ms - 10, 600, K, HEAD, 2) * klh, ph, nL(d.st, wd[1] - d.pw - 10, 500, 22, SANS, 2) * blh,
      nL(d.use[0], wd[2], 600, K, SANS, 2) * klh + (d.use[1] ? nL(d.use[1], wd[2], 500, 22, SANS, 3) * blh : 0),
      nL(d.t[0], wd[3], 500, 22, SANS) * blh, nL(d.t[1], wd[4], 500, 22, SANS) * blh, nL(d.t[2], wd[5], 500, 22, SANS) * blh);
    const headH = (wd) => Math.max(...heads.map((h, i) => h ? nL(h, wd[i], 600, 21, SANS, 2) : 1)) * 22 + 8;
    const opt = (g) => { let best = null;
      for (const a0 of nameC) for (const a1 of stageC) for (const useW of useC) {
        const rest = full - a0 - a1 - useW - g * 5;
        for (let a = 100; a <= rest - 200; a += 10) for (let b2 = 100; b2 <= rest - a - 100; b2 += 10) {
          const wd = [a0, a1, useW, a, b2, rest - a - b2], h = headH(wd) + data.reduce((s2, d) => s2 + rowH(d, wd), 0);
          if (!best || h < best.h) best = { h, wd, g };
        }
      }
      return best; };
    /* the published figures' sources, in one note under the table: "Source: Glassnode (Bitcoin) · …" */
    const srcs = data.filter((d) => d.es).map((d) => zh() ? `${srcOf(SF.pub(d.c))}（${d.nm}）` : `${srcOf(SF.pub(d.c))} (${d.nm})`);
    fnt(x, 500, 22, SANS); const fnL = srcs.length ? whole(x, w("src_l") + srcs.join(" · "), full, 2) || clamp(x, w("src_l") + srcs.join(" · "), full, 2) : [];
    const fnH = fnL.length ? fnL.length * blh + 6 : 0;
    /* columns 14 px apart; 10 px only where that is what lets the table fit (a wide fallback font, CI 12-10) */
    let best = opt(14); if (best.h + fnH + data.length * 4 > bottom - y) { const b10 = opt(10); if (b10.h < best.h) best = b10; }
    /* and the table up to 16 px closer under the title, only by what it lacks */
    y -= Math.min(16, Math.max(0, best.h + fnH + data.length * 4 - (bottom - y)));
    const g = best.g, wd = best.wd, X = []; let xx = pad; for (const v of wd) { X.push(Math.round(xx)); xx += v + g; }
    const rows = data.map((d) => {
      fnt(x, 600, K, HEAD); const nm = whole(x, d.nm, wd[0] - ms - 10, 1) || whole(x, d.nm, wd[0] - ms - 10, 2) || clamp(x, d.nm, wd[0] - ms - 10, 2);
      fnt(x, 500, 22, SANS); const sn = whole(x, d.st, wd[1] - d.pw - 10, 2) || clamp(x, d.st, wd[1] - d.pw - 10, 2);
      fnt(x, 600, K, SANS); const use = whole(x, d.use[0], wd[2], 2) || clamp(x, d.use[0], wd[2], 2);
      fnt(x, 500, 22, SANS); const note = d.use[1] ? whole(x, d.use[1], wd[2], 3) || clamp(x, d.use[1], wd[2], 3) : [];
      const body = d.t.map((t, i) => { fnt(x, 500, 22, SANS); return whole(x, t || "—", wd[3 + i], 4) || clamp(x, t || "—", wd[3 + i], 4); });
      return Object.assign({}, d, { nm, sn, use, note, body, h: rowH(d, wd) }); });
    fnt(x, 600, 21, SANS); const hl = heads.map((h, i) => h ? (whole(x, h, wd[i], 1) || whole(x, h, wd[i], 2) || clamp(x, h, wd[i], 2)) : []);
    const hh = headH(wd);
    let gapR = 26; const total = () => hh + fnH + rows.reduce((t2, r) => t2 + r.h + gapR, 0);
    while (total() > bottom - y && gapR > 4) gapR -= 2;
    if (total() > bottom - y) CUTS.push(`compare rows: ${cs.map((c) => c.id).join(",")} need ${total()} of ${bottom - y} px`);
    x.fillStyle = C.ink3; hl.forEach((l, i) => { fnt(x, 600, 21, SANS); lines(x, l, X[i], y + 20, 22); }); y += hh;
    ROWS = 5;
    for (const r of rows) {
      x.strokeStyle = C.line; x.lineWidth = 1; x.beginPath(); x.moveTo(pad, y); x.lineTo(W2 - pad, y); x.stroke();
      const top = y + Math.round(gapR / 2);
      await mark(x, r.c, X[0], top + Math.max(0, (r.nm.length * klh - ms) / 2) - 2, ms);
      fnt(x, 600, K, HEAD); x.fillStyle = C.ink; lines(x, r.nm, X[0] + ms + 10, top + K * 0.92, klh);
      pill(x, r.c.stage, X[1], top - 4, ph, false, K);
      fnt(x, 500, 22, SANS); x.fillStyle = C.ink2; lines(x, r.sn, X[1] + r.pw + 10, top + (r.sn.length > 1 ? 18 : ph / 2 + 4), blh);
      fnt(x, 600, K, SANS); x.fillStyle = useCol(r.c); const uy = lines(x, r.use, X[2], top + K * 0.92, klh);
      if (r.note.length) { fnt(x, 500, 22, SANS); x.fillStyle = C.ink2; lines(x, r.note, X[2], uy - klh + blh, blh); }
      r.body.forEach((b2, i) => { fnt(x, 500, 22, SANS); x.fillStyle = C.ink; lines(x, b2, X[3 + i], top + 22, blh); });
      y += r.h + gapR;
    }
    if (fnL.length) { x.strokeStyle = C.line; x.lineWidth = 1; x.beginPath(); x.moveTo(pad, y); x.lineTo(W2 - pad, y); x.stroke();
      fnt(x, 500, 22, SANS); x.fillStyle = C.ink3; lines(x, fnL, pad, y + 26, blh); data.filter((d) => d.es).forEach((d) => SHOWN.add(`expo-src:${d.c.id}`)); }
  }
  async function drawCompare(x, W2, H, j) {
    const m = meta(j), cs = m.cs; bg(x, W2, H);
    const land = W2 > H, pad = land ? 48 : 56;
    let y = await head(x, W2, pad, fmtDate(D.asof));
    const bottom = foot(x, W2, H, pad, { hook: m.hook, addr: m.addr, by: j.by, fix: SZ !== "og", fixId: m.fixId });
    let t = land ? fit(x, m.line, W2 - pad * 2, 1, [34], 600, HEAD, false) : fit(x, m.line, W2 - pad * 2, 2, [42, 38, 34], 600, HEAD);
    /* a wide fallback font (Linux without the web fonts, CI 12-10) takes the 16:9 title 15 px past one line: its letters 1 px
       closer first, a second line only after that */
    let tr = 0; if (land && !t.ls.length && "letterSpacing" in x) { x.letterSpacing = "-1px"; const t2 = fit(x, m.line, W2 - pad * 2, 1, [34], 600, HEAD, false); x.letterSpacing = "0px"; if (t2.ls.length) { t = t2; tr = -1; } }
    if (land && !t.ls.length) t = fit(x, m.line, W2 - pad * 2, 2, [34], 600, HEAD);
    const ttl = () => { role("head", t.px); fnt(x, 600, t.px, HEAD); x.fillStyle = C.ink; if (tr) x.letterSpacing = `${tr}px`; y = lines(x, t.ls, pad, y + t.px + 6, Math.round(t.px * 1.2)) + (land ? 4 : 14); if (tr) x.letterSpacing = "0px"; };
    if (land) { ttl(); await cmpLand(x, W2, cs, y, bottom, pad); return; }
    /* the square is measured first and drawn after: when the rows still need room with every cell in its short form, the
       headline gives up its second line (one line at 34 to 30 px, the square's headline minimum) */
    const tH = () => t.px + 6 + t.ls.length * Math.round(t.px * 1.2) + 14;
    /* the square: a column per chain; every row, each cell the full sentence where the rows fit, else the short form (next,
       then still exposed, then scheme); a row is never dropped (专页 12-10) */
    const gap = 18, cw = (W2 - pad * 2 - gap * (cs.length - 1)) / cs.length, X = (i) => pad + i * (cw + gap);
    const K = role("key", 27), klh = Math.round(K * 1.18);
    /* chain names are key values, at least 27 px on the square (专页 12-10): a name too wide for its column ("QuantumCoin",
       "KuCoin Community Chain" in four columns) takes a second or third line, then the marks get smaller; never a smaller
       name and never an ellipsis */
    const nameFit = (m2) => cs.map((c) => { for (const n of [1, 2, 3]) for (const px of [28, 27]) { fnt(x, 600, px, HEAD); const l = whole(x, name(c), cw - m2 - 10, n); if (l) return { px, l }; } return null; });
    let ms = 44, nmF = nameFit(ms), stack = false; if (nmF.some((o) => !o)) { ms = 32; nmF = nameFit(ms); }
    if (nmF.some((o) => !o)) { const st = nameFit(-10); if (st.every(Boolean)) { stack = true; nmF = st; } }
    nmF = nmF.map((o, i) => o || (fnt(x, 600, 27, HEAD), { px: 27, l: clamp(x, name(cs[i]), cw - ms - 10, 3) }));
    nmF.forEach((o) => role("key", o.px));
    const nms = nmF.map((o) => o.l), nlh = (i) => Math.round(nmF[i].px * 1.12);
    const headH = stack ? ms + 10 + Math.max(...nmF.map((o, i) => nlh(i) * o.l.length)) : Math.max(ms, ...nmF.map((o, i) => o.l.length > 1 ? nlh(i) * o.l.length : 0));
    const avail = () => bottom - (y + tH() + headH + 22);
    const fs = 22, lh = Math.round(Math.max(fs, FLOOR) * 1.25), ph = K + 14; let gapR = 18, labH = 34;
    const pws = cs.map((c) => { fnt(x, 600, K, MONO); return x.measureText(String(c.stage)).width + ph * 0.8; });
    const stL = cs.map((c, i) => { fnt(x, 500, fs, SANS); const m2 = cw - pws[i] - 10; return whole(x, stageName(c.stage), m2, 1) || whole(x, stageName(c.stage), m2, 2) || clamp(x, stageName(c.stage), m2, 2); });
    const stageH = Math.max(ph, ...stL.map((l) => l.length * lh));
    const useC = cs.map((c) => { const u = SF.use(c); fnt(x, 600, K, SANS); const a2 = whole(x, u[0], cw, 2) || clamp(x, u[0], cw, 2);
      fnt(x, 500, fs, SANS); return { a: a2, n: u[1] ? whole(x, u[1], cw, 4) || clamp(x, u[1], cw, 4) : [] }; });
    const useH = Math.max(...useC.map((u) => u.a.length * klh + u.n.length * lh));
    const body = [["c_scheme", scheme, SF.scheme], ["c_exp", (c) => exposed(c).big || exposed(c).text, SF.exp], ["c_next", nextStep, SF.next]];
    const short = [false, false, false], cells = [], caps = [];
    const cellsOf = (b2, n) => cs.map((c) => { const t = (short[b2] ? body[b2][2] : body[b2][1])(c) || "—"; fnt(x, 500, fs, SANS); return whole(x, t, cw, n); });
    const esL = cs.map((c) => { const es = SF.expSrc(c); if (!es) return []; fnt(x, 500, fs, SANS); return whole(x, es, cw, 3) || clamp(x, es, cw, 3); });
    const fill = (b2, n) => { const ls = cellsOf(b2, n); cells[b2] = ls; caps[b2] = ls.every(Boolean) ? Math.max(...ls.map((l, i) => l.length + (b2 === 1 ? esL[i].length : 0))) : 99; };
    for (let b2 = 0; b2 < 3; b2++) fill(b2, 7);
    const height = () => stageH + gapR + labH + useH + gapR + caps.reduce((t, k2) => t + labH + k2 * lh + gapR, 0);
    const shrink = () => { for (let stuck = new Set(), guard = 0; height() > avail() && guard < 60; guard++) {
      const over = caps.findIndex((k2) => k2 === 99);
      let r = -1; if (over < 0) for (let i = 0; i < 3; i++) if (caps[i] > 1 && !stuck.has(i) && (r < 0 || caps[i] > caps[r])) r = i;
      if (r >= 0) { const ls = cellsOf(r, caps[r] - 1 - (r === 1 ? Math.max(...esL.map((l) => l.length)) : 0)); if (ls.every(Boolean) && ls.length) { const nc = Math.max(...ls.map((l, i) => l.length + (r === 1 ? esL[i].length : 0))); if (nc < caps[r]) { cells[r] = ls; caps[r] = nc; } else stuck.add(r); } else stuck.add(r); continue; }
      if (over < 0 && gapR > 10) { gapR -= 2; continue; } /* tighter rows before any short form */
      const sw = over >= 0 && !short[over] ? over : [2, 1, 0].find((i) => !short[i]); if (sw == null) break;
      short[sw] = true; fill(sw, 7); stuck = new Set();
    } };
    shrink();
    if (height() > avail() && t.ls.length > 1) { const t1 = fit(x, m.line, W2 - pad * 2, 1, [34, 32, 30], 600, HEAD, false); if (t1.ls.length === 1) { t = t1; shrink(); }
      else if ("letterSpacing" in x) { x.letterSpacing = "-1px"; const t2 = fit(x, m.line, W2 - pad * 2, 1, [34, 32, 30], 600, HEAD, false); x.letterSpacing = "0px"; if (t2.ls.length === 1) { t = t2; tr = -1; shrink(); } } }
    /* last, only by what is still missing (a wide fallback font, CI 12-10): rows 6 px apart, then each label 6 px closer to its row */
    while (height() > avail() && !caps.includes(99) && gapR > 6) gapR -= 2;
    while (height() > avail() && !caps.includes(99) && labH > 28) labH -= 2;
    if (height() > avail() || caps.includes(99)) CUTS.push(`compare rows: ${cs.map((c) => c.id).join(",")} need ${height()} of ${avail()} px`);
    ttl();
    for (let i = 0; i < cs.length; i++) { await mark(x, cs[i], X(i), stack ? y : y + (headH - ms) / 2, ms); const px = fnt(x, 600, nmF[i].px, HEAD); x.fillStyle = C.ink;
      if (stack) { lines(x, nms[i], X(i), y + ms + 10 + px * 0.92, nlh(i)); continue; }
      lines(x, nms[i], X(i) + ms + 10, nms[i].length > 1 ? y + (headH - nlh(i) * nms[i].length) / 2 + px * 0.92 : y + headH / 2 + px * 0.36, nlh(i)); }
    y += headH + 22;
    const extra = Math.max(0, Math.min(24, Math.floor((bottom - y - height()) / 5)));
    const sep = () => { x.strokeStyle = C.line; x.lineWidth = 1; x.beginPath(); x.moveTo(pad, y - 6); x.lineTo(W2 - pad, y - 6); x.stroke(); };
    const lab = (k2) => { fnt(x, 600, 22, SANS); x.fillStyle = C.ink3; x.fillText(w(k2), pad, y + 22); };
    ROWS = 5;
    sep(); cs.forEach((c, i) => { pill(x, c.stage, X(i), y, ph, false, K); fnt(x, 500, fs, SANS); x.fillStyle = C.ink2;
      lines(x, stL[i], X(i) + pws[i] + 10, stL[i].length > 1 ? y + fs : y + ph / 2 + fs * 0.36, lh); });
    y += stageH + gapR + extra;
    sep(); lab("c_use"); cs.forEach((c, i) => { fnt(x, 600, K, SANS); x.fillStyle = useCol(c); const uy = lines(x, useC[i].a, X(i), y + labH + K * 0.92, klh);
      if (useC[i].n.length) { fnt(x, 500, fs, SANS); x.fillStyle = C.ink2; lines(x, useC[i].n, X(i), uy - klh + lh, lh); } });
    y += labH + useH + gapR + extra;
    body.forEach(([k2], b2) => { sep(); lab(k2); cs.forEach((c, i) => { fnt(x, 500, fs, SANS); x.fillStyle = C.ink; const by = lines(x, cells[b2][i], X(i), y + labH + fs + 2, lh);
        if (b2 === 1 && esL[i].length) { x.fillStyle = C.ink3; lines(x, esL[i], X(i), by, lh); SHOWN.add(`expo-src:${c.id}`); } });
      y += labH + caps[b2] * lh + gapR + extra; });
  }

  const KINDS = { designer: drawDesigner, view: drawView, page: drawPage, chain: drawChain, card: drawChain, flash: drawFlash, number: drawNumber, gov: drawGov, overview: drawMany, tier: drawMany, list: drawMany, compare: drawCompare };
  let fontsP = null;
  /* the fonts the images use, loaded once (Chinese glyphs from Noto Sans SC, so every machine draws the same image) */
  function fonts() {
    if (fontsP) return fontsP;
    const l = document.createElement("link"); l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Inter:wght@500;600&family=JetBrains+Mono:wght@500;600&family=Space+Grotesk:wght@600&family=Noto+Sans+SC:wght@500;600&display=block";
    document.head.appendChild(l);
    const sample = zh() ? "抗量子区块链进度表阶段持币人今天能用吗主网测试网提案研究暂无公开进展默认可选政府时间表" : "Post-Quantum 0123456789";
    fontsP = new Promise((ok) => { l.onload = ok; l.onerror = ok; setTimeout(ok, 6000); })
      .then(() => Promise.all(["500 20px Inter", "600 20px Inter", "500 20px 'JetBrains Mono'", "600 20px 'JetBrains Mono'", "600 20px 'Space Grotesk'", "500 20px 'Noto Sans SC'", "600 20px 'Noto Sans SC'"]
        .map((f) => document.fonts.load(f, sample).catch(() => null))));
    return fontsP;
  }
  /* draw one image: job {kind, size: og|x|tg, ...}; returns the canvas */
  async function draw(job, canvas) {
    /* the icons are fetched together, before drawing: drawn one by one they were fetched one by one (20 chains took 4 s) */
    const ids = new Set([job.id, ...(job.ids || []), ...scopeIds(job), ...top20().map((c) => c.id)]);
    await Promise.all([fonts(), ...[...ids].map(chainOf).filter((c) => c && iconSrc(c)).map((c) => img(iconSrc(c)))]);
    SZ = SIZES[job.size] ? job.size : "og";
    const [W2, H] = SIZES[SZ];
    const cv = canvas || document.createElement("canvas");
    /* the web fonts come in slices by character range (Noto Sans SC in about a hundred), and a slice loads only when a
       character from it is first drawn: until then the canvas draws that character in a fallback font (12-10: 14 of 788
       link-preview cards came out different between two identical builds, a rarer character such as 椭 in another font).
       So when drawing started a font load, wait for it and draw again: the same card is then the same pixels every time */
    const loaded = () => [...document.fonts].filter((f) => f.status === "loaded").length;
    for (let pass = 0; pass < 3; pass++) {
      const had = loaded();
      FLOOR = SZ === "og" ? 0 : Math.round(W2 * 22 / 1080); MIN = Infinity; CUTS = []; HEADY = 0; FOOTY = 1e9; ROLE = {}; SHOWN = new Set();
      cv.width = W2; cv.height = H;
      const x = cv.getContext("2d");
      x.textBaseline = "alphabetic"; x.textAlign = "left";
      await KINDS[job.kind](x, W2, H, job);
      await document.fonts.ready;
      if (loaded() === had || pass === 2) { api.band = settle(x, W2, H); break; }
    }
    api.minFont = MIN; api.cuts = CUTS; api.rows = job.kind === "compare" ? ROWS : 0; api.roles = ROLE; api.shown = [...SHOWN];
    return cv;
  }
  const api = window.PQCards = { minFont: 0, cuts: [], band: 0, wrapAt: (text, maxW, px = 22) => { const c = document.createElement("canvas").getContext("2d"); c.font = `500 ${px}px ${SANS}`; return wrap(c, text, maxW); }, draw, meta, SIZES, scopeIds, titleFor, top20, chainOf, lead, scheme, exposed, nextStep, deadline, canUse, hookOf, upRecent, w,
    /* for scripts/og_cards.py: one job in, a PNG data URL out */
    png: async (job) => (await draw(job)).toDataURL("image/png") };
})();
