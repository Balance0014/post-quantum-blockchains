/* Post-Quantum Blockchains · page script.
   Each page embeds its data as window.PQ (written by scripts/build_site.py). The page is already readable without
   this script; the script adds filtering, sorting, clickable rows, chart filters and the definitions popover. */
"use strict";
/* scripts/build_site.py also runs this file in Node (no document) to write the same HTML into each page ahead of time. */
const PRE = typeof document === "undefined";
const OUT = {};
/* the build prerenders every page; in the browser the same markup is kept (hydrated) instead of being built again,
   so the first paint stays and the main thread is free. A page without prerendered markup is rendered here. */
let HYD = !PRE && !!document.querySelector("#app > *");
let VIEW_NOW = "";
/* one placement rule (专页 12-10; 0.7.30): "Share this page" comes after the page's answer: after the lede when one follows the title, else where
   the page puts <!--pg-share-->, after its first block. Someone who comes from a search reads the answer first, and so does a crawler */
const LEDE_AFTER_H1 = /<\/h1>(\s*<p\b[^>]*(?:class="(?:lede|vw-d)\b[^"]*"|data-desc)[^>]*>[\s\S]*?<\/p>)?/;
/* 0.7.14 (A5): a defined term inside a table is not a tab stop (the home table alone had about 100); the row's own link is the stop, a tap still opens the definition */
const noTermTabs = (h) => h.includes("<table") ? h.replace(/<table[\s\S]*?<\/table>/g, (t) => t.replace(/(class="term[^"]*"[^>]*?) tabindex="0"/g, '$1 tabindex="-1"')) : h;
const put = (id, html) => { if (HYD) return; let h = noTermTabs(zhKeep(oneDateStyle(typeof html === "function" ? html() : html)));
  if (id === "app" && pgPath(VIEW_NOW) != null && (VIEW_NOW !== "home" || D.page === "home")) h = h.includes("<!--pg-share-->") ? h.replace("<!--pg-share-->", () => pgShare(VIEW_NOW)) : h.replace(LEDE_AFTER_H1, (m, lede) => `</h1>${lede || ""}${pgShare(VIEW_NOW)}`);
  h = tocRows(h); /* after the share button goes in: on a text page it is one more block beside the contents list */
  if (PRE) OUT[id] = h.includes("<pre") ? h : h.replace(/\n[ \t]+(?=<)/g, "\n"); /* the built page drops the template's indentation (a line break still separates the tags, so nothing renders differently): the home page's size limit is tight */
  else wordsIn(document.getElementById(id), h); };
/* Text the page writes after it has loaded goes through here, not straight to innerHTML: Chinese line breaks (zhKeep) and one date style (oneDateStyle)
   are applied the way put() applies them to the page, so a line cannot end on "第" with its number on the next. tests/test_html_writes.py fails on a
   direct write. */
const setHTML = (el, h) => wordsIn(el, zhKeep(oneDateStyle(el.closest("table") || el.tagName === "TBODY" ? noTermTabs("<table>" + h + "</table>").slice(7, -8) : h)));
/* written, then the words of its Chinese headings are marked as those of the built page are (words.html) */
function wordsIn(el, h) { el.innerHTML = h; /* html-ok: put() and setHTML() */ if (window.PQ_W) window.PQ_W(el); }
/* the contents list is a rail at the right on a wide screen: it spans exactly the rows of the blocks beside it. It spanned 99 rows
   once (12-09); the empty ones each added a row gap, a blank screen below the text of /data/, /about/, /questions/. The rows are
   counted in the page's own markup: the elements directly inside the list's parent, the list left out. */
const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i;
function tocRows(h) {
  const at = h.search(/<nav class="toc[ "]/); if (at < 0) return h;
  const stack = [], tag = /<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>|<(\/?)([a-zA-Z][\w-]*)\b[^>]*?(\/?)>/g; let m, parent = null, rows = 0;
  while ((m = tag.exec(h))) {
    const kid = () => { if (stack.length) stack[stack.length - 1].n++; };
    if (m[0].startsWith("<!--")) continue;
    if (m[1]) { kid(); continue; } // a script or style element: one element, contents skipped
    if (m[2]) { const top = stack.pop(); if (top === parent) { rows = top.n - 1; break; } continue; }
    kid();
    if (m.index === at) parent = stack[stack.length - 1];
    if (!m[4] && !VOID.test(m[3])) stack.push({ n: 0 });
  }
  return rows > 0 ? h.slice(0, at) + `<nav style="--toc-rows:${rows}"` + h.slice(at + 4) : h;
}
/* rule H: one date style per page. English pages write a day as "27 Nov 2026" everywhere a reader sees it, including dates inside
   data text; tags, attributes, code and quoted samples keep the machine form. Chinese pages write a day as 2026-11-27 (a month alone stays 2026 年 11 月);
   a space stays before a following word, digit or time ("2025-11-28 00:00", not "2025-11-2800:00"), none before full-width punctuation. */
/* @pure-start: no regular expression here (or anywhere in the site's scripts) uses a lookbehind assertion: Safari before 16.4 cannot
   parse one, and a script that does not parse does not run at all (search, filters, sharing and menus dead). tests/test_old_browsers.py
   checks the files for them and runs these functions on samples against the lookbehind forms they replace. */
/* never a date that is part of an address or path (example.org/2025-05-15-upgrade): the character before is taken into the match and given back */
const ISO_DAY = /(^|[^\w/.-])(\d{4}-\d{2}-\d{2})(?![\w/]|-\w)/g;
const isoDates = (s, f) => s.replace(ISO_DAY, (_, pre, d) => pre + f(d));
/* a hyphenated name or date in Latin letters or digits (ML-DSA-65, 2026-12-15), not preceded by a word character, hyphen, dot or slash */
const HYPHENATED = /(^|[^\w\-./])([A-Za-z0-9]+(?:[-\u2013][A-Za-z0-9]+)+)(?![\w\-/]|\.\w)/g;
const hyphenated = (s, f) => s.replace(HYPHENATED, (_, pre, w) => pre + f(w));
/* 0.7.63: a table's cell that is a day and nothing else stays on one line: "2026-12-" stood over "27" in thirteen rows */
const dayCell = (t) => esc(t).replace(/^(?:\d{4}-\d\d-\d\d|\d{1,2} [A-Z][a-z]{2} \d{4})$/, '<span class="nb-w dy">$&</span>');
/* a string cut after each mark (the mark stays at the end of its piece); no empty pieces */
const splitAfter = (s, mark) => s.split(mark).map((x, i, a) => (i < a.length - 1 ? x + mark : x)).filter(Boolean);
/* the verdict cut after each "；" and at a ". " before a digit (the full stop stays, the space goes) */
/* the first match of a glossary pattern (flag g) in s; a term that starts with a Latin letter or digit is not one inside a longer word or name (BIP-360 stays whole) */
const glFind = (rx, s) => { rx.lastIndex = 0; for (let m; (m = rx.exec(s)); rx.lastIndex = m.index + 1) { if (!/^[\x00-\x7f]/.test(m[0]) || m.index === 0 || !/[A-Za-z0-9-]/.test(s[m.index - 1])) return m; } return null; };
/* @pure-end */
/* English pages: the hover title and the label read aloud are text a reader meets too (双语审稿 E1) */
const tagDates = (x) => window.PQ.lang !== "en" || /^<(script|style|code|pre|textarea|blockquote)\b/.test(x) ? x
  : x.replace(/\b(title|aria-label)="([^"]*)"/g, (_, k, v) => `${k}="${isoDates(v, fmtDate)}"`);
/* 0.7.8 (专页 12-10): on a narrow phone (360-390 px) a Chinese line never starts with closing punctuation or a "·" separator,
   and a number never sits on one line with its word on the next (7 / 天, 第 / 3). Three rules on the page's markup, outside
   code and charts: a space between a number and a Chinese character, either way round, is a no-break space; so is the
   space before a "·" separator, which keeps the dot at the end of its line; and a short link, term or tag followed by closing
   punctuation is held together with it (.zh-keep), because Chrome breaks at the end of such an element even before 、 or 」. */
const ZH_KEEP_SKIP = /(<(script|style|code|pre|textarea|svg)\b[\s\S]*?<\/\2>)/;
const ZH_CJK = "\u3400-\u9fff", ZH_WHOLE = "截至|阶段|装得下|至少|不到|超过|最多|大约|估计|预计|争取|其中|其余|只有|排在"; /* a word before a number goes to the next line whole: a line ended 「（截」 (0.7.56) */
const zhKeep = (h) => window.PQ.lang !== "zh" ? h : h.split(ZH_KEEP_SKIP).map((x, i) => i % 3 === 1 ? x : i % 3 === 2 ? "" : x
  .replace(/([「『（《“‘]?)(<(a|span|b|strong|em|i)\b[^>]*>[^<]{1,14}<\/\3>)([、，。；：？！）」』】》”’…%]+)/g, '<span class="zh-keep">$1$2$4</span>')
  .split(/(<[^>]*>)/).map((t, j) => j % 2 ? t : t
    /* a web address written out in the text may break after any "/" (<wbr>): left whole, it is broken wherever it overflows,
       even right before the 「；」 after it */
    .replace(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s<（）；，。、]+)+/gi, (u) => u.replace(/\/(?=.)/g, "/<wbr>"))
    /* a hyphenated name or date written in Latin letters or digits (ML-DSA-65, 2026-12-15) is not broken at its hyphens: a line ended
       "ML-" and began "DSA-65" on a phone (12-16); a longer one, a repository or file name, may still break; a name that is the whole text of its own element is left (it is
       already set apart there), a date is not: at 320 px sixty of them stood on two lines (0.7.63) */
    .replace(HYPHENATED, (_, pre, w) => pre + (w.length > 24 || w === t.trim() && !/^\d{4}-\d\d-\d\d$/.test(w) ? w : `<span class="nb-w">${w}</span>`))
    /* a source title's closing 」 (srcShort() puts a word joiner before it) stays on the line of the title's last word: Chrome broke
       between them where the line was a few pixels short (0.7.26) */
    .replace(/([^\s\u2060<>"&;]{1,2})\u2060([」』）])/g, '<span class="nb-w">$1$2</span>') /* only its last two letters: a whole long word held in one piece ran past a phone at large text */
    /* a range of two such dates stays one piece: WebKit breaks after the 「至」 when the second date is a span of its own */
    .replace(/<span class="nb-w">([\d-]+)<\/span> 至 <span class="nb-w">([\d-]+)<\/span>/g, '<span class="nb-w"><span class="nb-w dy">$1</span>\u00a0至 <span class="nb-w dy">$2</span></span>')
    .replace(new RegExp(`([\\d%]) (?=[${ZH_CJK}])`, "g"), "$1\u00a0").replace(new RegExp(`([${ZH_CJK}]) (?=\\d)`, "g"), "$1\u00a0").replace(/ ·(?= )/g, "\u00a0·")
    /* then a number touching a Chinese word, or followed by a comma and a word ("274，没有"), stays on one line with that word: WebKit
       broke after the comma, which takes no width at a line end, so the line read "274" and the next began 「没」 (0.7.29); it runs
       after the no-break spaces above, so it never takes the character one of them holds */
    .replace(new RegExp(`(${ZH_WHOLE}|[${ZH_CJK}])?(\\d+(?:[,.]\\d+)*%?)([，、；：]?[${ZH_CJK}])?`, "g"), (m, l, n, r) => l || r ? `<span class="nb-w">${m}</span>` : m)
    .replace(new RegExp(`(?:${ZH_WHOLE})(?=[ \u00a0](?:<span class="nb-w">)?\\d)`, "g"), '<span class="nb-w">$&</span>')).join("")
  /* names in a row, each kept whole (ML-DSA-65、SLH-DSA-SHA2-128s、…): Safari does not break after the 「、」 between two such spans, and the line ran off a phone (0.7.31) */
  .replace(/(<span class="nb-w">[^<]*<\/span>[、，；：])(?=<span class="nb-w">)/g, "$1<wbr>")
  .replace(new RegExp(`([\\d%])(</(?:a|b|strong|span|em)>) (?=[${ZH_CJK}])`, "g"), "$1$2\u00a0")
  .replace(new RegExp(`([${ZH_CJK}]) (<(?:a|b|strong|span|em)\\b[^>]*>\\d)`, "g"), "$1\u00a0$2")).join("")
  /* the same at the edge of a code element (its inside is left as it is): 写成 <code>1 / 3 / 5</code> */
  .replace(new RegExp(`([${ZH_CJK}]) (<code\\b[^>]*>\\d)`, "g"), "$1\u00a0$2").replace(new RegExp(`(\\d</code>) (?=[${ZH_CJK}])`, "g"), "$1\u00a0")
  .replace(/<span class="nb-w">(\d{4}-\d\d-\d\d)<\/span>/g, '<span class="nb-w dy">$1</span>'); /* a day has room on any screen: the narrowest, where nothing else holds its line, broke 40 of them (0.7.63) */
const oneDateStyle = (h) => h.split(/(<(script|style|code|pre|textarea|blockquote)\b[\s\S]*?<\/\2>|<[^>]*>)/).map((x, i) => (i % 3 === 1 ? tagDates(x) : i % 3 === 2 ? ""
  : window.PQ.lang === "en" ? isoDates(x, fmtDate)
  : x.replace(/(\d{4}) ?年 ?(\d{1,2}) ?月 ?(\d{1,2}) ?日 ?(?=([\u4e00-\u9fff0-9A-Za-z])?)/g, (_, y, m, d, nx) => `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}${nx ? " " : ""}`))).join("");
const D = window.PQ;
const lang = D.lang;
/* the space before an inline link or a following sentence: none after Chinese full-width punctuation */
const SEP = (s) => (/[。，：；！？、]$/.test(s) ? "" : " ");
const REPO = D.repo;
/* Chinese pages open the Chinese forms (same fields; scripts/triage.py reads both) */
/* every issue form has a Chinese twin (0.7.26: question, site-problem, integration and used-by had none); a Chinese page opens it */
const tplZh = (u) => lang === "zh" ? String(u).replace(/([?&]template=)(new-project|correction|question|site-problem|integration|used-by)\.yml/, "$1$2-zh.yml") : u;
const URL_FIX = REPO + `/issues/new?template=correction${lang === "zh" ? "-zh" : ""}.yml`;
const URL_SUBMIT = REPO + `/issues/new?template=new-project${lang === "zh" ? "-zh" : ""}.yml`;
const href = (p) => D.base + (lang === "zh" ? "zh/" : "") + p;
/* 0.7.26: every "suggest / correct" entry point also offers plain email, for readers without a GitHub account.
   0.7.28: the site's one contact address is this constant; the issue forms (.github/ISSUE_TEMPLATE, plain YAML) repeat it, and
   tests/test_contact_mail.py fails when any of them, or any other file of the site, names a different one */
const MAIL = "zhaoyaxuanhk@gmail.com", URL_MAIL = `mailto:${MAIL}`;
const noGh = () => `<div class="note-small nogh">${esc(L("no_gh"))} <a href="${URL_MAIL}">${MAIL}</a></div>`;
const chainURL = (id) => href(`chains/${id}/`);
const blob = (path) => `${REPO}/blob/main/${path}`;
const URL_LOG = REPO + "/issues?q=label%3Acorrection", URL_REC = REPO + "/tree/main/data/changes"; /* readers' corrections; every release's own list */
const URL_ASK = tplZh(REPO + "/issues/new?template=question.yml"), URL_X = "https://x.com/balance0014";
/* integration help: a developer or an AI agent stuck on the API, a file, a badge or a card; answered in the issue */
const URL_INTEGRATE = tplZh(REPO + "/issues/new?template=integration.yml");
const URL_BUG = tplZh(REPO + "/issues/new?template=site-problem.yml");
/* private reporting for security problems with the site or the data pipeline (GitHub security advisories) */
const URL_VULN = REPO + "/security/advisories/new";
/* page hooks: where the language switch should land, and copy-with-confirmation (set up in the browser) */
const TIP = { pos: () => location.hash, copy: () => {}, say: () => {}, fit: () => {} };
/* the button the reader pressed before this script came, read now: while the page is drawn the script presses buttons itself (what was open on Back,
   the choices in the address), and the script in the page's head noted those as well, so the last one was pressed twice and closed again */
const EARLY = globalThis.pqC;
/* the # part of the page's address. On Back, Forward and a reload the script in the page's head takes a plain "#name" off the address for
   up to 1.6 s (so the browser does not jump to it) and keeps it in PQ_HASH. A page that reads its view from the address asks here, never
   location.hash: read directly, the view came back as if nothing had been chosen (0.7.34: the Updates page's tab, the posts page's month) */
const HASH = () => location.hash || window.PQ_HASH || "";
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const UI = {
  en: {
    nav_chains: "Chains", nav_changes: "Updates", nav_x: "Projects' posts on X", nav_method: "Method", gh: "Data on GitHub",
    eyebrow: (d) => `Post-quantum signatures · data as of ${d}`,
    /* 0.7.26 (A5): one count per claim: all listed chains first (the figure the table and the share card give), split into default and
       opt-in, then the major chains that need upgrading, each number saying what it counts */
    verdict: (k, n, m, K = (x) => x, H = {}) => `${K(H.use, "all")} of the ${H.all} chains here offer post-quantum signatures on mainnet: ${K(H.default, "def")} by default, ${K(H.optin, "opt")} as an option. Of the ${K(n, "top")} major chains that need upgrading, ${k === 0 ? "none offers them yet" : `${K(k, "use")} already ${k === 1 ? "offers" : "offer"} them`}.`, v_what: "What these terms mean",
    pqsig_def: (d) => `Post-quantum signature: ${d.charAt(0).toLowerCase()}${d.slice(1)}`, major_def: (n) => `Major chains: the CoinGecko top ${n} by market cap that run their own network.`,
    values: ["Primary sources only", "Open data", "Stages cannot be paid for", "No prices or forecasts"],
    cat: { needs_upgrade: "Chains that need upgrading", native: "Post-quantum native", pre_mainnet: "Pre-mainnet" },
    cat_label: "Category", cat_done: "Upgraded",
    cat_s: { needs_upgrade: () => "Launched with classical signatures",
      native: () => "Post-quantum by default since genesis",
      pre_mainnet: () => "Designed for post-quantum signatures; none seen on a mainnet yet" },
    scope_l: (t) => `Scope: ${t}`, sc_all: (n) => `all ${n} chains listed`,
    en_up_h: "Chains that need upgrading", en_up_p: () => "on mainnet", en_up_all: (K, N) => `All listed chains that need upgrading, major or not: ${K} of ${N} at stage 4 or 5 (mainnet opt-in or default).`, en_nat_l: "", en_up_cav: "Starknet counts for its opt-in Falcon-512 accounts.", en_up_aud: (k, n) => `independent audits: ${k} of ${n}`, nat_ord: "", nat_live: "Producing blocks", act_k: { tl: "new milestone", x: "post on X", rel: "code release", commit: "code commit" }, ago: (n) => n === 0 ? "today" : n === 1 ? "yesterday" : n < 60 ? `${n} days ago` : `${Math.round(n / 30)} months ago`, en_up_go: "See all",
    gov_l: "NIST now deprecates P-256 and Ed25519 signatures and allows no new ones after 2027.", gov_go: "Government deadlines", totop: "Back to top", verdict_go: (k) => `Show the ${k} in the table`, v_six_l: (k) => `Which ${k}? Show them`, q_empty_c: "Type a coin's name or ticker first, e.g. BTC.", q_empty_d: "Type a name first, e.g. Bernstein.",
    v_scope: (n, all, top, nat, small, pre) => [`Major chains: the CoinGecko top ${n}.`, `All ${all}: ${top} major, ${nat} native, ${small} smaller, ${pre} pre-mainnet.`],
    nf_token: (n, s, r) => `${n}${s} is a token, not a chain (${r.charAt(0).toLowerCase() + r.slice(1)}), so it has no page here. What it can do about quantum attacks depends on the chain it is held on.`,
    nf_no: (q) => `We have no page for “${q}”.`, nf_why: "If it is a chain, we have not listed it.", nf_rules: "Listing rules", nf_closed: (n, s, note) => `${n}${s} has no page yet. ${note}`,
    nf_tok: ["A token follows the chain it is held on: ", "TRON", " (TRC-20), ", "Ethereum", " (ERC-20), ", "BNB Chain", " (BEP-20) or ", "Solana", " (SPL)."], no_gh: "No GitHub account? Email", sub_gh: "Needs a GitHub account; include a primary source",
    en_nat_h: "Post-quantum native chains", en_nat_p: (m) => `${m} chains. Earliest:`, en_nat_go: "See all",
    kpi_nat: "post-quantum native chains, post-quantum by default since genesis",
    tl_keys: { native: "Post-quantum native", needs_upgrade: "Opt-in on mainnet" },
    verdict_sub: (names, t3) => `${names ? `On mainnet today: ${names}. ` : ""}${t3 ? `Next closest, on a public test network: ${t3}.` : ""}`.trim(),
    kpi_top: (n) => `of the chains in the CoinGecko top ${n} that need upgrading offer post-quantum signatures on mainnet`,
    who: "For holders: which chains let you sign with post-quantum keys today.",
    check_l: "Check a coin", check_ph: "Coin or ticker, e.g. BTC", check_ph_s: "e.g. BTC", hero_q: "How far along is each blockchain with quantum resistance?", check_go: "Check",
    big: (names, s, sn) => s >= 4 ? `${names}: stage ${s} on the 0–5 scale (${sn}).` : `${names}: not yet. Stage ${s} on the 0–5 scale (${sn}).`,
    scope_eyebrow: (n, d) => `Scope: the ${n} chains in the CoinGecko top ${D.top_n} that need upgrading, each with a network of its own · market caps from ${d}`,
    recon: (all, c, top, use, def, opt, k) => `Listed: ${all} chains = ${c.needs_upgrade} that need upgrading (${top} of them in the CoinGecko top ${D.top_n}) + ${c.native} post-quantum native${c.pre_mainnet ? ` + ${c.pre_mainnet} pre-mainnet` : ""}.`,
    recon_dates: (dated, use) => `The timeline shows start dates for ${dated} of the ${use} chains. We haven’t found a source for the remaining dates.`,
    recon_mig: (nat, def, extra, ne, miss, nm) => `Migration shows ${nat} native rather than ${def}: ${[extra && `it also counts ${extra}, designed for post-quantum signatures from the start but without a live mainnet`, miss && `it leaves out ${miss}, which still ${nm === 1 ? "has" : "have"} coins under classical keys`].filter(Boolean).join("; ")}.`,
    strip_bib: "Copy BibTeX",
    about_h: "About", about_who: "Built and maintained by Balance Zhao, an AI and crypto writer who has researched post-quantum blockchains since 2020.",
    about_money: "Self-funded. Listing is free; no project pays to be listed or rated; no sponsors or ads.",
    about_links: "Profiles", ct_list: "To be listed or re-rated, open an issue with a primary source: code at a pinned commit, a release, chain data or the proposal repository. A project's own statement alone reaches stage 1 at most.",
    ct_log: "Public correction log",
    appeal: "Report an error", appeal_def: "Include a primary source: code, a release, chain data or the proposal repository.",
    appeal_more: "",
    pop_more: "More on the method page",
    na_deploy: "Not applicable: rated from stage 3", map_multi: "A chain can appear in more than one row.",
    kpi_use: (d, o) => `offer post-quantum signatures on mainnet (${d} default, ${o} opt-in)`,
    kpi_all: "chains, each rated on stages 0–5",
    ov_seg: (s, nm, c) => `Stage ${s} · ${nm}: ${plural(c, "chain", "chains")}. Show them in the table`,
    /* 0.7.8: the home charts state their answer in the title; the line under it says what is counted */
    st_title: (k, n) => k ? `${k} of ${n} major chains offer post-quantum signatures on mainnet` : `None of ${n} major chains offers post-quantum signatures on mainnet yet`,
    st_scope: () => `Scope: top ${D.top_n} chains that need an upgrade`,
    st_go: (n) => `See ${n === 1 ? "it" : `these ${n}`} in the table`, st_hint: "",
    yr_title: (y0, yb, most) => y0 === yb ? `Post-quantum signatures have been live on mainnet since ${y0}` : `Post-quantum signatures have been live on mainnet since ${y0}; ${most ? "most chains switched them on" : "more chains switched them on than in any other year"} in ${yb}`,
    yr_scope: (n) => `Stage 4 or 5: ${n} chains. Post-quantum native chains count from launch, the others from their upgrade.`,
    yr_undated: "Left off the chart because we haven’t found a source for their start dates:", yr_hint: "Select a bar to see that year's chains.",
    yr_bar: (y, n) => `${y}: ${plural(n, "chain", "chains")}. Show them`,
    mo_title: "Post-quantum milestones per month",
    mo_note: (n, a, b) => `Dated proposals, testnet steps and mainnet steps across all ${n} chains, ${a} to ${b}.`,
    mo_fine: "Entries marked \"Site check\" record our own checks, not project events, so they are not counted. The current month runs to the check date.",
    mo_types: ["Proposal", "Testnet", "Mainnet"],
    mo_tip: (m, a) => `${m}: ${plural(a[0], "proposal", "proposals")}, ${a[1]} testnet, ${a[2]} mainnet`,
    list_h: (n) => `${n} chains tracked`,
    none: "None", and: " and ",
    search: "Search chains, schemes or tickers", search_ph: "Chain or ticker", f_all: "All", f_top: `Top ${D.top_n}`, f_optin: "Mainnet opt-in", f_native: "Post-quantum native", f_early: "Not on mainnet yet",
    f_label: "Filter by group", sort_label: "Sort",
    stage_chip: (s, nm) => `Stage ${s} · ${nm}`, stage_clear: "Clear the stage filter",
    sort_default: "By category (default)", ord_mcap: "biggest first", ord_gen: "oldest first", ord_name: "A to Z", sort_stage_d: "Stage: highest first", sort_stage_a: "Stage: lowest first", sort_since_d: "Usable since: newest first", sort_prog_a: "Latest milestone: oldest first", sort_name_d: "Name: Z to A", sort_name: "Name: A to Z",
    /* the headings of a sorted list: [heading, the order inside it (under "newest or highest first", under the reverse)] */
    sg_n: (h, n) => `${h} · ${plural(n, "chain", "chains")}`, sg_cap: "largest market cap first",
    sg_since: [["Usable on mainnet", "by the day post-quantum signatures first became usable, newest first", "by the day post-quantum signatures first became usable, oldest first"], ["Usable on mainnet, first day not sourced yet", "the date is added once a primary source is found"], ["Not usable on mainnet yet"]],
    sg_stage: (n, nm) => `Stage ${n} · ${nm}`, sg_stage_o: ["by the day it became usable, newest first", "by the day it became usable, oldest first"],
    sg_prog: [["With a milestone", "by the date of the latest one, newest first", "by the date of the latest one, oldest first"], ["No milestone yet"]],
    shown: (n, t) => n < t ? `${n} of ${t}` : `${t}`, empty: "No chains match.",
    th_chain: "Chain", th_stage: "Stage", th_algo: "Scheme and standard", th_net: "Network status", th_latest: "Latest milestone", th_open: "Open",
    k_upgrading: "Classical signatures", k_native: "Native", k_early: "Native · testnet",
    rank: (r) => `#${r} by market cap`,
    more: "More", less: "Less",
    blk_t: (t) => `That block is from ${t}.`, checked_on: (d) => `checked on ${d}`,
    blocks_short: (t) => `Latest block · ${t}`, blk_old: "Last block read", blk_ago: (d, q) => `${d} days before the check on ${q}`, blocks_old: (t, d) => `Last block read · ${t} (${d} days old, not current)`,
    no_block: "Endpoint did not respond", no_probe: "No public block endpoint", commits: (n) => `${n.toLocaleString("en-US")} commit${n === 1 ? "" : "s"} in 90 days`, no_repo: "No public node repo found",
    threshold: (m) => `Counted as running when, at the check, the newest block was under ${m} min old. With no check in the last 36 hours, the page says so instead.`,
    queried: "queried",
    st_ok: "Running", st_quiet: "Running · no new code in 90 days", st_ok_t: "Testnet running", st_quiet_t: "Testnet running · no new code in 90 days", st_stalled: "No recent blocks", st_unknown: "Check unavailable", st_late: "No new block read", st_old: "Not checked in the last 36 hours",
    checked_tag: "Site check", tl_earlier: (n) => `Show ${n} earlier`, tl_nd_h: "No date found", tl_closed: "Proposals closed without being merged",
    /* the chain page's opening line and its three short answers (scripts/answer.py; 0.7.30) */
    an_chk: (d) => `Content checked ${d}`,
    ha_nodate: "The source gives no date", ask: { exposed: "Is my public key already visible?", later: "What will I have to do later?", enough: "Is adding a new key enough?", private: "Is a post-quantum address private?", past: "What about past private payments?" },
    /* 0.7.31: the steps of a chain page's first card */
    ql_h: ["Coin", "How to switch", "Coins you already hold"], ql_old_l: "Your coins", ql_old: ["Change the key, keep the address", "Move to a new address", "or"], ql_kind: { wallet: "Wallet", wallet3: "Third-party wallet", cli: "Command line", sdk: "Developer kit", none: "None confirmed" },
    st_toc: "Where it stands", st_h: (s, n) => (s === 5 ? "Stage 5 reached, the last step" : s === 0 ? "Stage 0 now, nothing public yet" : `Stage ${s} now, next step: ${n.toLowerCase()}`),
    st_now: "Here now", st_next: "next", st_done: "reached", st_since: (d) => `since ${d}`, st_launch: (d) => `since launch, ${d}`, st_open: (d) => `mainnet launched ${d}`, st_chk: (d) => `checked ${d}`,
    st_miss: "Needed", st_target: "Target", st_none: "No published date found", st_none_s: "No published date found for this step", tk: { on: "Milestone", np: "News, such as a roadmap, research or a draft not merged yet", c: "The colour is the step it belongs to." }, nat_open: "The node accepts only post-quantum signatures today. Whether it did from the genesis block could not be checked.", st_pend: (s) => `By the project's own account this is stage ${s}; we have not confirmed it`, st_plan: "No published date found", st_past: "Date passed, not seen yet",
    st_last: "New wallets use a post-quantum signature by default.", st_later: "After that", st_before: "Earlier steps", st_norec: "Passed · date not found", st_ours: (d, s) => `Passed · date not found · rated stage ${s} on ${d}`, st_more: () => `Passed · date not found`,
    st_native_n: "Never needed", st_same: "(same source as the step above)", st_open_n: "No earlier steps on record", st_native: "Post-quantum signatures since launch day, so there was nothing to upgrade.", st_nosig: "Classical signatures were never used, so there was nothing to upgrade.", st_src: { code: "Code", proposal: "Proposal" }, st_date: "Source of the date",
    st_sig: "Signatures", st_nexth: "What comes next, with dates", call_on: (d) => `, ${d}`, st_rule: "The stage shows the furthest step the chain has reached. We mark any intermediate steps that are still incomplete.", st_how: "How stages are set",
    today_lead: (s, tool, wal) => s === 5 ? "Yes, by default." : s === 4 ? (tool ? "Yes, if you opt in." : wal ? "Possible on mainnet." : "Possible on mainnet; no wallet support confirmed yet.") : s === 3 ? "Only on a testnet." : "No.",
    net_view: "Check it on a block explorer", net_src: "Read from", xchk_ok: (h, t) => `Independent explorer: block #${h}, block time ${t}.`, xchk_no: "The independent explorer did not answer.", xchk_none: (t, q) => `No new block since ${t} (read ${q}).`,
    blk_see: "The latest block is on its explorer", own_src: { project: "Data: project explorer", project1: "Data: project explorer only", community: "Data: community explorer", community1: "Data: community explorer only" },
    e_src: "Sources", e_consensus: "Consensus", e_release: "Latest release", e_code: "Code activity", e_reviewed: "Checked", checked_each: (r, n, m, x, e) => `Each part of this page has its own check date.\nSources and claims, last checked: ${r}\nNetwork and code data: ${n}\nMarket-cap rank: ${m}${x ? `\nPosts on X, originals opened: ${x}` : ""}${e ? `\nSupply and fees: ${e}` : ""}`,
    archived: (k) => `${k} (archived copy)`, pre: " (pre-release)", tag_only: " (tag only)", also: "Also", also_n: (r, n) => ` (${r}: ${n.toLocaleString("en-US")})`,
    lead: "lead",
    stage_names: ["No public work", "Research", "Proposal", "Testnet", "Mainnet opt-in", "Mainnet default"],
    sst_l: (n) => `The ${n} chains by stage. Press a stage to list its chains.`, sst_h: (n) => `The ${n} chains by stage`, sst_all: "All chains", on_main: "On mainnet", dens: "Rows in the list", dens_c: "Compact", dens_f: "Details", lat_k: "Progress", up_on: (d) => `Live since ${d}`, up_not: "Not live yet", cmp_with: "Compare", cmp_pick: (n) => `Compare ${n} with:`,
    wk_h: (n) => `${n} ${n === 1 ? "chain" : "chains"} moved a stage in the last 7 days`, wk_0: "No chain moved a stage in the last 7 days", wk_5: "The latest five.", wk_last: (d) => `Last one: ${d}`, upd_s: "Stage changes", upd_mv: (a, b) => `Stage ${a} → ${b}`,
    stage_word: "Stage",
    cn_prev: "Previous chain", cn_next: "Next chain", cn_rel: "Related chains", cn_label: "More chains", cn_dz: "Designers",
    d_back: "All chains", d_today: "Where it stands today", d_watch: "Keep in mind", d_can: "What you can do now", d_next: "What to watch next",
    d_timeline: "Timeline", d_facts: "At a glance", d_stage: "Stage", d_algo: "Signature scheme", d_net: "Network", d_checked: "Network data as of", d_unv: "Claims we could not verify",
    d_unv_note: "These are left out of the stage until a primary source confirms them.",
    d_fix: "Something on this page wrong or out of date? Report it with a primary source.",
    d_fix_btn: "Report an error", d_scale: "Where it stands on the 0 to 5 scale",
    q: (nm) => `Is ${nm} quantum resistant?`,
    stale: (date, d) => `Data checked ${date} (${d} days ago).`,
    types: { research: "Research", proposal: "Proposal", code: "Code", testnet: "Testnet", mainnet: "Mainnet", planned: "Planned", wallet: "Wallet", thirdparty: "Third party", tracker: "Tracker", network: "Network" },
    grades: { primary: "Primary source", official: "Project statement", unverified: "Unverified" },
    source: "Source", undated: "Undated", status: "Status",
    
    wl_nc: "pending listing, not counted", s90_cols: ["Date", "Chain", "Ticker", "Stage"], s90_now: "New since the last release", rated_on: (d) => `${d}`, lp_none: "Nothing in the last 90 days.", lp_n: (n) => `${n} chains`, rel_add: "New on the list", s90_h: "Stage changes in the last 90 days", s90_none: "No chain changed stage in the last 90 days.",
    ev: { hour: "Updated hourly", day: "Updated daily", two: "Updated every two days", week: "Updated weekly", twice: "Updated twice a week", month: "Updated monthly", check: "Checked daily", read: "Checked" }, ev_old: (d) => `No new number since ${d}`, ev_new: (d) => `Counted another way from ${d}`,
    arc: "Archived", arc_t: (d) => `Copy on the Internet Archive\u2019s Wayback Machine, saved ${d}`, at_wk_h: "Wikipedia page views per month", at_wk_p: (n) => `English ${n}`, at_wk_zh: (n) => `Chinese ${n}`, at_wk_k: (t) => `The line: the English article “${t}”`, at_wk_from: (m) => `Counted since ${m}`, at_wk_src: "the article on Wikipedia", at_wk_alt: (a, n) => `Monthly views of the English Wikipedia article Post-quantum cryptography since ${a}; latest month ${n}`, xt_h_comm: "Talk on X about it and quantum", xt_h_all: "Talk on X that mentions it", xc_ofa: (c) => `Talk on X that mentions ${c}, by anyone`, sigs_tn: "Testnet, not verified", xc_how: "How we count", xc_week: (n, k, a, b) => `Last ${k} days (${a} to ${b}): ${n} posts`, xc_prev: (n) => `last week ${n}`, xc_vs: "vs last week", xc_month: (n) => `${n} posts in the same week last month`, xc_q: (n, k) => `Of those, ${n} post${n === "1" ? "" : "s"} mentioned quantum topics.`, xc_note: (d) => `Posts counted by the coin's name and ticker, not read, so some may be about something else with the same name. Reposts are not counted. Updated every Monday and Thursday. As of ${d}.`, 
    c_rss: "Follow by RSS",
    tracker: "Tracker",
    sub_h: "Chain missing?", cl_h: "Report an error or a missing chain", cl_p: "Both go through a GitHub issue with a primary source.",
    f_by: "By ", f_onx: "@balance0014 on X", foot_btn_fix: "Report an error", foot_btn_submit: "Submit a chain", foot_btn_repo: "Open the repository",
    foot_cite: (v, d) => `Version ${v}, ${d}. Data CC BY 4.0, code PolyForm Shield 1.0.0.`, foot_cite_link: "How to cite", foot_log: "Code changelog",
    how_h: "How stages are assigned", toc: "On this page", gl_h: "Glossary", gl_p: "", gl_cols: ["Term", "In one line"], gl_moved: "Every term the site uses, in one line each, is on the questions page", ec_more: "How we rate the hard cases", tp_updated: (d) => `Checked ${d}`,
    nav_att: "Quantum attention", flame_t: (x) => `Posts on X about quantum: the last 7 days are ${x.toFixed(1)} times the 52-week average`, nav_att_s: "Attention", at_week: (a) => `the week of ${a}`, at_span: (a, b) => `${a} to ${b}`,
    at_h: (d) => `Quantum attention on X, 7 days to ${d}`, at_sc_h: "How many are on topic",
    at_risk: "This measures attention, not risk.", at_cmp: (a, b) => `${a} to ${b}`,
    at_sub: "",
    at_s1: "posts about quantum and crypto in those 7 days", at_s2: "vs. the previous 7 days", at_s2s: (n) => `${n} posts in the previous 7 days`, at_s3: "vs. weekly avg. (52 weeks)", at_s3s: (n) => `average ${n} a week`,
    at_rank: (k, n, w) => `Last complete week (week of ${w}): ${k === 1 ? "the highest" : ordinal(k) + " highest"} of ${n} complete weeks since 2018`, at_rank_def: "Only complete Monday–Sunday weeks are ranked; the week in progress is not. Flagged weeks are left out.", at_mark: (d) => `7 days to ${d}`, at_run: (k) => `This week so far (day ${k} of 7)`,
    at_ch: "Posts per week, by language", m_more: "Details", m_tl: { "rules": "Rated at the highest stage the sources prove. Hiding public keys alone gets a chain no higher than stage 2. Its own claims alone get it no higher than stage 1.", "stage-evidence": "Stages 3 to 5 need node code, a release or chain data; an SDK or docs are not enough.", "categories": "We group chains by whether the mainnet is live and whether it was post-quantum at launch.", "network": "Each chain's newest block is read every day; a chain with no recent block is marked.", "algorithms": "What each algorithm tag means, and where each scheme stands in NIST’s process.", "evidence": "Only primary sources set stages 2 to 5; a project's own roadmap can support stage 1.", "xtalk": "Only quantum posts by people with a public role in the chain, each opened and checked.", "charts": "Every chart is drawn from the same data file; no number is typed by hand.", "coverage": "Top-200 coins with their own network, plus post-quantum chains and projects.", "updates": "Automated checks run daily; no script changes a stage.", "limits": "Rates what each protocol supports. Wallets, exchanges and bridges are not rated.",
      "groups": "One row per option; a chain that uses several signatures counts under each of them.", "numbers": (h) => `${h.use} of ${h.all} chains support post-quantum signatures on mainnet: ${h.default} by default, ${h.optin} opt-in.`, "data": "Chain data is read daily, posts on X twice a week.", "versions": (h, v) => `v${v} is in use; every change is recorded with its day.`, "dates": "A milestone carries the day it happened (UTC); the day we checked is given apart.", "cite": "Free to use, also commercially, with a credit and a link." }, at_ch_m: "Posts per month, by language", at_gw: "By week", at_gm: "By month", at_month: (y, m) => `${MONTHS_EN[m - 1]} ${y}`, at_run_n: (k, n) => `This week (${k}/7 days): ${n}`, at_run_m: (k, d) => `This month, in progress (day ${k} of ${d})`, at_ctl: "Chart range and scale", at_r3m: "3 mo", at_r3m_l: "Last 3 months", at_r1y: "1 yr", at_r1y_l: "Last year", at_r5: "5 yr", at_r5_l: "Last 5 years", at_rall: "Since 2018", at_rall_l: "Since 2018", at_lin: "Linear", at_log: "Log", at_ch_d: "Posts per day, by language", at_ch_w: "Posts per week, by language",
    at_nv: "Time navigator, 2018 to now", at_nv_l: "Start of the period shown", at_nv_r: "End of the period shown", at_nv_m: "Move the period shown", at_reset: "Reset", at_scale: "Scale", at_zoom: "Drag the ends of the strip above to zoom; drag its middle to move.",
    at_ax: { d: "posts per day", w: "posts per week", m: "posts per month" },
    at_c_vs: { d: "vs the same day last week", w: "vs the week before", m: "vs the month before" }, at_c_unit: { d: "day", w: "week", m: "month" },
    at_c_hi: (d) => `The most since ${d}`, at_c_hi0: (y) => `The most since our data begins in ${y}`, at_c_x: (x, u) => `${x}× the previous year’s average posts per ${u}`,
    at_c_wk: (d) => `the week of ${d}`, at_c_ev: "What happened around then", at_c_src: "Source", at_c_more: "Read more", at_c_open: "Tap again to read more",
    at_c_part: (k, n) => `Not over yet: ${k} of ${n} days so far`, at_c_idle: { d: "Tap the chart to read one day", w: "Tap the chart to read one week", m: "Tap the chart to read one month" },
    at_c_ar: { up: "up", down: "down" }, at_c_views: "page views", at_wk_kb: "Page views chart: use the left and right arrow keys to read each month",
    ms_rank: (k, n) => `${ordinal(k)} of ${n} chains to get post-quantum signatures on mainnet`, ms_yr: (k, n, y) => `${ordinal(k)} of the ${n} chains whose mainnet first supported post-quantum signatures in ${y}`, ms_evh: "What happened",
    ms_live: "Post-quantum signatures went live on mainnet", ms_basis: (b) => `Date taken from: ${b}`, mo_u: "milestones", mo_vs: { all: "vs the year before", y2: "vs the month before", m3: "vs the week before" },
    at_posts: "Posts", at_en: "English", at_zh: "Chinese", at_other: "Other languages", at_k_flag: "Flagged week",
    at_kb: "Weekly posts chart: use the left and right arrow keys to read each week",
    at_chart_alt: (a, b, u) => `Posts on X mentioning quantum and crypto keywords, ${u}, ${a} to ${b}, stacked by language, with numbered flags on peaks that have a sourced event`,
    at_flag: (n, d) => `Peak ${n}, busiest on ${d}: see what happened at the time`, at_k_num: "Circled number: the peak with that number in the list below", at_sv_num: "Circled number: a peak, listed by number on the page",
    at_ch_note: (r, m) => `Numbered flags mark peaks (rule below); tap one to see what happened. Striped weeks are flagged (spam, or a jump with no matching news): drawn as counted, left out of the baseline, rank and peaks.`,
    at_tip_all: (n) => `${n} posts`, at_tip_r: (r) => `${r} times the median of the 8 normal weeks before`,
    at_ev_h: "Peaks and what happened at the time", at_ev_p: "Timing is not proof of cause.", at_ev_l: ["Busiest day", "What happened", "Posts vs. usual", "Afterwards"], at_ev_on: (d) => `(on ${d})`, at_ev_d: "Happened", at_ev_x: "vs. usual", at_ev_b: (b) => b == null ? "still above its usual level" : b > 12 ? "above its usual level for months" : b === 1 ? "usual level again after 1 week" : `usual level again after ${b} weeks`,
    at_ev_wait: "Cause not identified", at_ev_none: (l) => `No event with a primary source found for the peaks of ${l}.`, at_ev_now: "now",
    at_ev_q: (n, r) => `${n} posts · ${r}× normal`,
    at_ev_run: (n, d, k) => `${n} posts on ${d}. This week so far (day ${k} of 7): not compared yet.`,
    at_ev_nopk: (n, d) => `${n} posts on ${d}. That week didn’t meet the criteria for a peak.`,
    at_dl_h: "Download, credit and embed", at_ec: "Embed, cite, other formats", at_dl_o: "Other formats", at_dl_w: "Weekly CSV", at_dl_d: "Daily CSV", at_dl_wj: "Weekly JSON", at_dl_dj: "Daily JSON", at_cite_h: "Cite this",
    at_cite_acc: (v, d) => `, data version ${v}, data to ${d}.`,
    at_cite: (n, a, b, up, p, x) => `Quantum attention: ${n} posts on X mentioning quantum and crypto keywords from ${a} to ${b}, ${up ? "up" : "down"} ${p}% from the previous 7 days and ${x} times the previous 52 weeks’ weekly average. Data: Post-Quantum Blockchains · github.com/Balance0014/post-quantum-blockchains · by @balance0014 (x.com/balance0014)`,
    at_lic: "",
    at_emb_h: "Embed the chart", at_emb_p: "",
    at_emb_code: "HTML", at_emb_alt: "Quantum attention: posts on X per week mentioning quantum and crypto keywords (Post-Quantum Blockchains by @balance0014)",
    at_save_foot: (a, g, v) => [`Posts on X per ${{ d: "day", w: "week", m: "month" }[g]} (X official counts), data to ${a}`, "Post-Quantum Blockchains · github.com/Balance0014/post-quantum-blockchains · @balance0014"],
    at_m_h: "Method", at_m1h: "What is counted",
    at_m1: (a, z, b, o) => `Posts on X that match the query below, reposts left out, replies counted. From ${a} to ${z}: X’s official full-archive counts. From ${b}: X’s recent counts, fetched in batches by our search assistant with the same query; on the ${o[0]} days both cover, the two differ by under ${o[1]}%. The chart marks the last day in the data. Weeks start on Monday.`,
    at_m2h: "Languages", at_m2: "English is X’s `lang:en` and Chinese is `lang:zh`; other languages are all posts minus English minus Chinese.",
    at_m3h: "Left out", at_mch: "Cleaning",
    at_m8h: "Headline numbers",
    at_m8: (d) => `The top sentence and numbers use the 7 days to ${d} (the last day of data), not a calendar week, and update with new counts. They compare the count with the previous 7 days and with the average weekly count across the 52 complete, unflagged weeks preceding the 7-day period (no overlap). The rank is that of the latest complete Monday–Sunday week among every complete, unflagged week since 2018 (1 + the number of weeks with more posts); the week in progress is not ranked.`,
    at_m5h: "Peaks and rank",
    at_m5: (r, m) => `A peak is a complete week with at least ${r} times the median of the 8 normal weeks before it (complete and not flagged) and at least ${m} posts; peaks no more than two weeks apart count as one. “Back to the usual level” is the first later normal week under 1.5 times the median before the peak. Rank orders complete weeks by post count, flagged weeks left out (1 is the busiest).`,
    at_m6h: "Limits", at_m7h: "The query",
    attk_l: () => "X posts mentioning quantum and crypto keywords, last 7 days", attk_sp: (a, b) => `7-day totals, ${a} to ${b}`, attk_t: "Quantum attention", talk_h: "Quantum talk on X", attk_go: "See quantum attention", attk_n: (p) => `${p} vs. the previous 7 days`,
    attk_sc: (a, b) => `${a} to ${b}`,
    attk_def: (d) => `Posts on X in the 7 days to ${d} that match our public query of quantum and crypto keywords, from X’s official counts, reposts left out. The attention page gives a sample check of how many are on topic.`,
    nav_overview: "Overview", nav_timeline: "Timeline", nav_data: "Data", nav_contact: "Contact",
    nav_about: "About", nav_disc: "Disclaimer", brand_name: "Post-Quantum Blockchains",
    nav_designers: "Signature standards and designers", nav_official: "Government deadlines", f_h2: "Reference and data",
    ng: { tracker: "Tracker", updates: "Latest", research: "Research", about: "Project" }, new_dot: "New since yesterday", flame_w: (x) => `Posts ${x.toFixed(1)}× usual`, ng_chains: "All chains", ng_timeline: "Mainnet timeline", nav_topics: "Topics", ng_data: "Data",
    ac_go: "Quantum address check", ac_home: "See if your address’s public key is public. No keys or sign-up needed.", nf_addr: "This looks like an address, not a coin.",
    fd_t: "Search chains and pages", nw_h: "Updates", nw_t: "Search the updates", nw_ph: "Search: a coin, wallet, audit, Dec 29…", nw_wait: "Loading all updates…", nw_pha: "A coin: its trend and its posts", nw_ta: "Search a coin or a topic", nw_n: (n) => `${n} result${n === "1" ? "" : "s"}`, nw_fix: (a, b) => `Showing “${b}”. You typed “${a}”.`, nw_near: (w) => (w ? `Similar wording: found by “${w}”` : "Similar wording"), nw_also: (c) => `Other chains’ updates that mention ${c}`, nw_no: (q) => `Nothing found for “${q}”`, nw_zero: (w, p) => `${w}: no ${p ? "posts" : "updates"}`, nw_first: (d) => `The earliest is from ${d}.`, nw_last: (d) => `The latest is from ${d}.`, nw_drop: (x, n) => `Without “${x}”: ${n}`, nw_rest: (x, n) => `All on ${x}: ${n}`, nw_rm: (x) => `Remove “${x}”`, nw_cond: "What you searched for", nw_go: (c) => `${c}: its page`, nw_team: "Posts by the project and its core developers", nw_nopost: "None found on quantum so far.", nw_newest: "See the newest updates", nw_clear: "Clear the search", nw_only: (c) => `Talk on X about ${c}`, nf_updq: (q) => `Search the updates for “${q}”`, nf_name: "The table is searched by name. It has:", nw_all: (n) => `All ${n} updates`, nw_page: "Its page", nw_more: (n) => `Show ${n} more`, nw_fail: "The updates did not load. Check the connection and type again.", fd_ph: "Coin, page or news", fd_close: "Close", fd_watch: "Pending listing", hc_rv: "Last reviewed", hc_use: (y) => `Usable on mainnet today: ${y ? "Yes" : "No"}`, hc_ev: "Latest event", fd_keys: "↑ ↓ to choose · Enter to open · Esc to close", fd_page: "Page", fd_pages: "Pages", fd_chains: "Chains", fd_big: "Largest chains", fd_wait: "Loading the list", fd_none: "No results", fd_n: (n) => (n === 1 ? "1 result" : `${n} results`),
    cons_label: "Consensus", issue_label: "Issuance", cap_label: "Max supply",
    burn_label: "Burning", cap_label2: "Supply cap", burn_kv: {}, cap_none: "No maximum", cap_nocoin: "No coin of its own", cap_approx: "About ", cap_unver: "Not verified", cap_about: () => "",
    econ_src: (h, d) => `Source: ${h}${d ? ` · supply data checked ${d}` : ""}`,
    dz_title: "Signature standards and designers",
    dz_lede: "NIST signature standards, the chains that use or propose them, and their designers.",
    dz_all: (n) => `Show all ${n}`, dz_q_l: "Look up a cryptographer", dz_q_ph: "Search designers", dz_q_go: "Look up",
    dz_found: (n) => n === 1 ? "Found in NIST's signature submissions:" : `${n} people in NIST's signature submissions match:`,
    dz_asked: (q) => `You looked up “${q}”.`,
    dz_none: "Not in NIST's signature submissions.",
    dz_more: (n) => `${n} more match; type more of the name.`,
    dz_also: (v) => `Also written on NIST's pages as: ${v}`,
    dz_affil: "Affiliation at submission", dz_zhsrc: "Chinese name from",
    dzp_lede: (n, k, c) => `${n} is named on ${k} NIST post-quantum signature submission${k === 1 ? "" : "s"}. ${c ? `${c} chain${c === 1 ? "" : "s"} tracked here use${c === 1 ? "s" : ""} ${k === 1 ? "it" : "at least one of them"}.` : `No chain tracked here uses ${k === 1 ? "it" : "any of them"} yet.`}`,
    dzp_subs_h: (k) => `NIST signature submissions (${k})`, dzp_team: (k) => (k === 1 ? "Sole submitter" : `One of ${k} submitters`), dzp_co: (n) => `Co-submitters (${n})`,
    dzp_use_h: "Tracked chains that use, test or propose these schemes", dzp_use0: "No chain tracked here uses or proposes these schemes yet.", dzp_via: "Scheme",
    dzp_src: "From NIST's public record: its round pages and the submission documents (the affiliation as they state it). The chains and their stages are this site's data.",
    dzp_search: "Look up another name", dz_open: (n) => `Open ${n}'s page`,
    dz_counts: (c, l) => `NIST received ${c.orig + c.add} signature submissions from ${c.authors} people. NIST selected ${c.std}: ${l[0].join(" and ")} ${l[0].length === 1 ? "is a standard" : "are standards"}${l[1].length ? `, and the standard for ${l[1].join(" and ")} is still being written` : ""}. The other ${c.rest}, ${c.wd} of them withdrawn, are listed below by round.`,
    dz_where: "To see the names, open “people on the team” on a standard's card, or any group below. If you know a name, use the search at the top of the page.",
    dz_extra: (c) => { const and = (l) => l.join(" and "); return `Besides those ${c.rest}, the groups also list ${c.kem.length + c.merged.length} that are not counted in the ${c.orig + c.add}: ${and(c.kem)}, encryption submissions that included a signature${c.kem_wd.length ? ` (${and(c.kem_wd)} was withdrawn too)` : ""}, and ${and(c.merged)}, a later merger of two submissions.`; },
    dz_apart: "Not shown to be FIPS 204 ML-DSA, so not counted",
    dz_std_h: "Standards and their status at NIST", dz_who_h: "Who designed them", dz_final: (d) => `Final, published ${d}`, dz_final_l: "Final standard", dz_proj: "NIST PQC project", dz_indev_l: "In development", dz_indev: (d) => `No draft yet · checked daily · ${d}`, dz_from: (n) => `From the ${n} submission`, dz_team: (n) => `${n} people on the team`,
    dz_pub: "Published", dz_drafting: "Standard still being drafted",
    dz_other_h: "Every other submission, by round, newest first", dz_ann: (d) => `Announced ${d}`, dz_closed: (d) => `Call closed ${d}`, dz_gsrc: { on3: "NIST news, 2026", on2: "NIST IR 8528", on1: "NIST news, 2023", r3f: "NIST IR 8309", r3a: "NIST news, 2020", r2: "NIST news, 2019", r1: "NIST round 1 page" }, dz_people: (n) => `${n} people`,
    dz_step: { standard: "Selected by NIST", on3: "NIST’s call for more signatures: round 3, being evaluated now", r3f: "NIST’s original call: round 3 finalist", r3a: "NIST’s original call: round 3 alternate", on2: "NIST’s call for more signatures: got as far as round 2", r2: "NIST’s original call: got as far as round 2", on1: "NIST’s call for more signatures: round 1", r1: "NIST’s original call: round 1", wd: "Withdrawn" },
    dz_kem: "Encryption submission, signature included", dz_wd: { team: "Withdrawn by the submission team", nist: "Marked withdrawn on NIST's page" },
    dz_src: "NIST page", dz_use: { live: "On mainnet", test: "Testnet only", plan: "Proposed or researched" }, dz_use0: "No listed chain uses or proposes it yet", dz_dl: "Download the list (JSON)",
    sz_h: "Post-quantum signatures: how large are the public key and the signature",
    sz_note: "Post-quantum public key and signature sizes (not full transaction size).",
    sz_more: "Notes",
    sz_src: "The figure follows Balance's post-quantum research",
    sz_main: "In use on mainnet", sz_all: "All", sz_btn: (t, n) => `${t} · ${n}`, sz_num: (n, m) => `Number in a dot = chains that use it. A chain using several counts once for each. ${n} ${n === 1 ? "chain is" : "chains are"} in the chart${m ? `, ${m} below it` : ""}.`,
    sz_own: "White ring: the project's own parameters", sz_unused: (f, more, n) => `${f}${more ? " and other families" : ""}: none of the ${n} chains uses them.`,
    sz_out: (n) => `Not in the chart: ${n} ${n === 1 ? "chain" : "chains"}, by reason`, sz_why: { proof: "Proof instead of a signature", varies: "Signature size varies or is not published", unstated: "Parameter set not stated", apart: "Not shown to be FIPS 204 ML-DSA", none: "Not chosen yet" },
    sz_fam: { "lattice-based": "Lattice", "hash-based": "Hash-based", multivariate: "Multivariate", classical: "Classical reference" },
    sz_nist: (n) => `NIST security category ${n}`, sz_tgt: (n) => `target category ${n}`, sz_nocat: "no NIST security category",
    sz_pk: "Public key", sz_sig: "Signature", sz_pk_ax: "Public key (bytes)", sz_sig_ax: "Signature (bytes)", sz_bytes: (n) => `${n.toLocaleString("en-US")} bytes`,
    sz_n: (n) => n === 1 ? "1 chain" : `${n} chains`,
    sz_g: { mainnet: "In use on mainnet", verify: "Contracts can check it; holders cannot sign with it", proposal: "Proposal", testnet: "Testnet" },
    sz_close: "Close", sz_ownp: "the project's own parameters",
    sz_pick: "Algorithm", sz_choose: "Find a point by name",
    sz_falcon: "Falcon is counted with its padded signature size.",
    sz_ref: { main: "Reference point: no chain uses this parameter set on mainnet.", all: "Reference point: no listed chain uses, tests or proposes this parameter set." },
    sz_hol: { main: "Hollow circle: reference point, no chain uses it on mainnet", all: "Hollow circle: reference point, no listed chain uses it" }, sz_true: "Small grey dot: a circle's true position, when it was moved aside to avoid an overlap",
    sz_ex: (l, n) => l + (n ? ` and ${n} more` : ""), sz_dn: (n) => `${n} more ${n === 1 ? "chain" : "chains"} below`,
    dz_note: "Facts from NIST's public record: names, affiliations as submissions state them, the scheme and how far it got. No person is rated. An attack is attributed to the parameter sets NIST names; a scheme is called broken only where NIST says so.",
    of_lede: "Standards and deadlines for moving to post-quantum cryptography, from NIST, NSA, the White House and others. Each entry quotes its source.",
    of_axis: "Government documents and the deadlines they set, to 2035", of_cd: (n) => ["", n === 1 ? " year to 2032" : " years to 2032"], of_today: "Today",
    of_year: (y, n) => `${y}: ${n === 1 ? "1 document sets a deadline" : `${n} documents set deadlines`} this year`,
    of_cat: { standard: "Standard", deadline: "Deadline", risk: "Risk warning" }, of_all: "All",
    of_list_h: "Every document", of_next_h: "Coming next", of_next_note: "Milestones the agencies have announced themselves, with the source. Where no date is announced, we say so and do not guess one.",
    of_quote: "In the document's words", of_sched: "CNSA 2.0, year by year (from the advisory)", of_sched_cols: ["Systems", "As stated"],
    of_open: "Read the original", of_dl: "Download the timeline (JSON)",
    of_hero: "NIST's new dates: curves smaller than 384 bits, such as P-256 and Ed25519, are deprecated now, with no new signatures after 2027. All quantum-vulnerable signatures: planned to be generally disallowed after 2032.",
    of_hero_src: (d) => `Source: NIST, Cryptographic Algorithm Transitions, ${d}`,
    of_lad_h: "Deadlines by country", of_chk: (d, more) => `Checked against the originals: ${[...new Set(more.map((m) => m[1]))].map((x) => `${more.filter((m) => m[1] === x).map((m) => m[0]).join(" and ")} on ${x}, `).join("")}${more.length ? "the others " : ""}on ${d}.`,
    ms_h: "More sources", of_done: (p, w) => `${p} · done by ${w}`, of_kind: { start: "Start migrating", plan: "Plan ready", deprecated: "Deprecated", complete: "Transition complete", disallow: "Disallowed" }, of_circle: "Start migrating, or plan ready", of_solid: "Solid: a rule", of_hollow: "Outline: guidance, a recommendation or an expected date", of_for: "For", of_this_year: "this year",
    of_cap: (y, m, end) => end ? `End ${y}` : `${MONTHS_EN[m - 1].slice(0, 3)} ${y}`,
    of_day: { day: (d) => d, month: (d, y, m) => `${d} (the document says from ${MONTHS_EN[m - 1]} ${y})`, end: (d, y) => `${d} (the end of ${y})`, year: (d, y) => `${d} (the document says only ${y}; drawn at the end of it)` },
    of_lg_doc: "A circle is the day a document came out:", of_lg_mixed: "Several kinds that day", of_lg_n: "Number: how many came out within two weeks", of_lg_y: "A year that documents set a deadline in; choose it to see which",
    of_mean_h: "What it means for your coins", of_mean_a: "These deadlines are for governments, systems that follow NIST standards and, in some countries, banks and other key sectors. None of them applies to a blockchain or asks anything of you.", of_mean_kr: ["South Korea’s draft plan is for exchanges", "regulator, 28 Dec 2026"],
    of_mean_k1: ["NIST’s timetable does not name secp256k1, the curve Bitcoin and Ethereum use. It says other allowed curves take the status of their strength (", "timetable", "). NIST allows secp256k1 for blockchain uses and puts it at 128 bits, the same as P-256 (", "SP 800-186", ")."], of_mean_two: ["Chains that sign with two algorithms: after 2027 the old one may still be half of a dual signature, if the other half is approved (", "timetable", ")."],
    of_mean_link: "See every chain, sorted by stage", of_all_h: "All sources", of_all_n: (n) => `${n} government documents, the full timeline and what comes next`,
    of_tbl: "Where each chain stands now: the tracker table",
    of_std: "The current standards and the people who designed them are on the designers page", of_dl2: "Download the deadlines (JSON)",
    of_terms_h: "Terms used on this page",
    more_h: "More from the tracker", ms_lede: "When post-quantum signatures reached each mainnet, the dates the other chains have set, and milestones by month.",
    more_cards: [["milestones/", "Milestone timeline", "When each chain's post-quantum signatures reached mainnet, and every milestone by month."], ["method/", "Method", "The six stages and the evidence each one needs."], ["data/", "Data", "Every table as CSV or JSON, an API, and llms.txt for AI tools."], ["data/#cite", "Cite and share", "A ready citation, the credit line and embed code."], ["about/#contact", "Contact", "Report an error, submit a chain or ask a question on GitHub."], ["about/", "About", "Who builds the tracker, and the rules it keeps."]],
    pulse: (d) => `Data to ${d}`, pulse_t: "Moves on when new counts are merged",
    new_b: "New", new_t: (d) => `Added to the tracker on ${d}`,
    wl_h: "Pending listing", wl_p: (w, n) => (w === 1 ? `This one still misses one of the tests below, or waits for our check. It is not among the ${n} chains in the table.` : `These ${w} still miss one of the tests below, or wait for our check. They are not among the ${n} chains in the table.`), wl_rules: "How a project gets listed", wl_rules2: "The three tests in detail", wl_cols: ["Chain", "Node code public", "Mainnet producing blocks", "{{mainnet_days}} days in a row"], wl_code: "Node code", wl_main: "Mainnet", wl_90: "{{mainnet_days}} days in a row", wl_yes: "Yes", wl_nocode: "Not public", wl_nomain: "No mainnet yet", wl_wait: "Starts with the mainnet", wl_check: "Being checked again", wl_met: "{{mainnet_days}} days reached", wl_n: (n, d) => `${n} / {{mainnet_days}} days · ${d ? `complete ${d}` : "our check comes next"}`, wl_tag: "Pending listing", nf_watch_h: (q) => `“${q}” is not in the table.`, nf_watch_p: "Pending listing, not listed yet:", mk_watch: "is pending listing and not listed yet, so this maker does not draw it. It offers listed chains only. The image below is the default one.", mk_watch_go: "Open its page",
    wl_eta: (d) => ` (possible from ${d})`, wl_more: (n) => `Show ${n} more`, wl_crit: { code: "Public code that matches the running network", mainnet_90d: "Our check that mainnet has run for {{mainnet_days}} days in a row", independent: "Verifiable independent evidence", represents: "The submitter speaks for the project", disclosure: "Team and token allocation disclosures" },
    wc_h: "Pending", wc_p: (d) => `since ${d}`, wc_status: "Status", wc_prov: "Provisional, not confirmed", wc_tot: "Counted in totals", wc_no: "No", wc_found: "What we found", wc_miss: "Missing for listing", wc_not: "Listing is not a recommendation or a rating.", wc_rules: "The listing rules", wc_fix: "Something wrong here? Tell us",
    upd: (d) => `Updated ${d}`, err_t: "Part of this page did not work as it should.", err_l: "Report a problem", err_x: "Dismiss",
    asof: (a) => `Data as of ${a}`, asof_net: (n) => `network data as of ${n}`, asof_src: "each chain page shows when its sources were checked", asof_more: "About the dates",
    f_h: ["About", "Data", "Corrections", "Cite and license"], f_contact: "Contact", f_api: "Data", f_csv: "All chains (CSV)", f_hist: "Stage history (CSV)",
    f_mv: (v) => `Method v${v}`, f_fixlog: "Correction log", f_repo: "Source on GitHub", f_lic: "License", f_terms: "CC BY 4.0, credit required", f_lic_l: "Data license", f_main: "Main links", f_more: "More", f_nofc: "Not a forecast; stages are never paid for", f_use: "How to use our data", f_integrate: "Integration help",
    fig_asof: (d) => `data as of ${d}`,
    hot_l: "Largest coins", hot_more: "All chains",
    blk_l: "Latest block",
    hist_h: "Stage history", hist_cols: ["Date", "Stage", "Why", "Source"], hist_ev: "Happened", hist_our: "Rated by us", hist_first: (v) => `First published stage (version ${v})`, hist_note: "", hist_dl: "All chains' stage history (CSV)",
    mv_h: "Method versions", mv_cols: ["Version", "In effect from", "What changed"], mv_none: "None", mv_dl: "Method versions (CSV)", mv_now: (v) => `Method v${v}`,
    dates_h: "Dates on this site", dates: (a, n) => [`Data as of ${a}: the newest date behind anything on the site (a network check, a source review or a post on X we opened). Chart source lines and citations carry it.`, `Network data as of ${n}: when the daily automated check last read each chain's newest block and code activity.`, "Data checked: on each chain page, the day its claims were last checked against their primary sources; its ⓘ lists the network and market-cap dates too.", "X posts: that ⓘ also has the day we last opened them; the data has a day for each.", "Site check: a row on a chain's timeline recording our own check, not a project event.", "Milestone dates are the day the event happened, in UTC, not the day we read about it.", "A proposal is dated by the day it was first merged into the chain's proposal repository; one never merged, by the day its pull request was opened. Later acceptance or finalization goes in its status with that date; one closed without merging is listed apart, under the timeline.", "Latest milestone is the newest row on the chain's timeline. Ordinary version releases and code pushes are not timeline events; our own checks are listed separately."],
    ab_title: "About this tracker",
    ab_who_h: "Who builds it", ab_how_h: "How stages are assigned", ab_how: (v) => `Stages 0 to 5 follow published rules (method v${v}).`, ab_go_fix: "Send a correction or a listing request",
    ab_review_h: "Who checks the work", ab_review: "We assign each stage under the published rules, using evidence from a primary source. Before a stage changes, its primary sources are checked again in a separate pass, with AI tools helping to read them. Every change is a public commit, and each chain page lists its stage history with the reason and the source. Where there is no source, the page says where we looked.",
    ab_money_h: "Funding", ab_disc_h: "Disclosure", ab_disc: "The author invests in post-quantum projects and holds tokens of some networks listed here. Stages are set only from public code, on-chain parameters and proposals under the published rules; holdings never change a stage.",
    ab_contact_h: "Contact", ab_public: "Corrections, listing requests and questions go through GitHub Issues, using the issue forms, so every answer stays on the record.", ab_private: "To report a security problem with the site or the data pipeline privately, use GitHub's private vulnerability reporting; only the maintainers see the report.", ab_private_l: "Report a vulnerability privately",
    ds_title: "Disclaimer",
    ds: [["Not investment advice", "Nothing here is advice to acquire, hold or dispose of any asset. The site says nothing about prices or returns."], ["Not a security rating", "A stage records which post-quantum signatures a chain offers on mainnet today and how far its work has gone. It does not rate a chain's overall security, its code quality or the risk of holding its coins."], ["Accuracy and dates", "Claims link to their sources and carry a check date. Sources change after that date, and we can make mistakes. Check the primary source before you act on a claim."], ["Privacy", ["Visit statistics: we use Cloudflare Web Analytics to count visits and referring sites. It sets no cookies, does not identify you and does not track you across sites.", "Page errors: the same tool counts the page and the kind of error, at most once a day.", "Images you make: the same tool counts the style and how it was shared, not which chain.", "We never record error text, what you type, or a link’s ? or # part.", "The address check page counts nothing: no visits, no errors.", "To stay out of this count, turn on Do Not Track or Global Privacy Control in your browser.", "Blocking cloudflareinsights.com also works, and stops the visit count as well."]], ["Links to other sites", "Links lead to sites we do not control. We are not responsible for their content or for changes made after we checked them."], ["No warranty", "The data and the site are provided as they are, without warranty of any kind. To the extent the law allows, the author is not liable for any loss from using them."]],
    grp_h: "Browse by group", grp_note: "Pick a group to list its chains in the table below.",
    grp_cta: (n) => `Show ${plural(n, "chain", "chains")}`,
    grp_mix: (a) => `Stage ${a.map(([s, n]) => `${s}: ${n}`).join(" · ")}`,
    net_label: "Network status", net_all: "Any status",
    sort_since: "Usable since: oldest first", since_k: "Usable since", since_na: "No source found for the date", since_basis: { genesis: "genesis block", relaunch: "current mainnet's genesis", activation: "upgrade went live", deployment: "first deployed" },
    since_missing: "We haven’t found a primary source that gives the date when post-quantum signatures first became usable on mainnet.",
    tl_h: "When post-quantum signatures reached mainnet",
    since_title: "Post-quantum signatures on mainnet, by year",
    since_tip: (nm, d, b) => `${nm} · post-quantum signatures first usable ${d}, ${b}`,
    tl_changes: "Every change, week by week",
    how_more: "Read the full method", st_tap: "Pick a stage to read what it means.",
    data_h: "Open data for people and AI", data_lede: "Every number on this site comes from public files. Download them, reuse them and cite them.",
    data_dl_h: "Download", data_files: { "chains.csv": "One row per chain, for spreadsheets", "chains.json": "Every chain with its stage, evidence and milestones", "network.json": "What our daily on-chain check read for each chain, with the time", "sources.json": "Pinned primary sources", "x-posts-daily.csv": "Posts on X per chain and day, and those that also mention quantum; counts only" },
    data_ai_h: "For AI assistants", data_ai_p: "llms.txt: every page and data file in plain text.",
    /* 0.7.5 sharing */
    sf_rule: "stage rule", sf_basis: (s) => `What stage ${s} means`,
    sf_exp: ["Every mainnet account still signs with classical keys", "Every mainnet account still signs with classical keys", "Every mainnet account still signs with classical keys", "Every mainnet account still signs with classical keys; post-quantum signatures work only on a testnet", "Coins stay exposed until their account switches to post-quantum signatures", ""],
    mk_open: "Make an image", mk_open_view: "Make an image of this list", mk_open_chain: "Make an image of this chain", mk_mine: "Make one for your coin",
    mk_eyebrow: "Share", mk_title: "Make an image", mk_lede: "Choose a style and make an image you can post as it is. It carries this site’s address.",
    mk_kind: "Style", mk_kinds: { board: "Progress board", chain: "One chain", number: "Big number", flash: "News", compare: "Compare 2–4", said: "What they said, what we found", steps: "Timelines 2–5", gov: "Government timeline", designer: "Designer", overview: "Overview", attention: "Attention chart", eco: "Ecosystem map" }, mk_range: "Range", mk_ranges: { "3m": "3 months", "1y": "1 year", "2y": "2 years", "5y": "5 years", all: "Since 2018" }, mk_gran: "Interval", mk_grans: { w: "By week", m: "By month" },
    mk_dz: "Designer", mk_dz_pick: "Type a name, then pick it", mk_dz_on: (n, a) => `Chosen: ${n}${a ? ` · ${a}` : ""}`, mk_dz_none: "No designer by that name: pick one from the list",
    mk_group: "Group by", mk_groups: { stage: "Stage", fam: "Signature family", use: "Usable today", cat: "Native or upgrading" },
    mk_num: "Number", mk_flash: "Which item", mk_flash_none: "No stage change in the last 30 days and no new progress in the last 7.", mk_fl_g: { stage: "Stage change", event: "New progress" },
    mk_cols: { fam: { none: "None yet", other: "Other", hash: "Hash", slhdsa: "SLH-DSA", falcon: "Falcon", mldsa: "ML-DSA" }, cat: { pre_mainnet: "Not launched", needs_upgrade: "Has to upgrade", native: "Since launch" } },
    mk_fl_other: (nm) => `${nm} has no stage change in the last 30 days and no new progress in the last 7, so this shows the newest item on the site.`,
    mk_scope: "Chains", mk_scopes: { top20: "20 largest by market cap", native: "Post-quantum native", pick: "Pick your own" },
    mk_size: "Size", mk_sizes: { x: "X · landscape 16:9", tg: "Telegram · square" }, mk_theme: "Background", mk_themes: { dark: "Dark", light: "Light" },
    mk_said_no: (nm, f) => `${nm} has no such comparison yet: this style needs two public statements or more that we have checked at the source.${f ? ` Showing ${f} instead.` : ""}`,
    mk_pick: "Add a chain", mk_swap: "Change the chain", mk_bad: (b, f) => `No listed chain matches “${b}”.${f ? ` Showing ${f} instead.` : ""}`, mk_go_pick: "Pick chains", mk_picked: (n, m) => `${n} picked, up to ${m}`, mk_need: (n) => `Pick at least ${n} chain${n === 1 ? "" : "s"}`, mk_empty: "No image yet", mk_empty_d: (n) => n === 1 ? "Add a chain under “Chains” and its image appears here." : `Add at least ${n} chains under “Chains” and their image appears here.`,
    mk_by: "Your name or @handle (optional)", mk_wait: "Drawing…", mk_dl: "Download PNG", mk_copy: "Copy image", mk_share: "Share image…", mk_copied: "Image copied", mk_copy_no: "This browser would not copy it", mk_hold: "Press and hold the image to save it", mk_hold_alt: "The finished image",
    mk_text: "Text to post with it", mk_copy_t: "Copy text", mk_post_x: "Post on X", mk_post_tg: "Send on Telegram", mk_link: "The link opens",
    mk_fix: "This picture at a fixed address, drawn again at every daily update", mk_note: "Images and text are free to reuse under CC BY 4.0; keep the address on the image, it is the credit.",
    /* the top line of an image and its text: what it means for holders, from the stage (the chain page's "Can holders use it today?") */
    copy_no: "This browser would not copy it. Select the text below and copy it yourself:", copy_no_sel: "This browser would not copy it. The text is selected: copy it yourself.", fl_fold: (n) => `Ready-made images to download (${n})`, fl_d: "Stage changes we recorded in the last 30 days, each dated by the day it happened, and new progress of the last 7, with images. CC BY 4.0.",
    fl_x: "Image for X", fl_tg: "Image for Telegram", fl_more: "Customize this image", fl_new: (a, b, d) => `${stageName(a)} to ${stageName(b)}, ${d}`, fl_ev: (t, d) => `${t}, ${d}`,
    team_h: "For the project team", team_d: "The stage as a badge for your site or README. It updates itself and links here.", team_ph: "Your chain", team_go: "Get the badge", team_no: "No chain of this name. Pick one from the list.",
    num_src: (d) => `Counted from our stages on ${d}; each stage cites its primary source on the chain page.`, t_native_l: (n) => `${n} chains started with post-quantum signatures`,
    /* beside the big number: what it is counted out of (the sentence above it says what it means) */
    nums: { top20: "of the 20 largest chains by market cap", use: (n) => `of the ${n} chains we track, on mainnet`,
      native: (n) => `of the ${n} chains we track: post-quantum from launch`, zero: (n) => `of the ${n} chains we track: no public post-quantum plan`, up30: "chains, in the last 30 days" },
    num_line: { use: (k, n) => `${k} of the ${n} chains we track offer post-quantum signatures on mainnet`, zero: (k, n) => `${k} of the ${n} chains we track have no public post-quantum plan yet`,
      up30: (k) => `${k} ${k === 1 ? "chain" : "chains"} moved up a stage in the last 30 days` },
    vw_back: "All chains", vw_h: (n, N, lab) => `${n} of ${N} chains: ${lab}`, vw_net_h: (lab) => `Chains by network status: ${lab}`, vw_all_h: (n) => `All ${n} chains`,
    vw_top: (k) => k === 0 ? "None of the 20 largest chains lets holders use post-quantum signatures today" : `Only ${k} of the 20 largest chains ${k === 1 ? "lets" : "let"} holders use post-quantum signatures today`,
    vw_top_d: "The 20 largest chains we track, by market cap, with each one's stage and the source behind it.",
        vw_use_h: (n) => `All ${n} chains by post-quantum stage`,
    vw_use_d: (use, N, t3, p2, d) => `As of ${d}, ${use} of ${N} chains offer post-quantum signatures on mainnet. A to Z within each group; not a ranking.`,
    vw_g: ["Nothing public yet", "Research only", "A proposal only, nothing live", "On a public test network only, nothing on mainnet yet", "Holders can opt in to post-quantum signatures on mainnet", "Post-quantum by default on mainnet: a signature, or a proof in its place"],
    ans_go: "All chains by stage", ans_more: "Related answers", ans_full: "Full list",
    cmp_pair: (a, b) => `${a} vs ${b}: post-quantum signatures side by side`,
    cmp_pair_d: (a, b) => `${name(a)} (stage ${a.stage}, ${stageName(a.stage)}) and ${name(b)} (stage ${b.stage}, ${stageName(b.stage)}) side by side: whether holders can use post-quantum signatures today, and the scheme.`,
    cmp_sum_h: () => `More of the largest chains`, cmp_pairs: "All pairs of the largest chains",
    vw_d: (N) => `This view of the ${N} chains we track, with each stage's source on the chain's page.`, vw_none: "No chain matches this view today.", vw_all: "Open in the full table with more filters",
    cmp_eyebrow: "Compare", cmp_title: "Compare chains", cmp_t: (names) => `${names}: where each stands on post-quantum signatures`,
    cmp_lede: "Up to four chains side by side.",
    cmp_ex: "Example: Bitcoin, Ethereum and Solana. Remove a chain or add your own.", cmp_add: "Add a chain", cmp_full: "Four chains is the most this page compares. Remove one to add another.", cmp_rm: (n) => `Remove ${n}`, cmp_need: "Pick 2 to 4 chains to compare.", cmp_try: "For example:", cmp_change: "Change the chains", cmp_row: "Row", cmp_basis: "Evidence",
    lad_turned: (a, d, b, e) => `Reached out of order: ${a} (${d}) before ${b} (${e})`,
    cmp_note: "Each chain page has the details and every source.",
    c_stage: "Stage", c_use: "Use today", c_scheme: "Signatures", c_exp: "Coins with exposed public keys", c_goal: "Target date", c_goal_w: "Details and conditions", c_goal_on: "Already the mainnet default", c_goal_4: "No date found for making it the default", c_old5: "Nothing to move: post-quantum addresses since launch", c_old0: "No post-quantum address to move to yet", c_audit: "Outside audit of this code", lad: { now: "here now", next: "next", none: "no separate date", skip: "not needed", open: "" },
    fx_title: "Missing a chain, or got one wrong?", fx_page: "Page", fx_now: "Listed now", fx_on: "About",
    fx_lede: "Tell us, and include a source. We reply within 2 days and usually decide within 3.",
    fx_add: "A chain is missing", fx_add_d: "Name it and link its code, its network and the post-quantum work it has live or planned.", fx_add_b: "Submit a chain",
    fx_fix: "A stage or a fact is wrong", fx_fix_d: "Say what should change and link the primary source: code at a fixed version, a release, on-chain data or the proposal itself.", fx_fix_b: "Report an error",
    fx_rules: "What counts as evidence", fx_rules_l: ["Running code, on-chain parameters and proposals in a project's own proposal process set a stage.", "A project's own statement alone reaches stage 1 at most.", "Media articles and posts are leads, not evidence.", "When we change a stage, the change and its source go on the chain's page and into the change log."],
    share: "Share", sh_page: "Share", sh_to: "Share to", sh_more: "More…", sh_link: "Text and link", sh_img_alt: "The image that goes out with your share", sh_save: "Save image", sh_copy_l: "Copy link", sh_style: "Change style", sh_board: "Make an image", sh_text: "Ready-made text", sh_hold: "Press and hold the image to save it.", pic_again: "Ready. Press again to save.", sh_close: "Close", sh_wait: "Drawing the image…", sh_load: "Loading the image…", sh_fail: "The image could not be drawn. Reload the page to try again.", sh_off: "You are offline. The image will appear when you are connected again.", mk_fail: "The image could not be drawn. Change anything above to try again, or reload the page.", sh_saved: "Saved",  sh_paste: "Text copied: paste it into your LinkedIn post", sh_dl: "Download", crd_v: (v) => `data v${v}`, crd_id: "ID", cite_b: "Copy citation", cite_one: "One line", cite_pop: "Copy a citation",
    cite_line: (u, d, v) => `Data: Post-Quantum Blockchains (${u}) · github.com/Balance0014/post-quantum-blockchains · by @balance0014 (x.com/balance0014), data checked ${d}, data version ${v}.`,
    shot_l1: "Post-Quantum Blockchains · github.com/Balance0014/post-quantum-blockchains · @balance0014", shot_l2: (d, v, id) => `Data as of ${d} · Free to quote with attribution`,
    card_l1: (nm, s, sn) => [nm, `: stage ${s} · ${sn}`], card_l2: (d) => `Data checked ${d} · github.com/Balance0014/post-quantum-blockchains`, card_id: "Chart",
    arch_orig: (d) => [`This is the original, published on ${d}. `, "See the latest version", "."], arch_h: (v) => `Data version ${v}: the charts as published`,
    arch_lede: (d, v) => `Every chart and share image we published with data version ${v} on ${d}, with its data files. What they show is never changed; newer data gets a new version.`,
    arch_data: "Data files of this version", arch_cards: "Archived chain cards", arch_far: "The cards of this version are kept in our GitHub repository. Each link opens the picture as we published it.", arch_charts: "Charts",
    vf_nav: "Check an ID", vf_title: "Check a chart or screenshot ID", vf_p: "Charts downloaded from this site print an ID on their last line. Enter it to open the original we published. Enter a chain's ID to see its stage and the reason for it. Same ID but different content means the screenshot was changed.",
    vf_label: "ID", vf_go: "Check", vf_bad: (id, v) => `We have published nothing with the ID "${id}". Check it against the image: v${v}-C03 is a chart, v${v}-bitcoin a chain.`,
    vf_part: (id, v) => `"${id}" is not a complete ID. Copy all of it from the image, version number included, such as v${v}-C03 or v${v}-bitcoin.`, vf_empty: (v) => `Enter the ID first, for example v${v}-C03.`, vf_list: "Versions with their pictures",
    vf_rule: (v) => `Every version up to v${v}, then the first version of each month.`, vf_all: "Data files of every version, on GitHub",
    vf_from: (v, d) => `Data version ${v} is from ${d}.`, vf_none: (v) => `After v${v} we keep the pictures of only the first version of each month, so this version has its data files only. Compare your screenshot with them:`,
    vf_where: "Where to find the ID", vf_rows: (v) => [["A downloaded chart", `Share a chart, then download it: its last line reads "chart v${v}-C03".`],
      ["The attention chart", `Its last lines read "chart v${v}-attention". Enter that to get its numbers.`],
      ["A blockchain", `The stage cards of older versions print it at the bottom right, such as "v0.7.32-bitcoin". Enter that to see the chain's stage, the reason for it and the day we checked it.`],
      ["Images without an ID", "Images from the image maker, the image that goes out with a share, and link previews carry no ID. They print a web address at the bottom: open it to see what the page says today."]],
    vf_cnow: "This is the newest version. The chain's stage now, and the reason for it:", vf_cold: (v, now) => `We kept no picture of ${v}. This is the chain's stage now (v${now}); for its stage in ${v}, see its row in chains.csv below.`,
    vf_ctake: "Getting this chain's stage…", vf_cchk: (d) => `Checked ${d}`, vf_cpage: "See all the evidence\u00a0→", vf_cfail: "The stage could not be loaded. Open the chain's page\u00a0→", vf_files: "The data files of this version:", vf_ifail: "The picture did not load. Reload the page, or compare with the data files below.",
    vf_att: "This chart is drawn in your browser from the counts below, so there is no original picture to open. Check the numbers against them:", vf_att_go: "Open the attention page\u00a0→", vf_new: () => "This is the newest version. The original picture, to compare with your screenshot:", vf_this: () => " (what this picture shows)", vf_row: (id) => ` (see the row “${id}”)`,
    data_llms: "Pages, data files and every chain's stage", data_cite_h: "How to cite", copy: "Copy", copied: "Copied",
    data_lic: "CC BY 4.0: free to republish with credit.",
    ct_h: "Contact us", ct_lede: "Corrections, listing requests and questions go through GitHub Issues, so every answer stays on the record; a security problem with the site or the data pipeline can be reported privately.",
    ct: [["Report an error", "GitHub issue, with a primary source"], ["Submit a chain", "GitHub issue form"], ["Ask a question", "GitHub issue"], ["Report a vulnerability", "Private, through GitHub"], ["Email us", "No GitHub account?"]], f_mail: "Email (no GitHub account)",
    ct_reply: "Reply within 2 days; decision usually within 3.",
    any: "Any", group_label: "Group", stage_label: "Stage", fam_label: "Signature family", search_label: "Search",
    fam: { mldsa: "ML-DSA", falcon: "Falcon", slhdsa: "SLH-DSA", hash: "Other hash-based", other: "Custom / other", none: "None yet" },
    remove: (x) => `Remove filter: ${x}`, clear_all: "Clear all", clear_filters: "Clear all filters",
    empty_h: "No chains match these filters.", nf_hid: (n) => (n > 1 ? "These chains are listed, but not under the filters you chose:" : "This chain is listed, but not under the filters you chose:"), nf_unf: "Show it without the filters", empty_p: "Remove a filter or try a different search.",
    nf_q: (q) => `No chain found for “${q}”.`, nf_hint: "Try the English name or the ticker (such as BTC or ETH).",
    keys_h: "Legend",
    fig_src: "Source", fig_checked: (d) => `last checked ${d}`, crd_chk: (d) => `data checked ${d}`, fig_dl: "Download data (CSV)", mcap_src: (d) => `CoinGecko market cap, ${d}`,
    cum_title: "Post-quantum mainnet launches over time",
    cum_t: ["Progress", "Chains", "On mainnet now", "Mainnet date set", "Only an earlier step has a date", "No date published"],
    cum_h: () => ["On mainnet, by the day each became usable", (a, b, c) => `${a} by default; ${b + c} opt-in, ${b} of them with a wallet or command, ${c} with no tool confirmed`],
    tap_open: "Tap again to open", copy_link: "Copy a link to this section", link_copied: "Link copied",
    grp_more: (n) => `+${n} more`, cum_zoom: "(zoomed in)", cat_split: (t, r, st) => `${t} are in the CoinGecko top {{top_n}} by market cap, the ones the home cards count${r ? `; ${r} are not${st != null ? ` (all at stage ${st})` : ""}` : ""}.`, f_zero: "No chain is in this group yet.", f_zero_f: "No chain is left in this group with the other filters chosen.", show_all: (n) => `Show all ${n} chains`, show_less: "Show fewer", fs_open: "Filter", fs_h: "Filter the list", fs_done: (n) => `Show ${n} ${n === 1 ? "chain" : "chains"}`, fs_close: "Close filters", src_site: "This site's data", howc: "How the numbers are counted", theme_to_light: "Switch to light mode", theme_to_dark: "Switch to dark mode", cl_algo: (q) => `Algorithm or label matches for “${q}”`, cl_all: (n) => `Show all ${n} in the table`, dym: "Did you mean: ", ln_up: "upgrading", ln_nat: "native", see_native: "See the post-quantum native chains", list_more: (n) => `Show ${n} more`, list_less: "Show fewer",
    th_cov: "Availability", th_prog: "Latest milestone",
    prog_n90: (n) => `${n} recorded ${n === 1 ? "milestone" : "milestones"} in the last 90 days`, prog_none: "None recorded",
    ss: { std: "NIST standard (FIPS 204, 205)", std204: "NIST standard (FIPS 204)", std205: "NIST standard (FIPS 205)", sel: "NIST-selected, standard in development (FIPS 206)", hash: "NIST standard (SP 800-208)", round3: "Round 3 candidate, NIST additional signatures", dropped: "NIST round 3 finalist, not selected (2022)", var: "Non-standard parameters", custom: "Unpublished construction", none: "No post-quantum signature scheme", pre2: "Pre-standard (round 2)", pre3: "Pre-standard (round 3)" },
    ss_s: { std: "NIST standard", sel: "FIPS 206 in development", hash: "SP 800-208", round3: "round 3 candidate", dropped: "not selected by NIST", var: "non-standard or pre-standard", custom: "unpublished construction", none: "none yet" },
    scheme_other: "Custom scheme",
    lvl_own: (n) => `level ${n} by the project's own label`,
    level: (a, open) => a === "unassessed" ? "Not assessed" : a === "not_stated" ? "Parameter set not stated" : a === "no_category" ? "NIST gives the set in use no category" : `NIST security category ${a.join(" / ")}` + (open && open.length ? ` · ${open.join(", ")} set not stated` : ""),
    hybrid: "Hybrid",
    cov: { default: "Mainnet default", optin: "Mainnet, opt-in", contract: "Contract wallets only", validators: "Validators only", testnet: "Testnet only", none: "None yet" }, cov_new: { default: "Default", none: "No post-quantum signing yet" }, dot_key: ["The dot after a name:", "Dot:"], dot_keys: { ok: "making blocks", quiet: "making blocks, no new code in 90 days", stalled: "no recent block", unknown: "could not check", old: "not checked in 36 hours" },
    mig_part: "Most coins need no move; one old address type does", mig_old: "Nothing to move at new addresses; coins at classical ones need moving", mig_open: "Not needed", mig: { native: "Not needed (post-quantum from the start)", available: "Possible now", testnet: "Only on a testnet", planned: "Planned, not possible yet", none: "No published way yet", unknown: "No clear way yet" },
    mig_s: { native: "Not needed", available: "Available", testnet: "Testnet only", planned: "Planned", none: "None published", unknown: "Unclear", noscheme: "No scheme yet" },
    agility_w: { yes: "Holders can switch to another signature the network supports, without an upgrade.", fork: "Changing the signature takes an upgrade of the whole network.", unknown: "The sources we read do not say." },
    ss_conf: "FIPS 204 conformance unverified", ss_conf_some: (n) => `; FIPS 204 conformance unverified for ${n}`, ss_conf_w: "Its sizes and API match ML-DSA-65, but that doesn’t show that the implementation conforms to FIPS 204.",
    ss_w: { std: "Final: NIST has published it as a standard.", sel: "NIST picked it; the final standard is not out yet.", hash: "Approved by NIST; each key signs a limited number of times.", round3: "Still being judged by NIST.", dropped: "NIST looked at it and did not pick it.", var: "Differs from the published standard; no outside body has reviewed these signature parameters.", custom: "The project’s own design; no outside body has reviewed it.", none: "" },
    agility: { yes: "Supported", fork: "Requires a protocol upgrade", unknown: "Not stated" },
    audit: { audited: "Code audited", partial: "Part of the code audited", none_found: "No audit found", unknown: "Audit unclear", na: "No post-quantum signature in use yet" },
    pqc: { unmerged: "Not applicable (only unmerged code)", branch: "Not applicable (code only on a test branch)", merged: "Not applicable (code merged, not used to sign transactions)", library: "Not applicable (only a code library so far; the network does not use it)", demo: "Not applicable (only third-party or demo code)", private: "Not applicable (its tests' code is not public)", closed: "Unclear (node code is not public)", running: "Not checked yet" },
    scope: { top: `Top ${D.top_n} by market cap`, other: "Others" }, design: { native: "Post-quantum native", upgraded: "Added later", notyet: "Not yet added" }, early_tag: "Pre-mainnet",
    fl: { custom: "Unpublished construction", var: "Non-standard parameters", noaudit: "No audit found", projdata: "Single-source block data" }, proposed: "Proposed, not deployed", candidate: "Candidate, not deployed", algo_pre: { 1: "Researched", 2: "Proposed", 3: "On testnet" }, algo_nd: "not deployed", formerly: (n) => `formerly ${n}`, netw: { mainnet: "Mainnet", testnet: "Pre-mainnet" },
    scope_label: "Scope", design_label: "Design", ss_label: "Standard status", cov_label: "Availability", mig_label: "Migration path", audit_label: "Audit", agility_label: "Crypto-agility", sgn_label: "Signatures per payment", sgn: { one: "1 post-quantum signature", both: "Classical + post-quantum", pqs: "2 post-quantum signatures", proof: "A proof, no signature", classical: "Classical only", unknown: "Not confirmed" }, net_label2: "Network status", view_label: "Showing",
    more_filters: "More filters", more_bg: "",
    view: { use: "On mainnet (stage 4–5)", close: "On a public test network", move: "Milestone in 90 days", quiet: "No milestone in 12 months", custom: "Unpublished construction or non-standard parameters", claim: "Project statement only" },
    sort_prog: "Latest milestone: newest first", sort_n90: "Milestones in 90 days: most first", sort_by: "Sort",
    q5_h: "Five things holders check", q5_note: "",
    q_risk_h: "What should holders watch for?", q_risk_r: "",
    risk: { custom: (n) => `${n} ${n === 1 ? "chain uses a signature of its" : "chains use a signature of their"} own design, or one that differs from the standard version`, claim: (n) => `For ${n} ${n === 1 ? "chain" : "chains"}, a key date or the stage rests only on the project's own statement` },
    use_tip: "chains whose mainnet accepts a post-quantum signature today, whether it is the default or you turn it on.", q_use_h: "On mainnet today", q_use_r: "Stage 4–5: mainnet opt-in or default",
    t_default: "Used by default", t_optin: "Can be chosen",
    q_close_h: "On a public test network", q_close_r: "Stage 3, and what comes next",
    q_move_h: "Milestone in the last 90 days", q_move_r: () => "Counted steps with a primary source, last 90 days; newest first",
    q_quiet_h: "No milestone in 12 months", q_quiet_r: (d) => `Top-${D.top_n} chains at stage 0 or 1, none recorded here in the 12 months to ${d}`,
    q_show: (n) => `Show ${plural(n, "chain", "chains")} in the table`, q_more: (n) => `+${n} more`, q_none: "None at the moment.",
    dagger_key: "† The project says so; we have not confirmed it ourselves.",
    rng: { all: "All · by year", y2: "2 years · by month", m3: "3 months · by week" }, rng_label: "Range",
    mo_title2: "Post-quantum milestones over time", mo_from: "Milestones from before November were added afterwards, so there are fewer of them. Do not compare them with the months since.", mo_note2: (n, r = "y2") => `Counts events ${{ all: "by year", y2: "by month", m3: "by week" }[r]}; one chain can have several, so it is not a count of chains.`,
    mo_sparse: () => "",
    wk: (d) => `week of ${d}`,
    gz_side: (n) => [`Not there yet: target dates ${n} chains set themselves`, "Each logo is one target date; a chain can have several"], gz_evh: "Target", gz_key: ["Target: mainnet", "Target: an earlier step"], gz_nist: (y) => `NIST, the US standards body: no new P-256 or Ed25519 signatures after ${y}`, gz_h: "Dates the chains set for themselves", gz_note: "Set by the chains or people named, not a forecast by us. A date that passes without a launch is marked.",
    gz_all: (n) => `Show all ${n} dates`, gz_done: "Already done", gz_sum: (n) => `The ${n} chains with no date published:`, gz_plan: (n) => `${n} with no published date found`, gz_plan_p: "Their teams or developers have raised post-quantum signatures in public and named no date.", gz_work: (n) => `${n} working on it, with no mainnet plan yet`, gz_work_p: "There is research, a proposal or code, dated on the chain’s own page. None says whether or when it goes to mainnet.", gz_none: (n) => `${n} with no public work`, gz_none_p: "We found no public post-quantum proposal, code or plan.",
    am_title: (n) => `Which post-quantum signatures ${n} chains use, test or propose`, am_note2: (two) => two ? `${two} chains have more than one family and count once in each.` : "", am_fam: "Signature family", am_all: "Chains", am_c01: "Research or earlier", am_none: "Not named in code, proposals or roadmap", am_rest: "Other families", am_rest_n: "On NIST's list", am_more: (t) => `${t} and others`, am_tot: (f, n) => `${f} · ${n} ${n === 1 ? "chain" : "chains"}`, am_cell: (n, f, st) => `${n} ${n === 1 ? "chain" : "chains"}: ${f}, ${st}`, am_key: "Pick a number to list its chains.",
    sh_sec: "Share", v_none: "None yet", v_ns: "Not stated",
    sigs_pre: { rb: "The same attack weakened the other Rainbow parameter sets too; no attack on the parameter sets RAQ uses now has been published.", dil: "NIST based ML-DSA (FIPS 204) on CRYSTALS-Dilithium. This version predates the standard and is not interoperable with ML-DSA.", fal: "NIST is basing FN-DSA (FIPS 206) on Falcon. This version predates the standard and is not interoperable with FN-DSA.", sph: "NIST based SLH-DSA (FIPS 205) on SPHINCS+. This version predates the standard and is not interoperable with SLH-DSA." }, sigs_pre_sum: (n) => `All ${n} current parameter sets are pre-standard versions, not compatible with the NIST standards`,
    sigs_none_impl: "No verifiable post-quantum signature implementation found.",
    nt_h: "Good to know", k_where: "Where it works", k_which: "Which coin", k_std: "Standard and attacks", std_off: { test: "testing only", plan: "not on mainnet" }, std_is: "NIST standard", std_nopar: "parameters not stated", std_conf: "Standard sizes, unverified FIPS 204 conformance", std_none: "no published attack found", std_none_p: "no published break of these parameter sets found", std_none_o: "no published attack found on the others", std_hit: "a published attack exists", tl_own: "Project statement", tl_own3: "Its maker's statement", tl_tech: "Technical details", sigs_more: (n) => `Show ${n} more sets`,
    sgn_t: { one: "a payment can take 1 post-quantum signature", both: "a payment can take a classical and a post-quantum signature", pqs: "a payment can take 2 post-quantum signatures", proof: "a payment can take a proof, not a signature", classical: "classical signatures only on mainnet", unknown: "signatures per payment not confirmed" },
    need: { every: "Required for every payment", wallet: "Wallet default", choice: "Optional" }, need_c: ", plus a classical one", need_b: "Both", need_l: { choice: "“Optional”: unless you turned it on yourself, you do not have it.", every: "“Required”: the chain accepts no other way to pay.", wallet: "“Wallet default”: you sign this way unless you change it, and the chain accepts others." },
    sgn_math: " The chain's page says whether the two rest on the same kind of math.", sgn_same: (l) => ` Same math: ${l}.`, sgn_diff: (l) => ` Different math: ${l}.`,
    sgn_looked: (t) => `How many signatures one payment needs is not confirmed. ${t}`,
    sig_heads: ["Scheme", "Public key, bytes", "Signature, bytes"], sig_nob: "not stated", sig_but: (n) => `All but ${n}`, us_h: "How many addresses", pt_h: "Which parts are post-quantum", pt: { transfer: "Transfers", block: "Making blocks", contract: "Contracts", p2p: "Links between nodes", privacy: "Privacy" }, pt_s: { default: "Default on mainnet", optional: "Optional on mainnet", testnet: "Testnet", code: "In the code, not switched on", planned: "Planned", none: "Still classical", unknown: "Not found" }, us_pct: (p, t) => (t ? `${p}% of all transactions that day` : `share ${p}%`), us_act: (d, n) => `${n} on ${d} alone`, us_new: (d) => `the newest registered on ${d}`, us_how: "How we count", us_alt: (n, a, b, x, y) => `${n}: from ${x} on ${a} to ${y} on ${b}`, us_g: ["Quantum-resistant from the first block · addresses with a balance", "Holders switch by themselves · addresses that switched or registered a key"], xc_all: (n) => `${n} ${n === "1" ? "post mentions" : "posts mention"} it, last 7 days`, xc_few: (n, q) => `Last 7 days: ${n} mention it, ${q} about quantum`, xc_k_n: (a, b) => `posts, ${a} to ${b}`, xc_rank: (n) => `#${n}`, xc_k_r: (n) => `among ${n} chains`, xc_k_s: (m) => `of its posts are about quantum${m != null ? `; the middle chain: ${m}%` : ""}`, xc_bar: (n) => `${n} post${n === "1" ? "" : "s"}`, xc_rng: "Time range", xc_rn: (k, d) => (k ? `${k} days` : `Since ${d}`), xc_from: (d) => `Counted since ${d}`, xc_sum: (n, a, b) => `${a} to ${b}: ${n} post${n === "1" ? "" : "s"}`, xc_gap: "not counted", xc_day: () => "one bar a day", xc_wk: "one bar a week", xc_of: (c) => `Talk on X about ${c} and quantum, by anyone`, xc_alt: (n, a, b, m, d) => `Posts a day on X about ${n} and quantum, ${a} to ${b}. Most: ${m}, on ${d}`, pv_g: { step: "Where it stands", sig: "Signatures", next: "What comes next", news: "What happened recently", use: "What holders can do", base: "Basics", rest: "Other sources" }, sigs_h: "Signature details", sigs_ds: "Source of the date", sigs_prop: "Proposed", sigs_sofar: "So far", sigs_when: "Schedule", sigs_date_when: "Date or schedule", sigs_cols: ["Scheme", "Parameters", "Role", "Since", "Published break", "Source"], sigs_notsig: "Not a signature scheme", sigs_tip_mv: "First number: field size. Then the variable counts.", sigs_tip_and: "One transaction carries both signatures, and both must verify.", sigs_tip_hy: "One transaction carries all the signatures, and all must verify.", sigs_combo: { classical_pq: "Classical + post-quantum", pq_pq: "2 post-quantum signatures", classical_pq_pq: "Classical + 2 post-quantum", math: (same) => same ? " (same math)" : " (different math)", un: "Combination (verification rule unconfirmed)" }, sigs_tag: { genesis: "Genesis", fork: "Network upgrade" }, src_w: "Source", sigs_src: { code: "Code", paper: "Paper", doc: "Docs" },
    sigs_code: "Legacy, still accepted by the node code", sigs_conf: "not shown to be FIPS 204", sigs_std: { conf: "Standard sizes, conformance not tested", true: "Standard parameters", spec: "Parameters as published", false: "Non-standard parameters", pre: "Pre-standard version", r2: "NIST round 2 parameter set" }, sigs_role: { dedicated_testnet: "Dedicated test network", scheduled: "Scheduled, not active yet", default: "Default for new keys", selectable: "Selectable", legacy: "Legacy, still accepted", testnet: "Testnet", proposed: "Proposed, not enabled", candidate: "Candidate, not enabled", experimental: "Experimental, not enabled", validators: "Validators only", verify: "Verification only" }, sigs_none: "None found", sigs_at: { unchecked: "Not checked", weakened: "Published attack, not a practical break" },
    d_algo_h: "Algorithm", d_cov_h: "Availability", d_prog_h: "What happened recently", d_ev_h: "Sources", ev_n: (n) => String(n), lk_h: "No post-quantum plan from the team in any of these places", d_bg_h: "Basics", tb_x: (n) => `${n}: details`, tb_n: (n) => `${n} kinds`, intro_label: "About the project", maint_k: "Maintenance",
    d_bg_note: "",
    k_status: "Standard status", k_level: "NIST security category", k_sizes: "Reference sizes", k_ag: "Crypto-agility", k_family: "Signature family", k_detail: "Algorithm details", k_audit_short: "Public audit",
    k_new: "New accounts", k_pq: "Post-quantum signature", k_mig: "Moving existing coins", k_expo: "Coins with exposed public keys", k_n90: "Recorded milestones in the last 90 days", k_latest: "Latest milestone", k_mcap: "Market-cap rank",
    yes: "Yes", no: "No", size_row: (n, pk, sig) => `${n}: public key ${pk.toLocaleString("en-US")} B · signature ${sig.toLocaleString("en-US")} B`,
    size_ref: (r) => `Reference encoding of ${r}; a chain's own encoding can differ.`,
    expo_none: "No published figure yet", expo_how: "We cite published research only and do not estimate this ourselves.", expo_native: "Not applicable: post-quantum from the first block", expo_nosig: "Not applicable: this chain never had signatures",
    commits2: (n) => `${n.toLocaleString("en-US")} commit${n === 1 ? "" : "s"} in 90 days`,
    code_off_gh: (h) => `Code is hosted on ${h}, not GitHub, so commits are not counted.`, mirror: "Official mirror",
    commits_tip: (repo, br, q) => `Repository: github.com/${repo}${br ? `, branch ${br}` : ""}. Every commit on that branch in the 90 days before the check, whatever it changed; commits by bot accounts (logins ending in [bot]) are left out. Queried ${q}.`,
    bg_tag: "background",
    since_dagger: "Date from the project's own statement",
  },
  zh: {
    nav_chains: "链列表", nav_changes: "动态", nav_x: "X 上的发言", nav_method: "方法说明", gh: "数据在 GitHub",
    eyebrow: (d) => `抗量子签名 · 数据截至 ${d}`,
    verdict: (k, n, m, K = (x) => x, H = {}) => `${H.all} 条链里，${K(H.use, "all")} 条主网支持抗量子签名：${K(H.default, "def")} 条默认就用，${K(H.optin, "opt")} 条可选。需要升级的 ${K(n, "top")} 条主流链里，${k === 0 ? "还没有一条能用" : `${K(k, "use")} 条已经能用`}。`, v_what: "这些词是什么意思",
    pqsig_def: (d) => `抗量子签名：${d}`, major_def: (n) => `主流链：CoinGecko 市值前 ${n} 名中有自己网络的链。`,
    values: ["仅采用原始出处", "数据开放", "阶段不接受付费", "不含价格与预测"],
    cat: { needs_upgrade: "需要升级的链", native: "原生抗量子链", pre_mainnet: "主网未上线" },
    cat_label: "类别", cat_done: "已升级",
    cat_s: { needs_upgrade: () => "主网以传统签名上线",
      native: () => "创世起默认抗量子签名",
      pre_mainnet: () => "按抗量子设计，主网上还没看到抗量子签名" },
    scope_l: (t) => `范围：${t}`, sc_all: (n) => `收录的 ${n} 条`,
    en_up_h: "需要升级的链", en_up_p: () => "主网已提供", en_up_all: (K, N) => `收录的全部需要升级的链（不限主流）：${N} 条里 ${K} 条在阶段 4 或 5（主网可选或默认）。`, en_nat_l: "", en_up_cav: "Starknet 计入的是可选 Falcon-512 账户。", en_up_aud: (k, n) => `独立审计：${k}/${n}`, nat_ord: "", nat_live: "正在出块", act_k: { tl: "新进展", x: "X 发帖", rel: "代码发布", commit: "代码提交" }, ago: (n) => n === 0 ? "今天" : n === 1 ? "昨天" : n < 60 ? `${n} 天前` : `${Math.round(n / 30)} 个月前`, en_up_go: "看全部",
    gov_l: "NIST：P-256、Ed25519 签名现在起弃用（还能用，但不鼓励），2027 年后不许再签新的。", gov_go: "政府期限", totop: "回到顶部", verdict_go: (k) => `在表格里看这 ${k} 条`, v_six_l: (k) => `是哪 ${k} 条？展开`, q_empty_c: "先输入币名或代码，如 BTC。", q_empty_d: "先输入一个名字，如 Bernstein。",
    v_scope: (n, all, top, nat, small, pre) => [`主流链：CoinGecko 市值前 ${n} 名。`, `表格共 ${all} 条：主流 ${top}、原生 ${nat}、小市值 ${small}、未上线 ${pre}。`],
    nf_token: (n, s, r) => `${n}${s}是代币，不是链（${r}），所以本站没有它的页面。它能不能应对量子攻击，取决于它放在哪条链上。`,
    nf_no: (q) => `本站没有「${q}」的页面。`, nf_why: "如果它是一条链，本站还没有收录它。", nf_rules: "收录规则", nf_closed: (n, s, note) => `${n}${s}暂时没有页面。${note}`,
    nf_tok: ["代币跟着所在的链走，看", "波场", "（TRC-20）、", "以太坊", "（ERC-20）、", "BNB Chain", "（BEP-20）或 ", "Solana", "（SPL）。"], no_gh: "没有 GitHub 账号？发邮件到", sub_gh: "需要 GitHub 账号，附出处",
    en_nat_h: "原生抗量子链", en_nat_p: (m) => `共 ${m} 条，最早的几条：`, en_nat_go: "看全部",
    kpi_nat: "条原生抗量子链，从创世起默认使用抗量子签名",
    tl_keys: { native: "原生抗量子", needs_upgrade: "主网可选" },
    verdict_sub: (names, t3) => `${names ? `今天主网上已有的：${names}。` : ""}${t3 ? `离主网最近、已上公开测试网的：${t3}。` : ""}`,
    kpi_top: (n) => `CoinGecko 前 ${n} 里需要升级的链中，主网已有抗量子签名`,
    who: "给持币人：哪些链今天主网上有抗量子签名。",
    check_l: "查一个币", check_ph: "输入币名或代码，如 BTC", check_ph_s: "如 BTC", hero_q: "每条链的抗量子，走到哪一步了？", check_go: "查看",
    big: (names, s, sn) => s >= 4 ? `${names}：已有，阶段 ${s}（${sn}）。` : `${names}：还没有，阶段 ${s}（${sn}）。`,
    scope_eyebrow: (n, d) => `范围：CoinGecko 前 ${D.top_n} 里需要升级的 ${n} 条（都有自己的网络）· 市值取自 ${d}`,
    recon: (all, c, top, use, def, opt, k) => `收录 ${all} 条 = 需要升级的 ${c.needs_upgrade} 条（全部；其中 CoinGecko 前 ${D.top_n} 里的 ${top} 条）+ 原生抗量子链 ${c.native} 条${c.pre_mainnet ? ` + 主网未上线的 ${c.pre_mainnet} 条` : ""}。`,
    recon_dates: (dated, use) => `时间线标出了这 ${use} 条中 ${dated} 条的上线日期，其余还没有带出处的日期。`,
    recon_mig: (nat, def, extra, ne, miss, nm) => `迁移筛选里「原生」是 ${nat} 条而不是 ${def} 条：${[extra && `多算了主网未上线、按抗量子设计的${/^[A-Za-z0-9]/.test(extra) ? " " : ""}${extra}`, miss && `没算 ${miss}，${nm > 1 ? "它们" : "它"}还有币在传统密钥下`].filter(Boolean).join("；")}。`,
    strip_bib: "复制 BibTeX",
    about_h: "关于", about_who: "由 Balance Zhao 制作和维护：AI 与加密内容作者，2020 年起研究抗量子区块链。",
    about_money: "自费运营。收录免费，没有项目为收录或评级付费，没有赞助和广告。",
    about_links: "主页", ct_list: "要收录或调整阶段，开 issue 并附出处：固定版本的代码、版本发布、链上数据或提案库。只有项目方自己的说法，最高评到阶段 1。",
    ct_log: "公开的纠错记录",
    appeal: "提交纠错", appeal_def: "附出处：代码、版本发布、链上数据或提案库。",
    appeal_more: "",
    pop_more: "方法页详解",
    na_deploy: "不适用：阶段 3 起才评", map_multi: "一条链可能出现在多行。",
    kpi_use: (d, o) => `条主网可用抗量子签名（默认 ${d} 条，可选 ${o} 条）`,
    kpi_all: "条链，每条评定 0–5 阶段",
    ov_seg: (s, nm, c) => `阶段 ${s} · ${nm}：${c} 条。在表格中只看这些`,
    st_title: (k, n) => k ? `${n} 条主流链里，${k} 条的主网支持抗量子签名` : `${n} 条主流链里，还没有一条主网支持抗量子签名`,
    st_scope: () => `范围：市值前 ${D.top_n}、需要升级的链`,
    st_go: (n) => `在表格里看这 ${n} 条`, st_hint: "",
    yr_title: (y0, yb, most) => y0 === yb ? `${y0} 年起就有链在主网用抗量子签名` : `${y0} 年起就有链在主网用抗量子签名，${most ? `多数是 ${yb} 年上的` : `${yb} 年上的最多`}`,
    yr_scope: (n) => `阶段 4、5 的 ${n} 条链；原生链从创世区块算，其他从升级生效日算。`,
    yr_undated: "未画进图（日期暂无出处）：", yr_hint: "点柱子看是哪些链。",
    yr_bar: (y, n) => `${y} 年：${n} 条。点开看是哪些链`,
    mo_title: "每月抗量子里程碑",
    mo_note: (n, a, b) => `全部 ${n} 条链带日期的提案、测试网和主网进展，${a} 至 ${b}。`,
    mo_fine: "标为「本站核查」的条目是我们自己的核查记录，不是项目进展，不计入。本月数据截至核对日。",
    mo_types: ["提案", "测试网", "主网"],
    mo_tip: (m, a) => `${m}：提案 ${a[0]} · 测试网 ${a[1]} · 主网 ${a[2]}`,
    list_h: (n) => `收录 ${n} 条链`,
    none: "暂无", and: "、",
    search: "搜索链名、算法或币种代码", search_ph: "链名或币种", f_all: "全部", f_top: `市值前 ${D.top_n} 名`, f_optin: "主网可选", f_native: "原生抗量子", f_early: "主网未上线",
    f_label: "按分组筛选", sort_label: "排序",
    stage_chip: (s, nm) => `阶段 ${s} · ${nm}`, stage_clear: "清除阶段筛选",
    sort_default: "按类别分组（默认）", ord_mcap: "市值大的在前", ord_gen: "创世最早在前", ord_name: "按名称排", sort_stage_d: "阶段：高的在前", sort_stage_a: "阶段：低的在前", sort_since_d: "抗量子首次可用：新的在前", sort_prog_a: "最新里程碑：早的在前", sort_name_d: "名称：Z 到 A", sort_name: "名称：A 到 Z",
    sg_n: (h, n) => `${h} · ${n} 条`, sg_cap: "市值大的在前",
    sg_since: [["主网上已经能用", "按抗量子签名首次可用的日期，新的在前", "按抗量子签名首次可用的日期，早的在前"], ["主网上已经能用，日期没找到出处", "找到原始出处就补上日期"], ["主网上还不能用"]],
    sg_stage: (n, nm) => `阶段 ${n} · ${nm}`, sg_stage_o: ["按首次可用的日期，新的在前", "按首次可用的日期，早的在前"],
    sg_prog: [["有里程碑", "按最新一条的日期，新的在前", "按最新一条的日期，早的在前"], ["还没有里程碑"]],
    shown: (n, t) => n < t ? `${n} / ${t}` : `${t}`, empty: "没有符合条件的链。",
    th_chain: "链", th_stage: "阶段", th_algo: "算法与标准", th_net: "网络状态", th_latest: "最新里程碑", th_open: "打开",
    k_upgrading: "传统签名", k_native: "原生", k_early: "原生 · 测试网",
    rank: (r) => `市值第 ${r}`,
    more: "展开", less: "收起",
    blk_t: (t) => `这个区块出于 ${t}。`, checked_on: (d) => `查询于 ${d}`,
    blocks_short: (t) => `最新区块 · ${t}`, blk_old: "最后读到的区块", blk_ago: (d, q) => `比 ${q} 查的时候早 ${d} 天`, blocks_old: (t, d) => `最后读到的区块 · ${t}（${d} 天前，不是当前状态）`,
    no_block: "接口没有响应", no_probe: "没有公开的出块接口", commits: (n) => `90 天内 ${n.toLocaleString("en-US")} 次提交`, no_repo: "未找到公开的节点代码库",
    threshold: (m) => `查询时最新区块在 ${m} 分钟以内，算正常出块。超过 36 小时没有查询，就只写「超过 36 小时未查询」。`,
    queried: "查询时间",
    st_ok: "运行中", st_quiet: "运行中 · 代码 90 天没更新", st_ok_t: "测试网运行中", st_quiet_t: "测试网运行中 · 代码 90 天没更新", st_stalled: "近期无新区块", st_unknown: "暂时无法检查", st_late: "没有读到新区块", st_old: "超过 36 小时未查询",
    checked_tag: "本站核查", tl_earlier: (n) => `显示更早的 ${n} 条`, tl_nd_h: "未找到日期", tl_closed: "提案关掉了，没有合并",
    an_chk: (d) => `内容核对 ${d}`,
    ha_nodate: "出处没写日期", ask: { exposed: "我的公钥已经公开了吗？", later: "以后要做什么？", enough: "只加一把新密钥够吗？", private: "抗量子地址隐私吗？", past: "过去的隐私转账会被看到吗？" },
    ql_h: ["币", "用什么换", "原来的币怎么办"], ql_old_l: "原来的币", ql_old: ["地址不变，只换密钥", "转到新地址", "或"], ql_kind: { wallet: "钱包", wallet3: "第三方钱包", cli: "命令行", sdk: "开发者工具", none: "没核实到" },
    st_toc: "走到哪一步", st_h: (s, n) => (s === 5 ? "已经走到最高的第 5 阶段" : s === 0 ? "现在是第 0 阶段，还没有公开进展" : `现在走到第 ${s} 阶段，下一步是${n}`),
    st_now: "现在在这", st_next: "下一步", st_done: "走到过", st_since: (d) => `${d} 起`, st_launch: (d) => `${d} 上线起`, st_open: (d) => `主网 ${d} 上线`, st_chk: (d) => `${d} 查`,
    st_miss: "还差", st_target: "目标", st_none: "没查到公布的日期", st_none_s: "这一步没查到公布的日期", tk: { on: "里程碑", np: "消息，例如路线图、研究、还没合并的草案", c: "颜色是这件事属于哪一步。" }, nat_open: "节点现在只接受抗量子签名；创世起是否如此，没能核对。", st_pend: (s) => `照项目自己的说法是第 ${s} 阶段，本站还没确认`, st_plan: "没查到公布的日期", st_past: "到期了，还没看到",
    st_last: "新钱包默认就用抗量子签名。", st_later: "再往后", st_before: "前面几步", st_norec: "已过 · 日期没查到", st_ours: (d, s) => `已过 · 日期没查到 · ${d} 评为第 ${s} 阶段`, st_more: () => `已过 · 日期没查到`,
    st_native_n: "没有这几步", st_same: "（出处同上一步）", st_open_n: "前面几步没有记录", st_native: "从上线第一天就是抗量子签名，不用升级。", st_nosig: "从没用过传统签名，不用升级。", st_src: { code: "代码", proposal: "提案" }, st_date: "日期出处",
    st_sig: "用什么签名", st_nexth: "接下来的计划和日期", call_on: (d) => `，${d} 提出`, st_rule: "阶段按走到的最远一步算，中间没走完的照实写。", st_how: "怎么定的",
    today_lead: (s, tool, wal) => s === 5 ? "能。默认即启用。" : s === 4 ? (tool ? "能，需自己启用。" : wal ? "主网上可行。" : "主网上可行，还没核实到钱包支持。") : s === 3 ? "只在测试网上。" : "不能。",
    net_view: "去区块浏览器核对", net_src: "读取自", xchk_ok: (h, t) => `独立区块浏览器：第 ${h} 号区块，区块时间 ${t}。`, xchk_no: "独立区块浏览器没有响应。", xchk_none: (t, q) => `从 ${t} 起没有读到新区块（${q} 查的）。`,
    blk_see: "区块浏览器上能看到最新区块", own_src: { project: "数据：项目自己的浏览器", project1: "数据：只有项目自己的浏览器", community: "数据：社区浏览器", community1: "数据：只有社区浏览器" },
    e_src: "出处", e_consensus: "共识机制", e_release: "最新版本", e_code: "代码活跃度", e_reviewed: "数据核对", checked_each: (r, n, m, x, e) => `本页各部分各有核对日期。\n出处和说法：${r}\n网络和代码数据：${n}\n市值排名：${m}${x ? `\nX 帖子（打开原帖）：${x}` : ""}${e ? `\n供应和手续费：${e}` : ""}`,
    archived: (k) => `${k}（存档）`, pre: "（预发布）", tag_only: "（仅有标签，未发正式版本）", also: "另看", also_n: (r, n) => `（${r}：${n.toLocaleString("en-US")} 次）`,
    lead: "线索",
    stage_names: ["暂无公开进展", "研究", "提案", "测试网", "主网可选", "主网默认"],
    sst_l: (n) => `${n} 条链按阶段分布，点一个阶段看有哪些链。`, sst_h: (n) => `${n} 条链按阶段分布`, sst_all: "看全部", on_main: "主网可用", dens: "列表显示方式", dens_c: "紧凑", dens_f: "详细", lat_k: "进展", up_on: (d) => `${d} 上线`, up_not: "还没上线", cmp_with: "对比", cmp_pick: (n) => `和${/^[A-Za-z0-9]/.test(n) ? " " : ""}${n}${/[A-Za-z0-9]$/.test(n) ? " " : ""}对比：`,
    wk_h: (n) => `近 7 天有 ${n} 条链的阶段变了`, wk_0: "近 7 天没有链的阶段变化", wk_5: "先列最近 5 条。", wk_last: (d) => `最近一次：${d}`, upd_s: "阶段变化", upd_mv: (a, b) => `阶段 ${a} → ${b}`,
    stage_word: "阶段",
    cn_prev: "上一条链", cn_next: "下一条链", cn_rel: "相关的链", cn_label: "更多链", cn_dz: "设计者",
    d_back: "全部链", d_today: "目前状况", d_watch: "需要注意", d_can: "现在能做什么", d_next: "接下来关注什么",
    d_timeline: "时间线", d_facts: "速览", d_stage: "阶段", d_algo: "签名方案", d_net: "网络", d_checked: "网络数据截至", d_unv: "尚未核实的说法",
    d_unv_note: "在出处确认之前，这些说法不计入阶段。",
    d_fix: "本页有误或已过时？附出处提交纠错。",
    d_fix_btn: "提交纠错", d_scale: "在阶段 0 到 5 中的位置",
    q: (nm) => `${nm}${/[\x00-\x7f]$/.test(nm) ? " " : ""}能抗量子吗？`,
    stale: (date, d) => `数据核对 ${date}（${d} 天前）。`,
    types: { research: "研究", proposal: "提案", code: "代码", testnet: "测试网", mainnet: "主网", planned: "计划", wallet: "钱包", thirdparty: "第三方", tracker: "本站", network: "网络" },
    grades: { primary: "原始出处", official: "项目自述", unverified: "未核实" },
    source: "出处", undated: "日期不详", status: "状态",
    
    wl_nc: "待收录，不计入数字", s90_cols: ["日期", "链", "代码", "阶段"], s90_now: "这次新增", rated_on: (d) => `${d}`, lp_none: "最近 90 天没有新动态。", lp_n: (n) => `${n} 条链`, rel_add: "新收录", s90_h: "近 90 天阶段变化", s90_none: "近 90 天没有链的阶段变化。", 
    ev: { hour: "每小时更新", day: "每天更新", two: "每两天更新", week: "每周更新", twice: "每周更新两次", month: "每月更新", check: "每天核对", read: "核对于" }, ev_old: (d) => `${d} 之后没读到新数`, ev_new: (d) => `${d} 起换了数法`,
    arc: "存档", arc_t: (d) => `互联网档案馆的存档，保存于 ${d}`, at_wk_h: "维基百科词条每月浏览量", at_wk_p: (n) => `英文 ${n}`, at_wk_zh: (n) => `中文 ${n}`, at_wk_k: (t) => `图上的线：英文词条「${t}」`, at_wk_from: (m) => `${m} 起统计`, at_wk_src: "维基百科上的词条", at_wk_alt: (a, n) => `英文维基百科「Post-quantum cryptography」词条自 ${a} 起的每月浏览量，最近一个月 ${n} 次`, xt_h_comm: "X 上谈它和量子的帖数", xt_h_all: "X 上提到它的帖数", xc_ofa: (c) => `X 上所有人提到${zhPad(c)}的帖数`, sigs_tn: "测试网，还没核实", xc_how: "怎么数的", xc_week: (n, k, a, b) => `近 ${k} 天（${a} 至 ${b}）${n} 帖`, xc_prev: (n) => `上周 ${n} 帖`, xc_vs: "比上周", xc_month: (n) => `上月同期 ${n} 帖`, xc_q: (n, k) => `其中谈量子 ${n} 帖`, xc_note: (d) => `按币名和代码数帖子，不读内容，可能含同名；不算转发。每周一、周四更新 · 截至 ${d}。`,  
    c_rss: "用 RSS 订阅",
    tracker: "本站",
    sub_h: "漏了哪条链？", cl_h: "提交纠错或缺失的链", cl_p: "都通过 GitHub issue 提交，附原始出处。",
    f_by: "作者 ", f_onx: "X 上的 @balance0014", foot_btn_fix: "提交纠错", foot_btn_submit: "申请收录", foot_btn_repo: "打开代码库",
    foot_cite: (v, d) => `版本 ${v}，${d}。数据采用 CC BY 4.0 许可，程序采用 PolyForm Shield 1.0.0 许可。`, foot_cite_link: "如何引用", foot_log: "代码更新记录",
    how_h: "阶段判定方法", toc: "本页目录", gl_h: "术语表", gl_p: "", gl_cols: ["术语", "一句话解释"], gl_moved: "全站用到的术语，每个一句话解释，在常见问题页", ec_more: "难判的几条，我们怎么判", tp_updated: (d) => `核对于 ${d}`,
    nav_att: "量子关注度", flame_t: (x) => `X 上的量子帖子：近 7 天是过去 52 周平均的 ${x.toFixed(1)} 倍`, nav_att_s: "量子关注度", at_week: (a) => `${a} 起的一周`, at_span: (a, b) => `${a} 至 ${b}`,
    at_h: (d) => `X 上的量子讨论，截至\u00a0${d} 的 7 天`, at_sc_h: "有多少切题",
    at_risk: "它衡量的是关注度，不是风险。", at_cmp: (a, b) => `${a} 至 ${a.slice(0, 5) === b.slice(0, 5) ? b.slice(5) : b}`,
    at_sub: "",
    at_s1: "这 7 天谈量子和加密的帖子", at_s2: "比前 7 天", at_s2s: (n) => `前 7 天 ${n} 条`, at_s3: "是前 52 周平均的", at_s3s: (n) => `平均每周 ${n} 条`,
    at_rank: (k, n, w) => `上一个完整周（${w} 起）在 2018 年以来 ${n} 个完整周里排第 ${k}`, at_rank_def: "只给完整的周（周一到周日）排名，进行中的周不排；标记周不计。", at_mark: (d) => `截至 ${d} 的 7 天`, at_run: (k) => `本周至今（第 ${k}/7 天）`,
    at_ch: "每周帖子数，按语言分", m_more: "细节", m_tl: { "rules": "按出处能证明的最高阶段评；只藏公钥的最高阶段 2，只有项目自述的最高阶段 1。", "stage-evidence": "阶段 3 到 5 要节点代码、发布版本或链上数据，SDK 和文档不够。", "categories": "三类只看两件事：主网上线没有，上线时是不是默认抗量子。", "network": "每天查一次各链的最新区块，近期没有新块的会标出来。", "algorithms": "每个算法标签的意思，和各方案在 NIST 走到哪一步。", "evidence": "阶段 2 到 5 只看原始出处；核心团队的路线图可支撑阶段 1。", "xtalk": "只收和这条链有公开关系的人谈量子的帖子，每条都打开核对。", "charts": "所有图表都从同一份数据画出，没有手写数字。", "coverage": "前 {{top_n}} 名里自带网络的币，加上抗量子链和项目。", "updates": "每天自动巡查；程序不会自动改阶段。", "limits": "只看协议层，不评钱包、交易所和跨链桥。",
      "groups": "一行一个选项；一条链用到几种签名的，每种里都算它。", "numbers": (h) => `${h.all} 条里 ${h.use} 条的主网支持抗量子签名：默认 ${h.default} 条，可选 ${h.optin} 条。`, "data": "链上数据每天读，X 帖数每周两次。", "versions": (h, v) => `现行的是 v${v}；每次改了什么、哪天改的都记着。`, "dates": "里程碑写事情发生那天（UTC），我们哪天核的另外写。", "cite": "写明出处、带上链接就能免费用，商用也行。" }, at_ch_m: "每月帖子数，按语言分", at_gw: "按周", at_gm: "按月", at_month: (y, m) => `${y} 年 ${m} 月`, at_run_n: (k, n) => `本周第 ${k}/7 天：${n} 条，未画`, at_run_m: (k, d) => `本月进行中（第 ${k}/${d} 天）`, at_ctl: "图表范围和刻度", at_r3m: "3 个月", at_r3m_l: "近 3 个月", at_r1y: "1 年", at_r1y_l: "近 1 年", at_r5: "5 年", at_r5_l: "近 5 年", at_rall: "2018 年起", at_rall_l: "2018 年起", at_lin: "线性", at_log: "对数", at_ch_d: "每天帖子数，按语言分", at_ch_w: "每周帖子数，按语言分",
    at_nv: "时间轴，2018 年至今", at_nv_l: "所选时段的起点", at_nv_r: "所选时段的终点", at_nv_m: "平移所选时段", at_reset: "复原", at_scale: "刻度", at_zoom: "拖上面这条的两端放大，拖中间平移。",
    at_ax: { d: "每天帖子数", w: "每周帖子数", m: "每月帖子数" },
    at_c_vs: { d: "对比上周同一天", w: "对比前一周", m: "对比前一个月" }, at_c_unit: { d: "天", w: "周", m: "月" },
    at_c_hi: (d) => `${d}以来最多`, at_c_hi0: (y) => `${y} 年有数据以来最多`, at_c_x: (x, u) => `是前一年平均每${u}的 ${x} 倍`,
    at_c_wk: (d) => `${d}那一周`, at_c_ev: "同期发生的事", at_c_src: "出处", at_c_more: "看详情", at_c_open: "再点一次看详情",
    at_c_part: (k, n) => `还没过完：已过 ${k}/${n} 天`, at_c_idle: { d: "点图看某一天", w: "点图看某一周", m: "点图看某一个月" },
    at_c_ar: { up: "上升", down: "下降" }, at_c_views: "次浏览", at_wk_kb: "百科浏览量图：用左右方向键逐月查看",
    ms_rank: (k, n) => `主网支持抗量子签名的 ${n} 条链中的第 ${k} 条`, ms_yr: (k, n, y) => `${y} 年主网首次支持抗量子签名，第 ${k} / ${n} 条`, ms_evh: "发生了什么",
    ms_live: "主网上线抗量子签名", ms_basis: (b) => `日期依据：${b}`, mo_u: "个里程碑", mo_vs: { all: "对比前一年", y2: "对比前一个月", m3: "对比前一周" },
    at_posts: "帖子", at_en: "英文", at_zh: "中文", at_other: "其他语言", at_k_flag: "标记周",
    at_kb: "每周发帖图：用左右方向键逐周查看",
    at_chart_alt: (a, b, u) => `X 上提到量子和加密关键词的帖子数（${u}），${a} 至 ${b}，按语言叠放，有出处的事件所在的高峰处有编号小旗`,
    at_flag: (n, d) => `高峰 ${n}，发帖最多的一天是 ${d}：看同期发生的事`, at_k_num: "带圈数字 = 下面列表里的第几个高峰", at_sv_num: "带圈数字 = 网页列表里的第几个高峰",
    at_ch_note: (r, m) => `编号小旗是高峰（规则见下），点开看当时发生了什么。斜纹为标记周（垃圾信息，或查不到对应新闻的突增）：照原数画，不计入基线、排名和高峰。`,
    at_tip_all: (n) => `${n} 条帖子`, at_tip_r: (r) => `是前 8 个正常周中位数的 ${r} 倍`,
    at_ev_h: "高峰和同期发生的事", at_ev_p: "时间对得上不等于因果。", at_ev_l: ["发帖最多的一天", "同期发生的事", "发帖是平时的几倍", "之后"], at_ev_on: (d) => `（${d} 发生）`, at_ev_d: "事情发生", at_ev_x: "平时的", at_ev_b: (b) => b == null ? "还没回到平时" : b > 12 ? "此后数月高于平时" : `${b} 周后回到平时`,
    at_ev_wait: "原因未查明", at_ev_none: (l) => `${l}的高峰没有找到带原始出处的事件。`, at_ev_now: "本周",
    at_ev_q: (n, r) => `${n} 条 · 平时的 ${r} 倍`,
    at_ev_run: (n, d, k) => `${d} 当天 ${n} 条。本周至今（第 ${k}/7 天），暂不比较。`,
    at_ev_nopk: (n, d) => `${d} 当天 ${n} 条；那一周没有达到高峰标准。`,
    at_dl_h: "下载、署名和嵌入", at_ec: "嵌入、引用和其他格式", at_dl_o: "其他格式", at_dl_w: "按周 CSV", at_dl_d: "按天 CSV", at_dl_wj: "按周 JSON", at_dl_dj: "按天 JSON", at_cite_h: "引用这句",
    at_cite_acc: (v, d) => `，数据版本 ${v}，数据截至 ${d}。`,
    at_cite: (n, a, b, up, p, x) => `量子关注度：${a} 至 ${b} 这 7 天，X 上提到量子和加密关键词的帖子有 ${n} 条，比前 7 天${up ? "多" : "少"} ${p}%，是此前 52 周周均的 ${x} 倍。出处：抗量子区块链进度表 · github.com/Balance0014/post-quantum-blockchains · 作者 @balance0014（x.com/balance0014）`,
    at_lic: "",
    at_emb_h: "嵌入图表", at_emb_p: "",
    at_emb_code: "HTML 代码", at_emb_alt: "量子关注度：X 上每周提到量子和加密关键词的帖子数（抗量子区块链进度表，作者 @balance0014）",
    at_save_foot: (a, g, v) => [`X 上每${{ d: "天", w: "周", m: "月" }[g]}帖子数（X 官方计数），数据截至 ${a}`, "抗量子区块链进度表 · github.com/Balance0014/post-quantum-blockchains · @balance0014"],
    at_m_h: "方法", at_m1h: "统计什么",
    at_m1: (a, z, b, o) => `X 上符合下面查询条件的帖子，不含转帖，含回复。${a} 至 ${z}：X 官方全量历史计数；${b} 起：X 官方近期计数，由我们的检索助手分批取回，查询条件相同；两段重叠的 ${o[0]} 天相差不到 ${o[1]}%。图上标出数据的最后一天。每周从周一算起。`,
    at_m2h: "语言划分", at_m2: "英文是 X 的 `lang:en`，中文是 `lang:zh`；其他语言 = 全部 − 英文 − 中文。",
    at_m3h: "排除", at_mch: "清洗",
    at_m8h: "顶部的数",
    at_m8: (d) => `顶部一句话和数字用截至 ${d}（数据最后一天）的 7 天，不是日历周，随新计数更新：和前 7 天比；和此前 52 个完整、未标记周的周均比（不重叠）。排名是最近一个完整周（周一到周日）在 2018 年以来全部完整、未标记的周里的名次（比它多的周数 + 1）；进行中的周不排名。`,
    at_m5h: "高峰和排名",
    at_m5: (r, m) => `高峰指一个完整的周，帖子数至少是前 8 个正常周（完整且未标记）中位数的 ${r} 倍，且不少于 ${m} 条；相隔不超过两周的高峰算一次。「回到平时水平」指高峰之后第一个低于高峰前中位数 1.5 倍的正常周。排名按完整周的帖子数从高到低排，不算标记周（第 1 是最高）。`,
    at_m6h: "局限", at_m7h: "查询条件",
    attk_l: () => "近 7 天 X 上提到量子和加密关键词的帖子", attk_sp: (a, b) => `每 7 天合计，${a} 至 ${b}`, attk_t: "量子关注度", talk_h: "X 上的量子讨论", attk_go: "看量子关注度", attk_n: (p) => `比前 7 天${p}`,
    attk_sc: (a, b) => `${a} 至 ${b}`,
    attk_def: (d) => `截至 ${d} 的 7 天里，X 上命中我们公开的量子和加密关键词查询的帖子数，来自 X 官方计数，不含转帖。有多少切题，量子关注度页附抽检。`,
    nav_overview: "总览", nav_timeline: "时间线", nav_data: "数据", nav_contact: "联系",
    nav_about: "关于我们", nav_disc: "免责声明", brand_name: "抗量子区块链进度表",
    nav_designers: "签名标准与设计者", nav_official: "政府期限", f_h2: "资料和数据",
    ng: { tracker: "进度表", updates: "最新", research: "研究资料", about: "项目" }, new_dot: "昨天或今天有新动态", flame_w: (x) => `发帖是平时的 ${x.toFixed(1)} 倍`, ng_chains: "全部链", ng_timeline: "主网时间线", nav_topics: "专题", ng_data: "数据",
    ac_go: "地址公钥自查", ac_home: "手里有币？贴一下地址，看公钥公开了没有。", nf_addr: "这看起来是一个地址，不是币。",
    fd_t: "搜索链和页面", nw_h: "动态", nw_t: "搜动态", nw_ph: "搜币名、钱包、审计、12 月 29 日…", nw_wait: "正在读全部动态…", nw_pha: "输入币名，看它的走势和帖子", nw_ta: "搜一个币或一个话题", nw_n: (n) => `${n} 条`, nw_fix: (a, b) => `按「${b}」找的，你打的是「${a}」。`, nw_near: (w) => (w ? `相近的说法：按「${w}」找的` : "相近的说法"), nw_also: (c) => `别的链的动态里提到${c}`, nw_no: (q) => `没找到「${q}」`, nw_zero: (w, p) => `${w}：没有${p ? "帖" : "动态"}`, nw_first: (d) => `最早的一条是 ${d}。`, nw_last: (d) => `最近的一条是 ${d}。`, nw_drop: (x, n) => `去掉「${x}」，看 ${n} 条`, nw_rest: (x, n) => `看${zhPad(x)}全部 ${n} 条`, nw_rm: (x) => `去掉「${x}」`, nw_cond: "你搜的条件", nw_go: (c) => `看${zhPad(c)}的页面`, nw_team: "项目方和核心开发者的帖", nw_nopost: "还没找到他们谈量子的帖。", nw_newest: "看最新动态", nw_clear: "清除搜索", nw_only: (c) => `看${zhPad(c)}在 X 上的讨论量`, nf_updq: (q) => `在动态里搜「${q}」`, nf_name: "这张表按币名找，里面有：", nw_all: (n) => `看全部 ${n} 条动态`, nw_page: "看它的页面", nw_more: (n) => `再看 ${n} 条`, nw_fail: "动态没加载出来，请检查网络后再打一次。", fd_ph: "输入币名、页面或动态里的词", fd_close: "关闭", fd_watch: "待收录", hc_rv: "最近核对", hc_use: (y) => `今天主网能用：${y ? "能" : "不能"}`, hc_ev: "最新进展", fd_keys: "↑ ↓ 选择 · 回车打开 · Esc 关闭", fd_page: "页面", fd_pages: "页面", fd_chains: "链", fd_big: "市值最大的链", fd_wait: "正在加载列表", fd_none: "没有结果", fd_n: (n) => `${n} 条结果`,
    cons_label: "共识机制", issue_label: "发行方式", cap_label: "最大供应量",
    burn_label: "销毁机制", cap_label2: "供应上限", burn_kv: { true: "有", false: "无" }, cap_none: "无上限", cap_nocoin: "没有自己的币", cap_approx: "约 ", cap_unver: "未核实", cap_about: (s, exact) => `（${exact ? "" : "约 "}${s}）`,
    econ_src: (h, d) => `出处：${h}${d ? ` · 供应数据核对 ${d}` : ""}`,
    dz_title: "签名标准与设计者",
    dz_lede: "NIST 签名标准、在用或提议用这些标准的链，以及它们的设计者。",
    dz_all: (n) => `显示全部 ${n} 位`, dz_q_l: "搜一位密码学家", dz_q_ph: "搜索名字", dz_q_go: "查询",
    dz_found: (n) => n === 1 ? "在 NIST 的签名算法提交记录里找到：" : `在 NIST 的签名算法提交记录里有 ${n} 人匹配：`,
    dz_asked: (q) => `你查的是：「${q}」`,
    dz_none: "不在 NIST 的签名提交记录里。",
    dz_more: (n) => `还有 ${n} 人匹配，名字多输几个字母可以缩小范围。`,
    dz_also: (v) => `NIST 页面上也写作：${v}`,
    dz_affil: "提交时所属机构", dz_zhsrc: "中文名出处",
    dzp_lede: (n, k, c) => `${n} 署名 NIST 抗量子签名方案提交 ${k} 项。${c ? `本站收录的链里有 ${c} 条在用${k === 1 ? "这一项" : "其中至少一项"}。` : `本站收录的链暂未使用${k === 1 ? "这一项" : "其中任何一项"}。`}`,
    dzp_subs_h: (k) => `NIST 签名方案提交（${k} 项）`, dzp_team: (k) => (k === 1 ? "唯一提交人" : `${k} 位提交人之一`), dzp_co: (n) => `共同提交人（${n}）`,
    dzp_use_h: "本站收录的链里，在用、测试或提议用这些方案的", dzp_use0: "本站收录的链还没有在用或提议用这些方案的。", dzp_via: "方案",
    dzp_src: "出处：NIST 公开记录（各轮页面和提交文件，机构按提交文件所写）。链和阶段是本站数据。",
    dzp_search: "搜别的名字", dz_open: (n) => `打开 ${n} 的页面`,
    dz_counts: (c, l) => `NIST 共收到 ${c.orig + c.add} 份签名提交，署名作者 ${c.authors} 位。NIST 选中 ${c.std} 份：${l[0].join(" 和 ")} 已是标准${l[1].length ? `，${l[1].join(" 和 ")} 的标准还在制定` : ""}。其余 ${c.rest} 份按轮次列在下面，其中 ${c.wd} 份已撤回。`,
    dz_where: "人名在哪里看：点开标准卡片里的「团队 N 人」，或点开下面任意一组；知道名字就用页面顶上的搜索框。",
    dz_extra: (c) => `这 ${c.rest} 份之外，下面还多列了 ${c.kem.length + c.merged.length} 份，没算进 ${c.orig + c.add} 份里：${c.kem.join("、")} 是加密方案的提交，里面附带签名${c.kem_wd.length ? `（${c.kem_wd.join("、")} 也已撤回）` : ""}；${c.merged.join("、")} 是后来由两份提交合并成的。`,
    dz_apart: "没有证据表明是 FIPS 204 的 ML-DSA，没算进去",
    dz_std_h: "NIST 标准及其状态", dz_who_h: "设计者", dz_final: (d) => `正式标准，${d} 发布`, dz_final_l: "正式标准", dz_proj: "NIST 抗量子项目页", dz_indev_l: "制定中", dz_indev: (d) => `尚无草案 · 每天核对 · ${d}`, dz_from: (n) => `源自 ${n} 提交`, dz_team: (n) => `团队 ${n} 人`,
    dz_pub: "已发布", dz_drafting: "标准仍在起草",
    dz_other_h: "其他每一份提交，按轮次排列，新的在前", dz_ann: (d) => `公布于 ${d}`, dz_closed: (d) => `征集截止 ${d}`, dz_gsrc: { on3: "NIST 2026 年新闻", on2: "NIST IR 8528", on1: "NIST 2023 年新闻", r3f: "NIST IR 8309", r3a: "NIST 2020 年新闻", r2: "NIST 2019 年新闻", r1: "NIST 第一轮页面" }, dz_people: (n) => `${n} 人`,
    dz_step: { standard: "NIST 选中", on3: "附加签名征集：第 3 轮，正在评估", r3f: "原始征集：第 3 轮入围方案（决赛名单）", r3a: "原始征集：第 3 轮候补方案", on2: "附加签名征集：最远到第 2 轮", r2: "原始征集：最远到第 2 轮", on1: "附加签名征集：第 1 轮", r1: "原始征集：第 1 轮", wd: "已撤回" },
    dz_kem: "加密方案提交里附带签名", dz_wd: { team: "提交团队已撤回", nist: "NIST 页面标为已撤回" },
    dz_src: "NIST 页面", dz_use: { live: "主网能用", test: "只在测试网", plan: "提案或研究" }, dz_use0: "本站收录的链还没有用它的", dz_dl: "下载名单（JSON）",
    sz_h: "抗量子签名：公钥和签名有多大",
    sz_note: "仅统计抗量子算法的公钥与签名大小，非整笔交易体积",
    sz_more: "说明",
    sz_src: "图式来自 Balance 的抗量子研究",
    sz_main: "主网在用", sz_all: "全部", sz_btn: (t, n) => `${t} · ${n} 条`, sz_num: (n, m) => `圆点数字 = 用它的链数，一条链用几种就各算一次；图里 ${n} 条${m ? `，图下 ${m} 条` : ""}。`,
    sz_own: "白圈：项目自己定的参数", sz_unused: (f, more, n) => `${f}${more ? `${/[A-Za-z]$/.test(f) ? " " : ""}等几类` : ""}：${n} 条链里没有一条在用。`,
    sz_out: (n) => `没画进图的 ${n} 条，各是什么原因`, sz_why: { proof: "用证明代替签名", varies: "签名大小不固定，或没公布", unstated: "没写用哪组参数", apart: "没有证据表明是 FIPS 204 的 ML-DSA", none: "还没选定" },
    sz_fam: { "lattice-based": "格密码", "hash-based": "哈希签名", multivariate: "多变量", classical: "传统对照" },
    sz_nist: (n) => `NIST 第 ${n} 类`, sz_tgt: (n) => `目标：第 ${n} 类`, sz_nocat: "无 NIST 安全类别",
    sz_pk: "公钥", sz_sig: "签名", sz_pk_ax: "公钥（字节）", sz_sig_ax: "签名（字节）", sz_bytes: (n) => `${n.toLocaleString("en-US")} 字节`,
    sz_n: (n) => `${n} 条链`,
    sz_g: { mainnet: "主网在用", verify: "合约能验，持币人还不能用它签", proposal: "提案", testnet: "测试网" },
    sz_close: "关闭", sz_ownp: "项目自己定的参数",
    sz_pick: "算法", sz_choose: "按算法名查找图中的点",
    sz_falcon: "Falcon 按补齐后的签名大小计。",
    sz_ref: { main: "参考点：主网上没有链在用这组参数。", all: "参考点：没有已收录的链在用、测试或提议用这组参数。" },
    sz_hol: { main: "空心圈：参考点，主网上没有链在用", all: "空心圈：参考点，没有已收录的链在用" }, sz_true: "小灰点：圆点本来的位置（怕叠在一起，圆点挪开了一点）",
    sz_ex: (l, n) => l + (n ? " 等" : ""), sz_dn: (n) => `往下还有 ${n} 条链`,
    dz_note: "只收 NIST 公开记录里的事实：名字、提交文件写明的所属机构、算法和进展，不评价任何人。攻击按 NIST 原话标明影响的参数集；NIST 说整个方案被攻破才写整个方案被攻破。",
    of_lede: "NIST、NSA、白宫等机构发布的迁移标准和期限，逐条引原文。",
    of_axis: "政府文件和它们定下的期限，一直到 2035 年", of_cd: () => ["距 2032 年还有 ", " 年"], of_today: "今天",
    of_year: (y, n) => `${y} 年：有 ${n} 份文件把期限定在这一年`,
    of_cat: { standard: "标准", deadline: "截止时间", risk: "风险提示" }, of_all: "全部",
    of_list_h: "全部文件", of_next_h: "接下来", of_next_note: "机构自己公布过的时间点，附出处；没公布日期的照实写，不猜日期。",
    of_quote: "文件原话", of_sched: "CNSA 2.0 分年份要求（摘自公告）", of_sched_cols: ["系统", "要求"],
    of_open: "看原文", of_dl: "下载时间线（JSON）",
    of_hero: "NIST 的新日期：P-256、Ed25519 这类小于 384 位的曲线现在起弃用（还能用，但不鼓励），2027 年后不许再签新的。所有易受量子攻击的签名，计划 2032 年后普遍禁用。",
    of_hero_src: (d) => `出处：NIST 密码算法停用时间表，${d}`,
    of_lad_h: "各国的期限", of_chk: (d, more) => `核对于：${[...new Set(more.map((m) => m[1]))].map((x) => `${more.filter((m) => m[1] === x).map((m) => m[0]).join("、")} ${x}，`.replace("） ", "）")).join("")}${more.length ? "其他 " : ""}${d}`,
    ms_h: "更多出处", of_done: (p, w) => `${p} · ${w}前换完`, of_kind: { start: "开始迁移", plan: "定好计划", deprecated: "弃用", complete: "换完", disallow: "禁用" }, of_circle: "开始迁移或定好计划", of_solid: "实心：规定", of_hollow: "空心：官方指南、建议或预期", of_for: "对象", of_this_year: "今年",
    of_cap: (y, m, end) => end ? `${y} 年底` : `${y} 年 ${m} 月`,
    of_day: { day: (d) => d, month: (d, y, m) => `${d}（文件写的是 ${y} 年 ${m} 月起）`, end: (d, y) => `${d}（${y} 年底）`, year: (d, y) => `${d}（文件只写了 ${y} 年，按年底画）` },
    of_lg_doc: "圆圈 = 文件发布的那天：", of_lg_mixed: "同一天有几类", of_lg_n: "圈里的数字 = 两周内发布了几份", of_lg_y: "有文件把期限定在那一年，点年份看是哪几份",
    of_mean_h: "和你的币有什么关系", of_mean_a: "这些期限管的是政府和照 NIST 标准做的系统，有的国家还包括银行等关键行业；没有一条管区块链，也不要求你做什么。", of_mean_kr: ["韩国的草案管的是交易所", "金融委员会 12-28"],
    of_mean_k1: ["NIST 时间表没点名比特币、以太坊用的 secp256k1，写的是允许用的其他曲线按强度算同一状态（", "时间表", "）。NIST 允许 secp256k1 用在区块链上，强度 128 位，和 P-256 一样（", "SP 800-186", "）。"], of_mean_two: ["用两种算法一起签的链：2027 年后，旧算法仍可当双重签名的一半，只要另一半是获准的算法（", "时间表", "）。"],
    of_mean_link: "按阶段看每条链走到哪一步", of_all_h: "全部原文", of_all_n: (n) => `${n} 份政府文件、完整时间线和接下来的节点`,
    of_tbl: "每条链现在到哪个阶段：看主表",
    of_std: "现行标准和它们的设计者，见设计者页", of_dl2: "下载各国期限（JSON）",
    of_terms_h: "本页用到的词",
    more_h: "站内更多", ms_lede: "抗量子签名哪天上了哪条主网，其余的链自己定了哪天，以及按月的里程碑。",
    more_cards: [["milestones/", "里程碑时间线", "每条链的抗量子签名哪天上了主网，以及按月的全部里程碑。"], ["method/", "方法说明", "六个阶段，以及每个阶段需要什么证据。"], ["data/", "数据", "每张表都有 CSV 和 JSON、接口，以及给 AI 用的 llms.txt。"], ["data/#cite", "引用和分享", "现成的引用格式、署名和嵌入代码。"], ["about/#contact", "联系", "在 GitHub 上纠错、申请收录或提问。"], ["about/", "关于", "谁在做这个进度表，以及它守的规矩。"]],
    pulse: (d) => `数据截至 ${d}`, pulse_t: "并入新计数时随之更新",
    new_b: "新收录", new_t: (d) => `${d} 收录`,
    wl_h: "待收录名单", wl_p: (w, n) => `这 ${w} 条还差下面某一项，或在等我们核实，没算进主表的 ${n} 条。`, wl_rules: "怎样才能被收录", wl_rules2: "三个条件的详细说明", wl_cols: ["链", "节点代码公开", "主网在出块", "连续运行满 {{mainnet_days}} 天"], wl_code: "节点代码", wl_main: "主网出块", wl_90: "连续 {{mainnet_days}} 天", wl_yes: "是", wl_nocode: "没公开", wl_nomain: "主网还没上线", wl_wait: "主网上线后开始算", wl_check: "重新核对中", wl_met: "已满 {{mainnet_days}} 天", wl_n: (n, d) => `${n} / {{mainnet_days}} 天 · ${d ? `${d} 满` : "等我们核实"}`, wl_tag: "待收录", nf_watch_h: (q) => `主表里没有「${q}」。`, nf_watch_p: "在待收录名单里，还没正式收录：", mk_watch: "在待收录名单里，还没正式收录，所以这里不能出图，只能选已收录的链。下面是默认的图。", mk_watch_go: "打开它的页面",
    wl_eta: (d) => `（${d} 起可以核实）`, wl_more: (n) => `再显示 ${n} 条`, wl_crit: { code: "代码公开，且说得清和正在跑的网络对应", mainnet_90d: "由我们核实主网已连续运行满 {{mainnet_days}} 天", independent: "至少一个不属于项目方、任何人能查到的证明", represents: "提交人能代表项目", disclosure: "谁负责、有没有预售、团队留币" },
    wc_h: "待收录", wc_p: (d) => `${d} 起`, wc_status: "状态", wc_prov: "暂定，未确认", wc_tot: "计入总数", wc_no: "否", wc_found: "我们查到的", wc_miss: "收录还缺", wc_not: "收录不代表推荐，也不是对项目的评级。", wc_rules: "收录规则", wc_fix: "这里有问题？告诉我们",
    upd: (d) => `更新于 ${d}`, err_t: "本页有部分功能没能正常运行。", err_l: "报告问题", err_x: "关闭",
    asof: (a) => `数据截至 ${a}`, asof_net: (n) => `网络数据截至 ${n}`, asof_src: "各链出处的核对日期见各自页面", asof_more: "日期说明",
    f_h: ["关于", "数据", "纠错", "引用和许可"], f_contact: "联系我们", f_api: "数据", f_csv: "全部链（CSV）", f_hist: "阶段历史（CSV）",
    f_mv: (v) => `方法 v${v}`, f_fixlog: "纠错记录", f_repo: "GitHub 代码库", f_lic: "许可", f_terms: "CC BY 4.0，转载请署名", f_lic_l: "数据许可", f_main: "主要链接", f_more: "更多", f_nofc: "不做预测，阶段不收钱", f_use: "怎么使用我们的数据", f_integrate: "接入求助",
    fig_asof: (d) => `数据截至 ${d}`,
    hot_l: "市值最大的币", hot_more: "全部链",
    blk_l: "最新区块",
    hist_h: "阶段历史", hist_cols: ["日期", "阶段", "原因", "出处"], hist_ev: "事情发生", hist_our: "本站评定", hist_first: (v) => `首次公开评级（版本 ${v}）`, hist_note: "", hist_dl: "全部链的阶段历史（CSV）",
    mv_h: "方法版本", mv_cols: ["版本", "生效日期", "改了什么"], mv_none: "无", mv_dl: "方法版本（CSV）", mv_now: (v) => `方法 v${v}`,
    dates_h: "本站的日期", dates: (a, n) => [`数据截至 ${a}：全站所有内容背后最新的日期（网络核查、出处核对或打开 X 原帖的日子），图表出处行和引用里都写着它。`, `网络数据截至 ${n}：每日巡查最近一次读取各条链最新区块和代码活跃度的日子。`, "数据核对：链页上，说法最近一次对照出处核对的日子；ⓘ 里另列其他日期。", "X 帖子：最近一次打开原帖的日子也在那个 ⓘ 里；每一条的日子在数据里。", "本站核查：链时间线上记录我们自己核查的一行，不是项目进展。", "里程碑日期是事件发生的日子（UTC），不是我们读到的日子。", "提案的日期取它第一次合并进这条链提案仓库的日子；没合并的，取 PR 打开的日子。之后的接受、定稿写进状态并带日期；关闭未合并的单列在时间线下方。", "「最新里程碑」取这条链时间线上最新的一行。普通版本发布和代码推送不算时间线事件；我们自己的核对另列。"],
    ab_title: "关于这份进度表",
    ab_who_h: "谁在做", ab_how_h: "阶段判定方法", ab_how: (v) => `阶段 0 到 5 按公开规则评定（方法 v${v}）。`, ab_go_fix: "提交纠错或申请收录",
    ab_review_h: "谁在复核", ab_review: "每个阶段都按公开规则和原始出处判定。调整阶段之前，会另做一轮出处核对，用 AI 工具辅助阅读。每次改动都是公开提交，每个链页都列出阶段历史，附原因和出处；没有出处的写查过哪里。",
    ab_money_h: "资金来源", ab_disc_h: "利益披露", ab_disc: "作者投资抗量子方向，持有表中部分项目的代币。阶段只按公开代码、链上参数和提案依公开规则评定，持仓不影响任何阶段。",
    ab_contact_h: "联系我们", ab_public: "纠错、申请收录和提问都走 GitHub Issues，用现成的表单提交，每条回复都留有记录。", ab_private: "网站或数据流程的漏洞，通过 GitHub 的私密漏洞报告提交，报告只有维护者能看到。", ab_private_l: "私密报告漏洞",
    ds_title: "免责声明",
    ds: [["不是投资建议", "这里的任何内容都不是关于取得、持有或处置任何资产的建议，也不评论价格或收益。"], ["不是对链的整体评级", "阶段只记录一条链今天在主网上提供哪些抗量子签名、相关工作进展到哪一步，不评价这条链的整体可靠性、代码质量或持币风险。"], ["准确性和日期", "说法都链接出处，并标明核对日期。核对之后出处可能变化，我们也可能出错。依据某条说法行动之前，先看出处。"], ["隐私", ["访问统计：我们用 Cloudflare Web Analytics 统计访问量和来源网站。它不用 cookie，不记录你的身份，也不跨网站追踪。", "页面出错：用同一个工具记下是哪一页、哪一类错，同一种错一天只记一次。", "做图：用同一个工具记哪种样式、怎么发出去的，不记是哪条链。", "不记报错原文、你输入的字，也不记网址里问号和井号后面的部分。", "地址自查页什么都不记：不记访问，也不记出错。", "不想被记，就在浏览器里打开「不要跟踪」或「全球隐私控制」。", "拦截 cloudflareinsights.com 也行，访问统计会一起停。"]], ["外部链接", "外部链接指向我们无法控制的网站，我们不对其内容或核对之后发生的变化负责。"], ["不作任何保证", "数据和网站按现状提供，不作任何明示或默示的保证。在法律允许的范围内，作者不对使用本站造成的任何损失负责。"]],
    grp_h: "按分组浏览", grp_note: "选一个分组，下方表格只列这一组的链。",
    grp_cta: (n) => `查看这 ${n} 条链`,
    grp_mix: (a) => a.map(([s, n]) => `阶段 ${s} ${n}`).join(" · "),
    net_label: "网络状态", net_all: "全部状态",
    sort_since: "抗量子首次可用：早的在前", since_k: "首次可用", since_na: "日期待查", since_basis: { genesis: "创世区块", relaunch: "现行主网的创世区块", activation: "升级生效", deployment: "首次部署" },
    since_missing: "首次可用日期待查：原始出处没有写明抗量子签名是哪天在主网上能用的。",
    tl_h: "抗量子签名哪天上了主网",
    since_title: "抗量子签名上主网的年份",
    since_tip: (nm, d, b) => `${nm} · 首次可用 ${d}，${b}`,
    tl_changes: "变化记录",
    how_more: "阅读完整的方法说明", st_tap: "点一个阶段，看它的定义。",
    data_h: "开放数据，人和 AI 都能直接用", data_lede: "本站每个数字都来自公开文件，可以下载、复用和引用。",
    data_dl_h: "下载", data_files: { "chains.csv": "每条链一行，可用表格软件打开", "chains.json": "每条链的阶段、依据和里程碑", "network.json": "每天链上核对为每条链读到的内容，附读取时间", "sources.json": "固定版本的原始出处", "x-posts-daily.csv": "每条链每天在 X 上的帖数，以及其中提到量子的帖数；只有计数" },
    data_ai_h: "给 AI 助手", data_ai_p: "llms.txt：全站页面和数据文件的纯文本清单。",
    /* 0.7.5 分享 */
    sf_rule: "阶段规则", sf_basis: (s) => `阶段 ${s} 的意思`,
    sf_exp: ["主网所有账户仍用传统签名", "主网所有账户仍用传统签名", "主网所有账户仍用传统签名", "主网所有账户仍用传统签名；抗量子签名只在测试网上可用", "账户没换成抗量子签名之前，里面的币仍可能暴露", ""],
    mk_open: "做一张图", mk_open_view: "把这份清单做成图", mk_open_chain: "给这条链做一张图", mk_mine: "给你的币也做一张",
    mk_eyebrow: "分享", mk_title: "做一张图", mk_lede: "选一种样式，生成一张能直接发的图，图上带本站网址。",
    mk_kind: "样式", mk_kinds: { board: "进度榜", chain: "单条链", number: "大数字", flash: "快讯", compare: "对比 2–4 条", said: "说的和核到的", steps: "时间线 2–5 条", gov: "政府时间表", designer: "设计者", overview: "总览", attention: "关注度曲线", eco: "生态地图" }, mk_range: "时间范围", mk_ranges: { "3m": "近 3 个月", "1y": "近 1 年", "2y": "近 2 年", "5y": "近 5 年", all: "2018 年起" }, mk_gran: "统计单位", mk_grans: { w: "按周", m: "按月" },
    mk_dz: "设计者", mk_dz_pick: "输入名字，再从列表里选", mk_dz_on: (n, a) => `已选：${n}${a ? ` · ${a}` : ""}`, mk_dz_none: "没有这个名字的设计者，请从列表里选",
    mk_group: "分组", mk_groups: { stage: "阶段", fam: "签名家族", use: "今天能不能用", cat: "原生还是升级中" },
    mk_num: "数字", mk_flash: "哪一条", mk_flash_none: "近 30 天没有阶段变化，近 7 天也没有新进展。", mk_fl_g: { stage: "阶段变化", event: "新进展" },
    mk_cols: { fam: { none: "还没选", other: "别的", hash: "哈希类", slhdsa: "SLH-DSA", falcon: "Falcon", mldsa: "ML-DSA" }, cat: { pre_mainnet: "还没上线", needs_upgrade: "要升级", native: "一上线就用" } },
    mk_fl_other: (nm) => `${nm}${/[\x00-\x7f]$/.test(nm) ? " " : ""}近 30 天没有阶段变化，近 7 天也没有新进展，所以这里显示全站最新的一条。`,
    mk_scope: "选哪些链", mk_scopes: { top20: "市值最大的 20 条", native: "原生抗量子链", pick: "自己挑" },
    mk_size: "尺寸", mk_sizes: { x: "X · 横版 16:9", tg: "电报 · 方版" }, mk_theme: "底色", mk_themes: { dark: "深色", light: "浅色" },
    mk_said_no: (nm, f) => `${nm}${/[\x00-\x7f]$/.test(nm) ? " " : ""}还没有对照：公开说过、我们又对过出处的话，要有两句才做得出这种图。${f ? `先换成了${/^[\x00-\x7f]/.test(f) ? " " : ""}${f}。` : ""}`,
    mk_pick: "加一条链", mk_swap: "换一条链", mk_bad: (b, f) => `没找到「${b}」这条链。${f ? `先换成了 ${f}。` : ""}`, mk_go_pick: "去选链", mk_picked: (n, m) => `已选 ${n} 条，最多 ${m} 条`, mk_need: (n) => `至少选 ${n} 条`, mk_empty: "还没有图", mk_empty_d: (n) => `在「选哪些链」里至少加 ${n} 条，图就会出现在这里。`,
    mk_by: "你的名字或 @账号（选填）", mk_wait: "正在画图…", mk_dl: "下载 PNG", mk_copy: "复制图片", mk_share: "分享图片…", mk_copied: "图片已复制", mk_copy_no: "这个浏览器复制不了", mk_hold: "长按图片即可保存", mk_hold_alt: "做好的图片",
    mk_text: "配图文字", mk_copy_t: "复制文字", mk_post_x: "发到 X", mk_post_tg: "发到电报", mk_link: "链接打开的是",
    mk_fix: "这张图的固定网址，每天更新数据后重画", mk_note: "图和文字按 CC BY 4.0 免费使用；图上的网址就是署名，请保留。",
    copy_no: "这个浏览器不让复制。请选中下面的文字，自己复制：", copy_no_sel: "这个浏览器不让复制。文字已选中，请自己复制。", fl_fold: (n) => `可以下载的配图（${n} 条）`, fl_d: "近 30 天记下的阶段变化（日期是事情发生那天）、近 7 天的新进展，图已做好，CC BY 4.0。",
    fl_x: "X 用图", fl_tg: "电报用图", fl_more: "文字、尺寸和署名", fl_new: (a, b, d) => `${d} 从${stageName(a)}到${stageName(b)}`, fl_ev: (t, d) => `${d} ${t}`,
    team_h: "给项目方", team_d: "阶段徽章放到网站或 README 上，自动更新并链回本页。", team_ph: "输入你的链", team_go: "拿徽章", team_no: "没有这个名字的链，请从列表里选。",
    num_src: (d) => `按 ${d} 的阶段计数；每个阶段的原始出处都在链页上。`, t_native_l: (n) => `${n} 条链一开始就按抗量子设计`,
    nums: { top20: "市值最大的 20 条链里", use: (n) => `收录的 ${n} 条链里，主网支持的`,
      native: (n) => `收录的 ${n} 条链里，一开始就按抗量子设计的`, zero: (n) => `收录的 ${n} 条链里，还没有公开抗量子计划的`, up30: "条链，近 30 天" },
    num_line: { use: (k, n) => `收录的 ${n} 条链里，主网支持抗量子签名的有 ${k} 条`, zero: (k, n) => `收录的 ${n} 条链里，${k} 条还没有公开的抗量子计划`,
      up30: (k) => `近 30 天有 ${k} 条链升了阶段` },
    vw_back: "全部链", vw_h: (n, N, lab) => `${N} 条链里 ${n} 条：${lab}`, vw_net_h: (lab) => `按网络状态看：${lab}`, vw_all_h: (n) => `全部 ${n} 条链`,
    vw_top: (k) => k === 0 ? "市值最大的 20 条链，今天还没有一条能用抗量子签名" : `市值最大的 20 条链里，只有 ${k} 条今天能用抗量子签名`,
    vw_top_d: "我们收录的链里按市值最大的 20 条，每条的阶段和背后的出处。",
        vw_use_h: (n) => `全部 ${n} 条链，按抗量子阶段分组`,
    vw_use_d: (use, N, t3, p2, d) => `截至 ${d}，收录的 ${N} 条链里，${use} 条主网提供抗量子签名。组内按名称 A 到 Z 排，不是排行。`,
    vw_g: ["暂无公开进展", "只有研究", "只有提案，还没有上线", "只在公共测试网上，主网还没有", "主网上持币人可以选用抗量子签名", "主网默认就是抗量子的：用签名，或用证明代替签名"],
    ans_go: "全部链按阶段分组", ans_more: "相关问答", ans_full: "完整名单",
    cmp_pair: (a, b) => `${a}${/[\x00-\x7f]$/.test(a) ? " " : ""}对比${/^[\x00-\x7f]/.test(b) ? " " : ""}${b}：抗量子签名各走到哪一步`,
    cmp_pair_d: (a, b) => `${name(a)}（阶段 ${a.stage}，${stageName(a.stage)}）和${/^[\x00-\x7f]/.test(name(b)) ? " " : ""}${name(b)}（阶段 ${b.stage}，${stageName(b.stage)}）并排：持币人今天能不能用抗量子签名，用的什么方案。`,
    cmp_sum_h: () => `更多市值最大的链`, cmp_pairs: "最大几条链的两两对比",
    vw_d: (N) => `收录的 ${N} 条链里的这一部分；每个阶段的出处在各链页上。`, vw_none: "今天没有符合这个视图的链。", vw_all: "到完整表格里加更多筛选",
    cmp_eyebrow: "对比", cmp_title: "对比几条链", cmp_t: (names) => `${names}：抗量子签名各走到哪一步`,
    cmp_lede: "最多四条链并排。",
    cmp_ex: "示例：比特币、以太坊和 Solana。可以删掉其中一条，或换成你想比的链。", cmp_add: "加一条链", cmp_full: "最多同时对比 4 条链。先移除一条，再添加别的。", cmp_rm: (n) => `移除${n}`, cmp_need: "选 2 到 4 条链来对比。", cmp_try: "例如：", cmp_change: "换几条链", cmp_row: "项目", cmp_basis: "阶段依据",
    lad_turned: (a, d, b, e) => `${a}（${d}）比${b}（${e}）先做到`,
    cmp_note: "内容和各链页一致，每条的出处在链页。",
    c_stage: "阶段", c_use: "今天能用", c_scheme: "签名", c_exp: "公钥已暴露的币", c_goal: "目标日期", c_goal_w: "细节和条件", c_goal_on: "已经是主网默认", c_goal_4: "没查到改成默认的日期", c_old5: "不用动，上线起就是抗量子地址", c_old0: "还没有抗量子地址可以转", c_audit: "这部分代码的外部审计", lad: { now: "现在在这", next: "下一步", none: "没单独记日期", skip: "不用走", open: "" },
    fx_title: "漏了或放错了？", fx_page: "页面", fx_now: "现在的阶段", fx_on: "关于",
    fx_lede: "带出处告诉我们。2 天内回复，一般 3 天内定。",
    fx_add: "漏了一条链", fx_add_d: "写上名字，附上它的代码、网络，和已经上线或计划中的抗量子功能。", fx_add_b: "申请收录",
    fx_fix: "阶段或事实写错了", fx_fix_d: "写清哪里该改，附上原始出处：固定版本的代码、版本发布、链上数据或提案原文。", fx_fix_b: "提交纠错",
    fx_rules: "什么算证据", fx_rules_l: ["在跑的代码、链上参数、项目自己提案流程里的提案，才能评定阶段。", "只有项目方自己的说法，最多到阶段 1。", "媒体文章和帖子只当线索，不当证据。", "调整阶段时，改动和出处都写在链页上，并记进更新记录。"],
    share: "分享", sh_page: "分享", sh_to: "分享到", sh_more: "更多…", sh_link: "文字和链接", sh_img_alt: "随这次分享发出的图片", sh_save: "保存图片", sh_copy_l: "复制链接", sh_style: "改样式", sh_board: "做一张图", sh_text: "现成的文字", sh_hold: "长按图片即可保存。", pic_again: "图备好了，再点一次保存。", sh_close: "关闭", sh_wait: "正在画图…", sh_load: "图片加载中…", sh_fail: "图没画出来。刷新页面再试一次。", sh_off: "现在没有网络，连上后图会自动出来。", mk_fail: "图没画出来。改一下上面任何一项再试，或刷新页面。", sh_saved: "已保存",  sh_paste: "文字已复制，粘贴到领英帖子里", sh_dl: "下载", crd_v: (v) => `数据版本 v${v}`, crd_id: "编号", cite_b: "复制引用", cite_one: "一句话", cite_pop: "复制引用",
    cite_line: (u, d, v) => `出处：抗量子区块链进度表（${u}） · github.com/Balance0014/post-quantum-blockchains · 作者 @balance0014（x.com/balance0014），数据核对日期：${d}，数据版本 ${v}。`,
    shot_l1: "抗量子区块链进度表 · github.com/Balance0014/post-quantum-blockchains · @balance0014", shot_l2: (d, v, id) => `数据截至 ${d} · 引用注明出处即可`,
    card_l1: (nm, s, sn) => [nm, `：阶段 ${s} · ${sn}`], card_l2: (d) => `数据核对 ${d} · github.com/Balance0014/post-quantum-blockchains`, card_id: "图号",
    arch_orig: (d) => [`这是 ${d} 发布的原版；`, "最新版在这里", ""], arch_h: (v) => `数据版本 ${v}：发布时的原版图表`,
    arch_lede: (d, v) => `${d} 随数据版本 ${v} 发布的每张图和分享图，连同当时的数据文件。它们的内容不再改动；数据更新会换新的版本号。`,
    arch_data: "这个版本的数据文件", arch_cards: "存档的链卡片", arch_far: "这个版本的卡片存放在我们的 GitHub 仓库里，每个链接打开当时发布的原图。", arch_charts: "图表",
    vf_nav: "核对编号", vf_title: "核对图或截图的编号", vf_p: "从这里下载的图表，最下面一行印着编号。填进来，就能打开我们发布的原图；填一条链的编号，直接看到它在哪个阶段、依据是什么。编号一样、内容不一样，就是截图被改过。",
    vf_label: "编号", vf_go: "核对", vf_bad: (id, v) => `我们没有发布过编号「${id}」。请对着图再看一遍：v${v}-C03 是图表，v${v}-bitcoin 是链。`,
    vf_part: (id, v) => `「${id}」不是完整的编号。请照图上印的整个抄，连版本号一起，例如 v${v}-C03 或 v${v}-bitcoin。`, vf_empty: (v) => `请先填编号，例如 v${v}-C03。`, vf_list: "保留了图的版本",
    vf_rule: (v) => `v${v} 及以前的全部版本，之后每个月的第一个版本。`, vf_all: "每个版本的数据文件（在 GitHub）",
    vf_from: (v, d) => `数据版本 ${v}，日期 ${d}。`, vf_none: (v) => `v${v} 之后，每个月只保留第一个版本的图，所以这个版本只有数据文件。请用它们核对截图：`,
    vf_where: "编号在哪儿", vf_rows: (v) => [["下载的图表", `点图表的「分享」再点下载，图的最下面一行写着「图号 v${v}-C03」。`],
      ["关注度的图", `图下面写着「图号 v${v}-attention」，填进来看它的数字。`],
      ["一条链", `旧版本的阶段卡印在右下角，例如「v0.7.32-bitcoin」。填进来，看到它的阶段、依据和核对日期。`],
      ["没有编号的图", "做图页做的图、随分享发出的图、链接预览图都不印编号。图的最下面印着网址，打开就是那一页现在的内容。"]],
    vf_cnow: "这是最新的版本。这条链现在的阶段和依据：", vf_cold: (v, now) => `${v} 没有留图。下面是这条链现在（v${now}）的阶段；${v} 那时的阶段，在 chains.csv 里它的那一行。`,
    vf_ctake: "正在取这条链的阶段…", vf_cchk: (d) => `核对日期 ${d}`, vf_cpage: "看全部依据\u00a0→", vf_cfail: "没取到这条链的阶段。打开它的页面看\u00a0→", vf_files: "这个版本的数据文件：", vf_ifail: "原图没加载出来。刷新页面再试，或用下面的数据文件核对。",
    vf_att: "这张图是在你的浏览器里照下面的数字画的，没有原图可开。请对数字：", vf_att_go: "打开关注度页\u00a0→", vf_new: () => "这是最新的版本。下面是原图，拿截图来对：", vf_this: () => "（这张图的数据）", vf_row: (id) => `（看「${id}」一行）`,
    data_llms: "页面、数据文件和每条链的阶段", data_cite_h: "如何引用", copy: "复制", copied: "已复制",
    data_lic: "CC BY 4.0：注明出处即可转载。",
    ct_h: "联系我们", ct_lede: "纠错、申请收录和提问都走 GitHub Issues，每条回复都留有记录；网站或数据流程的漏洞可以私下报告。",
    ct: [["提交纠错", "GitHub issue，须附出处"], ["申请收录", "GitHub issue 表单"], ["提问", "GitHub issue"], ["报告漏洞", "通过 GitHub 私下提交"], ["发邮件", "没有 GitHub 账号时用："]], f_mail: "发邮件（没有 GitHub 账号）",
    ct_reply: "2 天内回复；审核结果一般 3 天内给出。",
    any: "全部", group_label: "分组", stage_label: "阶段", fam_label: "签名类别", search_label: "搜索",
    fam: { mldsa: "ML-DSA", falcon: "Falcon", slhdsa: "SLH-DSA", hash: "其他哈希签名", other: "自研 / 其他", none: "尚无" },
    remove: (x) => `移除筛选：${x}`, clear_all: "全部清除", clear_filters: "清除全部筛选",
    empty_h: "没有符合这些条件的链。", nf_hid: () => "表里有这条链，只是不符合你选的筛选：", nf_unf: "去掉筛选再看", empty_p: "去掉一个筛选条件，或换个搜索词试试。",
    nf_q: (q) => `没找到这条链：「${q}」。`, nf_hint: "试试英文名、代号（如 BTC、ETH），或中文名的拼音（如狗狗币打 gougoubi 或 ggb）。",
    keys_h: "图例",
    fig_src: "出处", fig_checked: (d) => `最近核对 ${d}`, crd_chk: (d) => `数据核对 ${d}`, fig_dl: "下载数据（CSV）", mcap_src: (d) => `CoinGecko 市值，${d}`,
    cum_title: "抗量子主网上线时间线",
    cum_t: ["进度", "几条链", "主网已支持", "定了上主网的日子", "只定了更早一步的日子", "没公布日子"],
    cum_h: () => ["主网已支持，按开始的日期往上加", (a, b, c) => `主网默认 ${a} 条，主网可选 ${b + c} 条（${b} 条有钱包或命令、${c} 条没核实到工具）`],
    tap_open: "再点一次打开", copy_link: "复制本节链接", link_copied: "链接已复制",
    grp_more: (n) => `另有 ${n} 条`, cum_zoom: "（放大）", cat_split: (t, r, st) => `其中 ${t} 条在 CoinGecko 市值前 {{top_n}}，首页卡片算的就是这些${r ? `；另 ${r} 条不在前 {{top_n}}${st != null ? `（都在阶段 ${st}）` : ""}` : ""}。`, f_zero: "目前没有链属于这一项。", f_zero_f: "在已选的其他筛选条件下，这一项没有链。", show_all: (n) => `显示全部 ${n} 条`, show_less: "收起", fs_open: "筛选", fs_h: "筛选列表", fs_done: (n) => `看这 ${n} 条`, fs_close: "关闭筛选", src_site: "本站数据", howc: "数字怎么算的", theme_to_light: "切换到浅色模式", theme_to_dark: "切换到深色模式", cl_algo: (q) => `算法或标签里带「${q}」的链`, cl_all: (n) => `在表格里看全部 ${n} 条`, dym: "你要找的是不是：", ln_up: "升级中", ln_nat: "原生", see_native: "看原生抗量子链", list_more: (n) => `展开其余 ${n} 条`, list_less: "收起",
    th_cov: "可用范围", th_prog: "最新里程碑",
    prog_n90: (n) => `近 90 天已录入的里程碑 ${n} 条`, prog_none: "暂无抗量子里程碑记录。",
    ss: { std: "NIST 正式标准（FIPS 204、205）", std204: "NIST 正式标准（FIPS 204）", std205: "NIST 正式标准（FIPS 205）", sel: "NIST 已选定、标准制定中（FIPS 206）", hash: "NIST 正式标准（SP 800-208）", round3: "NIST 附加签名第 3 轮候选", dropped: "NIST 第 3 轮入围方案（决赛名单），2022 年未被选用", var: "非标准参数", custom: "未经公开评估的自有构造", none: "尚无抗量子签名方案", pre2: "标准前版本（第 2 轮）", pre3: "标准前版本（第 3 轮）" },
    ss_s: { std: "NIST 标准", sel: "FIPS 206 制定中", hash: "SP 800-208", round3: "第 3 轮候选", dropped: "NIST 未入选", var: "非标准参数或标准前版本", custom: "未经公开评估的自有构造", none: "尚无抗量子签名方案" },
    scheme_other: "自研方案",
    lvl_own: (n) => `项目自己标的 ${n} 级`,
    level: (a, open) => a === "unassessed" ? "未评估" : a === "not_stated" ? "未写明参数集" : a === "no_category" ? "在用的参数集没有 NIST 类别" : `NIST 第 ${a.join("、")} 类` + (open && open.length ? ` · ${open.join("、")} 未写明参数集` : ""),
    hybrid: "混合签名",
    cov: { default: "主网默认", optin: "主网可选", contract: "仅合约钱包", validators: "仅验证节点", testnet: "仅测试网", none: "尚无" }, cov_new: { default: "默认启用", none: "还不能用抗量子签名" }, dot_key: ["名字后面的圆点：", "圆点："], dot_keys: { ok: "在出块", quiet: "在出块，代码 90 天没更新", stalled: "近期没有新区块", unknown: "暂时查不到", old: "超过 36 小时没查" },
    mig_part: "大多不用动，有一种旧地址要转", mig_old: "新地址不用动，传统地址里的币要转", mig_open: "不用换", mig: { native: "不用换（一开始就是抗量子的）", available: "能换了", testnet: "只能在测试网上换", planned: "还在计划，现在不能换", none: "还没有公开的办法", unknown: "还没有明确的办法" },
    mig_s: { native: "不用迁移", available: "可迁移", testnet: "仅测试网", planned: "计划中", none: "还没公布迁移办法", unknown: "尚不明确", noscheme: "尚无方案" },
    agility_w: { yes: "网络已经支持的签名，持币人可以直接换过去，不用等全网升级。", fork: "以后想换签名算法，要等全网升级。", unknown: "读到的资料里没有写。" },
    ss_conf: "未证实是 FIPS 204", ss_conf_some: (n) => `；其中 ${n} 未证实是 FIPS 204`, ss_conf_w: "长度和接口同 ML-DSA-65，没有证据证明是它。",
    ss_w: { std: "已经定稿，是 NIST 公布的正式标准。", sel: "NIST 选中了，正式标准还没出。", hash: "NIST 认可；一把密钥能签的次数有限。", round3: "NIST 还在评选。", dropped: "NIST 评过，没有选它。", var: "和正式标准有出入，没有外部机构评估过这组参数。", custom: "签名是项目自己设计的，设计没有外部机构评估过。", none: "" },
    agility: { yes: "已具备", fork: "需协议升级", unknown: "未说明" },
    audit: { audited: "代码审计过", partial: "部分代码审计过", none_found: "未找到审计报告", unknown: "审计情况尚不明确", na: "还没用上抗量子签名" },
    pqc: { unmerged: "不适用（只有未合并的代码）", branch: "不适用（代码只在测试分支）", merged: "不适用（代码已合并，未用于交易签名）", library: "不适用（目前只是一份代码库，网络还没用上）", demo: "不适用（只有第三方或演示代码）", private: "不适用（试验代码没有公开）", closed: "无法判断（节点代码未公开）", running: "尚未核对" },
    scope: { top: `市值前 ${D.top_n} 名`, other: "其他" }, design: { native: "原生抗量子", upgraded: "后续加入", notyet: "尚未加入" }, early_tag: "主网未上线",
    fl: { custom: "未经公开评估的自有构造", var: "非标准参数", noaudit: "未找到审计报告", projdata: "区块数据仅单一来源" }, proposed: "提案中，未部署", candidate: "候选，未部署", algo_pre: { 1: "研究中", 2: "提案中", 3: "测试网" }, algo_nd: "未部署", formerly: (n) => `原名 ${n}`, netw: { mainnet: "主网", testnet: "主网未上线" },
    scope_label: "范围", design_label: "设计", ss_label: "标准状态", cov_label: "可用范围", mig_label: "迁移路径", audit_label: "审计", agility_label: "密码敏捷性", sgn_label: "一笔转账要几种签名", sgn: { one: "一种抗量子签名", both: "传统和抗量子两种都要", pqs: "两种抗量子都要", proof: "不用签名，用证明", classical: "只用传统签名", unknown: "没查到" }, net_label2: "网络状态", view_label: "当前显示",
    more_filters: "更多筛选", more_bg: "",
    view: { use: "主网已可用（阶段 4–5）", close: "仅公共测试网", move: "近 90 天有里程碑", quiet: "12 个月无里程碑", custom: "未经公开评估的自有构造或非标准参数", claim: "仅有项目自述" },
    sort_prog: "最新里程碑：新的在前", sort_n90: "近 90 天里程碑：多的在前", sort_by: "排序",
    q5_h: "持币人关心的五件事", q5_note: "",
    q_risk_h: "要留意什么？", q_risk_r: "",
    risk: { custom: (n) => `${n} 条链的签名是自己设计的，或和标准版本不一样`, claim: (n) => `${n} 条链的关键日期或阶段只以项目自述为依据` },
    use_tip: "主网今天就接受抗量子签名的链，默认就用的和要自己开启的都算。", q_use_h: "主网已可用", q_use_r: "阶段 4–5：主网可选或默认",
    t_default: "已默认使用", t_optin: "可选使用",
    q_close_h: "仅公共测试网", q_close_r: "阶段 3，以及接下来要等什么",
    q_move_h: "近 90 天有里程碑", q_move_r: () => "附出处的里程碑，近 90 天；最近的在前",
    q_quiet_h: "12 个月无里程碑", q_quiet_r: (d) => `市值前 ${D.top_n}、阶段 0 或 1，截至 ${d} 的 12 个月内暂无里程碑记录`,
    q_show: (n) => `在表格中查看这 ${n} 条`, q_more: (n) => `另有 ${n} 条`, q_none: "目前没有。",
    dagger_key: "† 项目自己说的，本站还没有核实。",
    rng: { all: "全部 · 按年", y2: "近 2 年 · 按月", m3: "近 3 个月 · 按周" }, rng_label: "范围",
    mo_title2: "抗量子里程碑数量", mo_from: "11 月以前的是事后补的，数量会偏少，不要和 11 月以后比。", mo_note2: (n, r = "y2") => `${{ all: "按年", y2: "按月", m3: "按周" }[r]}数的是里程碑件数。一条链可以有好几件，所以不是链的条数。`,
    mo_sparse: () => "",
    wk: (d) => `${d} 当周`,
    gz_side: (n) => [`还没做到：${n} 条链自己定了目标日`, "一个图标是一个目标日，同一条链可以有几个"], gz_evh: "目标", gz_key: ["目标：上主网", "目标：更早的一步"], gz_nist: (y) => `美国标准机构 NIST：${y} 年后不许再用 P-256、Ed25519 签新的`, gz_h: "各链自己定的日子", gz_note: "都是写明的那一方自己定的，不是本站的预测；到了日子没上线，会标出来。",
    gz_all: (n) => `显示全部 ${n} 个日子`, gz_done: "已经做到", gz_sum: (n) => `没公布日子的 ${n} 条：`, gz_plan: (n) => `${n} 条没查到公布的日期`, gz_plan_p: "团队或开发者公开提过抗量子签名，没说哪天。", gz_work: (n) => `${n} 条已经动手，还没说上主网`, gz_work_p: "有研究、提案或代码，日期在各链自己那页；没说要不要上主网、哪天上。", gz_none: (n) => `${n} 条暂无公开进展`, gz_none_p: "没有找到公开的抗量子提案、代码或计划。",
    am_title: (n) => `${n} 条链在用、在试或提议哪种抗量子签名`, am_note2: (two) => two ? `${two} 条链不止一类，每类各算一次。` : "", am_fam: "签名家族", am_all: "链数", am_c01: "研究或更早", am_none: "代码、提案和路线图里都没写明", am_rest: "其他家族", am_rest_n: "NIST 名单上有", am_more: (t) => `${t} 等`, am_tot: (f, n) => `${f} · ${n} 条链`, am_cell: (n, f, st) => `${n} 条链：${f}，${st}`, am_key: "点数字看是哪些链。",
    sh_sec: "分享", v_none: "尚无", v_ns: "未说明",
    sigs_pre: { rb: "这项攻击也削弱了 Rainbow 的其他参数集，但针对 RAQ 现用参数的攻击尚未公开。", dil: "NIST 以 CRYSTALS-Dilithium 为基础制定了 ML-DSA（FIPS 204）。这个版本早于标准，与 ML-DSA 不兼容。", fal: "NIST 正以 Falcon 为基础制定 FN-DSA（FIPS 206）。这个版本早于标准，与 FN-DSA 不兼容。", sph: "NIST 以 SPHINCS+ 为基础制定了 SLH-DSA（FIPS 205）。这个版本早于标准，与 SLH-DSA 不兼容。" }, sigs_pre_sum: (n) => `现用的 ${n} 个参数集都是标准前版本，与 NIST 正式标准不兼容`,
    sigs_none_impl: "未找到可核实的抗量子签名实现。",
    nt_h: "要留意的", k_where: "哪里能用", k_which: "指哪种币", k_std: "标准和攻击", std_off: { test: "还在测试", plan: "主网还没启用" }, std_is: "NIST 标准", std_nopar: "参数没写明", std_conf: "长度同标准，没有证据表明就是 FIPS 204", std_none: "没查到公开的攻击", std_none_p: "没查到针对这几组参数的公开破解", std_none_o: "其余没查到公开的攻击", std_hit: "已有公开的攻击", tl_own: "项目自己说的", tl_own3: "发布方自己说的", tl_tech: "技术细节", sigs_more: (n) => `显示其余 ${n} 组`,
    sgn_t: { one: "一种抗量子签名就够", both: "付款能用传统和抗量子两种签名一起签", pqs: "付款能用两种抗量子签名一起签", proof: "付款用证明，不用签名", classical: "主网只用传统签名", unknown: "一笔转账要几种签名，没查到" },
    need: { every: "每笔必须", wallet: "钱包默认", choice: "可以选" }, need_c: "，另要一个传统签名", need_b: "两种都签", need_l: { choice: "标「可以选」的，自己没选就没有这层保护。", every: "「每笔必须」：这条链不接受别的签法。", wallet: "「钱包默认」：不改就是这样签，但链也接受别的。" },
    sgn_math: "这两种的数学基础相同还是不同，链页上写明。", sgn_same: (l) => `数学基础相同的：${l}。`, sgn_diff: (l) => `数学基础不同的：${l}。`,
    sgn_looked: (t) => `一笔转账要几种签名，没查到。${t}`,
    sig_heads: ["算法", "公钥 字节", "签名 字节"], sig_nob: "没写明", sig_but: (n) => `除 ${n} 外`, us_h: "有多少地址", pt_h: "哪些部位用了抗量子方案", pt: { transfer: "转账", block: "出块", contract: "合约", p2p: "节点之间的连接", privacy: "隐私" }, pt_s: { default: "主网默认", optional: "主网可选", testnet: "测试网", code: "代码里有，没启用", planned: "计划中", none: "还没换", unknown: "没查到" }, us_pct: (p, t) => (t ? `占当天全部交易的 ${p}%` : `占比 ${p}%`), us_act: (d, n) => `${d} 这一天有 ${n} 个`, us_new: (d) => `最近一个登记于 ${d}`, us_how: "怎么数的", us_alt: (n, a, b, x, y) => `${n}：${a} 有 ${x} 个，${b} 有 ${y} 个`, us_g: ["一上线就是抗量子 · 有余额的地址", "要自己换 · 换过去或登记了密钥的地址"], xc_all: (n) => `近 7 天提到它 ${n} 条`, xc_few: (n, q) => `近 7 天：提到它 ${n} 条，谈到量子 ${q} 条`, xc_k_n: (a, b) => `${a} 至 ${b} 的帖数`, xc_rank: (n) => `第 ${n}`, xc_k_r: (n) => `${n} 条链里`, xc_k_s: (m) => `提到它的帖里谈量子的${m != null ? `；居中的链是 ${m}%` : ""}`, xc_bar: (n) => `${n} 条帖`, xc_rng: "时间范围", xc_rn: (k, d) => (k ? `${k} 天` : `${d} 起`), xc_from: (d) => `${d} 起统计`, xc_sum: (n, a, b) => `${a} 至 ${b}，一共 ${n} 条`, xc_gap: "这天没数", xc_day: () => "每天一根", xc_wk: "每周一根", xc_of: (c) => `X 上所有人谈${zhPad(c)}和量子的帖数`, xc_alt: (n, a, b, m, d) => `X 上每天谈${zhPad(n)}和量子的帖数，${a} 至 ${b}；最多的一天是 ${d}，${m} 条`, pv_g: { step: "走到哪一步", sig: "用什么签名", next: "计划和日期", news: "最近发生了什么", use: "持币人能做什么", base: "基本情况", rest: "其他出处" }, sigs_h: "签名算法明细", sigs_ds: "日期出处", sigs_prop: "提出", sigs_sofar: "目前", sigs_when: "排期", sigs_date_when: "日期或排期", sigs_cols: ["算法", "参数集", "角色", "起用", "已公开的攻击", "出处"], sigs_notsig: "不是签名算法", sigs_tip_mv: "第一个数是域的大小，后面是变量个数。", sigs_tip_and: "一笔交易同时带两个签名，两个都通过才有效。", sigs_tip_hy: "一笔交易同时带多个签名，全部通过才有效。", sigs_combo: { classical_pq: "传统和抗量子两种都要", pq_pq: "两种抗量子都要", classical_pq_pq: "传统的和两种抗量子的都要", math: (same) => same ? "（数学基础相同）" : "（数学基础不同）", un: "组合（验证方式未确认）" }, sigs_tag: { genesis: "创世", fork: "网络升级" }, src_w: "出处", sigs_src: { code: "代码", paper: "论文", doc: "文档" },
    sigs_code: "节点代码仍接受", sigs_conf: "没有证据表明就是 FIPS 204", sigs_std: { conf: "长度同标准参数，没做一致性测试", true: "标准参数", spec: "方案公布的参数", false: "非标准参数", pre: "标准前版本", r2: "NIST 第 2 轮参数" }, sigs_role: { dedicated_testnet: "专用测试网", scheduled: "已排期，还没启用", default: "新密钥默认", selectable: "可选用", legacy: "仍被接受", testnet: "测试网", proposed: "已提出，未启用", candidate: "候选，未启用", experimental: "实验版本，未启用", validators: "仅验证者", verify: "只能验证，账户不能用它签" }, sigs_none: "没查到公开的攻击", sigs_at: { unchecked: "没核实", weakened: "有公开攻击，没有实际攻破" },
    d_algo_h: "算法", d_cov_h: "可用范围", d_prog_h: "最近发生了什么", d_ev_h: "出处", ev_n: (n) => `${n} 条`, lk_h: "这些地方都没有项目方的抗量子计划", d_bg_h: "基本情况", tb_x: (n) => `${n}：细节`, tb_n: (n) => `分 ${n} 种`, intro_label: "项目介绍", maint_k: "维护",
    d_bg_note: "",
    k_status: "标准状态", k_level: "NIST 安全类别", k_sizes: "参考大小", k_ag: "密码敏捷性", k_family: "签名类别", k_detail: "算法细节", k_audit_short: "公开审计",
    k_new: "新账户", k_pq: "抗量子签名", k_mig: "已有的币怎么换", k_expo: "公钥已暴露的币", k_n90: "近 90 天已录入的里程碑", k_latest: "最新里程碑", k_mcap: "市值排名",
    yes: "是", no: "否", size_row: (n, pk, sig) => `${n}：公钥 ${pk.toLocaleString("en-US")} 字节 · 签名 ${sig.toLocaleString("en-US")} 字节`,
    size_ref: (r) => `${r} 的参考编码大小；各链自己的编码可能不同。`,
    expo_none: "暂无已发表的数据", expo_how: "只引用已发表的研究，不自行估算。", expo_native: "不适用：从第一个区块起就抗量子", expo_nosig: "不适用：这条链从来不用签名",
    commits2: (n) => `90 天内 ${n.toLocaleString("en-US")} 次提交`,
    code_off_gh: (h) => `代码托管在 ${h}，不在 GitHub，没有统计提交次数。`, mirror: "官方镜像",
    commits_tip: (repo, br, q) => `代码库：github.com/${repo}${br ? `，${br} 分支` : ""}。核查日之前 90 天该分支上的每次提交，不论改了什么；机器人账户（用户名以 [bot] 结尾）的提交不计。查询时间 ${q}。`,
    bg_tag: "背景",
    since_dagger: "日期来自项目自述",
  },
};

/* One sentence for every label on the page. */
/* what people with a public identity say on X about a chain's quantum plans */
Object.assign(UI.en, {
  xt_h: "Posts by the team and researchers", xt_tag: "Project statements", xt_note: "What they say themselves. It does not mean it is live.", xt_empty: "No posts recorded.", xt_post: "Post",
  xt_type: { plan: "On plans", proposal: "On a proposal", release: "On a release", research: "On research", statement: "Statement" },
  /* the home card and the x/ page: every number is counted at build time from data/chains.json */
  kpi_x: (c, d) => [`posts on X from project accounts and core figures, last ${d} days, `, "about their chain's quantum plans", `; ${c} chains`],
  kpi_x_go: "Posts by teams and researchers", kpi_x_note: "",
  kpi_date_line: (d) => `Last checked ${d} · network data daily, X posts twice a week, sources at least every 45 days`,
  x_lede: "Posts by project accounts and core figures, each opened and checked. Claims only: a project's own roadmap can support stage 1, and no post more than that.",
  x_s: ["chains", "accounts", "original posts", "in the last 30 days"], x_s_h: (n) => `In the last ${n} days`,
  x_fact: ["chains with posts, last 90 days", "of them live on mainnet", "of them not yet", "of the top 200 that need an upgrade have posts"],
  x_stage_short: ["nothing public", "research", "proposal", "testnet"],
  x_roles_h: "Who wrote these posts", x_k: (d) => ["posts in all", `in the last ${d} days`, "in the last 30 days"], x_k_sub: (a, ch) => `${a} accounts\u00a0· ${ch} chains`, x_k_share: (p) => `${p}% of all posts`, x_k_share2: (p, a, ch) => `${p}% of all posts\u00a0· ${a} accounts\u00a0· ${ch} chains`, x_clab: "Chain", x_call: "All chains", pk_ph: "Type to search", pk_none: (q) => `Nothing found for “${q}”`, pk_n: (n) => `${n} ${n === 1 ? "option" : "options"}`, pk_clear: (l) => `Clear ${l}`, x_more: (n) => `Show more (${n})`, x_s_sub: (a, c, m) => `from ${a} accounts on ${c} chains; ${m} of them in the last 30 days.`,
  x_all: "All", x_count: (n) => `${n} ${n === 1 ? "post" : "posts"}`, x_filter: "Type of post",
  x_list_h: (d) => `Every post since ${d.replace(/ /g, "\u00a0")}, newest first`, x_jump: "Jump to month", um_nav: "By month", um_h: (m) => `Post-quantum updates, ${m}`, um_d: (m, n) => `Every post-quantum update recorded in ${m}, newest first: what projects did and what they posted on X, each with its source. ${n} ${n === 1 ? "entry" : "entries"}.`, um_days: "Jump to a day (small figure: entries)", x_mlab: "Month", x_more_n: (n) => `+${n} more`, x_less: "Show fewer", x_fs_done: (n) => `Show ${n} ${n === 1 ? "post" : "posts"}`, x_mall: "All months", x_mo: (m, n) => `${m} (${n})`, x_month: (y, m) => `${MONTHS_EN[m - 1]} ${y}`, x_month_s: (y, m) => `${MON[m - 1]} ${y}`, x_month_o: (y, m, n) => `${MON[m - 1]} ${y} (${n})`,
  /* who is speaking: a post whose speaker has not been sorted yet shows no label */
  x_role: { official: "Official", founder_core: "Founder or core developer", proposal_author: "Proposal author", researcher: "Researcher", kol: "Commentator", community: "Community contributor" },
  /* a project with no company or foundation and no named developer on X */
  cons_other: "Other / L2",
  x_rule: "We include only official accounts and people with a public identity and a stated role around the chain. Ordinary users are not named, and questions from holders are not published.",
  news_h: "Post-quantum news", news_all: "All updates",
  x_says: { official: "Project says", founder_core: "Core figure says", proposal_author: "Proposal author says", researcher: "Researcher says", kol: "Commentator says", community: "Contributor says" },
  x_rule_link: "How we collect posts on X", x_h1: "Updates: posts on X",
  upd_lede: "Each chain’s progress and what projects say on X, dated and sourced.", upd_how: "How this page counts",
  upd_tabs: "Which updates to show", upd_all: "All", upd_prog: "Progress", upd_x: "Posts on X", upd_post: "Post", upd_ck: "Latest step on this chain", upd_none: "No step on record for this chain yet", upd_now: "Now:", upd_con: "Contracts can verify these signatures, but holders can’t use them to authorize transfers yet.", upd_con_t: "Contracts on the testnet can verify these signatures, but holders can’t use them to authorize transfers yet.", upd_con_a: "Contract accounts can use these signatures; ordinary accounts cannot yet",
  upd_more: (n, from) => from ? `Show all ${n} updates since ${from}` : `Show all ${n} updates`,
  um_nd: (m) => `${m}, exact day not published`, upd_note: (x) => `Updates since ${fmtDate(D.since)}. Older progress is on each chain’s page, older posts under ${x}. Progress also lists plans, drafts and outside contributors’ code: the project’s own roadmap can support stage 1 at most, the rest do not change a chain’s stage. “Latest step on this chain” is its newest entry on record: code, a proposal, a testnet or mainnet, or its plan when there is nothing more. It is not a check of the post above it. “Now” is the chain’s stage today, not the result of that entry.`,
});
Object.assign(UI.zh, {
  xt_h: "项目方和研究者的帖子", xt_tag: "项目方说法", xt_note: "他们自己说的，不等于已经做到。", xt_empty: "暂无收录的帖子。", xt_post: "原帖",
  xt_type: { plan: "讲计划", proposal: "讲提案", release: "讲发布", research: "讲研究", statement: "表态" },
  kpi_x: (c, d) => [`条 X 帖子：近 ${d} 天项目方账号和核心人物`, "谈抗量子计划", `，${c} 条链`],
  kpi_x_go: "看项目方和研究者的发言", kpi_x_note: "",
  kpi_date_line: (d) => `最近核对 ${d} · 网络数据每天更新，X 帖数每周两次，出处最长 45 天重核一遍`,
  x_lede: "项目方账号和核心人物的帖子，逐条打开核对。只算说法：项目自己发布的路线图最多支撑阶段 1，其余不影响阶段。",
  x_s: ["条链", "个账号", "条原帖", "近 30 天"], x_s_h: (n) => `近 ${n} 天`,
  x_fact: ["条链近 90 天有人发言", "条主网已能用", "条主网还没有", "市值前 200、要升级的链里有发言的"],
  x_stage_short: ["暂无公开进展", "研究", "提案", "测试网"],
  x_roles_h: "这些帖子是谁发的", x_k: (d) => ["条帖子（全部）", `条（近 ${d} 天）`, "条（近 30 天）"], x_k_sub: (a, ch) => `${a} 个账号\u00a0· ${ch} 条链`, x_k_share: (p) => `占总数 ${p}%`, x_k_share2: (p, a, ch) => `占总数 ${p}%\u00a0· ${a} 个账号\u00a0· ${ch} 条链`, x_clab: "链", x_call: "全部链", pk_ph: "输入搜索", pk_none: (q) => `没有找到「${q}」`, pk_n: (n) => `${n} 个选项`, pk_clear: (l) => `清除${l}`, x_more: (n) => `再显示 ${n} 条`, x_s_sub: (a, c, m) => `来自 ${c} 条链的 ${a} 个账号，其中近 30 天 ${m} 条。`,
  x_all: "全部", x_count: (n) => `${n} 条`, x_filter: "帖子类型",
  x_list_h: (d) => `${d} 以来的全部帖子，新的在上`, x_jump: "按月跳转", um_nav: "按月查看", um_h: (m) => `${m}的抗量子动态`, um_d: (m, n) => `${m}记下的抗量子动态，按天从新到旧排列：项目做了什么、在 X 上说了什么，每条都附出处链接，共 ${n} 条。`, um_days: "跳到哪一天（小字是条数）", x_mlab: "月份", x_more_n: (n) => `另有 ${n} 个`, x_less: "收起", x_fs_done: (n) => `看这 ${n} 条`, x_mall: "全部月份", x_mo: (m, n) => `${m}（${n}）`, x_month: (y, m) => `${y} 年 ${m} 月`, x_month_s: (y, m) => `${y} 年 ${m} 月`, x_month_o: (y, m, n) => `${y} 年 ${m} 月（${n}）`,
  x_role: { official: "官方", founder_core: "创始人或核心开发者", proposal_author: "提案作者", researcher: "研究者", kol: "评论者", community: "社区贡献者" },
  cons_other: "其他 / 二层",
  x_rule: "只收官方号，以及有公开身份、和这条链关系明确的人。普通用户不写名字，持币人的追问不上网站。",
  news_h: "抗量子快讯", news_all: "全部动态",
  x_says: { official: "官方说", founder_core: "核心人物说", proposal_author: "提案作者说", researcher: "研究者说", kol: "评论者说", community: "社区贡献者说" },
  x_rule_link: "X 上的发言怎么收录", x_h1: "动态：X 上的发言",
  upd_lede: "各条链的进展和项目方在 X 上的发言，附日期和出处。", upd_how: "这一页怎么数",
  upd_tabs: "看哪一类动态", upd_all: "全部", upd_prog: "项目进展", upd_x: "X 上的发言", upd_post: "发言", upd_ck: "这条链最近一步", upd_none: "这条链还没有进展记录", upd_now: "现在：", upd_con: "合约能验证，持币人还不能用它转账", upd_con_t: "测试网的合约能验证，持币人还不能用它转账", upd_con_a: "合约账户能用，普通账户还不能",
  upd_more: (n, from) => from ? `显示 ${from} 以来的全部 ${n} 条` : `显示全部 ${n} 条`,
  um_nd: (m) => `${m}，没有公布哪一天`, upd_note: (x) => `动态的起始日期：${D.since}。更早的进展在各条链的页面，更早的发言在「${x}」。「项目进展」也列出计划、草案和外部贡献者的代码：项目自己发布的路线图最多支撑阶段 1，其余不改变阶段。「这条链最近一步」取它有出处的最新一条：代码、提案、测试网或主网；只有计划的，写计划。它不是在核对上面那句发言。「现在」是这条链今天的阶段，不是那条动态的结论。`,
});
/* the algorithm map: NIST families and statuses */
Object.assign(UI.en, {
  nfam: { lattice: "Lattice-based", hash: "Hash-based", multivariate: "Multivariate", code: "Code-based", isogeny: "Isogeny-based", mpcith: "MPC-in-the-Head", symmetric: "Symmetric-based", notsig: "Proof instead of a signature", none: "Not chosen yet" },
  nist: { fips: "NIST standard (FIPS 204, 205)", draft: "NIST-selected, standard in development (FIPS 206)", sp800208: "NIST standard (SP 800-208)", round3: "Round 3 candidate, NIST additional signatures", dropped: "NIST round 3 finalist, not selected (2022)", broken: "Publicly broken at every parameter set", notnist: "Not submitted to NIST" },
  nist_var: "variant · not evaluated by NIST", nist_h: "NIST status on the algorithm map", nist_p: "The map groups schemes by NIST\u2019s mathematical families and colors them by where each stands at NIST. A variant keeps the color of the scheme it varies and gets a dashed outline.", nist_cols: ["Status", "What it means", "NIST record"], nist_var_k: "Dashed: variant · no outside review", nist_own: "custom scheme",
  nist_rainbow: "NIST judged all submitted parameter sets below their security targets, and the Rainbow-I (SL1) parameters can be practically broken; no source says the scheme fails at every parameter set. Each chain's parameters are on its chain page", nist_wots: "a part of XMSS and SLH-DSA, not a NIST standard on its own",
  nist_snova: "SNOVA: in a key-recovery attack published on 2026-09-22 (Beullens and Hess, ePrint 2026/2154), six alternative parameter sets fall short of their claimed security, and private keys were actually recovered for four of them; the recommended parameters are not affected.",
  nist_next: "NIST status as of 2026-12-02. FIPS 206 (Falcon-based) is still in development.",
  /* the home filters (12-18): signature family in NIST's families; standard status on NIST's track, worded as the map */
  sfam: { lattice: "Lattice-based", hash: "Hash-based", multivariate: "Multivariate", code: "Code-based", isogeny: "Isogeny-based", mpcith: "MPC-in-the-Head", symmetric: "Symmetric-based", notsig: "Proof instead of a signature", own: "Own design, not published", none: "Not chosen yet" },
  f_multi: "A chain can be in more than one", empty_w: (n) => `No rated chain matches; ${n} pending listing below`, ssf_var: "Variant or non-standard parameters · no outside review", ssf_var_s: "Variant or non-standard", f_nw: "also pending listing", shown_w: (n) => `${n} pending listing`,
});
Object.assign(UI.zh, {
  nfam: { lattice: "格密码", hash: "哈希", multivariate: "多变量", code: "编码", isogeny: "同源", mpcith: "MPC-in-the-Head", symmetric: "对称", notsig: "用证明代替签名", none: "还没选定" },
  nist: { fips: "NIST 正式标准（FIPS 204、205）", draft: "NIST 已选定、标准制定中（FIPS 206）", sp800208: "NIST 正式标准（SP 800-208）", round3: "NIST 附加签名第 3 轮候选", dropped: "NIST 第 3 轮入围方案（决赛名单），2022 年未被选用", broken: "任何参数下都已被公开攻破", notnist: "没有提交 NIST" },
  nist_var: "非标准参数", nist_h: "算法版图上的 NIST 状态", nist_p: "版图按 NIST 的数学家族给方案分行，按各自在 NIST 的进度上色。变体沿用所变方案的颜色，加虚线框。", nist_cols: ["状态", "含义", "NIST 记录"], nist_var_k: "虚线框：非标准参数或标准前版本", nist_own: "自研方案",
  nist_rainbow: "NIST 判定全部提交参数集都低于目标强度，其中 Rainbow-I（SL1）参数可被实际攻破；没有来源说这个方案在任何参数下都被攻破。各链现用的参数见链详情页", nist_wots: "是 XMSS 和 SLH-DSA 的组成部分，单独使用不是 NIST 标准",
  nist_snova: "SNOVA：2026-09-22 公布的密钥恢复攻击（Beullens 和 Hess，ePrint 2026/2154）中，6 组备选参数的强度低于声称值，其中 4 组已实际恢复私钥；推荐参数不受影响。",
  nist_next: "NIST 状态截至 2026-12-02；FIPS 206（基于 Falcon）仍在制定中。",
  sfam: { lattice: "格密码", hash: "哈希签名", multivariate: "多变量", code: "编码密码", isogeny: "同源密码", mpcith: "MPC-in-the-Head", symmetric: "基于对称密码的签名", notsig: "用证明代替签名", own: "自研方案", none: "还没选定" },
  f_multi: "一条链可以占几项", empty_w: (n) => `没有已评级的链符合；下方待收录名单有 ${n} 条`, ssf_var: "变体或非标准参数 · 未经外部评估", ssf_var_s: "变体或非标参数", f_nw: "待收录名单里另有", shown_w: (n) => `待收录名单 ${n} 条`,
});
/* data page, embeds and license: strings kept together so both languages stay in step */
Object.assign(UI.en, {
  dp_h: "Data, API and embeds",
  dp_lede: "Free, commercial use included, credit required. No key, no sign-up.",
  dp_not_l: "Not allowed", dp_not: "dropping the credit, presenting our stages as your rating, implying we endorse a project.",
  dp_ai_h: "Give it to your AI", dp_ai_p: "Copy a ready prompt: your AI reads llms.txt and calls the files.", dp_ai_b: "Copy the prompt",
  dp_prompt: (llms, oas, f) => `Read ${llms} and answer from it. For code, call ${f} (replace {id} with a chain id, for example bitcoin; spec: ${oas}). Credit: Post-Quantum Blockchains, github.com/Balance0014/post-quantum-blockchains.`,
  dp_dl_h: "Download", dp_dl_p: (n, w) => `The CSV has ${n + w} rows, one per chain: ${n} listed and ${w} pending listing, marked as such.`, dp_dl_more: "All files",
  dp_code_h: "Call it from code", dp_code_p: "One chain, one line.",
  dp_cr_h: "Credit", dp_cr_p: "Credit is the only condition. Put this line where the data is shown:", dp_cr_ask: "We also ask you to show the check date and keep your copy up to date: a request, not a condition.",
  dp_credit_line: (site, d) => `Data: Post-Quantum Blockchains (${site}) · github.com/Balance0014/post-quantum-blockchains · by @balance0014 (x.com/balance0014), data as of ${d}`,
  dp_cite_h: "Cite in a paper", dp_ref_h: "Reference: files, API, fields, checksum, license", emb_fmt: "Format",
  dp_sums: "SHA-256 of every file: data/SHA256SUMS. Check with \"sha256sum -c SHA256SUMS\" (macOS: \"shasum -a 256 -c\").",
  data_ai: "For AI: llms.txt", dp_toc: [["license", "Credit"], ["embed", "Embed"], ["reference", "Reference"]],
  api_h: "API", api_p: "Plain JSON on GitHub Pages: no key, open to any website (CORS). Fields are only added, never renamed or removed.",
  api_cols: ["Request", "Returns"],
  api_help: "Stuck on an endpoint, a field, a badge or a card? Open an integration help issue.",
  api_rows: [["data/chains/index.json", "Every chain in one short list: `id`, `name`, `zh_name`, `ticker`, `stage`, `category`, `group`, `market_cap_rank`, `last_reviewed` and the links to its own file and page"], ["data/chains/{id}.json", [{ t: "One chain" }, { n: "What it signs with, and since when", t: "stage, algorithm and standard status per scheme, coverage, mainnet start date, migration" }, { n: "Evidence", t: "the sentence its stage rests on, with the source; audit" }, { n: "To cite and reuse", t: "page, badge and card links, credit and license" }]], ["data/chains.json", "The full dataset as we maintain it, with milestones and sources"], ["data/chains.csv", "One row per chain, for spreadsheets"], ["data/network.json", "What our daily on-chain check read for each chain, with the time"], ["llms.txt", "A plain-text summary for AI assistants"], ["data/openapi.json", "OpenAPI 3.1 description of every endpoint above, for code generators and AI agents"], ["data/schema/chain-v1.json", "JSON Schema of `data/chains/{id}.json`; every build is checked against it"], ["data/SHA256SUMS", "SHA-256 of every file under `data/`, to check a download"]],
  api_ex: "Example", api_freq: [["Network data", "daily"], ["Addresses", "daily or weekly"], ["Posts on X", "twice a week"], ["Sources", "at most every 45 days"]],
  fields_h: "Fields of data/chains/{id}.json", fields_cols: ["Field", "Meaning"],
  proj_old: "(old snapshot, 2026-10-23, kept for older tools)",
  csv_h: "Columns of data/chains.csv", csv_p: "One row per chain, by market-cap rank, including the chains pending listing (see the listing column). The chains.json you download here says the same in `listing.status`; the copy in the GitHub repository is our working record and says `watch` for a few more chains, so do not filter with that one. Columns are only added at the end.",
  no_rec: "No record", ea_h: ["Proposal", "Code", "Target date"], tag_none: "None yet", tag_more: (n) => `and ${n} more`, tag_role: { default: "default", selectable: "opt-in", validators: "validators", planned: "planned", evaluating: "evaluating", experimented: "tested", testnet: "testnet", contracts: "testnet contracts", dedicated_testnet: "dedicated testnet", proposed_informally: "under discussion", not_chosen: "Not chosen yet", follows_other: "Will follow Bitcoin" },
  role_not_live: { proposed: "proposed", candidate: "candidate", testnet: "testnet only", dedicated_testnet: "Dedicated test network", scheduled: "Scheduled, not active yet", experimental: "experimental", verify: "verification only", legacy: "legacy", trial: "trial only" },
  csv_rows: [["id, name, ticker", "The chain's id (as in the page URL and the API), its name and its ticker"], ["group", "Old grouping, kept for existing users: `top`, `optin`, `native` or `early`; use `category`"], ["kind", "`upgrading` (launched with classical signatures) or `native` (designed post-quantum), as recorded in chains.json"], ["market_cap_rank", "CoinGecko market-cap rank within the top {{top_n}}, else empty"], ["stage, stage_name", "Stage 0 to 5 and its English name; see the method page"], ["algorithm", "The post-quantum signature scheme in plain words, or `None yet`"], ["default_signature", "`post-quantum` for stage 5 chains, `proof` where a proof takes the place of the signature, else `classical`"], ["standard_status", "Each scheme with its status, `scheme=status` separated by `; `: `nist_standard`, `nist_selected`, `stateful_hash_based`, `nist_round3_candidate`, `nist_not_selected`, `variant_not_reviewed` (a variant, or a published scheme with non-standard parameters), `own_construction` (the scheme is then `own`: the project's own design); `none` when there is no scheme"], ["security_level", "NIST strength level 1 to 5 of the parameter sets in use (`1 / 3 / 5` for several), `no_category` when none of the sets has one, `not_stated`, `unassessed`, or `not_applicable` below stage 3"], ["publicly_broken_parameters", "`yes` when a parameter set the chain used has a published practical break, else empty"], ["coverage", "How the chain offers post-quantum signatures: `default` (new accounts get them), `optin` (by choice), `contract` (in contract wallets only), `testnet` (a testnet only) or `none`"], ["migration, migration_source", "How existing coins move (`native`, `available`, `planned`, `testnet`, `unknown`, or empty) and the source"], ["audit, audit_source", "Outside audit of the post-quantum code: `partial`, `none_found`, `unknown` when we could not settle it, or empty when not applicable, and the source"], ["pq_progress_90d, latest_pq_progress", "Steps forward only (no comments, target dates or ordinary releases): how many with a primary source fall in the last 90 days, and the date of the newest one with any source. For the date the site shows, use `latest_milestone`"], ["network_status", "From the daily network check: `ok` (making blocks), `quiet` (making blocks, but no commits to the main repository in 90 days), `stalled` (two sources both show no recent block) or `unknown` (could not check)"], ["pq_mainnet_since, pq_mainnet_since_basis, pq_mainnet_since_source", "The day post-quantum signatures were first usable on the current mainnet (it does not change when they later become the default), what that day is (`genesis`, `activation`, `relaunch`, `deployment`) and the source; empty when not yet"], ["stage_basis, stage_source", "The sentence the stage rests on, and its primary source"], ["last_reviewed", "When this chain was last reviewed against its sources"], ["page", "The chain's page on this site"], ["category", "`needs_upgrade`, `native` or `pre_mainnet`; see the fields above"], ["credit", "The credit line to show when you reuse the row"], ["data_version, data_checked", "The data version and the date the data was checked"], ["listing", "`listed` (counted on the site) or `watch` (pending listing: in the file, not counted anywhere on the site); keep `listed` to match the site's numbers"], ["signature_sets", "Each parameter set the chain uses or tests: `parameters | standard or not | NIST status | role | date of a published break, or none_found, unchecked, or weakened (an attack is published, not a practical break)`; sets are separated by ` ; `"], ["x_posts_7d, x_posts_prev_7d", "Posts on X that name the chain in the 7 days to `x_window_end`, and in the 7 days before. Empty when any of the 7 days is missing (the chain's page then shows the 5 or 6 days it has); 0 means none were found. Counting began on 16 December 2026, so the earlier week is empty until the counts reach 29 December (later for chains added since)"], ["x_quantum_7d, x_quantum_prev_7d", "How many of those posts also mention quantum, for the same two weeks"], ["x_window_end", "The last day of the counted week"], ["latest_milestone", "The date in the site's Latest milestone column: the newest dated entry in the chain's timeline, whether or not it is a step forward; our own checks are left out. For a chain built post-quantum, the newest entry about its post-quantum work"], ["signatures_per_payment", "How many signatures one payment needs, by place: `default`, `mainnet`, `selectable`, `testnet`, then `one`, `classical_pq` (both must verify), `pq_pq`, `classical_pq_pq`, `proof`, `classical`, `unknown` or `none`"]],
  fields_rows: [["stage, stage_name", "0 to 5, see the method page; the name in English and Chinese"], ["category", "`needs_upgrade` (mainnet launched with classical signatures), `native` (post-quantum by default since genesis) or `pre_mainnet` (testnet or devnet only); see the method page"], ["group", "Old field, kept for existing users; use `category`. `top`, `optin`, `native` or `early`"], ["market_cap_rank", "Rank by market cap on CoinGecko when it is in the top {{top_n}}, else `null`. The same number is `mcap_rank` in chains.json and `market_cap_rank` in chains.csv; all three come from one list, and the build stops if they differ"], ["signature_sets", "Optional: one object per signature configuration with `scheme`, `family`, `params` (plain text, e.g. `Rainbow(16,72,8,48)`), `param_std` (true: a parameter set NIST published; false: non-standard parameters), `track` (a status key), `role` (`default`, `selectable`, `legacy`, `scheduled`, `testnet`, `dedicated_testnet`, `experimental`, `proposed`, `validators` (block signing only) or `verify` (contracts can check it)), `since`, `break` (date, source and note of a published break of that exact parameter set, empty = none found) and `source`. In `chains.csv` it is the column `signature_sets`: `params | standard_parameters or non_standard_parameters | NIST status | role | break date, none_found, unchecked or weakened`, rows joined by ` ; `"], ["signatures_per_payment", "How many signatures one payment needs: a list of `where` (`default`, `mainnet`, `selectable`, `testnet`) and `kinds` (`one`, `classical_pq`, `pq_pq`, `classical_pq_pq`, `proof`, `classical`, `unknown`, `none`). In `chains.csv` it is the last column. The signatures and the code that checks them are in `signature_sets`, under `signed_by`"], ["schemes", "Each signature scheme with its status: `std` (NIST standard), `sel` (NIST-selected, standard in development), `hash` (stateful hash-based, NIST SP 800-208), `round3` (round 3 candidate, NIST additional signatures), `dropped` (not selected by NIST), `var` (variant or non-standard parameters · no outside review), `custom` (own design), `none`"], ["coverage", "How the chain offers post-quantum signatures: `default` (new accounts get them), `optin` (by choice), `contract` (in contract wallets only), `testnet` (a testnet only) or `none`"], ["migration, audit", "How existing coins move; whether the post-quantum code has an outside audit"], ["post_quantum_mainnet_since", "The day the current mainnet first offered post-quantum signatures, or `null`"], ["basis, basis_source", "The sentence the stage rests on, and its primary source"], ["last_reviewed, data_checked", "When this chain was last reviewed against its sources; when the network data was read"], ["page, badge, card", "Links in English and Chinese"], ["attribution, license", "The credit to show and the terms"]],
  emb_h: "Embed a live badge or card", emb_p: "Pick a chain and a format; each snippet carries the credit.",
  emb_chain: "Chain", emb_lang: "Language", emb_short: "Short badge", emb_short_md: "Markdown short badge (README)", emb_short_html: "HTML short badge", emb_badge: "Badge", emb_card: "Card", emb_md: "Markdown badge (README)", emb_html: "HTML badge", emb_cardc: "HTML card with credit",
  emb_btn: "Embed this stage",
  nums_h: "How the home page numbers are counted",
  kpi_def_top: (n, d, big) => `The ${n} chains in the CoinGecko top ${D.top_n} that need upgrading (${d}): coins that run their own network and whose mainnet launched with classical signatures. Counted: stage 4 or 5, where a holder can sign with a post-quantum scheme on mainnet, by default or by opting in.${big ? " " + big : ""}`,
  kpi_def_nat: (m) => `Post-quantum native chains: the ${m} chains whose current mainnet has used post-quantum signatures by default since its genesis. They’re counted separately from chains that need upgrading, whatever their market cap.`,
  kpi_def_use: (all, top, use, def, opt) => `All ${all} chains listed: the ${top} chains in the CoinGecko top ${D.top_n} that need upgrading, plus ${all - top} chains built or upgraded for post-quantum signatures. ${use} already offer it on mainnet, as an option or by default (${def} by default for new accounts, ${opt} opt-in).`,
  kpi_def_x: (d, days) => `Posts on X about a chain's post-quantum work, from its official accounts or people with a public identity and a stated role around it, in the ${days} days to ${d}. We open every original post. Claims only: a project's own roadmap can support stage 1, and no post more than that.`,
  lic_icons: "Chain icons belong to their projects; each source is in data/icons.json. No clear source, no icon.",
  charts_h: "Charts",
  emb_page_h: "Embed this chain", emb_page_p: "", emb_more: "More embeds and the license",
  lic_h: "License", lic_p: ["Quote it, embed it, build on the data with credit.", "Don't use the code to run a competing site.", "Data, charts, text: CC BY 4.0 from version 0.6.0.", "Code: PolyForm Shield 1.0.0 from version 0.7.54, MIT before."],
  lic_list: ["Show the credit line where the data is shown, or use the badge or card. Not only in a footer.", "Optional: tell us about your use in a “Used by” issue, and we list it in the README."],
  lic_ask: "Ask in a GitHub issue", lic_credit: "Credit to show", lic_other: "Questions? Ask in a GitHub issue. Version 0.5.x was CC BY-NC 4.0 with two additional permissions, and copies of 0.5.x stay under those terms; copies of 0.5.0 and earlier may keep the credit they were published with. Versions up to 0.4.0 are CC BY 4.0.", lic_reg: "Tell us you use it", lic_full: "Full license",
  credit: "Data: Post-Quantum Blockchains · github.com/Balance0014/post-quantum-blockchains · by @balance0014 (x.com/balance0014)",
});
Object.assign(UI.zh, {
  dp_h: "数据、接口和嵌入",
  dp_lede: "免费，商用也可以，只需署名。不用密钥，不用注册。",
  dp_not_l: "不能做的", dp_not: "去掉署名转发；把我们的阶段说成你的评级；暗示我们为项目背书。",
  dp_ai_h: "交给你的 AI", dp_ai_p: "复制一段现成的提示：AI 读 llms.txt，再去调用数据文件。", dp_ai_b: "复制提示",
  dp_prompt: (llms, oas, f) => `请读 ${llms} 并据此回答。写代码时调用 ${f}（把 {id} 换成链的 id，例如 bitcoin；接口说明：${oas}）。署名：抗量子区块链进度表，github.com/Balance0014/post-quantum-blockchains。`,
  dp_dl_h: "下载", dp_dl_p: (n, w) => `CSV 共 ${n + w} 行：已收录 ${n} 条链，待收录 ${w} 条（有标注）。`, dp_dl_more: "全部文件",
  dp_code_h: "用代码调用", dp_code_p: "一条链，一行命令。",
  dp_cr_h: "署名", dp_cr_p: "署名是唯一的条件。在用到数据的地方放上这一行：", dp_cr_ask: "也请标出核对日期并及时更新副本：这是请求，不是条件。",
  dp_credit_line: (site, d) => `出处：抗量子区块链进度表（${site}）· github.com/Balance0014/post-quantum-blockchains · 作者 @balance0014（x.com/balance0014），数据截至\u00a0${d}`,
  dp_cite_h: "论文里引用", dp_ref_h: "参考：文件、接口、字段、校验、授权", emb_fmt: "格式",
  dp_sums: "每个文件的 SHA-256 在 data/SHA256SUMS；用「sha256sum -c SHA256SUMS」核对（macOS：「shasum -a 256 -c」）。",
  data_ai: "给 AI 用：llms.txt", dp_toc: [["license", "署名"], ["embed", "嵌入"], ["reference", "参考"]],
  api_h: "接口", api_p: "GitHub Pages 上的纯 JSON：不用密钥，任何网站都能读取（允许跨域）。字段只增加，不改名、不删除。",
  api_cols: ["请求", "返回内容"],
  api_help: "接口、字段、徽章或卡片接不上？开一个「接入求助」issue。",
  api_rows: [["data/chains/index.json", "全部链的简表：`id`、`name`、`zh_name`、`ticker`、`stage`、`category`、`group`、`market_cap_rank`、`last_reviewed`，以及单条文件和页面的链接"], ["data/chains/{id}.json", [{ t: "单条链" }, { n: "用什么和哪天上线", t: "阶段、算法和每个方案的标准状态、可用范围、抗量子首次可用日期、迁移" }, { n: "证据", t: "阶段依据和出处、审计" }, { n: "引用和复用", t: "页面、徽章和卡片链接、署名和许可" }]], ["data/chains.json", "我们维护的完整数据集，含里程碑和出处"], ["data/chains.csv", "每条链一行，可用表格软件打开"], ["data/network.json", "每天链上核对为每条链读到的内容，附读取时间"], ["llms.txt", "给 AI 助手的纯文本摘要"], ["data/openapi.json", "上面所有地址的 OpenAPI 3.1 描述，供代码生成工具和 AI 智能体读取"], ["data/schema/chain-v1.json", "`data/chains/{id}.json` 的 JSON Schema，每次生成都按它校验"], ["data/SHA256SUMS", "`data/` 下每个文件的 SHA-256，用来核对下载的文件"]],
  api_ex: "示例", api_freq: [["网络", "每天"], ["地址数", "每天或每周"], ["X 帖数", "每周两次"], ["出处", "最长 45 天"]],
  fields_h: "data/chains/{id}.json 的字段", fields_cols: ["字段", "含义"],
  proj_old: "（旧快照，2026-10-23，留给旧工具读）",
  csv_h: "data/chains.csv 的列", csv_p: "每条链一行，按市值排名，待收录的链也在其中（见 `listing` 列）。从本站下载的 chains.json 里，`listing.status` 和这一列一致；GitHub 仓库里的那份是我们的工作记录，写 `watch` 的会多几条，别用它筛选。列只在末尾增加。",
  no_rec: "没有记录", ea_h: ["提案", "代码走到哪", "目标日期"], tag_none: "尚无", tag_more: (n) => `另有 ${n} 种`, tag_role: { default: "默认", selectable: "主网可选", validators: "验证者用", planned: "计划", evaluating: "评估中", experimented: "试过", testnet: "测试网", contracts: "测试网合约", proposed_informally: "讨论中", not_chosen: "还没选定", follows_other: "跟随比特币" },
  role_not_live: { proposed: "提案", candidate: "候选", testnet: "仅测试网", dedicated_testnet: "专用测试网", scheduled: "已排期，还没启用", experimental: "实验版本", verify: "只做验证", legacy: "旧版", trial: "只做过试验" },
  csv_rows: [["id、name、ticker", "链的编号（与页面地址和接口一致）、名称和代币符号"], ["group", "旧分组，为已有用户保留：`top`、`optin`、`native` 或 `early`；应改用 `category`"], ["kind", "`upgrading`（上线时用传统签名）或 `native`（按抗量子设计），即 `chains.json` 里的记录"], ["market_cap_rank", "CoinGecko 市值排名，前 {{top_n}} 名以内才有，否则为空"], ["stage、stage_name", "阶段 0 到 5 和英文阶段名，见方法说明"], ["algorithm", "抗量子签名方案的白话说明，没有则为 `None yet`"], ["default_signature", "阶段 5 的链为 `post-quantum`，用证明代替签名的为 `proof`，其余为 `classical`"], ["standard_status", "每个方案及其状态，写成 `方案=状态`，用 `; ` 分隔：`nist_standard`、`nist_selected`、`stateful_hash_based`、`nist_round3_candidate`、`nist_not_selected`、`variant_not_reviewed`（变体，或已公布的方案用了非标准参数）、`own_construction`（这时方案写 `own`，是项目自己设计的）；没有方案时为 `none`"], ["security_level", "所用参数的 NIST 安全类别 1 到 5（多组写成 `1 / 3 / 5`）；所用参数都没有类别的为 `no_category`，没写明参数的为 `not_stated`，还没评的为 `unassessed`；阶段 3 以下为 `not_applicable`"], ["publicly_broken_parameters", "用过的某组参数已有公开的实际攻破时为 `yes`，否则为空"], ["coverage", "`default`、`optin`、`contract`（只有合约钱包）、`testnet` 或 `none`：今天谁能用上抗量子签名"], ["migration、migration_source", "已有的币怎样迁移（`native`、`available`、`planned`、`testnet`、`unknown` 或空）及出处"], ["audit、audit_source", "抗量子代码的外部审计：`partial`、`none_found`、`unknown`（没能查清），不适用时为空，及出处"], ["pq_progress_90d、latest_pq_progress", "只算真正往前走的一步（评论、目标日期、普通发版不算）：近 90 天内有一手出处的条数，以及最近一条的日期（出处不限）。要和网站上一样的日期，用 `latest_milestone`"], ["network_status", "每日网络巡查的结果：`ok`（在出块）、`quiet`（在出块，但主代码库 90 天没有提交）、`stalled`（两个来源都显示近期没有新区块）或 `unknown`（查不到）"], ["pq_mainnet_since、pq_mainnet_since_basis、pq_mainnet_since_source", "抗量子首次可用：抗量子签名第一次能在现行主网上用的那天（以后改成默认使用也不变）、这个日期的含义（`genesis`、`activation`、`relaunch`、`deployment`）及出处；还没有则为空"], ["stage_basis、stage_source", "阶段依据的那句话及其原始出处"], ["last_reviewed", "最近一次对着出处复核这条链的日期"], ["page", "这条链在本站的页面"], ["category", "`needs_upgrade`、`native` 或 `pre_mainnet`，见上面的字段说明"], ["credit", "转用这一行时要显示的署名"], ["data_version、data_checked", "数据版本号和数据核对日期"], ["listing", "`listed`（计入网站）或 `watch`（待收录：在文件里，但不计入网站上的任何数字）；只留 `listed`，数字就和网站一致"], ["signature_sets", "这条链在用或在测的每组参数：`参数 | 是否标准参数 | NIST 状态 | 用途 | 公开攻破的日期，没有则为 none_found，没核实为 unchecked，有攻击但没有实际攻破为 weakened`；多组之间用 ` ; ` 分隔"], ["x_posts_7d、x_posts_prev_7d", "到 `x_window_end` 为止的 7 天里，X 上提到这条链的帖子数，以及再往前 7 天的帖子数。7 天里缺了哪天就空着（链页会写已有的 5 天或 6 天）；0 是查过、没有。从 2026-12-16 开始计数，数到 12-29 才有完整的上一周，之前这一格是空的（后来收录的链更晚）"], ["x_quantum_7d、x_quantum_prev_7d", "上面这些帖子里，同时提到量子的有多少，同样是这两周"], ["x_window_end", "计数那一周的最后一天"], ["latest_milestone", "网站「最新里程碑」那一列的日期：时间线里最近一条有日期的记录，不管算不算往前走了一步；我们自己的核对不算。按抗量子设计的链，取最近一条和抗量子有关的"], ["signatures_per_payment", "一笔账要几个签名，按在哪里用分开：`default`、`mainnet`、`selectable`、`testnet`，后面是 `one`、`classical_pq`（两个都要通过）、`pq_pq`、`classical_pq_pq`、`proof`、`classical`、`unknown` 或 `none`"]],
  fields_rows: [["stage、stage_name", "阶段 0 到 5，见方法说明；中英文阶段名"], ["category", "`needs_upgrade`（主网上线时默认用传统签名）、`native`（从创世起默认抗量子）或 `pre_mainnet`（只有测试网或开发网），见方法说明"], ["group", "旧字段，为已有用户保留，应改用 `category`。取值 `top`、`optin`、`native` 或 `early`"], ["market_cap_rank", "CoinGecko 市值排名，在前 {{top_n}} 名以内才有，否则为 `null`。同一个数在 `chains.json` 里叫 `mcap_rank`，在 `chains.csv` 里叫 `market_cap_rank`；三处来自同一份名单，不一致时生成会直接失败"], ["signature_sets", "可选：每种签名配置一个对象，含 `scheme`、`family`、`params`（纯文本，如 `Rainbow(16,72,8,48)`）、`param_std`（true：NIST 发布过的参数集；false：非标准参数）、`track`（状态键）、`role`（`default`、`selectable`、`legacy`、`scheduled`、`testnet`、`dedicated_testnet`、`experimental`、`proposed`、`validators`（只签区块）、`verify`（合约里能验））、`since`、`break`（这组参数的公开攻破的日期、出处和说明，为空表示未找到）和 `source`。在 `chains.csv` 里是 `signature_sets` 列：`参数 | standard_parameters 或 non_standard_parameters | NIST 状态 | 角色 | 攻破日期、none_found、unchecked 或 weakened`，多行用 ` ; ` 连接"], ["signatures_per_payment", "一笔账要几个签名：一个列表，每项含 `where`（`default`、`mainnet`、`selectable`、`testnet`）和 `kinds`（`one`、`classical_pq`、`pq_pq`、`classical_pq_pq`、`proof`、`classical`、`unknown`、`none`）。在 `chains.csv` 里是最后一列。具体哪几个签名、哪行代码验证，在 `signature_sets` 的 `signed_by` 里"], ["schemes", "每个签名方案及其状态：`std`（NIST 标准）、`sel`（NIST 已选定，标准制定中）、`hash`（有状态哈希签名，NIST SP 800-208）、`round3`（NIST 附加签名第 3 轮候选）、`dropped`（NIST 未选用）、`var`（变体或非标准参数 · 未经外部评估）、`custom`（自研方案）、`none`（尚无）"], ["coverage", "`default`、`optin`、`contract`（只有合约钱包）、`testnet` 或 `none`：今天谁能用上抗量子签名"], ["migration、audit", "已有的币怎样迁移；抗量子代码有没有外部审计"], ["post_quantum_mainnet_since", "抗量子签名在现行主网上可用的日期，没有则为 `null`"], ["basis、basis_source", "阶段依据的那句话及其原始出处"], ["last_reviewed、data_checked", "最近一次对着出处复核这条链的日期；读取网络数据的日期"], ["page、badge、card", "中英文页面、徽章和卡片的链接"], ["attribution、license", "要显示的署名和许可"]],
  emb_h: "嵌入实时徽章或卡片", emb_p: "选一条链和一种格式；每段代码都自带署名。",
  emb_chain: "链", emb_lang: "语言", emb_short: "短徽章", emb_short_md: "Markdown 短徽章（README 用）", emb_short_html: "HTML 短徽章", emb_badge: "徽章", emb_card: "卡片", emb_md: "Markdown 徽章（README 用）", emb_html: "HTML 徽章", emb_cardc: "带署名的 HTML 卡片",
  emb_btn: "嵌入这个阶段",
  nums_h: "首页数字怎么算",
  kpi_def_top: (n, d, big) => `CoinGecko 前 ${D.top_n} 里需要升级的 ${n} 条（${d}）：有自己网络、主网上线时默认用传统签名的币。计入的是阶段 4 或 5：持币人可以在主网上用抗量子签名，默认开启或自己选用。${big || ""}`,
  kpi_def_nat: (m) => `原生抗量子链：现行主网从创世起就默认使用抗量子签名的 ${m} 条链。不管市值多少，都和需要升级的链分开计数。`,
  kpi_def_use: (all, top, use, def, opt) => `收录的 ${all} 条：CoinGecko 前 ${D.top_n} 里需要升级的 ${top} 条，加上为抗量子签名而建或正在升级的 ${all - top} 条。${use} 条已在主网可选或默认使用（新账户默认 ${def} 条，可选 ${opt} 条）。`,
  kpi_def_x: (d, days) => `截至 ${d} 的 ${days} 天里，这条链的官方号，或有公开身份、和这条链关系明确的人在 X 上谈抗量子进展的原帖，每条都打开核对。只算说法：项目自己发布的路线图最多支撑阶段 1，其余不影响阶段。`,
  lic_icons: "链的图标归各项目所有，出处见 data/icons.json。没有明确出处就不放图标。",
  charts_h: "图表",
  emb_page_h: "嵌入这条链", emb_page_p: "", emb_more: "更多嵌入方式和授权说明",
  lic_h: "授权", lic_p: ["引用、嵌入、用数据都欢迎，写明出处；不许拿程序去做同类网站。", "数据、图表、文字：0.6.0 版起用 CC BY 4.0。", "程序：0.7.54 版起用 PolyForm Shield 1.0.0，之前是 MIT。"],
  lic_list: ["在用到数据的地方显示署名，或直接用徽章或卡片。不要只放在页脚。", "自愿：开一个「Used by」issue 告诉我们你在用，我们会列在 README 里。"],
  lic_ask: "在 GitHub issue 里联系", lic_credit: "要显示的署名", lic_other: "有问题在 GitHub issue 里联系。0.5.x 版是 CC BY-NC 4.0 加两项额外许可，0.5.x 的副本仍按当时的条款；0.5.0 及更早的副本可以沿用当时的署名。0.4.0 及更早的版本是 CC BY 4.0。", lic_reg: "告诉我们你在用", lic_full: "完整许可条款",
  credit: "出处：抗量子区块链进度表 · github.com/Balance0014/post-quantum-blockchains · 作者 @balance0014（x.com/balance0014）",
});
const DEFS = {
  en: {
    pqsig: "A digital signature designed to resist attacks by large quantum computers, such as ML-DSA, Falcon or SLH-DSA. A holder signs with one to authorize a transfer.",
    f_group: "We group chains by whether they have a mainnet and whether that mainnet launched with post-quantum signatures by default. Chains that need upgrading: mainnet launched with classical signatures. Post-quantum native: post-quantum by default since genesis. Pre-mainnet: testnet or devnet only, designed for post-quantum signatures from the start; pending listing until the mainnet has run for {{mainnet_days}} days.",
    cat: { needs_upgrade: "A mainnet that launched with classical signatures (ECDSA, EdDSA and the like). Stage 0 to 4; stage 5, marked ‘Upgrade complete’, once post-quantum signatures become the default for new wallets. The market cap decides only which of these chains are listed.",
      native: "A mainnet whose new wallets have used post-quantum signatures by default since its genesis (a relaunch with a new genesis counts from the new one). Always stage 5.",
      pre_mainnet: "Built with post-quantum signatures, but none seen on a mainnet yet: a testnet or devnet only, or a mainnet still without them. Stage 0 to 3. Pending listing: it has a page of its own that says what is missing, and it is not counted in totals, tables or charts." },
    stage: [
      "{{stage-0.en}}",
      "{{stage-1.en}}",
      "{{stage-2.en}}",
      "{{stage-3.en}}",
      "{{stage-4.en}}",
      "{{stage-5.en}}",
    ],
    k_upgrading: "Launched with classical signatures; any post-quantum option comes later.",
    k_native: "Built with post-quantum cryptography from the start. Transfers on mainnet use a post-quantum scheme by default.",
    k_early: "Designed for post-quantum signatures from the start. Only a testnet or devnet is running.",
    st_ok: "The newest block is recent, and the main public repository had commits in the last 90 days (or no repository is tracked).",
    st_quiet: "The newest block is recent, but the main public repository (its default branch) had no commits in the last 90 days.",
    st_stalled: "The chain's endpoint and an independent explorer both show a newest block older than the limit: 10 minutes, or six target block times for chains whose target block time is over 100 seconds.",
    st_unknown: "The block endpoint did not answer, or the chain has no public endpoint.",
    st_late: "The chain's own endpoint answers, and its newest block is older than the limit. There is no second place to compare it with.",
    st_old: "The last check of this chain is more than 36 hours old, so no status is shown: only the day it was checked and the time of the block it read. Every chain follows the same rule.",
    chips: {
      fips204: "ML-DSA as published in NIST FIPS 204 (August 2024).",
      fips205: "SLH-DSA as published in NIST FIPS 205 (August 2024).",
      falcon: "Falcon was selected by NIST; its standard, FIPS 206, is in development.",
      xmss: "XMSS, a stateful hash-based signature standardized in IETF RFC 8391.",
      family: "From a NIST-selected family, but a pre-standard version (such as round-3 Dilithium) or a parameter set not reviewed here.",
      sphincs: "SPHINCS+, the submission NIST standardized as SLH-DSA. Pre-standard versions differ in details.",
      wots: "A hash-based one-time signature such as WOTS+. It is a building block of standards like XMSS, not a standard on its own.",
      nonstd: "A published scheme used with a parameter set outside its standard (Raqcoin: Rainbow and UOV).",
      custom: "A construction designed by the project itself, without an outside standard.",
      none: "The chain has no post-quantum signature scheme yet.",
    },
    grades: {
      primary: "Running code, releases, chain parameters read from the chain, or the proposal repository. These can set any stage.",
      official: "Project websites, blogs and roadmaps. Shown on the timeline; at most stage 1 (rule 4).",
      unverified: "Media and third-party claims. Listed apart until a primary source confirms them.",
    },
    types: {
      research: "Papers, research posts, forum threads and roadmaps.", proposal: "An improvement proposal (BIP, EIP and so on), open or merged.",
      code: "Implementation work in a node client or library.", testnet: "Something running on a public testnet.", mainnet: "Something running on mainnet.", planned: "A mainnet step the sources describe as planned. Nothing post-quantum runs on this chain's mainnet yet.",
      wallet: "Wallet support.", thirdparty: "Wallets, vaults or contracts built by others. Recorded, never rated.", tracker: "A note from this tracker.",
      network: "A change in the network checks: blocks, releases or code activity.",
    },
    th_chain: "Name and ticker. The rank is CoinGecko's market-cap rank on the snapshot date.",
    th_kind: "Classical: launched with classical signatures. Native: post-quantum by default. Native · testnet: no mainnet yet.",
    th_stage: "0 to 5. Defined on the method page. Sorting: ↓ highest stage first, ↑ lowest first; inside stages 4 and 5 by the day post-quantum signatures were first usable, inside the others by market cap.",
    th_algo: "The post-quantum scheme in use or proposed, and where it stands as a standard.",
    th_net: "Is the chain still producing blocks, and is its code still being worked on? Collected by the daily automated check.",
    th_latest: "The most recent dated step on the chain's timeline.",
    th_cov: "Availability: whether new accounts get post-quantum signatures by default, by choice or only on a testnet, and whether coins that already exist can move to post-quantum keys.",
    th_prog: "The newest post-quantum milestone on the chain's timeline (its event date and one line), and how many with a primary source fell in the last 90 days. † marks the project's own statement. Grey rows are plans, research and drafts not merged yet, and are left out of that number; of these, the project's own roadmap can support stage 1 at most.",
    th_since: "The day post-quantum signatures could first be used on the chain's current mainnet: the genesis block for post-quantum native chains, the day holders could first sign with them for upgraded chains. The day does not change when a chain later makes them the default. Only chains at stage 4 or 5 have one; the chain's page links the source.",
    th_checked: "When the daily automated check last read this chain's network data.",
    ss: {
      std: "ML-DSA (FIPS 204) and SLH-DSA (FIPS 205): final NIST standards, published August 2024.",
      std204: "ML-DSA, the lattice-based signature of FIPS 204: a final NIST standard, published August 2024.",
      std205: "SLH-DSA, the stateless hash-based signature of FIPS 205: a final NIST standard, published August 2024.",
      sel: "FN-DSA, based on Falcon: selected by NIST in 2022; its standard, FIPS 206, is still in development.",
      hash: "Stateful hash-based signatures standardized in NIST SP 800-208: LMS and HSS, XMSS and XMSS^MT (IETF RFC 8554 and RFC 8391).",
      round3: "In NIST's additional-signatures process, round 3 since May 2026 (IR 8610): UOV, MAYO, SNOVA, SQIsign and others. Not a standard yet.",
      dropped: "Rainbow (multivariate): a round 3 finalist in NIST's first process, not selected in 2022. Which parameter sets have a published break is on each chain's page, not here.",
      var: "A variant of a scheme, or a published scheme with non-standard parameters (UOV, for example), that no outside body has reviewed. Counted here only, not also under the scheme's NIST track. WOTS+ is the one-time signature inside XMSS; used on its own or in a non-RFC tree it is not covered by SP 800-208.",
      custom: "A construction designed by the project itself, without an outside standard or review. Not assessed against NIST here.",
      none: "No post-quantum signature scheme is live or formally proposed.",
    },
    level: "NIST's security categories, from the parameter set: ML-DSA-44 is category 2, ML-DSA-65 category 3, ML-DSA-87 category 5, Falcon-512 category 1, Falcon-1024 category 5, SLH-DSA-128s category 1. It covers the sets an account can use on the mainnet or, where there are none, on the test network. A custom scheme is not assessed.",
    hybrid: "Every transaction carries a classical signature (such as Ed25519 or secp256k1) and a post-quantum one, and both must verify. A chain where an account can sign with either one is not hybrid.",
    cov: {
      default: "On mainnet, new accounts sign with a post-quantum scheme by default, or every transfer must (stage 5).",
      optin: "On mainnet, the protocol verifies post-quantum signatures for user transactions and holders choose to use them; the default is still classical (stage 4).",
      contract: "On mainnet through an account contract; the base protocol is unchanged. Stage 4 where every account on the chain is a contract (Starknet). A contract someone else wrote on another chain does not count (Stellar, stage 2).",
      validators: "Post-quantum keys protect consensus or validators only; holders' own transactions are not covered, so this alone does not reach stage 3.",
      testnet: "Only on the chain's public testnet (stage 3).",
      none: "No post-quantum signing for holders on mainnet or a public testnet (stage 0 to 2).",
    },
    mig: {
      native: "The current mainnet has used post-quantum signatures since its genesis block, so there are no classical-key coins to move.",
      available: "On mainnet today, a holder can move existing coins to post-quantum keys (a new key, account type or address).",
      testnet: "A way to move existing coins works only on a public testnet.",
      planned: "A proposal or roadmap describes how existing coins would move; it is not live.",
      none: "No published way to move existing coins to post-quantum keys.",
      unknown: "Primary sources and project statements do not settle it.",
      noscheme: "No post-quantum signature scheme yet, so there is nothing to move coins to.",
    },
    agility: {
      yes: "The protocol already lets a key or account use another algorithm or parameter set without a fork.",
      fork: "Replacing the algorithm requires a fork.",
      unknown: "Not stated in the sources we read.",
    },
    audit: {
      audited: "An independent party audited the post-quantum signing code this chain uses, or the upgrade that added it.",
      partial: "Only a library it depends on was audited or formally verified, or the audit covers an older version or part of the code.",
      none_found: "No audit found in the repository, on the project site or in the main auditors' public report lists.",
      unknown: "We could not tell.",
      na: "No post-quantum signature is in use for accounts yet (stage 0 to 2), so no audit is recorded.",
    },
    scope: { top: `In the CoinGecko top ${D.top_n} by market cap, with a network of its own (layer 1 or layer 2).`, other: `Outside the top ${D.top_n}: chains that already offer post-quantum signatures, or projects designed for post-quantum signatures from the start.` },
    design: { native: "The current mainnet's default signature has been post-quantum since its genesis block (or the chain has no mainnet yet and is built that way).", upgraded: "Launched with classical signatures; post-quantum signatures were added later and run on a public testnet or mainnet (stage 3 and up).", notyet: "Launched with classical signatures; no post-quantum signature runs on a public network yet (stage 0 to 2)." },
    fl: { custom: "The chain signs with a construction the project designed itself, with no outside standard. The stage is unchanged; this marks where the evidence stops.", var: "The chain uses a variant of a NIST scheme whose version no outside body has reviewed. The stage is unchanged.", noaudit: "No audit by an outside firm covering the post-quantum signature code was found. The stage is unchanged.", projdata: `Outside the top ${D.top_n}, and the network data this site reads has only one source, with no second explorer to confirm it. The stage is unchanged.` },
    candidate: "The scheme was named or is being discussed for this chain. There is no formal proposal at stage 1, and it runs on no public network.",
    proposed: "The scheme is proposed in the chain's proposal process but runs on no public network yet, so deployment properties such as NIST security category and hybrid signing do not apply.",
    xtalk: "Posts on X about a chain's post-quantum work, by its official accounts or by people with a public identity and a stated role around it: founders, foundations, core developers, proposal authors, researchers, wallets and exchanges. We open every original post and record the date. Claims only: a project's own roadmap can support stage 1, and no post more than that.",
    prog: "Post-quantum events with a primary source, one rule for every chain. Counted: the core team opens or merges a post-quantum proposal in the chain's proposal process; the main client merges post-quantum code; a testnet or mainnet turns on or changes a post-quantum scheme; a client release whose notes include a post-quantum change; an audit report of the post-quantum code; the mainnet launch of a post-quantum native chain. Not counted: ordinary releases, comments, target dates and roadmaps, checks that found nothing new, proposals by outside contributors, and changes that touch only validators, not holders' signatures.",
    supply: "A neutral note on a premine, treasury or developer share, with its source. Background only; it never changes a stage.",
    np: "an ordinary release, a comment, a roadmap or target date, a check that found nothing new, an outside contributor's proposal, or a change that touches only validators. The project's own roadmap can support stage 1 at most.",
    bg_rank: "Background, not a post-quantum measure: CoinGecko market-cap rank.",
    bg_dot: "Background: is the chain still producing blocks? Details on the chain's page.",
    view: "A preset from the five questions above the table.",
    reviewed: "When the claims on this page were last checked against their sources.",
  },
  zh: {
    pqsig: "为抵御大型量子计算机攻击而设计的数字签名，例如 ML-DSA、Falcon、SLH-DSA。持币人用它签名来授权转账。",
    f_group: "三类，按两个事实分：主网上线了没有，主网起步时默认用的是不是抗量子签名。需要升级的链：主网上线时默认用传统签名。原生抗量子链：从创世起默认用抗量子签名。主网未上线：只有测试网或开发网，按抗量子设计；主网跑满 {{mainnet_days}} 天前先列为「待收录」。",
    cat: { needs_upgrade: "主网上线时默认用传统签名（ECDSA、EdDSA 等）。阶段 0–4；哪天新钱包默认换成抗量子签名就是阶段 5，标「已完成升级」，仍在这一类。市值只决定这一类收不收。",
      native: "现行主网从创世起，新钱包默认就用抗量子签名（旧链换新创世并默认抗量子的，从新创世算）。永远是阶段 5。",
      pre_mainnet: "按抗量子设计，主网上还没看到抗量子签名：只有测试网或开发网，或者主网刚启动、还没有。阶段 0–3。先列为「待收录」：有自己的一页，写明还差什么，不算进总数、表和图。" },
    stage: [
      "{{stage-0.zh}}",
      "{{stage-1.zh}}",
      "{{stage-2.zh}}",
      "{{stage-3.zh}}",
      "{{stage-4.zh}}",
      "{{stage-5.zh}}",
    ],
    k_upgrading: "上线时使用传统签名，抗量子选项要之后才加。",
    k_native: "按抗量子设计：主网转账默认使用抗量子签名。",
    k_early: "按抗量子设计，但目前只有测试网或开发网在运行。",
    st_ok: "最新区块在时限以内，且主代码库最近 90 天有提交（或没有跟踪代码库）。",
    st_quiet: "最新区块在时限以内，但主代码库的默认分支最近 90 天没有提交。",
    st_stalled: "链自己的接口和一个独立的区块浏览器都显示最新区块已超出时限：一般为 10 分钟；目标出块间隔超过 100 秒的链，时限为 6 倍目标出块间隔。",
    st_unknown: "出块接口没有响应，或这条链没有公开接口。",
    st_late: "这条链自己的接口有回应，但最新的区块已超出时限；没有第二个地方可以对照。",
    st_old: "这条链最近一次查询已超过 36 小时，所以不显示状态，只写查询日和当时读到的区块时间。所有链同一规则。",
    chips: {
      fips204: "ML-DSA，即 NIST 于 2024 年 8 月发布的 FIPS 204 标准。",
      fips205: "SLH-DSA，即 NIST 于 2024 年 8 月发布的 FIPS 205 标准。",
      falcon: "Falcon 已被 NIST 选定，其标准 FIPS 206 仍在制定中。",
      xmss: "XMSS，有状态的哈希签名，已由 IETF 定为 RFC 8391 标准。",
      family: "属于 NIST 选定的方案族，但用的是标准发布前的版本（如第三轮 Dilithium），或参数集尚未核实。",
      sphincs: "SPHINCS+，即后来被 NIST 定为 SLH-DSA 的方案；标准发布前的版本在细节上有差别。",
      wots: "WOTS+ 这类哈希一次性签名，是 XMSS 等标准的组成部分，单独使用没有对应标准。",
      nonstd: "已公布的方案用了标准之外的参数集（Raqcoin：Rainbow 和 UOV）。",
      custom: "项目自己设计的方案，没有外部标准。",
      none: "这条链还没有抗量子签名方案。",
    },
    grades: {
      primary: "运行中的代码、发布版本、从链上读取的参数，或提案库。这类证据可以判定任何阶段。",
      official: "项目官网、博客和路线图。会列在时间线上；最高支撑阶段 1（规则 4）。",
      unverified: "媒体和第三方的说法。单独列出，待原始出处确认。",
    },
    types: {
      research: "论文、研究文章、论坛讨论和路线图。", proposal: "改进提案（如 BIP、EIP），未合并或已合并。",
      code: "节点客户端或工具库中的实现工作。", testnet: "已在公开测试网上运行的功能。", mainnet: "已在主网上运行的功能。", planned: "来源里写明是计划中的主网步骤。这条链的主网上还没有运行抗量子功能。",
      wallet: "钱包支持。", thirdparty: "他人开发的钱包、保险库或合约。只做记录，不影响阶段。", tracker: "本站的说明。",
      network: "网络核查结果的变化：出块、发布版本或代码活跃度。",
    },
    th_chain: "链名和币种代码。排名取自 CoinGecko 在取数当日的市值排名。",
    th_kind: "传统签名：上线时使用传统签名。原生：默认抗量子。原生 · 测试网：还没有主网。",
    th_stage: "阶段 0–5，定义见方法页。排序：↓ 高的在前，↑ 低的在前；阶段 4、5 里按抗量子首次可用的日期排，其余阶段里市值大的在前。",
    th_algo: "正在使用或已提出的抗量子方案，以及它的标准化程度。",
    th_net: "这条链是否还在出块、代码是否还有人在维护。由每日自动巡查读取。",
    th_latest: "这条链时间线上最近一个带日期的进展。",
    th_cov: "可用范围：新账户是默认、可选还是只在测试网用上抗量子签名，已有的币能不能转到抗量子密钥上。",
    th_prog: "这条链时间线上最近一条抗量子进展（事件日期和一句话），以及近 90 天内带原始出处的条数。† 表示项目方自己的说法。灰色的行是计划、研究和还没合并的草案，不在这个条数里；其中项目自己发布的路线图最多支撑阶段 1。",
    th_since: "抗量子签名第一次能在这条链现行主网上用的那天：原生抗量子链取创世区块，升级的链取持币人第一次能用抗量子签名的那天。以后改成默认使用，这个日期也不变。只有阶段 4、5 的链有这个日期，出处见链的详情页。",
    th_checked: "每日自动巡查最近一次读取这条链网络数据的日期。",
    ss: {
      std: "ML-DSA（FIPS 204）和 SLH-DSA（FIPS 205）：NIST 正式标准，2024 年 8 月发布。",
      std204: "ML-DSA，FIPS 204 的格签名：NIST 正式标准，2024 年 8 月发布。",
      std205: "SLH-DSA，FIPS 205 的无状态哈希签名：NIST 正式标准，2024 年 8 月发布。",
      sel: "基于 Falcon 的 FN-DSA：2022 年被 NIST 选定，标准 FIPS 206 仍在制定中。",
      hash: "NIST SP 800-208 标准化的有状态哈希签名：LMS 和 HSS、XMSS 和 XMSS^MT（IETF RFC 8554、RFC 8391）。",
      round3: "NIST 附加签名征集，2026 年 5 月起进入第 3 轮（IR 8610）：UOV、MAYO、SNOVA、SQIsign 等。还不是标准。",
      dropped: "Rainbow（多变量）：NIST 第一轮征集的第 3 轮入围方案，2022 年未被选用。哪组参数已有公开攻击，见各链详情页，不在这里下结论。",
      var: "某个方案的变体，或已公布的方案用了非标准参数（如 UOV），没有外部机构评估过。只算在这里，不再算进该方案的 NIST 路线。WOTS+ 是 XMSS 里的一次性签名；单独使用或用在非 RFC 的树里，不在 SP 800-208 范围内。",
      custom: "项目自己设计的构造，没有外部标准，也没有外部评审。这里不按 NIST 评它。",
      none: "没有已上线或正式提议的抗量子签名方案。",
    },
    level: "NIST 的安全类别，按参数集确定：ML-DSA-44 为第 2 类，ML-DSA-65 为第 3 类，ML-DSA-87 为第 5 类，Falcon-512 为第 1 类，Falcon-1024 为第 5 类，SLH-DSA-128s 为第 1 类。只算账户在主网上能用的参数集；主网还没有的，算测试网上的。自研方案不评估。",
    hybrid: "每笔交易同时带一个传统签名（如 Ed25519、secp256k1）和一个抗量子签名，两个都要验证通过。账户可以二选一的不算混合签名。",
    cov: {
      default: "主网上新账户默认使用抗量子签名，或每笔转账都必须使用（阶段 5）。",
      optin: "主网协议能验证用户交易的抗量子签名，持币人自行选用，默认仍是传统签名（阶段 4）。",
      contract: "主网上靠账户合约使用。账户本来就都是合约的链算阶段 4，第三方写的合约不算。",
      validators: "抗量子密钥只保护共识或验证节点，持币人自己的交易不在其内，单凭这一项到不了阶段 3。",
      testnet: "只在该链的公共测试网上可用（阶段 3）。",
      none: "主网和公共测试网上，持币人都还没有抗量子签名（阶段 0 至 2）。",
    },
    mig: {
      native: "现行主网从创世区块起就用抗量子签名，没有传统密钥下的币需要迁移。",
      available: "今天在主网上，持币人可以把已有的币转到抗量子密钥上（新密钥、新账户类型或新地址）。",
      testnet: "把已有的币迁过去的办法只在公开测试网上可用。",
      planned: "提案或路线图写了已有的币怎么迁移，但还没上线。",
      none: "没有公开的办法把已有的币转到抗量子密钥上。",
      unknown: "原始出处和项目自述都不足以判断。",
      noscheme: "还没有抗量子签名方案，没有可迁移的目标。",
    },
    agility: {
      yes: "协议已经允许密钥或账户改用另一种算法或参数集，不需要分叉。",
      fork: "更换算法需要分叉。",
      unknown: "读到的资料里没有说明。",
    },
    audit: {
      audited: "独立机构审计过该链使用的抗量子签名代码，或加入它的那次升级。",
      partial: "只审计或形式化验证过它依赖的库，或审计只覆盖旧版本、部分代码。",
      none_found: "代码库、项目官网和主要审计机构公开的报告列表里都没有找到审计。",
      unknown: "无法判断。",
      na: "账户还没有用上抗量子签名（阶段 0 至 2），所以没有记录审计。",
    },
    scope: { top: `CoinGecko 市值前 ${D.top_n} 中，有自己网络（L1 或 L2）的币。`, other: `市值前 ${D.top_n} 以外：已经提供抗量子签名的链，或按抗量子设计的项目。` },
    design: { native: "现行主网从创世区块起默认就用抗量子签名（还没有主网的，则是按这种方式设计的）。", upgraded: "上线时用传统签名，抗量子签名是后续加入的，已在公开测试网或主网运行（阶段 3 及以上）。", notyet: "上线时用传统签名，还没有抗量子签名在公开网络上运行（阶段 0 到 2）。" },
    fl: { custom: "这条链用项目自己设计的方案签名，没有外部标准。阶段不变，这里标出证据的边界。", var: "这条链用 NIST 方案的变体，所用版本没有经过外部机构评估。阶段不变。", noaudit: "没有找到外部机构对抗量子签名代码的审计。阶段不变。", projdata: `不在市值前 ${D.top_n}，读取的区块数据仅有一个来源，没有第二个浏览器可以印证。阶段不变。` },
    candidate: "这条链有人点名或在讨论的方案。第 1 阶段还没有正式提案，也没有在任何公开网络上运行。",
    proposed: "方案已在该链的提案流程中提出，但还没有在任何公开网络上运行，所以 NIST 安全类别、混合签名这类部署属性不适用。",
    xtalk: "这条链的官方号，或有公开身份、和这条链关系明确的人（创始人、基金会、核心开发者、提案作者、研究者、钱包、交易所）在 X 上谈这条链抗量子进展的原帖，每条都打开核对，并记下日期。只算说法：项目自己发布的路线图最多支撑阶段 1，其余不影响阶段。",
    prog: "带原始出处的抗量子事件，所有链用同一条规则。计入：核心团队在该链的提案流程里开出或合并抗量子提案；主要客户端合并抗量子代码；测试网或主网启用或调整抗量子方案；发布说明含抗量子改动的客户端版本；抗量子实现的审计报告发布；原生抗量子链主网上线。不计：普通版本发布、评论表态、目标日期和路线图、没有新发现的核查、外部贡献者的提案、只涉及验证者而不涉及持币人签名的改动。",
    supply: "关于预铸、国库或开发者分成的中性说明，附出处。只是背景信息，不影响阶段。",
    np: "普通版本发布、评论表态、路线图和目标日期、没有新发现的核查、外部贡献者的提案，或只涉及验证者的改动。项目自己发布的路线图最多支撑阶段 1。",
    bg_rank: "背景信息，不是抗量子指标：CoinGecko 市值排名。",
    bg_dot: "背景信息：这条链是否还在出块。详情见链的页面。",
    view: "表格上方五个问题之一的预设筛选。",
    reviewed: "本页说法最近一次对照出处核对的日期。",
  },
};

/* NIST status of each scheme on the algorithm map (NIST's record as of 2026-11-28) */
Object.assign(DEFS.en, {
  nist: {
    fips: "Published as a final standard on 2024-08-13: ML-DSA in FIPS 204 (lattice-based) and SLH-DSA in FIPS 205 (stateless hash-based).",
    draft: "NIST selected Falcon and is developing its standard, FIPS 206; no final version has been published. Chains run the Falcon submission, which the standard may change in details.",
    sp800208: "LMS/HSS and XMSS/XMSS^MT, final since 2020-10-29. These schemes are stateful: a key must never sign twice from the same state.",
    round3: "One of the 8 schemes left in round 3 of NIST's call for additional signatures (9 announced on 2026-05-14; HAWK withdrew on 2026-07-29). The multivariate candidates are UOV, MAYO, QR-UOV and SNOVA. NIST expects round 3 to take about two years.",
    dropped: "A round 3 finalist that NIST did not advance in 2022. For Rainbow, NIST judged all submitted parameter sets below their security targets, and a 2022 attack recovers keys for the round-2 SL1 parameters, Rainbow(16,32,32,32), in about 53 hours on a laptop. No source says the scheme fails at every parameter set; each chain page names the parameters that chain uses.",
    broken: "A published attack breaks the scheme at every parameter set, as the 2022 attack on SIDH did for SIKE (a key exchange scheme). No signature scheme on this map is in this group.",
    notnist: "Not a NIST standard or candidate: constructions a project designed itself, and WOTS+ used on its own (NIST uses WOTS+ only inside XMSS and SLH-DSA).",
  },
  nist_var: "A variant of a NIST scheme, or a version NIST has not evaluated, such as a deterministic Falcon, a project's own Dilithium, a reduced-use SLH-DSA profile that is not one of the draft SP 800-230 parameter sets, or UOV with its own parameters.",
});
Object.assign(DEFS.zh, {
  nist: {
    fips: "2024-08-13 正式发布：ML-DSA 为 FIPS 204（格），SLH-DSA 为 FIPS 205（无状态哈希）。",
    draft: "NIST 已选定 Falcon，正在制定其标准 FIPS 206，还没有正式版。链上用的是 Falcon 的提交版本，正式标准可能在细节上有改动。",
    sp800208: "LMS/HSS 和 XMSS/XMSS^MT，2020-10-29 起为正式标准。属于有状态签名：同一状态的密钥绝不能签两次。",
    round3: "NIST 附加签名征集第 3 轮剩下的 8 个方案之一（2026-05-14 公布 9 个，HAWK 于 2026-07-29 退出）。多变量类的候选是 UOV、MAYO、QR-UOV 和 SNOVA。NIST 预计第 3 轮约需两年。",
    dropped: "第 3 轮入围方案（决赛名单）中 2022 年未被 NIST 选用的方案。对 Rainbow，NIST 判定全部提交参数集都低于目标强度；2022 年的一项攻击可在笔记本上约 53 小时恢复出第二轮 SL1 参数 Rainbow（16,32,32,32）的密钥。没有来源说这个方案在任何参数下都被攻破；各链详情页写明该链用的参数。",
    broken: "已有公开攻击在任何参数下都攻破这个方案，例如 2022 年针对 SIDH 的攻击攻破了 SIKE（一个密钥交换方案）。本版图上没有签名方案属于这一组。",
    notnist: "不是 NIST 标准或候选：项目自己设计的构造，以及单独使用的 WOTS+（NIST 只在 XMSS 和 SLH-DSA 内部使用 WOTS+）。",
  },
  nist_var: "NIST 方案的变体，或 NIST 没有评估过的版本，例如确定性的 Falcon、项目自己的 Dilithium、不属于 SP 800-230 草案参数集的限次 SLH-DSA，或者用自己参数的 UOV。",
});
const L = (k) => UI[lang][k];
/* definitions for the token-economics tags and the terms on the official timeline page */
Object.assign(DEFS.en, {
  sfam_note: "The scheme a project's code, proposal or roadmap names. A chain with two counts in both, so the options can add up to more than the total.",
  sfam_src: "Families as NIST names them (IR 8528, IR 8610, FIPS 204, FIPS 205, SP 800-208).",
  sfam: {
    lattice: "ML-DSA (FIPS 204) and Falcon (FN-DSA, FIPS 206 in development).",
    hash: "SLH-DSA (FIPS 205), and the stateful LMS, XMSS and WOTS+ (SP 800-208, RFC 8391).",
    multivariate: "UOV, MAYO and Rainbow. UOV and MAYO are round 3 candidates in NIST's additional signatures (IR 8610); Rainbow was not selected in 2022.",
    code: "Code-based signatures in NIST's additional-signatures process (IR 8528).",
    isogeny: "Isogeny-based signatures such as SQIsign, a round 3 candidate (IR 8610).",
    mpcith: "Signatures built on multiparty computation in the head, such as MQOM and SDitH (round 3, IR 8610).",
    symmetric: "Signatures built on symmetric primitives, such as FAEST (round 3, IR 8610).",
    notsig: "A transaction carries a zero-knowledge proof that the sender knows a secret, and no signature.",
    none: "The project's code, proposals and roadmap do not name a post-quantum signature. Trials, evaluations and plans to follow another chain do not count.",
  },
  sgn_note: "How many signatures one payment needs today, on mainnet by default, as an option or on a public testnet. A chain that offers two ways counts under both. Whether the signature can be changed later is a separate question: see Crypto-agility.",
  sgn: {
    one: "One post-quantum signature is enough. Also a chain that lets the holder choose between single signatures.",
    both: "A payment carries a classical signature (such as Ed25519) and a post-quantum one, and both must verify. With a second post-quantum signature on top, all three must.",
    pqs: "A payment carries two post-quantum signatures of different schemes, and both must verify.",
    proof: "A payment carries a proof that the sender knows a secret, and no signature.",
    classical: "Mainnet accepts classical signatures only. A chain with post-quantum signatures on a testnet also counts under what the testnet uses.",
    unknown: "We found no code or document that settles it, or there is no network to sign on yet.",
  },
  ssf_note: "A chain that names two schemes counts under both, so the options can add up to more than the total.",
  cap: "The most coins the protocol allows, as the project states it: a number, no cap (new coins keep being issued), or not verified.",
  terms: [["NIST", "The US National Institute of Standards and Technology, the agency that writes the US government's cryptography standards.", []], ["FIPS", "Federal Information Processing Standard: the numbered standards NIST publishes, such as FIPS 204 for ML-DSA.", ["FIPS"]], ["Post-quantum cryptography (PQC)", "Algorithms designed to resist attacks by quantum computers.", ["PQC", "quantum-resistant"]], ["Harvest now, decrypt later", "Someone records encrypted data today and decrypts it once a quantum computer can. It is about keeping data secret; for signatures, the risk is someone forging a signature once a key can be broken.", ["harvest-now-decrypt-later", "Harvest Now Decrypt Later"]], ["Key establishment", "How two parties agree on a shared key to encrypt what they send. It is separate from signatures, which prove who authorized something.", ["key establishment", "key-establishment"]], ["CNSA 2.0", "The US National Security Agency's list of algorithms that US national security systems must move to, with dates by kind of system.", ["CNSA 2.0"]], ["Deprecated, then disallowed", "NIST's two steps for retiring an algorithm: first still allowed but discouraged, then no longer allowed.", ["deprecated", "disallowed"]]],
});
Object.assign(DEFS.zh, {
  sfam_note: "代码、提案或路线图里写明了用哪种。有几类就各算一次，所以各项相加可以超过总数。",
  sfam_src: "类别按 NIST 的叫法（IR 8528、IR 8610、FIPS 204、205、SP 800-208）。",
  sfam: {
    lattice: "ML-DSA（FIPS 204）和 Falcon（FN-DSA，FIPS 206 制定中）。",
    hash: "SLH-DSA（FIPS 205），以及有状态的 LMS、XMSS 和 WOTS+（SP 800-208、RFC 8391）。",
    multivariate: "UOV、MAYO 和 Rainbow。UOV 和 MAYO 是 NIST 附加签名第 3 轮候选（IR 8610）；Rainbow 在 2022 年未被选用。",
    code: "NIST 附加签名征集中的编码密码签名（IR 8528）。",
    isogeny: "同源密码签名，如第 3 轮候选 SQIsign（IR 8610）。",
    mpcith: "MPC-in-the-Head 类签名，如 MQOM、SDitH（第 3 轮，IR 8610）。",
    symmetric: "基于对称原语的签名，如 FAEST（第 3 轮，IR 8610）。",
    notsig: "交易里带的是零知识证明，证明付款人知道一个秘密值；没有签名。",
    none: "项目自己的代码、提案和路线图里都没写明要用哪种抗量子签名。只是试验、评估或跟随别的链，不算选定。",
  },
  sgn_note: "现在一笔账要几个签名才能花：主网默认的、可选的、公共测试网上的都算。一条链有两种签法就各算一次。以后能不能换签名算法是另一回事，看「密码敏捷性」。",
  sgn: {
    one: "一个抗量子签名就够。有几种抗量子签名、任选一种就行的也算。",
    both: "一笔账同时带一个传统签名（如 Ed25519）和一个抗量子签名，两个都要验证通过；再多带一个抗量子签名的，三个都要通过。",
    pqs: "一笔账同时带两种抗量子签名，两个都要验证通过。",
    proof: "一笔账带一个证明，证明自己知道某个秘密，没有签名。",
    classical: "主网只收传统签名。测试网上已有抗量子签名的，也同时算进测试网用的那一类。",
    unknown: "没找到能说明这一点的代码或文档，或者还没有能签名的网络。",
  },
  ssf_note: "一条链写了两种方案就各算一次，所以各项相加可以超过总数。",
  cap: "协议允许的币的最大数量，以项目方写的为准：一个数，或无上限（持续增发新币），或未核实。",
  terms: [["NIST", "美国国家标准与技术研究院，负责制定美国政府密码学标准的机构。", []], ["FIPS", "美国联邦信息处理标准，NIST 发布的带编号的正式标准，比如 ML-DSA 是 FIPS 204。", ["FIPS"]], ["抗量子密码", "设计上能抵御量子计算机攻击的算法，英文简称 PQC。", ["抗量子算法", "抗量子密码"]], ["先收集后解密", "有人今天先把加密数据存下来，等量子计算机能破解时再解密。它针对的是数据保密；对签名来说，风险是密钥被破解后有人能伪造签名。", ["先收集后解密"]], ["密钥建立", "双方商定一把共享密钥、用来加密通信的步骤；和签名不是一回事，签名证明的是谁授权了某件事。", ["密钥建立"]], ["CNSA 2.0", "美国国家安全局公布的、美国国家安全系统必须换用的算法清单，并按系统类型给出时间。", ["CNSA 2.0"]], ["先弃用，再禁用", "NIST 淘汰算法的两步：先是仍允许但不推荐，再是不再允许。", ["弃用", "禁用"]]],
});
const DF = DEFS[lang];
const CO = () => (lang === "zh" ? "：" : ": ");
const PAR = (s) => (lang === "zh" ? `（${s}）` : ` (${s})`);
/* a "·" right after a closing bracket in Chinese text stays on that line (a word joiner), so no line starts with it */
const T = (o) => { const t = o == null ? "" : (typeof o === "string" ? o : (o[lang] || o.en || "")); return lang === "zh" ? t.replace(/([）」』】》)\]])·/g, "$1\u2060·") : t; };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
/* every box a reader types into (0.7.41): an iPhone's keyboard turned "usdt trc20" into "User trc20" and "trx" into "Tex" (tests/test_inputs.py) */
const RAW = 'autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"';
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return u; } };
/* a source link with no label of its own gets a plain name from its address, never the bare site name, so two sources
   on one site read differently (0.7.4 B12): a release, pull request, issue, commit or file on GitHub; a transaction or
   block on an explorer; otherwise the site and the page */
const srcAuto = (u) => {
  const zh = lang === "zh";
  try {
    const x = new URL(u), seg = x.pathname.split("/").filter(Boolean).map(decodeURIComponent), h = host(u);
    if (h === "github.com" && seg.length >= 4) {
      const [own, rp, kind, id] = seg, rest = seg.slice(4), repo = zh ? `${own}/${rp}` : rp;
      if (kind === "releases" && id === "tag" && rest[0]) return zh ? `${repo} 发布页 ${rest[0]}` : `${repo} release ${rest[0]}`;
      if (kind === "pull") return zh ? `${repo} PR #${id}` : `${repo} pull request #${id}`;
      if (kind === "issues") return zh ? `${repo} 议题 #${id}` : `${repo} issue #${id}`;
      if (kind === "discussions") return zh ? `${repo} 讨论 #${id}` : `${repo} discussion #${id}`;
      if (kind === "commit") return zh ? `${repo} 提交 ${id.slice(0, 7)}` : `${repo} commit ${id.slice(0, 7)}`;
      if ((kind === "blob" || kind === "tree") && rest.length) return zh ? `${repo} 代码「${rest[rest.length - 1]}」` : `${repo} code: ${rest[rest.length - 1]}`;
    }
    if (h === "github.com" && seg.length >= 2) return zh ? `${seg[0]}/${seg[1]} 代码库` : `${seg[1]} repository`;
    const i = txAt(seg);
    if (i >= 0 && seg[i + 1]) {
      const id = seg[i + 1].length > 14 ? seg[i + 1].slice(0, 10) + "…" : seg[i + 1];
      return /^b/i.test(seg[i]) ? (zh ? `${h} 区块 ${id}` : `${h} block ${id}`) : (zh ? `${h} 交易 ${id}` : `${h} transaction ${id}`);
    }
    return srcShort(u);
  } catch (e) { return u; }
};
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function fmtDate(d) {
  if (!d) return L("undated");
  let m;
  if ((m = /^(\d{4})-Q(\d)$/.exec(d))) return lang === "zh" ? `${m[1]} 年 Q${m[2]}` : `Q${m[2]} ${m[1]}`;
  if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d))) return lang === "zh" ? d : `${+m[3]} ${MON[+m[2] - 1]} ${m[1]}`;
  if ((m = /^(\d{4})-(\d{2})$/.exec(d))) return lang === "zh" ? `${m[1]}-${m[2]}` : `${MON[+m[2] - 1]} ${m[1]}`;
  return d;
}
const sortKey = (d) => d ? d.replace("-Q1", "-02").replace("-Q2", "-05").replace("-Q3", "-08").replace("-Q4", "-11").padEnd(10, "-15").slice(0, 10) : "0000";
const name = (c) => lang === "zh" && c.zh_name ? c.zh_name : c.name;
const list = (a) => a.length < 2 ? a.join("") : a.slice(0, -1).join(lang === "zh" ? "、" : ", ") + L("and") + a[a.length - 1];
/* a label with a definition: hover, focus or tap shows it */
/* a short term ("nb") is kept on one line inside a heading on wide screens; a long one wraps like any text */
const nb = (label) => String(label).replace(/<[^>]*>/g, "").length <= (lang === "zh" ? 10 : 24) ? " nb" : "";
const term = (label, def, title, cls) => `<span class="term${cls ? " " + cls : ""}${nb(label)}" tabindex="0" data-def="${esc(def)}"${title ? ` data-title="${esc(title)}"` : ""}>${label}</span>`;
/* the same, with the definition looked up by key when shown (keeps the repeated table rows small) */
const termRef = (label, ref, title, cls) => `<span class="term${cls ? " " + cls : ""}${nb(label)}" tabindex="0" data-ref="${ref}"${title ? ` data-title="${esc(title)}"` : ""}>${label}</span>`;
const refDef = (ref) => ref.split(".").reduce((o, k) => (o == null ? o : o[k]), DF);
/* an ⓘ whose definition is looked up at show time (DF path), with a link to its section of the method page */
const infoRef = (ref, title, scope) => `<span class="term i" tabindex="0" role="button" aria-label="${esc(title)}" data-ref="${ref}" data-title="${esc(title)}"${scope ? ` data-scope="${esc(L("scope_l")(scope) + (lang === "zh" ? "。" : "."))}"` : ""}>?</span>`;
/* a chain's icon: its project's own mark, served from this site (data/icons.json records each file's source); no icon, no placeholder */
const chainIcon = (c, sz) => c.icon ? `<img class="cic" src="${D.base}assets/icons/${c.id}.png" width="${sz || 20}" height="${sz || 20}" alt="" loading="lazy" decoding="async">`
  : `<span class="cic nic" style="--sz:${sz || 20}px" data-l="${esc((c.name || "?").charAt(0).toUpperCase())}" aria-hidden="true"></span>`;
/* 0.7.31: a chain is named the same way everywhere: its mark, then its name in the page's language. chainLab: the two together, chainLink: linked to
   its page, chainList: several side by side. chainById finds a chain by its id among the page's chains, else in its table of names */
const chainLab = (c, sz = 16) => `<span class="chl" style="--sz:${sz}px">${chainIcon(c, sz)}<span>${esc(name(c))}</span></span>`;
const chainLink = (c, sz, attrs = "") => `<a href="${chainURL(c.id)}"${attrs}>${chainLab(c, sz)}</a>`;
const chainList = (cs, sz, cls = "") => `<ul class="chs${cls ? " " + cls : ""}">${cs.map((c) => `<li>${chainLink(c, sz)}</li>`).join("")}</ul>`;
const chainById = (id) => (D.chains || []).find((c) => c.id === id) || (D.names && D.names[id] ? { id, name: D.names[id].en, zh_name: D.names[id].zh, icon: D.names[id].icon } : null);
/* a coin icon the host did not deliver (a 503 now and then, 12-16) becomes the letter the chains without an icon already show */
if (!PRE) {
  const letter = (i) => { if (!i.isConnected || !i.classList.contains("cic")) return; const id = (i.getAttribute("src") || "").replace(/^.*\/icons\//, "").replace(/\.png.*$/, ""), c = D.chains.find((x) => x.id === id);
    const s = document.createElement("span"); s.className = "cic nic"; s.style.setProperty("--sz", (i.getAttribute("width") || 20) + "px"); s.dataset.l = ((c && c.name) || id || "?").charAt(0).toUpperCase(); s.setAttribute("aria-hidden", "true"); i.replaceWith(s); };
  document.addEventListener("error", (e) => { if (e.target && e.target.tagName === "IMG") letter(e.target); }, true);
  document.querySelectorAll("img.cic").forEach((i) => { if (i.complete && !i.naturalWidth && i.currentSrc) letter(i); });
}
const info = (def, title, under) => `<span class="term i" tabindex="0" role="button"${under ? ` data-under="${under}"` : ""} aria-label="${esc(title)}" data-def="${esc(def)}" data-title="${esc(title)}">?</span>`;
const stageName = (s) => L("stage_names")[s];
const stageTitle = (s) => `${L("stage_word")} ${s} · ${stageName(s)}`;
/* a largest-coin link read aloud: the chain first, then its stage (比特币 BTC：阶段 2 · 已有提案) */
const nameTk = (c) => c.ticker ? `${name(c)} ${c.ticker}` : name(c); /* a network without a coin of its own (Tempo) has no ticker */
const hotLabel = (c) => lang === "zh" ? `${nameTk(c)}：阶段 ${c.stage} · ${stageName(c.stage)}` : `${nameTk(c)}: stage ${c.stage} · ${stageName(c.stage)}`;
const stageTerm = (s) => term(esc(stageName(s)), DF.stage[s], stageTitle(s));

/* The stage everywhere: a color badge with the number and name, plus a six-cell bar. */
const badge = (s) => `<span class="badge s${s}"><b>${s}</b>${esc(stageName(s))}</span>`;
const badgeTerm = (s) => term(badge(s), DF.stage[s], stageTitle(s), "plain");
function bar6(s) {
  let h = `<span class="bar6 s${s}" role="img" aria-label="${esc(stageTitle(s))}">`;
  for (let i = 0; i <= 5; i++) h += `<i${i <= s ? ' class="on"' : ""}></i>`;
  return h + "</span>";
}
const stageCell = (s, withTerm) => `<div class="stagecell">${withTerm ? badgeTerm(s) : badge(s)}${bar6(s)}</div>`;
/* where the evidence behind a stage 4 or 5 rating stops; the stage itself is unchanged */
/* a chain can name a flag more exactly (data/chains.json flag_label, e.g. Raqcoin's "Rainbow, own parameters") */
/* milestone types take the color of the stage they point to */
/* 0.7.14 (A8): a mainnet step that is only planned (the chain has no post-quantum signatures on mainnet yet) is tagged Planned, never Mainnet */
const typeKey = (m) => (m.plan ? "planned" : m.type);
const TYPE_STAGE = { research: 1, proposal: 2, code: 2, testnet: 3, mainnet: 4, wallet: 4, thirdparty: 0, tracker: 0, network: 0 };

/* a chain's own scheme name (slab) replaces the standard chip of that scheme, so the chip and the status line say the same */
const CHIP_SCHEME = { fips204: "mldsa", falcon: "falcon", fips205: "slhdsa", sphincs: "slhdsa", xmss: "xmss" };
function chips(ids, slab, ch) { /* ch: the chain, so a scheme it does not use says so here too, after the ones it uses */ const at = (k) => { const i = ch ? ch.schemes.findIndex(([x]) => x === CHIP_SCHEME[k]) : -1; return i < 0 ? 99 : i; };
  return `<span class="chips">${[...ids].sort((a, b) => at(a) - at(b)).map((k) => { const c = D.chips[k], own = slab && slab[CHIP_SCHEME[k]]; return termRef(`<span class="chip ${c.tone}">${esc(withRole(own ? T(own) : T(c), ch || {}, CHIP_SCHEME[k]))}</span>`, "chips." + k, own ? T(own) : T(c), "plain"); }).join("")}</span>`; }
function kindKey(c) { return c.category === "pre_mainnet" ? "k_early" : (c.kind === "native" ? "k_native" : "k_upgrading"); }
const kindTerm = (c) => termRef(esc(L(kindKey(c))), kindKey(c), L(kindKey(c)));
/* C3 (0.7.4): a chain with no mainnet yet says which network is running */
/* its own source answers and shows no new block: that is a reading, not a failed check (0.7.61, Bittensor on 30 December) */
const stLab = (c) => c.net.status === "unknown" && c.net.block.ok ? L("st_late") : L("st_" + c.net.status + (c.netw === "testnet" && /^(ok|quiet)$/.test(c.net.status) ? "_t" : ""));
const statusTerm = (st, c) => termRef(esc(c ? stLab(c) : L("st_" + st)), c && stLab(c) === L("st_late") ? "st_late" : "st_" + st, c ? stLab(c) : L("st_" + st));
const ICON_SEARCH = `<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M11 11l3.5 3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
const ICON_GO = `<svg class="go" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/* text pages from data/pages/*.json (built only when their file exists), by menu group */
/* 0.7.28 (老板 12-21: the card was too dense): the home answer ends on one link, the full list with sources; the other answer pages
   and the status list are linked from the footer, the chain pages and the list page itself */
const ANS_LIST = "quantum-resistant-blockchains";
/* 0.7.27: on a chain page, the answer pages that list this chain (build_site.chain_answer_links) */
const ansMore = () => { const ps = ((D.extra || {}).pages || []).filter((x) => (D.more || []).includes(x.slug)); return ps.length ? `<nav class="row-btns" aria-label="${esc(L("ans_more"))}">${ps.map((x) => `<a class="btn" href="${href(x.slug + "/")}"><span>${esc(x.nav)}${SEP(x.nav) ? "\u00a0" : ""}→</span></a>`).join("")}</nav>` : ""; };
const tpages = (g) => ((D.extra || {}).pages || []).filter((x) => x.group === g && x.menu === undefined); /* 0.7.27: the answer pages stay out of the top menu (footer, home answer and chain pages link them) */

/* ---------- shared chrome ---------- */
/* the green dot beside Updates: the newest entry there is dated today or yesterday (the day 24 hours ago, or later; UTC, as the entries are) */
const hasNew = () => !!D.newest && D.newest >= new Date((PRE ? Date.parse(D.asof || D.checked) : Date.now()) - 864e5).toISOString().slice(0, 10);
function chrome(view) {
  VIEW_NOW = view;
  /* 0.7.31 (P205): Updates and Quantum attention are entries of their own, right after Tracker; the other three are dropdowns in the header bar, grouped lists behind the menu button on narrow screens */
  const ex = D.extra || {};
  const groups = [
    /* 0.7.32: the pages that sort the same chains another way stand with the list they are taken from. 0.7.56: the pages that answer one question (the list, privacy coins, layer 2s, ...) left the menu: /topics/ holds them all, one row each */
    ["tracker", [["#chains", "ng_chains"], ["quantum-address-check/", "ac_go"], ["compare/", "cmp_title"], ["make/?k=board", "mk_title"],
      ex.milestones && ["milestones/", "ng_timeline"]]],
    ["research", [...(ex.pages || []).filter((x) => x.menu).map((x) => [x.slug + "/", null, x.menu]), ex.designers && ["designers/", "nav_designers"], ["method/", "nav_method"], ["data/", "ng_data"], ex.official && ["official/", "nav_official"]]],
    /* 0.7.56: the disclaimer and the listing rules left the menu; the footer holds both */
    ["about", [["about/", "nav_about"]]],
  ].map(([g, items]) => [g, items.concat(tpages(g).filter((x) => x.slug !== "quantum-address-check").map((x) => [x.slug + "/", null, x.nav])).filter(Boolean)]);
  const here = (p) => !p.startsWith("#") && (view === p.replace(/\/(\?.*)?$/, "") || (p === "topics/" && !!D.doc && !!D.doc.topic)); /* 0.7.60: an article lights the entry of the list it is in */
  const navA = ([p, k, raw]) => p.startsWith("#")
    ? `<a href="${href("")}${p}" data-sec="${p.slice(1)}">${esc(L(k))}</a>`
    : `<a href="${href(p)}"${here(p) ? ` aria-current="${p === "topics/" && view !== "topics" ? "true" : "page"}"` : ""}>${esc(raw || L(k))}</a>`;
  /* 0.7.14 (A1): a flame (own line icon) beside "Attention" only while the last 7 days are at least twice the 52-week average; its label says why */
  const HOT_X = 2, flame = D.att_x >= HOT_X ? `<svg class="flame" width="18" height="18" viewBox="0 0 24 24" role="img" aria-label="${esc(L("flame_t")(D.att_x))}"><g class="fl-o"><path d="M12 23c-4 0-7-3-7-7 0-3 2-5 3-7 1-2 2-3 2-6 3 1 5 4 5 7 1-1 2-2 2-3 2 2 3 4 3 7 0 5-4 9-8 9z"/></g><g class="fl-i"><path d="M12 23c-3 0-4-2-4-4 0-2 2-3 2-5 0-1 1-2 1-3 2 1 3 3 3 5 1-1 1-1 2-2 1 1 2 3 2 5 0 3-3 4-6 4z"/></g></svg>` : "";
  const att = ex.attention ? `<a class="ng-a"${flame ? ` data-w="${esc(L("flame_w")(D.att_x))}"` : ""} href="${href("attention/")}"${here("attention/") ? ' aria-current="page"' : ""}>${esc(L("nav_att_s"))}${flame}</a>` : ""; /* the bar says "Attention" (the full name clips the site name at 1000 to 1059 px); the page itself keeps the full name */
  /* what the posts on X say is one view of Updates, so both addresses light this entry */
  /* 0.7.63: both marks stand at the shoulder of their word, the words of the menu keep one left edge; purple says "new", green is kept for a network that runs */
  const upd = D.has_changes ? `<a class="ng-a" data-w="${esc(L("new_dot"))}" href="${href("changes/")}"${view === "x" ? ' aria-current="true"' : here("changes/") ? ' aria-current="page"' : ""}>${esc(L("nav_changes"))}<span class="q-dot" role="img" aria-label="${esc(L("new_dot"))}"${hasNew() ? "" : " hidden"}></span></a>` : "";
  const navG = groups.map(([g, items]) => `<div class="ng"><button type="button" class="ng-b" aria-expanded="false" aria-controls="ng-${g}"${items.some(([p]) => here(p)) ? " data-cur" : ""}>${esc(L("ng")[g])}${ICON_CHEV}</button><div class="ng-pop" id="ng-${g}" hidden>${items.map(navA).join("")}</div></div>`);
  const top = [upd, att].filter(Boolean);
  put("nav", navG[0] + top.map((x) => `<div class="ng">${x}</div>`).join("") + navG.slice(1).join(""));
  put("mnav", (top.length ? `<div class="mg mg-top">${top.map((x) => x.replace("ng-a", "mg-a")).join("")}</div>` : "") + groups.map(([g, items]) => `<div class="mg" role="group" aria-labelledby="mg-${g}"><span class="mg-h" id="mg-${g}">${esc(L("ng")[g])}</span>${items.map(navA).join("")}</div>`).join(""));
  if (!PRE) document.querySelectorAll(".q-dot").forEach((d) => { d.hidden = !hasNew(); }); /* the page was drawn on the build's clock */
  /* one line under the header on every page: the single "data as of" date, with the network check labelled apart */
  /* 12-03: no "Updated" pill in the header (the dates are on each page and in /method/#dates) */
  const ext = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${esc(t)}\u00a0↗</a>`;
  const loc = (u, t) => `<a href="${u}">${esc(t)}</a>`;
  const [h1, h2, h3, h4] = L("f_h");
  /* text pages in the footer: by their "foot" column, else by menu group (research → cite, about → about) */
  const FOOT_OF = { research: "cite", about: "about" };
  const tp = (col) => ((D.extra || {}).pages || []).filter((x) => (x.foot || FOOT_OF[x.group]) === col).map((x) => loc(href(x.slug + "/"), x.nav));
  const col = (h, links) => `<nav class="fcol mf" aria-label="${esc(h)}"><div class="mf-h"><h2>${esc(h)}</h2>${mfB(h)}</div><ul>${links.filter(Boolean).map((a) => `<li>${a}</li>`).join("")}</ul></nav>`;
  /* one bar (12-03: no brand or version label; the credit line below names the site): the four main links, and "More" holding every other link
     (0.7.25: not the four again); then one fine line */
  put("foot", `
    <div class="fbar">
      <nav class="fmain" aria-label="${esc(L("f_main"))}">${loc(href("method/"), L("nav_method"))}${loc(href("data/"), L("f_api"))}${loc(href("about/"), L("nav_about"))}${loc(href("about/") + "#contact", L("f_contact"))}</nav>
      <details class="dsc fmore"><summary>${esc(L("f_more"))}${ICON_CHEV}</summary>
    <div class="fcols">
      ${col(h1, [loc(href("disclaimer/"), L("nav_disc")), ...tp("about"), ext(URL_X, "X · @balance0014")])}
      ${col(D.extra && (D.extra.designers || D.extra.official) ? L("f_h2") : h2, [D.extra && D.extra.milestones ? loc(href("milestones/"), L("ng_timeline")) : "", D.extra && D.extra.official ? loc(href("official/"), L("nav_official")) : "", D.extra && D.extra.designers ? loc(href("designers/"), L("nav_designers")) : "", D.extra && D.extra.attention ? loc(href("attention/"), L("nav_att")) : "", `<a href="${D.base}data/chains.csv">${esc(L("f_csv"))}</a>`, `<a href="${D.base}data/stage-history.csv">${esc(L("f_hist"))}</a>`, loc(href("x/"), L("nav_x")), D.has_changes ? loc(href("changes/"), L("nav_changes")) : "", ...tp("data"), loc(href("compare/"), L("cmp_title")), loc(href("view/"), L("ans_go")), `<a href="${D.base}llms.txt">llms.txt</a>`])}
      ${col(h3, [ext(URL_FIX, L("foot_btn_fix")), ext(URL_SUBMIT, L("foot_btn_submit")), ext(URL_LOG, L("f_fixlog")), ext(URL_ASK, L("ct")[2][0]), ext(URL_INTEGRATE, L("f_integrate")), ext(URL_BUG, L("err_l")), ext(URL_VULN, L("ab_private_l")), `<a href="${URL_MAIL}">${esc(L("f_mail"))}</a>`, ext(REPO, L("f_repo"))])}
      ${col(h4, [...tp("cite"), loc(href("method/") + "#cite", L("foot_cite_link")), loc(href("data/") + "#license", L("f_lic")), loc(href("method/") + "#versions", L("mv_h")), ext(blob("CHANGELOG.md"), L("foot_log"))])}
    </div>
      </details></div>
    <p class="fine fcredit"><span>${lang === "zh" ? "出处：" : "Data: "}<a href="${href("")}">${esc(L("brand_name"))}</a> · <a href="${REPO}" target="_blank" rel="noopener">github.com/Balance0014/post-quantum-blockchains</a></span>
      <span>${esc(L("f_by"))}<a href="${URL_X}" target="_blank" rel="noopener">${esc(L("f_onx"))}</a> · <a href="${href("data/")}#license">${esc(L("f_terms"))}</a></span></p>`); /* 12-03: a plain statement, not a link */
}

/* ---------- home ---------- */
const CATS = ["needs_upgrade", "native", "pre_mainnet"];
const CAT_ORDER = { needs_upgrade: 0, native: 1, pre_mainnet: 2 };
const NETS = ["ok", "quiet", "stalled", "unknown", "old"];
/* 0.7.4 (12-09): a status is only as good as its check. Once a chain's last check is more than 36 hours old, it shows no
   status ("Running" or otherwise), only the day it was checked; counted from now, in the browser and when prerendering */
const NET_MAX_H = 36;
/* a chain whose status is "unknown" shows the last block it ever gave as old, never as the latest: days since that block, or 0 when it is under a day old */
const oldDays = (c) => (c.net.st0 || c.net.status) === "unknown" && c.net.block.ok && c.net.block.age >= 1440 ? Math.floor(c.net.block.age / 1440) : 0;
const blkT = (t) => t ? t.slice(0, 16).replace("T", " ") + " UTC" : "";
/* 12-10: counted from the start of the patrol run (net.run), the same moment for every chain, so the home filter's counts
   and every chain page change together; a chain's own check time (q) differs by up to half an hour within one run */
for (const c of D.chains || []) if (c.net && (c.net.run || c.net.q) && Date.now() - Date.parse(c.net.run || c.net.q) > NET_MAX_H * 36e5) { c.net.st0 = c.net.status; c.net.status = "old"; }
/* the prerendered markup was drawn with the build's clock: when the visitor's clock puts the check on the other side of 36
   hours (the site was not rebuilt since), draw the page again instead of keeping a status that no longer holds */
/* (a chain page's status stands in its Basics, .dot) */
if (HYD && document.querySelector("#app :is(.sdot, [data-live] > .dot)") && D.chains.some((c) => c.net && c.net.status === "old") !== !!document.querySelector("#app :is(.sdot, [data-live] > .dot).old")) HYD = false;
/* the home filters (12-18). Signature family: the families a chain has chosen (sig_scatter.py families_of, c.sfam), the same rows and
   counts as the family table; a link made before this used the scheme names, which still open the family they belong to ("own design"
   was the three chains with a proof instead of a signature, and Abelian, which is lattice-based). Standard status: NIST's track for each scheme (c.ssf) */
const SFAMS = ["lattice", "hash", "multivariate", "code", "isogeny", "mpcith", "symmetric", "notsig", "none"];
const FAM_OLD = { mldsa: "lattice", falcon: "lattice", slhdsa: "hash", hash: "hash", other: "notsig", own: "notsig" };
const STATUSES = ["std", "sel", "hash", "round3", "dropped", "var", "custom", "none"];
const ssLab = (v) => v === "none" && lang !== "zh" ? L("v_none") : L("ss")[v]; /* the words of L("ss"): the same on rows, chain pages, the map and here */
const SCHEME = { mldsa: "ML-DSA", falcon: "Falcon", slhdsa: "SLH-DSA", xmss: "XMSS", wots: "WOTS+", rainbow: "Rainbow", uov: "UOV", sqisign: "SQIsign" };
const hasSS = (c, v) => c.schemes.some(([, st]) => st === v);
const COVS = ["default", "optin", "contract", "validators", "testnet", "none"];
const MIGS = ["native", "available", "testnet", "planned", "none", "unknown", "noscheme"];
const AUDITS = ["audited", "partial", "none_found", "unknown", "na"];
const AGILS = ["yes", "fork", "unknown"];
const SGNS = ["one", "both", "pqs", "proof", "classical", "unknown"]; /* how many signatures one payment carries: scripts/signed_by.py FILTER */
/* a chain with no migration value is either one with no scheme yet (nothing to migrate to) or one nobody has settled; no audit value is "unclear" from
   stage 3 (there is code to audit), "not applicable" before it */
const migOf = (c) => c.mig ? c.mig.value : (c.ssf || []).includes("none") ? "noscheme" : "unknown";
const auditOf = (c) => c.audit || (c.stage >= 3 ? "unknown" : "na");
/* the two rows where one chain can sit in several options; every other row puts each chain in exactly one */
const MULTI = ["ss", "fam", "sgn"];
const VIEWS = ["use", "close", "move", "quiet", "custom", "claim"];
/* the Sort menu (12-03): six orders; the column headers add the reverse of theirs (stage_a, prog_a, name_d), and links made
   before 12-03 may still carry n90, so those stay valid in the address */
const SORTS = ["default", "stage_d", "since_d", "since", "prog", "name"], SORTS_ALL = [...SORTS, "stage_a", "prog_a", "name_d", "n90"];
const SORT_ASC = ["stage_a", "since", "prog_a", "name"];
/* every filter: its values, the label of each value, and the test a chain must pass */
/* token economics (data/token-economics.json): consensus group, supply cap and issuance, each with its source */
/* tag names and definitions come with the data (vocab), word for word; a chain the file does not cover gets no tags */
const EV = (g) => (D.econ_vocab && D.econ_vocab[g]) || {};
const CONS_OFF = ["Rollup", "PoM"]; /* not consensus mechanisms: shown on the chain page as a sentence, never as a filter option */
const CONS = Object.keys(EV("consensus")).filter((v) => !CONS_OFF.includes(v)), ISSUES = Object.keys(EV("issuance"));
const evLab = (g, v) => (EV(g)[v] || {})[lang] || v;
const evDef = (g, v) => (EV(g)[v] || {})["def_" + lang] || "";
const consOf = (c) => c.econ ? c.econ.cons.v : null;
const issueOf = (c) => c.econ ? c.econ.issue.v : null;
const econTip = (g, x) => [evDef(g, x.v), x.src ? L("econ_src")(srcAuto(x.src), "") : ""].filter(Boolean).join("\n");
/* zh also gives the round figure in 万, 亿 or 万亿 */
function bigZh(n) {
  const [u, w] = n >= 1e12 ? [1e12, "万亿"] : n >= 1e8 ? [1e8, "亿"] : n >= 1e4 ? [1e4, "万"] : [0, ""];
  if (!u) return "";
  const r = +(n / u).toFixed(n / u >= 100 ? 0 : 2);
  return L("cap_about")(r + " " + w, Math.abs(r * u - n) < 0.5);
}
/* the chain's own name for its consensus, when it adds something to the group name */
function consName(c) {
  const n = T(c.consensus), v = c.econ.cons.v;
  const lab = evLab("consensus", v);
  /* zh T() puts a word joiner before a dot after a closing bracket (）\u2060·): strip it with the dot, or the row read 「权益证明（PoS） · · AptosBFT」 */
  if (n && n.startsWith(lab)) return n.slice(lab.length).replace(/^[\s\u2060]*[·,，][\s\u2060]*/, "").trim();
  return n && n !== v ? n : "";
}
function capText(c) {
  const v = c.econ.cap.v;
  if (c.econ.cap.nocoin) return L("cap_nocoin");
  if (v === null) return L("cap_none");
  if (v === "unverified") return L("cap_unver");
  const z = lang === "zh" ? bigZh(v) : "";
  return `${c.econ.cap.approx ? L("cap_approx") : ""}${v.toLocaleString("en-US")} ${c.ticker}${z}`;
}
/* two post-quantum signatures: which chains pair the same kind of mathematics and which pair two (scripts/signed_by.py maths) */
/* a list named after what a payment carries says that it can, not that every payment does: both chains with two post-quantum signatures offer them as a choice (0.7.53; tests/test_signed_by.py) */
const inTitle = (k, v) => k === "sgn" ? L("sgn_t")[v] : F[k].lab(v);
const sgnMath = () => [["same", "sgn_same"], ["different", "sgn_diff"]].map(([m, k]) => [k, (D.chains || []).concat(D.watch || []).filter((c) => (c.sgm || []).includes(m)).map(name)]).filter(([, l]) => l.length).map(([k, l]) => L(k)(l.join(lang === "zh" ? "、" : ", "))).join("") || L("sgn_math");
const F = {
  cat: { vals: CATS, lab: (v) => L("cat")[v], def: (v) => DF.cat[v], test: (c, v) => c.category === v },
  scope: { vals: ["top", "other"], lab: (v) => L("scope")[v], def: (v) => DF.scope[v], test: (c, v) => c.scope === v },
  stage: { vals: [0, 1, 2, 3, 4, 5], lab: (v) => stageTitle(v), def: (v) => DF.stage[v], test: (c, v) => c.stage === v },
  design: { vals: ["native", "upgraded", "notyet"], lab: (v) => L("design")[v], def: (v) => DF.design[v], test: (c, v) => c.design === v },
  ss: { vals: STATUSES, lab: (v) => (v === "none" ? L("sfam").none : ssLab(v)), /* the same 34 chains have the same name in both rows */ def: (v) => DF.ss[v], test: (c, v) => (c.ssf || []).includes(v) },
  cov: { vals: COVS, lab: (v) => L("cov")[v], def: (v) => DF.cov[v], test: (c, v) => c.cov === v },
  fam: { vals: SFAMS, lab: (v) => L("sfam")[v], def: (v) => DF.sfam[v], test: (c, v) => (c.sfam || []).includes(v) },
  sgn: { vals: SGNS, lab: (v) => L("sgn")[v], def: (v) => DF.sgn[v] + (v === "pqs" ? sgnMath() : ""), test: (c, v) => (c.sgn || []).includes(v) },
  mig: { vals: MIGS, lab: (v) => L("mig_s")[v], def: (v) => DF.mig[v], test: (c, v) => migOf(c) === v },
  audit: { vals: AUDITS, lab: (v) => L("audit")[v], def: (v) => DF.audit[v], test: (c, v) => auditOf(c) === v },
  agility: { vals: AGILS, lab: (v) => L("agility")[v], def: (v) => DF.agility[v], test: (c, v) => (c.agility || "unknown") === v },
  net: { vals: NETS, lab: (v) => L("st_" + v), def: (v) => DF["st_" + v], test: (c, v) => c.net.status === v },
  view: { vals: VIEWS, lab: (v) => L("view")[v], def: () => DF.view, test: (c, v) => VIEW[v](c) },
  /* consensus (12-03): one row of options like the others, the common kinds (five chains or more) by count, the rest in "Other";
     a link with a rarer kind (cons=Hybrid) still filters to it */
  cons: { vals: [...CONS, "other"], lab: (v) => v === "other" ? L("cons_other") : evLab("consensus", v), def: (v) => v === "other" ? consOtherDef() : evDef("consensus", v),
    test: (c, v) => v === "other" ? !consMain().includes(consOf(c)) : consOf(c) === v },
  issue: { vals: ISSUES, lab: (v) => evLab("issuance", v), def: (v) => evDef("issuance", v), test: (c, v) => issueOf(c) === v },
  /* only from the burn tag in a row; there is no filter group for it */
  burn: { vals: ["true"], lab: (v) => evLab("burn", v), def: (v) => evDef("burn", v), test: (c, v) => !!c.econ && c.econ.burn.v === v },
};
const VIEW = {
  use: (c) => c.stage >= 4, close: (c) => c.stage === 3, move: (c) => c.prog.n90 > 0,
  quiet: (c) => c.rank != null && c.stage <= 1 && !c.prog.y1,
  custom: (c) => hasSS(c, "custom") || hasSS(c, "var"), claim: (c) => c.claim,
};
/* "scope" (the top N) has no filter row: the stage chart sets it, and its chip removes it */
const MAIN_F = ["cat", "stage"], MORE_F = ["ss", "fam", "sgn", "mig", "audit", "agility", "net", "issue"]; /* consensus: a menu in the first rows (rule L) */
const KEYS = [...MAIN_F, ...MORE_F, "cons", "scope", "burn", "view"];
/* 0.7.25: the availability row went (it repeated the stage). A link made before opens the same chains where the stage says the same thing, and is read without that filter where it does not */
const OLD_OPT = { "cov=default": ["stage", 5], "cov=testnet": ["stage", 3] };
const DEFAULT = Object.assign(Object.fromEntries(KEYS.map((k) => [k, null])), { q: "", sort: "default" });
const state = Object.assign({}, DEFAULT);
/* the one default order (0.7.4, 12-09), on phones and desktops, in every group and list: big chains first (market-cap rank);
   chains with no rank after them, by stage (highest first), then the newest milestone first. build_site.py prerenders the
   home table in the same order (default_key) */
const progKey = (c) => (c.prog.last ? sortKey(c.prog.last.date) : "0000");
const bigFirst = (a, b) => (a.rank || 9999) - (b.rank || 9999) || b.stage - a.stage || progKey(b).localeCompare(progKey(a)) || a.name.localeCompare(b.name);
/* 0.7.16: the default order keeps the groups (needs upgrading, post-quantum native, not on mainnet yet) and orders each by its own key, from one table:
   "mcap" market cap, biggest first (no rank after the ranked, then name); "gen" the date the chain began with post-quantum signatures from genesis
   (pq_mainnet_since, basis genesis), oldest first, no date last, then name; "name" A to Z. Under every filter, on phone and desktop, in both languages.
   build_site.py ORDER_KEY is the same table, and the tests read this one */
const ORDER_KEY = { needs_upgrade: "mcap", native: "gen", pre_mainnet: "name" };
const genOf = (c) => (c.since && ["genesis", "relaunch"].includes(c.since.basis) ? c.since.date : ""); /* a native chain that restarted counts from the network it runs now */
const byName = (a, b) => a.name.localeCompare(b.name, "en"); /* 0.7.31: by the English name on both languages' pages: the 14 Chinese names stood in one block, at the top or the end by the reader's system */
const CMP = {
  mcap: (a, b) => (!a.rank - !b.rank) || (a.rank || 0) - (b.rank || 0) || byName(a, b),
  gen: (a, b) => (!genOf(a) - !genOf(b)) || genOf(a).localeCompare(genOf(b)) || byName(a, b),
  name: byName,
};
const defaultOrder = (a, b) => CAT_ORDER[a.category] - CAT_ORDER[b.category] || CMP[ORDER_KEY[a.category]](a, b);
/* search text: names, ticker, algorithm and labels, plus the older names of each family (Dilithium, SPHINCS+, FN-DSA) */
const FAM_WORDS = { mldsa: "ml-dsa dilithium", falcon: "falcon fn-dsa", slhdsa: "slh-dsa sphincs", hash: "hash xmss wots winternitz", other: "", none: "" };
/* search: every box (the home "Check a coin" box, the table filter, the 404 page) uses PQSearch.find in search.js, which
   build_site.py puts in front of this file: the same words give the same chains in the same order on every page */
const norm = PQSearch.norm, isAddr = PQSearch.isAddr;
/* the coins with no page of their own and why (build_site.py puts them in front of this file): [rows, reasons] */
const LEFT = typeof PQ_LEFT === "undefined" ? [[], []] : PQ_LEFT;
/* the families by name, in both languages (格, 多变量, 哈希, lattice, multivariate), and the schemes a chain uses */
const SFAM_WORDS = { lattice: "lattice lattice-based 格 格密码 基于格的签名", hash: "hash-based 哈希 哈希签名 基于哈希的签名", multivariate: "multivariate 多变量 多变量签名", code: "code-based 编码 编码密码", isogeny: "isogeny-based 同源 同源密码", mpcith: "mpc-in-the-head", symmetric: "symmetric-based", notsig: "proof stark 证明 用证明代替签名", own: "", none: "" };
const hayText = (c) => c._hayT || (c._hayT = !c.algo ? "" : [c.algo.en, c.algo.zh, ...(c.chips || []).map((k) => `${D.chips[k].en} ${D.chips[k].zh}`), ...(c.fam || []).map((f) => FAM_WORDS[f]), ...(c.sfam || []).map((f) => SFAM_WORDS[f]), ...(c.schemes || []).map(([k]) => SCHEME[k] || "")].join(" | "));
const FOUND = new Map();
/* {hits: [{c, tier}], go, exact, guess} for a query, kept for the few queries in use (the table's and the box's) */
function find(q) {
  const k = String(q || "").slice(0, 80);
  if (!FOUND.has(k)) { if (FOUND.size > 16) FOUND.clear(); const r = PQSearch.find(D.chains.concat(D.watch || []), k, { lang, hay: hayText, tokens: LEFT[0] }); r.pos = new Map(r.hits.map((h, i) => [h.c.id, i])); FOUND.set(k, r); }
  return FOUND.get(k);
}
/* the listed chain a typed name means, by the same rule as Enter in the home box; null when it names none */
const chainNamed = (t) => { const g = norm(t) && find(t).go; return (g && D.chains.find((c) => c.id === g.id && listed(c))) || null; };
const hitQ = (c, q) => !norm(q) || find(q).pos.has(c.id);
/* a chain's line: native (post-quantum from the start, launched or not) or upgrading */
/* the stage's name beside the number in a list of suggestions (it said "upgrading" even for a chain with nothing public) */
const lineTag = (c) => `<span class="ln st">${esc(stageName(c.stage))}</span>`;
/* "did you mean": the names closest to a query that matched nothing */
const suggest = (q, cs) => PQSearch.suggest(cs || D.chains.concat(D.watch || []), q);
/* the closest names as links to their pages, for a search that found nothing (the box and its button; the 404 page has a copy in build_site.py) */
const dymHTML = (sug) => sug.length ? `<span class="dym">${esc(L("dym"))}${sug.map((c) => `<a href="${chainURL(c.id)}">${chainLab(c)} <span class="mono">${esc(c.ticker)}</span></a>`).join(" ")}</span>` : "";
const passes = (c, k, v) => k === "q" ? hitQ(c, v) : (v == null || F[k].test(c, v));
const matches = (c, over) => [...KEYS, "q"].every((k) => passes(c, k, over && k in over ? over[k] : state[k]));
/* 0.7.33: "4+5 · On mainnet" (view=use; 0.7.63: a plus, its number is that of the two added up) sits in the stage row, so it and a stage are one choice: pressing one lets go of the other, and each count is made without the other */
const ONE = (k, v) => (k === "stage" ? (state.view === "use" ? { view: null } : {}) : k === "view" && v === "use" ? { stage: null } : {});
const countWith = (k, v) => D.chains.filter((c) => matches(c, { ...ONE(k, v), [k]: v })).length;
/* A chain pending listing takes part in the filters on the fields it carries (build_site.py WATCH_KEYS): category, stage, standard status,
   family, migration and audit. A filter on a field it does not carry (consensus, network status, ...) leaves it out. */
const W_KEYS = ["cat", "stage", "ss", "fam", "mig", "audit"];
const passesW = (c, k, v) => v == null || (k === "q" ? hitQ(c, v) : W_KEYS.includes(k) && F[k].test(c, v));
const matchesW = (c, over) => [...KEYS, "q"].every((k) => passesW(c, k, over && k in over ? over[k] : state[k]));
const watchWith = (k, v) => (D.watch || []).filter((c) => matchesW(c, { ...ONE(k, v), [k]: v })).length;
const watchRows = () => (D.watch || []).filter((c) => matchesW(c));
/* "12 of 88": the listed chains only (0.7.25: the chains pending listing are counted in their own block under the table, not on this line) */
const countText = (n) => L("shown")(n, D.chains.length);
/* a number behind a heading is there when it says something new: with nothing filtered it is the same one as on "All" and in the line above (31 December) */
const allShown = (n, all = D.chains.length) => n === all ? " sr" : "";
/* an option with no chain at all, in the whole data, is not drawn; only the network-status row keeps its empty states (a chain can reach one any day) */
const optionN = (k, v) => { const key = k + "=" + v; if (!(key in OPT_N)) OPT_N[key] = D.chains.filter((c) => F[k].test(c, v)).length + (W_KEYS.includes(k) ? (D.watch || []).filter((c) => F[k].test(c, v)).length : 0); return OPT_N[key]; };
const OPT_N = {};
/* 0.7.63: a row is the full set: every chain stands under one of its options, so what is not audited or needs no move has a chip with its number too (from 0.7.25
   to 0.7.61 four options that repeated another row had none, and "6 + 41" beside "All 120" read as a mistake) */
const shownVals = (k) => F[k].vals.filter((v) => k === "net" || optionN(k, v) > 0);
/* 0.7.25: an option no rated chain has (only chains pending listing, or a network state no chain is in today) lists no row: its chip is hidden, and shown again while an address chooses it, so the link keeps working */
const RATED_N = {};
const ratedNone = (k, v) => { if (v == null) return false; const key = k + "=" + v; if (!(key in RATED_N)) RATED_N[key] = D.chains.filter((c) => F[k].test(c, v)).length; return RATED_N[key] === 0; };
/* 0.7.31: a list the reader sorted by date, stage or milestone says where each part begins: "of" gives a chain's group, "head" that
   group's heading and the order inside it (rev: the reverse sort). The groups come in the order the sort puts them */
const SGRP = {
  since: { of: (c) => (c.since ? 0 : c.stage >= 4 ? 1 : 2), head: (g, rev) => { const x = L("sg_since")[g]; return [x[0], x[rev ? 2 : 1] || x[1] || L("sg_cap")]; } },
  stage: { of: (c) => c.stage, head: (g, rev) => [L("sg_stage")(g, stageName(g)), g >= 4 ? L("sg_stage_o")[rev ? 1 : 0] : L("sg_cap")] },
  prog: { of: (c) => (c.prog.last ? 0 : 1), head: (g, rev) => { const x = L("sg_prog")[g]; return [x[0], x[rev ? 2 : 1] || L("sg_cap")]; } },
};
const SGRP_OF = { stage_d: ["stage"], stage_a: ["stage", 1], since_d: ["since"], since: ["since", 1], prog: ["prog"], prog_a: ["prog", 1] };
const isDefault = () => KEYS.every((k) => state[k] == null) && !state.q.trim();
function filtered() {
  const rows = D.chains.filter((c) => matches(c));
  const s = state.sort;
  /* 0.7.31: the day post-quantum signatures were first usable ("since"), the stage and the latest milestone sort in groups (SGRP),
     each with its heading; inside a group without a date of its own, and between equal dates, the largest market cap comes first */
  const und = SGRP.since.of, cap = CMP.mcap, sd = (a, b) => (a.since && b.since ? a.since.date.localeCompare(b.since.date) : 0);
  const pk = SGRP.prog.of;
  /* a search puts its best matches first, as the box lists them (改单 0.7.4: the first row is the chain the box opens) */
  if (s === "default" && norm(state.q)) { const pos = find(state.q).pos; rows.sort((a, b) => pos.get(a.id) - pos.get(b.id)); }
  else if (s === "default") rows.sort(state.view === "move" ? (a, b) => progKey(b).localeCompare(progKey(a)) || defaultOrder(a, b) : defaultOrder); /* a filter keeps the groups and the order inside them */
  /* stage, then within a stage the first usable date (newest first under ↓, oldest first under ↑), undated last */
  else if (s === "stage_d") rows.sort((a, b) => b.stage - a.stage || und(a) - und(b) || sd(b, a) || cap(a, b));
  else if (s === "stage_a") rows.sort((a, b) => a.stage - b.stage || und(a) - und(b) || sd(a, b) || cap(a, b));
  else if (s === "since_d") rows.sort((a, b) => und(a) - und(b) || sd(b, a) || cap(a, b));
  else if (s === "since") rows.sort((a, b) => und(a) - und(b) || sd(a, b) || cap(a, b));
  /* milestones: chains with none come last in both directions */
  else if (s === "prog") rows.sort((a, b) => pk(a) - pk(b) || progKey(b).localeCompare(progKey(a)) || cap(a, b));
  else if (s === "prog_a") rows.sort((a, b) => pk(a) - pk(b) || progKey(a).localeCompare(progKey(b)) || cap(a, b));
  else if (s === "n90") rows.sort((a, b) => b.prog.n90 - a.prog.n90 || progKey(b).localeCompare(progKey(a)) || defaultOrder(a, b));
  else if (s === "name") rows.sort(byName);
  else if (s === "name_d") rows.sort((a, b) => byName(b, a));
  return rows;
}
/* the view in the address bar: #chains?scope=top&stage=4 opens the table with those filters */
function stateQS() {
  const p = new URLSearchParams();
  for (const k of KEYS) if (state[k] != null) p.set(k, String(state[k]));
  if (state.q.trim() && !isAddr(state.q)) p.set("q", state.q.trim()); /* an address stays out of our address bar */
  if (state.sort !== "default") p.set("sort", state.sort);
  if (expanded) p.set("all", "1"); /* 0.7.8 §五.1: "Show all" is a step too */
  return p.toString();
}
function readHash() {
  Object.assign(state, DEFAULT); expanded = false;
  if (!location.hash.startsWith("#chains?")) return false;
  const p = new URLSearchParams(location.hash.slice(8));
  expanded = p.get("all") === "1";
  if (p.get("group") === "top") state.scope = "top"; /* links made before the scope filter */
  for (const k of KEYS) { const raw = p.get(k); if (raw == null) continue; const v = k === "stage" ? +raw : k === "fam" && FAM_OLD[raw] ? FAM_OLD[raw] : raw; if (F[k].vals.includes(v)) state[k] = v; }
  { const to = OLD_OPT["cov=" + p.get("cov")]; if (to && state[to[0]] == null) state[to[0]] = to[1]; }
  if (p.get("netw") === "testnet" && state.cat == null) state.cat = "pre_mainnet"; /* the row "Network type" went (the Category row says it); its links still open the same chains */
  if (p.get("q") || p.get("view") === "broken") state.q = (p.get("q") || "Raqcoin").slice(0, 80); /* 0.7.30: the view "broken" went; it held one chain, and its links still open that chain */
  if (SORTS_ALL.includes(p.get("sort"))) state.sort = p.get("sort");
  return true;
}
/* One rule for Back, on every page (12-16, replacing 0.7.8's "one step per click", which made Back press as many times as the
   reader had chosen, and the earlier "none", which lost every choice): the FIRST choice on a page (a filter, a sort, a range,
   a tab, a style, a chain added or removed, "show all") adds one history entry, marked in history.state as {pqv:1}; every
   later choice replaces that entry. So Back once returns the page to how it was on arrival (PLACE puts the scroll position
   back) and Back again leaves: a page never takes more than two presses. Going somewhere else (another page, a link to
   another section) is an ordinary step and returns to the same place. The address always says what is shown. Browsers
   refuse History calls past a rate (WebKit 100 calls in 10 s, Firefox 200), which a quick run of choices can reach: then the
   newest address is written a second later instead of the page failing */
let urlT = 0;
function setURL(u, choice) {
  clearTimeout(urlT);
  const going = OVL.skip ? OVL : PK.skip ? PK : null; /* an overlay's or an open list's entry is still going: after it (0.7.41: a type pressed on the posts page while the chain list was open was undone by it) */
  if (going) { const t = going.then; going.then = () => { if (t) t(); setURL(u, choice); }; return; }
  try {
    const s = history.state;
    if (OVL.cur && OVL.cur.pushed) { if (choice) OVL.cur.chosen = true; history.replaceState(s, "", u); OVL.cur.url = location.href; } /* inside an open sheet: its entry carries the choice (OVL.end) */
    else if (!choice || PRE || (s && s.pqv)) history.replaceState(s, "", u);
    else PLACE.push(u);
    if (!PRE) window.PQ_HASH = ""; /* a choice has written the address: the one the head script kept is over */
  } catch (e) { urlT = setTimeout(() => setURL(u, choice), 1000); }
}
function writeHash(choice) {
  const qs = stateQS(), to = qs ? "#chains?" + qs : location.hash.startsWith("#chains?") ? "#chains" : null;
  /* only when the address changes (Firefox refuses History calls past 200 in 10 s) */
  if (to && location.hash !== to) setURL(to, choice);
}
/* 0.7.43: a finger drags a panel away (x: to the right, else down). It follows the finger and never goes past its place, comes back when let
   go early or brought back, and is done when let go past o.at of its size or flicked. It starts only once the finger has gone 10 px clearly that way
   (o.k times more than across), within half a second and with one finger; o.can says whether this touch may drag at all. Nothing is done before the finger lifts */
/* 0.7.45: the dimmed page beside a menu or a sheet closes it however long the finger rests: held for half a second an iPhone sends no click, it
   picks the nearest word and offers to copy it (style.css keeps words there from being picked). A finger that moved is not a tap */
function offTap(el, shut) {
  let s = null;
  el.addEventListener("touchstart", (e) => { const t = e.touches[0]; s = e.target === el && e.touches.length === 1 ? [t.clientX, t.clientY] : null; }, { passive: true });
  el.addEventListener("touchend", (e) => { const t = e.changedTouches[0]; if (s && e.target === el && Math.hypot(t.clientX - s[0], t.clientY - s[1]) < 10) { if (e.cancelable) e.preventDefault(); shut(); } s = null; });
}
/* 0.7.50: a key of the filter sheet pressed while the sheet is still moving counts as the key the finger went down on. The sheet slides on under the finger, so the
   browser gives the click to whatever has come there by the time it lifts. 0.7.57: also when it starts to move only after the finger went down (the sheet grows a moment
   after its list was scrolled): the key was then left unpressed */
function initMovingPress() {
  let p = null;
  const moving = (el) => { for (let x = el; x && x !== document.body; x = x.parentElement) if (x.getAnimations && x.getAnimations().some((a) => a.playState === "running" && a.effect && a.effect.getKeyframes().some((k) => k.transform))) return true; return false; };
  document.addEventListener("pointerdown", (e) => { const b = e.isPrimary && !e.button && !(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) && e.target.closest("#fsheet button, #fsheet summary"); p = b ? { b, m: moving(b), top: b.getBoundingClientRect().top, x: e.clientX, y: e.clientY, t: e.timeStamp } : null; }, true);
  document.addEventListener("pointercancel", () => { p = null; }, true);
  document.addEventListener("click", (e) => {
    const q = p; p = null;
    if (!q || !e.isTrusted || !e.detail || q.b.contains(e.target) || !q.b.isConnected || e.timeStamp - q.t > 700 || Math.hypot(e.clientX - q.x, e.clientY - q.y) > 10) return;
    if (!q.m && Math.abs(q.b.getBoundingClientRect().top - q.top) < 3) return; /* it stayed where it was: the finger itself left it */
    e.preventDefault(); e.stopImmediatePropagation(); q.b.click();
  }, true);
}
function dragOff(el, o) {
  let s = null;
  const show = (d, ease) => { el.style.transition = ease && !reduced() ? "transform 180ms ease" : "none"; el.style.transform = d ? (o.x ? `translateX(${d}px)` : `translateY(${d}px)`) : ""; if (o.move) o.move(d, s); };
  const clean = () => { el.style.transition = el.style.transform = ""; };
  /* the finger's end can get lost (a call, a system window): the next touch anywhere, or coming back to the page, puts the panel in its place (0.7.44) */
  let put = null;
  const lost = (e) => { if (e.type === "touchstart" && e.touches.length > 1) return; put = e; end(false); };
  const watch = (on) => [["touchstart", document], ["visibilitychange", document], ["pageshow", window]].forEach(([k, w]) => w[on ? "addEventListener" : "removeEventListener"](k, lost, { capture: true, passive: true }));
  const end = (go) => { const on = s && s.on; s = null; if (!on) return; watch(false);
    if (!go) { show(0, true); setTimeout(() => { if (!s) el.style.transition = ""; }, 200); if (o.back) o.back(); }
    else if (o.keep) o.done(); /* it goes on by itself */
    else if (reduced()) { clean(); o.done(); } else { el.style.transition = "transform 160ms ease-out"; el.style.transform = o.x ? "translateX(100%)" : "translateY(100%)"; setTimeout(() => { clean(); o.done(); }, 160); } };
  const host = o.host || el;
  host.addEventListener("touchstart", (e) => { if (e === put) { put = null; return; } if (e.touches.length > 1) { end(false); return; } s = null; if (!o.can(e)) return; const t = e.touches[0]; s = { x: t.clientX, y: t.clientY, t: e.timeStamp, d: 0, on: false, size: o.x ? el.offsetWidth : el.offsetHeight, p: [] }; }, { passive: true });
  host.addEventListener("touchmove", (e) => {
    if (!s) return;
    if (e.touches.length > 1) { end(false); return; }
    const t = e.touches[0], dx = t.clientX - s.x, dy = t.clientY - s.y, a = o.x ? dx : dy, b = Math.abs(o.x ? dy : dx);
    if (!s.on) {
      if (Math.hypot(dx, dy) < 10) return;
      if (a <= 0 || a < b * (o.k || 1) || e.timeStamp - s.t > 500 || e.cancelable === false || String(getSelection())) { s = null; return; }
      s.on = true; watch(true); if (o.start) o.start();
    }
    if (e.cancelable) e.preventDefault();
    s.d = Math.max(0, a); s.p.push([e.timeStamp, a]); while (s.p.length > 1 && e.timeStamp - s.p[0][0] > 100) s.p.shift();
    show(s.d);
  }, { passive: false });
  host.addEventListener("touchend", (e) => {
    if (!s || !s.on) { s = null; return; }
    const p = s.p, l = p[p.length - 1], dt = l[0] - p[0][0], v = e.timeStamp - l[0] < 80 && dt > 0 ? (l[1] - p[0][1]) / dt : 0; /* px per ms at the end */
    end(v > -.2 && s.d > s.size * (o.at || .33) || s.d > 48 && v > .5);
  });
  host.addEventListener("touchcancel", () => end(false));
}
/* An open overlay (the phone's menu, the filter sheet, the share sheet) takes one history entry while it is open, so Back
   closes it; closed any other way (×, Escape, a tap outside, a link in it) the entry is taken away again with history.back(),
   and a link in it is followed once that has happened, so nothing is left behind. Choices made inside the filter sheet are
   written to its entry and carried to the page's own entry when it closes */
const OVL = {
  cur: null, skip: false, then: null, fix: null, kept: "",
  open(id, close, active) {
    if (PRE || OVL.cur || (active && !active())) return;
    if (OVL.skip) { const t = OVL.then; OVL.then = () => { if (t) t(); OVL.open(id, close, active); }; return; } /* the last one's entry is still going */
    const s = history.state, prior = !!(s && s.pqv);
    OVL.cur = { id, close, prior, pushed: false, chosen: false, rec: PLACE.snap() };
    try { history.pushState({ pqo: 1, pqv: prior ? 1 : 0 }, "", location.href); OVL.cur.pushed = true; } catch (e) { /* refused: it just will not close on Back */ }
  },
  /* the overlay was closed another way: take its entry away */
  end(id, then) {
    const o = OVL.cur;
    if (!o || o.id !== id) return;
    OVL.cur = null;
    if (!o.pushed) { if (then) then(); return; }
    const u = o.chosen ? location.href : null;
    OVL.skip = true;
    OVL.fix = () => { if (u) { if (o.prior) history.replaceState({ ...(history.state || {}), pqv: 1 }, "", u); else PLACE.push(u, o.rec); } };
    OVL.then = then || null;
    history.back();
    /* Back refused, rate-limited or nothing to go back to: no popstate would come, and skip would swallow every link for good */
    OVL.timer = setTimeout(() => { if (OVL.skip) OVL.done(); }, 500);
  },
  /* the entry of an overlay closed another way is gone (its popstate came, or 500 ms passed): run what waited for it */
  done() {
    clearTimeout(OVL.timer);
    OVL.skip = false; const f = OVL.fix, t = OVL.then; OVL.fix = OVL.then = null;
    if (f) f(); if (t) setTimeout(t, 30); /* a tick later: the browser has finished the traversal (WebKit put the scroll back over a fragment jump) */
  },
};
/* A filter picker's open list (pickInit) takes one history entry of its own, so Back closes the list first and then the sheet or the page
   as before. Closed any other way (a choice, Escape, a tap outside) the entry is taken away with history.back(), and what follows
   (a choice is written to the address) waits until that has happened, so a choice is still one step on the page. */
const PK = {
  cur: null, skip: false, then: null,
  open(close) {
    if (PRE || PK.cur) return;
    PK.cur = { close, pushed: false };
    try { const s = history.state; history.pushState({ ...(s || {}), pqk: 1 }, "", location.href); PK.cur.pushed = true; } catch (e) { /* refused: it just will not close on Back */ }
  },
  /* close the list from code; then runs once its entry is gone */
  shut(then) {
    const o = PK.cur; PK.cur = null;
    if (o) try { o.close(); } catch (x) { /* already closed */ }
    if (!o || !o.pushed) { if (then) then(); return; }
    PK.skip = true; PK.then = then || null;
    PK.timer = setTimeout(() => { if (PK.skip) PK.done(); }, 500);
    history.back();
  },
  done() { clearTimeout(PK.timer); PK.skip = false; const t = PK.then; PK.then = null; if (t) setTimeout(t, 0); },
};
if (!PRE) addEventListener("popstate", (e) => {
  if (PK.skip) { e.stopImmediatePropagation(); PK.done(); return; }
  if (PK.cur && PK.cur.pushed && !(history.state && history.state.pqk)) { const o = PK.cur; PK.cur = null; try { o.close(); } catch (x) { /* already closed */ } e.stopImmediatePropagation(); }
}, true);
if (!PRE) addEventListener("popstate", (e) => {
  /* the entry just left was an overlay's (Back closed it; or our own history.back() after it was closed another way) */
  if (OVL.skip) { e.stopImmediatePropagation(); OVL.done(); return; }
  const o = OVL.cur;
  if (o && o.pushed && !(history.state && history.state.pqo)) {
    OVL.cur = null; try { o.close(); } catch (x) { /* already closed */ } e.stopImmediatePropagation();
    /* 0.7.25: Back closes the filter sheet and keeps what was chosen in it: the page's own entry takes the address, as when the sheet's
       "Show N" closes it (one Back more returns the page to how it was on arrival) */
    if (o.chosen && o.url) { if (o.prior) history.replaceState({ ...(history.state || {}), pqv: 1 }, "", o.url); else PLACE.push(o.url, o.rec); OVL.kept = location.hash; setTimeout(() => { OVL.kept = ""; }, 600); }
  }
}, true);
/* a link followed from inside an open overlay waits until its entry is gone, so Back from the next page is one press, not two */
/* the hit areas of the timeline dots (24 px on a desktop, 44 px on a phone) overlap where the dots lie close: a press goes to the dot whose
   centre is nearest to it, not to the one drawn on top. The list under the chart stays the accessible way to every chain. */
if (!PRE) document.addEventListener("click", (e) => {
  const t = e.target.closest && e.target.closest("a.pt, a.of-n");
  if (!t || !e.detail) return;
  let best = t, bd = Infinity;
  t.parentElement.querySelectorAll(t.matches("a.pt") ? "a.pt" : "a.of-n").forEach((d) => { const r = d.getBoundingClientRect(), k = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2); if (k < bd) { bd = k; best = d; } });
  if (best !== t) { e.preventDefault(); e.stopImmediatePropagation(); best.click(); }
}, true);
if (!PRE) document.addEventListener("click", (e) => {
  const o = OVL.cur, a = (o && o.pushed || OVL.skip) && e.target.closest && e.target.closest("a[href]");
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
  const to = a.href;
  e.preventDefault();
  if (o) { OVL.end(o.id, () => { location.assign(to); }); if (o.id === "find") o.close(); } /* the search is shut too: a page kept as it was left still had it lying over it (0.7.50) */
  else { const t = OVL.then; OVL.then = () => { if (t) t(); location.assign(to); }; } /* the entry of an overlay just closed is still going */
}, false);
/* 0.7.8 §五.1 (专页 12-10): a page's view choices (a range, weeks or months, a country, "show all") are in the address
   (#v?rng=m3&run=1). A choice back at its default leaves the address. Back, Forward or a link with #v?… puts each control as
   the address says by pressing it from code: a click from code (not trusted) writes nothing, so a page's own first choice (the
   next deadline, say) is not a choice. "quiet" (a chain page's "Show N more") only keeps the address in step, no entry */
/* a # part that is not valid percent-encoding (a typed "%") is read as written instead of throwing */
const decHash = (h) => { try { return decodeURIComponent(h); } catch { return h; } };
/* a link that carries a chart's choice opens at that chart, held there while the page settles, until the reader moves it */
function showAt(el) { if (PLACE.pending) return; let quit = false; const stop = () => { quit = true; }, go = () => { if (!quit) el.scrollIntoView({ block: "start", behavior: "instant" }); };
  ["wheel", "touchstart", "keydown", "pointerdown"].forEach((k) => addEventListener(k, stop, { capture: true, passive: true, once: true }));
  requestAnimationFrame(go); if (document.fonts) document.fonts.ready.then(() => requestAnimationFrame(go)); setTimeout(stop, 1700); }
const VSTEP = {
  q: () => new URLSearchParams(location.hash.startsWith("#v?") ? location.hash.slice(3) : ""),
  get: (k) => VSTEP.q().get(k),
  set(k, v, def, e, quiet) { VSTEP.setAll([[k, v, def]], e, quiet); },
  /* several choices in one step (0.7.15: a chart window is a preset or two dates, never both) */
  setAll(list, e, quiet) {
    if (e && !e.isTrusted) return;
    const p = VSTEP.q();
    for (const [k, v, def] of list) { if (v == null || String(v) === String(def)) p.delete(k); else p.set(k, String(v)); }
    const h = p.toString() ? "#v?" + p.toString() : "";
    if (h !== (location.hash.startsWith("#v?") ? location.hash : "")) setURL(h || location.pathname + location.search, !quiet);
  },
  keys: [],
  bind(k, def, press) { VSTEP.keys.push([k, def, press]); if (location.hash.startsWith("#v?")) press(VSTEP.get(k) ?? def); },
};
if (!PRE) { const sync = () => { if (location.hash && !location.hash.startsWith("#v?")) return; for (const [k, def, press] of VSTEP.keys) press(VSTEP.get(k) ?? def); };
  addEventListener("popstate", sync); addEventListener("hashchange", sync); }
/* † marks a project's own statement; its explanation shows on hover and on tap (data-tip), and screen readers read it */
/* 0.7.67 (老板 12-31): a sentence a reader decides by has one source beside it, the most direct; what everybody knows (intro, consensus, issuance, burning, supply) has
   none. Every other address stands under Sources, at the foot of the page: `toFoot` puts it there and leaves nothing behind (tests/test_one_source.py) */
let UNDER = [];
const toFoot = (g, say, ...us) => { us.filter(Boolean).forEach((u) => (u.u ? (UNDER[UNDER.length - 1].arc = u) : UNDER.push({ g, say, u }))); return ""; };
const dagger = (g, tip) => g === "official" ? `<span class="dg" role="img" aria-label="${esc(tip || L("dagger_key").replace(/^† /, ""))}" data-tip="${esc(tip || L("dagger_key").replace(/^† /, ""))}">†</span>` : "";
/* background: a small status dot beside the name; its tooltip says what it counts */
function dotHTML(c) {
  const n = c.net, b = n.block;
  const parts = [stLab(c), b.ok ? (oldDays(c) ? L("blocks_old")(blkT(b.t), oldDays(c)) : L("blocks_short")(blkT(b.t))) : (b.url ? L("no_block") : L("no_probe")), L("checked_on")((n.q || "").slice(0, 10))];
  return `<span class="sdot ${n.status}" tabindex="0" role="img" aria-label="${esc(parts.join(" · "))}" data-tip="${esc(parts.join(" · ") + " — " + DF.bg_dot)}"></span>`;
}
/* standard status is per scheme: Ethereum proposes ML-DSA (a standard) and Falcon (not final yet), so it gets two chips */
const schemeName = (k) => SCHEME[k] || L("scheme_other");
/* a chain can give a scheme its own name (data/chains.json scheme_label, or the SPHINCS+ chip's text): it replaces "scheme · status" */
/* outside the Algorithm section a non-standard scheme shows its bare name and the short status ("Rainbow · not a NIST standard"); the long label stays in that section */
const slabShort = (t) => t.split(/ \(|（|，|, /)[0];
const ssKey = (k, st) => st === "std" && k === "mldsa" ? "std204" : st === "std" && k === "slhdsa" ? "std205" : st; /* a standard status names its own standard: ML-DSA is FIPS 204, SLH-DSA FIPS 205 */
const ssText = (c, k, st) => c.slab && c.slab[k] ? T(c.slab[k]) : SCHEME[k] ? `${SCHEME[k]} · ${L("ss")[ssKey(k, st)]}` : L("ss")[st];
/* what a scheme that is not in use on mainnet is ("testnet only", "proposed", ...), said in its tag wherever the scheme is named */
/* a stage 3 chain whose test network is its own experiment (AlphaNet, Edgenet, a developer network) and not the public testnet holders know: "test network", never "testnet" */
const tnSay = (c, t) => !c.tnet || /public testnet/.test(c.tnet.kind.en) ? t : t.replace(/testnet/gi, (m) => (m[0] === "T" ? "Test network" : "test network")).replace("测试网", "独立测试网");
const early = (c) => (c.stage < 2 ? "candidate" : "proposed"); /* "Proposal" is the name of stage 2 (scripts/sigline.py early) */ const roleSfx = (c, k) => { const r = (c.srole || {})[k]; return r ? ` · ${tnSay(c, L("role_not_live")[r === "proposed" ? early(c) : r] || L("role_not_live")[early(c)])}` : ""; };
/* the schemes a page names for a chain: one whose sets are the chain's own (QRL's XMSS) is not named a second time as the standard's; the filter still finds it */
const namedSchemes = (c) => (c.schemes || []).filter(([k, st]) => k !== "none" && !(st === "hash" && c.schemes.some(([k2, s2]) => k2 === k && s2 === "var")));
const withRole = (t, c, k) => { const i = t.indexOf(" · "); return i < 0 ? t + roleSfx(c, k) : t.slice(0, i) + roleSfx(c, k) + t.slice(i); };
const ssTag = (c, k, st) => withRole(ssText(c, k, st), c, k);
/* below stage 4 the hero's algorithm row says what the scheme is so far (rule D4): "Proposed: ML-DSA, Falcon (not deployed)" */
/* a listed chain that lacks an outside proof or a disclosure says so in its Basics (scripts/listing.py NOTES): who is behind it beside the
   introduction, where its block data comes from in the network row; the same place and form for every chain it applies to (0.7.30) */
const listNote = (c, k) => { const n = ((c.listing || {}).notes || []).find((x) => x.k === k); return n ? `<br><span class="note-small ln-${k}">${esc(T(n))}</span>` : ""; };
/* cut a text at n characters, never inside a bracket: a cut that leaves （ or ( open goes back to before it */
const clipText = (t, n) => { const a = [...t]; if (a.length <= n + 2) return t; let k = n; while (k > 0 && /[A-Za-z0-9']/.test(a[k - 1]) && /[A-Za-z0-9']/.test(a[k])) k--; /* never cut inside a Latin word or number */ let s = a.slice(0, k || n).join(""); for (const [o, c] of [["（", "）"], ["(", ")"]]) if (s.split(o).length > s.split(c).length) s = s.slice(0, s.lastIndexOf(o)); return s.replace(/[\s，、；：,;:]+$/, "") + "…"; };
/* a parameter set counts as a NIST standard only when its scheme is one (FIPS 204, FIPS 205, SP 800-208): a round 3 candidate or a draft standard with its own published parameters does not (share.py is_std) */
const isStd = (r) => !!r.param_std && !r.conformance && ["std", "hash"].includes(r.track);
/* 0.7.40: a set with the sizes of a standard one whose source never shows it is that standard (sig_sets `conformance`): called neither standard nor non-standard, on every page */
/* some of its ML-DSA sets are the standard and some were never shown to be (XRP Ledger: ML-DSA-44): the label names those */
const confSome = (c) => { const n = [...new Set((c.sig_sets || []).filter((r) => r.conformance && /^ML-DSA-\d+/.test(r.params || "")).map((r) => r.params.match(/^ML-DSA-\d+/)[0]))]; return n.length ? L("ss_conf_some")(n.join(L("and"))) : ""; };
const confOnly = (c, k) => k === "mldsa" && ((rs) => rs.length > 0 && rs.every((r) => r.conformance))((c.sig_sets || []).filter((r) => /^ML-DSA/.test(r.scheme)));
/* 0.7.41: a proof in place of a signature (sig_scatter.py proof_only): no text or image of such a chain says that it signs */
const proofOnly = (c) => !!c.sfam && c.sfam.length === 1 && c.sfam[0] === "notsig";
/* the table's order: the default row, the rest of its scheme, other schemes, combinations, then legacy or broken rows, all in one style (0.7.30) */
const sigWarn = (r) => r.role === "legacy" || !!r.break, sigCombo = (r) => / \+ /.test(r.scheme);
function sigOrdered(c) {
  const rows = (c.sig_sets || []).map((r, i) => ({ r, i })), d = rows.find((x) => x.r.role === "default"), k = (x) => x.r === (d && d.r) ? 0 : sigWarn(x.r) ? 4 : sigCombo(x.r) ? 3 : d && x.r.scheme === d.r.scheme ? 1 : 2;
  return rows.sort((a, b) => k(a) - k(b) || a.i - b.i).map((x) => x.r);
}
const sigKind = (u) => /eprint|arxiv|doi\.org|\.pdf/i.test(u) ? "paper" : /github\.com|gitlab\./i.test(u) ? "code" : "doc";
const sigFips = (r) => { const n = [/ML-DSA/.test(r.scheme) && "204", /SLH-DSA/.test(r.scheme) && "205"].filter(Boolean); return n.length ? (lang === "zh" ? `NIST 正式标准（FIPS ${n.join(" + FIPS ")}）` : `NIST standard (FIPS ${n.join(" + FIPS ")})`) : L("ss").std; };
const sigTrack = (r) => r.conformance ? L("sigs_conf") : r.track_text ? T(r.track_text) : r.track === "std" ? sigFips(r) : r.basis ? (lang === "zh" ? `基于 NIST 正式标准（${r.basis}），非标准参数` : `Based on NIST standard (${r.basis}), non-standard parameters`) : L("ss")[r.track];
const sigPreTip = (r) => r.scheme === "Rainbow" && r.track === "dropped" ? L("sigs_pre").rb : ["pre2", "pre3"].includes(r.track) ? L("sigs_pre")[/Dilithium/.test(r.scheme) ? "dil" : /Falcon/.test(r.scheme) ? "fal" : "sph"] : "";
/* "standard" or not is said of a parameter set, so not of a row whose project has named none */
const sigStd = (r) => r.params === "parameter set not stated" ? "" : L("sigs_std")[r.conformance ? "conf" : r.param_tag || (r.param_std && !isStd(r) ? "spec" : r.param_std)];
const sigPar = (c, r) => (lang === "zh" && c.par_zh && c.par_zh[r.params]) || r.params; /* sig_scatter.params_zh */
const sigName = (r) => r.zh_name && lang === "zh" ? `${r.scheme} ${r.zh_name}` : r.scheme;
/* 0.7.52: how many sign together comes from the row's signed_by (scripts/signed_by.py), not from the "+" in its name: one of Starknet's has none */
const sigWith = (r) => (r.signed_by && r.signed_by.with) || [], sigMath = (s) => typeof s.same_math === "boolean" ? L("sigs_combo").math(s.same_math) : "",
  sigComboWord = (r) => (L("sigs_combo")[(r.signed_by || {}).kind] && L("sigs_combo")[r.signed_by.kind] + sigMath(r.signed_by)) || (sigCombo(r) ? L("sigs_combo").un : "");
/* one sentence made from the rows: the default, how many current sets are standard, whether any has a published break; counted by parameter set, not by row: a set in two rows (accounts and blocks) is one, a row naming three is three */
const sigIds = (r) => { const p = r.params.replace(/ \([^)]*\)/g, ""), out = []; let h = "";
  if (/^(ML|SLH)-DSA$/.test(r.scheme)) for (const m of p.matchAll(/(SHA2|SHAKE)?-?\b(44|65|87|(?:128|192|256)[sf])\b/g)) out.push(`${r.scheme} ${h = m[1] || h} ${m[2]}`);
  return out.length ? out : [`${r.scheme} ${p}`]; };
const sigUniq = (rows) => { const seen = new Set(); return rows.flatMap((r) => sigIds(r).filter((k) => !seen.has(k) && seen.add(k)).map(() => r)); };
function sigSummary(c) {
  const rows = c.sig_sets || [], now = rows.filter((r) => r.role !== "legacy"), cur = sigUniq(now), n = cur.length, std = cur.filter(isStd).length, brk = cur.filter((r) => r.break).length, zh = lang === "zh";
  const NL = ["testnet", "dedicated_testnet", "experimental", "proposed", "scheduled"];
  if (rows.length && rows.every((r) => NL.includes(r.role))) { const cnt = (x) => sigUniq(rows.filter((r) => r.role === x)).length,
      part = zh ? { testnet: (n) => `${n} 个在测试网`, experimental: (n) => `${n} 个是实验版本`, proposed: (n) => `${n} 个已提出` } : { testnet: (n) => `${n} on testnet`, experimental: (n) => `${n} experimental`, proposed: (n) => `${n} proposed` };
    return (c.unv ? (zh ? "项目称主网已启用，我们尚未核实。参数集：" : "The project says they are live on mainnet; we have not confirmed it. Parameter sets: ") : zh ? "主网尚未启用。参数集：" : "Not enabled on mainnet. Parameter sets: ") + NL.filter(cnt).map((x) => part[x] ? tnSay(c, part[x](cnt(x))) : `${L("sigs_role")[x === "proposed" ? early(c) : x]} (${cnt(x)})`).join(zh ? "，" : ", ") + (zh ? "。" : "."); }
  if (sigUniq(rows).length === 1) return zh ? `只有 1 个参数集：${rows[0].conformance ? L("sigs_std").conf : rows[0].param_tag === "pre" ? "标准前版本" : std ? "标准参数" : "非标准参数"}，${brk ? "已有公开攻击" : "没查到公开的攻击"}。` : `One parameter set: ${rows[0].conformance ? "standard sizes, conformance not tested" : rows[0].param_tag === "pre" ? "pre-standard version" : std ? "standard" : "non-standard"}, ${brk ? "published break found" : "no published attack found"}.`;
  if (n > 1 && cur.every((r) => r.param_tag === "pre")) return `${L("sigs_pre_sum")(n)}${zh ? "；" : "; "}${brk === 0 ? (zh ? "没查到公开的攻击。" : "no published attack found.") : (zh ? `其中 ${brk} 个已有公开攻击。` : `${brk} have a published break.`)}`;
  const only = now.every((r) => ["default", "selectable"].includes(r.role)), p = [];
  /* 0.7.41: with pre-standard sets among them, "non-standard parameters" above rows tagged "pre-standard" read as a mistake */
  const notFinal = std === 0 && n > 1 && cur.some((r) => r.param_tag === "pre");
  const a = zh ? (n === 1 ? `只有 1 组参数，是${std ? "标准" : "非标准"}参数` : `${only ? "现用" : "表中"} ${n} 个参数集${std === 0 ? (notFinal ? "都不是正式标准版本" : "都是非标准参数") : std === n ? "都是标准参数" : `里有 ${std} 个是标准参数`}`) : (n === 1 ? `The one parameter set is ${std ? "standard" : "non-standard"}` : notFinal ? `${n === 2 ? "Neither" : "None"} of the ${n} ${only ? "current" : "listed"} parameter sets is a final standard` : std === 0 || std === n ? `${n === 2 ? "Both" : `All ${n}`} ${only ? "current" : "listed"} parameter sets are ${std ? "standard" : "non-standard"}` : `${std} of the ${n} ${only ? "current" : "listed"} parameter sets ${std === 1 ? "is" : "are"} standard`);
  const b = n === 1 ? (zh ? (brk ? "已有公开攻击" : "没查到公开的攻击") : brk ? "it has a published break" : "no published attack found") : zh ? (brk === 0 ? "没查到公开的攻击" : `其中 ${brk} 个已有公开攻击`) : (brk === 0 ? "no published attack found" : `${brk} ${brk === 1 ? "has" : "have"} a published break`);
  p.push(zh ? `${a}，${b}` : `${a}; ${b}`);
  p.push(zh ? "。" : "."); /* 0.7.30: the sentence is about the sets in use; an older set has its own row below, with its break and sources */
  return p.join("");
}
/* 0.7.60: the bytes a set takes, from its own row; of a NIST standard named without them, from the standard (FIPS 204 table 2, FIPS 205 table 2). A row that names several sets gives the range */
const STD_B = { "ML-DSA 44": [1312, 2420], "ML-DSA 65": [1952, 3309], "ML-DSA 87": [2592, 4627], "SLH-DSA 128s": [32, 7856], "SLH-DSA 128f": [32, 17088], "SLH-DSA 192s": [48, 16224], "SLH-DSA 192f": [48, 35664], "SLH-DSA 256s": [64, 29792], "SLH-DSA 256f": [64, 49856] };
function sigBytes(r) {
  const n = (x) => x.replace(/\d+/g, (d) => N0(+d)).replace("-", "–"), m = r.params.match(/\((\d+) B, ([\d-]+) B\)$/); if (m) return [n(m[1]), n(m[2])];
  /* 0.7.63: "48 B, 548-4615 B, 5777 B" under a name says nothing: the key, then the signature from its shortest to its longest; a length that stands alone is the signature's (one-time hash signatures) */
  const own = isStd(r) ? null : r.params.match(/^(\d+) B, ((?:[\d-]+ B(?:, )?)+)$/) || r.params.match(/()(?:^|, |\()(\d+ B(?: \/ \d+ B)*)\)?$/);
  if (own && !/^Falcon-/.test(r.params)) { const v = own[2].match(/\d+/g).map(Number), a = Math.min(...v), b = Math.max(...v); return [own[1] ? N0(+own[1]) : "", a === b ? N0(a) : `${N0(a)}–${N0(b)}`]; }
  const ids = isStd(r) ? sigIds(r).map((x) => STD_B[x.replace(/ (?:SHA2|SHAKE)? /, " ")]) : [];
  if (ids.length && ids.every(Boolean)) return [0, 1].map((k) => { const v = ids.map((x) => x[k]), a = Math.min(...v), b = Math.max(...v); return a === b ? N0(a) : `${N0(a)}–${N0(b)}`; });
  const w = ((r.note || {}).en || "").match(/public key ([\d,]+) (?:B|bytes), signature ([\d,]+) (?:B|bytes)|([\d,]+)-byte keys, ([\d,]+)-byte signatures/i); if (w) return [n((w[1] || w[3]).replace(/,/g, "")), n((w[2] || w[4]).replace(/,/g, ""))]; const w2 = ((r.note || {}).en || "").match(/signature ([\d,]+) (?:B|bytes), public key ([\d,]+) (?:B|bytes)/i); if (w2) return [n(w2[2].replace(/,/g, "")), n(w2[1].replace(/,/g, ""))]; /* the row's own note gives them (Cellframe, Zcash) */
  /* a Falcon public key has one length for each degree; its signature is compressed or padded, so it is said only where the row gives it */
  const k = r.params.match(/^Falcon-(512|1024)/); if (!k) return ["", ""]; const o = r.params.match(/\((\d+) B\)$/); return [k[1] === "512" ? "897" : "1,793", o && +o[1] < 700 ? o[1] : ""];
}
/* what a row is called: its parameter set where that names the scheme (ML-DSA-65), else the scheme with its set (SLH-DSA SHA2-128s), else the scheme, its parameters under it */
/* a scheme's name with its parameters as they are written in the code, (q=256, v=112, o=44): set apart, so that a Chinese line around them keeps its own marks */
const sigNm = (s) => { const f = lang === "zh" ? s.replace(/, (?=-\d)/g, "/").replace(/, (SHAKE-256|BLAKE2s)/g, "（$1）").replace(/ \((Merkle|Bramble)\)/g, "（$1）") : s; return esc(f).replace(/ ?\([^()]*[,=][^()]*\)/g, (m) => `<span class="sg-p">${m}</span>`); };
const sigNoB = (s) => s.replace(/^\d+ B(?:, [\d-]+ B)+$/, "").replace(/(?:[,、] ?| ?[(（])\d+ B(?:(?:[,、] ?| \/ )[\d-]+ B)*[)）]?$/, "");
function sigRowName(c, r) {
  const bare = sigNoB(sigPar(c, r).replace(/ \([\d, /–-]+ B(?:, [\d–-]+ B)?\)$/, "")), root = r.scheme.split(/[ (]/)[0];
  if (r.params === "parameter set not stated") return [sigName(r), sigPar(c, r)];
  if (bare.toLowerCase().startsWith(root.toLowerCase()) && bare.length <= 34) return [r.zh_name && lang === "zh" ? bare.replace(root, `${root} ${r.zh_name}`) : bare, ""];
  return /^(?:SHA2-|SHAKE-)?\d{3}[sf](?:, |$)/.test(bare) && bare.length < 34 ? [`${r.scheme} ${bare}`, ""] : [sigName(r), sigPar(c, r)];
}
/* 0.7.60: the sets stand open under the sentence, by what they are used for: the ones in use first, the old ones last. A thing true of several rows (the standard, no published
   attack, the day, a note) is said once, under the table, with the names it is about when it is not true of all */
const SIG_ORD = ["default", "validators", "selectable", "scheduled", "testnet", "dedicated_testnet", "experimental", "proposed", "legacy"];
const sigTable = (c) => {
  if (c.sig_sets && !c.sig_sets.length) return `<div class="sigs"><p class="sigs-sum">${esc(L("sigs_none_impl"))}</p></div>`;
  if (!c.sig_sets) return "";
  const zh = lang === "zh", at = (r) => { const i = SIG_ORD.indexOf(r.accepted_in === "code" ? "legacy" : r.role); return i < 0 ? 7 : i; }, rows = sigOrdered(c).map((r, i) => ({ r, i })).sort((a, b) => at(a.r) - at(b.r) || a.i - b.i).map((x) => x.r);
  const role = (r) => r.accepted_in === "code" ? L("sigs_code") : r.role === "testnet" && c.stage < 3 && !r.contracts_on ? L("sigs_tn") /* the project says so; a testnet we checked makes stage 3 */ : L("sigs_role")[r.role === "proposed" ? early(c) : r.role], many = {}; rows.forEach((r) => { many[role(r)] = (many[role(r)] || 0) + 1; });
  const facts = rows.map((r) => {
    const lk = (r.signed_by || {}).looked, combo = sigComboWord(r), std = sigStd(r);
    const hit = (b, w) => `${b.nodate ? "" : `${esc(fmtDate(b.date))} · `}${esc(T(b.note))}${zh ? "" : " "}${srcRow(b.url)}${toFoot("sig", L("sigs_cols")[4], b.url2)}`;
    const k0 = r.role === "scheduled" ? L("sigs_when") : r.role === "proposed" ? L(early(c) === "proposed" ? "sigs_prop" : "sigs_sofar") : L("sigs_cols")[3];
    return {
      trk: combo ? "" : `<span class="nb-w"><span class="ssw ${r.track}" aria-hidden="true"></span> ${esc(r.family === "notsig" ? L("sigs_notsig") : L("sfam")[r.family])}\u00a0·</span> ${esc(sigTrack(r))}${sigPreTip(r) ? ` <span class="dg" role="img" tabindex="0" aria-label="${esc(sigPreTip(r))}" data-tip="${esc(sigPreTip(r))}">ⓘ</span>` : ""}`.replace(" <span class=\"dg\"", "\u00a0<span class=\"dg\""),
      std: isStd(r) || !std || stdSay(c) ? "" : esc(std), /* a standard set says so in the line above: its standard is named there */
      hit: r.break ? `<b>${esc(L("sigs_cols")[4])}</b>${CO()}${hit(r.break)}` : r.attack ? `${esc(L("sigs_at")[r.attack.state])}${r.attack.state === "weakened" ? `${CO()}${hit(r.attack, L("src_w"))}` : ""}` : stdSay(c) ? "" : esc(L("sigs_none")), /* the sentence above says it for all of them */
      note: [r.note && T(r.note), lk && L("sgn_looked")(T(lk))].filter(Boolean).map(esc).join(zh ? "" : " "),
      alt: !combo && (r.signed_by || {}).optional_with && (c.pr || {}).both ? esc(L("sigs_combo").classical_pq + CO() + needWord(c.pr.both)) : "",
      day: `${esc(k0)}${CO()}${esc(T(r.since))}${r.since_date && !T(r.since).includes(r.since_date.slice(0, 7)) ? ` · ${esc(fmtDate(r.since_date))}` : ""}${r.since_tag ? ` · ${esc(L("sigs_tag")[r.since_tag])}` : ""}${toFoot("sig", `${sigName(r)}${CO()}${L("sigs_ds")}`, r.since_source)}`,
      src: r.source ? srcRow(r.source) : "", /* one word for a source everywhere (0.7.67): "Code", "Docs" and a site's name stood here */
    };
  });
  const NSEP = "\u0001", names = rows.map((r) => sigRowName(c, r)), KEYS = ["trk", "std", "hit", "note", "alt", "day", "src"], same = {}, foot = [];
  for (const k of KEYS) { const by = new Map(); facts.forEach((f, i) => { if (f[k]) by.set(f[k], [...(by.get(f[k]) || []), i]); });
    same[k] = new Set(); if (rows.length < 2) continue;
    for (const [v, ix] of by) if (ix.length > 1) { ix.forEach((i) => same[k].add(i)); foot.push({ k, v, ix }); } }
  /* whom a line is about, in as few names as it takes: a scheme all of whose rows it covers by the scheme's name; all rows but one as "all but …" */
  const who = (ix) => { const out = rows.map((_, i) => i).filter((i) => !ix.includes(i)); if (out.length === 1 && ix.length > 2) return L("sig_but")(names[out[0]][0]);
    const of = (i) => sigComboWord(rows[i]) ? names[i][0] : sigName(rows[i]), all = (n) => rows.every((_, i) => of(i) !== n || ix.includes(i)) && ix.filter((i) => of(i) === n).length > 1; return [...new Set(ix.map((i) => (all(of(i)) ? of(i) : names[i][0])))].join(NSEP); };
  /* the lines under the table: the facts about the same rows in one paragraph */
  const groups = new Map(); foot.forEach((f) => { const g = f.k === "hit" && f.v === esc(L("sigs_none")) && f.ix.length < rows.length && f.ix.length === facts.filter((x) => x.hit === f.v).length ? "none" : f.ix.length === rows.length ? "" : who(f.ix); groups.set(g, [...(groups.get(g) || []), g === "none" ? esc(L("std_none_o")) : f.v]); });
  const dot = zh ? "。" : ". ", join = (xs) => xs.map((x, i) => x + (i < xs.length - 1 ? (/[。.]$/.test(bareText(x)) ? (zh ? "" : " ") : /<\/a>$/.test(x) ? " " : dot) : "")).join("");
  const under = [...groups].sort((a, b) => (a[0] === "" ? 0 : a[0] === "none" ? 2 : 1) - (b[0] === "" ? 0 : b[0] === "none" ? 2 : 1)).map(([g, xs]) => `<p>${g && g !== "none" ? `<b>${g.split(NSEP).map(sigNm).join(zh ? "、" : ", ")}</b>${CO()}` : ""}${cutP(join(xs))}</p>`).join("");
  const bytes = rows.map(sigBytes), size = bytes.some((b) => b[0] || b[1]), H = L("sig_heads"); let last = "";
  const body = rows.map((r, i) => {
    const f = facts[i], combo = sigComboWord(r), own = KEYS.filter((k) => f[k] && !same[k].has(i) && !["trk", "std", "src"].includes(k)).map((k) => f[k]);
    const nd = combo && !["legacy", "proposed"].includes(r.role) && (c.pr || {})[(r.signed_by || {}).kind === "classical_pq" ? "both" : "pqs"];
    const tipCo = combo && sigWith(r).length > 1 ? ` tabindex="0" data-tip="${esc(sigWith(r).length > 2 ? L("sigs_tip_hy") : L("sigs_tip_and"))}"` : "", tipMv = r.family === "multivariate" && !combo ? ` tabindex="0" data-tip="${esc(L("sigs_tip_mv"))}"` : "";
    const need = nd ? (zh ? `，${needWord({ ...nd, c: 0 })}` : `, ${needWord({ ...nd, c: 0 }).replace(/^[A-Z](?=[a-z]+ (for|default)|ptional)/, (m) => m.toLowerCase())}`) : "";
    const name = combo ? `<b class="sg-n">${esc(zh ? r.scheme.replace(/ \(([^()]+)\)/g, "（$1）") : r.scheme)}</b>` : `<b class="sg-n"${tipMv}>${sigNm(names[i][0])}</b>`;
    const sub = [combo && `<b class="sg-c"${tipCo}>${esc(combo + need)}</b>`, combo ? sigNoB(sigPar(c, r)) && `<span class="mono">${esc(sigNoB(sigPar(c, r)))}</span>` : (size && (bytes[i][0] || bytes[i][1]) ? sigNoB(names[i][1]) : names[i][1]) && `<span class="mono">${esc(size && (bytes[i][0] || bytes[i][1]) ? sigNoB(names[i][1]) : names[i][1])}</span>`, r.level && esc(r.level_by === "project" ? L("lvl_own")(r.level) : L("level")([r.level])) /* 0.7.63: a project's own level for its own parameters is no NIST category */, f.std && !same.std.has(i) && f.std, f.trk && !same.trk.has(i) && f.trk, !same.src.has(i) && f.src].filter(Boolean);
    const g = role(r), head = g !== last ? `<tr class="sig-g"><th colspan="${size ? 3 : 1}" scope="rowgroup">${esc(g)}${many[g] > 1 ? ` · ${many[g]}` : ""}</th></tr>` : ""; last = g;
    return `${head}<tr class="sig-r"><td>${name}${sub.length ? `<span class="sg-s">${sub.join("\u00a0· ").replace(/(<span class="dg"[^>]*>ⓘ<\/span>)\u00a0·/g, `<span class="nb-w">$1\u00a0·</span>`)}</span>` : ""}</td>${size ? bytes[i].map((b, k) => `<td class="mono" data-l="${esc(H[k + 1])}">${b ? esc(b) : `<span class="sg-0">${esc(L("sig_nob"))}</span>`}</td>`).join("") : ""}</tr>${own.length ? `<tr class="sig-n"><td colspan="${size ? 3 : 1}">${cutP(join(own))}</td></tr>` : ""}`;
  }).join("");
  return `<div class="sigs"><table class="sigtab${size ? "" : " no-b"}"><thead><tr>${(size ? H : H.slice(0, 1)).map((h) => `<th scope="col">${size ? esc(h) : `<span class="vh">${esc(h)}</span>`}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table>${under ? `<div class="sig-u">${under}</div>` : ""}</div>`;
};
const algoPre = (c) => {
  /* a chain whose deployment does not fit the stage's wording states it in data/chains.json algo_label (stellar: live for contracts, not accounts) */
  if (c.alab) return `<span class="algo-pre">${esc(T(c.alab))}</span>`;
  const real = c.schemes.filter(([k]) => k !== "none");
  if (c.stage >= 4 || !real.length) return "";
  const names = [...new Set(real.map(([k]) => c.slab && c.slab[k] ? slabShort(T(c.slab[k])) : schemeName(k)))].join(lang === "zh" ? "、" : ", ");
  const pre = L("algo_pre")[Math.min(Math.max(c.stage, 1), 3)];
  return `<span class="algo-pre">${esc(pre + CO() + names + (c.stage < 3 ? PAR(L("algo_nd")) : ""))}</span>`;
};
/* "Proposed, not deployed" below stage 3, unless the chain states what is deployed (data/chains.json status_note, shown even without a scheme) */
/* a status phrase stays one line in a table row and may be cut on a desktop: its whole wording is its tooltip (12-09) */
const proposedChip = (c) => c.stage < 3 && (c.snote || c.schemes.some(([k]) => k !== "none")) ? (c.snote ? `<span class="chip">${esc(T(c.snote))}</span>` : Object.keys(c.srole || {}).length ? "" /* each tag says what its scheme is */ : term(`<span class="chip">${esc(L(early(c)))}</span>`, DF[early(c)], L(early(c)), "plain")) : "";
/* the stage cell: the badge, and for stage 4–5 the day post-quantum signatures were first usable under it (one form for both stages: the day stays when a chain moves from 4 to 5); a † stays on the line of what it
   qualifies (never alone on a line): after the date when the date or the stage rests on the project's own statement, else after the badge */
function stageTd(c) {
  const sinceOn = c.stage >= 4 && c.since;
  return `<div class="stagecell"><span class="sbw">${badge(c.stage)}</span></div>${c.stage >= 4 ? `<span class="since-s${sinceOn ? "" : " since-na"}">${esc(L("since_k"))} ${sinceOn ? `<span class="mono">${esc(fmtDate(c.since.date))}</span>` : esc(L("since_na"))}</span>` : ""}`;
}
function covCell(c) {
  /* on a phone it stands right under the tags and the stage: it shows there only when it says something they do not */
  return `<div class="cov${{ none: c.stage < 3, testnet: c.stage === 3, optin: c.stage === 4, default: c.stage === 5 }[c.cov] ? " same" : ""}"><span class="cv ${c.cov}">${termRef(esc(L("cov")[c.cov]), "cov." + c.cov, L("cov_label"))}</span></div>`;
}
/* the one date of a short row on a phone, saying what day it is: a native chain's launch, an upgrading chain's newest progress; sorted by progress, progress on every row */
const dayLine = (c, l) => c.up != null && !["prog", "prog_a"].includes(state.sort) ? (c.up ? L("up_on")(fmtDate(c.up)) : L("up_not")) : `${L("lat_k")} ${fmtDate(l.date)}`;
function progCell(c) {
  const p = c.prog, l = p.last;
  if (!l) return `<div class="latest"><span class="x na">${esc(L("prog_none"))}</span></div>`;
  const x = offName(lead(l), c), tech = T(l); /* 0.7.33: the row names the chain already */
  /* the newest timeline row (our own checks excepted); one that is not counted as progress turns the whole cell grey and says so */
  return `<div class="latest${l.np ? " np" : ""}"><span class="dl">${esc(dayLine(c, l))}</span><span class="d">${esc(fmtDate(l.date))}</span> <span class="x" title="${esc(tech)}">${esc(x)}</span></div>`;
}
/* the list shows the first rows, then a "show all" button (no-JS pages list everything) */
const GROUP_FIRST = 8, GROUP_FIRST_M = 6; /* rows each group shows before "Show all" (desktop, phone) */
const FIRST = 20, FIRST_M = 12; /* phones show twelve compact rows before "Show all", so the home page stays under eight screens */
const WHOLE = 15; /* a list this short is shown whole: pressed "8 chains", the reader sees all eight (0.7.35) */
let expanded = false, openY = 0; /* openY: where the "Show all" button sat on screen when the list was opened */
/* 0.7.31 (P215): the signature column names at most two, each with how far it is; two that are equally far share the word. The whole sentence is on the chain's page */
function sigTags({ t, m }, wide) { /* wide: the comparison, where a tag may take a second line, keeps both names */
  if (!t.length) return `<span class="na">${esc(L("tag_none"))}</span>`;
  if (!wide && t.length === 2 && t[0][1] === t[1][1] && (t[0][0] + t[1][0]).length + (L("tag_role")[t[0][1]] || L("role_not_live")[t[0][1]]).length * (lang === "zh" ? 2 : 1) >= 28) { t = t.slice(0, 1); m += 1; } /* two long names wrap the tag onto a second line (0.7.50: leanSPHINCS and leanXMSS): the first, and one more in the count */
  const same = t.length === 2 && t[0][1] === t[1][1], rows = same ? [[`${t[0][0]}${lang === "zh" ? "、" : ", "}${t[1][0]}`, t[0][1]]] : t, word = (r) => L("tag_role")[r] || L("role_not_live")[r];
  const more = m ? ` <span class="tg-m" role="img" aria-label="${esc(L("tag_more")(m))}">+${m}</span>` : "";
  return `<div class="tags">${rows.map(([n, r], i) => `<span class="chip tg-${r}">${n ? `<b>${esc(n)}</b> · ` : ""}${esc(word(r))}${i === rows.length - 1 ? more : ""}</span>`).join(" ")}</div>`;
}
/* 0.7.56: on the two lists of chains where a payment takes more than one signature, each row says whether it must, does by default, or can (scripts/signed_by.py needs) */
const needWord = (n) => `${n.on ? T(n.on) + CO() : ""}${L("need")[n.h]}${n.c ? L("need_c") : ""}`;
const needOn = () => state.sgn || (D.view && D.view.k === "sgn" && D.view.v) || "";
const needTag = (c) => { const n = (c.pr || {})[needOn()]; return n ? `<div class="need"><span class="chip"><b>${esc(L("need_b"))}</b> · ${esc(needWord(n))}</span></div>` : ""; };
function rowHTML(c, later) { /* later: past the first rows a phone shows before "Show all" */
  return `<tr class="row${later ? " ml" : ""}" data-id="${c.id}">
    <td class="c-chain"><div class="chain"><span class="nmr">${chainIcon(c)}<span class="nmt${/\s/.test(name(c)) ? "" : " one"}"><a class="nm" href="${chainURL(c.id)}">${esc(name(c))}</a>${newTag(c)}${dotHTML(c)}</span></span><span class="sub">${esc(c.ticker)}</span></div></td>
    <td class="c-stage">${stageTd(c)}</td>
    <td class="c-algo">${needTag(c)}${sigTags(c.tags)}</td>
    <td class="c-cov">${covCell(c)}</td>
    <td class="c-latest">${progCell(c)}</td>
    <td class="c-go">${ICON_GO}</td></tr>`;
}
function tableBody() {
  const rows = filtered();
  const sg = SGRP_OF[state.sort], grouped = state.sort === "default" && !norm(state.q) && state.view !== "move"; /* the group headings carry their order, also when a filter leaves one group */
  let html = "", last = null;
  /* a cut list shows the first few of each group (its own top), not the first few rows of the whole table; a list the reader sorted is one list */
  const whole = rows.length <= WHOLE, QD = whole ? WHOLE : grouped ? GROUP_FIRST : FIRST, QM = whole ? WHOLE : grouped ? GROUP_FIRST_M : FIRST_M, nth = {}, tot = {};
  const gk = (c) => (grouped ? c.category : "_"), sn = {};
  if (sg) rows.forEach((c) => { const g = SGRP[sg[0]].of(c); sn[g] = (sn[g] || 0) + 1; });
  rows.forEach((c) => { tot[gk(c)] = (tot[gk(c)] || 0) + 1; });
  const capOf = (q) => Object.values(tot).reduce((a, n) => a + Math.min(n, q), 0), capD = capOf(QD), capM = capOf(QM);
  const cut = !expanded && rows.length > capM;
  for (const c of rows) {
    const i = nth[gk(c)] = (nth[gk(c)] == null ? 0 : nth[gk(c)] + 1);
    if (!expanded && i >= QD) continue; /* rows after the first ones are built only when the reader asks for them */
    if (grouped && c.category !== last) { last = c.category; html += `<tr class=grp><td colspan=6><span class=gt>${term(esc(L("cat")[c.category]), DF.cat[c.category], L("cat")[c.category])}</span><span class=gs>${esc(L("cat_s")[c.category](D.top_n))}</span><i>${esc(L("ord_" + ORDER_KEY[c.category]))}</i></td></tr>`; }
    const late = cut && i >= QM; /* past the first rows a phone shows: its heading waits with it */
    if (sg) { const g = SGRP[sg[0]].of(c); if (g !== last) { last = g; const [h, o] = SGRP[sg[0]].head(g, sg[1]); html += `<tr class="grp${late ? " ml" : ""}"><td colspan=6><span class=gt>${esc(L("sg_n")(h, sn[g]))}</span><i>${esc(o)}</i></td></tr>`; } }
    html += rowHTML(c, late);
  }
  /* a search Enter could not open (several exact matches, or only guesses): "Did you mean" and the first three, on top */
  if (rows.length && norm(state.q)) {
    const r = find(state.q);
    if (r.token) html = `<tr class="dymrow"><td colspan="6"><b>${esc(leftText(r.token))}</b> ${rulesLink()}</td></tr>` + html;
    else if (state.dym || (!r.exact && !r.go && r.hits[0].tier === 5)) html = `<tr class="dymrow"><td colspan="6">${dymHTML(rows.slice(0, 3))}</td></tr>` + html;
  }
  if (!rows.length) {
    const sug = state.q.trim() ? suggest(state.q) : [];
    const dym = sug.length ? `<span class="dym">${esc(L("dym"))}${sug.map((c) => `<button type="button" class="link-btn" data-suggest="${esc(name(c))}">${esc(name(c))} <span class="mono">${esc(c.ticker)}</span></button>`).join(lang === "zh" ? "、" : ", ")}</span>` : "";
    /* a search that only a project pending listing answers: the table never holds it, so say so and link to its page, not a bare "no results" */
    const fh = state.q.trim() ? find(state.q).hits : [];
    let wh = fh.map((h) => h.c).filter((c) => c.listing).slice(0, 5);
    const wn = watchRows().length;
    /* 0.7.35: the name is in the table and another filter hides it: this said "No chain found", offered the same name, and pressing it changed nothing.
       0.7.41: a project pending listing that shares a word of the name (Quantum Bitcoin for "bitcoin") does not speak for the chain in the table */
    const hh = fh.filter((h) => h.tier < 5 && !h.c.listing), hid = hh.length && !fh.some((h) => h.c.listing && h.tier < hh[0].tier) ? hh.map((h) => h.c) : [];
    if (hid.length) wh = [];
    const body = hid.length ? `<b>${esc(L("nf_hid")(hid.length))}</b><span class="hid">${hid.slice(0, 3).map((c) => chainLink(c)).join(" ")}</span>` : !state.q.trim() && wn ? `<b><a href="#watchlist" data-gowatch>${esc(L("empty_w")(wn))}</a></b>` : wh.length ? `<b>${esc(L("nf_watch_h")(state.q.trim().slice(0, 40)))}</b><span>${esc(L("nf_watch_p"))} ${wh.map((c) => `${chainLink(c)} ${wTag()}`).join(" ")}</span>` : state.q.trim() ? notFound(state.q, dym) : `<b>${esc(L("empty_h"))}</b>${dym}<span>${esc(L("empty_p"))}</span>`;
    html = `<tr class="none"><td colspan="6" class="empty"><div class="ei">${body}${hid.length ? `<button type="button" class="btn" data-unfilter>${esc(L("nf_unf"))}</button>` : `<button type="button" class="btn" data-clear>${esc(L("clear_filters"))}</button>`}</div></td></tr>`;
  }
  /* the count says how many match and, while the list is cut, how many rows are on screen (renderTable counts them: phones show fewer) */
  return { html, count: countText(rows.length), total: rows.length, capD, capM };
}
/* filter rows; each button shows how many chains it would list. 0.7.44: what an option means stands behind the row's "?" alone; a button with words on it opens nothing on hover */
const LAB = { cat: "cat_label", cons: "cons_label", issue: "issue_label", burn: "burn_label", scope: "scope_label", stage: "stage_label", design: "design_label", ss: "ss_label", cov: "cov_label", fam: "fam_label", sgn: "sgn_label", mig: "mig_label", audit: "audit_label", agility: "agility_label", net: "net_label2", view: "view_label", q: "search_label" };
/* 0.7.43: words quoted on a page: “ ” in English, 「」 in Chinese, whatever language the words themselves are in */
const QT = (t) => (lang === "zh" ? `「${t}」` : `“${t}”`);
const fLabel = (k, v) => k === "q" ? QT(v) : F[k].lab(v);
/* 欠账总表 §6.8: an option with no chain says why it is empty when it is pressed */
const zTip = () => L(nOn() ? "f_zero_f" : "f_zero");
/* the number is the listed chains; the chains pending listing that the same press would show are counted under the table (countText), not on the chip */
const nwText = (k, v) => { const w = watchWith(k, v); return w ? "+" + w : ""; };
const fOn = (k, v) => state[k] === v && !(k === "stage" && v == null && state.view === "use");
function fbtn(k, v, inner) { /* 0.7.63: the words are one piece; the button sets its parts apart, and "SP 800-208" had a gap before its bracket */
  const n = countWith(k, v), on = fOn(k, v), off = !on && !n;
  return `<button type="button" class="fbtn" data-k="${k}" data-v="${v == null ? "" : v}" aria-pressed="${on}"${off ? ' aria-disabled="true"' : ""}${!on && ratedNone(k, v) ? " hidden" : ""}>${inner.replace(/^((?:<(i|span)\b[^>]*>\d?<\/\2>)*)([\s\S]*)$/, "$1<span>$3</span>")}<span class="n"${k === "net" ? " data-live" : ""}>${n}</span></button>`;
}
/* 欠账总表 §6.8: the table's "Chains that need upgrading" counts more chains than the home cards (73 vs 78, and 6 vs 11 at
   stage 4): the cards count the CoinGecko top 200 only. The option's note says how the two numbers split, from the data */
function catSplit() {
  const nu = D.chains.filter((c) => c.category === "needs_upgrade"), t = nu.filter((c) => c.rank != null).length, rest = nu.filter((c) => c.rank == null);
  const st = [...new Set(rest.map((c) => c.stage))];
  return L("cat_split")(t, rest.length, st.length === 1 ? st[0] : null);
}
function frow(k) {
  const f = F[k];
  const inner = (v) => k === "stage" ? `<i class="sn s${v}" aria-hidden="true">${v}</i>${esc(stageName(v))}`
    : k === "net" ? `<span class="dot ${v}" aria-hidden="true"></span>${esc(f.lab(v))}` : k === "ss" ? `<i class="ssw ${v}" aria-hidden="true"></i>${esc(f.lab(v))}` : esc(f.lab(v));
  /* the row's "?" lists every option with its definition (the same text as the method page) */
  const multi = MULTI.includes(k), vals = shownVals(k);
  const all = (multi ? [k === "fam" ? DF.sfam_src : "", k === "fam" ? DF.sfam_note : k === "sgn" ? DF.sgn_note : DF.ssf_note].filter(Boolean).join(lang === "zh" ? "" : " ") + "\n" : "") + (k === "stage" ? `4+5 · ${L("on_main")}${CO()}${L("use_tip")}\n` : "") + vals.map((v) => `${f.lab(v)}${CO()}${f.def(v)}${k === "cat" && v === "needs_upgrade" ? (lang === "zh" ? "" : " ") + catSplit() : ""}`).join("\n");
  return `<div class="frow" role="group" aria-label="${esc(L(LAB[k]))}"><span class="lab">${esc(L(LAB[k]))}${info(all, L(LAB[k]))}</span><div class="fopts">${fbtn(k, null, esc(L("any")))}${k === "stage" ? fbtn("view", "use", `<i class="sn s4" aria-hidden="true">4</i><i class="sn s5" aria-hidden="true">5</i>${esc(L("on_main"))}`) : ""}${vals.map((v) => fbtn(k, v, inner(v))).join("")}${multi ? `<span class="fmul">${esc(L("f_multi"))}</span>` : ""}</div></div>`;
}
const nOn = () => KEYS.filter((k) => state[k] != null).length; /* filters set, shown on the phone's "Filter" button */
const ICON_CMP = `<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 2.5H3v11h3M10 2.5h3v11h-3M8 1v14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON_FILTER = `<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 4h11M4.5 8h7M6.5 12h3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
const HAS_ECON = () => D.chains.some((c) => c.econ);
/* rule L (boss 12-03): the consensus filter sits with the first filters, as one menu; each option names how many chains it keeps */
const NPAR = (n) => (lang === "zh" ? `（${n}）` : ` (${n})`);
let CONS_MAIN = null;
const consN = (v) => D.chains.filter((c) => consOf(c) === v).length;
const consMain = () => CONS_MAIN || (CONS_MAIN = CONS.filter((v) => v !== "unverified" && consN(v) >= 5).sort((a, b) => consN(b) - consN(a) || a.localeCompare(b)));
/* "Other / L2" (0.7.25): the rarer mechanisms, then the layer 2s (Rollup is no consensus, so it has no option of its own) */
const consOther = () => [...CONS.filter((v) => !consMain().includes(v)), ...CONS_OFF].filter((v) => consN(v));
const consOtherDef = () => { const o = consOther(), J = lang === "zh" ? "、" : ", ";
  return [o.filter((v) => !CONS_OFF.includes(v)).map((v) => evLab("consensus", v)).join(J), ...o.filter((v) => CONS_OFF.includes(v)).map((v) => `${evLab("consensus", v)}${CO()}${evDef("consensus", v)}`)].filter(Boolean).join("\n"); };
const consShort = (v) => v === "other" ? L("cons_other") : v === "Hybrid" ? "PoW + PoS" : v; /* the chip shows the short form (PoS); the row's "?" the full name and meaning */
function consSel() {
  const vals = [...consMain(), "other"], all = vals.map((v) => `${F.cons.lab(v)}${CO()}${F.cons.def(v)}`).join("\n");
  return `<div class="frow" role="group" aria-label="${esc(L(LAB.cons))}"><span class="lab">${esc(L(LAB.cons))}${info(all, L(LAB.cons))}</span><div class="fopts">${fbtn("cons", null, esc(L("any")))}${vals.map((v) => fbtn("cons", v, esc(consShort(v)))).join("")}</div></div>`;
}
/* 0.7.25: "More filters" is a panel over the table on a desktop (it never pushes the results down; its summary line names the
   filters set in it) and a section of the filter sheet on a phone, open there while one of its filters is set */
const moreSum = () => ["cat", "cons", ...MORE_F].filter((k) => state[k] != null).map((k) => fLabel(k, state[k])).join(" · ");
function filtersHTML() {
  const phone = typeof matchMedia !== "undefined" && matchMedia("(max-width:640px)").matches;
  const more = MORE_F.filter((k) => HAS_ECON() || (k !== "cons" && k !== "issue"));
  /* 0.7.33: on a computer one row (the stages) stands over the list, the rest is one press away, so the list starts on the first screen; on a phone too since 0.7.60: it opened unfolded with its rows below the sheet, and the first press on it folded them away */
  return `<div class="filters">${frow("stage")}
    <details class="dsc moref"${phone && moreSum() ? " open" : ""}><summary><span>${esc(L("more_filters"))}</span><span class="mb" id="moresum">${esc(moreSum())}</span>${ICON_CHEV}</summary><div class="filters">${frow("cat")}${HAS_ECON() ? consSel() : ""}${more.map(frow).join("")}</div></details></div>`;
}
function activeHTML() {
  const chips = [];
  for (const k of [...KEYS, "q"]) {
    const v = k === "q" ? state.q.trim() : state[k];
    if (v == null || v === "") continue;
    const max = k !== "q" ? 99 : isAddr(v) ? 4 : 24; /* a pasted address is not repeated, and a long text does not widen the page */
    const v1 = fLabel(k, k === "q" && [...v].length > max ? [...v].slice(0, max).join("") + "…" : v), text = v1.startsWith(L(LAB[k])) ? v1 : `${L(LAB[k])}${CO()}${v1}`; /* "Stage 3 · Testnet" names its filter itself */
    chips.push(`<button type="button" class="fchip" data-unset="${k}" aria-label="${esc(L("remove")(text))}">${esc(text)}<span class="x" aria-hidden="true">×</span></button>`);
  }
  return chips.length ? chips.join("") + `<button type="button" class="link-btn" data-clear>${esc(L("clear_all"))}</button>` : "";
}
/* the sort control: a design-system dropdown (listbox), operable by mouse, touch and keyboard */
const ICON_CHEV = `<svg class="chev" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
function sortHTML() {
  /* the word "Sort" once: the visible key names the button and the list (双语审稿 Z16: a hidden copy beside it read "排序排序") */
  return `<div class="dd" id="sortdd">
    <button type="button" class="dd-btn" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="sort-l sort-v"><span class="dd-k" id="sort-l">${esc(L("sort_by"))}</span> <span class="dd-v" id="sort-v">${esc(L("sort_" + state.sort))}</span>${ICON_CHEV}</button>
    <ul class="dd-list" role="listbox" tabindex="-1" aria-labelledby="sort-l" hidden>${SORTS.map((k) => `<li role="option" id="so-${k}" data-v="${k}" aria-selected="${state.sort === k}">${esc(L("sort_" + k))}</li>`).join("")}</ul></div>`;
}
/* charts: every one has a title, a one-line subtitle, the source and date, and its numbers as a CSV */
const ICON_DL = `<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5v8M4.5 7.5 8 11l3.5-3.5M3 13.5h10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON_LINK = `<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 9.5l3-3M7 4.5l1-1a2.8 2.8 0 014 4l-1 1M9 11.5l-1 1a2.8 2.8 0 01-4-4l1-1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
/* phones: a block folds to its header row; the button is the only control there and the whole row is its target */
const mfB = (title, open) => `<button type="button" class="mf-b" aria-expanded="${open ? "true" : "false"}" aria-label="${esc(title)}">${ICON_CHEV}</button>`;
const FIG_PAGE = { "fig-since": "milestones/", "fig-months": "milestones/" };
const FIG_SHARE = { "fig-stages": "stages", "fig-years": "years", "fig-algo": "algorithms" }; /* share.py CHART_PAGES */ /* charts shown on the milestones page, not the home page */
const FOLD_M = new Set(["fig-stages", "fig-since", "fig-months", "fig-years", "fig-algo"]); /* charts a phone shows folded (the stage chart's bar is also in the first entry card) */
const OPEN_M = new Set(["fig-stages", "fig-since"]); /* the first chart of the home and milestones pages starts open on a phone (12-03) */
/* a heading as HTML: "post-quantum" is not broken after its hyphen */
/* 0.7.61: an answer that is several cases, or a list of what a file holds, stands as one line a case, its name first; the words are those of the text in the structured data */
const cases = (xs, stop) => xs.map((x) => `<span class="case-l">${x.n ? `<b>${esc(x.n)}${lang === "zh" ? "：" : ":"}</b>${lang === "zh" ? "" : " "}` : ""}${esc(x.t)}${stop ? (lang === "zh" ? "。" : ".") : ""}</span>`).join(lang === "zh" ? "" : " ");
const hT = (t) => esc(t).replace(/post-quantum/gi, '<span class="nb-w">$&</span>');
/* what a chart's Share panel holds. A4: a home chart shares its own address (charts/<slug>/, which opens the chart here), whose preview image tells the
   chart's numbers. 0.7.60: made again each time the panel opens (shareOpen): the picture is the chart on the screen, by night or by day and in the
   range picked, and so are the link and the data */
const FIG_NOW = { "fig-months": () => ({ say: PQSay.chart("fig-months", moSay()), csv: { all: "chart-milestones-year.csv", y2: "chart-milestones-month.csv", m3: "chart-milestones-week.csv" }[mrange], ...(mrange === "y2" ? {} : { url: `${D.site_url}milestones/#v?rng=${mrange}`, fn: `post-quantum-milestones-${mrange}${lang === "zh" ? "-zh" : ""}` }) }) };
const chartShare = (id, say, csv, src) => ({ id, now: seenURL(id), say, url: FIG_SHARE[id] ? `${D.site_url}charts/${FIG_SHARE[id]}/` : `${D.site_url}${FIG_PAGE[id] || ""}#${id}`, cite: `${D.site_url}${FIG_PAGE[id] || ""}#${id}`, date: D.asof, csv, src, ...(FIG_NOW[id] ? FIG_NOW[id]() : {}) });
function fig(o) {
  const f = FOLD_M.has(o.id), op = f && OPEN_M.has(o.id);
  const share = shareMenu({ ico: L("share") + CO() + o.title, ...chartShare(o.id, PQSay.chart(o.id, o.say), o.csv, `${esc(L("fig_src"))}${CO()}${o.src} · ${esc(L("fig_asof")(fmtDate(D.asof)))}`) });
  return `<figure class="fig${f ? " mf" : ""}${op ? " open" : ""}" id="${o.id}" aria-labelledby="${o.id}-h"><figcaption class="fig-h${f ? " mf-h" : ""}"><div class="fig-t"><${o.h} id="${o.id}-h">${hT(o.title)}</${o.h}>${o.scope ? scopeL(o.scope, "span") : ""}${o.tools || ""}<div class="fig-sh">${share}</div>${f ? (op ? mfB(o.title, op).replace('aria-expanded="false"', 'aria-expanded="true"') : mfB(o.title, op)) : ""}</div>${o.sub ? `<p>${o.sub}</p>` : ""}${o.tbl || ""}</figcaption><div class="fig-b">${o.hint ? `<div class="fig-top"><p class="fig-hint">${esc(o.hint)}</p></div>` : ""}${o.body}</div>${upd("day", D.asof)}</figure>`;
}
/* under every chart of first usable dates: the chains on mainnet it cannot draw, by name, and why */
const undLine = () => { const u = D.chains.filter((c) => c.stage >= 4 && !c.since).sort(byName); return u.length ? `<div class="und note-small"><span>${esc(L("yr_undated"))}</span>${chainList(u)}</div>` : ""; };
/* the one-line scope every module carries at its top, in one style: which chains it counts */
const scopeL = (t, tag = "p") => `<${tag} class="scope-l">${esc(L("scope_l")(t))}</${tag}>`;
/* ---------- sharing and citing: every chart and chain page offers its image with our credit printed on it, and a citation
   in three formats. The ID printed on an image (v0.5-C03) opens, on /verify/, the original where it is kept, else the data of its
   version (docs/archive.md). ---------- */
const CHART_ID = { "fig-stages": "C01", "fig-since": "C02", "fig-months": "C03", "fig-years": "C04", "fig-algo": "C06" };
const SH = D.shots || null; /* {v, date, files}: the archived images of the current data version, when they match the data */
const hasShot = (n) => !!(SH && SH.files.includes(n));
const ICON_QUOTE = `<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 9.5h3.5V13H3zM3 9.5C3 6 4.5 4 7 3.5M9.5 9.5H13V13H9.5zM9.5 9.5c0-3.5 1.5-5.5 4-6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
/* 0.7.60: the picture the Share panel of a chart gives: the chart as the reader sees it (night or day, the range picked), drawn from the site itself at each
   deploy (scripts/archive.py draw_seen). The archived original stays the light one: it is what an ID printed on an image and a citation lead to */
const SEEN_RNG = { "fig-months": () => mrange };
const seenName = (id, theme, rng) => `${CHART_ID[id]}${rng ? "-" + rng : ""}-${theme}`;
const seenURL = (id) => (ext) => `${D.base}shots/${seenName(id, PRE || isDark() ? "dark" : "light", SEEN_RNG[id] && SEEN_RNG[id]())}${lang === "zh" ? "-zh" : ""}.${ext}`;
const shotURL = (n, ext) => `${D.base}${SH.at}${n}${lang === "zh" ? "-zh" : ""}.${ext}`; /* v/{version}/, or charts/ for a version read in the repository (docs/archive.md) */

/* the watermark, one rule for every large chart with a plot area (0.7.31, P206): the X handle, faint, in the middle of the plot, two fifths
   of its width, under the data; the images made from a chart carry the same one (cards.js, attSave, buildShots). Tables, lists and
   number cards have none. wmText is for a chart drawn as an SVG (centre and size of its plot), WM_BOX for one drawn as boxes */
const WM_H = "@balance0014", WM_EM = 7.1; /* the handle's width in bold, in ems */
const wmText = (cx, cy, w, h) => { const s = Math.min((w * .4) / WM_EM, h * .5); return `<text class="wm-c-svg" aria-hidden="true" x="${cx.toFixed(1)}" y="${(cy + s * .35).toFixed(1)}" text-anchor="middle" textLength="${(s * WM_EM).toFixed(1)}" lengthAdjust="spacingAndGlyphs" style="font:700 ${s.toFixed(1)}px var(--f-body);fill:var(--ink);opacity:var(--wm-o);pointer-events:none">${WM_H}</text>`; };
const WM_BOX = `<svg class="wm-c" viewBox="0 0 71 12" aria-hidden="true" focusable="false"><text x="35.5" y="9.5" text-anchor="middle" textLength="71" lengthAdjust="spacingAndGlyphs" font-family="Inter,system-ui,sans-serif" font-size="10" font-weight="700" fill="currentColor">${WM_H}</text></svg>`;
const ICON_SHARE = `<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 10V2.5M5 5.5l3-3 3 3M3.5 8.5v4.5h9V8.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
/* one "Share" button per chart or chain block; everything else lives in its menu: the link, the citation in three
   formats, the data and the embed code. The images in /v/{version}/ stay for /verify/ and for link previews (og:image). */
const citeFmt = (x) => esc(x).split("/").map((t) => t.replace(/[^\s(){}<>\u3000-\u9fff\uff00-\uffef]*-[^\s(){}<>\u3000-\u9fff\uff00-\uffef]*/g, /* 0.7.41: a Chinese line has no spaces: all of it was one piece that could not break, and the panel slid sideways */ (w) => `<span class="nw">${w}</span>`)).join("/<wbr>");
/* 12-03: one share menu everywhere: each network's official share address with the page address and title, then Copy link;
   on a touch screen the system share sheet too, where the browser has one */
const SHARE_NETS = [["x", "X"], ["telegram", "Telegram"], ["reddit", "Reddit"], ["linkedin", "LinkedIn"]];
/* 0.7.24 (老板 12-20): the share targets are round marks, the platform's logo alone, as the big products do; the name is the
   button's accessible name and tooltip. Paths drawn on a 24 grid, in currentColor */
const NET_ICON = {
  x: '<path d="M17.8 2.5h3.2l-7 8 8.2 11h-6.4l-5-6.6-5.8 6.6H1.8l7.5-8.6L1.4 2.5H8l4.5 6 5.3-6zm-1.1 17h1.8L7.4 4.4H5.5l11.2 15.1z"/>',
  telegram: '<path d="M21.5 4.2 18.4 19c-.2 1-.9 1.3-1.7.8l-4.7-3.5-2.3 2.2c-.3.3-.5.5-1 .5l.3-4.8 8.7-7.9c.4-.3-.1-.5-.6-.2L6.4 12.9l-4.6-1.4c-1-.3-1-1 .2-1.5l18-6.9c.9-.3 1.7.2 1.5 1.1z"/>',
  reddit: '<path fill-rule="evenodd" d="M12 8.2c4.1 0 7.4 2.4 7.4 5.4S16.1 19 12 19s-7.4-2.4-7.4-5.4S7.9 8.2 12 8.2zm-3 4.1a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zm6 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zm-5.6 3.9c1.4 1 3.8 1 5.2 0l-.5-.6c-1.1.7-3.1.7-4.2 0z"/><circle cx="4.6" cy="11" r="1.8"/><circle cx="19.4" cy="11" r="1.8"/><circle cx="17.2" cy="4.6" r="1.6"/><path d="M12.4 8.4 13.6 3.3l3.7.9-.2.9-2.8-.7-1 4.1z"/>',
  linkedin: '<path d="M5.1 3.3a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4zM3.2 9.2h3.8v11.5H3.2zm6.1 0h3.6v1.6h.1c.5-.9 1.7-1.9 3.6-1.9 3.8 0 4.5 2.5 4.5 5.8v6H17.3v-5.3c0-1.3 0-2.9-1.8-2.9s-2 1.4-2 2.8v5.4H9.3z"/>' };
const netIcon = (k) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${NET_ICON[k]}</svg>`;
const ICON_COPYLINK = `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
const ICON_SAVE = `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19.5h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON_SYS = `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 14.5V3.5M8 7.5l4-4 4 4M6 11v9h12v-9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
/* 0.7.32: the progress board: rows of a list */
const ICON_BOARD = `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 6h3M4.5 12h3M4.5 18h3M11 6h8.5M11 12h6M11 18h3.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`;
const ICON_STYLE = `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6.5 16.5l4-4.5 3 3 2-2 2.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`;
/* one round mark: its name for screen readers and as the tooltip */
const rnd = (label, icon) => `title="${esc(label)}" aria-label="${esc(label)}">${icon}<span class="vh">${esc(label)}</span>`;
/* 0.7.15: a link shared to X or Telegram is the plain canonical address (X shows no preview the first time it sees an address, so a second,
   never-seen address made it worse); arrivals() still reads an old ?via= marker. */
const shareURL = (k, u, t0) => { const t = k === "reddit" ? t0.split("\n")[0] : t0; /* Reddit: the conclusion is the post's title */ const U = encodeURIComponent(u), Tt = encodeURIComponent(t);
  return { x: `https://x.com/intent/post?text=${Tt}&url=${U}`, telegram: `https://t.me/share/url?url=${U}&text=${Tt}`,
    reddit: `https://www.reddit.com/submit?url=${U}&title=${Tt}`, linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${U}` }[k]; };
/* what a share says (2026-12-16 design): the conclusion with its number, then the line that leads to the page; the link comes
   after it. The words are PQSay's (say.js), from the facts in the page's data ("sf"), the same ones its link preview shows */
const pageSay = () => D.sf ? PQSay.of(D.sf).post : L("brand_name");
/* the same text with the link on the end, as it is copied and as a phone's share sheet sends it */
const sayLink = (t, u) => /\s$/.test(t) || (lang === "zh" && /[：。]$/.test(t)) ? t + u : `${t} ${u}`;
/* the main pages share themselves from a button; the address is the page's canonical one */
const PG_SHARE = { home: "", x: "x/", attention: "attention/", milestones: "milestones/", official: "official/", designers: "designers/", changes: "changes/",
  method: "method/", data: "data/", about: "about/", disclaimer: "disclaimer/", verify: "verify/" };
/* the page a "Share this page" button shares: a listed view, a text page (use, edge-cases, questions: its own slug) or a
   version archive (v/0.6/); null for a page without the button (专页 12-10: every page in the sitemap has it, the maker and
   the correction form aside, tests/e2e/share.spec.js) */
const pgPath = (view) => view in PG_SHARE ? PG_SHARE[view] : view === "designer" && D.person ? `designers/${D.person.slug}/` : view === "archive" && D.arch ? `v/${D.arch.version}/` : D.doc && view === D.doc.slug ? `${view}/` : null;
/* what a Share button's Change-style link opens in the image maker, for the pages that have a style (0.7.13) */
const pgMake = (view) => view === "home" ? "k=overview&s=top20" : view === "designer" && D.person ? `k=designer&p=${D.person.slug}` : view === "official" ? "k=gov" : "";
const pgShare = (view) => `<div class="pg-share">${shareMenu({ id: "page", label: L("sh_page"), date: D.asof, make: pgMake(view), url: D.site_url + (view === "changes" && D.month ? `changes/${D.month}/` : pgPath(view)) })}</div>`;
/* the link-preview card of one of our pages (drawn at deploy by scripts/og_cards.py: og/<lang>/<page>.png): the image that goes
   out with its link on X, Telegram, Reddit and LinkedIn. The address is the page's own, so every card keeps the address it was
   first published at */
const ogOf = (u) => `${D.base}og/${lang}/${u.slice(D.site_url.length).split(/[?#]/)[0].replace(/\/$/, "") || "home"}.png`;
/* 0.7.13: one Share button, one panel, opening in place (never a page of its own). In order: the image that will go out (in a
   box of one fixed shape, so nothing jumps while it loads), X, Telegram, Reddit and LinkedIn (and the system's own share sheet
   where the browser has one), then copy the link, save the image and change its style in the image maker; below them, small, the
   ready-made text, the downloads, the citation and the embed code. A panel whose content depends on the page's state (the
   filtered list, the chart's range) is made again each time it opens (SHARE_LIVE): o.live gives the options then.
   o: id, url, say (the text), card (the image's address), job (an image drawn when the panel opens, for a view that has no
   page of its own), make (the maker's query), fn (the saved file's name), ms (what the analytics count it as), now (a chart's
   picture as it is on the screen, by file type), csv, src, embed, foot, date */
const SHARE_LIVE = {};
const shData = (o, say) => ({ u: o.url, t: say, fn: o.fn || `post-quantum-${o.url.slice(D.site_url.length).split(/[?#]/)[0].replace(/\/$/, "").replace(/\//g, "-") || "home"}${lang === "zh" ? "-zh" : ""}`, ms: o.ms || "page" });
const shAttrs = (d) => Object.entries(d).map(([k, v]) => `data-${k}="${esc(v)}"`).join(" ");
/* the platform links of a share panel. A prebuilt page leaves them out until the panel opens: a link without an address costs the page its SEO score (12-17) */
const shareNets = (u, say) => SHARE_NETS.map(([k, n]) => `<a class="shm shm-${k}" data-net="${k}" href="${esc(shareURL(k, u, say))}" target="_blank" rel="noopener" ${rnd(n, netIcon(k))}</a>`).join("");
function shareMenu(o) {
  const pop = `sh-${o.id}`, say = o.say || pageSay();
  /* 0.7.34 (the owner, 12-24): a panel whose image is drawn here hands its drawing over for the moment it opens, whichever page made it. Only
     the panels made again at each opening did: on a comparison and a reader's own list the box said "Drawing the image…" for good (since 0.7.13) */
  if (!PRE && !o.live) { if (o.job) SHARE_LIVE[pop] = () => o; else delete SHARE_LIVE[pop]; }
  return `<div class="share"><button type="button" class="share-b${o.ico ? " ico" : ""}"${o.ico ? ` aria-label="${esc(o.ico)}"` : ""} aria-expanded="false" aria-controls="${pop}" aria-haspopup="dialog">${ICON_SHARE}<span>${esc(o.label || L("share"))}</span></button><div class="share-pop" id="${pop}" role="dialog" aria-label="${esc(L("share"))}" tabindex="-1" ${shAttrs(shData(o, say))} hidden>${o.live ? "" : shareRows(o, say)}</div></div>`; /* live: made as it opens (SHARE_LIVE), so the page carries no copy of it */
}
function shareRows(o, say0) {
  const pop = `sh-${o.id}`, say = say0 || o.say || pageSay();
  /* the box shows exactly what Copy text puts on the clipboard: the text, then the link (12-16: it showed the link alone) */
  const full = sayLink(say, o.url), shown = esc(full.slice(0, full.length - o.url.length)) + citeFmt(o.url);
  const src = o.job ? "" : o.now ? o.now("png") : o.card || ogOf(o.url);
  const rows = [
    src || o.job ? `<figure class="sp-img" style="aspect-ratio:1200/630"><img alt="${esc(L("sh_img_alt"))}" width="1200" height="630" ${src ? `data-src="${esc(src)}"` : ""}>${o.job ? `<span class="sp-wait" role="status">${esc(L("sh_wait"))}</span>` : ""}${o.imageError ? `<span class="sp-wait sp-error" role="status" hidden></span>` : ""}</figure>` : "",
    `<div class="sp-r sp-net"><div class="sp-n"><button type="button" class="shm sp-sys" data-shs hidden ${rnd(L("sh_more"), ICON_SYS)}</button>${PRE ? "" : shareNets(o.url, say)}</div></div>`,
    `<div class="sp-r sp-act"><button type="button" class="shm" data-cpl ${rnd(L("sh_copy_l"), ICON_COPYLINK)}</button>${src || o.job ? `<button type="button" class="shm" data-sv ${rnd(L("sh_save"), ICON_SAVE)}</button>` : ""}${o.make ? `<a class="shm" data-style href="${esc(makeURL(o.make))}" ${rnd(L("sh_style"), ICON_STYLE)}</a>` : ""}</div>`,
    `<p class="sp-hold note-small" role="status" hidden>${esc(L("sh_hold"))}</p>`,
    /* 0.7.6 (专页 12-10): one menu on every chart, in one order. Below the share targets, small: the ready-made text, one Download
       group (the chart as PNG and SVG, then its data as CSV), then Cite. */
    `<hr class="sp-div">`,
    `<details class="dsc sp-r sp-txt"><summary><b>${esc(L("sh_text"))}</b>${ICON_CHEV}</summary><div class="sp-l"><pre class="mono">${shown}</pre><button type="button" class="btn sm" data-shu="${esc(o.url)}" data-t="${esc(say)}">${esc(L("copy"))}</button></div></details>`,
    o.now || o.csv ? `<div class="sp-r sp-dlg"><b>${esc(L("sh_dl"))}</b><span class="sp-dl">${o.now ? ["png", "svg"].map((x) => `<a href="${o.now(x)}" download="post-quantum-blockchains-${o.id.replace(/^fig-/, "")}-${D.asof}${lang === "zh" ? "-zh" : ""}.${x}">${ICON_DL}<span>${x.toUpperCase()}</span></a>`).join("") : ""}${o.csv ? `<a href="${D.base}data/${o.csv}" download>${ICON_DL}<span>CSV</span></a>` : ""}</span></div>` : "",
    `<details class="dsc sp-r sp-cite"><summary>${ICON_QUOTE}<b>${esc(L("cite_b"))}</b>${ICON_CHEV}</summary>${citeSet(o.cite || o.url, o.date).map(([h], i) => `<div class="cp-r"><div class="cp-h"><b>${esc(h)}</b><button type="button" class="btn sm" data-shc>${esc(L("copy"))}</button></div>${citeCode(i, o.cite || o.url, o.date, `${pop}-c${i}`, "pre")}</div>`).join("")}</details>`,
    o.embed ? `<details class="dsc sp-r embx" id="d-embed"><summary>${esc(L("emb_btn"))}${ICON_CHEV}</summary><div class="embx-b">${o.embed}</div></details>` : "",
    o.foot || "",
    o.src ? `<p class="sp-src note-small">${o.src}</p>` : "",
  ].join("");
  return rows;
}
/* 0.7.8 §五.3 (专页 12-10): what a #link opened (a fold, the Share menu's embed section) closes again when the address
   leaves that #section, so Back undoes the opening as well as the jump */
const HOPEN = [];
const hashOpened = (el, close) => { const h = HOPEN.find((x) => x.el === el); if (h) h.close = close; else HOPEN.push({ el, close }); }; /* the later one knows more: the badge code's own close also shuts the Share panel around it (0.7.35: on a phone Back left the panel over the page) */
/* 0.7.38: a section that is one closed fold (Evidence, Basics on a chain page) opens when a link asks for it: the contents list went to its closed title */
const openFold = (t, a) => { const d = t && (t.matches("section.dsec") ? t.querySelector(":scope > details.ev-d:not([open])") : t.closest("details.dsc:not([open])")); /* a place inside a closed fold opens it too; not when the link is in that fold itself: the timeline marks its first dot by a click from the script, and "All sources" stood open on every visit */ if (d && !(a && d.contains(a))) { d.open = true; hashOpened(d, () => { d.open = false; }); return true; } return false; };
/* the browser opens a closed fold around a link's #target by itself (Chromium): the folds closed at the tap are noted then */
/* the address is read from the attribute: a link inside a chart's SVG (the flags on /attention/) has no .hash */
/* 0.7.63: a phone's row of a long table opens under itself (renderProse, `fold`); an address that names a row opens it */
const foldRow = (tr, on) => { if (tr && !tr.closest(".tb-fold")) { const b = tr.querySelector(".tb-x"); b.setAttribute("aria-expanded", tr.classList.toggle("on", on == null ? undefined : on)); return; } while (tr && tr.classList.contains("tb-c")) tr = tr.previousElementSibling; const b = tr && tr.querySelector(".tb-x"); if (!b) return; if (on == null) on = !tr.classList.contains("on"); b.setAttribute("aria-expanded", on); do { tr.classList.toggle("on", on); tr = tr.nextElementSibling; } while (tr && tr.classList.contains("tb-c")); };
if (!PRE) {
  const to = () => { const t = location.hash.length > 1 && document.getElementById(decHash(location.hash.slice(1))); if (t && t.closest(".tb-fold")) foldRow(t.closest("tr"), true); };
  document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest(".tb-x"); if (b) foldRow(b.closest("tr,.dz-fo")); });
  addEventListener("hashchange", to); addEventListener("DOMContentLoaded", to);
}
if (!PRE) document.addEventListener("click", (e) => { const a = e.target.closest && e.target.closest('a[href^="#"]'), h = a ? a.getAttribute("href") : ""; if (h.length < 2) return;
  const t = document.getElementById(decHash(h.slice(1)));
  if (t && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.button) { for (let i = HOPEN.length - 1; i >= 0; i--) if (HOPEN[i].el.matches("details.ev-d") && !t.contains(HOPEN[i].el) && !HOPEN[i].el.contains(t)) HOPEN.splice(i, 1)[0].close(); /* closed before the jump: after it, what is above the target would shrink and move the target */ openFold(t, a); }
  for (let d = t && t.closest("details:not([open])"); d; d = d.parentElement && d.parentElement.closest("details:not([open])")) { const x = d; hashOpened(x, () => { x.open = false; }); } }, true);
if (!PRE) addEventListener("hashchange", () => { const t = location.hash && document.getElementById(decHash(location.hash.slice(1)));
  for (let i = HOPEN.length - 1; i >= 0; i--) if (!t || !(HOPEN[i].el.contains(t) || (HOPEN[i].el.matches("details.ev-d") && t.contains(HOPEN[i].el)))) { const h = HOPEN.splice(i, 1)[0]; h.close(); } openFold(t); });
/* the browsers that cannot download or copy (an app's own browser, as inside X or Telegram): the picture is shown as an image, which a long press can save */
const inApp = () => /Twitter|Telegram|FBAN|FBAV|Instagram|MicroMessenger|Line\/|Snapchat|TikTok|musical_ly|Weibo/i.test(navigator.userAgent);
/* 0.7.41: every "save this picture" goes through savePic. An iPhone or iPad puts a download in Files, after a question; its share sheet, opened with the file, has
   "Save Image", which puts it in the photos. The sheet opens only from the press itself, so the file is got ready before (picGet): with the picture, or as its link
   comes into view. Everywhere else, and where the sheet is refused, it is downloaded (on Android that is in the gallery already). A sheet closed again is no fault */
const PHOTOS = !PRE && !!(navigator.canShare && navigator.share) && (/iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1));
const PIC = new Map(), blobAt = (u) => SH_BLOB.has(u) ? Promise.resolve(SH_BLOB.get(u)) : fetch(u).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); });
function picGet(key, fn, get) {
  let p = PIC.get(key); if (p) return p;
  PIC.set(key, p = {}); if (PIC.size > 12) PIC.delete(PIC.keys().next().value);
  p.p = get().then((b) => { const f = new File([b], fn, { type: "image/png" }); if (!navigator.canShare({ files: [f] })) throw new Error("no files"); return (p.f = f); });
  p.p.catch(() => PIC.delete(key)); return p;
}
function fileDown(el, u, fn) { const a = document.createElement("a"); a.href = u; a.download = fn; a.hidden = true; a.dataset.dn = ""; el.parentElement.append(a); a.click(); setTimeout(() => a.remove(), 1000); } /* beside its button: a click outside a panel would close it */
const blobDown = (el, b, fn) => { const u = URL.createObjectURL(b); fileDown(el, u, fn); setTimeout(() => URL.revokeObjectURL(u), 1000); };
function savePic(el, key, fn, get, down) {
  if (!PHOTOS) { down(); return; }
  const p = picGet(key, fn, get), open = (late) => navigator.share({ files: [p.f] }).catch((e) => { if (/Abort|InvalidState/.test(e.name)) return; if (late && e.name === "NotAllowedError") TIP.say(el, L("pic_again")); else down(); });
  if (p.f) open(); else p.p.then(() => open(true), down);
}
const PIC_A = 'a[download][href$=".png"]', picName = (a) => a.download || a.href.split("/").pop();
let picOb = null, picN = 0; /* the first few links seen on a page; past them a file is got as the finger comes down */
const picWatch = (root) => { if (PHOTOS && window.IntersectionObserver) { picOb = picOb || new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting && picN++ < 6) picGet(e.target.href, picName(e.target), () => blobAt(e.target.href)); if (e.isIntersecting) picOb.unobserve(e.target); })); root.querySelectorAll(PIC_A).forEach((a) => picOb.observe(a)); } };
if (PHOTOS) {
  const at = (e) => { const a = e.target.closest && e.target.closest(PIC_A); return a && a.dataset.dn == null ? a : null; };
  document.addEventListener("pointerdown", (e) => { const a = at(e); if (a) picGet(a.href, picName(a), () => blobAt(a.href)); }, { passive: true });
  document.addEventListener("click", (e) => { const a = at(e); if (a) { e.preventDefault(); savePic(a, a.href, picName(a), () => blobAt(a.href), () => fileDown(a, a.href, picName(a))); } });
}
const loadCards = () => window.PQCards ? Promise.resolve() : new Promise((res) => { const s = document.createElement("script"); s.src = (document.querySelector('script[src*="assets/app.js"]') || {}).src.replace("app.js", "cards.js"); s.onload = res; s.onerror = res; document.body.appendChild(s); });
const SH_BLOB = new Map(); /* a drawn image's file, by its blob address (the page's content policy does not let it fetch a blob: address) */
const SH_DRAWN = new Map(); /* a view's drawn image, kept for the next time its panel opens */
/* a job drawn and saved as a PNG, both checked to hold a picture: a browser short of memory hands back an empty canvas, or an empty file, without
   an error, and it was saved as an all-white image (0.7.39). One more try, then it fails aloud. `on`: is this picture still wanted */
const inked = (cv) => { const c = document.createElement("canvas"); c.width = c.height = 24; const x = c.getContext("2d"); x.drawImage(cv, 0, 0, 24, 24); const p = x.getImageData(0, 0, 24, 24).data; let lo = 255, hi = 0; for (let i = 0; i < p.length; i += 4) { if (p[i + 3] < 250) return false; const v = (p[i] + p[i + 1] + p[i + 2]) / 3; lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi - lo > 12; };
async function drawnPNG(job, on = () => true, first) {
  for (let i = 0; i < 2 && on(); i++) { const cv = document.createElement("canvas"); await window.PQCards.draw(job, cv, first); if (!on()) break; const b = inked(cv) && await new Promise((r) => cv.toBlob(r, "image/png")); if (b && b.size > 2000) return [cv, b]; }
  if (on()) throw new Error("blank picture");
  return [];
}
/* the panel's image: a ready card at its address, or a view's image drawn now with the same drawer as the image maker */
async function shareImg(p) {
  const fig = p.querySelector(".sp-img"); if (!fig) return;
  const job = p._job, im = fig.querySelector("img");
  /* 0.7.27 (acceptance): a ready card says it is loading in its frame (added here, not in the page: the first paint's inline style stays as it is) */
  if (!job && im.dataset.src && !fig.querySelector(".sp-wait")) { const w = document.createElement("span"); w.className = "sp-wait"; w.setAttribute("role", "status"); w.textContent = L("sh_load"); fig.append(w); }
  const wait = fig.querySelector(".sp-wait") || {}, me = (p._me = (p._me || 0) + 1);
  const bad = () => { if (p._me !== me) return; p.querySelectorAll("[data-sv]").forEach((b) => { b.hidden = true; }); if (navigator.onLine === false && wait.classList) { wait.hidden = false; wait.textContent = L("sh_off"); addEventListener("online", () => { if (p._me === me) shareImg(p); }, { once: true }); return; } /* 0.7.38: offline says so, and the image comes back with the connection */ if (!job && !wait.classList?.contains("sp-error")) { fig.hidden = true; return; } wait.hidden = false; wait.textContent = L("sh_fail"); }; /* a ready card that is missing hides its box; a drawing that failed says what to do */
  const show = (src) => { if (p._me !== me) return; im.onload = () => { if (p._me !== me) return; fig.dataset.ready = "1"; wait.hidden = true; p.querySelectorAll("[data-sv]").forEach((b) => { b.hidden = false; }); shareFile(p, im); }; im.onerror = bad; im.src = src; };
  delete fig.dataset.ready;
  if (!job) { if (im.dataset.src) show(im.dataset.src); return; }
  const key = JSON.stringify(job) + (job.rows && isDark() ? "d" : "");
  if (SH_DRAWN.has(key)) { show(SH_DRAWN.get(key)); return; }
  wait.hidden = false; im.removeAttribute("src");
  await loadCards();
  if (!window.PQCards || p._me !== me) { bad(); return; }
  let blob; try { [, blob] = await drawnPNG(job); } catch (e) { bad(); return; }
  const url = URL.createObjectURL(blob); SH_BLOB.set(url, blob); SH_DRAWN.set(key, url); show(url);
}
/* the image as a file for the system share sheet, got ready while the panel is open (a share must start from the tap itself) */
function shareFile(p, im) {
  p._file = null;
  if (navigator.canShare && navigator.share && matchMedia("(pointer: coarse)").matches) picGet(im.src, `${p.dataset.fn}.png`, () => blobAt(im.src)).p.then((f) => { p._file = f; }).catch(() => {});
}
/* a chart drawn here for the panel is drawn by day for a reader who has the page by day (0.7.60); the card a link shows elsewhere is always the dark one */
const byDay = () => (PRE || isDark() ? {} : { theme: "light" });
/* a panel that depends on the page's state is written again as it opens */
/* 0.7.61: with one entry of the updates in the address, the page shares that entry: its own sentence, and its place on the page of its month, where it stays */
function updShare() {
  const o = { id: "page", label: L("sh_page"), date: D.asof, url: `${D.site_url}changes/${D.month ? `${D.month}/` : ""}` }, li = /^#u-/.test(HASH()) && document.getElementById(decHash(HASH().slice(1))); if (!li || !li.matches(".upd")) return o;
  const t = li.querySelector(".upd-t").cloneNode(true), who = li.querySelector(".upd-w b"), nm = li.querySelector(".upd-c"); t.querySelectorAll(".upd-src").forEach((x) => x.remove());
  return { ...o, url: `${D.site_url}changes/${(/-(\d{4}-\d{2})(?:-\d{2})?(?:-x)?(?:-\d+)?$/.exec(li.id) || [])[1]}/#${li.id}`, say: [nm.textContent.trim(), who && who.textContent.trim()].filter(Boolean).join(" · ") + CO() + t.textContent.trim() };
}
function shareFill(p, o) {
  const say = o.say || pageSay();
  Object.entries(shData(o, say)).forEach(([k, v]) => { p.dataset[k] = v; });
  p._job = o.job || null; setHTML(p, shareRows(o, say));
}
let tmFrom = null; /* the badge button near the end of a chain page and where the page stood: the panel opens at the top, and × or Escape brings the reader back (0.7.35) */
function shareClose(focus) {
  document.documentElement.classList.remove("share-open");
  document.querySelectorAll(".share-b[aria-expanded='true']").forEach((b) => { b.setAttribute("aria-expanded", "false"); const p = document.getElementById(b.getAttribute("aria-controls")), in_ = p.contains(document.activeElement); p.hidden = true; p._me = (p._me || 0) + 1; if (focus || in_) { /* what had the focus is gone with the panel, however it was closed */ if (tmFrom) { scrollTo(0, tmFrom[1]); tmFrom[0].focus({ preventScroll: true }); } else b.focus({ preventScroll: !focus }); } });
  if (focus) tmFrom = null;
  OVL.end("share");
}
/* 0.7.41: Tab goes round inside an open dialog (the Share panel, the phone's menu), never to what lies under it. Moved by hand: Safari's own Tab passes over links and buttons */
const tabIn = (e, box) => { if (e.key !== "Tab") return; e.preventDefault();
  const f = [...box.querySelectorAll("a[href], button:not([disabled]), summary, input, select")].filter((x) => (x.checkVisibility ? x.checkVisibility({ visibilityProperty: true }) : x.offsetParent)), i = f.indexOf(document.activeElement);
  if (f.length) f[e.shiftKey ? (i <= 0 ? f.length : i) - 1 : (i + 1) % f.length].focus(); };
/* 0.7.41: a window made smaller, or a phone turned round, puts what is open back on the screen: one place for all of them (the search dialog, the
   filter sheet and a select's list keep to it by their own style and menuPlace) */
const refit = () => {
  const b = document.querySelector(".share-b[aria-expanded='true']"), m = document.querySelector("details.menu[open]");
  if (b) sharePlace(document.getElementById(b.getAttribute("aria-controls")), b);
  if (m && !m.querySelector("summary").offsetParent) m.open = false; /* the wide header has menus of its own */
  if (PK.cur && PK.at) PK.at();
  TIP.fit();
};
/* keep the panel on screen (a desktop): above its button when there is room, else below, else on the side with more room, and to the
   right or the left of the button; again each time a row inside it opens, which makes it taller. A phone's sheet is fixed */
function sharePlace(p, b) {
  p.style.left = ""; p.style.right = ""; p.style.top = ""; p.style.bottom = ""; p.style.maxHeight = "";
  if (getComputedStyle(p).position === "fixed") return;
  const hh = (document.querySelector(".top") || { getBoundingClientRect: () => ({ bottom: 0 }) }).getBoundingClientRect().bottom; let br = b.getBoundingClientRect();
  if (br.top < hh || br.bottom > innerHeight) { b.scrollIntoView({ block: "center", behavior: "instant" }); br = b.getBoundingClientRect(); } /* a window made narrower has moved the button away */
  const need = p.offsetHeight + 12;
  const above = br.top - hh - 12, below = innerHeight - br.bottom - 12, up = above >= need || above >= below;
  if (!up) { p.style.bottom = "auto"; p.style.top = "calc(100% + 6px)"; }
  if (Math.min(up ? above : below, 640) < need) p.style.maxHeight = Math.min(up ? above : below, 640) + "px"; /* at least 200: a lower window has the sheet (style.css) */
  const r = p.getBoundingClientRect();
  if (r.right > innerWidth - 12) { p.style.left = "auto"; p.style.right = "0"; }
  if (p.getBoundingClientRect().left < 12) { p.style.right = "auto"; p.style.left = 12 - b.closest(".share").getBoundingClientRect().left + "px"; }
}
/* 0.7.27 (acceptance): a ready card starts loading as the pointer or focus reaches its Share button, so the panel rarely opens on an empty frame */
function shareWarm(e) {
  const b = e.target.closest && e.target.closest(".share-b"), p = b && document.getElementById(b.getAttribute("aria-controls"));
  const im = p && p.querySelector(".sp-img img[data-src]");
  if (im && !im.dataset.warm) { im.dataset.warm = "1"; new Image().src = im.dataset.src; }
}
if (typeof document !== "undefined" && document.addEventListener) ["pointerover", "focusin", "touchstart"].forEach((k) => document.addEventListener(k, shareWarm, { passive: true }));
const shSheet = () => matchMedia("(max-width:640px),(max-height:520px)").matches; /* where style.css makes the panel a sheet */
function shareOpen(b, viaLink) {
  shareClose();
  const p = document.getElementById(b.getAttribute("aria-controls")), live = SHARE_LIVE[p.id], ch = p.id.slice(3);
  if (live) shareFill(p, live());
  else if (p.id === "sh-page" && VIEW_NOW === "changes") shareFill(p, updShare());
  else if (CHART_ID[ch]) shareFill(p, chartShare(ch, p.dataset.t, p.querySelector('.sp-dl a[href$=".csv"]').getAttribute("href").split("/").pop(), p.querySelector(".sp-src").innerHTML));
  /* the phone sheet's title row and its close button are added as it opens: no page carries a copy of them in each panel */
  if (!p.querySelector(".sp-top")) { const t = document.createElement("div"); setHTML(t, `<div class="sp-top"><b>${esc(L("share"))}</b><button type="button" class="btn icon sm sp-x" data-shx aria-label="${esc(L("sh_close"))}">×</button></div>`); p.prepend(t.firstElementChild);
    /* 0.7.43: like every sheet, it opens at half the screen and grows once it is scrolled; its title row is dragged down to close it */
    dragOff(p, { host: p.querySelector(".sp-top"), can: () => shSheet(), done: () => shareClose(true) });
    p.addEventListener("scroll", () => { if (p.scrollTop > 4) p.classList.add("tall"); }, { passive: true }); }
  /* the platform addresses of a prerendered page are made as the panel opens (they are three encodings of the text on every panel) */
  if (!p.querySelector("a[data-net]")) { const t = document.createElement("div"); setHTML(t, shareNets(p.dataset.u, p.dataset.t)); p.querySelector(".sp-sys").after(...t.children); }
  /* 0.7.32: the ready comparison picture, one tap from every Share panel (added as it opens, like the platforms) */
  const act = p.querySelector(".sp-act"); if (act && !act.querySelector("[data-board]")) { const t = document.createElement("div"); setHTML(t, `<a class="shm" data-board href="${esc(makeURL("k=board"))}" ${rnd(L("sh_board"), ICON_BOARD)}</a>`); act.append(t.firstElementChild); }
  p.hidden = false; b.setAttribute("aria-expanded", "true"); p.classList.remove("tall"); p.scrollTop = 0; if (shSheet() && !viaLink) document.documentElement.classList.add("share-open");
  if (navigator.share && matchMedia("(pointer: coarse)").matches) p.querySelectorAll(".sp-sys").forEach((x) => { x.hidden = false; });
  if (!viaLink) OVL.open("share", () => shareClose()); /* on a desktop as on a phone, Back closes the open menu first (验收标准 G1) */
  sharePlace(p, b);
  shareImg(p); picWatch(p);
  if (!viaLink) p.focus({ preventScroll: true }); /* focus goes in; it returns to the button when the panel closes (Escape, ×) */
}
function initShare() {
  document.addEventListener("click", (e) => {
    const b = e.target.closest(".share-b");
    if (b) { if (b.getAttribute("aria-expanded") === "true") shareClose(); else shareOpen(b); return; }
    if (e.target.closest("[data-shx]")) { shareClose(true); return; }
    const pp = e.target.closest(".share-pop"), ms = pp ? pp.dataset.ms || "page" : "page";
    const nt = e.target.closest("a[data-net]");
    if (nt) { made(ms, nt.dataset.net === "telegram" ? "tg" : nt.dataset.net);
      /* LinkedIn's share address takes a link and no text: the text is copied, and a note says to paste it */
      if (nt.dataset.net === "linkedin") { const pd = nt.closest(".share-pop").dataset; TIP.copy(nt, sayLink(pd.t, pd.u), L("sh_paste"), null); }
      return; }
    const ss = e.target.closest("[data-shs]");
    if (ss) { const text = sayLink(pp.dataset.t, pp.dataset.u), f = pp._file, d = f && navigator.canShare({ files: [f] }) ? { files: [f], text } : { text: pp.dataset.t, url: pp.dataset.u };
      navigator.share(d).then(() => made(ms, "share")).catch(() => {}); return; }
    const cl = e.target.closest("[data-cpl]");
    if (cl) { TIP.copy(cl, pp.dataset.u, L("copied"), null); made(ms, "link"); return; }
    const sv = e.target.closest("[data-sv]");
    if (sv) { const im = pp.querySelector(".sp-img img"); if (!im || !im.src) return;
      const fn = `${pp.dataset.fn}.png`; savePic(sv, im.src, fn, () => blobAt(im.src), () => fileDown(sv, im.src, fn));
      if (inApp()) { pp.querySelector(".sp-hold").hidden = false; im.scrollIntoView({ block: "nearest" }); } made(ms, "download"); return; }
    const u = e.target.closest("[data-shu]");
    if (u) { TIP.copy(u, sayLink(u.dataset.t, u.dataset.shu), L("copied"), u.previousElementSibling); made(ms, "text"); return; }
    const c = e.target.closest("[data-shc]");
    if (c) { const pre = c.closest(".cp-r").querySelector("pre"); TIP.copy(c, pre.textContent, L("copied"), pre); made(ms, "cite"); return; }
    /* a tap outside closes it (on a phone, the dimmed page behind the sheet is the .share box itself) */
    if (!e.target.closest(".share") || e.target.classList.contains("share")) shareClose();
  });
  document.addEventListener("keydown", (e) => { const b = document.querySelector(".share-b[aria-expanded='true']"); if (!b) return; if (e.key === "Escape") shareClose(true); else tabIn(e, document.getElementById(b.getAttribute("aria-controls"))); });
  document.addEventListener("toggle", (e) => { const p = e.target.closest && e.target.closest(".share-pop"), b = p && !p.hidden && document.querySelector(`.share-b[aria-controls="${p.id}"]`); if (b) { if (e.target.open) p.classList.add("tall"); sharePlace(p, b); } }, true);
  /* a control cut short with an ellipsis (one line only, rule 12-03) shows its full words on hover */
  document.addEventListener("pointerover", (e) => { const c = e.target.closest && e.target.closest(".chip,.btn,.ttag,.nptag,.att-n"); if (c && !c.title && c.scrollWidth > c.clientWidth + 1) c.title = c.textContent.trim(); });
  /* a link to #d-embed opens the menu and its embed section */
  const emb = () => { const d = location.hash === "#d-embed" && document.getElementById("d-embed"); if (d) { const sh = d.closest(".share"); shareOpen(sh.querySelector(".share-b"), true); d.open = true; sh.scrollIntoView({ block: "center" });
    /* the menu scrolls inside itself: the section is brought into its view, again once the menu's image has loaded above it and pushed it down */
    const show = () => { if (d.open && location.hash === "#d-embed") d.scrollIntoView({ block: "nearest" }); }, im = sh.querySelector(".sp-img img");
    show(); requestAnimationFrame(show); setTimeout(show, 400); if (im && !im.complete) im.addEventListener("load", show, { once: true });
    hashOpened(d, () => { d.open = false; shareClose(); }); } };
  emb(); addEventListener("hashchange", emb);
}
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/* three formats: one line in the page's language, APA and BibTeX (CITATION.cff says the same) */
function citeSet(url, checked) {
  const v = "v" + D.release.data_version, y = checked.slice(0, 4), n = new Date();
  /* A25/B19/C20: the reader's day, never before the day the data was checked (the check is dated in UTC+8; a reader west of it
     can still be on the day before) */
  const local = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`, today = local < checked ? checked : local;
  const t = { m: +today.slice(5, 7) - 1, d: +today.slice(8, 10), y: today.slice(0, 4) };
  /* a page about the tracker (about, disclaimer, the method and the notes) is cited as a web page, not as the data set */
  const kind = ["about", "disclaimer", "method", "prose"].includes(D.page) ? "Web page" : "Data set";
  return [
    [L("cite_one"), L("cite_line")(url.replace(/^https?:\/\//, ""), fmtDate(checked), v)],
    ["APA", `Zhao, B. (${y}). Post-Quantum Blockchains (data version ${v}) [${kind}]. Retrieved ${MONTHS_EN[t.m]} ${t.d}, ${t.y}, from ${url}`],
    ["BibTeX", `@misc{pqblockchains${y},\n  author = {Zhao, Balance},\n  title = {Post-Quantum Blockchains},\n  year = {${y}},\n  note = {Data version ${v}, checked ${checked}},\n  url = {${url}},\n  urldate = {${today}}\n}`],
  ];
}
/* a citation printed in a page; the reader's own date replaces the build's when the page opens (initCite) */
const citeCode = (i, url, d, id, tag = "code") => `<${tag} class="cite${tag === "pre" ? " mono" : ""}"${id ? ` id="${id}"` : ""} data-cf="${i}" data-u="${esc(url)}" data-d="${d}">${esc(citeSet(url, d)[i][1])}</${tag}>`;
function initCite() {
  document.querySelectorAll("[data-cf]").forEach((e) => { const x = citeSet(e.dataset.u, e.dataset.d)[+e.dataset.cf][1]; if (e.closest(".share-pop")) e.innerHTML = citeFmt(x); /* html-ok: a citation is copied as written; citeFmt sets its own markup, and zhKeep or a date style would change the text that is copied */ else e.textContent = x; });
}
/* ?shot=1 on the home page: lays out every chart and every chain's share card as it is printed in the image files, with
   the two credit lines and the logo, for scripts/site/shots.js to capture (the page itself never shows these) */
const SHOT_CSS = `.shooting *,.shooting *::before,.shooting *::after{transition:none!important;animation:none!important}.shooting body>:not(main){display:none!important}.shooting main,.shooting #app{margin:0!important;padding:0!important;max-width:none!important}
.shots{display:grid;gap:48px;padding:48px;justify-items:start;background:var(--bg)}
.shot{width:960px;box-sizing:border-box;padding:12px 0 24px;background:var(--surface);display:grid;gap:18px}.shot a{text-decoration:none;color:inherit}
.shot .fig{margin:0;border:0;padding:0;box-shadow:none;background:none;max-width:none;content-visibility:visible}
.shot .fig-f{display:none}
.shot{position:relative}.shot-wm{position:absolute;top:14px;right:var(--sp-5);display:flex;align-items:center;gap:8px;opacity:.6;font:500 12px/1 var(--f-mono);color:var(--ink-3);pointer-events:none}.shot-wm svg{width:20px;height:20px;flex:none}
.shot-f{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;margin:0 var(--sp-5);border-top:1px solid var(--line);padding-top:14px;font:500 13px/1.6 var(--f-sans);color:var(--ink-2)}
.shot-f b{display:block;font-weight:600;color:var(--ink)}.shot-f svg,.sc-id svg{width:36px;height:36px;flex:none}
.shot-card{width:1200px;height:630px;padding:52px 64px 44px;display:flex;flex-direction:column;gap:0;background:var(--bg)}
.sc-u{font:500 18px/1 var(--f-mono);color:var(--ink-3);letter-spacing:.02em}
.sc-m{margin-top:auto;display:flex;align-items:center;gap:28px}.sc-m .cic{--sz:96px!important;width:96px;height:96px}
.sc-m h1{margin:0;font:600 60px/1.08 var(--f-display);letter-spacing:-.02em;color:var(--ink-2)}.sc-m h1 b{color:var(--ink);font-weight:600}
.shot-card .scale6{margin-top:44px;gap:10px}.shot-card .scale6 .lv{font-size:19px;gap:14px}.shot-card .scale6 .lv .n{font-size:20px}
.shot-card .scale6 .blk{height:24px;border-radius:7px}.shot-card .scale6 .lv.cur .blk{height:40px;margin-block:-8px}
.sc-f{margin-top:auto;display:flex;justify-content:space-between;align-items:center;gap:24px;border-top:2px solid var(--line);padding-top:22px;font:500 20px/1.3 var(--f-sans);color:var(--ink-2)}
.sc-id{display:flex;align-items:center;gap:16px;font:500 17px/1 var(--f-mono);color:var(--ink-3)}`;
function buildShots() {
  const de = document.documentElement;
  de.classList.add("shooting"); de.classList.remove("anim");
  const st = document.createElement("style"); st.textContent = SHOT_CSS; document.head.appendChild(st);
  const logo = document.querySelector("svg.logo").outerHTML, dv = "v" + D.release.data_version;
  /* each chart is captured on the page it lives on: the home page gives its charts and the share cards, the milestones
     page the charts listed in FIG_PAGE (scripts/site/shots.js visits both; scripts/archive.py checks every chart ID) */
  const ms = D.page === "milestones";
  /* ?shot=1&seen=1: the charts as a reader has them on the screen, each by night and by day and in every range of its own (0.7.60); without it, the archived originals */
  const seen = /[?&]seen=1\b/.test(location.search), RNG = { "fig-months": ["all", "y2", "m3"] };
  const charts = Object.entries(CHART_ID).filter(([fid]) => !!FIG_PAGE[fid] === ms).flatMap(([fid, n]) => seen ? (RNG[fid] || [""]).flatMap((r) => ["dark", "light"].map((t) => [fid, n, seenName(fid, t, r), t, r])) : [[fid, n, n, "light", ""]]).map(([fid, n, file, theme, rng]) => {
    const f = document.getElementById(fid);
    if (!f) throw new Error(`chart ${n} (${fid}) is not on the ${D.page} page`);
    const c = f.cloneNode(true);
    if (rng) { setHTML(c.querySelector("#mbody"), monthsBody(rng)); c.querySelector("#mo-sub").textContent = L("mo_note2")(D.chain_count, rng); }
    c.classList.remove("mf", "open"); c.classList.add("in");
    /* a line that asks the reader to click means nothing on an image */
    c.querySelectorAll(".fig-t > :not(h2):not(h3), .qcta, .anchor, .mf-b, .term.i").forEach((e) => e.remove()); /* the ⓘ buttons too, before the text below is rewritten (or their "?" stays as text) */
    c.querySelectorAll(".fig-h > p").forEach((p) => { p.textContent = p.textContent.replace(/\s*(Select a stage to filter the table\.|点选阶段可筛选下方表格。)$/, ""); });
    /* 0.7.8: an image shows what a reader opens on the page: the chains at stages 2 to 4 under their rows; the tap hints,
       the chevrons and the links to the table mean nothing on an image */
    c.querySelectorAll(".sr-p[data-shot-open]").forEach((e) => { srFill(e); e.hidden = false; });
    c.querySelectorAll(".goal-l, .fig-top, .sr-go, .sr-b .chev, .fig-h a[href^='#chains']").forEach((e) => e.remove());
    c.querySelectorAll('[aria-hidden="true"]').forEach((e) => { if (/^[→↗]$/.test(e.textContent.trim())) e.remove(); });
    c.querySelectorAll("[id]").forEach((e) => e.removeAttribute("id"));
    c.removeAttribute("id");
    /* the credit also sits inside the chart area, so cropping off the bottom strip still leaves it */
    return `<div class="shot" data-shot="${file}" data-theme-shot="${theme}"><div class="shot-wm">${logo}<span>github.com/Balance0014/post-quantum-blockchains · @balance0014</span></div>${c.outerHTML}<div class="shot-f"><div><b>${esc(L("shot_l1"))}</b><span>${esc(L("shot_l2")(fmtDate(D.asof), dv, `${dv}-${n}`))}</span></div>${logo}</div></div>`;
  }).join("");
  const cards = ms || seen ? "" : D.chains.map((c) => {
    const [nm, rest] = L("card_l1")(name(c), c.stage, stageName(c.stage));
    return `<div class="shot-card" data-shot="cards/${c.id}" data-theme-shot="dark"><div class="sc-u">balance0014.github.io/post-quantum-blockchains${lang === "zh" ? "/zh" : ""} · @balance0014</div>
      <div class="sc-m">${chainIcon(c, 96).replace(' loading="lazy"', "")}<h1><b>${esc(nm)}</b>${esc(rest)}</h1></div>${scale6(c.stage)}
      <div class="sc-f"><span>${esc(L("card_l2")(fmtDate(c.reviewed)))}</span><span class="sc-id">${logo}</span></div></div>`;
  }).join("");
  setHTML(document.getElementById("app"), `<div class="shots">${charts}${cards}</div>`);
  document.querySelectorAll(".shots .nic").forEach((e) => { e.textContent = e.dataset.l; e.classList.add("txt"); }); /* drawn as text, so the SVG keeps it */
  document.querySelectorAll(".shots img[loading=lazy]").forEach((i) => { i.loading = "eager"; }); /* off-screen lazy images would never load */
  const imgs = [...document.querySelectorAll(".shots img")].map((i) => i.complete ? null : new Promise((ok) => { i.onload = i.onerror = ok; }));
  /* the copied chart keeps the places its labels had on the page, whose plot is narrower: placed again at the image's width (12-25: names printed over each other) */
  window.SHOT_FIT = () => document.querySelectorAll(".shots .cum").forEach(fitLabels);
  Promise.all([document.fonts.ready, ...imgs]).then(() => { window.SHOT_FIT(); window.SHOTS = [...document.querySelectorAll("[data-shot]")].map((e) => ({ name: e.dataset.shot, theme: e.dataset.themeShot })); });
}
const SRC_CHAINS = `<a href="${href("data/")}">${esc(L("src_site"))}</a>`;
/* a search with no match: what was searched, how else to search, and the way to ask for a listing */
/* a search for the idea rather than a coin ("抗量子", "quantum", "PQ", "原生") gets the native chains, not look-alike names */
const PQ_WORDS = /抗量子|量子|原生|quantum|post[- ]?quantum|^\s*pq\s*$|pqc|native/i;
const pqHint = (q) => PQ_WORDS.test(q) ? `<span class="dym"><a href="${href("")}#chains?cat=native">${esc(L("see_native"))}\u00a0→</a></span>` : "";
const tokenOf = (q) => (q.trim() ? find(q).token : null);
/* 0.7.31: someone pastes an address (or a key) into a coin search (isAddr): the search says where it can be checked, never repeats it and never puts it in a link */
const addrHint = () => `<b>${esc(L("nf_addr"))}</b><span><a href="${href("quantum-address-check/")}">${esc(L("ac_go"))}\u00a0→</a></span>`;
const rulesLink = () => `<a class="nf-rules" href="${href("listing/")}">${esc(L("nf_rules"))}\u00a0→</a>`;
/* a coin the data leaves out: why it has no page */
const leftText = (tk) => {
  const zh = lang === "zh", n = zh && tk[1] ? tk[1] : tk[0], s = tk[2] ? (zh ? `（${tk[2]}）` : ` (${tk[2]})`) : zh && /[A-Za-z0-9]$/.test(n) ? " " : "";
  return tk[4] ? L("nf_closed")(n, s, tk[4][zh ? 1 : 0]) : L("nf_token")(n, s, LEFT[1][tk[3]][zh ? 1 : 0]);
};
/* the same, above a list that also holds chains whose names start with it ("quant": Quant is a token, QuantumCoin a chain) */
const leftRow = (tk) => `<li class="cl-none" role="presentation"><b>${esc(leftText(tk))}</b><span>${rulesLink()}</span></li>`;
/* one line for a name typed where a chain is picked (compare, the image maker) that is no chain to pick */
const cut40 = (t) => { const a = [...t.trim()]; return a.length > 41 ? a.slice(0, 40).join("") + "…" : a.join(""); }; /* a long text shown back says that it goes on */
const pickSay = (t) => { const tk = tokenOf(t); return tk ? leftText(tk) : isAddr(t) ? L("nf_addr") : L("mk_bad")(cut40(t)); };
const notFound = (q, dym) => { const tk = tokenOf(q); return tk ? `<b>${esc(leftText(tk))}</b>${tokHint()}<span>${rulesLink()}</span>` : notFoundPlain(q, dym); };
/* every match is a guess, and none clear enough for Enter to open ("QOM" is one letter from QOR): say the name has no page before guessing */
/* the words of a chain's algorithm or labels a search found it by: shown beside its name, so the row says why it is there */
const hayWord = (c, q) => { const n = norm(q), w = !n ? "" : hayText(c).split(/ \| |[,;，；、()（）]/).map((x) => x.trim()).find((x) => norm(x).includes(n)) || ""; return w.length > 28 ? "" : w; };
const onlyGuess = (r) => !r.exact && !r.go && r.hits.length > 0 && r.hits.every((h) => h.tier >= 5);
const unlisted = (q) => `<li class="cl-none" role="presentation"><b>${esc(L("nf_no")(cut40(q)))}</b><span>${esc(L("nf_why"))}${lang === "zh" ? "" : " "}${rulesLink()}</span></li>`;
const notFoundPlain = (q, dym) => {
  if (isAddr(q)) return addrHint();
  const rd = !PQ_WORDS.test(q) && typeof PQNews === "object" && D && D.chains ? PQNews.read(D.chains, q, { lang }) : null; /* 0.7.64 */
  if (rd && rd.coins.length && (rd.wh || rd.terms.length)) return `<b>${esc(L("nf_name"))}</b><span class="hid">${rd.coins.slice(0, 3).map((c) => chainLink(c)).join(" ")}</span><span><a href="${href("changes/")}?q=${encodeURIComponent(q.trim().slice(0, 80))}">${esc(L("nf_updq")(cut40(q)))}\u00a0→</a></span>`;
  const idea = PQ_WORDS.test(q), head = L(idea ? "nf_q" : "nf_no")(cut40(q));
  return `<b>${esc(head)}</b>${idea ? pqHint(q) : `${dym}<span>${esc(L("nf_why"))}${lang === "zh" ? "" : " "}${rulesLink()}</span>`}<span>${esc(L("nf_hint"))}</span>${tokHint()}<span><a href="${URL_SUBMIT}" target="_blank" rel="noopener">${esc(L("foot_btn_submit"))}\u00a0↗</a>${info(L("sub_gh"), L("foot_btn_submit"))} · <a href="${URL_MAIL}">${esc(L("f_mail"))}</a></span>`;
};
/* 0.7.14: one closing card for both reports: an error, and a chain that is missing */
const submitBox = () => `<div class="card subbox"><div><b>${esc(L("cl_h"))}</b><p>${esc(L("cl_p"))}</p></div><div class="sub-go"><a class="btn primary" href="${URL_FIX}" target="_blank" rel="noopener">${esc(L("foot_btn_fix"))}\u00a0↗</a><a class="btn" href="${URL_SUBMIT}" target="_blank" rel="noopener">${esc(L("foot_btn_submit"))}\u00a0↗</a></div>${noGh()}</div>`;
/* tokens on another chain (ERC-20, SPL, BEP-20) are not chains: point to the chain they live on */
const TOK_CHAINS = ["tron", "ethereum", "bnb-chain", "solana"];
function tokHint() {
  if (!TOK_CHAINS.every((id) => D.chains.some((c) => c.id === id))) return "";
  /* the words in odd places are the three chain names, each linked to its page */
  return `<span class="tok">${L("nf_tok").map((w, i) => i % 2 ? `<a href="${chainURL(TOK_CHAINS[(i - 1) / 2])}">${esc(w)}</a>` : esc(w)).join("")}</span>`;
}
const anchorBtn = (id, title) => `<button type="button" class="anchor" data-anchor="${id}" aria-label="${esc(L("copy_link"))}${CO()}${esc(title)}">${ICON_LINK}</button>`;
/* a page's contents (0.7.32): on a wide screen a rail at the right of the text; below 1100 px one row of the chapters that stays in
   view under the header, instead of the "On this page" menu, so the reader always sees where they are and the next chapter is one tap away */
/* a long heading's label is the part before its colon, without its brackets ("Kaspa", "Every metric"): the heading itself has the rest */
const tocLab = (t) => { const m = /^(.{3,}?)(?:: |：)/.exec(t); return m ? m[1].replace(/\s*[（(][^（()）]*[)）]/g, "").replace(/([A-Za-z0-9])(?=[\u3400-\u9fff])/g, "$1 ") : t; };
const tocNav = (items, cls = "") => `<nav class="toc scroll-x${cls}" aria-label="${esc(L("toc"))}">${items.map(([id, t]) => `<a href="#${id}"><span>${esc(tocLab(t))}</span></a>`).join("")}</nav>`;
const secH = (id, eyebrow, title, lede, after = "") => `<div class="sec-h">${eyebrow ? `<span class="eyebrow">${esc(eyebrow)}</span>` : ""}<div class="h2row"><h2 id="${id}-h">${hT(title)}</h2>${after ? `<span class="chain-count">${after}${anchorBtn(id, title)}</span>` : anchorBtn(id, title)}</div>${lede ? `<p>${lede}</p>` : ""}</div>`;
/* chart 1 (0.7.8, 专页 12-10): how far the largest chains have got. One row per stage, most advanced first: its name, a bar
   and its count, each said once; the title states the answer (worked out from the data) and the line under it the scope.
   A row is a button that lists its chains in place under it, with a link to the same chains in the table (a step in the
   browser's history, so Back returns here). The chart always counts every chain: it never follows the table's filters. */
/* the chains behind a number of a chart are drawn when it is opened (0.7.31): three charts carried every name twice in the page, unseen */
const srFill = (box) => { if (box.childElementCount) return; const s = +box.dataset.s, cs = D.chains.filter((c) => c.rank != null && c.category === "needs_upgrade" && c.stage === s).sort((a, b) => a.rank - b.rank);
  setHTML(box, `${chainList(cs, 16, "sr-cl")}<a class="sr-go" href="#chains?scope=top&amp;stage=${s}">${esc(L("st_go")(cs.length))}\u00a0<span aria-hidden="true">→</span></a>`); };
const pickList = (btn, all, box, html) => { const was = btn.getAttribute("aria-expanded") === "true";
  document.querySelectorAll(all).forEach((b) => b.setAttribute("aria-expanded", "false"));
  setHTML(box, was ? "" : html()); box.hidden = was; if (!was) btn.setAttribute("aria-expanded", "true"); };
function stackHTML(top) {
  const by = [0, 1, 2, 3, 4, 5].map((s) => top.filter((c) => c.stage === s).length);
  const live = by[4] + by[5], max = Math.max(1, ...by);
  const rows = [5, 4, 3, 2, 1, 0].filter((s) => by[s]).map((s) => {
    return `<li class="srow s${s}"><button type="button" class="sr-b" aria-expanded="false" aria-controls="sr-p${s}"><span class="sr-l">${badge(s)}</span><span class="sr-bar"><i style="width:${Math.max(2, (by[s] / max) * 100).toFixed(1)}%"></i></span><b class="sr-n">${by[s]}</b>${ICON_CHEV}</button>
      <div class="sr-p" id="sr-p${s}" data-s="${s}"${s >= 2 ? " data-shot-open" : ""} hidden></div></li>`;
  }).join("");
  return fig({ id: "fig-stages", say: { k: live, n: top.length }, h: "h2", title: L("st_title")(live, top.length), sub: esc(L("st_scope")()) + (live ? `${lang === "zh" ? "；" : "; "}${esc(L("en_up_aud")(top.filter((c) => c.stage >= 4 && c.audit !== "none_found").length, live))}` : "") + (top.some((c) => c.stage >= 4 && c.id === "starknet") ? info(L("en_up_cav"), L("us_how")) : ""), csv: "chart-top-stages.csv",
    src: `${SRC_CHAINS} · ${esc(L("mcap_src")(fmtDate(D.mcap_date)))}`,
    hint: L("st_hint"), body: `<ul class="srows"><li class="sr-hd" aria-hidden="true">${esc(L("f_top"))}</li>${rows}</ul>` }); /* 0.7.25: the counts are the top N's; the table's stage chips count all chains, so the column says which */
}
/* the timeline colors a chain by its category: post-quantum native, or upgraded and opt-in on mainnet */
const catCls = (c) => (c.category === "native" ? "s5" : "s4");
const catKeys = (cs, round) => `<div class="keys">${["native", "needs_upgrade"].filter((k) => cs.some((c) => c.category === k)).map((k) => `<span class="${k === "native" ? "s5" : "s4"}"><i${round ? ' class="round"' : ""}></i>${esc(L("tl_keys")[k])}</span>`).join("")}</div>`;
const msUTC = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +(d.slice(8, 10) || 15));
/* the cards of the milestone charts (cardHTML): a chart mark carries its card as data-card; the popover shows it (showPop). A mark with nothing to say has none */
/* single quotes round the JSON: its double quotes then need no escape (&quot; was most of the attribute) */
const cardAttr = (o) => (cardHTML(o) ? ` data-card='${JSON.stringify(o).replace(/&/g, "&amp;").replace(/'/g, "&#39;").replace(/</g, "&lt;")}'` : "");
const msEv = (c) => ({ t: L("ms_live"), w: L("ms_basis")(L("since_basis")[c.since.basis]) + (c.since.grade === "official" ? " · " + L("since_dagger") : "") });
function msDotCard(c, i, pts) { const y = c.since.date.slice(0, 4), inY = pts.filter((p) => p.since.date.slice(0, 4) === y), k = inY.indexOf(c) + 1;
  return { ci: c.id, t: name(c), d: fmtDate(c.since.date), rank: L("ms_rank")(i + 1, pts.length), x: inY.length > 1 ? L("ms_yr")(k, inY.length, y) : "", evh: L("ms_evh"), ev: [msEv(c)] }; }
/* how far the chains are, as four rows that add up to all of them (0.7.61; it was a sentence above the chart and another below it) */
const cumT = (live, set, main) => { const [h, n, ...k] = L("cum_t"); return `<table class="cum-t"><thead><tr><th scope="col">${esc(h)}</th><th scope="col">${esc(n)}</th></tr></thead><tbody>${[live, main, set - main, D.chains.length - live - set].map((x, i) => `<tr><th scope="row">${esc(k[i])}</th><td>${x}</td></tr>`).join("")}</tbody></table>`; };
/* chart 2: a step line of chains with post-quantum signatures live on mainnet, one step per chain, from the earliest */
function cumHTML() {
  const live = D.chains.filter((c) => c.stage >= 4);
  const pts = live.filter((c) => c.since).sort((a, b) => a.since.date.localeCompare(b.since.date) || a.name.localeCompare(b.name));
  const N = pts.length;
  if (!N) return "";
  const y0 = +pts[0].since.date.slice(0, 4), yc = +D.checked.slice(0, 4);
  const T0 = Date.UTC(y0, 0, 1), T1 = msUTC(D.checked), TY = Date.UTC(yc, 0, 1);
  /* 欠账总表 §6.1: when most launches are this year, this year gets ZOOM % of the width and the earlier years share the
     rest (an uneven scale, said on the axis) */
  const ZOOM = yc > y0 && pts.filter((c) => +c.since.date.slice(0, 4) === yc).length * 3 > N ? 40 : 0;
  const X = (d) => { const t = msUTC(d); return (ZOOM ? (t < TY ? ((t - T0) / (TY - T0)) * (100 - ZOOM) : 100 - ZOOM + ((t - TY) / (T1 - TY)) * ZOOM) : ((t - T0) / (T1 - T0)) * 100).toFixed(2); };
  const top = Math.ceil((N + 1) / 4) * 4;
  const Y = (i) => ((i / top) * 100).toFixed(2);
  let line = "M0,100";
  pts.forEach((c, i) => { line += `H${X(c.since.date)}V${(100 - Y(i + 1)).toFixed(2)}`; });
  line += "H100";
  const dots = pts.map((c, i) => {
    const tip = `${L("since_tip")(name(c), fmtDate(c.since.date), L("since_basis")[c.since.basis])} · ${stageTitle(c.stage)}${c.since.grade === "official" ? " · " + L("since_dagger") : ""}`;
    return `<a class="pt ${catCls(c)}" href="${chainURL(c.id)}" style="left:${X(c.since.date)}%;bottom:${Y(i + 1)}%" aria-label="${esc(tip)}"${cardAttr(msDotCard(c, i, pts))}></a>`;
  }).join("");
  /* 0.7.38: every step before the current year has its own mark above its dot, with the name where there is room (placeMarks). A label that found no room was left out whole, and seven of eleven
     chains could not be told. It carries the dot's card: a pointer goes to the mark first */
  const lab = pts.map((c, i) => +c.since.date.slice(0, 4) < yc ? `<a class="sl" href="${chainURL(c.id)}" style="left:${X(c.since.date)}%;bottom:${Y(i + 1)}%" tabindex="-1" aria-hidden="true"${cardAttr(msDotCard(c, i, pts))}>${chainLab(c, 14)}</a>` : "").join("");
  /* B14: with the current year zoomed in, a year label that would sit against it is left out (the break mark shows the gap) */
  const xl = []; for (let y = y0; y <= yc; y++) if (!(ZOOM && y < yc && X(`${yc}-01-01`) - X(`${y}-01-01`) < 9)) xl.push(`<span${(yc - y) % 2 ? ' class="d2"' : ""} style="left:${X(`${y}-01-01`)}%">${y}${ZOOM && y === yc ? ` <small>${esc(L("cum_zoom"))}</small>` : ""}</span>`);
  if (ZOOM) ["04", "07", "10"].filter((m) => `${yc}-${m}-01` < D.checked).forEach((m) => xl.push(`<span class="mt" style="left:${X(`${yc}-${m}-01`)}%">${lang === "zh" ? `${+m} 月` : MON[+m - 1]}</span>`));
  const yl = [0, top / 2, top].map((v) => `<span style="bottom:${Y(v)}%">${v}</span>`).join("");
  const k = pts.filter((c) => +c.since.date.slice(0, 4) === yc).length, nat = live.filter((c) => c.stage === 5).length, set = new Set(D.ahead.goals.map((g) => g.id)).size;
  const half = ([t, s]) => `<div class="cum-h"><h3>${esc(t)}</h3><p>${lang === "zh" ? s.match(/[^，]+，?/g).map((x) => `<span class="nb-w">${esc(x)}</span>`).join("") : esc(s)}</p></div>`, [lh, ls] = L("cum_h")();
  return fig({ id: "fig-since", say: { n: live.length, k, y: yc }, since: 1, h: "h2", scope: L("sc_all")(D.chains.length), title: L("cum_title"), tbl: cumT(live.length, set, new Set(D.ahead.goals.filter((g) => ["mainnet", "default"].includes(g.due)).map((g) => g.id)).size), csv: "chart-mainnet-since.csv", src: SRC_CHAINS,
    body: `<div class="cum-2">${half([lh, ls(nat, ...((t) => [t, live.length - nat - t])(live.filter((c) => c.stage === 4 && c.ht).length))])}<div class="cum"><div class="yax" aria-hidden="true">${yl}</div><div class="cw"><div class="plot grow-y">${WM_BOX}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="area" d="${line}V100H0Z"/><path d="${line}"/></svg>${ZOOM ? `<i class="cum-brk" style="left:${100 - ZOOM}%" aria-hidden="true"></i>` : ""}${lab}${dots}
      </div>
      <div class="xax" aria-hidden="true">${ZOOM ? `<i class="xbrk" style="left:${100 - ZOOM}%"></i>` : ""}${xl.join("")}</div></div></div>${half(L("gz_side")(set))}${goalsChart()}</div>${catKeys(live, true).replace("</div>", `<span class="goal-key"><i class="goal-d"></i>${esc(L("gz_key")[0])}</span><span class="goal-key"><i class="goal-d pre"></i>${esc(L("gz_key")[1])}</span></div>`)}${undLine()}${goalsList()}` });
}
/* milestones over time: range and granularity change together (all by year, 2 years by month, 3 months by week) */
let mrange = "y2";
/* 0.7.27: the caption under the chart says the granularity of the range chosen (it said "by month" for every range) */
const moSub = () => { const el = document.getElementById("mo-sub"); if (el) el.textContent = L("mo_note2")(D.chain_count, mrange); };
const isoDay = (t) => new Date(t).toISOString().slice(0, 10);
function bins(range) {
  const ev = D.events, c = D.checked;
  const cy = +c.slice(0, 4), cm = +c.slice(5, 7);
  const out = [];
  if (range === "all") {
    const y0 = ev.length ? +ev[0][0].slice(0, 4) : cy;
    for (let y = y0; y <= cy; y++) out.push({ k: String(y), lab: String(y), test: (d) => +d.slice(0, 4) === y });
  } else if (range === "y2") {
    for (let i = 23; i >= 0; i--) { const t = new Date(Date.UTC(cy, cm - 1 - i, 1)); const ym = isoDay(t).slice(0, 7); out.push({ k: ym, lab: lang === "zh" ? ym.replace("-", ".") : `${MON[t.getUTCMonth()]} ${t.getUTCFullYear()}`, test: (d) => d.slice(0, 7) === ym }); }
  } else {
    const now = msUTC(c), dow = (new Date(now).getUTCDay() + 6) % 7, mon = now - dow * 864e5;
    for (let i = 12; i >= 0; i--) { const a = mon - i * 7 * 864e5, b = a + 7 * 864e5; const lab = fmtDate(isoDay(a)); out.push({ k: isoDay(a), lab: lang === "zh" ? isoDay(a).slice(5) : lab.replace(/ \d{4}$/, ""), full: L("wk")(lab), test: (d) => d.length === 10 && msUTC(d) >= a && msUTC(d) < b }); }
  }
  return out.map((bn) => { const a = [0, 0, 0]; for (const [d, t] of ev) if (bn.test(d)) a[t]++; return Object.assign(bn, { a }); });
}
/* what the share text says of the range on the screen: the steps the bars count, and how many chains took them (0.7.60) */
const moSay = () => { const bs = bins(mrange), ev = D.events.filter((e) => bs.some((b) => b.test(e[0]))); return { r: mrange, y: bs[0].k.slice(0, 4), n: new Set(ev.map((e) => e[2])).size, k: ev.length }; };
function monthsBody(range) {
  const rows = bins(range);
  const max = Math.max(1, ...rows.map((r) => r.a[0] + r.a[1] + r.a[2]));
  const half = max * 1.12 / 2, ten = 10 ** Math.floor(Math.log10(Math.max(1, half))), top = 2 * Math.max(2, Math.ceil([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((k) => k * ten >= half) * ten)); /* 0.7.39: round steps (it read 68 and 136) */ /* 12% headroom: the tallest bar's own count stays inside the plot (0.7.9: it ran into the watermark row) */
  const cols = rows.map((r, idx) => {
    const segs = r.a.map((n, j) => n ? `<i class="s${j + 2}" style="height:${(n / top) * 100}%"></i>` : "").join("");
    const tip = L("mo_tip")(r.full || r.lab, r.a);
    const n = r.a[0] + r.a[1] + r.a[2]; /* 欠账总表 §6.1: each bar shows its total, as the year chart does */
    const prev = idx ? rows[idx - 1].a[0] + rows[idx - 1].a[1] + rows[idx - 1].a[2] : 0;
    const card = cardAttr({ d: r.full || r.lab, v: String(n), u: L("mo_u"), chg: idx && prev ? { p: pctChange(n, prev), vs: L("mo_vs")[range] } : null, bar: L("mo_types").map((t, j) => [t, r.a[j], `var(--s${j + 2})`]), bn: 1 });
    return `<div class="mc" tabindex="0"${card} aria-label="${esc(tip)}" role="img">${segs}${n ? `<span class="yv">${n}</span>` : ""}</div>`;
  }).join("");
  const every = rows.length > 16 ? 3 : rows.length > 8 ? 2 : 1;
  const xl = rows.map((r, i) => { const k = rows.length - 1 - i; return k % every ? "<span></span>" : `<span${every > 1 && k % (every * 2) ? ' class="d3"' : ""}>${esc(r.lab)}</span>`; }).join("");
  /* the years before the 2-year window are sparse: say how sparse, so the window does not hide them silently */
  let note = "";
  if (range !== "all") {
    const y = +rows[0].k.slice(0, 4) + (range === "y2" && rows[0].k.slice(5) !== "01" ? 1 : 0);
    const before = {}; for (const [d] of D.events) { const yy = +d.slice(0, 4); if (yy < y) before[yy] = (before[yy] || 0) + 1; }
    const m = Math.max(0, ...Object.values(before));
    if (m && L("mo_sparse")(y, m)) note = `<p class="fine-note mo-note">${esc(L("mo_sparse")(y, m))}</p>`;
  }
  return `<div class="mchart"><div class="yax" aria-hidden="true"><span>${top}</span><span>${top / 2}</span><span>0</span></div><div class="mplot"><div class="mbars grow-y" style="--cols:${rows.length}">${WM_BOX}${cols}</div><div class="mx" aria-hidden="true" style="--cols:${rows.length}">${xl}</div></div></div>${note}`;
}
function monthsHTML() {
  const seg = `<div class="seg" role="group" aria-label="${esc(L("rng_label"))}">${["all", "y2", "m3"].map((r) => `<button type="button" data-rng="${r}" aria-pressed="${mrange === r}">${esc(L("rng")[r])}</button>`).join("")}</div>`;
  const keys = L("mo_types").map((t, j) => `<span class="s${j + 2}"><i></i>${esc(t)}</span>`).join("");
  return fig({ id: "fig-months", say: moSay(), h: "h3", scope: L("sc_all")(D.chain_count), title: L("mo_title2"), sub: `<span id="mo-sub">${esc(L("mo_note2")(D.chain_count, mrange))}</span>` + info(L("mo_fine"), L("mo_title2")) + `${lang === "zh" ? "" : " "}<span class="mo-from">${esc(L("mo_from"))}</span>`, csv: "chart-milestones-month.csv", src: SRC_CHAINS, tools: seg,
    body: `<div id="mbody">${monthsBody(mrange)}</div><div class="keys">${keys}</div>` });
}
/* the same dates by year: one bar per year for the chains added that year (native and upgraded stacked), the running
   total under each year, and below the chart each year's chains in a list that opens on demand */
/* chart (0.7.8): which year post-quantum signatures reached a mainnet. One bar per year with its count on it; the title
   states the first year and the busiest one, the line under it the scope and the chains with no sourced date. A bar is a
   button that lists that year's chains in place under the chart. */
const datedLive = () => D.chains.filter((c) => c.stage >= 4 && c.since).sort((a, b) => a.since.date.localeCompare(b.since.date) || a.name.localeCompare(b.name));
const yrList = (y) => { const dated = datedLive(); return `<p class="am-lh">${esc(y)}</p><div class="yl">${dated.filter((c) => c.since.date.slice(0, 4) === y).map((c) => {
    const tip = L("since_tip")(name(c), fmtDate(c.since.date), L("since_basis")[c.since.basis]);
    return `<a class="rc ${catCls(c)}" href="${chainURL(c.id)}"${cardAttr(msDotCard(c, dated.indexOf(c), dated))} aria-label="${esc(tip)}">${chainLab(c, 20)}<span class="m">${esc(lang === "zh" ? +c.since.date.slice(5, 7) + " 月" : MON[+c.since.date.slice(5, 7) - 1])}</span></a>`; }).join("")}</div>`; };
function sinceHTML() {
  const live = D.chains.filter((c) => c.stage >= 4), dated = datedLive();
  let chart = "", title = L("since_title"), say = { y0: "", y: "", k: 0 };
  if (dated.length) {
    const y0 = +dated[0].since.date.slice(0, 4), y1 = +D.checked.slice(0, 4), years = [];
    for (let y = y0; y <= y1; y++) years.push({ y, inY: dated.filter((c) => +c.since.date.slice(0, 4) === y) });
    const big = years.reduce((m, r) => (r.inY.length > m.inY.length ? r : m), years[0]);
    title = L("yr_title")(y0, big.y, big.inY.length * 2 > dated.length); say = { y0, y: big.y, k: big.inY.length };
    const max = Math.max(1, ...years.map((r) => r.inY.length));
    const cols = years.map((r) => {
      const n = r.inY.length, nat = r.inY.filter((c) => c.category === "native").length;
      const segs = [[nat, "s5"], [n - nat, "s4"]].map(([k, c]) => k ? `<i class="${c}" style="height:${(k / max) * 100}%"></i>` : "").join("");
      return n ? `<button type="button" class="mc yc" data-yr="${r.y}" aria-expanded="false" aria-controls="yr-list" aria-label="${esc(L("yr_bar")(r.y, n))}">${segs}<span class="yv">${n}</span></button>` : `<span class="mc yc" aria-hidden="true"></span>`;
    }).join("");
    const xl = years.map((r) => `<span><b>${r.y}</b></span>`).join("");
    chart = `<div class="mchart ychart"><div class="mplot"><div class="mbars" style="--cols:${years.length}">${WM_BOX}${cols}</div><div class="mx yx" aria-hidden="true" style="--cols:${years.length}">${xl}</div></div></div>`;
  }
  const sub = esc(L("yr_scope")(live.length));
  return fig({ id: "fig-years", say, h: "h3", title, sub, csv: "chart-mainnet-since.csv", src: SRC_CHAINS,
    hint: L("yr_hint"), body: `${chart}${catKeys(live)}${undLine()}<div class="am-list yr-list" id="yr-list" hidden></div>` });
}
/* 0.7.31 (P215): to the right of today, the dates the chains not yet usable have set for themselves (scripts/steps.py ahead). Each stands in the
   quarter or year it falls in by its last day; every one is a row of the list under the chart, with who set it and where. No count is added to the
   line: a date somebody set is not a launch */
function goalCols() {
  const G = D.ahead.goals, now = D.asof, cy = +now.slice(0, 4), cq = Math.ceil(+now.slice(5, 7) / 3), cols = [];
  if (G.some((g) => g.past)) cols.push({ y: L("st_past"), q: "", g: G.filter((g) => g.past) });
  const open = G.filter((g) => !g.past), qOf = (g) => [+(g.ord || g.to).slice(0, 4), Math.ceil(+(g.ord || g.to).slice(5, 7) / 3)];
  for (let y = cy, q = cq; y <= cy + 1; q === 4 ? (y++, q = 1) : q++) { const g = open.filter((x) => { const [a, b] = qOf(x); return a === y && b === q; }); if (g.length || y > cy) cols.push({ y, q, g }); }
  const last = Math.max(D.ahead.nist, ...open.map((g) => qOf(g)[0]));
  for (let y = cy + 2; y <= last; y++) cols.push({ y, q: 0, g: open.filter((x) => qOf(x)[0] === y) });
  return cols;
}
const goalChain = (g) => D.chains.find((c) => c.id === g.id);
function goalsChart() {
  const cols = goalCols();
  /* 0.7.39: a quarter with 37 dates needed a seventh column, and 2030 was pushed out of the card. The stacks grow by a row before the chart grows wider (522 px is its width beside the other half) */
  const N = cols.length, cap = (i, r) => (i >= N - 4 ? Math.min(r, 5) : r); /* the last four columns stand under the NIST line's label: five rows at most */
  let rows = 6; const nOf = (c, r = rows) => Math.max(1, Math.ceil(c.g.length / cap(cols.indexOf(c), r)));
  const wide = (r) => cols.reduce((s, c) => s + (c.q === "" ? 77 : nOf(c, r) * 28 + 7), 0); while (rows < 8 && wide(rows) > 520) rows++;
  const mark = (g) => {
    const c = goalChain(g), when = T(g.when), label = name(c) + " · " + when;
    const card = cardAttr({ ci: g.id, t: name(c), d: when, evh: L("gz_evh"), ev: [{ t: T(g), w: T(g.by), url: g.url }] });
    return `<a class="goal-d${g.due === "mainnet" ? "" : " pre"}" href="${chainURL(c.id)}" aria-label="${esc(label)}"${card}>${chainIcon(c, 16)}</a>`;
  };
  return `<div class="goal"><div class="goal-p">${cols.map((c, i) => `<div class="goal-c${c.y === D.ahead.nist && (cols[i + 1] || {}).y !== c.y /* the year after this one has four columns: the line stands at its end */ ? " nist" : c.q === "" ? " past" : ""}" style="flex-grow:${nOf(c)}"><div class="goal-s" style="--n:${nOf(c)}">${c.g.map(mark).join("")}</div><span class="goal-x">${c.q ? `Q${c.q}` : c.y}${c.q && (c.q === 1 || i === cols.findIndex((x) => x.q)) ? `<small>${c.y}</small>` : ""}</span></div>`).join("")}<span class="goal-n">${esc(L("gz_nist")(D.ahead.nist))}</span></div></div>`;
}
const GOAL_N = 8;
function goalsList() {
  const { goals, plan, none } = D.ahead, isMain = (g) => ["mainnet", "default"].includes(g.due), st0 = (id) => D.chains.find((c) => c.id === id).stage === 0, ch = (ids) => chainList(ids.map((id) => D.chains.find((c) => c.id === id)));
  const fold = (k, ids) => ids.length ? `<details class="dsc goal-f"><summary>${esc(L(k)(ids.length))}${ICON_CHEV}</summary><p class="note-small">${esc(L(k + "_p"))}</p>${ch(ids)}</details>` : "";
  return `<div class="goal-l" id="goals"><i id="fig-run"></i><h3>${esc(L("gz_h"))}</h3><p class="note-small">${esc(L("gz_note"))}</p>
    <ul class="goal-t" id="goal-rows">${goals.map((g, i) => `<li${i >= GOAL_N ? ' class="x"' : ""}><b class="goal-w">${esc(T(g.when))}</b>${chainLink(goalChain(g), 20)}<span class="goal-k"><span class="goal-kd${isMain(g) ? "" : " pre"}"><i class="goal-d${isMain(g) ? "" : " pre"}" aria-hidden="true"></i>${esc(L("gz_key")[isMain(g) ? 0 : 1])}</span>${esc(T(g))}${g.past ? `${CO()}<b class="wy-past">${esc(L("st_past"))}</b>` : ""} <a class="wy-by" href="${esc(g.url)}" target="_blank" rel="noopener">${esc(T(g.by))}\u00a0↗</a>${g.done ? `<span class="goal-dn">${goalDone(g)}</span>` : ""}</span></li>`).join("")}</ul>
    ${goals.length > GOAL_N ? `<button type="button" class="link-btn run-more" data-run aria-expanded="false">${esc(L("gz_all")(goals.length))}</button>` : ""}
    <p class="goal-sum">${esc(L("gz_sum")(plan.length + none.length))}</p>${fold("gz_plan", plan)}${fold("gz_work", none.filter((id) => !st0(id)))}${fold("gz_none", none.filter(st0))}</div>`;
}
const NFAMS = ["lattice", "hash", "multivariate", "code", "isogeny", "mpcith", "symmetric"]; /* NIST's names, in the filter's order */
const NSTS = ["fips", "draft", "sp800208", "round3", "dropped", "broken", "notnist"];
const NIST_SRC = {
  fips: [["https://csrc.nist.gov/pubs/fips/204/final", "FIPS 204"], ["https://csrc.nist.gov/pubs/fips/205/final", "FIPS 205"]],
  draft: [["https://csrc.nist.gov/projects/post-quantum-cryptography/post-quantum-cryptography-standardization", "NIST PQC standardization"]],
  sp800208: [["https://csrc.nist.gov/pubs/sp/800/208/final", "SP 800-208"]],
  round3: [["https://csrc.nist.gov/projects/pqc-dig-sig/round-3-additional-signatures", "NIST round 3"]],
  dropped: [["https://nvlpubs.nist.gov/nistpubs/ir/2022/NIST.IR.8413-upd1.pdf", "NIST IR 8413"], ["https://eprint.iacr.org/2022/214", "Beullens 2022"]],
  broken: [["https://eprint.iacr.org/2022/975", "Castryck and Decru 2022 (SIKE)"]],
};
/* the family table (0.7.31): every listed chain, by the signature family it has chosen (c.sfam, sig_scatter.py families_of: the same list as the
   "Signature family" filter and as the chains named under the size chart) and its stage. A chain that chose two families counts once in each,
   and the line above says how many did. A number opens its chains under the table */
const AM_COLS = [["01", [0, 1]], ["2", [2]], ["3", [3]], ["4", [4]], ["5", [5]]];
const amCell = (f, k) => { const ss = (AM_COLS.find(([x]) => x === k) || [])[1]; return D.chains.filter((c) => c.sfam.includes(f) && (!ss || ss.includes(c.stage))).sort(bigFirst); };
const amCol = (k) => k === "01" ? `${L("stage_word")} 0–1 · ${L("am_c01")}` : stageTitle(+k);
/* the chains behind a number; beside a name, what the family is there when the chain does not have it at its own stage (Aptos: lattice-based, only proposed) */
const amList = (f, k) => { const cs = amCell(f, k);
  return `<p class="am-lh">${esc(k === "all" ? L("am_tot")(L("nfam")[f], cs.length) : `${L("nfam")[f]} · ${amCol(k)}`)}</p><ul class="chs">${cs.map((c) => { const r = (c.sfro || {})[f]; return `<li>${chainLink(c)}${r ? `<small> · ${esc(L("role_not_live")[r])}</small>` : ""}</li>`; }).join("")}</ul>`; };
function algoMapHTML() {
  const J = lang === "zh" ? "、" : ", ", N = D.chains.length, zero = NFAMS.filter((f) => !amCell(f, "all").length), rows = [...NFAMS.filter((f) => !zero.includes(f)), "notsig", "none"].filter((f) => amCell(f, "all").length);
  const num = (f, k, cls) => { const n = amCell(f, k).length;
    return `<td role="cell"${k === "all" ? ' class="am-t"' : ""}>${n ? `<button type="button" class="am-n${cls}" data-am="${f}-${k}" aria-expanded="false" aria-controls="am-list" aria-label="${esc(k === "all" ? L("am_tot")(L("nfam")[f], n) : L("am_cell")(n, L("nfam")[f], amCol(k)))}">${n}</button>` : `<span class="am-0"><span aria-hidden="true">·</span><span class="sr">0</span></span>`}</td>`; };
  const under = (f) => f === "none" ? esc(L("am_none")) : f === "notsig" ? amCell(f, "all").map((c) => chainLab(c, 14)).join("") : esc(((s) => s.includes("more") ? L("am_more")(s.slice(0, -1).join(J)) : s.join(J))(D.famn[f] || []));
  const head = `<tr role="row"><th scope="col" role="columnheader">${esc(L("am_fam"))}</th>${AM_COLS.map(([k, ss]) => `<th scope="col" role="columnheader"><span class="badge s${ss[ss.length - 1]}" title="${esc(amCol(k))}"><b${k === "01" ? ' class="w"' : ""}>${k === "01" ? "0–1" : k}</b><span class="hn">${esc(k === "01" ? L("am_c01") : stageName(+k)).replace("或更早", "或<wbr>更早")}</span></span></th>`).join("")}<th scope="col" role="columnheader">${esc(L("am_all"))}</th></tr>`;
  const body = rows.map((f) => `<tr role="row" data-fam="${f}"><th scope="row" role="rowheader"><span class="am-fn">${esc(L("nfam")[f])}</span>${f === "none" ? info(DF.sfam.none, L("nfam").none) : ""}<small>${under(f)}</small></th>${AM_COLS.map(([k, ss]) => num(f, k, ` s${ss[ss.length - 1]}`)).join("")}${num(f, "all", " all")}</tr>`).join("")
    + (zero.length ? `<tr role="row" class="am-rest"><th scope="row" role="rowheader"><span class="am-fn">${esc(L("am_rest"))}</span><small>${esc(zero.map((f) => L("nfam")[f]).join(J))}</small></th><td role="cell" colspan="${AM_COLS.length}">${esc(L("am_rest_n"))}</td><td class="am-t" role="cell">0</td></tr>` : "");
  const two = D.chains.filter((c) => c.sfam.length > 1).length, named = rows.filter((f) => f !== "none" && f !== "notsig"), lead = named.slice().sort((x, y) => amCell(y, "all").length - amCell(x, "all").length)[0];
  return fig({ id: "fig-algo", say: { n: N - amCell("none", "all").length, f: lead ? L("nfam")[lead] : "", k: lead ? amCell(lead, "all").length : 0 }, h: "h3", csv: "chart-algorithm-map.csv", title: L("am_title")(N), sub: esc(L("am_note2")(two)), src: `${SRC_CHAINS} · <a href="https://csrc.nist.gov/projects/post-quantum-cryptography" target="_blank" rel="noopener">NIST\u00a0↗</a>`,
    hint: L("am_key"), body: `<div class="amx-w"><table class="amx" role="table"><thead>${head}</thead><tbody>${body}</tbody></table></div><div class="am-list" id="am-list" hidden></div>` });
}
/* a short version of the method for the home page; the full text has its own page */
/* the lower half of the home page: one card per page that holds the full text (title, one sentence, link) */
function moreHTML() {
  const ex = D.extra || {};
  const cards = L("more_cards").filter(([u]) => u !== "milestones/" || ex.milestones);
  return `<section id="more" class="layer" aria-labelledby="more-h">${secH("more", "", L("more_h"), "")}
    <div class="more-g">${cards.map(([u, h, p]) => `<a class="card more-c" href="${href(u)}"><b>${esc(h)}</b><span>${esc(p)}</span><span class="go-a" aria-hidden="true">→</span></a>`).join("")}</div></section>`;
}
const reduced = () => !PRE && matchMedia("(prefers-reduced-motion: reduce)").matches;
/* 0.7.8 (专页 12-10): the home charts always count every chain. They used to follow the table's filters (欠账总表 §6.8),
   which, kept by a Back that could not undo a filter, left a reader looking at a chart of 12 chains with a whole row of the
   algorithm map gone and no idea why */
function chartsHTML() {
  const top = D.chains.filter((c) => c.rank != null && c.category === "needs_upgrade");
  return `<div class="figs">${stackHTML(top)}${sinceHTML()}</div>${algoMapHTML()}`;
}
/* 0.7.15: a filter or a sort glides the rows that stay to their new place and fades in the ones that arrive (FLIP: transform and opacity, 200 ms);
   typing in the search box stays instant, and a new change snaps the one before to its end at once. With more than 40 rows only those in the
   viewport move. The count beside the heading rolls to its new value in the same 200 ms. */
function tableTops(tb) {
  const m = new Map();
  /* only a row still mid-move has a style to snap to its end (a second click does not wait for the first); touching the others would
     make the browser restyle every row twice per click */
  const rows = tb.querySelectorAll("tr.row");
  rows.forEach((r) => { if (r.style.cssText) { r.style.transition = "none"; r.style.transform = ""; r.style.opacity = ""; } });
  rows.forEach((r) => { const b = r.getBoundingClientRect(); m.set(r.dataset.id, [b.top, b.bottom]); });
  return m;
}
function tableGlide(tb, before) {
  const vh = innerHeight, rows = [...tb.querySelectorAll("tr.row")], many = rows.length > 40, go = [];
  for (const r of rows) {
    const b = r.getBoundingClientRect(), was = before.get(r.dataset.id), now = b.bottom > 0 && b.top < vh, then = was && was[1] > 0 && was[0] < vh;
    if (many && !now && !then) continue;
    if (!was) { if (now) go.push([r, null]); } else if (Math.abs(was[0] - b.top) > 1) go.push([r, was[0] - b.top]);
  }
  if (!go.length) return;
  go.forEach(([r, dy]) => { r.style.transition = "none"; if (dy == null) r.style.opacity = "0"; else r.style.transform = `translateY(${dy}px)`; });
  void tb.offsetWidth;
  requestAnimationFrame(() => { go.forEach(([r]) => { r.style.transition = "transform 200ms ease, opacity 200ms ease"; r.style.transform = ""; r.style.opacity = ""; });
    setTimeout(() => go.forEach(([r]) => { r.style.transition = ""; }), 260); });
}
let rollId = 0;
/* the rolling number is drawn by the element's ::after (data-roll) while its own text is already the final one: readers, tests and the
   page's text never see a half-way number */
function rollCount(n, total) {
  const el = document.getElementById("count"), from = +el.dataset.shown;
  el.dataset.shown = n; const id = ++rollId; el.classList.remove("rolling"); el.removeAttribute("data-roll");
  if (!(from >= 0) || from === n) return;
  el.style.setProperty("--cc", getComputedStyle(el).color); el.classList.add("rolling");
  const t0 = performance.now(), step = (now) => { if (id !== rollId) return; const k = Math.min((now - t0) / 200, 1);
    if (k < 1) { el.dataset.roll = L("shown")(Math.round(from + (n - from) * k), total); requestAnimationFrame(step); } else { el.classList.remove("rolling"); el.removeAttribute("data-roll"); } };
  el.dataset.roll = L("shown")(from, total); requestAnimationFrame(step);
}
function renderTable(write, motion) {
  const t = tableBody();
  const tb = document.getElementById("tbody");
  const before = motion && !reduced() ? tableTops(tb) : null;
  setHTML(tb, t.html); tb.dataset.sort = state.sort;
  if (before) tableGlide(tb, before);
  document.getElementById("count").textContent = t.count; document.getElementById("count").classList.toggle("sr", t.total === D.chains.length);
  
  if (before) rollCount(t.total, D.chains.length); else { rollId++; const ce = document.getElementById("count"); ce.dataset.shown = t.total; ce.classList.remove("rolling"); ce.removeAttribute("data-roll"); } /* 0.7.25: Back during a roll left its half-way number on screen ("16 of 97" over a full list) */
  const more = document.getElementById("showall"); more.hidden = t.total <= (matchMedia("(max-width:640px)").matches ? t.capM : t.capD); more.firstElementChild.textContent = expanded ? L("show_less") : L("show_all")(t.total); more.firstElementChild.setAttribute("aria-expanded", String(expanded));
  const ww = document.getElementById("watchw"); if (ww) setHTML(ww, watchHTML());
  const act = activeHTML(), af = document.getElementById("active");
  setHTML(af, act);
  /* no-filters is set here rather than read by CSS from :has(.active-f:empty): WebKit kept that rule matched after the
     chips were filled in (the page is painted before app.js runs), so on an iPhone a link with filters showed no × (12-09).
     Not "nf": that is the 404 block's class, whose padding opened a 112 px band above the table (12-09 hotfix) */
  af.parentElement.classList.toggle("no-filters", !act);
  document.getElementById("fon").textContent = nOn() || "";
  document.querySelector(".fs-done").textContent = L("fs_done")(t.total);
  const ms = document.getElementById("moresum"); if (ms) ms.textContent = moreSum();
  document.querySelectorAll(".fbtn[data-k]").forEach((b) => {
    const k = b.dataset.k, v = b.dataset.v === "" ? null : (k === "stage" ? +b.dataset.v : b.dataset.v);
    const n = countWith(k, v), on = fOn(k, v), off = !on && n === 0; /* A8: every option with no listed chain is greyed alike (a chain pending listing is counted under the table) */
    b.querySelector(".n").textContent = n;
    b.setAttribute("aria-pressed", String(on)); b.hidden = !on && ratedNone(k, v);
    /* 欠账总表 §6.8: an option with no chain stays tappable (greyed); a tap says why instead of doing nothing */
    b.setAttribute("aria-disabled", String(off));
  });
  document.querySelectorAll(".fsel[data-k]").forEach((sl) => { const k = sl.dataset.k; sl.value = state[k] == null ? "" : state[k];
    sl.querySelectorAll("option[value]:not([value=''])").forEach((o) => { const n = countWith(k, o.value); o.textContent = `${F[k].lab(o.value)}${NPAR(n)}`; o.disabled = state[k] !== o.value && !n; }); });
  syncSort(); clampCheck();
  /* the toolbar's Share panel is made again each time it opens (tableShareOpts), so it always shares the view that is on */
  if (write) writeHash(true);
}
function syncSort() {
  document.querySelectorAll(".ledger th button").forEach((b) => {
    const k = b.dataset.sort, on = state.sort === k || state.sort.startsWith(k + "_"), asc = SORT_ASC.includes(state.sort), th = b.closest("th");
    /* the arrow is the order the reader sees: ↓ highest stage, newest milestone, Z–A first; ↑ the reverse */
    for (const x of [b, th]) { if (on) x.setAttribute("aria-sort", asc ? "ascending" : "descending"); else x.removeAttribute("aria-sort"); }
    b.querySelector(".ar").textContent = on && asc ? "↑" : "↓";
  });
  const v = document.getElementById("sort-v"); if (v) v.textContent = L("sort_" + state.sort);
  document.querySelectorAll("#sortdd [role=option]").forEach((o) => o.setAttribute("aria-selected", String(o.dataset.v === state.sort)));
}
/* show "More" only where the two-line clamp actually hides text */
let clampOn = false; // measured only once the table is near the screen, so loading the page forces no layout of it
function clampCheck() {
  if (!clampOn) return;
  document.querySelectorAll(".latest").forEach((l) => { const x = l.querySelector(".x"), b = l.querySelector(".more"); if (b) b.hidden = !(x.scrollHeight > x.clientHeight + 2 || l.classList.contains("open")); });
}
/* the sort dropdown's behavior: click or Enter opens; arrows, Home and End move; Enter or click picks; Escape closes */
function initSort(onPick) {
  const dd = document.getElementById("sortdd"), btn = dd.querySelector(".dd-btn"), list = dd.querySelector(".dd-list");
  const opts = () => [...list.querySelectorAll("[role=option]")];
  let act = 0;
  const mark = (i) => { act = (i + opts().length) % opts().length; opts().forEach((o, j) => o.classList.toggle("act", j === act)); list.setAttribute("aria-activedescendant", opts()[act].id); opts()[act].scrollIntoView({ block: "nearest" }); };
  /* 0.7.43: on a phone the same list comes up from the bottom of the screen, as the filters and every other list of choices do */
  let pop = null;
  const open = () => {
    if (ddSheet()) {
      if (!pop) { pop = document.createElement("div"); pop.className = "dd-pop dd-sheet"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-modal", "true"); pop.setAttribute("aria-labelledby", "sort-h");
        setHTML(pop, `<div class="dd-top"><b id="sort-h">${esc(L("sort_by"))}</b><button type="button" class="btn icon sm dd-x" aria-label="${esc(L("sh_close"))}">×</button></div>`);
        pop.querySelector(".dd-x").addEventListener("click", () => close(true)); dragOff(pop, { can: (e) => !!e.target.closest(".dd-top"), done: () => close(true) });
        pop.addEventListener("keydown", (e) => { if (e.key === "Escape") close(true); else if (e.key === "Tab") { e.preventDefault(); (document.activeElement === list ? pop.querySelector(".dd-x") : list).focus(); } }); }
      pop.appendChild(list); document.body.appendChild(pop); ddScrim(true, () => close(true));
    }
    list.hidden = false; btn.setAttribute("aria-expanded", "true"); dd.classList.add("open"); mark(SORTS.indexOf(state.sort)); list.focus({ preventScroll: true }); OVL.open("sort", () => close(true)); };
  const close = (refocus) => { if (list.hidden) return; list.hidden = true; btn.setAttribute("aria-expanded", "false"); dd.classList.remove("open"); if (pop && pop.isConnected) { dd.appendChild(list); pop.remove(); ddScrim(false); } if (refocus) btn.focus({ preventScroll: true }); OVL.end("sort"); };
  const pick = (i) => { onPick(opts()[i].dataset.v); close(true); };
  btn.addEventListener("click", () => (list.hidden ? open() : close(false)));
  btn.addEventListener("keydown", (e) => { if (["ArrowDown", "ArrowUp"].includes(e.key)) { e.preventDefault(); open(); } });
  list.addEventListener("keydown", (e) => {
    const k = e.key;
    if (k === "ArrowDown") mark(act + 1); else if (k === "ArrowUp") mark(act - 1); else if (k === "Home") mark(0); else if (k === "End") mark(opts().length - 1);
    else if (k === "Enter" || k === " ") pick(act); else if (k === "Escape" || k === "Tab") { close(k === "Escape"); if (k === "Tab") return; } else return;
    e.preventDefault();
  });
  list.addEventListener("click", (e) => { const o = e.target.closest("[role=option]"); if (o) pick(opts().indexOf(o)); });
  list.addEventListener("mousemove", (e) => { const o = e.target.closest("[role=option]"); if (o) mark(opts().indexOf(o)); });
  /* capture phase: a click on a term's tooltip stops the click from bubbling, and must still close the menu */
  document.addEventListener("click", (e) => { if (!list.hidden && !dd.contains(e.target) && !(pop && pop.contains(e.target))) close(!!pop && pop.isConnected); }, true);
}
/* 0.7.25: a <select> on a desktop (a fine pointer that hovers) opens the site's own menu, the sort menu's look and keys, not the system's
   grey list: the select stays in the page holding the value (hidden), and a .dd-btn with a listbox stands in for it. A pick sets the
   select's value and fires its change event, so every page's own handler is unchanged. Option groups become headings; a list of more
   than DD_FIND options has a search box on top (as the filter pickers). Keys: arrows, Home, End, Enter, Escape, Tab, and typing jumps
   to the next option that starts with the letters. 0.7.28 (老板 12-21: the iPhone's grey system menu "和整个我们的风格完全不一致"): a
   touch screen gets the same menu, and a phone gets it as a sheet from the bottom of the screen (a title row with ×, options 44px
   tall, the page dimmed behind it; a tap outside, ×, Escape or Back closes it and the focus goes back to the button); its search box
   is there but takes no focus, so no keyboard jumps up. A search box with suggestions (<input list>) keeps the phone's own list. */
const DD_FIND = 15;
let DD_N = 0;
/* 0.7.25: the one site picker. Every list the site opens from a field runs on these three: a select's menu (ddSelect), a search box's
   suggestions (ddCombo, in place of the browser's <datalist> list) and a filter picker (pickInit, /x/). menuNav marks the option
   moved to and reads the keys: arrows, PageUp/PageDown, Home/End (in a list without a search box; in a box they move the caret),
   Enter (and Space without a box) picks, Escape closes back to the field, Tab closes and moves on, and in a list without a box the
   letters typed within a second jump to the option that starts with them. menuFind narrows the options to the words typed and says
   when none is left; menuPlace fixes a list to the screen under its field (above it when there is more room there). */
function menuNav(o) {
  let act = -1, typed = "", typedAt = 0;
  const mark = (i, scroll = true) => { const os = o.opts(); act = os.length && i != null ? Math.max(0, Math.min(i, os.length - 1)) : -1;
    o.all().forEach((x) => x.classList.remove("act")); if (act < 0) o.field().removeAttribute("aria-activedescendant"); else o.field().setAttribute("aria-activedescendant", os[act].id);
    if (act >= 0) { os[act].classList.add("act"); if (scroll) os[act].scrollIntoView({ block: "nearest" }); } };
  const key = (e) => {
    const k = e.key, os = o.opts(), find = o.find();
    if (k === "ArrowDown") mark(act + 1); else if (k === "ArrowUp") mark(act - 1);
    else if (k === "Home" && !find) mark(0); else if (k === "End" && !find) mark(os.length - 1);
    else if (k === "PageDown") mark(act + 8); else if (k === "PageUp") mark(act - 8);
    else if (k === "Enter" || (k === " " && !find)) { if (act < 0) return false; o.pick(os[act]); }
    else if (k === "Escape") { e.stopPropagation(); o.close(true); }
    else if (k === "Tab") { o.close(false); return false; }
    else if (!find && k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const t = Date.now(); typed = (t - typedAt > 1000 ? "" : typed) + k.toLowerCase(); typedAt = t;
      const from = typed.length > 1 ? act : act + 1, f = (i) => os[(from + i) % os.length].textContent.trim().toLowerCase().startsWith(typed);
      for (let i = 0; i < os.length; i++) if (f(i)) { mark((from + i) % os.length); break; }
    } else return false;
    e.preventDefault(); return true;
  };
  return { mark, key, act: () => act };
}
const optMark = (o) => { const c = o && o.dataset.c && chainById(o.dataset.c); return c ? chainIcon(c, 16) : ""; };
/* 0.7.34: options that are chains (of(x) gives the chain's id) are found and put in order by the site's one search, as in the home page's box: "btc"
   finds Bitcoin and "kas" puts Kaspa before Akash; anything else is matched by its words. cs: the chains with the words each is known by, on a
   page that does not carry the whole list */
const menuFind = (os, raw, none, hay, of, cs) => { const t = PQSearch.norm(raw); let n = 0;
  const r = t && of && os.some((x) => of(x)) ? (cs ? PQSearch.find(cs, raw, { lang, tokens: LEFT[0] }) : find(raw)) : null, pos = r && new Map(r.hits.filter((h) => h.tier !== 6).map((h, i) => [h.c.id, i]));
  os.forEach((x) => { const on = !t || (pos ? pos.has(of(x)) : hay(x).includes(t)); x.hidden = !on; n += on; });
  if (of && os.length) { const at = (x) => (pos && !x.hidden ? pos.get(of(x)) : 1e6); os.map((x, i) => [x, i]).sort((a, b) => at(a[0]) - at(b[0]) || a[1] - b[1]).forEach(([x]) => x.parentNode.appendChild(x)); }
  const tk = r && r.token; /* 0.7.41: a token is said to be one, as in the home page's box */
  if (none) { none.hidden = n > 0 && !tk; none.textContent = tk ? leftText(tk) : n ? "" : L("pk_none")(raw.trim()); }
  /* sure: the first option may be taken by Enter; a list of near misses alone waits for the reader to choose (泰达币 + Enter added Cardano) */
  return { n, sure: !r || !!r.go || (!tk && r.hits.some((h) => h.tier < 4)) }; };
const menuPlace = (anchor, pop) => {
  const r = anchor.getBoundingClientRect(), vh = innerHeight, vw = document.documentElement.clientWidth, below = vh - r.bottom - 12, above = r.top - 12, up = below < 240 && above > below;
  pop.classList.toggle("dd-up", up);
  pop.style.maxHeight = Math.max(160, Math.min(420, up ? above : below)) + "px";
  pop.style.minWidth = r.width + "px";
  pop.style.top = up ? "" : r.bottom + 6 + "px"; pop.style.bottom = up ? vh - r.top + 6 + "px" : "";
  const w = pop.offsetWidth; pop.style.left = Math.max(8, Math.min(r.left, vw - w - 8)) + "px";
};
/* a touch screen: nothing hovers and the finger is coarse or there are touch points. Not "no (hover:hover) and (pointer:fine)": Firefox on
   Linux (and a headless browser) reports no hovering pointer while a mouse is in use, and its reader gets the desktop (as hcFine has it) */
function touchScreen() { return matchMedia("(hover:none)").matches && (matchMedia("(pointer:coarse)").matches || navigator.maxTouchPoints > 0); }
const ddFine = () => !touchScreen();
function ddSelect(sel) {
  if (sel.dataset.dd || sel.multiple) return;
  sel.dataset.dd = "1";
  const n = ++DD_N, id = "dds" + n;
  const name = () => sel.getAttribute("aria-label") || (sel.labels && sel.labels[0] ? [...sel.labels[0].childNodes].filter((x) => x !== sel && !(x.classList && x.classList.contains("ddsel"))).map((x) => x.textContent).join("").trim() : "")
    || ((sel.closest("fieldset") || {}).querySelector ? (sel.closest("fieldset").querySelector("legend") || {}).textContent || "" : "");
  const dd = document.createElement("div");
  dd.className = "dd ddsel" + (sel.className ? " " + sel.className.split(/\s+/).map((c) => "dd-" + c).join(" ") : "");
  setHTML(dd, `<button type="button" class="dd-btn" aria-haspopup="listbox" aria-expanded="false"><span class="dd-v"></span>${ICON_CHEV}</button><div class="dd-pop" hidden></div>`);
  sel.insertAdjacentElement("afterend", dd); sel.classList.add("dd-nat");
  const btn = dd.querySelector(".dd-btn"), pop = dd.querySelector(".dd-pop"), v = dd.querySelector(".dd-v");
  let sheet = false; /* this opening is a bottom sheet (a phone): the list is moved to the end of the page while open, so no section clips it */
  const cur = () => sel.options[sel.selectedIndex];
  const sync = () => { const o = cur(), t = o ? o.textContent : ""; setHTML(v, optMark(o) + esc(t)); btn.setAttribute("aria-label", [name(), t].filter(Boolean).join(": ")); if (o && o.hasAttribute("translate")) v.setAttribute("translate", o.getAttribute("translate")); else v.removeAttribute("translate"); };
  /* a script that sets the value (sel.value = x) is shown on the button too */
  const dsc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
  Object.defineProperty(sel, "value", { configurable: true, get() { return dsc.get.call(this); }, set(x) { dsc.set.call(this, x); sync(); } });
  sel.addEventListener("change", sync);
  sync();
  let list = null, q = null, none = null;
  const opts = () => [...list.querySelectorAll("[role=option]")].filter((o) => !o.hidden);
  const nav = menuNav({ opts, all: () => list.querySelectorAll(".act"), field: () => q || list, find: () => !!q, pick: (o) => pick(o), close: (r) => close(r) }), mark = nav.mark;
  const build = () => {
    const opt = (o, i) => o.value === "" && i === 0 && !q ? "" : `<li role="option" id="${id}-${i}" data-i="${i}" aria-selected="${o.selected && o.value !== ""}"${o.disabled ? ' aria-disabled="true"' : ""}${o.hasAttribute("translate") ? ` translate="${esc(o.getAttribute("translate"))}"` : ""}>${optMark(o)}${esc(o.textContent)}</li>`;
    let i = -1, g = 0;
    const body = [...sel.children].map((c) => c.tagName === "OPTGROUP"
      ? `<li role="none"><ul role="group" aria-labelledby="${id}-g${++g}"><li role="presentation" class="dd-g" id="${id}-g${g}">${esc(c.label)}</li>${[...c.children].map((o) => opt(o, ++i)).join("")}</ul></li>`
      : opt(c, ++i)).join("");
    const many = sel.options.length > DD_FIND;
    setHTML(pop, `${sheet ? `<div class="dd-top"><b>${esc(name())}</b><button type="button" class="btn icon sm dd-x" aria-label="${esc(L("sh_close"))}">×</button></div>` : ""}${many ? `<input type="text" class="dd-q" role="combobox" aria-expanded="true" aria-controls="${id}-l" aria-autocomplete="list" aria-label="${esc(name())}" placeholder="${esc(L("pk_ph"))}" ${RAW}>` : ""}<ul class="dd-list" id="${id}-l" role="listbox" tabindex="-1" aria-label="${esc(name())}">${body}</ul>${many ? `<p class="dd-none" role="status" hidden></p>` : ""}`);
    list = pop.querySelector(".dd-list"); q = pop.querySelector(".dd-q"); none = pop.querySelector(".dd-none");
  };
  /* the menu is fixed to the screen under the button (above it when there is more room there), so no scrolling box clips it */
  const place = () => menuPlace(btn, pop);
  const isOpen = () => !pop.hidden;
  const narrow = () => { const { sure } = menuFind([...list.querySelectorAll("[role=option]")].sort((a, b) => a.dataset.i - b.dataset.i), q.value, none, (o) => PQSearch.norm(o.textContent), ...(sel.hasAttribute("data-chains") ? [(o) => sel.options[+o.dataset.i].value, D.pick] : []));
    list.querySelectorAll("ul[role=group]").forEach((g) => { g.parentElement.hidden = !g.querySelector("[role=option]:not([hidden])"); });
    mark(sure ? 0 : null); };
  const onMove = () => { if (isOpen() && !sheet) place(); };
  const open = () => {
    if (isOpen()) return; sheet = ddSheet(); build(); pop.classList.toggle("dd-sheet", sheet); pop.style.cssText = "";
    if (sheet) { pop.setAttribute("role", "dialog"); pop.setAttribute("aria-modal", "true"); pop.setAttribute("aria-label", name()); document.body.appendChild(pop); ddScrim(true); }
    pop.hidden = false; btn.setAttribute("aria-expanded", "true"); dd.classList.add("open"); if (!sheet) place();
    const os = opts(), s = os.findIndex((o) => o.getAttribute("aria-selected") === "true"); mark(Math.max(0, s));
    (sheet || !ddFine() ? list : q || list).focus({ preventScroll: true }); /* a touch screen: the search box waits for a tap, so no keyboard covers the list */
    addEventListener("scroll", onMove, true); addEventListener("resize", onMove);
    OVL.open(id, () => close(true));
  };
  const close = (refocus, then) => { if (!isOpen()) return; pop.hidden = true; btn.setAttribute("aria-expanded", "false"); dd.classList.remove("open");
    if (sheet) { dd.appendChild(pop); ["role", "aria-modal", "aria-label"].forEach((k) => pop.removeAttribute(k)); ddScrim(false); }
    removeEventListener("scroll", onMove, true); removeEventListener("resize", onMove);
    if (refocus) btn.focus({ preventScroll: true }); OVL.end(id, then); };
  /* the choice is told once the menu's history entry is gone, so a jump it makes (a section's #id) is not undone by that step back */
  const pick = (o) => { if (!o || o.getAttribute("aria-disabled") === "true") return; const val = sel.options[+o.dataset.i].value;
    close(true, () => { dsc.set.call(sel, val); sync(); sel.dispatchEvent(new Event("input", { bubbles: true })); sel.dispatchEvent(new Event("change", { bubbles: true })); }); };
  btn.addEventListener("click", () => (isOpen() ? close(false) : open()));
  dragOff(pop, { can: (e) => sheet && isOpen() && !!e.target.closest(".dd-top"), done: () => close(true) });
  btn.addEventListener("keydown", (e) => { if (["ArrowDown", "ArrowUp"].includes(e.key)) { e.preventDefault(); open(); } });
  pop.addEventListener("keydown", nav.key);
  pop.addEventListener("input", (e) => { if (e.target === q) narrow(); });
  pop.addEventListener("click", (e) => { if (e.target.closest(".dd-x")) { close(true); return; } const o = e.target.closest("[role=option]"); if (o) pick(o); });
  pop.addEventListener("mousedown", (e) => { if (e.target !== q) e.preventDefault(); }); /* the box or the list keeps focus while an option is pressed */
  pop.addEventListener("mousemove", (e) => { const o = e.target.closest("[role=option]"); if (o) { const i = opts().indexOf(o); if (i !== nav.act()) mark(i, false); } });
  /* a tap outside closes (on a sheet it lands on the dimmed layer, so nothing under it is pressed, and the focus goes back to the button) */
  document.addEventListener("pointerdown", (e) => { if (isOpen() && !dd.contains(e.target) && !pop.contains(e.target)) close(sheet); }, true);
  /* Tab inside a sheet stays inside it (the page behind is dimmed and out of reach) */
  pop.addEventListener("keydown", (e) => { if (e.key !== "Tab" || !sheet) return; const f = [...pop.querySelectorAll("button, input, [tabindex='-1'].dd-list")].filter((x) => !x.hidden); const i = f.indexOf(document.activeElement);
    if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); e.stopPropagation(); f[e.shiftKey ? f.length - 1 : 0].focus(); } }, true);
}
/* a select's menu opens as a sheet from the bottom on a phone (a touch screen 640px wide or less); the page behind is dimmed (one
   shared layer). A narrow desktop window, a phone on its side and a tablet keep the menu by the button. */
const ddSheet = () => touchScreen() && matchMedia("(max-width:640px)").matches;
let DD_SCRIM = null;
const ddScrim = (on, tap) => { if (!DD_SCRIM) { DD_SCRIM = document.createElement("div"); DD_SCRIM.className = "dd-scrim"; DD_SCRIM.hidden = true; document.body.appendChild(DD_SCRIM); }
  DD_SCRIM.hidden = !on; DD_SCRIM.onclick = tap || null; };
/* a search box with suggestions (<input list>): on a desktop the site's menu opens under the box as you type (or press the down
   arrow), in place of the browser's grey list, and a pick puts the option's value in the box and fires change, so the page's own
   handler adds it as before. An option the page marks disabled (a chain already compared) shows dimmed. On a touch screen the
   phone's own suggestions stay. */
function ddCombo(inp) {
  const dl = document.getElementById(inp.getAttribute("list") || "");
  if (!dl || inp.dataset.dd) return;
  inp.dataset.dd = "1"; inp.removeAttribute("list");
  const id = "dds" + ++DD_N, name = inp.getAttribute("aria-label") || inp.placeholder || "";
  inp.setAttribute("role", "combobox"); inp.setAttribute("aria-autocomplete", "list"); inp.setAttribute("aria-expanded", "false"); inp.setAttribute("aria-controls", id + "-l");
  const pop = document.createElement("div"); pop.className = "dd-pop dd-combo"; pop.hidden = true;
  setHTML(pop, `<ul class="dd-list" id="${id}-l" role="listbox" aria-label="${esc(name)}"></ul><p class="dd-none" role="status" hidden></p>`);
  const host = inp.closest("label") || inp; host.insertAdjacentElement("afterend", pop);
  const list = pop.querySelector(".dd-list"), none = pop.querySelector(".dd-none"); let its = [];
  const opts = () => [...list.querySelectorAll("[role=option]")].filter((o) => !o.hidden && o.getAttribute("aria-disabled") !== "true"); /* the keys pass over a dimmed option */
  const isOpen = () => !pop.hidden;
  const close = () => { if (!isOpen()) return; pop.hidden = true; inp.setAttribute("aria-expanded", "false"); inp.removeAttribute("aria-activedescendant");
    removeEventListener("scroll", onMove, true); removeEventListener("resize", onMove); };
  const onMove = () => { if (isOpen()) menuPlace(inp, pop); };
  const nav = menuNav({ opts, all: () => list.querySelectorAll(".act"), field: () => inp, find: () => true, pick: (o) => pick(o), close });
  /* the options are read when the list opens, so the page's latest list (the chains still to add) is the one shown */
  const open = () => {
    setHTML(list, [...dl.querySelectorAll("option")].map((o, i) => /* not dl.options: Firefox leaves a disabled option out of it */ { const sub = o.label && o.label !== o.value ? o.label : (o.textContent.trim() !== o.value ? o.textContent.trim() : "");
      return `<li role="option" id="${id}-${i}" data-v="${esc(o.value)}"${o.dataset.c ? ` data-c="${esc(o.dataset.c)}"` : ""} aria-selected="false"${o.disabled ? ' aria-disabled="true"' : ""}>${optMark(o)}<span>${esc(o.value)}</span>${sub ? `<span class="dd-sub">${esc(sub)}</span>` : ""}</li>`; }).join("")); its = [...list.children];
    pop.hidden = false; inp.setAttribute("aria-expanded", "true"); menuPlace(inp, pop);
    addEventListener("scroll", onMove, true); addEventListener("resize", onMove); };
  const narrow = () => { if (!isOpen()) open(); const { sure } = menuFind(its, inp.value, none, (o) => PQSearch.norm(o.textContent), (o) => o.dataset.c); menuPlace(inp, pop);
    const t = PQSearch.norm(inp.value), os = opts(), ex = os.findIndex((o) => PQSearch.norm(o.dataset.v) === t || PQSearch.norm(o.textContent) === t);
    nav.mark(ex >= 0 ? ex : sure ? 0 : null, true); }; /* the option typed in full is the one Enter takes, else the first that matches */
  /* the box is left (as Enter in the browser's own list does), which commits the value: the browser's change event when it fires,
     else one of ours; so a page that redraws itself on the change never redraws twice */
  const pick = (o) => { if (!o || o.getAttribute("aria-disabled") === "true") return; inp.value = o.dataset.v; close();
    let told = false; const f = () => { told = true; }; inp.addEventListener("change", f, true);
    if (document.activeElement === inp) inp.blur();
    inp.removeEventListener("change", f, true); if (!told && inp.isConnected) inp.dispatchEvent(new Event("change", { bubbles: true })); if (inp.isConnected && document.activeElement === document.body) inp.focus({ preventScroll: true }); inp.dispatchEvent(new Event("dd-pick")); };
  inp.addEventListener("input", () => (inp.value.trim() ? narrow() : close()));
  /* read before the page's own keys (its Enter commits what was typed): a key the list uses goes no further */
  host.parentElement.addEventListener("keydown", (e) => { if (e.target !== inp) return;
    if (!isOpen()) { if (e.key === "ArrowDown") { e.preventDefault(); narrow(); } return; }
    if (nav.key(e)) e.stopPropagation(); }, true);
  inp.addEventListener("blur", () => close());
  pop.addEventListener("mousedown", (e) => e.preventDefault()); /* the box keeps focus while an option is pressed */
  pop.addEventListener("click", (e) => pick(e.target.closest("[role=option]")));
  pop.addEventListener("mousemove", (e) => { const o = e.target.closest("[role=option]"); if (o) { const i = opts().indexOf(o); if (i >= 0 && i !== nav.act()) nav.mark(i, false); } });
}
/* every select the page holds now or draws later (a chart's picker is made again when its view changes) */
function initDDSel() {
  if (PRE) return;
  /* 0.7.28: every select, on every screen (a phone gets the sheet); a box with suggestions only where a fine pointer types (ddCombo) */
  const fine = ddFine(), SEL = fine ? "select, input[list]" : "select";
  const one = (x) => (x.tagName === "SELECT" ? ddSelect(x) : ddCombo(x));
  const all = (root) => { if (root.querySelectorAll) root.querySelectorAll(SEL.split(", ").map((x) => x + ":not([data-dd])").join(", ")).forEach(one); };
  all(document);
  new MutationObserver((ms) => { for (const m of ms) m.addedNodes.forEach((x) => { if (x.nodeType !== 1) return; if (x.matches(SEL)) one(x); else all(x); }); })
    .observe(document.body, { childList: true, subtree: true });
}
/* The labels along a chart's axis and beside its dots are all drawn, then the ones that do not fit are left out: a label that would
   overlap one already kept, or run past the chart's edge, is hidden (visibility), so on a phone every label left is legible. Labels are
   taken in order of importance: the axis newest year first, then its months, then the earlier years; the dots' names from the newest back.
   The list under the chart and the dots' tooltips still name every chain. */
function fitLabels(root) {
  const box = root.getBoundingClientRect(), kept = [], pad = 4;
  const ok = (el) => { el.style.visibility = el.style.display = ""; const r = el.getBoundingClientRect();
    const hit = r.left < box.left - 1 || r.right > box.right + 1 || kept.some((k) => r.left < k.right + pad && r.right > k.left - pad && r.top < k.bottom + pad && r.bottom > k.top - pad);
    if (!hit) kept.push(r); else if (el.matches(".sl")) el.style.display = "none"; /* out of the flow: a label that is only made invisible still widens the page */ else el.style.visibility = "hidden"; };
  const ax = [...root.querySelectorAll(".xax span")], yrs = ax.filter((x) => !x.classList.contains("mt")).reverse(), mts = ax.filter((x) => x.classList.contains("mt"));
  if (ax.length) [yrs[0], ...mts, ...yrs.slice(1)].filter(Boolean).forEach(ok);
  placeMarks(root);
}
/* the marks of the first launches (0.7.38): each stands straight above its dot, on a thin stem, as low as it can without touching the line or another mark (chains of the same week make a column). From the left to the right: a name runs
   to the left of its stem, over the chains before it, so no stem is ever crossed; at the left edge, where there is no room, to the right. No room for the name: the mark alone. On a narrow chart, marks only */
function placeMarks(root) {
  const plot = root.querySelector(".plot"), sl = plot ? [...plot.querySelectorAll(".sl")] : []; if (!sl.length) return;
  const W = plot.clientWidth, H = plot.clientHeight; if (!W) return;
  const pts = [...plot.querySelectorAll(".pt")].map((p) => ({ x: parseFloat(p.style.left) / 100 * W, y: parseFloat(p.style.bottom) / 100 * H })), kept = [], stems = [];
  const line = (x) => pts.reduce((h, p) => (p.x <= x + 8 ? Math.max(h, p.y) : h), 0); /* how high the line has come at x */
  const free = (q) => q.x0 >= (q.cls === "ic" ? -6 : 2) && !(q.cls === "r" && pts.some((p) => p.x > q.x + 6 && p.x < q.x1 - 3)) && q.x1 <= W && q.y1 <= H && q.y0 >= line(q.x1) + 8 && !kept.some((k) => q.x0 < k.x1 + 4 && q.x1 > k.x0 - 4 && q.y0 < k.y1 + 2 && q.y1 > k.y0 - 2) && !(q.cls !== "ic" && stems.some((s) => Math.abs(s.x - q.x) > 6 && q.x0 < s.x + 3 && q.x1 > s.x - 3 && q.y0 < s.y1 && q.y1 > s.y0));
  sl.forEach((el, i) => {
    el.classList.remove("ic", "r"); const { x, y } = pts[i], w = el.offsetWidth, h = el.offsetHeight;
    el.classList.add("ic"); const wi = el.offsetWidth; let best = null;
    for (const [cls, x0, x1] of [...(W < 420 ? [] : [["", x + 9 - w, x + 9], ["r", x - 9, x - 9 + w]]), ["ic", x - wi / 2, x + wi / 2]]) {
      if (best && cls === "ic") break;
      for (let up = 10; y + up + h <= H; up += 2) { const q = { x, x0, x1, y0: y + up, y1: y + up + h, cls, up };
        if (free(q) && !kept.some((k) => k.x0 < x && k.x1 - 3 > x && k.y0 < q.y0 && k.y1 > y && !(k.cls !== "" && (cls === "ic" || Math.abs(k.x - x) <= 6)))) { if (!best || up < best.up - 24) best = q; break; } }
    }
    if (!best) best = { x, x0: x - wi / 2, x1: x + wi / 2, y0: y + 10, y1: y + 10 + h, cls: "ic", up: 10 };
    el.classList.toggle("ic", best.cls === "ic"); el.classList.toggle("r", best.cls === "r"); el.style.setProperty("--up", best.up + "px"); el.style.zIndex = sl.length - i;
    el.style.setProperty("--st", Math.max(0, best.y0 - 5 - pts.reduce((m, p) => (Math.abs(p.x - x) < 5 ? Math.max(m, p.y) : m), y)) + "px"); /* chains of the same week share one stem, above the highest of their dots */
    kept.push(best); stems.push({ x, y0: y, y1: best.y0 });
  });
}
function initFit() {
  document.querySelectorAll(".cum").forEach((c) => {
    if (c.dataset.fit) return; c.dataset.fit = "1";
    const go = () => fitLabels(c);
    go(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(go);
    if (window.ResizeObserver) new ResizeObserver(go).observe(c); else addEventListener("resize", go);
  });
}
/* 0.7.15: from a list to a chain page the clicked chain's logo and name move into the page heading (cross-document view transition; the stylesheet
   turns navigation:auto on only without reduced motion). Only the clicked row's logo and name carry a view-transition-name, set at the click and
   cleared when the page is shown again; the chain page heading carries the same two names (style.css). A browser without view transitions just
   navigates. Back is the browser's ordinary crossfade: reversing it needs a script that runs before the first paint, and the home page has no
   room for one (tests/test_page_size.py). */
if (!PRE && "startViewTransition" in document) (function () {
  /* A6 (0.7.26): the browser makes a transition object for every same-site navigation (@view-transition) and rejects its promises
     when the transition cannot run (the page is already shown after Back, or the tab is hidden). Nobody waited on them, so each
     rejection reached the page as an "unhandled" error and raised the error bar. The page takes them here: a skipped animation is
     not a fault */
  var calm = function (e) { var t = e.viewTransition; if (t) [t.ready, t.finished, t.updateCallbackDone].forEach(function (p) { if (p && p.catch) p.catch(function () {}); }); };
  addEventListener("pagereveal", calm); addEventListener("pageswap", calm);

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
  document.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || still()) return;
    var a = e.target.closest && e.target.closest("a[href]"), m = a && !a.target && a.origin === location.origin && R.exec(a.pathname);
    if (m && !document.querySelector(".dhead h1 > .dh-n") && a.closest("main, #app, .page") && !a.closest("header, nav")) apply(a, m[1]); /* a chain page already carries the two names; the header is not a list */
  }, true);
  addEventListener("pageshow", clear);
})();
/* motion: charts grow the first time they scroll into view (transform and opacity only); 0.7.15: also a line that draws left to right (the
   key numbers' count-up was dropped in 0.7.24). Once per page view: a page whose motion has played in this view (Back, a filter, a language switch) shows its final
   state at once. The HTML always holds the final values; nothing here changes a box's size. */
const PLAYED = new Set();
function initMotion() {
  if (reduced() || !("IntersectionObserver" in window)) return;
  const key = location.pathname, again = PLAYED.has(key); PLAYED.add(key);
  document.documentElement.classList.add("anim");
  const all = [...document.querySelectorAll(".fig, .att-chart, .stat .card > b, .stbar")];
  if (again) { all.forEach((e) => e.classList.add("in")); return; }
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (!e.isIntersecting) return; e.target.classList.add("in"); io.unobserve(e.target); /* 0.7.24: key numbers no longer count up from 0: a screenshot or a quick look mid-count read a wrong number (排查 B 12-20); a data source shows its figure as it is */ }), { threshold: 0, rootMargin: "0px 0px -15% 0px" });
  all.forEach((f) => io.observe(f));
}
/* the third home card: chains with posts on X in the 90 days before the check, counted at build time (D.xs) */
function xCard() {
  const s = D.xs, [a, t, b] = L("kpi_x")(s.chains, s.days);
  return `<div class="card kpi xk">${infoRef("kpi.x", t, L("sc_all")(D.chain_count))}<span class="v"><span data-n="${s.posts}">${s.posts}</span></span><span class="l">${esc(a + t + b)}</span><a class="xk-go" href="${href("x/")}">${esc(L("kpi_x_go"))}\u00a0<span aria-hidden="true">→</span></a></div>`;
}
/* quantum attention on the home page: the last 7 days of posts on X mentioning quantum and crypto keywords, linking to /attention/ */
/* a 12-week line beside the attention figure; the attention page has the full chart */
function sparkSVG(sp) {
  if (!sp || sp.length < 2) return "";
  const vs = sp.map((x) => x[1]), mx = Math.max(...vs), W = 96, Hh = 26, step = W / (vs.length - 1);
  const pts = vs.map((v, i) => `${(i * step).toFixed(1)},${(Hh - 2 - (v / mx) * (Hh - 4)).toFixed(1)}`).join(" ");
  const lab = L("attk_sp")(fmtDate(sp[0][0]), fmtDate(sp[sp.length - 1][0]));
  return `<svg class="spark" viewBox="0 0 ${W} ${Hh}" width="${W}" height="${Hh}" role="img" aria-label="${esc(lab)}"><polyline points="${pts}" pathLength="1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
const pulse = (d) => `<span class="pulse" title="${esc(L("pulse_t"))}"><i aria-hidden="true"></i>${esc(L("pulse")(d))}</span>`; /* the rolling 7-day window moves whenever new counts are merged */
function attCard() {
  const S = D.att7;
  if (!S) return "";
  const p = `${S.vs_prev7_pct >= 0 ? "+" : "−"}${N0(Math.abs(S.vs_prev7_pct))}%`;
  return `<div class="card kpi xk attk">${infoRef("attk", L("attk_t"), L("attk_sc")(fmtDate(S.from), fmtDate(S.to)))}<span class="v"><span data-n="${S.all}">${N0(S.all)}</span>${sparkSVG(S.spark)}</span><span class="l">${esc(L("attk_l")(fmtDate(S.to)))}</span><a class="xk-go" href="${href("attention/")}">${esc(L("attk_go"))}\u00a0<span aria-hidden="true">→</span></a><span class="xk-n">${L("attk_n")(`<span class="chg ${S.vs_prev7_pct >= 0 ? "up" : "down"}">${p}</span>`)}</span></div>`;
}
/* one home card for quantum talk on X: the 7-day count and its change, linking to the attention page and to the posts. 0.7.28 (老板 12-21):
   a tap anywhere on the card opens the attention page (its first link covers the card); the posts link and the ⓘ stay on top of it */
function talkCard() {
  const S = D.att7;
  if (!S) return xCard();
  const p = `${S.vs_prev7_pct >= 0 ? "+" : "−"}${N0(Math.abs(S.vs_prev7_pct))}%`;
  return `<div class="card kpi xk attk talk"><span class="talk-h">${esc(L("talk_h"))}${infoRef("attk", L("talk_h"), L("attk_sc")(fmtDate(S.from), fmtDate(S.to)))}</span><span class="v"><span data-n="${S.all}">${N0(S.all)}</span>${sparkSVG(S.spark)}</span><span class="l">${esc(L("attk_l")(fmtDate(S.to)))} <span class="xk-n">${L("attk_n")(`<span class="chg ${S.vs_prev7_pct >= 0 ? "up" : "down"}">${p}</span>`)}</span> ${upd("two", S.to, "span")}</span><span class="talk-go"><a class="xk-go xk-main" href="${href("attention/")}">${esc(L("attk_go"))}\u00a0<span aria-hidden="true">→</span></a><a class="xk-go" href="${href("x/")}">${esc(L("kpi_x_go"))}\u00a0<span aria-hidden="true">→</span></a></span></div>`;
}
/* the definitions behind the three home figures' ⓘ, with the numbers of this build */
function kpiDefs(H) {
  const big = H.big.length ? L("big")(list(H.big.map((b) => b[lang] || b.en)), H.big[0].stage, stageName(H.big[0].stage)) : "";
  return { top: L("kpi_def_top")(H.top, fmtDate(D.mcap_date || D.checked), H.big.every((b) => b.stage === H.big[0].stage) ? big : ""), nat: L("kpi_def_nat")(H.cats.native),
    use: L("kpi_def_use")(H.all, H.top, H.use, H.default, H.optin), x: L("kpi_def_x")(fmtDate(D.checked), H.x.days) };
}
/* the two kinds of chain side by side under the answer: how far the chains that need upgrading have got (a stage bar
   and the largest coins), and the post-quantum native chains already in use (how many, and the earliest) */
const HOT = 8;
/* "3 days ago · official post on X": from the build's check date when prerendering, from today in the browser */
/* today for the reader (UTC); while the pages are being written, the day of the data */
const dayNow = () => { const d = PRE ? D.asof : new Date().toISOString().slice(0, 10); return d > D.asof ? d : D.asof; };
const agoDays = (d) => { const ref = PRE ? Date.parse(D.checked) : Date.parse(new Date().toISOString().slice(0, 10)); return Math.max(0, Math.round((ref - Date.parse(d.slice(0, 10))) / 864e5)); };
const actLine = (d, k) => `${L("ago")(agoDays(d))} · ${L("act_k")[k]}`;
/* 12-03: the three newest timeline events across all chains (the first rows of /changes/ that count as progress), one line each */
/* the Updates box's short line: the milestone's plain-words sentence (news, required by validate.py for progress dated 2026-09-01 or later, so it says what the chain did for post-quantum security); older entries without news show the whole name, never a piece cut at a colon */
/* the plain post-quantum sentence of a row (news) when it has one, else its name; the technical name stays beside it as a second line or a title */
const lead = (e) => (e && e.news && T(e.news) ? T(e.news).replace(/^[a-z]+ /, (w) => w[0].toUpperCase() + w.slice(1)) : T(e)); /* a news line is written to stand after a date; on its own it begins with a capital */
/* the news card of the home page's first screen (0.7.31, P208): the newest rows of the stream on /changes/ (D.news), one per chain. The
   three newest, each with its chain and its day; they stand still (0.7.45). Each opens its card in the stream */
/* the card names who says it, so the sentence starts after "Says (that)"; what followed as ", and that …" then stands on its own too (0.7.43) */
const noSays = (t) => /^Says /.test(t) ? t.replace(/^Says (?:that )?/, "").replace(/ and that (?=\S)/g, " and ") : t;
const newsHTML = () => !(D.news && D.news.length) ? "" : `<section class="news" aria-labelledby="news-h"><div class="news-h"><h2 id="news-h">${esc(L("news_h"))}</h2><span class="q-dot" role="img" aria-label="${esc(L("new_dot"))}"${hasNew() ? "" : " hidden"}></span><a class="news-go" href="${href("changes/")}">${esc(L("news_all"))}\u00a0<span aria-hidden="true">→</span></a></div>
  <div class="news-w"><ol class="news-l">${D.news.map((e) => { const c = chainById(e.id), t = noStop(e.x ? lang === "zh" ? e.t.replace(/^称\s*/, "") : noSays(e.t) : offName(e.t, c)), up = lang === "zh" ? t : t.charAt(0).toUpperCase() + t.slice(1); /* the tag already says who says it */
    return `<li><a class="news-a" href="${href("changes/")}#u-${esc(e.k)}"><span class="news-n">${chainLab(c, 18)}${e.x ? `<span class="upd-k">${ICON_X} ${esc(L("x_says")[e.role] || L("x_says").community)}</span>` : ""}</span><time datetime="${e.d}">${esc(dayShort(e.d))}</time><span class="news-t">${esc(up)}</span></a></li>`; }).join("")}</ol></div></section>`;
function initNews() {
  document.querySelectorAll("time[data-ago]").forEach((t) => { t.textContent = L("ago")(agoDays(t.dateTime)); }); /* the page was drawn on the build's day */
  document.querySelectorAll("[data-d90]").forEach((t) => { setHTML(t, w90(t.dataset.d90)); });
}
/* the four values, each linked to where it is shown */
/* F10: each value carries its own "·" before it; the wrapper clips the one that starts a line, so a wrapped row never
   begins or ends with a hanging dot */
const valuesHTML = () => `<div class="values-w"><p class="values">${L("values").map((v, i) => `<a href="${href(i < 2 ? "method/" : "about/")}">${esc(v)}</a>`).join("")}</p></div>`;
/* the home question; in Chinese each clause stays on one line, so a phone never breaks it as 今天扛得 / 住 */
const heroQ = () => lang === "zh" ? splitAfter(L("hero_q"), "，").map((x) => `<span class="nw">${esc(x)}</span>`).join("") : esc(L("hero_q"));
/* "Check a coin" suggestions: names, tickers, aliases and near misses, each with its icon and stage, then (as in the table)
   the chains whose algorithm or labels match (dilithium, sphincs, hash); arrows and Enter pick one, the last row opens them all */
const CL_MAX = 8;
function initCheckList() {
  const inp = document.getElementById("check-q"), ul = document.getElementById("check-l");
  /* the hint inside the field is whole or it is the short one (0.7.32: a page enlarged to 150% on a phone cut it in the middle of a word); the label says the rest */
  const full = inp.placeholder, pen = document.createElement("canvas").getContext("2d");
  const hint = () => { const cs = getComputedStyle(inp); pen.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    inp.placeholder = pen.measureText(full).width > inp.offsetWidth - ["borderLeftWidth", "borderRightWidth", "paddingLeft", "paddingRight"].reduce((n, k) => n + parseFloat(cs[k]), 0) /* not clientWidth: Chrome 161 and Firefox 162 leave the padding out of it */ ? inp.dataset.phS : full; };
  hint(); addEventListener("resize", hint); if (document.fonts) document.fonts.ready.then(hint);
  const phone = matchMedia("(max-width:640px)"), vv = window.visualViewport;
  const fit = (move = false) => {
    if (ul.hidden || !phone.matches || !vv || vv.scale > 1.02 || innerHeight - vv.height < 80) {
      ul.style.removeProperty("--check-room");
      return;
    }
    const bottom = vv.offsetTop + vv.height;
    let list = ul.getBoundingClientRect();
    if (move && document.activeElement === inp) {
      const rows = ul.querySelectorAll('[role="option"]');
      const last = rows[Math.min(3, rows.length) - 1] || ul.lastElementChild;
      if (last) {
        const need = last.getBoundingClientRect().bottom + ul.scrollTop + 5 - bottom;
        const header = document.querySelector("header.top").getBoundingClientRect();
        const room = inp.getBoundingClientRect().top - Math.max(vv.offsetTop, header.bottom) - 8;
        const dy = Math.min(need, room);
        if (dy > 1) { window.scrollBy({ top: dy, behavior: "instant" }); list = ul.getBoundingClientRect(); }
      }
    }
    ul.style.setProperty("--check-room", Math.max(0, bottom - list.top) + "px");
  };
  if (vv) {
    vv.addEventListener("resize", () => fit(true));
    vv.addEventListener("scroll", () => fit(), { passive: true });
    window.addEventListener("scroll", () => fit(), { passive: true });
  }
  let act = -1, hits = [], more = 0, held = false, late = 0; /* held: the list answers a pressed "Check", and stays when the box loses the focus (0.7.42) */
  const opts = () => hits.length + (more ? 1 : 0);
  const close = () => { clearTimeout(late); held = false; ul.hidden = true; ul.style.removeProperty("--check-room"); inp.setAttribute("aria-expanded", "false"); inp.removeAttribute("aria-activedescendant"); act = -1; };
  const mark = (i) => { act = i; ul.querySelectorAll("[role=option]").forEach((li, k) => li.setAttribute("aria-selected", String(k === i))); if (i >= 0) inp.setAttribute("aria-activedescendant", `cl-${i}`); };
  /* the last row: every match, in the table */
  const all = () => { close(); inp.dataset.all = "1"; const f = document.getElementById("check"); if (f.requestSubmit) f.requestSubmit(); else f.dispatchEvent(new Event("submit", { cancelable: true })); };
  /* the list as PQSearch.find ranks it: names first, then chains matched by algorithm or label; "Did you mean" on top
     when nothing matched exactly (guesses only), set by a search that Enter could not open */
  const show = (dym) => {
    const n = norm(inp.value);
    if (!n) return close();
    clearTimeout(late); held = dym;
    /* a name or ticker matched exactly ("eth"): the chains matched only by algorithm or label are left out (12-09 review) */
    const r0 = find(inp.value), named = r0.hits.filter((h) => h.tier < 6);
    const r = r0.exact > 0 && named.length ? Object.assign({}, r0, { hits: named }) : r0, all = r.hits.map((h) => h.c);
    hits = all.slice(0, CL_MAX);
    more = ((n) => n >= 2 ? n : 0)(all.filter((c) => !c.listing).length); /* two or more: the last row opens them all in the table */
    if (!hits.length) {
      /* nothing matched: say so in the list, with the closest names and the way to request a listing (as the table does) */
      setHTML(ul, `<li class="cl-none" role="presentation">${notFound(inp.value, dymHTML(suggest(inp.value)))}</li>`);
      ul.hidden = false; fit(true); inp.setAttribute("aria-expanded", "false"); act = -1; /* A26: a message, no options to choose */
      return;
    }
    const nNamed = r.hits.slice(0, hits.length).filter((h) => h.tier < 6).length;
    const head = dym || (r.exact === 0 && !r.go && r.hits[0].tier === 5) ? `<li class="cl-h cl-dym" role="presentation">${esc(L("dym").replace(/[:：]\s*$/, ""))}</li>` : "";
    setHTML(ul, (r.token ? leftRow(r.token) : onlyGuess(r) && !isAddr(inp.value) && !PQ_WORDS.test(inp.value) && !r.hits.some((h) => h.tier === 6) ? unlisted(inp.value) : "") + head + hits.map((c, i) => `${i === nNamed && nNamed ? `<li class="cl-h" role="presentation">${esc(L("cl_algo")(inp.value.trim().slice(0, 20)))}</li>` : ""}<li id="cl-${i}" role="option" aria-selected="false" data-id="${c.id}">${chainIcon(c)}<span class="cn">${esc(name(c))}</span><span class="mono ct">${esc(c.ticker)}</span>${i >= nNamed && hayWord(c, inp.value) ? `<span class="cl-w">${esc(hayWord(c, inp.value))}</span>` : ""}${c.listing ? wTag() : `${lineTag(c)}<b class="gs s${c.stage}" aria-label="${esc(stageTitle(c.stage))}">${c.stage}</b>`}</li>`).join("")
      + (more ? `<li id="cl-${hits.length}" role="option" aria-selected="false" class="cl-all" data-all>${esc(L("cl_all")(more))} <span aria-hidden="true">→</span></li>` : ""));
    ul.hidden = false; fit(true); inp.setAttribute("aria-expanded", "true"); act = -1;
  };
  inp.addEventListener("input", () => { document.getElementById("check-x").hidden = true; show(false); }); /* what was said about the last name goes with the next letter */
  inp.addEventListener("click", () => { if (ul.hidden && norm(inp.value)) show(false); }); /* back with a name still in the box: a press on it (or the down key) brings its list again (0.7.50) */
  inp._showDym = () => show(true); inp._shut = close;
  inp.addEventListener("keydown", (e) => {
    if (ul.hidden || !hits.length) { if (e.key === "Escape") close(); else if (e.key === "ArrowDown" && ul.hidden && norm(inp.value)) { e.preventDefault(); show(false); } return; }
    const n = opts();
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); mark((act + (e.key === "ArrowDown" ? 1 : n - 1 + (act < 0 ? 1 : 0))) % n); }
    else if (e.key === "Enter" && act >= 0) { e.preventDefault(); if (act >= hits.length) all(); else location.href = chainURL(hits[act].id); }
    else if (e.key === "Escape") close();
  });
  ul.addEventListener("mousedown", (e) => {
    if (e.target.closest("a")) { e.preventDefault(); return; } /* keep the list open until the link's click */
    if (e.target.closest("li[data-all]")) { e.preventDefault(); all(); return; }
    const li = e.target.closest("li[data-id]"); if (li) { e.preventDefault(); location.href = chainURL(li.dataset.id); }
  });
  /* left while typing: the list goes. A press on "Check" takes the focus first and draws the list after: that one must not go with it (0.7.42) */
  inp.addEventListener("blur", () => { clearTimeout(late); if (!held) late = setTimeout(close, 100); });
  window.addEventListener("pagehide", close); /* a phone keeps the page as it was left: back from a coin, its list still lay open under the box (0.7.50) */
  const away = (e) => { if (held && !(e.target.closest && e.target.closest("#check"))) close(); };
  document.addEventListener("pointerup", away); document.addEventListener("focusin", away); /* pointerup: a finger that scrolls the page sends none */
  document.addEventListener("keydown", (e) => { if (held && e.key === "Escape") close(); });
}
/* 0.7.25: a desktop's "More filters" panel lies over the table; a press outside it or Escape closes it (Escape returns to its summary) */
const moreDesk = () => !matchMedia("(max-width:640px)").matches;
function initMoreF() {
  const d = document.querySelector("#chains .moref"); if (!d) return;
  d.classList.add("mf-pop"); /* its panel look (style.css) is not in the page's first-paint style: it only shows after a press */
  document.addEventListener("pointerdown", (e) => { if (d.open && moreDesk() && !d.contains(e.target) && !e.target.closest("#pop")) d.open = false; }, true);
  /* heard on the page: after a press on a blank part of the panel the page has the focus, not the panel, and Escape did nothing (12-24) */
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && d.open && moreDesk() && !e.target.closest("[role=dialog]")) { d.open = false; d.querySelector("summary").focus(); } });
}
/* 0.7.33: how the listed chains stand, in one bar under the answer. The bar is true to the counts; the six keys under it are all one width, so the smallest stage can be pressed too, and each opens the list at its stage */
/* 0.7.44: on a phone the same six are a list of rows below the first screen (style.css, "the first screen of a phone") */
const stageStrip = () => { const n = [0, 1, 2, 3, 4, 5].map((s) => D.chains.filter((c) => c.stage === s).length);
  return `<div class="sst" role="group" aria-label="${esc(L("sst_l")(D.chains.length))}"><div class="sst-h"><b>${esc(L("sst_h")(D.chains.length))}</b><a href="#chains">${esc(L("sst_all"))}<span aria-hidden="true"> ›</span></a></div><div class="sst-b" aria-hidden="true">${n.map((x, s) => (x ? `<i class="s${s}" style="flex-grow:${x}"></i>` : "")).join("")}</div>${n.map((x, s) => `<a class="sst-k s${s}" style="--w:${(100 * x / D.chains.length).toFixed(1)}%" href="#chains?stage=${s}"><span class="sst-n"><i class="s${s}">${s}</i><b>${x}</b></span><span class="sst-l">${esc(stageName(s))}</span></a>`).join("")}</div>`; };
/* phones: the filters and the legend open in a sheet from the bottom of the screen; Escape, the backdrop, × or "Show N" close it */
function initSheet() {
  const btn = document.getElementById("fopen"), sh = document.getElementById("fsheet"), bg = document.getElementById("fsbg");
  if (!btn || !sh || !bg) return; // a page cached before the sheet existed: the filters still work inline
  const phone = matchMedia("(max-width:640px)");
  const close = (refocus) => {
    if (!sh.classList.contains("open")) return;
    if (PK.cur) { PK.shut(() => close(refocus)); return; } /* an open list first */
    sh.classList.remove("open"); bg.hidden = true; btn.setAttribute("aria-expanded", "false");
    sh.setAttribute("role", "group"); sh.removeAttribute("aria-modal"); document.documentElement.classList.remove("sheet-open");
    if (refocus) btn.focus({ preventScroll: true });
    OVL.end("sheet");
  };
  btn.addEventListener("click", () => {
    if (sh.classList.contains("open")) return;
    sh.setAttribute("role", "dialog"); sh.setAttribute("aria-modal", "true"); const mf = sh.querySelector(".moref"); if (mf) mf.open = !!moreSum(); /* open from the start only while one of its filters is set */
    sh.classList.remove("tall"); fb.scrollTop = 0; sh.classList.add("open"); bg.hidden = false; btn.setAttribute("aria-expanded", "true"); document.documentElement.classList.add("sheet-open");
    OVL.open("sheet", () => close(true), sh.closest("#chains") ? () => sh.classList.contains("open") : undefined);
    sh.querySelector(".fs-x").focus({ preventScroll: true });
  });
  bg.addEventListener("click", () => close(true));
  offTap(bg, () => close(true));
  /* 0.7.43: dragged down by its title it closes, with what was chosen kept; it opens at half the screen and is as tall as it needs once its list is scrolled or its title dragged up */
  dragOff(sh, { host: sh.querySelector(".fs-h"), can: () => sh.classList.contains("open") && !PK.cur, done: () => close(true) });
  const fb = sh.querySelector(".fs-b"); fb.addEventListener("scroll", () => { if (fb.scrollTop > 4 && phone.matches) sh.classList.add("tall"); }, { passive: true });
  /* "More filters" pressed open: the sheet grows and its rows come up under the title */
  const mfs = sh.querySelector(".moref > summary"); if (mfs) mfs.addEventListener("click", () => { const d = mfs.parentElement; if (d.open || !phone.matches) return; sh.classList.add("tall"); setTimeout(() => { fb.scrollTop += mfs.getBoundingClientRect().top - fb.getBoundingClientRect().top - 8; }, 0); });
  sh.querySelector(".fs-x").addEventListener("click", () => close(true));
  sh.querySelector(".fs-done").addEventListener("click", () => { close(false); document.getElementById(sh.dataset.to || "chains").scrollIntoView({ block: "start" }); btn.focus({ preventScroll: true }); });
  /* the sheet's keys also when a press on its blank part has left nothing focused (12-24): Escape closes it, Tab goes back into it */
  document.addEventListener("keydown", (e) => { if (sh.contains(e.target) || PK.cur || !sh.classList.contains("open")) return;
    if (e.key === "Escape") close(true); else if (e.key === "Tab") { e.preventDefault(); sh.querySelector(".fs-x").focus(); } });
  sh.addEventListener("keydown", (e) => {
    if (!sh.classList.contains("open")) return;
    if (e.key === "Escape") { e.stopPropagation(); close(true); return; }
    if (e.key !== "Tab") return;
    const f = [...sh.querySelectorAll("button:not([disabled]), summary, [tabindex='0']")].filter((x) => x.offsetParent);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });
  phone.addEventListener("change", () => close(false));
}
/* 0.7.44: the first sentence of the answer in named parts, one text for both layouts: a sentence on a computer; on a phone the number that matters large,
   the bar of the chains here, and the two ways under it, where the marks between the parts (.v-p) are not shown */
function renderHome() {
  chrome("home");
  const fromHash = !PRE && readHash();
  const top = D.chains.filter((c) => c.rank != null && c.category === "needs_upgrade");
  const th = (k, sortKeyName, cls) => sortKeyName
    ? `<th scope="col" class="${cls}"><button type="button" data-sort="${sortKeyName}">${esc(L(k))}<span class="ar" aria-hidden="true">↓</span></button>${info(DF[k], L(k))}</th>`
    : `<th scope="col" class="${cls}">${term(esc(L(k)), DF[k], L(k))}</th>`;
  const tb = tableBody();
  const H = D.head; /* the three figures, counted at build time by headline() in build_site.py, the same numbers as the README */
  DF.kpi = kpiDefs(H);
  if (D.att7) DF.attk = L("attk_def")(fmtDate(D.att7.to));
  const check = `<form class="check" id="check" role="search"><label class="vh" for="check-q">${esc(L("check_l"))}</label><div class="search">${ICON_SEARCH}<input id="check-q" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="check-l" enterkeyhint="search" placeholder="${esc(L("check_ph"))}" data-ph-s="${esc(L("check_ph_s"))}" ${RAW}><button type="button" class="check-go" aria-label="${esc(L("check_go"))}"><svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9M8.5 4.5L12 8l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button><ul id="check-l" class="check-l" role="listbox" aria-label="${esc(L("check_l"))}" hidden></ul></div><button type="submit" class="btn primary">${esc(L("check_go"))}</button>
    <p class="mk-chips">${[...top].sort((a, b) => a.rank - b.rank).slice(0, 5).map((c) => `<a href="${chainURL(c.id)}" aria-label="${esc(`${c.ticker} · ${name(c)}`)}">${chainIcon(c, 20)}${esc(c.ticker)}</a>`).join("")}</p>
    <p class="check-x" id="check-x" role="status" hidden></p><p class="check-a"><a href="${href("quantum-address-check/")}">${esc(L("ac_home"))}</a></p></form>`; /* 0.7.41: the way to the address check stands under the box where a holder looks for a coin */
  put("app", () => `<div class="page">
    <section id="overview" class="layer" aria-label="${esc(L("nav_overview"))}">
      ${"" /* the head (12-03): one question, the coin search under it, then the answer for all chains as a lede, then Share */}
      <div class="hero"><h1>${heroQ()}</h1>${check}${stageStrip()}<!--pg-share--></div>
      ${newsHTML()}
    </section>
    <section id="chains" class="layer" aria-labelledby="chains-h">
      <div class="ch-top">${secH("chains", "", L("nav_chains"), "", `<span class="count h-n mono${allShown(tb.total)}" id="count" role="status">${esc(tb.count)}</span>`)}
      <div class="seg dens" role="group" aria-label="${esc(L("dens"))}">${["c", "f"].map((v) => `<button type="button" data-dens="${v}" aria-pressed="${v === "c"}">${esc(L("dens_" + v))}</button>`).join("")}</div>
      <div class="toolbar">
        <label class="search">${ICON_SEARCH}<span class="sr">${esc(L("search"))}</span><input id="q" type="search" placeholder="${esc(L("search_ph"))}" value="${esc(state.q)}" aria-keyshortcuts="/" ${RAW}></label>
        ${sortHTML()}
        <button type="button" class="btn fopen" id="fopen" aria-haspopup="dialog" aria-controls="fsheet" aria-expanded="false">${ICON_FILTER}${esc(L("fs_open"))}<span class="fon" id="fon">${nOn() || ""}</span></button>
        <div class="tb-acts">${shareMenu({ ...tableShareOpts(), label: L("sh_page"), live: true })}</div>
      </div></div>
      <div class="fsheet" id="fsheet" role="group" aria-labelledby="fsheet-h">
        <div class="fs-h"><b id="fsheet-h">${esc(L("fs_h"))}</b><button type="button" class="btn icon fs-x" aria-label="${esc(L("fs_close"))}">×</button></div>
        <div class="fs-b">${filtersHTML()}</div>
        <div class="fs-f"><button type="button" class="btn" data-clear>${esc(L("clear_all"))}</button><button type="button" class="btn primary fs-done">${esc(L("fs_done")(tb.total))}</button></div>
      </div>
      <div class="fs-bg" id="fsbg" hidden></div>
      <div class="list-h${activeHTML() ? "" : " no-filters"}"><div class="active-f" id="active">${activeHTML()}</div></div>
      <p class="dot-key note-small" data-live><span class="dk-l">${esc(L("dot_key")[0])}</span><span class="dk-s">${esc(L("dot_key")[1])}</span>${["ok", "quiet", "stalled", "unknown", "old"].filter((k) => D.chains.some((c) => c.net && c.net.status === k)).map((k) => `<span class="tk"><span class="sdot ${k}" aria-hidden="true"></span><span>${esc(L("dot_keys")[k])}</span></span>`).join("")}</p>
      <div class="tablebox"><table class="ledger">
        <thead><tr>${th("th_chain", "name", "c-chain")}${th("th_stage", "stage", "c-stage")}${th("th_algo", null, "c-algo")}${th("th_cov", null, "c-cov")}${th("th_prog", "prog", "c-latest")}<th scope="col" class="c-go"><span class="sr">${esc(L("th_open"))}</span></th></tr></thead>
        <tbody id="tbody">${tb.html}</tbody></table></div>
      <div class="showall" id="showall"${tb.total > tb.capD ? "" : " hidden"}><button type="button" class="btn" aria-expanded="false" aria-controls="tbody">${esc(L("show_all")(tb.total))}</button><noscript><a class="btn" href="${D.base}data/chains.csv">chains.csv</a></noscript></div>
      <p class="sub-l"><a href="${URL_SUBMIT}" target="_blank" rel="noopener">${esc(L("sub_h"))}${SEP(L("sub_h"))}${esc(L("foot_btn_submit"))}\u00a0↗</a></p>${noGh()}
      <p class="sub-rl"><a href="${href("listing/")}">${esc(L("wl_rules"))}</a></p>
      <div id="watchw">${watchHTML()}</div>
    </section>
    <section class="layer below-fold">
      ${D.extra && D.extra.official ? `<p class="gov">${esc(L("gov_l"))}${SEP(L("gov_l"))}<a href="${href("official/")}">${esc(L("gov_go"))}\u00a0→</a></p>` : ""}
      <div class="kpis">
        ${talkCard()}
      </div>
    </section>
    <section id="charts" class="layer" aria-labelledby="charts-h">
      ${secH("charts", "", L("charts_h"), "")}
      <div id="chartsb">${chartsHTML()}</div>
    </section>
    ${moreHTML()}</div>`);
  if (PRE) return;
  { const box = document.getElementById("check"); if (box && window.IntersectionObserver) new IntersectionObserver((es) => document.body.classList.toggle("q-past", !es[es.length - 1].isIntersecting), { rootMargin: "-56px 0px 0px" }).observe(box); } /* a phone's header has its search only while the page's own box is out of sight */
  initNews();
  syncSort();
  const tbody = document.getElementById("tbody");
  if ("IntersectionObserver" in window) {
    const near = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { near.disconnect(); clampOn = true; clampCheck(); } }, { rootMargin: "800px 0px" });
    near.observe(tbody);
  } else { clampOn = true; clampCheck(); }
  const app = document.getElementById("app");
  const q = document.getElementById("q");
  if (state.q) q.value = state.q; /* a link such as #chains?q=near fills the search box as well as the table; text typed before this script came stays (the end of the file acts on it) */
  /* the list may change height while it is off screen (it is drawn lazily), which can stop a smooth scroll short; check where it ended */
  let stopFix = () => {};
  const toTable = (instant = false) => {
    const el = document.getElementById("chains"), mf = el.querySelector(".moref");
    if (mf && mf.open && moreDesk()) mf.open = false; /* the results, not the panel */
    el.scrollIntoView({ behavior: instant ? "instant" : reduced() ? "auto" : "smooth", block: "start" });
    /* the result the reader asked for: the first row left, or the count line when no row is left */
    const seen = () => { const x = document.querySelector("#tbody tr.row") || document.getElementById("count"); if (!x) return true;
      const r = x.getBoundingClientRect(); return r.top >= 0 && r.top < window.innerHeight - 40; };
    const fix = () => { if (!seen()) el.scrollIntoView({ block: "start" }); };
    /* checks 0.9 s and 1.8 s later correct a smooth scroll that stopped short (the page above can still grow while fonts and
       images load, or a phone keyboard closes); they are dropped once the reader touches, clicks, scrolls with a wheel or
       presses a key, so the page never jumps back under their finger. Only input counts: a scroll the browser makes on its
       own must not cancel the correction */
    const INPUT = ["wheel", "touchstart", "keydown", "pointerdown"];
    const ts = [];
    const stop = () => { ts.forEach(clearTimeout); INPUT.forEach((k) => window.removeEventListener(k, stop, true)); };
    stopFix(); stopFix = stop; /* Back within those 1.8 s cancels them (popstate below): the reader is going back to where they were */
    setTimeout(() => INPUT.forEach((k) => window.addEventListener(k, stop, { capture: true, passive: true })), 0); /* after the click that called it */
    ts.push(setTimeout(fix, 900), setTimeout(() => { stop(); fix(); }, 1800));
  };
  const reset = (keep) => { Object.assign(state, DEFAULT, { sort: state.sort }, keep || {}); q.value = state.q; };
  initSort((v) => { state.sort = v; renderTable(true, true); });
  initSheet(); initMoreF();
  /* 0.7.33: compact rows (name, stage, day) or rows with everything, where the list is not a table (up to 980 px); the choice stays in this browser */
  const dens = (v) => { document.querySelector("#chains .ledger").classList.toggle("full", v === "f"); document.querySelectorAll("[data-dens]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.dens === v))); };
  try { if (localStorage.getItem("pq-rows") === "f") dens("f"); } catch (e) { /* storage blocked: compact */ }
  document.querySelector(".dens").addEventListener("click", (e) => { const b = e.target.closest("[data-dens]"); if (!b) return; dens(b.dataset.dens); try { localStorage.setItem("pq-rows", b.dataset.dens); } catch (x) { /* for this page only */ } });
  q.addEventListener("input", () => { state.q = q.value; state.dym = false; renderTable(true); });
  /* Enter opens the chain the search names, as the home box does (and the table, already in the search's order, stays put
     otherwise, with "Did you mean" above it) */
  q.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || !norm(q.value)) return;
    e.preventDefault();
    const r = find(q.value);
    if (r.go) { location.href = chainURL(r.go.id); return; }
    state.dym = r.hits.length > 0; renderTable(true);
  });
  app.addEventListener("change", (e) => { const sl = e.target.closest(".fsel[data-k]"); if (sl) { state[sl.dataset.k] = sl.value || null; renderTable(true, true); } });
  app.addEventListener("click", (e) => {
    const f = e.target.closest(".fbtn[data-k], .etag[data-k]");
    if (f && f.getAttribute("aria-disabled") === "true") { const own = f.dataset.tip; if (!own) f.dataset.tip = zTip(); pin(f, true); if (!own) delete f.dataset.tip; return; }
    if (f) { const k = f.dataset.k, v = f.dataset.v === "" ? null : (k === "stage" ? +f.dataset.v : f.dataset.v); if (k === "stage" && state.view === "use") state.view = null; if (k === "view" && v === "use") state.stage = null; state[k] = state[k] === v ? null : v; renderTable(true, true);
      /* 0.7.33: on a computer the panel closes after a choice, so the list it made is in view; the choice stands over the list as a chip */
      const mf = f.closest(".moref"); if (mf && moreDesk()) { mf.open = false; mf.querySelector("summary").focus({ preventScroll: true }); }
      return; }
    const u = e.target.closest("[data-unset]");
    if (u) { const k = u.dataset.unset; if (k === "q") { state.q = ""; q.value = ""; } else state[k] = null; renderTable(true, k !== "q"); q.focus(); return; }
    if (e.target.closest("[data-gowatch]")) { e.preventDefault(); const w = document.getElementById("watchlist"); if (w) w.open = true; if (w) w.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" }); return; }
    if (e.target.closest("[data-unfilter]")) { reset({ q: state.q }); renderTable(true, true); const to = document.getElementById("chains-h"); if (to) { to.tabIndex = -1; to.focus({ preventScroll: true }); } return; }
    if (e.target.closest("[data-clear]")) { reset(); renderTable(true, true); if (!e.target.closest("#fsheet")) { const to = matchMedia("(hover:hover)").matches ? q : document.getElementById("chains-h") || q; if (to !== q) to.tabIndex = -1; to.focus({ preventScroll: true }); } return; } /* 0.7.33: on a touch screen the search box would open the keyboard */
    const an = e.target.closest("[data-am]");
    if (an) { const bx = document.getElementById("am-list"); pickList(an, "[data-am]", bx, () => amList(...an.dataset.am.split("-")));
      if (!bx.hidden && bx.getBoundingClientRect().bottom > innerHeight) bx.scrollIntoView({ block: "nearest", behavior: reduced() ? "auto" : "smooth" }); /* 0.7.31: the table grew a row, and the list under it opened below the screen */
      return; }
    const ct = e.target.closest("[data-cat]");
    if (ct) { reset({ cat: ct.dataset.cat }); renderTable(true); toTable(); return; }
    const vw = e.target.closest("[data-view]");
    if (vw) { reset({ view: vw.dataset.view }); renderTable(true); toTable(); return; }
    const rg = e.target.closest("[data-rng]");
    if (rg) { mrange = rg.dataset.rng; setHTML(document.getElementById("mbody"), monthsBody(mrange)); moSub(); document.querySelectorAll("[data-rng]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.rng === mrange))); return; }
    /* 0.7.8: a stage row of the chart opens its chains under it, in place; the page does not move */
    const sr = e.target.closest(".sr-b");
    if (sr) { const open = sr.getAttribute("aria-expanded") !== "true", box = document.getElementById(sr.getAttribute("aria-controls")); sr.setAttribute("aria-expanded", String(open)); srFill(box); box.hidden = !open; return; }
    const yr = e.target.closest("[data-yr]");
    if (yr) { pickList(yr, "[data-yr]", document.getElementById("yr-list"), () => yrList(yr.dataset.yr)); return; }
    const a = e.target.closest(".anchor");
    if (a) { const id = a.dataset.anchor, qs = id === "chains" ? stateQS() : ""; const hash = "#" + id + (qs ? "?" + qs : ""); if (id === "chains" || !/^#(chains|v)\?/.test(location.hash)) history.replaceState(history.state, "", hash); /* 0.7.60: the filters and the order in the address stay: only the link copied is the section's */ TIP.copy(a, location.origin + location.pathname + hash, L("link_copied")); return; }
    /* "Show all" expands in place; "Show fewer" folds the list and returns the reader to where they opened it */
    if (e.target.closest("#showall button")) {
      if (!expanded) { expanded = true; openY = document.querySelector("#showall button").getBoundingClientRect().top; const was = new Set([...document.querySelectorAll(".ledger tr.row")].filter((r) => r.getClientRects().length).map((r) => r.dataset.id)); renderTable(true); const r = [...document.querySelectorAll(".ledger tr.row")].find((x) => !was.has(x.dataset.id)); /* the first row the cut had hidden */ if (r) r.querySelector("a").focus({ preventScroll: true }); }
      else { expanded = false; renderTable(true); const b = document.querySelector("#showall button"); window.scrollBy(0, b.getBoundingClientRect().top - openY); b.focus({ preventScroll: true }); }
      return;
    }
    const fd = e.target.closest("[data-fold], [data-wf]"); /* data-wf: the pending list's own "show more", apart from the question lists' */
    if (fd) { (fd.hasAttribute("data-wf") ? foldWatch : foldList)(fd); return; }
    const sg = e.target.closest("[data-suggest]");
    if (sg) { state.q = sg.dataset.suggest; q.value = state.q; renderTable(true); q.focus(); return; }
    const sb = e.target.closest(".ledger th button");
    if (sb) { const k = sb.dataset.sort, T2 = { stage: ["stage_d", "stage_a"], prog: ["prog", "prog_a"], name: ["name", "name_d"] }[k]; state.sort = state.sort === T2[0] ? T2[1] : T2[0]; renderTable(true); }
  });
  document.getElementById("tbody").addEventListener("click", (e) => {
    const more = e.target.closest(".more");
    if (more) { const l = more.closest(".latest"); const open = l.classList.toggle("open"); more.textContent = L(open ? "less" : "more"); more.setAttribute("aria-expanded", String(open)); return; }
    if (e.target.closest("a, button, .term, .sdot")) return;
    const tr = e.target.closest("tr.row");
    if (tr && !window.getSelection().toString()) location.href = chainURL(tr.dataset.id);
  });
  /* "Check a coin": an exact name or ticker opens its page; anything else opens the table filtered by it */
  initCheckList();
  /* phones: the four figures swipe; the dots under them show which one is in view */
  const kp = document.querySelector(".kpis"), dots = document.querySelectorAll(".kpi-dots i");
  if (kp && dots.length) kp.addEventListener("scroll", () => { const cs = [...kp.children], m = kp.scrollLeft + kp.clientWidth / 2; let k = 0; cs.forEach((c, n) => { if (c.offsetLeft <= m) k = n; }); dots.forEach((d, n) => d.classList.toggle("on", n === k)); }, { passive: true });
  /* phones hide the "Check" button; the arrow inside the field submits the same form */
  document.querySelector("#check .check-go").addEventListener("click", () => { const f = document.getElementById("check"); if (f.requestSubmit) f.requestSubmit(); else f.dispatchEvent(new Event("submit", { cancelable: true })); });
  document.getElementById("check").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = document.getElementById("check-q").value.trim(), n = norm(v), x = document.getElementById("check-x");
    /* 0.7.8 §五.6: pressed with nothing typed, it says what to type instead of doing nothing */
    if (!n) { x.hidden = false; setHTML(x, `<span class="ei">${esc(L("q_empty_c"))}</span>`); document.getElementById("check-q").focus(); return; }
    /* Enter opens a chain only when PQSearch.find names one (an exact match, or one clear near miss); otherwise the list
       stays open headed "Did you mean", and nothing found says so with the way to request a listing */
    const r = find(v), ci = document.getElementById("check-q");
    if (ci.dataset.all) { delete ci.dataset.all; x.hidden = true; reset({ q: v.slice(0, 80) }); q.value = state.q; renderTable(true); toTable(); return; }
    if (r.go) { location.href = chainURL(r.go.id); return; }
    if (!r.hits.length) { ci._shut(); x.hidden = false; setHTML(x, `<span class="ei">${notFound(v, dymHTML(suggest(v)))}</span>`); return; }
    x.hidden = true;
    if (ci._showDym) ci._showDym();
  });
  /* "/" jumps to the search box */
  document.addEventListener("keydown", (e) => {
    if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || (e.target.closest && e.target.closest("input, textarea, select, [contenteditable], [role=listbox]"))) return;
    e.preventDefault(); q.focus(); q.select();
  });
  /* a link with filters ("#chains?…") applies them; any other in-page link, "#chains" included, keeps the
     reader's filters, and the address is put back so it still describes the table */
  /* Back and Forward: the table shows what the address says (PLACE puts the reader's place back); the hashchange that
     follows a step between two #chains addresses is not a new link, so it neither scrolls nor rewrites the address */
  /* a link to "#chains?…" just followed: browsers fire popstate for it too, before hashchange, so it looked like Back and the page never went to the table.
     Followed again (the address is the same, no event at all), it goes to the table again */
  let linked = "", stageTap = false;
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest('a[href*="#chains?"]');
    if (!a || a.pathname !== location.pathname || a.target === "_blank" || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const instant = a.matches(".sst-k") && !moreDesk();
    if (a.hash === location.hash) toTable(instant);
    else { linked = a.hash; stageTap = instant; }
  });
  let popped = null;
  window.addEventListener("popstate", () => {
    if (linked && linked === location.hash) return; /* the hashchange that follows does it */
    popped = location.hash; stopFix();
    if (location.hash.startsWith("#chains?")) readHash();
    else if (!location.hash || location.hash === "#chains") { Object.assign(state, DEFAULT); expanded = false; }
    else return; /* another section's anchor (#charts, #questions): the table keeps what it shows */
    q.value = state.q; renderTable(false);
  });
  /* 0.7.25: a page brought back from the browser's back-forward cache shows what its address says (and no count left half-way) */
  window.addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    if (location.hash.startsWith("#chains?")) readHash();
    else if (!location.hash || location.hash === "#chains") { if (location.hash !== "#chains") { Object.assign(state, DEFAULT); expanded = false; } }
    q.value = state.q; renderTable(false);
  });
  window.addEventListener("hashchange", () => {
    const instant = stageTap && linked === location.hash;
    linked = ""; stageTap = false;
    if (OVL.kept && OVL.kept === location.hash) { OVL.kept = ""; popped = null; return; } /* the sheet Back closed: the table already shows it */
    if (popped === location.hash) { popped = null; return; }
    popped = null;
    if (location.hash.startsWith("#chains?")) { readHash(); q.value = state.q; renderTable(false); toTable(instant); }
    else if (location.hash === "#chains" && stateQS()) writeHash(false);
  });
  /* the header link for the section in view is marked; the language switch keeps the section and the filters */
  const links = document.querySelectorAll("a[data-sec]");
  const secs = ["overview", "questions", "chains", "charts", "more"].map((id) => document.getElementById(id)).filter(Boolean);
  let spy = 0, cur = "overview";
  const mark = () => {
    spy = 0;
    const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4;
    let el = atEnd ? secs[secs.length - 1] : secs[0];
    if (!atEnd) for (const s of secs) if (s.getBoundingClientRect().top < window.innerHeight * 0.35) el = s;
    cur = el.id;
    const id = cur === "questions" ? "overview" : cur;
    links.forEach((a) => { if (a.dataset.sec === id) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current"); });
  };
  window.addEventListener("scroll", () => { if (!spy) spy = requestAnimationFrame(mark); }, { passive: true });
  mark();
  TIP.pos = () => { const qs = stateQS(); return qs ? "#chains?" + qs : (cur !== "overview" && window.scrollY > 40 ? "#" + cur : location.hash); };
  /* coming back (Back, Forward or a reload) or arriving from the language switch puts the reader where they were: same
     filters from the address, same "show all" state, and the same row or section at the same place on screen (PLACE,
     run once the page has been drawn) */
  const back = PLACE.pending;
  PLACE.extra = () => ({ exp: expanded });
  if (back && back.exp) expanded = true;
  if (fromHash || back) { renderTable(false); mark(); }
  /* "#timeline", "#chains?…" and other section links: land on the section again once fonts, charts and the sections above
     (drawn lazily with content-visibility, so their height is a guess until then) have settled, unless the reader has scrolled */
  const sec = back ? null : fromHash ? document.getElementById("chains") : /^#[a-z]+$/.test(location.hash) && document.getElementById(location.hash.slice(1));
  if (sec) {
    let moved = false;
    const stop = () => { moved = true; };
    ["wheel", "touchstart", "keydown"].forEach((t) => window.addEventListener(t, stop, { once: true, passive: true }));
    const go = () => { if (!moved) { sec.scrollIntoView(); mark(); } };
    go(); requestAnimationFrame(() => requestAnimationFrame(go));
    if (document.fonts) document.fonts.ready.then(() => requestAnimationFrame(go));
    window.addEventListener("load", go, { once: true });
  }
  initMotion(); initFit();
  let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(clampCheck, 150); });
  if (document.fonts) document.fonts.ready.then(clampCheck);
}

/* ---------- chain page ---------- */
/* the independent explorer read when the chain's own endpoint shows an old block; one source alone never says "stopped" */
/* the readable page behind a reading (an explorer, not the API); with none, only the source's name */
/* no explorer link: the source read, and (12-10) why there is no link, from the data (view_none) */
const noView = (r) => r.noview ? `<span class="note-small">${esc(T(r.noview))}</span>` : "";
const netLink = (r) => r.view ? `<a href="${esc(r.view)}" target="_blank" rel="noopener">${esc(L("net_view"))}\u00a0↗</a>` : `<span class="note-small">${esc(L("net_src"))}${CO()}${esc(host(r.url))}</span>${r.noview ? "<br>" + noView(r) : ""}`;
function xchkHTML(c) {
  const x = c.net.check;
  if (x) return `<br><span class="note-small">${((t) => esc(t) + SEP(t))(x.ok ? L("xchk_ok")(x.h.toLocaleString("en-US"), blkT(x.t)) : L("xchk_no"))}${netLink(x)}</span>`;
  return c.net.status === "unknown" && c.net.block.ok ? `<br><span class="note-small">${esc(L("xchk_none")(blkT(c.net.block.t), blkT(c.net.block.q || c.net.q)))}</span>` : "";
}
/* 0.7.61: where the block data comes from, in one line: the project's own node, and whether that is the only place (the note "independent", scripts/listing.py) */
const ownSrc = (c) => { const one = ((c.listing || {}).notes || []).find((x) => x.k === "independent"), own = c.net.block.ok && c.net.own;
  return own ? `<br><span class="note-small${one ? " ln-independent" : ""}">${esc(L("own_src")[own + (one ? "1" : "")])}</span>` : listNote(c, "independent"); };
function blockHTML(c) {
  const b = c.net.block, q = (c.net.q || b.q || "").slice(0, 10), day = (b.t || q).slice(0, 10), old = oldDays(c);
  const why = c.net.unread && c.net.status === "unknown" ? `<br><span class="note-small">${esc(T(c.net.unread))}</span>` : ""; /* 12-31: a chain nothing open can show says why */
  if (b.ok) return `${esc(old ? L("blk_old") : T(c.net.hname) || L("blk_l"))} <span class="mono">#${b.h.toLocaleString("en-US")}</span>${esc(PAR(fmtDate(day) + (old ? (lang === "zh" ? "，" : ", ") + L("blk_ago")(old, fmtDate(q)) : "")).trimEnd())}${info(`${b.t ? L("blk_t")(blkT(b.t)) + "\n" : ""}${L("threshold")(c.net.threshold)}`, L("d_net"))}<br>${netLink(b)}${ownSrc(c)}${why || xchkHTML(c)}`;
  /* the daily check has no way to read this chain; a reader's browser has: the explorer is said first (0.7.61) */
  if (!b.url) return `${b.view ? `<a href="${esc(b.view)}" target="_blank" rel="noopener">${esc(L("blk_see"))}\u00a0↗</a>` : c.net.reason ? "" : esc(L("no_probe"))}${c.net.reason ? `${b.view ? "<br>" : ""}<span class="note-small">${esc(T(c.net.reason))}</span>` : ""}${!b.view && b.noview ? "<br>" + noView(b) : ""}${ownSrc(c)}`;
  return `${esc(L("no_block"))}<span class="note-small">${b.q ? PAR(L("queried") + " " + esc(b.q.slice(0, 16).replace("T", " ")) + " UTC") : ""}</span>${why}<br>${netLink(b)}${ownSrc(c)}`;
}
function codeHTML(code) {
  const rel = code.rel ? `<span class="mono" translate="no">${esc(code.rel)}</span>${code.rel_pre ? esc(L("pre")) : ""}${code.rel_tag ? esc(L("tag_only")) : ""} · ${esc(fmtDate(code.rel_date))}` : esc(T(code.note) || L("v_ns"));
  const tip = code.repo ? L("commits_tip")(code.repo, code.branch, (code.q || "").slice(0, 16).replace("T", " ") + " UTC") : "";
  /* one line: this repository's commits, then any other repository the project uses, in brackets */
  const also = (code.also || []).filter((a) => a.c90 != null).map((a) => esc(L("also_n")(`github.com/${a.repo}`, a.c90))).join("");
  const c90 = code.c90 == null ? "" : term(esc(L("commits2")(code.c90)), tip, L("e_code")) + also + (code.rel && T(code.note) ? PAR(esc(T(code.note))) : "") + "<br>";
  if (code.host) return `${esc(L("e_release"))}${CO()}—<br>${esc(L("code_off_gh")(code.host_name || code.host))}<br><a href="https://${esc(code.host)}/${esc(code.repo)}" target="_blank" rel="noopener">${esc(lang === "zh" ? `${code.host_name || code.host} 代码库 ${code.repo}` : `${code.repo} on ${code.host_name || code.host}`)}\u00a0↗</a>`;
  return `${esc(L("e_release"))}${CO()}${rel}<br>${c90}${code.repo ? `<a href="https://github.com/${esc(code.repo)}" target="_blank" rel="noopener">${esc(lang === "zh" ? `GitHub 代码库 ${code.repo}` : `${code.repo} on GitHub`)}\u00a0↗</a>` : ""}${(code.mirrors || []).map((u) => `<br>${esc(L("mirror"))}${CO()}<a href="${esc(u)}" target="_blank" rel="noopener">${esc(srcShort(u))}\u00a0↗</a>`).join("")}`;
}
const TL_SHOW = 4; // timeline rows shown before "Show N earlier"
/* in a timeline row the row already says what the source is: the link reads "Source", its full name on hover and read out */
const srcRow = (u) => `<a href="${esc(u)}" target="_blank" rel="noopener" aria-label="${esc(L("source") + CO() + srcAuto(u))}">${esc(L("source"))}\u00a0↗</a>`;
/* §6.6 (12-09): a Wayback Machine copy of a source, shown only when data/source-archive.json records one; the page says
   "Archived", the snapshot date is in the hover text and the label read out */
const arcLink = (a) => (a ? ` <a class="arc" href="${esc(a.u)}" target="_blank" rel="noopener" title="${esc(L("arc_t")(fmtDate(a.d)))}" aria-label="${esc(L("arc"))} · ${esc(L("arc_t")(fmtDate(a.d)))}">${esc(L("arc"))}\u00a0↗</a>` : "");
/* a source link without its own label: a short name from the address, as build_site.py link_label() names sources (12-03:
   the item, the repository in the tooltip), never the bare site name (12-10: 39 chain pages showed "github.com") */
const srcShort = (u, brief) => {
  const zh = lang === "zh", st = titleOk(D.srcT && D.srcT[u]);
  /* 0.7.26: a page's real title where we have it (data/source-titles.json); a brief link keeps the name from its address, so two pages of one site stay apart */
  if (st && !brief) { const h = host(u); return zh ? `${h}\u200b「${st}\u2060」` : `${h}: ${st}`; } /* the word joiner keeps 」 on the line of the title's last word; the zero-width space lets a narrow column break before 「 (never inside the site name: "github" / ".com", 0.7.26) */
  try {
    const x = new URL(u), seg = x.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    if (host(u) === "github.com" && seg.length >= 2) {
      const [, rp, kind, id] = seg, rest = seg.slice(4);
      if (kind === "pull" && id) return `PR #${id}`;
      if (kind === "issues" && id) return zh ? `议题 #${id}` : `Issue #${id}`;
      if (kind === "commit" && id) return zh ? `提交 ${id.slice(0, 7)}` : `Commit ${id.slice(0, 7)}`;
      if (kind === "releases" && id === "tag" && rest[0]) return zh ? (/[A-Za-z]{4,}/.test(rest[0]) ? `发布版${(rest[0].match(/\d{4}-\d\d-\d\d$/) || [""])[0] ? " " + rest[0].match(/\d{4}-\d\d-\d\d$/)[0] : ""}` : `发布版 ${rest[0]}`) /* a tag made of English words (ghsa-security-fixes-…) is not a version number: the Chinese label keeps only its date, the whole tag stays in the address */ : `Release ${rest[0]}`;
      if (kind === "releases") return zh ? `${rp} 发布页` : `${rp} releases`;
      if ((kind === "blob" || kind === "tree") && rest.length) return zh && !/\./.test(rest[rest.length - 1]) ? `「${rest[rest.length - 1]}」` : rest[rest.length - 1];
      return brief ? (zh ? "代码库" : "Repository") : zh ? `代码库 ${seg[0]}/${rp}` : `Repository ${seg[0]}/${rp}`; /* the code block names the repository; its full name is in the tooltip */
    }
    if (host(u) === "raw.githubusercontent.com" && seg.length > 3) return seg[seg.length - 1];
    if (host(u) === "github.com" && seg.length === 1) return zh ? `GitHub 主页 ${seg[0]}` : `${seg[0]} on GitHub`;
    /* elsewhere: a transaction or block by its short id, otherwise the site and what the link is (the page's own path is in
       the tooltip), so the same source cited in two places does not repeat a long address */
    const h = host(u), i = txAt(seg);
    if (i >= 0 && seg[i + 1]) {
      const id = seg[i + 1].length > 14 ? seg[i + 1].slice(0, 10) + "…" : seg[i + 1];
      return /^b/i.test(seg[i]) ? (zh ? `区块 ${id}` : `Block ${id}`) : (zh ? `交易 ${id}` : `Transaction ${id}`);
    }
    /* code on another forge (Gitea, GitLab, Codeberg): a file by its name, a commit by its short id, a repository by its name */
    if (/^(git\.|gitea\.|gitlab\.)|^(gitlab\.com|codeberg\.org|bitbucket\.org)$/.test(h) && seg.length >= 2) {
      const mr = seg.indexOf("merge_requests");
      if (mr > 0 && seg[mr + 1]) return zh ? `合并请求 #${seg[mr + 1]}` : `Merge request #${seg[mr + 1]}`;
      const k = seg.findIndex((p) => /^(src|blob|tree|raw|-)$/.test(p)), cm = seg.findIndex((p) => /^commits?$/.test(p));
      if (cm >= 0 && seg[cm + 1] && (k < 0 || cm < k)) return zh ? `提交 ${seg[cm + 1].slice(0, 7)}` : `Commit ${seg[cm + 1].slice(0, 7)}`;
      if (k >= 0 && seg.length > k + 2) return zh && !/\./.test(seg[seg.length - 1]) ? `「${seg[seg.length - 1]}」` : seg[seg.length - 1];
      return zh ? `${h} 代码库 ${seg[0]}/${seg[1]}` : `${seg[0]}/${seg[1]} on ${h}`;
    }
    /* any other page: the site and the page's own name from its address ("delvingbitcoin.org: Design for a bitcoin
       cryptography upgrade"; on Chinese pages the name in 「」), never the raw path (12-10); the address is in the tooltip */
    const pdf = /\.pdf$/i.test(x.pathname), t = ""; /* 0.7.26: no title made from the address ("Solanas post quantum path", "Hegota devnet 0"): a page without a known title is named by its site. brief: a link inside a sentence or a fact row, where the evidence list already gives the page's name */
    if (zh) return t ? `${h}「${t}」` : pdf ? `${h} 文件` : seg.length ? `${h} 网页` : `${h} 首页`;
    return t ? `${h}: ${t}` : pdf ? `${h} PDF` : seg.length ? `${h} page` : `${h} home page`;
  } catch (e) { return u; }
};
/* a link's address as its tooltip, without the scheme (what the link opens, for a link named by srcShort()) */
/* the tooltip attribute for such a link; an address carrying a verdict word ("quantum-safe") gets none, since the page
   would read as saying it */
/* where a transaction or block id sits in an address: the last "tx"/"block" part followed by digits or a hash, so an API
   path such as /cosmos/tx/v1beta1/txs/<hash> names the hash, not the version */
const txAt = (seg) => { for (let k = seg.length - 2; k >= 0; k--) if (/^(tx|transaction|txs|block|blocks)$/i.test(seg[k]) && /^(0x)?[0-9a-f]{8,}$|^\d+$/i.test(seg[k + 1])) return k; return -1; };
/* a source page's title as link words: a headline's verdict words are not ours to repeat (the site's banned words), so such a
   title is left out and the site alone names the link; a long title is cut at a word */
const titleOk = (t) => !t || /\b(safe|safety|secure|security|guarantee[sd]?|quantum[- ]proof|unhackable|unbreakable|buy|sell|price target)\b|安全/i.test(t) ? "" : t.length > 80 ? t.slice(0, 78).replace(/\s+\S*$/, "") + "…" : t;
const srcLink = (u, label) => u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(label || srcShort(u, true))}\u00a0↗</a>` : ""; /* the arrow stays with its last word */
function tlItem(m) {
  /* one sentence and its source; what the sentence does not say opens under it: the kind of step, its state and the technical wording (scripts/again.py says what is left, 0.7.61) */
  const own = m.grade === "official", ts = TYPE_STAGE[m.type] ?? 0, say = lead(m), kind = L("types")[typeKey(m)];
  const tech = m.tech === true ? T(m) : m.tech ? T(m.tech) : "";
  const more = [say.toLowerCase().includes(kind.toLowerCase()) ? "" : kind, m.status ? T(m.status) : "", tech].filter(Boolean);
  /* the fold's mark is in the source's own piece, which never breaks: it cannot stand alone at the start of a line (0.7.45) */
  const fold = tech || m.status ? `<details class="tl-d"><summary aria-label="${esc(L("tl_tech"))}">${ICON_CHEV}</summary><p>${more.map(esc).join("\u00a0· ")}</p></details>` : "";
  return `<li class="tl s${ts}${own ? " off" : ""}${m.np ? " np" : ""}"><span class="when${m.date ? "" : " nd"}">${m.date ? esc(fmtDate(m.date)) : ""}</span><span class="pin" aria-hidden="true"></span>
    <div class="body"><div class="l1"><span class="txt">${esc(say)}${own && !(m.who || []).includes(lang) ? `${lang === "zh" ? "" : " "}<span class="own">${esc(PAR(L(m.by3 ? "tl_own3" : "tl_own")).trim())}</span>` : ""}</span>${m.url || fold ? `${SEP(say) || "<wbr>"}<div class="tl-src">${m.url ? srcRow(m.url) + (m.arc ? toFoot("news", say, m.url, m.arc) : "") /* the entry has its source beside it; its archived copy stands with it at the foot */ : ""}${fold}</div>` : ""}</div></div></li>`;
}
function scale6(s) {
  return `<div class="scale6" role="img" aria-label="${esc(stageTitle(s))}">${[0, 1, 2, 3, 4, 5].map((i) =>
    `<div class="lv s${i}${i <= s ? " on" : ""}${i === s ? " cur" : ""}"><span class="blk"></span><span><span class="n">${i}</span> <span class="nm">${esc(stageName(i))}</span></span></div>`).join("")}</div>`
    /* A28: a phone has no room for the names under the bar; they follow it on one wrapped line (hidden where the bar shows them) */
    + `<p class="sc-k" aria-hidden="true">${[0, 1, 2, 3, 4, 5].map((i) => `<span${i === s ? ' class="cur"' : ""}><b>${i}</b>\u00a0${esc(stageName(i))}</span>`).join(" ")}</p>`;
}
const kv = (k, v, def) => v ? `<div class="kv"><span class="k">${def ? term(esc(k), def, k) : esc(k)}</span><span class="v">${v}</span></div>` : "";
const rfield = (x, labels) => x ? [
  labels ? `<b>${esc(labels[x.value] || x.value)}</b>` : "",
  esc(T(x) || ""),
  x.auditor ? `<span class="note-small">${esc(x.auditor)}${x.date ? " · " + esc(fmtDate(x.date)) : ""}</span>` : "",
  x.source_url ? `<span class="note-small">${srcRow(x.source_url)}${dagger(x.grade)}</span>` : "",
].filter(Boolean).join("<br> ") : "";
function dsec(id, h, body, note, share) { return `<section class="dsec" id="${id}" aria-labelledby="${id}-h"><div class="section-h">${share ? `<div class="sec-hd"><h2 id="${id}-h">${esc(h)}</h2>${share}</div>` : `<h2 id="${id}-h">${esc(h)}</h2>`}${note ? `<p class="note-small">${esc(note)}</p>` : ""}</div>${body}</section>`; }
/* 0.7.31: a chain's way from stage to stage (c.steps, scripts/steps.py): the first card of its page, and in a narrower form a column of the
   comparison. A step passed carries its day, one sentence and its source; the present one the sentence the stage rests on; the next one
   what is missing and the date somebody gave for it. Steps with nothing of their own to say share one row, so no row stands empty and no
   step gets a check mark without a record */
const stepNo = (r) => (r.lv.length > 1 ? `${r.lv[0]}\u2013${r.lv[r.lv.length - 1]}` : String(r.lv[0]));
/* the present step's sources stand after its words, never between them: several, each by what it is ("MIP-24", "PR #138"); where one of them has only a
   file's or a site's name, which tells a reader nothing, the first alone. The rest are under Sources, at the foot of the page (0.7.45) */
const DUMB = /\.\w{1,5}$|…|(?:网页|首页|代码库|区块 \d+)$|(?: page|home page|repository|Block \d+)$/i;
function stepSrcs(all) {
  const said = all.filter((p) => T(p)), parts = said.length ? said.filter((p, i) => p.url || i) : all.slice(0, 1); if (!parts.some((p) => p.url)) parts.push(...all.filter((p) => p.url).slice(0, 1));
  toFoot("step", L("st_toc"), ...all.map((p) => p.url));
  const by = new Map(); parts.forEach((p) => { if (p.url && !by.has(p.url)) by.set(p.url, (p.label && T(p.label)) || srcShort(p.url, true)); });
  const xs = [...by], say = xs.length > 1 && !xs.some(([, n]) => DUMB.test(n));
  return say ? `<span class="wy-ss">${xs.map(([u, n]) => `<a class="wy-a" data-n href="${esc(u)}" target="_blank" rel="noopener" aria-label="${esc(L("source") + CO() + n)}">${esc(n)}\u00a0↗</a>`).join(" ")}</span>` : xs.length ? stepSrc(xs[0][0], L("source"), xs[0][1]) : "";
}
const recentLink = () => `<a class="wy-a" href="#d-prog">${esc(L("d_prog_h"))}</a>`;
/* a step reached before the one ahead of it (a test cluster opened before the proposal became a draft) reads like a slip: it is said, with both days, in the comparison (0.7.41) and on the chain's own page (0.7.51: NEAR's testnet, 1 July, stands under its proposal, 21 July) */
const ladDay = (d, o) => d.slice(0, 4) !== o.slice(0, 4) ? fmtDate(d) : lang === "zh" ? d.slice(5) : fmtDate(d).replace(/ \d{4}$/, "");
const ladName = (i) => lang === "zh" ? stageName(i + 1) : stageName(i + 1).toLowerCase();
const ladTurned = (l, one) => { const g = []; /* one: the steps that came before the same step share one sentence (the chain's page) */
  l.forEach(([, d], i) => { const j = d ? l.findIndex(([, e], n) => n < i && e && e > d) : -1; if (j < 0) return; const p = one && g.find((x) => x.j === j); if (p) p.xs.push([i, d]); else g.push({ j, xs: [[i, d]] }); });
  return g.map(({ j, xs }) => { const e = l[j][1], [i, d] = xs[xs.length - 1], before = xs.slice(0, -1).map(([n, x]) => lang === "zh" ? `${ladName(n)}（${ladDay(x, e)}）` : `${ladName(n)} (${ladDay(x, e)})`);
    return L("lad_turned")([...before, ladName(i)].join(lang === "zh" ? "和" : " and "), ladDay(d, e), ladName(j), ladDay(e, d)); }); };
const ladOf = (c) => [1, 2, 3, 4, 5].map((n) => { const r = c.steps.find((x) => x.lv.includes(n)); return ["", r && ["done", "now"].includes(r.k) && !r.native ? r.date : null]; });
const stepSrc = (u, word, label) => (u ? `<a class="wy-a" href="${esc(u)}" target="_blank" rel="noopener" aria-label="${esc(word + CO() + (label || srcShort(u, true)))}">${esc(word)}\u00a0↗</a>` : "");
/* two dates from one source say who set them, and link to it, once, after the second */
/* the source stands once: at the last of a step's dates that share it, and a later step's date from the same record says "same source" (0.7.41) */
const stepTarget = (t, i, all, up) => { const as = (n) => n && n.url === t.url && T(n.by) === T(t.by), again = up.some(as), same = again ? i < all.length - 1 : as(all[i + 1]);
  return `<p class="wy-t"><b>${esc(T(t.when))}</b>${CO()}${esc(T(t))}${t.only ? esc(lang === "zh" ? `（${T(t.only)}）` : ` (${T(t.only)})`) : ""}${same ? "" : ` <span class="wy-by">${esc(again ? L("st_same") : T(t.by))}</span>`}${t.past ? ` <b class="wy-past">${esc(L("st_past"))}</b>` : ""}${same || again ? "" : ` ${stepSrc(t.url, L("source"))}`}</p>${t.done ? `<p class="wy-t">${goalDone(t)}</p>` : ""}`; };
/* 0.7.41: a chain that puts a proof where others put a signature never had a signature at all, post-quantum or classical */
/* oldKeys: native, and some coins still sit at classical addresses (Q-BitX's change before v0.4.0): "post-quantum from the first block, nothing to move" is not said of it (0.7.51) */
const oldKeys = (c) => c.stage === 5 && !!c.mig && c.mig.value === "available";
const noSig = (c) => String(c.sfam) === "notsig", natExpo = (c) => (noSig(c) ? "expo_nosig" : oldKeys(c) ? "expo_none" : "expo_native");
function stepBody(c, r) {
  const sp = lang === "zh" ? "" : " ", day = (x) => `<span class="wy-d">${esc(x)}</span>`;
  if (r.k === "done") return `${day(fmtDate(r.date))} ${esc(T(r))}${sp}${stepSrc(r.url, L("source"))}`;
  if (r.k === "none") {
    if (r.native) return esc(L(c.gen_open ? "nat_open" : noSig(c) ? "st_nosig" : "st_native"));
    /* 0.7.39: the timeline below holds entries of the kind, only later ones: the step says where they are, not "no record" */
    if (r.say) return esc(T(r.say));
    const say = r.ours ? esc(L("st_ours")(fmtDate(r.ours), r.lv[0])) : r.more ? L("st_more")(recentLink()) : esc(L("st_norec"));
    return r.lv.length > 1 ? esc(r.lv.map(stageName).join(lang === "zh" ? "、" : ", ") + CO()) + (lang === "en" ? say.replace(/^P/, "p") : say) : say;
  }
  /* 0.7.41: a date stands on the step it is for (scripts/steps.py step_of_target), so a mainnet date never reads as the date of the testnet step above it */
  const up = c.steps.slice(0, c.steps.indexOf(r)).flatMap((x) => x.targets || []);
  const goals = () => `<div><dt>${esc(L("st_target"))}</dt><dd>${r.targets.map((t, i, all) => stepTarget(t, i, all, up)).join("")}</dd></div>`;
  if (r.k === "later") return r.targets ? `<dl class="wy-nx">${goals()}</dl>` : esc(r.need ? T(r.need) : r.lv.length > 1 ? r.lv.map(stageName).join(" → ") : L("st_last"));
  if (r.k === "next") return `<dl class="wy-nx"><div><dt>${esc(L("st_miss"))}</dt><dd>${esc(T(r.need))}</dd></div>${r.targets.length ? goals() : `<div><dt>${esc(L("st_target"))}</dt><dd>${r.plan ? `${esc(L("st_plan"))} ${stepSrc(r.plan_url, L("source"))}` : esc(L(r.after ? "st_none_s" : "st_none"))}</dd></div>`}</dl>`;
  /* now: the day has a source of its own when the sentence cites another one (stages 4 and 5: since; 1 to 3: day_url, scripts/steps.py) */
  /* stage 0 (0.7.61): one sentence, the day we looked at its end */
  if (r.looked) return `<b class="wy-here">${esc(L("st_now"))}</b> ${esc(r.parts.map((p) => T(p)).filter(Boolean).join(sp).replace(/[。.]\s*$/, "") + (r.date ? PAR(L("st_chk")(fmtDate(r.date))).trimEnd() : "") + (lang === "zh" ? "。" : "."))}${sp}${stepSrcs(r.parts)}`;
  const d = !r.date ? L("ha_nodate") : !r.since ? fmtDate(r.date) : L(!["genesis", "relaunch"].includes(r.since) ? "st_since" : c.gen_open ? "st_open" : "st_launch")(fmtDate(r.date));
  const own = r.since && c.since && c.since.source_url && !r.parts.some((p) => p.url === c.since.source_url) ? toFoot("step", L("st_date"), c.since.source_url) : r.day_url ? toFoot("step", L("st_date"), r.day_url) : "";
  /* a chain that began with these signatures: its launch day and where that is written; which signature is the next section's matter */
  const bare = r.since && ["genesis", "relaunch"].includes(r.since) && c.stage === 5;
  if (bare) return `<b class="wy-here">${esc(L("st_now"))}</b> <span class="wy-d">${esc(d)}</span> ${stepSrcs(r.parts)}${own}`;
  return `<b class="wy-here">${esc(L("st_now"))}</b> ${r.date && !r.since ? day(d) : `<span class="wy-d">${term(esc(d), r.date ? DF.th_since : L("since_missing"), d)}</span>`}${r.since && c.since ? dagger(c.since.grade) : ""} ${esc(r.parts.map((p) => T(p)).filter(Boolean).join(sp))}${sp}${stepSrcs(r.parts)}${own}`;
}
const stepName = (r, c) => (r.k === "none" ? (r.native ? L(c && c.gen_open ? "st_open_n" : "st_native_n") : r.lv.length > 1 ? L("st_before") : stageName(r.lv[0])) : r.k === "later" && r.lv.length > 1 ? L("st_later") : stageName(r.lv[0]));
const stepLi = (r, c) => { const s = r.lv[0], past = r.k === "none" && !r.native && !r.say /* a step with a sentence of its own was skipped (TRON, Kaspa: no proposal merged), so it has no tick */, tick = (r.k === "done" && !r.open) || past, word = tick ? L("st_done") : r.k === "next" ? L("st_next") : "";
  return `<li class="wy-s ${r.k}${past ? " done" : ""}${r.open ? " open" : ""} s${s}"><span class="no" aria-hidden="true">${tick ? "✓" : stepNo(r)}</span><b class="nm"><span class="vh">${esc(stepNo(r))} </span>${esc(stepName(r, c))}${word ? `<span class="vh">${esc(PAR(word))}</span>` : ""}</b><div class="wy-b">${stepBody(c, r)}</div></li>`; };
const AHEAD = ["next", "later"];
function stepsCard(c) {
  return `<section class="steps" id="ha-plan"><span id="d-hist"></span><h2>${esc(L("st_toc"))}${info(L("st_rule"), L("st_toc"))}</h2><ol class="wys">${c.steps.filter((r) => !AHEAD.includes(r.k) && !(r.k === "none" && r.native)).map((r) => stepLi(r, c)).join("")}</ol>${ladTurned(ladOf(c), true).map((x) => `<p class="note-small">${esc(x)}</p>`).join("")}${limitLine(c)}</section>`;
}
/* 0.7.46: a fact that changes what the stage means stands in the open right under it (holders.json `limit`); the rest of what we found is in the fold nt_h */
const limitLine = (c) => { const x = c.hold && c.hold.limit; return x ? `<p class="wy-lim">${cutP(esc(T(x)))}${lang === "zh" ? "" : " "}${stepSrc(x.src[0].url, L("source"))}</p>${toFoot("step", L("st_toc"), ...x.src.map((s) => s.url))}` : ""; };
/* 0.7.60: how many addresses hold or have switched to post-quantum signatures (data/usage.json, read every day by scripts/usage.py). Every word is a fixed one from that
   file; a chain without a total that can be checked says so. A balance or a registered key is not use, so the block never says "in use" */
const usBits = (x, c) => [x.amount != null && x.kind === "optin" ? `${N0(Math.round(x.amount))} ${c.ticker}` : "", x.active ? L("us_act")(fmtDate(x.d), N0(x.active)) : "", x.pct != null ? L("us_pct")(x.pct < 0.1 ? x.pct : Math.round(x.pct * 100) / 100, !!x.txs) : "", x.newest ? L("us_new")(fmtDate(x.newest)) : ""].filter(Boolean);
function usBox(c) {
  const x = c.use; if (!x) return "";
  const wrap = (b) => `<section class="hs" id="ha-use"><h2>${esc(L("us_h"))}${x.no ? "" : info([T(x.how), T(x.check), T(x.note)].join(lang === "zh" ? "" : " "), L("us_h"))}</h2>${b}</section>`;
  if (x.no) return wrap(`<p class="us-n us-n0"><b>${esc(T(x.no))}</b></p>`);
  const h = x.hist || [], bits = usBits(x, c); let chart = "";
  if (h.length) { const W = 640, H = 96, t0 = Date.parse(h[0][0]), t1 = Date.parse(h[h.length - 1][0]), mx = Math.max(...h.map((p) => p[1])), at = ([d, n]) => `${((Date.parse(d) - t0) / (t1 - t0) * W).toFixed(1)},${(H - n / mx * (H - 6)).toFixed(1)}`, mf = (x.method_from || []).filter((d) => d > h[0][0] && d <= h[h.length - 1][0]), cut = [h[0][0], ...mf, "9"], parts = cut.slice(1).map((z, i) => h.filter(([d]) => d >= cut[i] && d < z)).filter((p) => p.length); /* 0.7.67: another way of counting: the line breaks there and the day is written */
    chart = `<figure class="xc-f us-f"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(L("us_alt")(name(c), fmtDate(h[0][0]), fmtDate(h[h.length - 1][0]), N0(h[0][1]), N0(h[h.length - 1][1])))}">${parts.map((p) => { const l = p.map(at).join(" "), X = (q) => at(q).split(",")[0]; return `<polygon points="${X(p[0])},${H} ${l} ${X(p[p.length - 1])},${H}"/><polyline points="${l}"/>`; }).join("")}${mf.map((d) => `<line class="mf-l" x1="${at([d, 0]).split(",")[0]}" x2="${at([d, 0]).split(",")[0]}" y1="0" y2="${H}"/>`).join("")}</svg><div class="xc-ax" aria-hidden="true"><span>${esc(fmtDate(h[0][0]))} · ${esc(N0(h[0][1]))}</span><span>${esc(fmtDate(h[h.length - 1][0]))} · ${esc(N0(h[h.length - 1][1]))}</span></div>${mf.map((d) => `<p class="ev-l">${esc(L("ev_new")(dayShort(d)))}</p>`).join("")}</figure>`; }
  return wrap(`<p class="us-n"><b>${esc(N0(x.n))}</b> ${esc(x.n === 1 && lang !== "zh" ? T(x.what).replace(/^(address|account)(?:es|s) have/, "$1 has") : T(x.what))}</p>${bits.length ? `<p class="us-b">${esc(bits.join(" · "))}</p>` : ""}${chart}${upd(x.every || "day", x.d)}<p class="us-s">${x.src ? stepSrc(x.src, L("source")) + toFoot("use", L("us_how"), blob("scripts/usage.py")) : stepSrc(blob("scripts/usage.py"), L("us_how")) /* counted by our own program: that is its source */}</p>`);
}
/* 0.7.61 (P369): which parts of the chain use post-quantum cryptography, one row a part (data/parts.json); transfers and blocks on every chain */
const partsBox = (c) => (c.parts ? `<section class="hs" id="ha-parts"><h2>${esc(L("pt_h"))}</h2><table class="pt-t"><tbody>${c.parts.map((r) => `<tr><th scope="row">${esc(L("pt")[r.part])}</th><td>${r.state === "no_signature" ? "" : `<b>${esc(L("pt_s")[r.state])}</b>${CO()}`}${esc(T(r))}${lang === "zh" && /[。！？]$/.test(T(r)) ? "" : " "}${stepSrc(r.url, L("source"), `${L("pt")[r.part]} · ${srcShort(r.url, true)}`)}</td></tr>`).join("")}</tbody></table></section>` : "");
/* 0.7.60: a paragraph a reader has to stop in is set in shorter ones, cut where a sentence ends (70 Chinese characters or 45 English words, scripts/density.py) */
const cutP = (h) => { const zh = lang === "zh", size = (x) => { const t = bareText(x); return zh ? (t.match(/[\u4e00-\u9fff]|[A-Za-z0-9][\w.,%’'-]*/g) || []).length : t.split(/\s+/).filter(Boolean).length; }, max = zh ? 68 : 43; /* a little under: a source link after it counts too */
  if (size(h) <= max) return h;
  const at = (t, re) => t.replace(re, "$1\u0002").split("\u0002").filter((x) => x.trim()), out = [];
  /* at the end of a sentence; inside one, at its semicolons, only where it is too long by itself */
  const parts = at(h, zh ? /(。)(?![^<]*>)/g : /(\. )(?=["“]?[A-Z0-9<])(?![^<]*>)/g).flatMap((x) => (size(x) > max ? at(x, zh ? /(；)(?![^<]*>)/g : /(; )(?![^<]*>)/g) : [x]));
  for (const p of parts) { const l = out.length - 1; if (l >= 0 && size(out[l] + p) <= max && (out[l].match(/<a /g) || []).length === (out[l].match(/<\/a>/g) || []).length) out[l] += p; else out.push(p); }
  return out.map((x) => x.trim()).join("<br>"); };
/* 0.7.61: what to keep in mind, a sentence a line, the first three in view. A few words that only finish the sentence before them ("The dates are targets.") stay on its line */
const WATCH_SHOW = 3;
/* a sentence that points back ("It has no date.", "它没有定日期") stays on the line of the one it points to: alone on a line nobody can tell what "it" is */
const POINTS_BACK = { zh: /^(?:它|他们|这(?!里)|该|其(?!他|余)|此(?!前)|所以|因此|但|不过|而|并且|也|后者|前者|两者|两种说法|届时)/, en: /^(?:It|Its|They|Their|These|Those|Both|But|However|So|This(?! page)|Neither (?:is|has|of|can)|Either)\b/ };
function watchList(c) {
  const zh = lang === "zh", all = (c.note && T(c.note)) || "", t = c.audit && T(c.audit) ? all.replace(T(c.audit), "").replace(/ {2,}/g, " ").trim() : all, out = [];
  for (const x of t.replace(zh ? /([。！？][」）]?)(?=.)/g : /([.!?]["”)]?) (?=["“(]?[A-Z0-9])/g, "$1\u0002").split("\u0002").map((x) => x.trim()).filter(Boolean))
    if (out.length && (POINTS_BACK[lang].test(x) || (zh ? [...x].length <= 12 : x.split(/\s+/).length <= 5))) out[out.length - 1] += (zh ? "" : " ") + x; else out.push(x);
  const n = out.length - WATCH_SHOW, li = (x, i) => `<li${i >= WATCH_SHOW ? " hidden data-x" : ""}>${cutP(esc(x)).replace(`「${esc(L("d_prog_h"))}」`, `「${recentLink()}」`)}</li>`;
  return out.length ? `<ul class="nt-b">${out.map(li).join("")}${n > 0 ? `<li class="more-n"><button type="button" class="link-btn" data-fold aria-expanded="false" data-n="${n}">${esc(L("list_more")(n))}</button></li>` : ""}</ul>` : "";
}
/* the signature a chain uses: one sentence put together from the signature table (scripts/sigline.py), then what the sets are (standard or not,
   a published break or none) and the audit. Nothing here is written by hand */
function signsBox(c, more = [], coins = "") {
  const a = c.audit, rows = c.sigc[lang].map(([k, v]) => [k, esc(v)]), std = stdSay(c);
  /* 0.7.46: where a holder finds it, and which coin the page speaks of: both were in the data and on no page (tests/test_where_on_page.py) */
  const w = c.hold && c.hold.where, wh = c.hold && c.hold.which;
  if (w) rows.push([L("k_where"), `${esc(T(w))} ${stepSrc(w.src[0].url, L("source"))}${toFoot("use", L("k_where"), ...w.src.map((s) => s.url))}`]);
  if (wh) rows.unshift([L("k_which"), esc(T(wh))]);
  /* 0.7.63: a block stands under the heading it belongs to. Whether the coins people already hold can move to the new keys stood at the very end, in the closed "Basics"; the scheme's sentence said there again what this box says */
  if (!c.sig_sets && T(c.algo)) rows.push([L("k_pq"), esc(T(c.algo).replace(/^尚无抗量子账户签名/, "尚未加入").replace(/^No post-quantum account signatures yet/, "None yet"))]);
  else if (c.snote) rows.push([L("k_pq"), esc(T(c.snote))]); /* what stands on mainnet beside the table: contracts only (Stellar), or said by the project and not confirmed (Canton) */
  if (coins) rows.push([L("k_mig"), `<span id="d-cov"></span>${coins}`]); /* the old address of this row */
  if (std) rows.push([L("k_std"), esc(std)]);
  const an = c.stage >= 3 && a && T(a) ? `<br>${cutP(esc(T(a)))}` : ""; /* 0.7.63: whether it was audited, and what the search found, in one row; they were two of the same name */
  /* 0.7.63: where none was found, the sentence says so and where we looked; "No audit found" before it was the same words twice (38 chains) */
  if (an && a.value === "none_found") rows.push([L("k_audit_short"), `${an.slice(4)}${a.source_url ? (lang === "zh" ? "" : " ") + srcRow(a.source_url) : ""}`]);
  else if (a && a.value !== "na" && c.stage >= 3) rows.push([L("k_audit_short"), `${esc(L("audit")[a.value])}${a.auditor ? esc(PAR((lang === "zh" ? a.auditor.replace(/; /g, "、") : a.auditor) + (a.date ? " · " + fmtDate(a.date) : ""))) : ""}${a.source_url ? ` ${srcRow(a.source_url)}` : ""}${an}`]);
  else if (c.stage >= 3 && !a) rows.push([L("k_audit_short"), esc(L("audit").unknown)]);
  const dl = (xs) => `<dl class="hs-f">${xs.map(([k, v, def]) => `<div><dt>${def ? term(esc(k), def, k) : esc(k)}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
  return `<section class="hs" id="ha-sig"><h2>${esc(L("st_sig"))}</h2>${dl(rows)}<span id="d-algo"></span>${c.sig_sets ? `<span id="d-sigs"></span>` : ""}${sigTable(c)}${more.length ? dl(more) : ""}</section>`;
}
/* the post-quantum sets of a chain by what they are (a NIST standard, a draft, not a standard), and whether an attack on them is published. An old
   set has a line of its own above; where it is of the same scheme as one in use, the sentence is about these parameters only */
const LIVE_ROLES = ["default", "selectable", "validators"];
function stdSay(c) {
  const all = (c.sig_sets || []).filter((r) => r.family !== "notsig"), now = all.filter((r) => r.role !== "legacy"), by = new Map(), zh = lang === "zh"; if (!now.length) return "";
  const off = (r) => { const t = L("std_off")[/testnet/.test(r.role) ? "test" : ["proposed", "scheduled", "experimental"].includes(r.role) ? "plan" : ""]; return c.stage >= 4 && t && !now.some((x) => x.scheme === r.scheme && LIVE_ROLES.includes(x.role)) ? PAR(t).trimEnd() : ""; }; /* 0.7.56: Algorand signs with Falcon; "ML-DSA: NIST standard" beside it named a scheme no row above had */
  now.forEach((r) => { const k = isStd(r) ? L("std_is") : r.conformance ? L("std_conf") : sigStd(r) || (r.track === "sel" ? L("ss_s").sel : L("sigs_std").false); /* a scheme NIST has selected, its parameter set not named: that is not "non-standard" (0.7.45, Mantle) */ if (!by.has(k)) by.set(k, new Set()); by.get(k).add((sigIds(r).length > 1 ? r.scheme : r.params === "parameter set not stated" ? r.scheme + PAR(L("std_nopar")).trimEnd() : /^(?:ML|SLH)-DSA$/.test(r.scheme) ? (/^\S+(?: SHA2| SHAKE)?  ?\d+[sf]?$/.test(sigIds(r)[0]) ? sigIds(r)[0].replace(/ +/g, "-") : r.scheme) : zh ? r.scheme.replace(/ \(([^()]+)\)/g, "（$1）") : r.scheme) + off(r)); });
  const hit = now.filter((r) => r.break), kin = all.some((r) => r.role === "legacy" && r.break && now.some((x) => x.scheme.includes(r.scheme)));
  const what = [...by].map(([k, v]) => `${[...v].join(zh ? "、" : ", ")}${CO()}${zh ? k : k.charAt(0).toLowerCase() === k.charAt(0) || /^(NIST|FIPS)/.test(k) ? k : k.charAt(0).toLowerCase() + k.slice(1)}`);
  /* a set nobody has checked, or with an attack that is not a practical break, is named as that, an old key too; "none found" is then said of the others only (0.7.45) */
  const named = (rs, w) => rs.length && what.push(`${[...new Set(rs.map(sigName))].join(zh ? "、" : ", ")}${CO()}${w}`), at = (k) => all.filter((r) => r.attack && r.attack.state === k), low = (w) => (zh ? w : w.charAt(0).toLowerCase() + w.slice(1));
  named(hit, L("std_hit")); for (const k of ["weakened", "unchecked"]) named(at(k), low(L("sigs_at")[k]));
  /* 0.7.52: where all the sets are of one kind, their names stand in the rows above and are not said again; but not where mainnet signs with a classical signature: the sentence would read as being about that one */
  if (what.length === 1 && by.size === 1 && now.some((r) => r.role === "default")) { const k = [...by.keys()][0]; what[0] = k.charAt(0).toUpperCase() + k.slice(1); }
  if (!hit.length) what.push(L(all.some((r) => r.attack) ? "std_none_o" : kin ? "std_none_p" : "std_none"));
  return what.join(zh ? "；" : "; ") + (zh ? "。" : ".");
}
/* what comes next: who officially asked holders to move or proposed to stop old addresses, and when; then the step ahead with its target dates.
   Nothing ahead (stage 5, no such call): no section */
const callLi = (x) => `<li><b class="wy-d">${esc(fmtDate(x.due || x.date))}</b> ${esc(T(x.by))}${x.due ? esc(L("call_on")(fmtDate(x.date))) : ""}${CO()}${esc(T(x))}${lang === "zh" ? "" : " "}${srcRow(x.url)}</li>`;
function nextBox(c) { /* a day still ahead leads, the soonest first; then the calls without one, newest first */
  const today = D.checked, soon = (x) => (x.due && x.due >= today ? x.due : ""), calls = ((c.hold && c.hold.calls) || []).slice().sort((a, b) => (soon(a) && soon(b) ? soon(a).localeCompare(soon(b)) : soon(a) ? -1 : soon(b) ? 1 : b.date.localeCompare(a.date)));
  const ahead = c.steps.filter((r) => r.k === "next" || r.k === "later" && r.targets);
  return calls.length || ahead.length ? `<section class="hs" id="ha-next"><h2>${esc(L("st_nexth"))}</h2>${calls.length ? `<ul class="calls">${calls.map(callLi).join("")}</ul>` : ""}${ahead.length ? `<ol class="wys">${ahead.map((r) => stepLi(r, c)).join("")}</ol>` : ""}</section>` : "";
}
/* what a chain page and the comparison say of the outside audit; below stage 3 without one: what code there is to audit (data/chains.json pq_code) */
const auditSay = (c) => { const v = c.audit && (c.audit.value || c.audit); return !v && c.stage < 3 && L("pqc")[c.pqc] || L("audit")[v || (c.stage >= 3 ? "unknown" : "na")]; };
function renderChain() {
  const c = D.chains[0]; UNDER = [];
  chrome("home");
  /* every dated list is newest first (boss rule): the latest event leads, the oldest fold under "Show N earlier" at the end */
  const calls = new Set(((c.hold && c.hold.calls) || []).map((x) => x.url)); /* what stands under the next step is not said again here, unless nothing else would (MultiversX) */
  const said = c.timeline.some((m) => m.date && !calls.has(m.url)) ? calls : new Set();
  const tl = c.timeline.filter((m) => m.date && !said.has(m.url)).sort((a, b) => sortKey(b.date).localeCompare(sortKey(a.date))), nodate = c.timeline.filter((m) => !m.date);
  const unv = c.unverified && c.unverified.length ? `<section class="unv"><h3>${esc(L("d_unv"))}${info(L("d_unv_note"), L("d_unv"))}</h3>${c.unverified.map((u) => `<div class="it"><span>${esc(T(u.claim))}</span><span class="why">${esc(T(u.reason))}</span><a href="${esc(u.url)}" target="_blank" rel="noopener" style="font-size:13px">${esc(L("lead"))}${CO()}${esc(srcShort(u.url))}\u00a0↗</a></div>`).join("")}</section>` : "";
  const hid = Math.max(0, tl.length - TL_SHOW);
  const earlier = hid ? `<li class="more-n tl-more"><button type="button" class="link-btn" data-fold data-more="tl_earlier" aria-expanded="false" data-n="${hid}">${esc(L("tl_earlier")(hid))}</button></li>` : "";
  const closed = (c.closed || []).map((x) => `<li>${x.date ? `<span class="wy-d">${esc(fmtDate(x.date))}</span> ` : ""}${esc(T(x))}${x.url ? " " + srcLink(x.url) : ""}</li>`).join("");
  const nd = nodate.length ? `<div class="tl-nd"><h3>${esc(L("tl_nd_h"))}</h3><ol class="timeline">${nodate.map((m) => tlItem(m)).join("")}</ol></div>` : "";
  /* what the dots of this timeline are: only the kinds it has (0.7.39), behind the heading's mark */
  const kinds = [["on", (m) => !m.np && m.grade !== "official"], ["np", (m) => m.np]].filter(([, f]) => c.timeline.some(f)).map(([k]) => L("tk")[k]);
  const timeline = tl.length ? `<div class="tlbox"><ol class="timeline">${tl.map((m, i) => (i >= TL_SHOW ? tlItem(m).replace(/^<li/, "<li hidden data-x") : tlItem(m)).replace(/^<li/, `<li data-d="${sortKey(m.date)}"`)).join("")}${earlier}</ol>${nd}</div>`
    : nd;
  const srcs = c.sources || [];
  /* an archived copy is named by what it is, not by its long archive address */
  const arch = (s) => /^https?:\/\/web\.archive\.org\//.test(s.url) && s.kind;
  const archKinds = srcs.filter(arch).map((s) => T(s.kind));
  const archName = (s) => { const k = T(s.kind), n = L("archived")(k); if (archKinds.filter((x) => x === k).length < 2) return n;
    const m = s.url.match(/\/web\/(\d{4})(\d{2})(\d{2})/); /* two copies of the same kind: told apart by the date they were archived */
    return m ? `${n} · ${fmtDate(`${m[1]}-${m[2]}-${m[3]}`)}` : n; };
  /* 0.7.60: a row says what it proves; at its end who wrote it, never "web page" (scripts/proves.py). Sources with no words yet stand together, by who wrote them */
  /* 0.7.67: several sources behind one sentence that one kind of page wrote ("Code change", "Code change") are told apart by the number, version or file in their address, else counted */
  const srcNo = (u, i) => { const p = decodeURIComponent(new URL(u).pathname), n = p.match(/\/(?:pull|pulls|issues|discussions|merge_requests|proposals?)\/(\d+)/) || p.match(/\/t\/(?:[^/]+\/)?(\d+)\/?$/); if (n) return "#" + n[1];
    const g = p.match(/\/releases\/tag\/([\w.-]{1,16})$/) || p.match(/\/commit\/([0-9a-f]{7})/); if (g) return g[1];
    const f = p.match(/\/(?:blob|src)\/.*\/([\w.-]+)$/), ln = (u.match(/#L(\d+)/) || [])[1]; return f ? f[1] + (ln ? ":" + ln : "") : String(i + 1); };
  const srcA = (s, t, no) => `<a href="${esc(s.url)}" target="_blank" rel="noopener" title="${esc(arch(s) ? archName(s) : (s.label && typeof s.label === "object" ? T(s.label) : s.label) || srcShort(s.url)).replace(/^\w+$/, (w) => (lang === "zh" ? `「${w}」` : w))}">${esc(T(s.who))}${no ? ` <span translate="no">${esc(no)}</span>` : ""}\u00a0↗${t ? `<span class="sr"> ${esc(t.replace(/[。.；;，,]\s*$/, ""))}</span>` : ""}</a>${s.arc ? ` <span class="arc-c">${arcLink(s.arc)}</span>` : ""}`;
  const srcNos = (u) => { const same = u.map((k) => u.filter((j) => T(srcs[j].who) === T(srcs[k].who))), no = u.map((k, i) => same[i].length > 1 ? srcNo(srcs[k].url, same[i].indexOf(k)) : ""); return u.map((k, i) => [k, no[i] && u.some((j, m) => m !== i && no[m] === no[i] && T(srcs[j].who) === T(srcs[k].who)) ? String(same[i].indexOf(k) + 1) : no[i]]); };
  const pv = c.proves || [], srcRows = (g) => pv.filter((r) => r.g === g && r.en).map((r) => `<li><span class="pv-t">${esc(T(r))}</span><span class="pv-w">${srcNos(r.u).map(([k, no]) => srcA(srcs[k], T(r), no)).join(" ")}</span></li>`).join("");
  const bare = pv.filter((r) => !r.en).flatMap((r) => r.u), kinds2 = new Map(); bare.forEach((k) => { const w = T(srcs[k].who); kinds2.set(w, [...(kinds2.get(w) || []), k]); });
  const bareList = kinds2.size ? `${[...kinds2].map(([w, ks]) => `<li class="pv-b"><span class="pv-t">${esc(w)}</span><span class="pv-w">${ks.map((k) => { const nameOf = (s) => arch(s) ? archName(s) : (s.label && typeof s.label === "object" ? T(s.label) : s.label) || srcShort(s.url), s = srcs[k], same = ks.filter((j) => nameOf(srcs[j]) === nameOf(s)), n = nameOf(s) + (same.length > 1 ? ` ${same.indexOf(k) + 1}` : ""); return `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(n)}\u00a0↗</a>${s.arc ? ` <span class="arc-c">${arcLink(s.arc)}</span>` : ""}`; }).join(" ")}</span></li>`).join("")}` : "";
  /* what the page cites and the list above did not have: a row for each thing said, with every address it stands on; one address stands once, in the first row that needs it */
  const have = new Set(srcs.flatMap((x) => [x.url, x.arc && x.arc.u])), based = new Set(pv.filter((r) => r.g === "base" && r.en).flatMap((r) => r.u.map((k) => srcs[k].url)));
  const more = () => { const rows = new Map(); UNDER.forEach(({ g, say, u, arc }) => { const r = rows.get(u); if (r) { if (r.g === g && !r.say.includes(say)) r.say.push(say); } else if (g === "base" ? !based.has(u) : !have.has(u)) rows.set(u, { g, u, arc, say: [say] }); }); return [...rows.values()]; };
  const extra = (rows, g) => { const by = new Map(); rows.filter((r) => r.g === g).forEach((r) => { const k = r.say.join(lang === "zh" ? "、" : ", "); by.set(k, [...(by.get(k) || []), r]); }); /* one row a thing said, with every address it stands on */
    return [...by].map(([k, rs]) => `<li><span class="pv-t">${esc(k)}</span><span class="pv-w">${rs.map((r, i, all) => `${rs.length > 1 ? srcLink(r.u, `${srcShort(r.u, true)}${all.filter((x) => srcShort(x.u, true) === srcShort(r.u, true)).length > 1 ? ` ${all.slice(0, i + 1).filter((x) => srcShort(x.u, true) === srcShort(r.u, true)).length}` : ""}`) /* two pages of one site are numbered; a link never shows a bare address */ : srcRow(r.u)}${r.arc ? ` <span class="arc-c">${arcLink(r.arc)}</span>` : ""}`).join(" ")}</span></li>`).join(""); };
  const srcList = (xs) => srcs.length || xs.length ? ["step", "sig", "next", "news", "use", "base", "rest"].map((g) => { const h = srcRows(g) + extra(xs, g) + (g === "rest" ? bareList : ""); return h ? `<div class="pvs"><h3>${esc(L("pv_g")[g])}</h3><ul class="src">${h}</ul></div>` : ""; }).join("") : "";
  const ap = c.ap || { params: [] };
  const sizes = ap.params.filter((p) => p.pk && p.sig).map((p) => esc(L("size_row")(p.name, p.pk, p.sig)) + (p.ref ? `<br><span class="note-small">${esc(L("size_ref")(p.ref))}</span>` : "")).join("<br>");
  const agilityNote = T(c.agility_note || {});
  const exposed = ((c.hold || {}).asks || []).find((a) => a.k === "exposed");
  /* 0.7.60: what the table does not say itself: how the chain changes signatures and what the audit search found (0.7.63: not our notes from checking the code, "Signing details" on 33 pages). The scheme's own sentence and its designers are in Basics */
  const sigMore = [!c.sig_sets && sizes ? [L("k_sizes"), sizes] : null,
    [L("k_ag"), cutP(`${esc(L("agility")[c.agility])}${agilityNote ? `${CO()}${esc(agilityNote)}` : ""}`)], c.audit && T(c.audit) && (c.stage < 3 || c.audit.value === "na") ? [L("k_audit_short"), cutP(esc(T(c.audit))) + (c.audit.source_url ? (lang === "zh" ? "" : " ") + srcRow(c.audit.source_url) : "")] : null,
    exposed ? [L("ask").exposed, `${esc(T(exposed))}${SEP(T(exposed))}${srcRow(exposed.src[0].url)}${toFoot("sig", L("ask").exposed, ...exposed.src.map((x) => x.url))}`] : null].filter(Boolean);
  const dz = designerLinks(c); if (dz) sigMore.push([L("cn_dz"), dz]);
  /* the figure, who published it and when stay in view; what it covers and how estimates differ sit in the label's info */
  const expoDef = c.expo ? [T(c.expo.explain), T(c.expo)].filter(Boolean).join("\n") : c.category === "native" ? "" : L("expo_how");
  const expo = c.expo ? `<b>${esc((lang === "zh" && c.expo.figure_zh) || c.expo.figure || "")}</b><br><span class="note-small">${esc((lang === "zh" && c.expo.publisher_zh) || c.expo.publisher || "")}${c.expo.date ? " · " + esc(fmtDate(c.expo.date)) : ""} · ${srcRow(c.expo.source_url)}</span>` : esc(L(c.gen_open ? "nat_open" : c.category === "native" ? natExpo(c) : "expo_none"));
  const coins = c.stage >= 2 && c.mig ? rfield(c.mig, { ...L("mig"), ...(c.mig_part ? { native: L("mig_part") } : c.gen_open ? { native: L("mig_open") } : {}) /* its start could not be read (Quantaureum, Cellframe): no "from the start" */, testnet: tnSay(c, L("mig").testnet) }) : "";
  if (c.expo) sigMore.splice(exposed ? sigMore.findIndex(([k]) => k === L("ask").exposed) + 1 : sigMore.length, 0, [L("k_expo"), expo, expoDef]);
  const talkNote = (c.x_talk || []).length ? `<div class="prog-x"><h3 class="xt-hh">${esc(L("xt_h"))}</h3>${xtalkHTML(c)}</div>` : "";
  const shut = closed ? `<div class="tl-nd"><h3>${esc(L("tl_closed"))}</h3><ul class="cl-list">${closed}</ul></div>` : "";
  const prog = timeline || talkNote || shut ? `<div class="progress-body${tl.length + nodate.length <= 2 ? " compact" : ""}">${timeline}${shut}${talkNote}</div>` : "", watch = watchList(c);
  const gone = [...(prog ? [] : ["d-prog"]), ...(watch ? [] : ["d-note"])]; /* 0.7.61: a block with nothing to say is not drawn; an address that names it opens the place where it stood */
  /* 0.7.61: a chain at stage 0 lists where we looked, by name; from stage 1 on, the places with nothing in them are in the data only */
  const lk = c.looked || [], looked = lk.length ? `<div class="pvs"><h3>${esc(L("lk_h"))}</h3><ul class="src">${lk.map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(T(x))}\u00a0↗</a>${x.arc ? `<span class="arc-c">${arcLink(x.arc)}</span>` : ""}</li>`).join("")}</ul></div>` : "";
  /* 0.7.28 (老板 12-21: "证据…不是所有人都会用到的…占据了很多画面"): the evidence is one closed row, "Evidence 7", that opens to a
     tight list; the † key stays in view, and only on a page that has a † mark */
  /* 0.7.60: the number is the sources there are. Claims not confirmed were in it: Mantle said 5 and had 3; those have a heading of their own inside */
  const evSec = () => { const xs = more(), evN = new Set([...srcs.map((x) => x.url), ...xs.map((x) => x.u), ...lk.map((x) => x.url)]).size /* 0.7.67: a place looked in that is a source too is one source */, evAny = evN || (c.unverified || []).length; return evAny ? `<section class="dsec" id="d-ev" aria-labelledby="d-ev-h"><details class="dsc ev-d"><summary><h2 id="d-ev-h">${esc(L("d_ev_h"))}</h2>${evN ? `<span class="ev-n">${esc(L("ev_n")(evN))}</span>` : ""}${ICON_CHEV}</summary><div class="ev-b">${looked}${srcList(xs)}${unv}<!--dgkey--></div></details></section>`
    : dsec("d-ev", L("d_ev_h"), `${unv}<!--dgkey-->`); };
  const dgKey = (h) => h.replace("<!--dgkey-->", () => "");
  const b = c.net;
  const eSrc = (x, k) => (x ? toFoot("base", L(k), x.src, x.src2) : "");
  /* 0.7.29: "Basics", closed on every screen, below the post-quantum part: the intro slot (shown only when the chain has one, with its sources), rank,
     consensus, issuance, burning (only where it exists), max supply, the network, and one plain line that the code is still maintained.
     No version numbers, commit counts or tokenomics paragraphs. */
  toFoot("base", L("intro_label"), ...(c.intro_sources || []));
  /* 0.7.63: what there is to say about the supply stands with the supply, not in a row called "Note"; "Recent work" (code with nothing to do with signatures, on 17 pages) and "Design" (the same words on 8) are gone */
  const capNote = `${c.econ && c.econ.note ? `<br>${esc(T(c.econ.note))}` : ""}${c.supply ? `<br>${esc(T(c.supply))}${dagger(c.supply.grade)}${toFoot("base", L("cap_label"), c.supply.source_url)}` : ""}`;
  const bg = `<div class="card dcard kvgrid">
    ${(c.intro && T(c.intro)) || c.formerly ? kv(L("intro_label"), `${cutP(esc([c.formerly && !(c.intro && T(c.intro).includes(c.formerly)) ? `${L("formerly")(c.formerly).replace(/^f/, "F")}${lang === "zh" ? "。" : "."}` : "", (c.intro && T(c.intro)) || ""].filter(Boolean).join(lang === "zh" ? "" : " ")))}${listNote(c, "disclosure")}`) : ""}
    ${kv(L("k_mcap"), c.rank ? `<span data-live>${esc(L("rank")(c.rank) + PAR("CoinGecko").trimEnd())} · ${upd("day", D.mcap_date, "span")}</span>` : "", DF.bg_rank)}
    ${c.econ ? (c.econ.cons.v === "unverified" ? "" : CONS_OFF.includes(c.econ.cons.v) ? kv(L("cons_label"), `${esc(consName(c) || evDef("consensus", c.econ.cons.v))}${eSrc(c.econ.cons, "cons_label")}`, "") : kv(L("cons_label"), `<b>${esc(evLab("consensus", c.econ.cons.v))}</b>${consName(c) ? ` · ${esc(consName(c))}` : ""}${eSrc(c.econ.cons, "cons_label")}`, evDef("consensus", c.econ.cons.v)))
      + (c.econ.issue.v === "unverified" ? "" : kv(L("issue_label"), `<b>${esc(evLab("issuance", c.econ.issue.v))}</b>${eSrc(c.econ.issue, "issue_label")}`, evDef("issuance", c.econ.issue.v)))
      + (c.econ.burn.v === "unverified" ? "" : kv(L("burn_label"), `${esc(L("burn_kv")[c.econ.burn.v] || evLab("burn", c.econ.burn.v))}${eSrc(c.econ.burn, "burn_label")}`, evDef("burn", c.econ.burn.v)))
      /* O3: max supply always has its row; "Not verified" when no source settles it. Other unverified rows stay hidden (G4) */
      + kv(L("cap_label"), c.econ.cap.v === "unverified" ? esc(L("cap_unver")) + capNote : `<span class="mono">${esc(capText(c))}</span>${eSrc(c.econ.cap, "cap_label")}${capNote}`, DF.cap)
      : (c.consensus ? kv(L("e_consensus"), esc(T(c.consensus))) : "") + kv(L("cap_label"), esc(L("cap_unver")) + capNote, DF.cap)}
    ${/* data-live: read by a machine every day; it moves without the page's content changing (scripts/page_dates.py) */ kv(L("d_net"), `<span class="kv-stack" data-live><span class="dot ${b.status}" style="margin-right:7px"></span>${statusTerm(b.status, c)} · ${upd("day", (b.q || (b.block && b.block.q) || D.checked).slice(0, 10), "span")}<br>${blockHTML(c)}</span>`, DF.th_net)}
</div>`;
  const talked = (c.x_talk || []).reduce((a, t) => (t.checked > a ? t.checked : a), "");
  const meta = [D.wpage ? pendBadge(c.stage) : badgeTerm(c.stage), newTag(c), `<span class="chk">${term(esc(L("an_chk")(fmtDate(D.ans.d))), L("checked_each")(fmtDate(c.reviewed), fmtDate(c.checked), fmtDate(D.mcap_date), talked && fmtDate(talked), c.econ && c.econ.checked && fmtDate(c.econ.checked)), L("e_reviewed"))}</span>`].filter(Boolean).join("");
  const box = nextBox(c);
  const toc = [["ha-plan", "st_toc"], ...(c.use ? [["ha-use", "us_h"]] : []), ["ha-sig", "st_sig"], ...(c.parts ? [["ha-parts", "pt_h"]] : []), ...(box ? [["ha-next", "st_nexth"]] : []), ...(prog ? [["d-prog", "d_prog_h"]] : []), ...(c.xc ? [["d-x", c.xc.q ? "xt_h_comm" : "xt_h_all"]] : []), ...(watch ? [["d-note", "nt_h"]] : []), ["d-ev", "d_ev_h"], ["d-bg", "d_bg_h"]];
  put("app", () => dgKey(`<div class="page">
    <div class="crumb"><a href="${href("")}#chains">← ${esc(L("d_back"))}</a></div>
    <header class="dhead"><h1>${chainIcon(c, 40)}<span class="dh-n">${esc(D.ans.q).replace(/（[^（）]{1,14}）/, '<span class="nb-w">$&</span>')/* Safari left the bracket alone at the end of the line */}</span></h1>
    <div class="meta">${meta}</div><div class="pg-share">${shareMenu({ id: "chain", label: L("sh_page"), url: `${D.site_url}chains/${c.id}/`, date: c.reviewed, embed: D.embed ? embedBody(c, D.embed, lang, true) + `<p class="note-small"><a href="${href("data/")}#embed">${esc(L("emb_more"))}\u00a0→</a></p>` : "", make: D.wpage ? "" : `k=chain&c=${c.id}`, ...(D.wpage ? { card: `${D.base}assets/og${lang === "zh" ? "-zh" : ""}.png` } : {}) })}${D.wpage ? "" : `<a class="btn cmp-b" href="${href("compare/")}?c=${c.id}">${ICON_CMP}${esc(L("cmp_with"))}</a>`}</div></header>
    ${D.wpage ? watchNote(c) : ""}
    ${tocNav(toc.map(([id, k]) => [id, L(k)]))}
    ${"" /* 0.7.30 (P217): this card and everything above the progress list are the same slots, in the same order, on every chain page; a fact only one coin has goes into the slot it belongs to, never into a line, label or block of its own (tests/test_chain_slots.py) */}
    <section class="card answer s${c.stage}" aria-label="${esc(L("st_toc"))}">
      ${stepsCard(c)}
      ${usBox(c)}
      ${signsBox(c, sigMore, coins)}
      ${partsBox(c)}
      ${box}
      <div class="wy-foot"><a href="${href("method/")}">${esc(L("st_how"))}\u00a0→</a> <a href="${fixURL(c)}" target="_blank" rel="noopener">${esc(L("appeal"))}\u00a0↗</a></div>
</section>
    ${c.stale_days > 90 ? `<p class="stale" role="note">${esc(L("stale")(c.reviewed, c.stale_days))}</p>` : ""}
    <div class="dmain">${gone.map((id) => `<span class="was" id="${id}"></span>`).join("")}
      ${!prog ? "" : dsec("d-prog", L("d_prog_h"), prog, "", kinds.length ? info(kinds.join("\n") + "\n" + L("tk").c, L("d_prog_h")) : "")}
      ${communityBlock(c)}
      ${watch ? dsec("d-note", L("nt_h"), watch) : ""}
      <div class="folds">
      ${evSec()}
      ${foldSec("d-bg", L("d_bg_h"), (bg.match(/class="kv"/g) || []).length, bg, "", true)}
      </div>
    </div>${chainNav()}</div>`));
  if (!PRE) {
    /* 0.7.8 §五.1: "Show N more" and "Show N earlier" keep the lists open in the address (#v?o=0,2) and leave no history entry (quiet) */
    const folds = () => [...document.querySelectorAll("#app [data-fold]")];
    const openIx = () => folds().map((b, i) => b.getAttribute("aria-expanded") === "true" ? i : -1).filter((i) => i >= 0).join(",");
    initCopy(); initFlash(); initTeam(); initFoldPh(); { const t = HASH() && document.getElementById(decHash(HASH().slice(1))); if (openFold(t)) t.scrollIntoView(); } document.getElementById("app").addEventListener("click", (e) => { const fd = e.target.closest("[data-fold]"); if (fd) { foldList(fd); VSTEP.set("o", openIx(), "", e, true); } });
    VSTEP.bind("o", "", (v) => { const on = v ? v.split(",") : []; folds().forEach((b, i) => { if ((b.getAttribute("aria-expanded") === "true") !== on.includes(String(i))) b.click(); }); });
  }
}

/* the foot of a chain page: the chains before and after it in the table (biggest first) and a few related ones, as small links */
function chainNav() {
  const N = D.nav; if (!N) return "";
  const chip = (c) => `<a class="cn-c" href="${chainURL(c.id)}">${chainIcon(c, 16)}<span>${esc(name(c))}</span></a>`;
  const step = (c, k, arrow) => c ? `<a class="cn-s ${k}" href="${chainURL(c.id)}" rel="${k}"><span class="note-small">${esc(L(k === "prev" ? "cn_prev" : "cn_next"))}</span><b>${arrow === "l" ? "← " : ""}${chainIcon(c, 18)} ${esc(name(c))}${arrow === "r" ? "\u00a0→" : ""}</b></a>` : "<span></span>";
  return `<nav class="cnav" aria-label="${esc(L("cn_label"))}"><div class="cn-st">${step(N.prev, "prev", "l")}${step(N.next, "next", "r")}</div>${N.rel.length ? `<div class="cn-rel"><span class="note-small">${esc(L("cn_rel"))}</span>${N.rel.filter((c) => ![N.prev, N.next].some((x) => x && x.id === c.id)).map(chip).join("") /* not the two just above once more */}</div>` : ""}${ansMore()}</nav>`;
}
/* a chain's scheme names, each linking to the scheme's card on the designers page */
const DZ_OF = { fips204: ["crystals-dilithium", "ML-DSA", /ML-DSA|Dilithium/], falcon: ["falcon", "Falcon", /FALCON|Falcon|FN-DSA/], fips205: ["sphincs-plus", "SLH-DSA", /SLH-DSA|SPHINCS\+/] };
/* 0.7.63: from the schemes of the signature table itself. The labels named ML-DSA on QRL (it signs with XMSS) and left Falcon out on the XRP Ledger */
const designerLinks = (c) => { if (!(D.extra && D.extra.designers)) return "";
  const has = (c.sig_sets || []).map((r) => r.scheme).join(" "), ls = Object.values(DZ_OF).filter(([, n, w]) => w.test(has));
  return ls.length ? `<span class="dz-lk">${ls.map(([id, n]) => `<a href="${href("designers/")}#a-${id}" translate="no">${esc(n)}</a>`).join(lang === "zh" ? "、" : ", ")}</span>` : ""; };
/* the X block on a chain page: shown only when there is something; no data means no block, never "nobody said anything" */
/* a list that shows its first few items: the button opens the rest and folds them again, keeping the button in place */
function foldList(fd) {
  const open = fd.getAttribute("aria-expanded") !== "true", y = fd.getBoundingClientRect().top;
  fd.closest("ul, ol, .sigs").querySelectorAll("[data-x]").forEach((li) => { li.hidden = !open; });
  fd.setAttribute("aria-expanded", String(open));
  fd.textContent = open ? L("list_less") : L(fd.dataset.more || "list_more")(+fd.dataset.n);
  if (!open) window.scrollBy(0, fd.getBoundingClientRect().top - y);
}
/* 0.7.60: what a "Show more" button opens stands where the button was, wherever the browser leaves the page: a browser that keeps the pressed button
   still (Safari of iOS 27 in X) let the new rows grow above the screen, and nothing seemed to happen. One place for every such button: the first
   thing that was not on the page before is put at the button's height, again until it has stood there for four frames (the browser moves the page after the script), or
   until the reader touches the page. Closing keeps the button in place (foldList). A press by the script (Back, an opened link) moves nothing */
const MORE_B = "[data-fold], [data-wf], [data-run], [data-rel], #showall button, #st-more, #xmore";
if (!PRE) {
  let at = null;
  const items = (b) => (b.closest(".sigs, ul, ol") || document.getElementById("app")).querySelectorAll("li, tr, .upd-day");
  const key = (e) => (e.matches("tr") && (e.dataset.id || e.textContent)) || e; /* the home table draws its rows anew, and the heads of its groups: those counted as new, and the page went to the top of the list */
  const shown = (b) => [...items(b)].filter((e) => e.getClientRects().length && !e.contains(b));
  document.addEventListener("click", (e) => { const b = e.isTrusted && e.target.closest("#app :is(" + MORE_B + ")");
    at = b && b.getAttribute("aria-expanded") !== "true" ? { b, y: b.getBoundingClientRect().top, was: new Set(shown(b).map(key)) } : null; }, true);
  window.addEventListener("click", () => {
    if (!at) return;
    const { b, y, was } = at, first = shown(b).find((e) => !was.has(key(e))); at = null;
    if (!first) return;
    let n = 0, ok = 0, off = false;
    const IN = ["wheel", "touchstart", "keydown", "pointerdown"], stop = () => { off = true; IN.forEach((k) => window.removeEventListener(k, stop, true)); };
    IN.forEach((k) => window.addEventListener(k, stop, { capture: true, passive: true }));
    const put = () => { if (off) return; const d = first.getBoundingClientRect().top - y; if (Math.abs(d) > 32) { window.scrollBy({ top: d, behavior: "instant" }); ok = 0; } else ok++; /* less is the space around the button */
      if (ok < 4 && n++ < 12) requestAnimationFrame(put); else stop(); };
    put();
  });
}
const XMAX = 3; // posts on X shown per chain before "Show N more"
const xItem = (t, who, o = {}) => `<li><span class="when mono">${esc(fmtDate(t.date))}</span><div class="xb"><div class="xh">${who || ""}<b>${esc(t.who)}</b>${t.role && L("x_role")[t.role] ? `<span class="xrole">${esc(L("x_role")[t.role])}</span>` : ""}${o.rel === false || (t.role === "official" && /official|官方/i.test(T(t.relation) || "")) ? "" : `<span class="xr">${esc(PAR(T(t.relation)).trim())}</span>`}<span class="ttag">${esc(L("xt_type")[t.type])}</span></div><p>${esc(T(t.bare || t.summary))}</p><span class="note-small nt-in"><a href="${esc(t.url)}" target="_blank" rel="noopener">${esc(L("xt_post"))}\u00a0↗</a></span></div></li>`;
/* one list of posts says each thing once: a person's role is written on the first of their posts in a row, not again. The day the posts were opened is behind
   the page's "checked" day (checked_each) and in the data; it stood under every post (0.7.61) */
const xList = (ts) => ts.map((t, i) => xItem(t, "", { rel: !(i > 0 && ts[i - 1].who === t.who && ts[i - 1].chain === t.chain && T(ts[i - 1].relation) === T(t.relation)) }));
/* the watchlist (scripts/listing.py): chains pending listing, below the table, never in it. Nothing is drawn when the list is empty. */
/* the test of days may carry the day it is reached; that says only when the count ends, never that the project will be listed then */
/* 0.7.30: nothing about the 90 days depends on the day it is read: what is missing is our check, and the date is the first day it can be made */
const WCR = (c) => { const p = (c.listing.missing || []).map((k) => L("wl_crit")[k] + (k === "mainnet_90d" && c.listing.eligible_on ? L("wl_eta")(fmtDate(c.listing.eligible_on)) : "")); return lang === "zh" ? p.join("；") : p.map((x, i) => i ? x[0].toLowerCase() + x.slice(1) : x).join("; "); };
const wTag = () => `<span class="wtag">${esc(L("wl_tag"))}</span>`;
/* one row a chain, its three tests side by side (0.7.31, P207; worked out in scripts/listing.py, gates()). How many of the 90 days have passed is
   counted on the reader's day; the day they are complete is a date, not a promise: it is still checked. A phone shows each row as a card, with
   the test's name in front of its answer */
const WL_SHOW = [11, 4]; /* rows shown before "Show more": wide screen, phone (style.css .watchbox) */
const w90 = (d) => { const n = Math.max(0, Math.min(90, 90 - Math.round((Date.parse(d) - (PRE ? Date.parse(D.checked) : Date.parse(new Date().toISOString().slice(0, 10)))) / 864e5)));
  return `<span class="w-bar" aria-hidden="true"><i style="width:${(n / 0.9).toFixed(1)}%"></i></span><span class="w-d">${esc(L("wl_n")(n, n < 90 ? fmtDate(d) : ""))}</span>`; };
const watchHTML = () => { const W = isDefault() ? (D.watch || []) : watchRows(); if (!W.length) return "";
  const yes = `<span class="w-ok" aria-hidden="true">✓</span><span class="sr">${esc(L("wl_yes"))}</span>`, no = (k) => `<span class="w-no">${esc(L(k))}</span>`, lab = (k, c) => `<span class="w-l">${esc(L(k))}${c ? CO() : " "}</span>`, cols = L("wl_cols");
  const row = (c) => { const g = c.listing; return `<tr class="watch-i"><th scope="row" class="watch-n"><a href="${chainURL(c.id)}">${chainIcon(c, 20)}<b>${esc(name(c))}</b></a></th><td>${lab("wl_code", !g.code)}${g.code ? yes : no("wl_nocode")}</td><td${g.main === "no" ? "" : " data-live"}>${g.main === "no" ? no("wl_nomain") : lab("wl_main", g.main !== "yes") + (g.main === "yes" ? yes : no("st_stalled"))}</td><td data-live class="w-90 is-${g.days}"${g.days === "count" ? ` data-d90="${g.on}"` : ""}>${g.days === "count" ? w90(g.on) : g.days === "met" ? `<span class="w-ok" aria-hidden="true">✓</span> ${esc(L("wl_met"))}` : g.days === "check" ? lab("wl_90", 1) + no("wl_check") : no("wl_wait")}</td></tr>`; };
  const more = WL_SHOW.map((n, i) => (W.length > n ? `<span class="w-m${i}">${esc(L("wl_more")(W.length - n))}</span>` : "")).join("");
  return `<details class="watchbox dsc" id="watchlist"${isDefault() ? "" : " open"}><summary class="watch-h"><h3>${esc(L("wl_h"))}</h3><span class="count h-n mono">${W.length}</span>${ICON_CHEV}</summary><p class="note-small">${esc(L("wl_p")(W.length, D.chains.length))}</p><div class="note-small"><a href="${href("listing/")}">${esc(L("wl_rules2"))}</a></div><table class="watch-t"><caption class="sr">${esc(L("wl_h"))}</caption><thead><tr>${cols.map((x) => `<th scope="col">${esc(x)}</th>`).join("")}</tr></thead><tbody>${W.map(row).join("")}</tbody></table>${more ? `<div class="watch-more${W.length > WL_SHOW[0] ? "" : " ph"}"><button type="button" class="link-btn" data-wf aria-expanded="false">${more}<span class="w-less">${esc(L("list_less"))}</span></button></div>` : ""}</details>`; };
/* open or close the rest of the pending list; closing keeps the button where the reader pressed it */
function foldWatch(b) {
  const y = b.getBoundingClientRect().top, open = b.closest(".watchbox").classList.toggle("open");
  b.setAttribute("aria-expanded", String(open));
  if (!open) window.scrollBy(0, b.getBoundingClientRect().top - y);
}
/* 0.7.39: the stage of a chain pending listing is grey and says so: the green "5 Mainnet default" of a listed chain read as our finding */
const pendBadge = (s) => `<span class="badge pend">${esc(L("wl_tag"))} · ${s} ${esc(stageName(s))}</span>`;
/* a chain pending listing: the notice at the top of its page */
const watchNote = (c) => { const L0 = c.listing; const th = (k) => `<th scope="row">${esc(L(k))}</th>`; return `<section class="card wnote" role="note" id="watch-note"><table class="watch-t wnote-t"><caption class="sr">${esc(L("wc_h"))}</caption><tbody><tr>${th("wc_status")}<td><b>${esc(L("wc_h"))}</b> · ${esc(L("wc_p")(dayShort(L0.since)))}</td></tr><tr>${th("stage_word")}<td>${esc(L("wc_prov"))}</td></tr><tr>${th("wc_tot")}<td>${esc(L("wc_no"))}</td></tr><tr>${th("wc_miss")}<td>${esc(WCR(c))}${lang === "zh" ? "。" : "."}</td></tr><tr>${th("wc_found")}<td>${esc(T(L0.note))}</td></tr><tr>${th("wc_rules")}<td>${esc(L("wc_not"))}${lang === "zh" ? "" : " "}<a href="${href("listing/")}">${esc(L("wc_rules"))}\u00a0→</a></td></tr></tbody></table></section>`; };
const isNew = (c) => !!c.listed && Date.parse(D.asof) - Date.parse(c.listed) <= 14 * 864e5; /* first listed in the last 14 days */
const newTag = (c) => isNew(c) ? `<span class="newb" title="${esc(L("new_t")(fmtDate(c.listed)))}">${esc(L("new_b"))}</span>` : "";
/* 0.7.60: posts about the chain and quantum, a bar a day (the last 7 days bright), with three numbers: how many this week, its place among the chains with a full week, and the share of
   the chain's own posts, beside the middle chain's. Against last week only when both weeks are whole. Under 5 posts there is a sentence and no chart */
const XC_FEW = 5;
function zhPad(n) { return `${/^[A-Za-z0-9]/.test(n) ? " " : ""}${n}${/[A-Za-z0-9)]$/.test(n) ? " " : ""}`; } /* a Latin name inside a Chinese sentence has a space on each side */
/* 0.7.64: the reader picks how far back the bars go. A range longer than what is on file is not offered; a day that was not counted is a gap, not a 0. Over four months a bar is a week */
let xcPick = null;
const XC_R = [7, 30, 90], xcRanges = (n) => [...XC_R.filter((k) => k < n), 0], xcOf = (n) => { const rs = xcRanges(n), p = xcPick; return p != null && rs.includes(p) ? p : n > 30 ? 30 : 0; };
function xcFig(o) {
  const zh = lang === "zh", md = (d) => (zh ? d.slice(5) : fmtDate(d).replace(/ \d{4}$/, "")), at = (i) => new Date(Date.parse(o.f) + i * 864e5).toISOString().slice(0, 10), N = o.b.length, k = xcOf(N), from = k ? N - k : 0;
  let B = o.b.slice(from).map((v, i) => ({ v, a: at(from + i), z: at(from + i) })); const sum = B.reduce((s, x) => s + (x.v || 0), 0), wk = B.length > 120;
  if (wk) { const W = []; for (let i = B.length; i > 0; i -= 7) { const g = B.slice(Math.max(0, i - 7), i), h = g.filter((x) => x.v != null); W.unshift({ v: h.length ? h.reduce((s, x) => s + x.v, 0) : null, a: g[0].a, z: g[g.length - 1].a }); } B = W; }
  const W = 640, H = 150, gap = B.length > 60 ? 2 : B.length > 16 ? 4 : 8, bw = Math.min(56, (W - gap * (B.length - 1)) / B.length), w = bw * B.length + gap * (B.length - 1), mx = Math.max(1, ...B.map((x) => x.v || 0)), mi = B.map((x) => x.v).lastIndexOf(mx);
  const bars = B.map((x, i) => { const h = x.v ? Math.max(3, x.v / mx * (H - 26)) : 0, X = i * (bw + gap), t = `${wk ? `${fmtDate(x.a)} – ${fmtDate(x.z)}` : fmtDate(x.a)}${CO()}${x.v == null ? L("xc_gap") : L("xc_bar")(N0(x.v))}`;
    return `<g data-tip="${esc(t)}"><rect x="${X.toFixed(1)}" y="0" width="${bw.toFixed(1)}" height="${H}" fill="transparent"/>${h ? `<rect class="xcbar" x="${X.toFixed(1)}" y="${(H - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="${Math.min(3, bw / 3).toFixed(1)}"/>` : ""}</g>`; }).join("");
  const md1 = (o.m || []).filter((d) => d > at(from)), mk = md1.map((d) => B.findIndex((x) => x.z >= d)).filter((i) => i > 0);
  const rs = xcRanges(N), pick = rs.length > 1 ? `<div class="seg xc-r" role="group" aria-label="${esc(L("xc_rng"))}">${rs.map((r) => `<button type="button" data-xcr="${r}" aria-pressed="${r === k}">${esc(L("xc_rn")(r, md(o.f)))}</button>`).join("")}</div>` : "";
  return `<div class="xc-g">${pick}<p class="xc-s" aria-live="polite">${esc(L("xc_sum")(N0(sum), md(at(from)), md(at(N - 1))))}</p><p class="note-small xc-from">${esc(L("xc_from")(dayShort(o.f)))}</p></div><figure class="xc-f" style="max-width:${Math.round(w)}px">${mi < 0 ? "" : `<div class="xc-top" aria-hidden="true"><span style="left:${Math.min(94, Math.max(6, (mi * (bw + gap) + bw / 2) / w * 100)).toFixed(1)}%">${esc(N0(mx))}</span></div>`}<svg viewBox="0 0 ${w.toFixed(1)} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(L("xc_alt")(o.n, fmtDate(at(from)), fmtDate(at(N - 1)), N0(mi < 0 ? 0 : mx), fmtDate(mi < 0 ? at(N - 1) : B[mi].a)))}">${bars}${mk.map((i) => `<line class="mf-l" x1="${(i * (bw + gap) - gap / 2).toFixed(1)}" x2="${(i * (bw + gap) - gap / 2).toFixed(1)}" y1="0" y2="${H}"/>`).join("")}</svg><div class="xc-ax" aria-hidden="true"><span>${esc(md(at(from)))}</span><span>${esc(wk ? L("xc_wk") : L("xc_day")())}</span><span>${esc(md(at(N - 1)))}</span></div>${md1.map((d) => `<p class="ev-l">${esc(L("ev_new")(dayShort(d)))}</p>`).join("")}</figure>`;
}
/* the range is in the address (?xd=7), so a sent link opens the same picture */
function initXc() {
  const u = new URLSearchParams(location.search).get("xd"); if (u != null && /^\d{1,2}$/.test(u)) xcPick = +u;
  const draw = (g) => { let o; try { o = JSON.parse(g.dataset.xg); } catch { return; } setHTML(g, xcFig(o)); };
  if (xcPick != null) document.querySelectorAll("[data-xg]").forEach(draw);
  document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("[data-xcr]"); if (!b) return; const g = b.closest("[data-xg]"); xcPick = +b.dataset.xcr; draw(g); const n = g.querySelector(`[data-xcr="${xcPick}"]`); if (n) n.focus({ preventScroll: true });
    const p = new URLSearchParams(location.search); p.set("xd", String(xcPick)); setURL(`${location.pathname}?${p}${location.hash}`); });
}
function communityBlock(c, own) {
  const x = c.xc, q = x && x.q; if (!x) return "";
  const zh = lang === "zh", md = (d) => (zh ? d.slice(5) : fmtDate(d).replace(/ \d{4}$/, "")), how = info(L("xc_note")(fmtDate(x.end)), L("xc_how")), span = (k) => [md(new Date(Date.parse(x.end) - (k - 1) * 864e5).toISOString().slice(0, 10)), md(x.end)], all = L("xc_all")(N0(x.n)), up = upd("twice", x.end);
  const head = `<h2 id="d-x-h">${esc(own ? L(q ? "xc_of" : "xc_ofa")(name(c)) : L(q ? "xt_h_comm" : "xt_h_all"))}${how}</h2>`, wrap = (b) => `<section class="dsec xcb" id="d-x" aria-labelledby="d-x-h">${head}${b}</section>`;
  if (!q) return wrap(`<p class="xc-few">${esc(all)}</p>${up}`); /* its own name is a quantum word (QuantumCoin): no second count */
  if (q.n < XC_FEW) return wrap(`<p class="xc-few">${esc(L("xc_few")(N0(x.n), N0(q.n)))}</p>${up}`);
  const ch = q.pct != null ? `${q.dir === "up" ? "↑" : "↓"} ${q.pct}% ${L("xc_vs")}` : q.prev != null ? L("xc_prev")(N0(q.prev)) : "";
  const k = (n, t) => `<div><b>${esc(n)}</b><span>${esc(t)}</span></div>`;
  const nums = k(N0(q.n), L("xc_k_n")(...span(q.days)) + (ch ? ` · ${ch}` : "")) + (q.rank ? k(L("xc_rank")(q.rank), L("xc_k_r")(q.of)) : "") + (q.share != null ? k(`${q.share < 10 ? q.share : Math.round(q.share)}%`, L("xc_k_s")(q.mid)) : "");
  const chart = `<div data-xg="${esc(JSON.stringify({ n: name(c), b: q.bars, f: q.first, m: q.method_from }))}">${xcFig({ n: name(c), b: q.bars, f: q.first, m: q.method_from })}</div>`;
  return wrap(`<div class="xc-k">${nums}</div><p class="note-small xc-n7">${esc(all)} · ${upd("twice", x.end, "span")}</p>${chart}`);
}
function xtalkHTML(c) {
  const talk = c.x_talk || [];
  /* 0.7.3 O9: the 7-day count of community posts on X, where we have one (counted only; no post is read or listed) */
  const xc = "";
  if (!talk.length) return `<section class="xtalk xnone" aria-labelledby="xt-h"><h3 id="xt-h" class="sr">${esc(L("xt_h"))}</h3><p>${esc(L("xt_empty"))}</p>${xc}</section>`;
  const xl = xList(talk);
  const more = talk.length > XMAX ? `<li class="more-n"><button type="button" class="link-btn" data-fold aria-expanded="false" data-n="${talk.length - XMAX}">${esc(L("list_more")(talk.length - XMAX))}</button></li>` : "";
  return `<section class="xtalk" aria-labelledby="xt-h"><h3 id="xt-h" class="sr">${esc(L("xt_h"))}</h3><p class="xt-tag"><span class="chip">${esc(L("xt_tag"))}</span>${info(L("xt_note"), L("xt_tag"))}</p><ol class="xl">${xl.map((h, i) => (i < XMAX ? h : h.replace(/^<li/, "<li hidden data-x"))).join("")}${more}</ol></section>`;
}

/* A filter with many options (more than PICK_MAX) is a field with a search box and a list, not a row of chips: a button showing the
   choice, and on press a list with a search box on top (the WAI-ARIA 1.2 combobox with a listbox popup: focus stays in the box, the
   highlighted option is aria-activedescendant). opts: [value, text, count, words searched]. Without script the page holds a plain
   list of links (urlOf) in a <details>. An option may also carry a sixth value, the chain it is (its mark goes before its name). Typing narrows by any of the words (name, ticker, other spellings, a month in each form). */
const PICK_MAX = 15;
const pickWords = (a) => a.filter(Boolean).map((w) => PQSearch.norm(String(w))).join(" ");
function pickHTML(k, lab, allLab, all, opts, urlOf) {
  const id = "pk-" + k;
  /* the list of links shows until script has made the field work (data-app="ready"); the field is hidden until then */
  const nj = `<div class="frow pk-nj" role="group" aria-label="${esc(lab)}"><span class="lab">${esc(lab)}</span><details class="dsc"><summary>${esc(allLab)}<span class="n">${all}</span>${ICON_CHEV}</summary><ul>${opts.map(([v, t, n, w, nice, c]) => `<li data-v="${esc(v)}" data-h="${esc(w)}"${nice ? ` data-t="${esc(nice)}"` : ""}><a href="${esc(urlOf(v))}">${c ? chainLab(c) : esc(t)}</a><span class="n">${n}</span></li>`).join("")}</ul></details></div>`;
  return nj + `<div class="frow fpick" role="group" aria-label="${esc(lab)}" data-pk="${k}"><span class="lab" id="${id}-l">${esc(lab)}</span>
    <div class="pk-w"><button type="button" class="pk-b" id="${id}-b" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="${id}-l ${id}-v"><span class="pk-v" id="${id}-v" data-all="${esc(allLab)}">${esc(allLab)}</span>${ICON_CHEV}</button><button type="button" class="pk-x" aria-label="${esc(L("pk_clear")(lab))}" hidden><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>
    <div class="pk-p" hidden><input type="text" class="pk-s" role="combobox" aria-expanded="true" aria-controls="${id}-o" aria-autocomplete="list" aria-label="${esc(lab)}" placeholder="${esc(L("pk_ph"))}" enterkeyhint="done" ${RAW}>
    <ul class="pk-o" id="${id}-o" role="listbox" aria-label="${esc(lab)}" data-all="${all}"></ul>
    <p class="pk-none" role="status" hidden></p><span class="pk-sr sr" role="status" aria-live="polite"></span></div></div></div>`;
}
/* wires one picker; onPick(value) is told a choice (after the list has closed); the returned set(value) shows a choice made elsewhere (the address) */
function pickInit(root, onPick) {
  const b = root.querySelector(".pk-b"), x = root.querySelector(".pk-x"), p = root.querySelector(".pk-p"), inp = root.querySelector(".pk-s"), ul = root.querySelector(".pk-o"),
    none = root.querySelector(".pk-none"), sr = root.querySelector(".pk-sr"), v = root.querySelector(".pk-v");
  /* the options are made from the list of links the page holds for a browser without script (the field's name and counts are said once in the page's text) */
  const k = root.dataset.pk, id = "pk-" + k, row = (i, val, h, t, n) => `<li role="option" id="${id}-${i}" data-${k}="${esc(val)}" data-h="${esc(h)}" aria-selected="false">${k === "xc" && val ? chainIcon(chainById(val), 16) : ""}<span class="pk-t">${esc(t)}</span><span class="n">${esc(n)}</span></li>`;
  ul.innerHTML = row(0, "", "", v.dataset.all, ul.dataset.all) + [...root.previousElementSibling.querySelectorAll("li[data-v]")].map((li, i) => row(i + 1, li.dataset.v, li.dataset.h, li.dataset.t || li.querySelector("a").textContent, li.querySelector(".n").textContent)).join(""); /* html-ok: the field's own options, no page text beyond what the page already holds */
  ul.firstElementChild.setAttribute("aria-selected", "true");
  const os = [...ul.children], cs = k === "xc" ? os.filter((o) => o.dataset.xc).map((o) => ({ id: o.dataset.xc, name: o.querySelector(".pk-t").textContent, aliases: o.dataset.h.split(" ") })) : null;
  let cur = "";
  const vis = () => [...ul.children].filter((o) => !o.hidden);
  /* the site's one picker (menuNav, menuFind): the same keys and search as every other list the site opens */
  const nav = menuNav({ opts: vis, all: () => os, field: () => inp, find: () => true, pick: (o) => choose(o), close: (r) => close(r) }), mark = nav.mark;
  const narrow = () => { const { n, sure } = menuFind(os, inp.value, none, (o) => o.dataset.h + " " + PQSearch.norm(o.querySelector(".pk-t").textContent), k === "xc" ? (o) => o.dataset.xc : null, cs);
    sr.textContent = n ? L("pk_n")(n) : "";
    mark(sure ? 0 : null); };
  const isOpen = () => !p.hidden;
  /* the list stays inside the page: near the right edge it moves left (0.7.34: opening it slid the whole page sideways) */
  const show = () => { p.hidden = false; b.setAttribute("aria-expanded", "true"); PK.at = () => { fit(); p.scrollIntoView({ block: "nearest" }); }; fit(); };
  const fit = () => { p.style.left = ""; if (getComputedStyle(p).position === "absolute") { const over = p.getBoundingClientRect().right - document.documentElement.clientWidth + 12; if (over > 0) p.style.left = -over + "px"; } };
  const hide = () => { p.hidden = true; b.setAttribute("aria-expanded", "false"); inp.value = ""; os.forEach((o) => { o.hidden = false; }); none.hidden = true; if (k === "xc") os.forEach((o) => ul.appendChild(o)); };
  const open = () => { if (isOpen()) return; if (PK.skip) { setTimeout(open, 80); return; } show(); PK.open(() => hide()); narrow();
    const sel = os.findIndex((o) => o.dataset[Object.keys(o.dataset).find((d) => d !== "h")] === cur); mark(Math.max(0, sel)); inp.focus({ preventScroll: true }); p.scrollIntoView({ block: "nearest" }); };
  const close = (refocus, then) => { if (!isOpen()) { if (then) then(); return; } PK.shut(() => { if (refocus) b.focus({ preventScroll: true }); if (then) then(); }); };
  const set = (val) => { cur = val || ""; let lab = v.dataset.all;
    os.forEach((o) => { const on = (o.dataset[Object.keys(o.dataset).find((d) => d !== "h")] || "") === cur; o.setAttribute("aria-selected", String(on)); if (on) lab = o.querySelector(".pk-t").textContent; });
    v.textContent = lab; x.hidden = !cur; root.classList.toggle("on", !!cur); };
  const choose = (o) => { const val = o.dataset[Object.keys(o.dataset).find((d) => d !== "h")] || ""; if (o.getAttribute("aria-disabled") === "true") return; close(true, () => { set(val); onPick(val); }); };
  b.addEventListener("click", () => (isOpen() ? close(true) : open()));
  b.addEventListener("keydown", (e) => { if (["ArrowDown", "ArrowUp"].includes(e.key)) { e.preventDefault(); open(); } });
  x.addEventListener("click", () => { set(""); onPick(""); b.focus({ preventScroll: true }); });
  ul.addEventListener("click", (e) => { const o = e.target.closest("[role=option]"); if (o) choose(o); });
  ul.addEventListener("mousedown", (e) => e.preventDefault()); /* the box keeps focus while an option is pressed */
  inp.addEventListener("input", narrow);
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") e.preventDefault(); nav.key(e); });
  document.addEventListener("pointerdown", (e) => { if (isOpen() && !root.contains(e.target)) close(false); });
  return { set, close, counts(fn) { os.forEach((o) => { const k = Object.keys(o.dataset).find((d) => d !== "h"), n = fn(o.dataset[k]); o.querySelector(".n").textContent = n; o.setAttribute("aria-disabled", String(!n && o.dataset[k] !== cur)); o.classList.toggle("dim", !n && o.dataset[k] !== cur); }); } };
}

/* ---------- Updates (0.7.31, P216): what happened and what the projects say on X ---------- */
const ICON_X = `<svg class="ic-x" width="11" height="11" viewBox="0 0 24 24" role="img" aria-label="X"><path d="M18.2 2.2h3.3l-7.2 8.3 8.5 11.3h-6.7l-5.2-6.8-6 6.8H1.6l7.7-8.8L1.1 2.2H8l4.7 6.2zm-1.2 17.6h1.9L7.1 4.1h-2z" fill="currentColor"/></svg>`;
/* the chain's name taken off the front of a sentence that sits beside it ("Sui mainnet turned on …" → "Mainnet turned on …"), unless what is left would not stand alone or the name was part of a longer one (Stacks Labs) */
const offName = (t, c) => { if (!c) return t;
  const nm = [name(c), c.name].find((n) => n && t.startsWith(n)); if (!nm) return t;
  const rest = t.slice(nm.length);
  if (lang === "zh") return /^\s*[的称和与及、，：（(A-Za-z0-9]/.test(rest) ? t : rest.trim();
  const r = rest.replace(/^['’]s(?= )/, ""); return /^ (?!and |says |said |of |or |[A-Z])/.test(r) ? r.charAt(1).toUpperCase() + r.slice(2) : t; };
/* a day as a heading (22 December, 12 月 22 日) and as a short date in brackets (22 Dec, 12-22); the year only when it is not the data's own */
const dayHead = (d) => { if (d.length === 7) return L("um_nd")(ymLab(d)); /* known by its month alone */ const [y, m, n] = d.split("-").map(Number), yy = d.slice(0, 4) === D.checked.slice(0, 4) ? "" : y; return lang === "zh" ? `${yy ? yy + " 年 " : ""}${m} 月 ${n} 日` : `${n} ${MONTHS_EN[m - 1]}${yy ? " " + yy : ""}`; };
const dayShort = (d) => d.length === 10 && d.slice(0, 4) === D.checked.slice(0, 4) ? (lang === "zh" ? d.slice(5) : `${+d.slice(8)} ${MON[d.slice(5, 7) - 1]}`) : fmtDate(d);
/* 0.7.67: beside every number that changes, how often it is read and the day it is of; one of these forms on the whole site (tests/test_updated.py) */
const upText = (k, d) => k === "read" ? `${L("ev").read} ${fmtDate(d)}` : `${L("ev")[k]} · ${/^\d{4}-\d\d$/.test(d) ? (lang === "zh" ? `${+d.slice(5)} 月` : MON[d.slice(5) - 1]) : dayShort(d)}`;
/* no reading for three days (scripts/stale.py): the page says since when, in the place of how often */
const upOld = (k, d) => (D.late || {})[k] && d && Math.round((Date.parse(D.checked) - Date.parse(d)) / 864e5) >= D.late[k];
const upd = (k, d, tag = "p") => upOld(k, d) ? `<${tag} class="ev-l ev-old" data-up="${k}">${esc(L("ev_old")(dayShort(d)))}</${tag}>` : `<${tag} class="ev-l" data-up="${k}">${esc(upText(k, d))}</${tag}>`;
/* the entry before it on the same day is by the same person about the same chain: who they are is said once */
const again = (a, i) => i > 0 && !!a[i].x && !!a[i - 1].x && a[i - 1].who === a[i].who && a[i - 1].id === a[i].id;
/* the words of a piece of our own markup, to count or compare them; never put back into a page */
const bareText = (h) => h.split("<").map((x, i) => (i ? x.slice(x.indexOf(">") + 1) : x)).join("");
const noStop = (t) => t.replace(/[。.]\s*$/, "");
/* 0.7.39: "Proposal" beside "works on testnet" (BNB Chain, X Layer) needs the half sentence that says why (steps.contract_checks) */
const conNote = (c, cls = "upd-con") => c && c.cchk && c.stage === 2 ? `<span class="${cls}">${esc(L({ accounts: "upd_con_a", testnet: "upd_con_t" }[c.cchk] || "upd_con"))}</span>` : "";
/* one entry: the chain, what kind of entry it is, the sentence, its source; a post also carries the newest step on record of that chain and its stage now */
const updCard = (e, o = {}) => {
  const st = !e.id || o.st !== false; /* where the chain stands: once per chain per day (updSt) */
  const c = e.id && chainById(e.id), S = (e.id && (D.steps || {})[e.id]) || {}, off = e.role === "official", txt = e.x || !c ? e.t : offName(e.t, c); /* no space after Chinese punctuation: the gap before the link is the full stop's (.upd-e), so a link on a line of its own starts at the edge */
  const now = S.s == null || (o.mv && o.mv.to === S.s) ? "" : `<span class="upd-now"><span>${esc(L("upd_now"))}</span>${badge(S.s)}</span>`, con = conNote(S.c ? { stage: S.s, cchk: S.c } : c);
  const src = e.url ? `<a class="upd-src" href="${esc(e.url)}" target="_blank" rel="noopener">${esc(L(e.x ? "xt_post" : "source"))}\u00a0↗</a>` : "";
  return `<li class="upd ${e.x ? "upd-x" : "upd-p"}${o.cls || ""}"${e.k ? ` id="u-${esc(e.k)}"` : ""}${o.attrs || ""}>
    <div class="upd-h">${c ? chainLink(c, 30, ' class="upd-c"') : `<b class="upd-c"><span class="cic nic" style="--sz:30px" data-l="${e.ids.length}" aria-hidden="true"></span>${esc(L("lp_n")(e.ids.length))}</b>`}${e.x ? `<span class="upd-k">${o.posts ? "" : `${ICON_X} ${esc(L("upd_post"))} · `}${esc(L("x_role")[e.role] || L("x_role").community)}</span>` : ""}${o.mv ? `<span class="upd-k upd-mv"><span>${esc(L("upd_mv")(o.mv.from, o.mv.to))}</span></span>` : ""}${o.type ? `<span class="upd-k">${esc(o.type)}</span>` : ""}</div>
    ${e.x && !off ? `<p class="upd-w"><b>${esc(e.who)}</b>${e.rel && !o.again ? ` · ${esc(PAR(e.rel).trim().replace(/^[（(]|[）)]$/g, ""))}` : ""}</p>` : ""}
    <p class="upd-t">${src ? esc(txt).replace(/([。！？；])$|$/, (m, p) => p ? `<span class="upd-e">${p}</span>` : " ") : esc(txt)}${src}</p>${e.ids ? `<div class="upd-n">${chainList(e.ids.map(chainById).filter(Boolean), 16)}</div>` : ""}
    ${e.x && st ? `<div class="upd-ck">${S.t && !o.told ? `<b>${esc(L("upd_ck"))}</b><span>${esc(noStop(offName(S.t, c)))}${lang === "zh" ? `（${esc(dayShort(S.d))}）` : ` (${esc(dayShort(S.d))})`}</span>` : S.t ? "" : `<span>${esc(L("upd_none"))}</span>`}${now}</div>` : st ? now : ""}${st ? con : ""}</li>`;
};
/* what the entries of one day say about where a chain stands: on its first entry of the day alone, and without the step itself where that step is an entry of the same day */
const updSt = (es, i) => { const e = es[i], S = (e.id && (D.steps || {})[e.id]) || {}; return { st: es.findIndex((x) => x.id === e.id) === i, told: es.some((x) => !x.x && x.id === e.id && x.d === S.d) }; };
/* the three views of the stream: all of it, the progress alone (both on /changes/), the posts alone with their whole history and filters (/x/) */
const updTabs = (now) => `<nav class="upd-tabs" id="progress" aria-label="${esc(L("upd_tabs"))}">${[["", href("changes/"), "upd_all"], ["s", href("changes/") + "#stages", "upd_s"], ["p", href("changes/") + "#progress", "upd_prog"], ["x", href("x/"), "upd_x"]].map(([v, u, k]) => `<a href="${u}" data-v="${v}"${v === now ? ' aria-current="page"' : ""}>${esc(L(k))}</a>`).join("")}</nav>`;
/* cards under a heading per day. Before "Show all", the first ST_N entries of the chosen view are out: st-x marks what comes after that in
   the whole stream, st-xp in the progress alone (an entry, or a day none of whose entries is out), st-np a day with no progress in it. A day is
   cut where the count ends: one busy day (45 entries on 23 December 2026) made a phone page of 16,000 px. Without script every entry shows */
const ST_N = 12;
/* the stage change an entry brought, on one entry each: the one with the same source, else the chain's first on the day of the change */
const mvMap = (all) => { const MV = new Map(), P = all.filter((x) => !x.x); (D.stage90 || []).forEach((s) => { const of = P.filter((x) => x.id === s.id && !MV.has(x.k)), day = s.event ? of.filter((x) => x.d === s.event) : of, at = day.find((x) => s.url && x.url === s.url) || day.find((x) => x.d === (s.event || s.date)); /* 0.7.52: the entry of the day it happened, the day the box above counts by; the address alone led to a later entry of the same page (Injective: the plan of 4 December, tagged on the vote of 27 December) */ if (at) MV.set(at.k, s); }); return MV; };
let MV = null;
const mvOf = (e) => (MV = MV || mvMap(D.stream)).get(e.k);
/* the last seven days in the data's own calendar, newest first: what a reader comes to this page for */
const WK_N = 8;
function weekHTML() {
  const S9 = D.stage90 || [], lo = new Date(Date.parse(D.checked) - 7 * 864e5).toISOString().slice(0, 10), day = (s) => s.event || s.date, W = S9.filter((s) => s.event && day(s) > lo); /* 0.7.39: one kind of day in this box, the day it happened; a change whose source gives no day is in the table alone */
  if (!S9.length) return "";
  return `<section class="card week-c" aria-labelledby="wk-h" data-live><h2 id="wk-h">${esc(W.length ? L("wk_h")(new Set(W.map((s) => s.id)).size) : L("wk_0"))}</h2>${W.length > 5 ? `<p class="note-small wk-5">${esc(L("wk_5"))}</p>` : ""}${W.length ? `<ul>${W.slice(0, WK_N).map((s) => `<li><span class="wk-c">${chainLink(chainById(s.id), 24)}<span class="wk-d">${esc(dayShort(day(s)))}</span></span><span class="wk-s"><b class="mono">${s.from}</b><i aria-hidden="true">→</i>${badge(s.to)}</span></li>`).join("")}</ul>` : `<p class="note-small">${esc(L("wk_last")(fmtDate(day(S9[0]))))}</p>`}</section>`;
}
/* a month is long (434 entries in December 2026): its days as links on top, each with how much it holds */
const dayJumps = (rows) => { const n = new Map(); rows.forEach((e) => e.d.length === 10 && n.set(e.d, (n.get(e.d) || 0) + 1)); return n.size < 4 ? "" : `<nav class="day-j" aria-label="${esc(L("um_days"))}"><span class="day-jl">${esc(L("um_days"))}</span>${[...n].map(([d, k]) => `<a href="#d-${d}" aria-label="${esc(`${fmtDate(d)}, ${k}`)}">${+d.slice(8)}<small>${k}</small></a>`).join("")}</nav>`; };
function updDays(rows, ids) {
  const days = [...new Set(rows.map((e) => e.d))]; let n = 0, p = 0;
  return days.map((d) => { const es = rows.filter((e) => e.d === d), np = es.filter((e) => !e.x).length;
    const cls = [n >= ST_N && "st-x", p >= ST_N && "st-xp", !np && "st-np"].filter(Boolean).join(" ");
    /* an entry carries the cut its day does not: a day hidden from "All" still shows, in the progress view, only what is left of the twelve */
    const late = () => { const c = [n++ >= ST_N && "st-x", p >= ST_N && "st-xp"].filter((x) => x && !cls.split(" ").includes(x)).join(" "); return c ? " " + c : ""; };
    const li = es.map((e, i) => { const c = late(); if (!e.x) p++; return updCard(e, { ...updSt(es, i), again: again(es, i), mv: !e.x && mvOf(e), cls: c }); });
    return `<section class="upd-day${cls ? " " + cls : ""}"${ids ? ` id="d-${d}"` : ""}><h2 class="upd-d"><time datetime="${d}">${esc(dayHead(d))}</time></h2><ol class="upds">${li.join("")}</ol></section>`; }).join("");
}
const ymLab = (m) => L("x_month")(+m.slice(0, 4), +m.slice(5, 7));
/* the month pages: how the whole stream is reached without script, and by search engines */
const monthsNav = (now) => ((D.months || []).length ? `<nav class="st-months" aria-label="${esc(L("um_nav"))}"><span>${esc(L("um_nav"))}</span>${D.months.map(([m, n]) => `<a class="btn sm" href="${href(`changes/${m}/`)}"${m === now ? ' aria-current="page"' : ""}>${esc(ymLab(m))}<span class="n mono">${n}</span></a>`).join("")}</nav>` : "");
/* the month pages keep every month, this page the last 90 days: where they hold more, the button says since when */
const updMore = (n) => L("upd_more")(n, D.since && (D.months || []).some(([m]) => m < D.since.slice(0, 7)) ? fmtDate(D.since) : "");
function streamHTML() {
  const R = D.stream, [all, np] = D.stotal || [0, 0];
  if (!R.length) return `<p>${esc(L("lp_none"))}</p>`;
  return `<div class="stream" id="stream" data-v="">${updDays(R)}</div>
    <div class="st-f">${all > ST_N ? `<button type="button" class="btn st-more" id="st-more" aria-expanded="false" data-n="${all}" data-np="${np}">${esc(updMore(all))}</button>` : ""}${monthsNav()}<details class="dsc nt-in"><summary>${esc(L("upd_how"))}${ICON_CHEV}</summary><p class="note-small">${L("upd_note")(`<a href="${href("x/")}">${esc(L("upd_x"))}</a>`)}</p></details></div>`;
}
function initStream() {
  const st = document.getElementById("stream"), more = document.getElementById("st-more"), tabs = document.querySelectorAll(".upd-tabs a"); if (!st) return;
  const lab = () => { if (!more) return; const n = +(st.dataset.v ? more.dataset.np : more.dataset.n), open = st.classList.contains("all"); more.hidden = n <= ST_N; more.setAttribute("aria-expanded", String(open)); more.textContent = open ? L("show_less") : updMore(n); };
  const page = st.closest(".page"), hv = { "": "", s: "#stages", p: "#progress", x: "#posts" }, nav = page.querySelector(".upd-tabs");
  /* 0.7.67: the posts are a view of this page like the other three (the button led to another page, at its very top): the part of /x/ below its heading, asked for once, with its filters.
     If it does not come, the page of the posts itself opens */
  let posts = null; const px = document.createElement("div"); px.className = "x-v"; px.setAttribute("aria-live", "off"); if (nav) nav.after(px);
  const loadX = () => posts || (setHTML(px, `<p class="note-small">${esc(L("nw_wait"))}</p>`), posts = fetch(href("x/")).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }).then((t) => {
    const doc = new DOMParser().parseFromString(t, "text/html"), v = doc.querySelector(".x-v"), js = [...doc.scripts].map((x) => x.textContent.trim()).find((x) => x.startsWith("window.PQ={")), d = JSON.parse(js.slice(10).replace(/;$/, ""));
    D.xs = d.xs; D.xposts = d.xposts; D.xwords = d.xwords; px.replaceChildren(...[...v.childNodes].map((n) => document.importNode(n, true))); glossify(px); xView().wire("#posts");
    if (PLACE.pending && !acted) PLACE.restore(PLACE.pending); }).catch(() => { posts = null; if (st.dataset.v === "x") location.replace(href("x/") + (HASH() === "#posts" ? "" : HASH())); }));
  let acted = false; ["wheel", "touchstart", "keydown", "pointerdown"].forEach((k) => window.addEventListener(k, () => { acted = true; }, { once: true, capture: true, passive: true }));
  const show = () => { const h = HASH(), was = st.dataset.v; st.dataset.v = h === "#progress" ? "p" : h === "#stages" ? "s" : nav && /^#(posts$|x\?|[mx]-\d)/.test(h) ? "x" : ""; page.dataset.v = st.dataset.v; if (st.dataset.v === "x") loadX(); if (was !== st.dataset.v) page.dispatchEvent(new Event("pq-view")); tabs.forEach((a) => { if (a.dataset.v === st.dataset.v) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }); lab(); };
  /* the four views are the same page: no reload, one step in the history each, the address says which. The row stays where it is on the screen: a shorter view keeps the height it is read at */
  tabs.forEach((a) => a.addEventListener("click", (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); const h = hv[a.dataset.v], y = window.scrollY; if (a.dataset.v === st.dataset.v) return; setURL(h || location.pathname + location.search, true); show();
    page.style.minHeight = ""; const lack = y + window.innerHeight - document.documentElement.scrollHeight; if (lack > 0) page.style.minHeight = `${page.offsetHeight + lack}px`; window.scrollTo({ top: y, behavior: "instant" }); }));
  /* the days older than the ones the page came with, from the month pages: asked for once, added under the last day, all of them
     past the first twelve. A failed ask is asked again the next time */
  let older = null;
  const loadOlder = () => older || (older = Promise.all((D.months || []).filter(([m]) => m <= D.from_day.slice(0, 7) && m >= D.since.slice(0, 7)).map(([m]) => fetch(href(`changes/${m}/`)).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }))).then((pages) => {
    for (const html of pages) for (const sec of new DOMParser().parseFromString(html, "text/html").querySelectorAll("#stream > .upd-day")) {
      if (sec.querySelector("time").getAttribute("datetime") >= D.from_day) continue;
      const add = document.importNode(sec, true); add.classList.add("st-x", "st-xp"); st.appendChild(add); glossify(add); }
  }).catch((e) => { older = null; throw e; }));
  const monthURL = (day) => href(`changes/${day.slice(0, 7)}/`);
  if (more) more.addEventListener("click", () => { st.classList.toggle("all"); lab(); if (!st.classList.contains("all")) st.scrollIntoView({ block: "start" }); else loadOlder().catch(() => { location.href = monthURL(D.from_day); }); });
  /* an entry's own address (the home page's card links to it) opens the stream as far as that entry */
  const at = (initial = false) => { show(); if (!/^#u-/.test(HASH())) return; const id = HASH().slice(1), day = (/-(\d{4}-\d{2}(?:-\d{2})?)(?:-x)?(?:-\d+)?$/.exec(id) || [])[1];
    const item = document.getElementById(id);
    const go = () => {
      const li = document.getElementById(id); if (!li) return;
      if (li.closest(".st-x")) { st.classList.add("all"); lab(); loadOlder().catch(() => {}); }
      if (initial && item && PLACE.pending) return; /* PLACE owns the saved scroll position on a reload or return */
      li.scrollIntoView({ block: initial && item ? "start" : "center" });
    };
    if (!item && day && D.since && day.slice(0, 7) < D.since.slice(0, 7)) location.replace(`${monthURL(day)}#${id}`); /* 0.7.56: older than this page goes back: on the page of its month */
    else if (!item && day && day < D.from_day) loadOlder().then(go, () => location.replace(`${monthURL(day)}#${id}`)); else go(); };
  window.addEventListener("hashchange", () => at()); window.addEventListener("popstate", show); at(true);
  if (st.dataset.v !== "x") PLACE.extra = () => (st.dataset.v || /[?&]q=/.test(location.search) ? { w: 1 } : {}); /* a tab is on: the page is shown once this script has drawn it */
}
/* what stands below the heading of /x/, and what makes its filters work: on that page, and under the fourth button of Updates (initStream) */
function xView() {
  const s = D.xs, X = D.xposts;
  const nameOf = (id) => { const c = D.names[id]; return c ? (lang === "zh" && c.zh ? c.zh : c.en) : null; };
  const byEn = (a, b) => D.names[a].en.localeCompare(D.names[b].en, "en"); /* names go by the English name on both language pages (P214) */
  const types = Object.keys(L("xt_type")).filter((k) => X.some((t) => t.type === k));
  /* every post, grouped by month, newest first; the counts above stay on the last 90 days */
  const months = [...new Set(X.map((t) => t.date.slice(0, 7)))];
  const ym = (m) => [+m.slice(0, 4), +m.slice(5, 7)];
  const mon = (m) => { const ts = X.filter((t) => t.date.slice(0, 7) === m);
    const day = (d) => { const es = ts.filter((t) => t.date === d).map((t) => ({ x: 1, type: t.type, id: t.chain, role: t.role, who: t.who, rel: T(t.relation), t: T(t.summary), url: t.url }));
      return `<div class="upd-day"><h4 class="upd-d"><time datetime="${d}">${esc(dayHead(d))}</time></h4><ol class="upds">${es.map((e, i) => updCard(e, { ...updSt(es, i), again: again(es, i), posts: 1, type: L("xt_type")[e.type], attrs: ` data-t="${e.type}" data-c="${e.id}"` })).join("")}</ol></div>`; };
    return `<section class="xmon" id="x-${m}" data-m="${m}"><h3 class="xmh">${esc(L("x_month")(...ym(m)))}<span class="n mono">${ts.length}</span></h3>${[...new Set(ts.map((t) => t.date))].map(day).join("")}</section>`; };
  const per = (m) => X.filter((t) => t.date.slice(0, 7) === m).length;
  /* 0.7.4 (12-09, 改单 手机电脑 8): type, chain and month are rows of options like the home table's filters, each with its
     count; on a phone they sit in the "Filter" sheet. Months newest first, chains with the most posts first; a long row shows
     its first options and "+N more". A chosen month goes into the address as #m-2026-12, so the view can be shared */
  const XMAX = 10;
  const xrow = (k, lab, all, opts) => `<div class="frow" role="group" aria-label="${esc(lab)}"><span class="lab">${esc(lab)}</span><div class="fopts">${xb(k, "", all, X.length)}${opts.map(([v, t, n], i) => xb(k, v, t, n, i >= XMAX)).join("")}${opts.length > XMAX ? `<button type="button" class="link-btn xrmore" aria-expanded="false" data-more="${esc(L("x_more_n")(opts.length - XMAX))}">${esc(L("x_more_n")(opts.length - XMAX))}</button>` : ""}</div></div>`;
  const xb = (k, v, t, n, extra) => `<button type="button" class="fbtn" data-${k}="${v}" aria-pressed="${v === "" ? "true" : "false"}"${extra ? " data-x hidden" : ""}>${esc(t)}<span class="n">${n}</span></button>`;
  /* the list holds every recorded post, so its heading names where it starts; the figures above count the last s.days days */
  const listH = L("x_list_h")(fmtDate(X.reduce((a, t) => (t.date < a ? t.date : a), X.length ? X[0].date : D.checked)));
  /* who is posting: the six roles, one per line, with how many of the posts below each one wrote */
  /* rule C: the list names its own total; a role nobody posted under is left out */
  /* 12-03: one compact row of role chips, each with its count */
  const roles = `<div class="xroles"><span class="lab">${esc(L("x_roles_h"))}</span><ul>${Object.entries(L("x_role")).map(([k, v]) => [v, X.filter((t) => t.role === k).length]).filter(([, n]) => n).map(([v, n]) => `<li><span class="xrole">${esc(v)}</span><span class="n mono">${n}</span></li>`).join("")}</ul></div>`;
  /* three figures from the data: every post recorded, the last s.days days, the last 30 days */
  const allWho = new Set(X.map((t) => t.who)).size, allCh = new Set(X.map((t) => t.chain)).size, K = L("x_k")(s.days);
  const share = (n) => Math.round(100 * n / Math.max(1, X.length));
  const kc = (b, lab, sub) => `<div class="card xk"><b>${b}</b><span class="l">${esc(lab)}</span>${sub ? `<small>${sub}</small>` : ""}</div>`;
  const kpis = `<div class="xks">${kc(X.length, K[0], esc(L("x_k_sub")(allWho, allCh)))}${kc(`<span data-x="posts">${s.posts}</span>`, K[1], L("x_k_share2")(share(s.posts), `<span data-x="accounts">${s.accounts}</span>`, `<span data-x="chains">${s.chains}</span>`))}${kc(`<span data-x="posts30">${s.posts30}</span>`, K[2], esc(L("x_k_share")(share(s.posts30))))}</div>`;
  /* a chain menu: the chains with posts, by name, each with its count; it works with the type filter and the month menu */
  const chs = [...new Set(X.map((t) => t.chain))].filter((id) => nameOf(id)).sort(byEn);
  const cN = (id) => X.filter((t) => t.chain === id).length;
  /* a filter with more than PICK_MAX options is a picker (a field with a search box), shorter ones stay chips */
  const chOpts = chs.slice().sort((a, b) => cN(b) - cN(a) || byEn(a, b)).map((id) => [id, nameOf(id), cN(id)]);
  const moOpts = months.map((m) => [m, m, per(m)]);
  const chWords = (id) => pickWords([D.names[id].en, D.names[id].zh, id, ...((D.xwords || {})[id] || [])]);
  const moWords = (m) => { const [y, n] = ym(m); return pickWords([m, `${y}${String(n).padStart(2, "0")}`, `${y}`, `${MON[n - 1]} ${y}`, `${MONTHS_EN[n - 1]} ${y}`, MONTHS_EN[n - 1], `${n}月`, `${y}年${n}月`, `${y}年`, `${y} 年 ${n} 月`]); };
  const moLab = (m) => L("x_month")(...ym(m));
  const chRow = chOpts.length > PICK_MAX ? pickHTML("xc", L("x_clab"), L("x_call"), X.length, chOpts.map(([v, t, n]) => [v, t, n, chWords(v), "", chainById(v)]), (v) => chainURL(v))
    : xrow("xc", L("x_clab"), L("x_call"), chOpts);
  const moRow = months.length < 2 ? "" : months.length > PICK_MAX ? pickHTML("xm", L("x_mlab"), L("x_mall"), X.length, moOpts.map(([v, , n]) => [v, v, n, moWords(v), moLab(v)]), (v) => "#x-" + v)
    : xrow("xm", L("x_mlab"), L("x_mall"), moOpts);
  const filters = `<div class="filters">${xrow("xt", L("x_filter"), L("x_all"), types.map((k) => [k, L("xt_type")[k], X.filter((t) => t.type === k).length]))}${chRow}${moRow}</div>`;
  const html = () => `<div class="h2row xsh-row"><h2 class="xsh">${esc(listH)}</h2><span class="count h-n mono sr" id="xcount" role="status">${esc(L("shown")(X.length, X.length))}</span></div>
    <div class="xbar"><div class="toolbar"><button type="button" class="btn fopen" id="fopen" aria-haspopup="dialog" aria-controls="fsheet" aria-expanded="false">${ICON_FILTER}${esc(L("fs_open"))}<span class="fon" id="fon"></span></button></div>
      <div class="fsheet" id="fsheet" role="group" aria-labelledby="fsheet-h" data-to="xlist">
        <div class="fs-h"><b id="fsheet-h">${esc(L("fs_h"))}</b><button type="button" class="btn icon fs-x" aria-label="${esc(L("fs_close"))}">×</button></div>
        <div class="fs-b">${filters}</div>
        <div class="fs-f"><button type="button" class="btn" data-xclear>${esc(L("clear_all"))}</button><button type="button" class="btn primary fs-done" id="xdone">${esc(L("x_fs_done")(X.length))}</button></div>
      </div>
      <div class="fs-bg" id="fsbg" hidden></div></div>
    <section class="xtalk xall" aria-label="${esc(listH)}"><p class="note-small xnone-f" id="xnone" hidden>${esc(L("xt_empty"))}${lang === "zh" ? "" : " "}<button type="button" class="link-btn" data-xclear>${esc(L("clear_all"))}</button></p><div id="xlist">${months.map(mon).join("")}</div><button type="button" class="btn xmore" id="xmore" hidden></button></section>
    ${kpis}${roles}
    <div class="xks xfact">${[[s.chains, 0], [s.usable, 1], [s.chains - s.usable, 2], [`${s.top_talk}/${s.top}`, 3]].map(([n, i]) => kc(n, L("x_fact")[i])).join("")}</div>${upd("day", D.checked)}
    <p class="note-small xrule"><a href="${href("method/")}#xtalk">${esc(L("x_rule_link"))}\u00a0<span aria-hidden="true">→</span></a></p>`;
  const wire = (none = "") => {
  const bar = document.querySelector(".xbar"), more = document.getElementById("xmore");
  /* t type, c chain, m month; without a month only the newest LIM matching posts show until "Show more" (without script, all show) */
  const st = { t: "", c: "", m: "", all: false }, LIM = 20;
  /* one pass applies both filters: a post shows when its type matches; a month shows when it is the chosen one (or all) and
     still has a post; the month menu's counts follow the type filter, and a month with none of that type is disabled */
  const pk = {}, mk = {};
  const apply = () => {
    let n = 0, idx = 0;
    bar.querySelectorAll("[data-xt]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.xt === st.t)));
    bar.querySelectorAll(".fbtn[data-xc]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.xc === st.c)));
    bar.querySelectorAll(".fbtn[data-xm]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.xm === st.m)));
    pk.xc && pk.xc.set(st.c); pk.xm && pk.xm.set(st.m);
    /* a chosen option past "+N more" stays in view */
    bar.querySelectorAll("[data-x][aria-pressed=true]").forEach((x) => { x.hidden = false; });
    document.querySelectorAll("#xlist .xmon").forEach((sec) => {
      let k = 0, vis = 0;
      const inM = !st.m || sec.dataset.m === st.m;
      sec.querySelectorAll("li[data-t]").forEach((li) => {
        const on = (!st.t || li.dataset.t === st.t) && (!st.c || li.dataset.c === st.c);
        const show = on && inM && (st.m || st.all || idx < LIM);
        if (on && inM) idx++;
        li.hidden = !show; k += on; vis += show;
      });
      sec.querySelectorAll(".upd-day").forEach((d) => { d.hidden = !d.querySelector("li[data-t]:not([hidden])"); });
      sec.querySelector(".xmh .n").textContent = k;
      /* the month's count follows the type and chain chosen; a month with none of them is disabled */
      const o = bar.querySelector(`.fbtn[data-xm="${sec.dataset.m}"]`);
      if (o) { o.disabled = !k && st.m !== sec.dataset.m; o.querySelector(".n").textContent = k; }
      mk[sec.dataset.m] = k;
      sec.hidden = !vis; if (inM) n += k;
    });
    if (pk.xm) pk.xm.counts((v) => (v === "" ? Object.values(mk).reduce((a, b) => a + b, 0) : mk[v] || 0));
    /* 0.7.25: the type chips and the chain options count what the other two choices leave (a type with none is disabled, as a month is) */
    const inT = (t) => !st.t || t.type === st.t, inC = (t) => !st.c || t.chain === st.c, inMo = (t) => !st.m || t.date.slice(0, 7) === st.m;
    bar.querySelectorAll(".fbtn[data-xt]").forEach((b) => { const k = X.filter((t) => inC(t) && inMo(t) && (!b.dataset.xt || t.type === b.dataset.xt)).length;
      b.querySelector(".n").textContent = k; b.disabled = !k && b.dataset.xt !== st.t; });
    if (pk.xc) pk.xc.counts((v) => X.filter((t) => inT(t) && inMo(t) && (!v || t.chain === v)).length);
    else bar.querySelectorAll(".fbtn[data-xc]").forEach((b) => { const k = X.filter((t) => inT(t) && inMo(t) && (!b.dataset.xc || t.chain === b.dataset.xc)).length; b.querySelector(".n").textContent = k; b.disabled = !k && b.dataset.xc !== st.c; });
    /* a combination with no post says so in one line, with the way back */
    document.getElementById("xnone").hidden = n > 0;
    const rest = st.m || st.all ? 0 : Math.max(0, idx - LIM);
    more.hidden = !rest; more.textContent = L("x_more")(rest);
    document.getElementById("xcount").textContent = L("shown")(n, X.length); document.getElementById("xcount").classList.toggle("sr", n === X.length);
    document.getElementById("xdone").textContent = L("x_fs_done")(n);
    const on = [st.t, st.c, st.m].filter(Boolean).length; document.getElementById("fon").textContent = on || "";
  };
  /* 0.7.8 (专页 12-10): the type, the chain and the month picked are in the address (#m-2026-11 for a month alone, else
     #x?t=…&c=…&m=…), and each pick is a step in history, so Back undoes exactly one (fromHash reads the address back) */
  const hashOf = () => { if (!st.t && !st.c && !st.all) return st.m ? `#m-${st.m}` : none; const p = new URLSearchParams(); if (st.t) p.set("t", st.t); if (st.c) p.set("c", st.c); if (st.m) p.set("m", st.m); if (st.all) p.set("all", "1"); return "#x?" + p.toString(); };
  const write = () => { const h = hashOf(); if (h !== HASH()) setURL(h || location.pathname + location.search, true); };
  const fromHash = () => {
    const h = HASH();
    if (h.startsWith("#x?")) { const p = new URLSearchParams(h.slice(3)), t = p.get("t") || "", c = p.get("c") || "", m = p.get("m") || "";
      st.t = t && bar.querySelector(`[data-xt="${CSS.escape(t)}"]`) ? t : ""; st.c = chs.includes(c) ? c : ""; st.m = months.includes(m) ? m : ""; st.all = p.get("all") === "1"; }
    else { const mm = h.match(/^#(?:m|x)-(\d{4}-\d{2})$/); st.m = mm && months.includes(mm[1]) ? mm[1] : ""; st.t = ""; st.c = ""; st.all = false; }
    apply(); };
  bar.addEventListener("click", (e) => {
    const b = e.target.closest(".fbtn[data-xt], .fbtn[data-xc], .fbtn[data-xm]");
    if (b) { if ("xt" in b.dataset) st.t = b.dataset.xt; else if ("xc" in b.dataset) st.c = b.dataset.xc; else st.m = b.dataset.xm; st.all = false; write(); apply(); return; }
    const m = e.target.closest(".xrmore");
    if (m) { const open = m.getAttribute("aria-expanded") !== "true"; m.setAttribute("aria-expanded", String(open)); m.textContent = open ? L("x_less") : m.dataset.more;
      m.parentElement.querySelectorAll("[data-x]").forEach((x) => { x.hidden = !open && x.getAttribute("aria-pressed") !== "true"; }); return; }
    if (e.target.closest("[data-xclear]")) { st.t = ""; st.c = ""; st.m = ""; st.all = false; write(); apply(); }
  });
  more.addEventListener("click", () => { st.all = true; write(); apply(); });
  document.getElementById("xnone").addEventListener("click", (e) => { if (e.target.closest("[data-xclear]")) { st.t = ""; st.c = ""; st.m = ""; st.all = false; write(); apply(); } });
  bar.querySelectorAll(".fpick").forEach((r) => { const k = r.dataset.pk; pk[k] = pickInit(r, (v) => { st[k === "xc" ? "c" : "m"] = v; st.all = false; write(); apply(); }); });
  initSheet();
  window.addEventListener("hashchange", fromHash); window.addEventListener("popstate", fromHash);
  fromHash();
  /* the type and chain picked also travel with the reader's place across the language switch (an address without them) */
  PLACE.extra = () => ({ xs: { t: st.t, c: st.c, all: st.all } });
  const bk = PLACE.pending;
  if (bk && bk.xs && !HASH().startsWith("#x?")) { st.t = bk.xs.t || ""; st.c = chs.includes(bk.xs.c) ? bk.xs.c : ""; st.all = !!bk.xs.all; apply(); }
  };
  return { html, wire };
}
function renderX() {
  chrome("x"); const v = xView();
  put("app", () => `<div class="page"><div class="crumb"><a href="${href("changes/")}">← ${esc(L("nav_changes"))}</a></div>
    <section class="issue"><h1>${esc(L("x_h1"))}</h1><p class="lede">${esc(L("upd_lede"))}</p></section>
    <div class="x-v">${v.html()}</div></div>`);
  if (!PRE) v.wire();
}
/* a small six-step bar beside "2 → 3": the lit step is the new stage (its colour), and it moves from the old one once when the row scrolls into view; a move down is neutral, not red.
   aria-hidden: the words say it. With no motion, or before it runs, the lit step is the new stage. */
const stBar = (a, b) => `<span class="stbar${b < a ? " dn" : ""}" aria-hidden="true" style="--f:${a};--n:${b}">${[0, 1, 2, 3, 4, 5].map((n) => `<i></i>`).join("")}<b class="s${b}"></b></span>`;
/* one month of the stream, every entry open: the address that needs no script */
function renderMonth() {
  const m = D.month;
  put("app", () => `<div class="page"><div class="crumb"><a href="${href("changes/")}">← ${esc(L("nav_changes"))}</a></div>
    <section class="issue"><h1>${esc(L("um_h")(ymLab(m)))}</h1><p data-desc>${esc(L("um_d")(ymLab(m), D.stream.length))}</p></section>
    ${dayJumps(D.stream)}<div class="stream all" id="stream" data-v="">${updDays(D.stream, true)}</div>${monthsNav(m)}${submitBox()}</div>`);
}
function renderChanges() {
  chrome("changes");
  /* built pages: the markup is all there, so only the controls are wired (the data for drawing it again is not sent) */
  if (D.month) return renderMonth();
  if (D.index && HYD) return wireChanges();
  const feedURL = D.origin + D.feed;
  const rss = `<section class="card rss" aria-labelledby="rss-h"><h2 id="rss-h">${esc(L("c_rss"))}</h2><div class="rss-row"><code class="mono" id="feed-url">${esc(feedURL)}</code><button type="button" class="btn" data-copy-feed>${esc(L("copy"))}</button><a class="btn" href="${esc(D.feed)}">RSS</a></div></section>`;
  /* /changes/: the stream, then the stage changes of the last 90 days from the stage history. 0.7.45: what a release corrected in our own data
     is no longer a page of the site (it answers none of a reader's questions): it stays in data/changes/ on GitHub, which About links */
    const S9 = D.stage90, added = D.rel ? D.rel.added : [];
    const REL_N = 8; /* stage changes shown before "Show all": whole days, newest first (all stay in the page) */
    const nmL = (id) => { const c = chainById(id); return c ? chainLink(c) : esc(id); };
    /* 0.7.56: one day a row, the day it happened; our own corrections and changes of the rules stay in the chain's stage history (stage_moves in build_site.py) */
    const cell = (i, t) => `<span class="vh">${esc(L("s90_cols")[i] + CO())}</span>${t}`, days = [...new Set(S9.map((s) => s.event))].sort().reverse(); let seen = 0;
    const row = (s) => `<li><span class="rel-d mono">${cell(0, esc(fmtDate(s.event)))}</span><span class="rel-c">${nmL(s.id)}</span><span class="rel-t">${esc((D.tickers || {})[s.id] || "")}</span><span class="rel-s"><b class="mono">${s.from}</b> <i aria-hidden="true">\u2192</i> <b class="mono">${s.to}</b> ${esc(stageName(s.to))}${stBar(s.from, s.to)}</span></li>`;
    const list = days.map((d) => { const rows = S9.filter((s) => s.event === d), hide = seen >= REL_N; seen += rows.length; return `<li${hide ? ' class="rel-d-x"' : ""}><ul class="rel-ch">${rows.map(row).join("")}</ul></li>`; }).join("");
    const relTop = !S9 ? "" : (S9.length ? `<section class="rel rel-rows" id="stages" aria-labelledby="rel-h"><h2 id="rel-h">${esc(L("s90_h"))}</h2><div class="rel-hd" aria-hidden="true">${L("s90_cols").map((x, i) => `<span class="rel-${"dcts"[i]}">${esc(x)}</span>`).join("")}</div><ul class="rel-days">${list}</ul>${S9.length > REL_N ? `<button type="button" class="link-btn rel-more" data-rel data-n="${S9.length}" aria-expanded="false">${esc(L("show_all")(S9.length))}</button>` : ""}${added.length ? `<p class="rel-add">${esc(L("rel_add") + CO())}${added.map(nmL).join(lang === "zh" ? "、" : ", ")}</p>` : ""}</section>`
      : `<p class="note-small rel-none">${esc(L("s90_none"))}</p>`);
  put("app", () => `<div class="page" data-v="">
    <section class="issue"><h1>${esc(L("nav_changes"))}</h1><p data-desc>${esc(L("upd_lede"))}</p></section>
    ${nwBox("nw_ph", "nw_t", weekHTML() + updTabs(""))}
    ${streamHTML()}${relTop}
    ${D.flash && D.flash.length ? `<details class="dsc fl-fold"><summary>${esc(L("fl_fold")(D.flash.length))}${ICON_CHEV}</summary>${flashCard(D.flash)}</details>` : ""}
    ${rss}
    ${submitBox()}
  </div>`);
  if (!PRE) wireChanges();
}
function wireChanges() {
  initFeedCopy(); initFlash(); initStream(); initUpd(false);
  document.querySelectorAll("[data-rel]").forEach((b) => b.addEventListener("click", () => { const u = b.previousElementSibling, open = !u.classList.contains("all"); u.classList.toggle("all", open); b.setAttribute("aria-expanded", String(open)); b.textContent = open ? L("show_less") : L("show_all")(b.dataset.n || u.children.length); }));
}
function initFeedCopy() {
  const b = document.querySelector("[data-copy-feed]");
  if (b) b.addEventListener("click", () => TIP.copy(b, document.getElementById("feed-url").textContent, L("copied"), document.getElementById("feed-url")));
}

/* ---------- embeds and the data page ---------- */
/* the one credit line (from data version 0.6.0), as three links: the name to the site, the repository and the X account;
   the footer of every page and every embed snippet use it */
function creditHTML(l, site, attrs = "") {
  const repo = `<a href="${REPO}"${attrs}>github.com/Balance0014/post-quantum-blockchains</a>`, x = `<a href="${URL_X}"${attrs}>@balance0014</a>`;
  return l === "zh" ? `出处：<a href="${site}">抗量子区块链进度表</a> · ${repo} · 作者 ${x}（x.com/balance0014）`
    : `Data: <a href="${site}">Post-Quantum Blockchains</a> · ${repo} · by ${x} (x.com/balance0014)`;
}
const creditMD = (l, site) => l === "zh" ? `出处：[抗量子区块链进度表](${site}) · [github.com/Balance0014/post-quantum-blockchains](${REPO}) · 作者 [@balance0014](${URL_X})（x.com/balance0014）`
  : `Data: [Post-Quantum Blockchains](${site}) · [github.com/Balance0014/post-quantum-blockchains](${REPO}) · by [@balance0014](${URL_X}) (x.com/balance0014)`;
/* the snippets for one chain: the short badge and the badge (Markdown and HTML each) and an HTML card with the credit line */
function snippets(c, e, l) {
  const nm = l === "zh" && c.zh_name ? c.zh_name : c.name, page = e.page[l], site = D.site_root + (l === "zh" ? "zh/" : ""); /* the site's home page in that language */
  const alt = l === "zh" ? `${nm}：抗量子阶段 ${c.stage}（抗量子区块链进度表，作者 @balance0014）` : `${nm}: post-quantum stage ${c.stage} on the 0–5 scale (Post-Quantum Blockchains by @balance0014)`;
  const credit = creditHTML(l, site);
  return {
    credit,
    short_md: `[![${alt}](${e.short[l]})](${page})`,
    short_html: `<a href="${page}"><img src="${e.short[l]}" alt="${alt}" height="20"></a>`,
    md: `[![${alt}](${e.badge[l]})](${page})`,
    md_credit: `[![${alt}](${e.badge[l]})](${page})\n${creditMD(l, site)}`,
    html: `<a href="${page}"><img src="${e.badge[l]}" alt="${alt}" height="20"></a>`,
    card: `<div><a href="${page}"><img src="${e.card[l]}" alt="${alt}" width="360" height="112"></a>\n<p style="margin:4px 0 0;font:12px/1.4 sans-serif;color:#5b5873">${credit}</p></div>`,
  };
}
const snipBox = (id, label, code) => `<div class="snip"><div class="snip-h"><span>${esc(label)}</span><button type="button" class="btn sm" data-copy="${id}">${esc(L("copy"))}</button></div><pre class="mono" id="${id}">${zhKeepPre(esc(code))}</pre></div>`;
/* a copy box (a citation, code) keeps its characters as they are, since they are what gets copied: in Chinese a number and the
   Chinese characters beside it, and a "·" with the word before it, are held together by nowrap spans instead of no-break spaces */
const zhKeepPre = (t) => lang !== "zh" ? t : t
  .replace(new RegExp(`(?:[${ZH_CJK}] )?\\d+(?:[,.]\\d+)*%?(?: [${ZH_CJK}] \\d+(?:[,.]\\d+)*%?)*(?: [${ZH_CJK}])?`, "g"), (m) => / /.test(m) ? `<span class="zh-keep">${m}</span>` : m)
  .replace(/(&[a-z#0-9]+;|[^\s>]) ·(?= )/g, '<span class="zh-keep">$1 ·</span>'); /* an escaped ">" (&gt;) is one character: the span never starts inside it (12-16: it left "; ·" in the copied code) */
/* each preview carries its real size (e.w, from the build), so the copy buttons below stay put while the images load: a tap
   meant for Copy never lands on the next row (an iPhone moved them 80 px, 12-09) */
/* the previews load from this site itself (so they also work before launch and in a local preview); the copied code keeps the full address */
const local = (u) => u.replace(/^https?:\/\/[^/]+/, "");
function embedBody(c, e, l, withPreview) {
  const s = snippets(c, e, l);
  const prev = withPreview ? `<div class="emb-prev"><figure><figcaption>${esc(L("emb_short"))}</figcaption><img src="${local(e.short[l])}" alt="" width="${e.w[l][0]}" height="20" loading="lazy"></figure><figure><figcaption>${esc(L("emb_badge"))}</figcaption><img src="${local(e.badge[l])}" alt="" width="${e.w[l][1]}" height="20" loading="lazy"></figure><figure><figcaption>${esc(L("emb_card"))}</figcaption><img src="${local(e.card[l])}" alt="" width="360" height="112" loading="lazy"></figure></div>` : "";
  return `${prev}<div class="snips">${snipBox("sn-short-md", L("emb_short_md"), s.short_md)}${snipBox("sn-short-html", L("emb_short_html"), s.short_html)}${snipBox("sn-md", L("emb_md"), s.md)}${snipBox("sn-html", L("emb_html"), s.html)}${snipBox("sn-card", L("emb_cardc"), s.card)}</div>`;
}
function embedOne(c, e, l, fmt) {
  const s = snippets(c, e, l), html = fmt === "html";
  const img = html ? `<img src="${local(e.card[l])}" alt="" width="360" height="112" loading="lazy">` : `<img src="${local(e.badge[l])}" alt="" width="${e.w[l][1]}" height="20" loading="lazy">`;
  return `<div class="emb-prev"><figure><figcaption>${esc(html ? L("emb_card") : L("emb_badge"))}</figcaption>${img}</figure></div><div class="snips">${html ? snipBox("sn-html", L("emb_cardc"), s.card) : snipBox("sn-md", L("emb_md"), s.md_credit)}</div>`;
}
const embURLs = (id) => { const o = D.origin + D.base; return { w: D.bw[D.pick.find((c) => c.id === id).stage], page: { en: `${o}chains/${id}/`, zh: `${o}zh/chains/${id}/` }, badge: { en: `${o}badges/${id}.svg`, zh: `${o}badges/zh/${id}.svg` }, card: { en: `${o}badges/card/${id}.svg`, zh: `${o}badges/card/zh/${id}.svg` }, short: { en: `${o}badges/short/${id}.svg`, zh: `${o}badges/short/zh/${id}.svg` } }; };
function initCopy() {
  document.getElementById("app").addEventListener("click", (ev) => { const b = ev.target.closest("[data-copy]"); if (b) { const el = document.getElementById(b.dataset.copy); TIP.copy(b, el.textContent, L("copied"), el); made("page", "embed"); } });
}
function renderData() {
  chrome("data");
  const pick = [...D.pick].sort((a, b) => (a.rank || 9999) - (b.rank || 9999) || a.name.localeCompare(b.name));
  const first = pick[0], o = D.origin + D.base;
  const file = (n, sub) => `<a class="file" href="${n.endsWith(".txt") ? (lang === "zh" ? D.base + "zh/" : D.base) /* 0.7.60: the same file as the card above links */ : D.base + "data/"}${n}"><span class="fn mono">${n}</span><span class="fs">${esc(sub)}</span></a>`;
  /* a URL as a copyable block: a break may fall only after a "/", each segment (hyphens and all) stays whole, and the copied text is the plain URL */
  const urlCell = (u, k) => `<span class="urlbox"><span class="verb mono" translate="no">GET</span><code class="mono url" id="u-${k}">${((m) => (m ? [m[1], ...m[2].split("/")] : u.split("/")))(u.match(/^(https?:\/\/[^/]+)\/(.*)$/)).map((seg, i, a) => `<span class="useg">${esc(seg)}</span>${i < a.length - 1 ? "/<wbr>" : ""}`).join("")}</code><button type="button" class="btn sm" data-copy="u-${k}">${esc(L("copy"))}</button></span>`;
  const rows = (cols, rs, urls) => `<div class="scalebox"><table class="scale"><thead><tr>${cols.map((x) => `<th>${esc(x)}</th>`).join("")}</tr></thead><tbody>${rs.map(([a, b], k) => `<tr><td data-l="${esc(cols[0])}">${urls ? urlCell(a, k) : `<code class="mono">${esc(a)}</code>`}</td><td data-l="${esc(cols[1])}">${Array.isArray(b) ? cases(b) : esc(b).replace(/`([^`]+)`/g, "<code>$1</code>")}</td></tr>`).join("")}</tbody></table></div>`;
  const ex = `fetch("${o}data/chains/near.json")\n  .then((r) => r.json())\n  .then((c) => console.log(c.name, c.stage, c.stage_name.en, c.data_checked));`;
  const opts = pick.map((c) => `<option value="${c.id}" data-c="${c.id}"${c === first ? " selected" : ""}>${esc(name(c))}${c.ticker ? ` · ${esc(c.ticker)}` : ""}</option>`).join("");
  const H = (id, t, tag = "h2") => `<${tag} id="${id}">${esc(t)}</${tag}>`;
  const llms = `${o}${lang === "zh" ? "zh/" : ""}llms.txt`;
  const prompt = L("dp_prompt")(llms, `${o}data/openapi.json`, `${o}data/chains/{id}.json`);
  const one = `curl -s ${o}data/chains/bitcoin.json | jq '{name, stage, stage_name: .stage_name.${lang}}'`;
  const credit = L("dp_credit_line")(D.site_url, fmtDate(D.asof));
  const cs = citeSet(D.site_url, D.asof);
  const card = (h, p, body) => `<div class="card dcard"><div class="dcard-t"><h2>${esc(h)}</h2><p>${esc(p).replace(/`([^`]+)`/g, "<code>$1</code>")}</p></div><div class="dcard-b">${body}</div></div>`;
  const cards = `<div class="dcards">
    ${card(L("dp_ai_h"), L("dp_ai_p"), `<button type="button" class="btn primary" data-copy="sn-ai">${esc(L("dp_ai_b"))}</button><pre class="mono" id="sn-ai" hidden>${esc(prompt)}</pre><a class="more-l" href="${llms}" target="_blank" rel="noopener">llms.txt\u00a0→</a>`)}
    ${card(L("dp_dl_h"), L("dp_dl_p")(D.chain_count, D.watch_n || 0), `<span class="row-btns"><a class="btn primary" href="${D.base}data/chains.csv" download>${ICON_DL}CSV</a><a class="btn" href="${D.base}data/chains.json" download>${ICON_DL}JSON</a></span><a class="more-l" href="#files">${esc(L("dp_dl_more"))}\u00a0→</a>`)}
    ${card(L("dp_code_h"), L("dp_code_p"), `<button type="button" class="btn primary" data-copy="sn-one">${esc(L("copy"))}</button><code class="mono dcode" id="sn-one">${citeFmt(one)}</code><a class="more-l" href="${D.base}data/openapi.json">OpenAPI\u00a0→</a>`)}</div>`;
  /* one credit line, the only condition; the citation formats are for papers and sit behind a switch */
  const citeBox = `<div class="citesw" id="cite"><div class="seg" role="group" aria-label="${esc(L("dp_cite_h"))}">${cs.map(([h], i) => `<button type="button" data-cf-tab="${i}" aria-pressed="${i === 0}">${esc(h)}</button>`).join("")}</div>${cs.map(([h], i) => `<div class="snip" data-cf-box="${i}"${i ? " hidden" : ""}><div class="snip-h"><span>${esc(h)}</span><button type="button" class="btn sm" data-copy="cite-${i}">${esc(L("copy"))}</button></div>${citeCode(i, D.site_url, D.asof, `cite-${i}`, "pre")}</div>`).join("")}</div>`;
  const credH = `<h2 id="license">${esc(L("dp_cr_h"))}</h2><p>${esc(L("dp_cr_p"))}</p>
    <div class="snip"><div class="snip-h"><span>${esc(L("lic_credit"))}</span><button type="button" class="btn sm" data-copy="sn-credit">${esc(L("copy"))}</button></div><pre class="mono" id="sn-credit">${esc(credit)}</pre></div>
    <p class="fine-note">${esc(L("dp_cr_ask"))}</p>
    <details class="dsc att-fold dcb-f"><summary>${esc(L("dp_cite_h"))}${ICON_CHEV}</summary><div class="att-fold-b">${citeBox}<p class="row-btns"><a class="btn" href="${blob("CITATION.cff")}" target="_blank" rel="noopener">CITATION.cff\u00a0↗</a></p></div></details>`;
  const ref = `<details class="dsc att-fold dref" id="reference"><summary><h2>${esc(L("dp_ref_h"))}</h2>${ICON_CHEV}</summary><div class="att-fold-b">
    ${H("files", L("data_dl_h"), "h3")}<div class="files">${Object.entries(L("data_files")).map(([n, sub]) => file(n, sub)).join("")}${file("llms.txt", L("data_llms"))}</div>
    <p class="fine-note"><a href="${href("verify/")}">${esc(L("vf_nav"))}</a>${SEP(L("vf_nav"))}${esc(L("dp_sums"))}</p>
    ${H("api", L("api_h"), "h3")}<p>${esc(L("api_p"))}</p>${rows(L("api_cols"), L("api_rows").map(([a, b]) => [`${o}${a}`, b]), true)}
    <div class="snip"><div class="snip-h"><span>${esc(L("api_ex"))}</span><button type="button" class="btn sm" data-copy="sn-ex">${esc(L("copy"))}</button></div><pre class="mono" id="sn-ex">${esc(ex)}</pre></div>
    <table class="watch-t api-fq"><tbody>${L("api_freq").map(([a, b]) => `<tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td></tr>`).join("")}</tbody></table>
    <p class="row-btns"><a class="btn" href="${D.base}data/openapi.json">OpenAPI</a><a class="btn" href="${D.base}data/schema/chain-v1.json">JSON Schema</a><a class="btn" href="${URL_INTEGRATE}" target="_blank" rel="noopener">${esc(L("f_integrate"))}\u00a0↗</a></p>
    ${H("fields", L("fields_h"), "h3")}${rows(L("fields_cols"), L("fields_rows"))}
    ${H("csv", L("csv_h"), "h3")}<p>${esc(L("csv_p")).replace(/`([^`]+)`/g, "<code>$1</code>")}</p>${rows(L("fields_cols"), L("csv_rows"))}
    ${H("terms", L("lic_h"), "h3")}${L("lic_p").map((x) => `<p>${esc(x)}</p>`).join("")}<ol>${L("lic_list").map((x) => `<li>${esc(x)}</li>`).join("")}</ol><p><b>${esc(L("dp_not_l"))}</b>${SEP(L("dp_not_l"))}${esc(L("dp_not"))}</p>
    <p>${esc(L("lic_other"))}</p><p class="fine-note">${esc(L("lic_icons"))}</p>
    <p class="row-btns"><a class="btn" href="${blob("LICENSE")}" target="_blank" rel="noopener">${esc(L("lic_full"))}\u00a0↗</a><a class="btn" href="${tplZh(`${REPO}/issues/new?template=used-by.yml`)}" target="_blank" rel="noopener">${esc(L("lic_reg"))}\u00a0↗</a></p></div></details>`;
  put("app", () => `<div class="page"><article class="prose dpage">
    <h1>${esc(L("dp_h"))}</h1>
    <p class="lede">${esc(L("dp_lede"))}</p>
    ${cards}
    ${tocNav(L("dp_toc"))}
    ${credH}
    ${H("embed", L("emb_h"))}<p>${esc(L("emb_p"))}</p>
    <div class="emb-ctl"><label>${esc(L("emb_chain"))}<select id="emb-c" data-chains>${opts}</select></label>
      <div class="seg" role="group" aria-label="${esc(L("emb_lang"))}">${["en", "zh"].map((l) => `<button type="button" data-elang="${l}" lang="${l === "zh" ? "zh-Hans" : "en"}" aria-pressed="${l === lang}">${l === "zh" ? "中文" : "English"}</button>`).join("")}</div>
      <div class="seg" role="group" aria-label="${esc(L("emb_fmt"))}">${["md", "html"].map((f) => `<button type="button" data-efmt="${f}" aria-pressed="${f === "md"}">${f === "md" ? "Markdown" : "HTML"}</button>`).join("")}</div></div>
    <div id="emb-b">${embedOne(first, embURLs(first.id), lang, "md")}</div>
    ${ref}
    ${submitBox()}
  </article></div>`);
  if (PRE) return;
  initCopy();
  /* 0.7.41: the choices here (chain, language, format, citation format) are in the address as on every page (VSTEP): on Back they were all at their start again */
  const sel = document.getElementById("emb-c"), on = { elang: lang, efmt: "md", cfTab: "0" };
  const show = (k, v) => { const bs = [...document.querySelectorAll(`[data-${k.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase())}]`)]; if (!bs.some((b) => b.dataset[k] === v)) return; on[k] = v; bs.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset[k] === v)));
    if (k === "cfTab") document.querySelectorAll("[data-cf-box]").forEach((x) => { x.hidden = x.dataset.cfBox !== v; }); else draw(); };
  const draw = () => { document.getElementById("emb-b").innerHTML = embedOne(D.pick.find((c) => c.id === sel.value), embURLs(sel.value), on.elang, on.efmt); /* html-ok: the code to copy is written as it is */ };
  sel.addEventListener("change", () => { draw(); VSTEP.set("ec", sel.value, first.id); }); /* no event: the site's own menu announces a choice from code, and that one counts too */
  for (const [q, k, def] of [["el", "elang", lang], ["ef", "efmt", "md"], ["cf", "cfTab", "0"]]) {
    document.querySelectorAll(`[data-${k.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase())}]`).forEach((b) => b.addEventListener("click", (e) => { show(k, b.dataset[k]); VSTEP.set(q, on[k], def, e); }));
    VSTEP.bind(q, def, (v) => show(k, v));
  }
  VSTEP.bind("ec", first.id, (v) => { if (D.pick.some((c) => c.id === v)) { sel.value = v; draw(); } });
  /* a link to a part of the reference (or the citation formats) opens the fold around it, and Back closes it again */
  const openTo = () => { const t = HASH() && document.getElementById(decHash(HASH().slice(1))); if (!t) return; let any = false; for (let d = t.closest("details:not([open])"); d; d = d.parentElement && d.parentElement.closest("details:not([open])")) { const x = d; x.open = true; hashOpened(x, () => { x.open = false; }); any = true; } if (any) t.scrollIntoView(); };
  openTo(); addEventListener("hashchange", openTo);
}

/* ---------- how we rate (home bottom and method page) ---------- */
const METHOD = {
  en: {
    title: "Method", lede: "How each stage is decided. The question: can a holder sign with a post-quantum key today?",
    scale_h: "The six stages", cols: ["Stage", "What it means", "Example"],
    s12_p: "Stages 1 and 2 count any post-quantum work on the chain's own protocol, encryption and node connections included.",
    rules_h: "Stage rules",
    rules: [
      "{{rule-best.en}}",
      "{{rule-holders.en}}",
      "{{rule-third-party.en}}",
      "{{rule-plans.en}}",
      "{{rule-public-testnet.en}}",
      "{{rule-own-code.en}}",
      "{{rule-closed-code.en}}",
    ],
    cat_h: "Categories",
    cat_p: "Every chain is in one of three categories, decided by two facts and nothing else: is there a mainnet (a mainnet genesis with blocks visible on a block explorer), and did that mainnet start with post-quantum signatures as the default for new wallets? The stage and the market cap play no part.",
    cat_cols: ["Category", "Rule", "Stages", "Chains now"],
    cat_scope: "Which of them are listed is a separate question, answered below under “Which chains are listed”.",
    cat_rules_h: "Edge cases",
    cat_rules: ["A relaunch counts from the new genesis: an old chain that starts again from a new genesis with post-quantum signatures by default is post-quantum native.",
      "Where both kinds of signature exist, the default for new wallets decides: classical by default with a post-quantum option is a chain that needs upgrading, at stage 4.",
      "A project with no mainnet yet becomes post-quantum native on the day of its mainnet genesis, with a primary source, recorded in the stage history. It can be listed once it passes the three listing tests, {{mainnet_days}} days in a row among them.",
      "A mainnet that stops producing blocks keeps its category; its network status shows that blocks have stopped.",
      "Layer 2s and sidechains are judged by the signatures on their own chain, not by the layer 1 under them.",
      "A project that has only a testnet is not listed yet. If it was designed for post-quantum signatures from the start, it can be pending listing, on a page of its own that says what is missing.",
      "The category ignores the market cap and the project's own claims. The market cap decides only which chains that need upgrading are listed (the CoinGecko top TOP_N)."],
    groups_h: "Filters and what each option means", groups_cols: ["Filter", "Option", "What it means"], groups_ag: "Crypto-agility is \"the capabilities needed to replace and adapt cryptographic algorithms\" (NIST CSWP 39upd1, final, first published 19 December 2025, updated 29 June 2026). Our value says whether the protocol already allows it without a fork.", groups_ag_l: "NIST CSWP 39upd1",
    net_h: "Network status", net_cols: ["Status", "When we show it"],
    net_rule: "Where blocks come from: each chain's row names the explorer or public RPC we read, and every chain page shows the exact endpoint, the block height and time, and when we read it. The limit is 10 minutes, or six target block times when a chain's target is longer than 100 seconds (for example 60 minutes for Bitcoin's 10-minute blocks). At six target block times, a healthy chain misses the limit by chance about once in 400 checks. We read every endpoint two or three times and keep the highest block, as a public RPC can answer from a lagging node. Where an endpoint gives a block count but no block time, we read it twice, two minutes apart, and count the chain as running only if the count rose. When the newest block looks too old, we read it again about ten minutes later; if the height has risen, the chain is running, whatever time its blocks carry. A chain is marked stopped only when an independent explorer also shows an old block; with one source, it is marked could not check. Commits are counted on the default branch of the main node repository over the 90 days before the check, whatever they change, leaving out commits by bot accounts (logins ending in [bot]). Blocks and commits are background: they show whether a chain is alive and maintained, not how far its post-quantum work has come.",
    algo_h: "Algorithm labels", algo_cols: ["Label", "What it means"],
    grades_h: "Where evidence comes from",
    cite_rule: "The opening sentence on each chain page links one source. A chain with an entry in the project list links its pinned code or another pinned primary source. Other chains link the primary source (or, if there is none, the project's own claim) that supports the stage and best matches the stated reason. Node endpoints are not linked there because the network panel shows them. Every source is listed further down the page.",
    grades: [["Primary source · can set the stage", "primary"], ["Project statement · shown as a plan", "official"], ["Lead · marked unverified", "unverified"]],
    charts_h: "How the charts are made",
    charts: [
      "Every chart on the home page is drawn from the same data as the table, when the site is built. Nothing in them is typed by hand.",
      `Stages of the chains in the CoinGecko top ${D.top_n} that need upgrading: the coins in that list with a network of their own, counted by stage. The count for post-quantum native chains is shown separately below the chart.`,
      "Post-quantum mainnet launches over time: a step line of the chains at stage 4 or 5 with a sourced start date, one step per chain on that day, from the start of the first year with a dated chain to the check date; the axis is not broken. Steps before the current year are named; the rest show their name on hover.",
      "Algorithm map: every chain at stage 2 or higher that names a signature family, in the row of each family it uses or proposes, colored by its standard status.",
      "How long post-quantum signatures have run on mainnet: one bar per dated chain, from its start date to the check date, on the same time axis.",
      "Milestones over time: dated proposal, testnet and mainnet milestones (primary sources and projects' own claims), counted by year for all years, by month for the last two years, or by week for the last three months. Empty periods keep their place. Entries that record our own checks, and entries dated only to a quarter, are left out.",
      "Post-quantum signatures on mainnet, by year: every chain at stage 4 or 5, placed by the day its current mainnet first offered post-quantum signatures: the genesis block for a post-quantum native chain, the day the upgrade or account type went live for the others. Chains whose start dates we can’t source are listed separately.",
    ],
    dims_h: "Every metric: what it counts, where it comes from, how often, and its limits", dims_cols: ["Metric", "What it counts", "Where it comes from", "How often", "Limits", "Script or file"],
    dims: [
      ["Stage (0 to 5)", "What holders can do with post-quantum signatures today", "Proposal repositories, client releases, chain parameters; a core-team roadmap supports stage 1 only", "Watched proposals daily; every row at least every 45 days; no script changes the stage", "Protocol level only; wallets, exchanges and bridges are not rated", ["scripts/patrol.py", "data/chains.json"]],
      ["Standard status and NIST security category", "Where the scheme stands as a standard; the NIST category of each named parameter set", "NIST FIPS 204 and 205, the Falcon selection (FIPS 206 in development), NIST SP 800-208, IETF RFC 8391, the chain's own specification", "NIST news daily; the rest with the row", "A custom scheme is not assessed; a standard scheme can still be implemented badly", ["scripts/build_site.py"]],
      ["Reference sizes", "Public key and signature bytes of each named parameter set", "The algorithm specifications", "When a parameter set is added", "Reference encodings, not whole transactions; a chain's own encoding can differ", ["data/signature-sizes.json"]],
      ["Availability", "Default for new accounts, opt-in, testnet only, or none", "Follows from the stage", "With the stage", "Says nothing about wallet support", ["scripts/build_site.py"]],
      ["Migration path", "Whether coins that already exist can move to post-quantum keys, and how (stage 2 and up)", "Specifications, code and release notes; project posts only when nothing more direct exists, and marked †", "With the row", "Read from specifications and code; we do not run a migration on mainnet ourselves", ["data/chains.json"]],
      ["Coins with exposed public keys", "Published estimates only", "Research named on the chain page", "When new research appears", "We do not compute it ourselves; a chain with no published figure has no such row", ["data/chains.json"]],
      ["Audit", "An independent audit of the post-quantum signing code in use (stage 3 and up)", "Audit reports linked from the repository or project site, and the auditors' public report lists", "With the row", "An audit covers one version; no public report is recorded as “no audit found”, not as a flaw", ["data/chains.json"]],
      ["Post-quantum progress", "Milestones with a primary source in the 90 days to the check date, and the newest milestone of any grade", "Milestones recorded on this site", "Daily patrol, and each time the chain is checked", "Only what we have recorded; not a keyword count of commits", ["scripts/build_site.py", "data/chains.json"]],
      ["Post-quantum signatures first usable on mainnet", "The day post-quantum signatures could first be used on the current mainnet", "Genesis block or activation record: block explorer, pinned code or release notes; the project's own statement only when nothing more direct exists, marked †", "Set once; re-checked with the row", "Chains whose start dates we can’t source are listed separately", ["data/chains.json"]],
      ["Latest block (background)", "Height, time and age of the newest block, the highest of two or three reads; running while younger than max(10 min, 6 target block times)", "The explorer or public RPC named for each chain", "Daily", "A public endpoint can lag; one source alone never marks a chain as stopped", ["scripts/patrol.py"]],
      ["Main repository commits (background)", "Commits on the default branch of the main node repository in the 90 days before the check, whatever they change; bot accounts left out", "GitHub API", "Daily", "Measures maintenance, not post-quantum work; large chains spread work over many repositories", ["scripts/patrol.py"]],
      ["Latest release (background)", "The main node repository's release marked Latest on GitHub, or its newest stable one; test versions are left out (its newest tag if there are none)", "GitHub releases", "Daily", "Release names differ by project", ["scripts/patrol.py"]],
      ["Market-cap rank (background)", `CoinGecko rank on the snapshot date, top ${D.top_n} only`, "CoinGecko", "Daily", "Background only, not a quality signal", ["scripts/rank.py"]],
      ["Changes", "What differs from the previous automated check, checked against the sources", "Results of the automated check", "Daily", "A change appears only after review", ["scripts/patrol.py"]],
    ],
    who_h: "Which chains are listed",
    who: [
      `{{scope-top.en}} Stablecoins, wrapped and staked tokens, and exchange, app or meme tokens without their own chain are left out; the list of coins left out, with reasons, is in the data.`,
      `{{own-initiative.en}} The three tests: {{test-blocks-short.en}}, {{test-code-short.en}}, and {{test-days-short.en}}. One that is short of a test can wait in Pending listing.`,
      "Among the post-quantum chains we find ourselves, we add those with {{activity.en}} Projects with only a white paper are kept as leads, not listed.",
      "New projects can submit themselves through GitHub with primary sources. Listing is free.",
    ],
    cad_h: "How it stays current",
    cad: ["A daily automated check collects each chain's newest block, latest release and commit count, the watched proposals and the market-cap ranks. Once the data checks pass, these figures are published; anything that needs judgment (a proposal's state, a new release, a coin entering the top {{top_n}}, a broken link) goes into one issue to be checked. No script changes a stage; each change is checked against its primary source first.", "A chain with something new is checked against its sources that day; every other row at least every 45 days. Each row shows the date it was last checked."],
    left_h: (n) => `Top-${D.top_n} coins left out (${n})`, left_cols: ["Rank", "Coin", "Why it is left out"],
    rules_link: "The full rulebook, with every threshold and data file:",
    open_h: "Independence and limits",
    open: ["Not a security audit: a stage says what a chain offers at the protocol level, not that its code or any wallet is free of flaws.",
      "Protocol level only: wallets, exchanges, custodians and bridges are not assessed.",
      "We do not compute how many coins sit behind exposed public keys on each chain: that needs a full analysis of the chain. We cite published research where it exists; elsewhere the chain's page leaves the row out.",
      "We do not count “post-quantum commits” by keyword: keywords miss real work and catch unrelated changes, the count means nothing for chains built with post-quantum cryptography from the start, and large chains spread the work over many repositories. Progress is counted from dated milestones with primary sources instead.",
      "The NIST security category of a custom scheme is shown as “not assessed”. We do not rate schemes that no outside body has reviewed.",
      "A snapshot, not a live feed: every entry shows the date its claims were last checked, and an entry not reviewed for more than 90 days is flagged on its page.",
      "All data and every script are public on GitHub, so anyone can re-run the checks."],
    cite_h: "How to cite",
    cite_p: "To cite one chain, use its page URL and the date its claims were last checked, shown at the top of the page. Every data change raises the version number and is recorded in the changelog.",
    cite_files: "Download the data (JSON):", cite_meta: "Citation metadata:",
  },
  zh: {
    title: "方法说明", lede: "每个阶段如何判定。评的是一个问题：持币人今天能不能用抗量子密钥签名？",
    scale_h: "六个阶段", cols: ["阶段", "含义", "例子"],
    s12_p: "阶段 1、2 算这条链自己协议上的任何抗量子工作，加密和节点连接也算。",
    rules_h: "阶段判定规则",
    rules: [
      "{{rule-best.zh}}",
      "{{rule-holders.zh}}",
      "{{rule-third-party.zh}}",
      "{{rule-plans.zh}}",
      "{{rule-public-testnet.zh}}",
      "{{rule-own-code.zh}}",
      "{{rule-closed-code.zh}}",
    ],
    cat_h: "类别",
    cat_p: "每条链都归入三类之一，只按两个事实分：主网上线了没有（有区块浏览器能看到在出块的主网创世），以及这条主网起步时新钱包默认用的是不是抗量子签名。阶段和市值都不参与。",
    cat_cols: ["类别", "判定", "阶段范围", "现在的条数"],
    cat_scope: "哪些链会被收录是另一条规则，见下面的「收录范围」。",
    cat_rules_h: "边界规则",
    cat_rules: ["重新创世：从新创世算。旧链换新创世并默认抗量子签名的，算原生抗量子链。",
      "两种签名并存：看新钱包默认用哪种。默认传统、可选抗量子的，算需要升级的链（阶段 4）。",
      "还没主网的项目，从主网创世那天起算原生抗量子链，出处记进阶段历史；过三项检验（含满 {{mainnet_days}} 天）才收录。",
      "主网停了出块：类别不变，网络状态显示「近期无新区块」。",
      "L2、侧链：按它自己这条链上的签名判，不看所在的 L1。",
      "只有测试网的不收录；按抗量子设计的可先进「待收录」，有自己的一页，写明还差什么。",
      "类别不看市值，也不看项目方说法；市值只决定「需要升级的链」收不收（CoinGecko 市值前 TOP_N）。"],
    groups_h: "筛选项和每个选项的含义", groups_cols: ["筛选项", "选项", "含义"], groups_ag: "密码敏捷性指「替换和调整密码学算法所需的能力」（NIST 的 CSWP 39upd1，定稿，2025 年首发，2026 年更新）。这里的取值说明协议是否已经允许不分叉就更换。", groups_ag_l: "NIST CSWP 39upd1",
    net_h: "网络状态", net_cols: ["状态", "什么情况下显示"],
    net_rule: "出块数据从哪来：每条链都写明读取的区块浏览器或公开 RPC，详情页列出具体接口、区块高度和时间，以及读取时间。时限是 10 分钟；目标出块间隔超过 100 秒的链，按 6 倍目标出块间隔算（比如比特币 10 分钟一个块，时限就是 60 分钟）。取 6 倍时，一条正常出块的链大约每 400 次核查才会偶然超时一次。公开 RPC 可能由落后的节点应答，所以每个接口都读两到三次，取最高的区块。接口只给区块数、不给区块时间的，隔两分钟读两次，区块数增加了才算在出块。最新区块看着过旧时，约 10 分钟后再读一次；高度涨了就算在出块，不管区块自己写的时间。只有独立的区块浏览器也显示区块过旧，才判定「近期无新区块」；只有一个来源时，记为「暂时无法检查」。提交次数按主节点代码库的默认分支、核查日之前 90 天统计，不论改了什么，不计机器人账户（用户名以 [bot] 结尾）的提交。出块和提交是背景信息：说明链还在不在运行、有没有人维护，不说明抗量子工作进展到哪一步。",
    algo_h: "算法标签", algo_cols: ["标签", "含义"],
    grades_h: "证据来源",
    cite_rule: "每条链详情页开头那句结论附一个出处。在项目清单里有条目的链，附固定版本的代码或其他固定版本的原始出处。其他链附能支持该阶段、且与所写依据最贴合的原始出处，没有原始出处时才用项目自述。节点接口不放在这里，因为网络状态栏已经列出。全部来源列在页面下方。",
    grades: [["原始出处 · 可作判定阶段依据", "primary"], ["项目自述 · 记为计划", "official"], ["线索 · 标为未核实", "unverified"]],
    charts_h: "图表怎么画的",
    charts: [
      "首页的每张图和表格用同一份数据，在构建网站时生成，没有手写的数字。",
      `CoinGecko 前 ${D.top_n} 里需要升级的链阶段分布：其中有自己网络的币，按阶段计数；原生抗量子链在图下另计。`,
      "抗量子主网上线时间线：阶段 4、5 中有带出处起始日期的链画成阶梯线，每条链在那一天上一级；横轴从第一条链所在年份的年初到核对日，不截断。今年以前的台阶标出链名，其余悬停可见。",
      "算法版图：阶段 2 及以上、写明了签名家族的每条链，放进它所用或提议的每个家族那一行，颜色表示标准状态。",
      "抗量子签名在主网上运行了多久：每条有日期的链一根条，从起始日期到核对日，和上一张图用同一条时间轴。",
      "里程碑数量：带日期的提案、测试网和主网进展（原始出处和项目自述），可按年看全部年份、按月看近两年，或按周看近三个月。没有进展的时段也留着位置。我们自己的核查记录和只精确到季度的条目不计入。",
      "抗量子签名上主网的年份：阶段 4、5 的每条链，按抗量子签名在其现行主网上可用的日期排列：原生抗量子链取创世区块，其他链取升级或新账户类型上线当天。找不到出处的链单独列出，不做推测。",
    ],
    dims_h: "每个指标：统计什么、从哪来、多久更新、有什么局限", dims_cols: ["指标", "统计什么", "出处", "更新频率", "局限", "脚本或文件"],
    dims: [
      ["阶段（0 到 5）", "持币人今天能在多大程度上用上抗量子签名", "提案库、客户端发布版本、链上参数；核心团队的路线图只支撑阶段 1", "跟踪的提案每天查；每行最长 45 天重核一遍；程序不会自动改阶段", "只看协议层；钱包、交易所和跨链桥不评", ["scripts/patrol.py", "data/chains.json"]],
      ["标准状态和 NIST 安全类别", "方案的标准化程度；每个写明的参数集对应的 NIST 安全类别", "NIST FIPS 204 和 205、Falcon 选定结果（FIPS 206 制定中）、NIST SP 800-208、IETF RFC 8391、链自己的规范", "每天看 NIST 公告；其余随整行", "自研方案不评估；标准方案也可能实现得不好", ["scripts/build_site.py"]],
      ["参考大小", "每个写明的参数集的公钥和签名字节数", "算法规范", "新增参数集时", "是参考编码，不是整笔交易；各链自己的编码可能不同", ["data/signature-sizes.json"]],
      ["可用范围", "新账户默认、可选、仅限测试网或没有", "由阶段推出", "随阶段", "不反映钱包是否支持", ["scripts/build_site.py"]],
      ["迁移路径", "已有的币能否、以及怎样转到抗量子密钥上（阶段 2 及以上）", "规范、代码和发布说明；找不到更直接的记录时才用项目文章，并标 †", "随整行", "依据规范和代码判断；不在主网上亲自做迁移", ["data/chains.json"]],
      ["公钥已暴露的币", "只引用已发表的估算", "链页面写明的研究", "有新研究时", "不自行计算；没有已发表数字的链，页面上没有这一行", ["data/chains.json"]],
      ["审计", "正在使用的抗量子签名代码是否经过独立审计（阶段 3 及以上）", "代码库或项目官网链接的审计报告，以及审计机构公开的报告列表", "随整行", "审计只覆盖某个版本；找不到公开报告记为「未找到审计」，不等于有缺陷", ["data/chains.json"]],
      ["抗量子进展", "截至核对日的 90 天内带原始出处的进展条数，以及最近一条进展（不限等级）", "已收录的里程碑", "每日巡查，核这条链时一起核", "只算已收录的；不按关键词数提交", ["scripts/build_site.py", "data/chains.json"]],
      ["抗量子首次可用日期", "抗量子签名第一次能在现行主网上用的那天", "创世区块或升级生效记录：区块浏览器、固定版本的代码或发布说明；找不到更直接的记录时才用项目自述，并标 †", "录入一次；随整行重核", "找不到出处的链单独列出，不做推测", ["data/chains.json"]],
      ["最新区块（背景）", "最新区块的高度、时间和距今多久，读两到三次取最高；不超过 10 分钟与 6 倍目标出块间隔中较大的那个，算正常出块", "每条链写明的区块浏览器或公开 RPC", "每天", "公开接口可能落后；只有一个来源时不会判定「近期无新区块」", ["scripts/patrol.py"]],
      ["主仓库提交（背景）", "核查日之前 90 天主节点代码库默认分支上的提交，不论改了什么；不含机器人账户", "GitHub API", "每天", "反映有没有人维护，不反映抗量子工作；大链的工作分散在很多仓库", ["scripts/patrol.py"]],
      ["最新发布版本（背景）", "主节点代码库在 GitHub 上标为最新的发布，没有就取最近的稳定版；测试版不算（都没有时取最新标签）", "GitHub 发布记录", "每天", "各项目的版本命名不同", ["scripts/patrol.py"]],
      ["市值排名（背景）", `取数当日的 CoinGecko 排名，只看前 ${D.top_n}`, "CoinGecko", "每天", "仅作背景，不代表质量", ["scripts/rank.py"]],
      ["变化记录", "与上一次巡查相比的差异，逐条对过出处", "巡查输出", "每天", "核对后才会出现", ["scripts/patrol.py"]],
    ],
    who_h: "收录范围",
    who: [
      `{{scope-top.zh}}稳定币、包装币、质押凭证，以及没有自己链的交易所币、应用币和 meme 币不收录；未收录的币和原因写在数据里。`,
      `{{own-initiative.zh}}三项检验：{{test-blocks-short.zh}}；{{test-code-short.zh}}；{{test-days-short.zh}}。没满 {{mainnet_days}} 天等只差某项的，先进待收录。`,
      "我们自己找来的抗量子链，要有{{activity.zh}}只有白皮书的项目记为线索，不进表。",
      "新项目可以在 GitHub 上附原始出处自行提交。收录免费。",
    ],
    cad_h: "如何保持更新",
    cad: ["每天自动巡查一次：读取每条链的最新区块、最新发布版本、提交次数、跟踪的提案和市值排名。数据检查通过后，这些数字直接发布；要判断的事（提案状态、新版本、新进前 {{top_n}} 的币、打不开的链接）汇总成一个议题，逐条核对。程序不会自动改阶段，每次都先对过原始出处。", "链上有新动作，当天对着出处核；没有新动作的，最长 45 天重核一遍。每行都显示最近核对日期。"],
    left_h: (n) => `市值前 ${D.top_n} 中未收录的币（${n} 个）`, left_cols: ["排名", "币", "未收录原因"],
    rules_link: "完整规则（含全部阈值和数据文件）：",
    open_h: "独立性与局限",
    open: ["不是安全审计：阶段只说明链在协议层提供了什么，不代表它的代码或任何钱包没有缺陷。",
      "只看协议层：钱包、交易所、托管方和跨链桥不在评估范围内。",
      "不逐条链计算有多少币的公钥已经暴露：这需要对整条链做分析。有已发表研究的就引用，没有的，链页不列这一行。",
      "不按关键词统计「抗量子提交」：关键词会漏掉真正的工作、又会把无关改动算进来；对原生抗量子链这个数没有意义；大链的工作分散在很多仓库。进展改用带原始出处、带日期的里程碑来数。",
      "自研方案的 NIST 安全类别显示为「未评估」。没有外部机构评审过的方案，不替项目下结论。",
      "这是某一时点的快照，不是实时数据：每条都标明说法最近核对的日期，超过 90 天没有复核的会在页面上提示。",
      "所有数据和脚本都公开在 GitHub 上，谁都可以重新跑一遍核查。"],
    cite_h: "如何引用",
    cite_p: "引用某一条链时，写它的页面网址和页面顶部标明的最近核对日期。每次数据变更都会升版本号，并记录在更新记录里。",
    cite_files: "下载数据（JSON）：", cite_meta: "引用元数据：",
  },
};
Object.assign(METHOD.en, {
  ev_h: "What evidence each stage needs",
  ev_p: "Node code means the software that validates blocks and transactions on the network: the full node, validator client or runtime. An SDK, wallet library or document shows how to sign, not what the network accepts, so on its own it cannot confirm a stage 3 to 5 feature.",
  ev_cols: ["Stage", "What must be shown", "What counts as proof", "Not enough on its own"],
  ev_rows: [["{{evidence-1-show.en}}", "{{evidence-1-proof.en}}", "{{evidence-1-not.en}}"], ["{{evidence-2-show.en}}", "{{evidence-2-proof.en}}", "{{evidence-2-not.en}}"], ["{{evidence-3-show.en}}", "{{evidence-3-proof.en}}", "{{evidence-3-not.en}}"], ["{{evidence-4-show.en}}", "{{evidence-4-proof.en}}", "{{evidence-4-not.en}}"], ["{{evidence-5-show.en}}", "{{evidence-5-proof.en}}", "{{evidence-5-not.en}}"]],
  ev_note: "\"Default\" means what the protocol or the official wallets do for a new wallet, not how many holders have moved. A chain whose wallet still makes classical addresses unless asked, with a post-quantum option, is stage 4. To ask for a higher stage, open a correction with the links above.",
  nums_h: "How the home page numbers are counted",
  x_h: "Discussion on X",
  x_list: ["Chain pages can show what people say on X about a chain's post-quantum work. We include only people and accounts with a public identity and a stated role around the chain, such as founders, foundations, core developers, proposal authors, researchers, wallets, exchanges and official accounts. The post itself must be about quantum computing or post-quantum work: a project's ordinary updates, such as releases, forks, wallet listings or audit dates, are not listed, on post-quantum native chains too.", "We open every original post and record the date we checked it. Each line gives the date, who posted and their role, the kind of post (a plan or timeline, a proposal, a release, research or a statement), our one-sentence summary and a link to the post. A small label says who is speaking: official account, founder or core developer, proposal author, researcher, commentator or community contributor; a post we have not sorted yet has no label. A chain page shows the three newest; the rest open with \"Show more\". The On X page lists every post we have recorded, newest first, by month; its headline numbers count the last 90 days.", "These are claims. They never set or change a stage, with one exception: a roadmap or plan that a project publishes on its own official account supports stage 1, and never more (rule 4). A chain with no posts listed is not marked down: a decentralized chain may have no single voice. A project with no company or foundation and no developer with a public identity on X is tagged \"No identified team\"; its page says so instead of listing posts, and its progress is read from the code repository and on-chain data. Ordinary users are not named."],
});
Object.assign(METHOD.zh, {
  ev_h: "每个阶段要交什么证据",
  ev_p: "「节点代码」指在网络上验证区块和交易的软件：全节点、验证者客户端或运行时。SDK、钱包库和文档只说明怎么签名，说明不了网络认什么，所以单靠它们证实不了阶段 3 到 5 的功能。",
  ev_cols: ["阶段", "要证明什么", "什么算证据", "单独不够"],
  ev_rows: [["{{evidence-1-show.zh}}", "{{evidence-1-proof.zh}}", "{{evidence-1-not.zh}}"], ["{{evidence-2-show.zh}}", "{{evidence-2-proof.zh}}", "{{evidence-2-not.zh}}"], ["{{evidence-3-show.zh}}", "{{evidence-3-proof.zh}}", "{{evidence-3-not.zh}}"], ["{{evidence-4-show.zh}}", "{{evidence-4-proof.zh}}", "{{evidence-4-not.zh}}"], ["{{evidence-5-show.zh}}", "{{evidence-5-proof.zh}}", "{{evidence-5-not.zh}}"]],
  ev_note: "「默认」看协议或官方钱包对新钱包怎么做，不看有多少人已经换过去。钱包不特意选择就仍生成传统地址、另有抗量子选项的，算阶段 4。想申请上调阶段，提交纠错时附上上面这些链接。",
  nums_h: "首页数字怎么算",
  x_h: "X 上的讨论",
  x_list: ["链的详情页可以列出 X 上关于这条链抗量子进展的说法。只收有公开身份、和这条链关系明确的人和账号，例如创始人、基金会、核心开发者、提案作者、研究者、钱包、交易所和官方号。帖子本身要谈量子或抗量子才收：项目的普通更新，例如发版、分叉、钱包上架、审计排期，不收，原生抗量子链也一样。", "每一条我们都打开原帖核对，并记下核对日期。每行写明日期、谁发的及其身份、帖子类型（计划或时间表、提案、上线、研究、表态）、我们的一句话转述和原帖链接。每条帖子旁有一个小标签，说明发言人的身份：官方、创始人或核心开发者、提案作者、研究者、KOL、社区贡献者；还没归类的帖子不加标签。详情页显示最新的 3 条，其余点「展开」查看。「X 上的讨论」页按月列出收录以来的全部帖子，新的在上；页顶的统计数字只算近 90 天。", "这些都只是说法，不决定也不改变阶段。唯一例外：项目在自己官方账号上发布的路线图或计划，可以支撑阶段 1，不能更高（规则 4）。没有列出帖子的链不会因此扣分：去中心化的链可能本来就没有统一的发言人。没有项目方、也没有公开身份的开发者在 X 上发言的项目，链名旁标「团队未公开」，详情页写明这一点、不列帖子，进展以代码仓库和链上数据为准。普通用户不写名字。"],
});
/* 欠账总表 §6.3 (12-09): the method page reads as one line per section; the detail of each section is folded under it
   (the stage table stays open). A link to an anchor inside a fold opens it (renderMethod). */
function foldMethod(html) {
  const tl = Object.fromEntries(Object.entries(L("m_tl")).map(([k, v]) => [k, typeof v === "function" ? (D.head ? v(D.head, D.method) : "") : v])); /* 0.7.63: every fold says its answer; six said only "Details" */
  /* a section wrapped in its own element (the numbers block) has its heading lifted out first, so each fold closes inside it */
  html = html.replace(/(<section class="[\w -]+">)\s*(<h2 id="[\w-]+">[\s\S]*?<\/h2>)/g, "$2$1");
  return html.replace(/(<h2 id="([\w-]+)">[\s\S]*?<\/h2>)([\s\S]*?)(?=<h2 id="|$)/g, (m, h, id, body) => id === "stages" || !body.trim() ? m
    : `${h}<details class="dsc m-more"><summary>${tl[id] ? `<span class="m-tl">${esc(tl[id])}</span>` : esc(L("m_more"))}${ICON_CHEV}</summary>${body}</details>`); /* 0.7.14: the section's one line is the toggle; no "Details" label on every section */
}
function howHTML() {
  const M = METHOD[lang];
  const ul = (a, id) => `<ul>${a.map((x, i) => `<li${id ? ` id="${id}-${i + 1}"` : ""}>${esc(x)}</li>`).join("")}</ul>`;
  /* each cell carries its column name, so on a phone a row can stack as a labelled card */
  const labelled = (cols, rows) => rows.replace(/<tr>([\s\S]*?)<\/tr>/g, (m, inner) => { let i = 0; return "<tr>" + inner.replace(/<td(?=[ >])/g, () => `<td data-l="${esc(cols[i++] || "")}"`) + "</tr>"; });
  const table = (cols, rows, cls) => `<div class="scalebox"><table class="scale${cls ? " " + cls : ""}"><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${labelled(cols, rows)}</tbody></table></div>`;
  const ex = (s) => { const e = D.examples && D.examples[s]; return e ? chainLink(e) : esc(L("v_none")); };
  /* on this page the stage 4 definition points to rule 3 below, not to "the method page" */
  const r3 = (t) => esc(t).replace(lang === "zh" ? "见方法页规则 3" : "see rule 3 on the method page", `<a href="#rule-3">${esc(lang === "zh" ? "见下方规则 3" : "see rule 3 below")}</a>`);
  const stages = DF.stage.map((t, s) => `<tr><td>${badge(s)}</td><td>${r3(t)}</td><td>${ex(s)}</td></tr>`).join("");
  const raw = (f) => `https://raw.githubusercontent.com/Balance0014/post-quantum-blockchains/main/data/${f}`;
  const H = (id, k) => `<h2 id="${id}">${esc(M[k])}</h2>`;
  const toc = [["stages", "scale_h"], ["rules", "rules_h"], ["stage-evidence", "ev_h"], ["categories", "cat_h"], ["groups", "groups_h"], ["network", "net_h"], ["algorithms", "algo_h"], ["evidence", "grades_h"], ["xtalk", "x_h"], ["numbers", "nums_h"], ["charts", "charts_h"], ["data", "dims_h"], ["coverage", "who_h"], ["updates", "cad_h"], ["limits", "open_h"], ["versions", "mv_h"], ["dates", "dates_h"], ["cite", "cite_h"]];
  const cite = `${H("cite", "cite_h")}<p><a class="solo-a" href="${href("data/")}#cite">${esc(L("dp_cite_h"))}\u00a0→</a></p>
    <p>${esc(M.cite_files)}${SEP(M.cite_files)}${["chains.json", "network.json", "sources.json"].map((f) => `<a href="${raw(f)}" target="_blank" rel="noopener" class="mono">${f}</a>`).join(lang === "zh" ? "、" : " · ")}${lang === "zh" ? "、" : " · "}<a href="${raw("projects.json")}" target="_blank" rel="noopener" class="mono">projects.json</a> ${esc(L("proj_old"))}</p>
    <p>${esc(M.cite_meta)}${SEP(M.cite_meta)}<a href="${blob("CITATION.cff")}" target="_blank" rel="noopener" class="mono">CITATION.cff</a>${lang === "zh" ? "、" : " · "}<a href="${blob("CHANGELOG.md")}" target="_blank" rel="noopener" class="mono">CHANGELOG.md</a></p>`;
  /* O2: consensus and issuance are filters too (rule L), so they are explained here with the rest */
  const groups = ["ss", "fam", "sgn", "cov", "mig", "audit", "agility", "cons", "issue"].map((k) => F[k].vals.map((v, i) => `<tr><td>${i ? "" : esc(L(LAB[k]))}</td><td>${esc(F[k].lab(v))}</td><td>${esc(F[k].def(v))}</td></tr>`).join("")).join("");
  const net = NETS.map((s) => `<tr><td><span class="dot ${s}" style="margin-right:7px"></span>${esc(L("st_" + s))}</td><td>${esc(DF["st_" + s])}</td></tr>`).join("");
  const algo = Object.keys(D.chips).map((k) => `<tr><td><span class="chip ${D.chips[k].tone}">${esc(T(D.chips[k]))}</span></td><td>${esc(DF.chips[k])}</td></tr>`).join("")
    + `<tr id="hybrid"><td><span class="chip">${esc(L("hybrid"))}</span></td><td>${esc(DF.hybrid)}</td></tr>`;
  const grades = `<div class="grades">${M.grades.map(([h, g], i) => `<div class="card"><span class="grade ${g} grade-ic" aria-hidden="true">${["●", "◐", "○"][i]}</span><b>${esc(h)}</b><p>${esc(DF.grades[g])}</p></div>`).join("")}</div>`;
  const dims = M.dims.map(([f, what, src, how, lim, scripts]) => `<tr><td>${esc(f)}</td><td>${esc(what)}</td><td>${esc(src)}</td><td>${esc(how)}</td><td>${esc(lim)}</td><td>${scripts.map((p) => `<a href="${blob(p)}" target="_blank" rel="noopener" class="mono">${esc(p).replace(/\//g, "/<wbr>")}</a>`).join("<br>")}</td></tr>`).join("");
  return `<section class="how" id="how"><article class="prose">
    <h1>${esc(M.title)}</h1>
    <p class="lede" data-desc>${esc(M.lede)}</p>
    ${tocNav(toc.map(([id, k]) => [id, M[k] || L(k)]))}
    ${foldMethod(`${H("stages", "scale_h")}${table(M.cols, stages)}<p>${esc(M.s12_p)}</p>
    ${H("rules", "rules_h")}${ul(M.rules, "rule")}
    ${H("stage-evidence", "ev_h")}<p>${esc(M.ev_p)}</p>${table(M.ev_cols, M.ev_rows.map((r, i) => `<tr><td>${badge(i + 1)}</td>${r.map((x) => `<td>${esc(x)}</td>`).join("")}</tr>`).join(""))}<p>${esc(M.ev_note)}</p>
    ${H("categories", "cat_h")}<p>${esc(M.cat_p)}</p>${table(M.cat_cols, CATS.map((k) => `<tr><td>${esc(L("cat")[k])}</td><td>${esc(DF.cat[k])}</td><td class="mono">${k === "needs_upgrade" ? "0–5" : k === "native" ? "5" : "0–3"}</td><td class="mono">${D.head ? D.head.cats[k] : ""}</td></tr>`).join(""))}
    <p>${esc(M.cat_scope)}</p>
    <h3 id="category-edges">${esc(M.cat_rules_h)}</h3>${ul(M.cat_rules.map((x) => x.replace("TOP_N", D.top_n)))}
    ${H("groups", "groups_h")}${table(M.groups_cols, groups)}<p class="note-small">${esc(M.groups_ag)}${lang === "zh" ? "" : " "}<a href="https://csrc.nist.gov/pubs/cswp/39/upd1/considerations-for-achieving-crypto-agility/final" target="_blank" rel="noopener">${esc(M.groups_ag_l)}\u00a0↗</a></p>
    ${H("network", "net_h")}${table(M.net_cols, net)}<p>${esc(M.net_rule)}</p>
    ${H("algorithms", "algo_h")}${table(M.algo_cols, algo)}
    <h3 id="nist">${esc(L("nist_h"))}</h3><p>${esc(L("nist_p"))}</p>${table(L("nist_cols"), NSTS.map((k) => `<tr><td><span class="nk"><i class="ssw n-${k}"></i><span>${esc(L("nist")[k])}</span></span></td><td>${esc(DF.nist[k])}</td><td>${(NIST_SRC[k] || []).map(([u, t]) => `<a href="${u}" target="_blank" rel="noopener">${esc(t)}\u00a0↗</a>`).join("<br>") || esc(L("v_none"))}</td></tr>`).join(""))}<p class="note-small">${esc(L("nist_snova"))}${SEP(L("nist_snova"))}<a href="https://eprint.iacr.org/2026/2154" target="_blank" rel="noopener">ePrint 2026/2154\u00a0↗</a></p>
    ${H("evidence", "grades_h")}${grades}<p>${esc(M.cite_rule)}</p>
    ${H("xtalk", "x_h")}${ul(M.x_list)}
    ${numbersHTML()}${H("charts", "charts_h")}${ul(M.charts)}
    ${H("data", "dims_h")}${table(M.dims_cols, dims, "dims")}
    ${H("coverage", "who_h")}${ul(M.who)}<p><a class="solo-a" href="${href("listing/")}">${esc(L("wl_rules"))}\u00a0→</a></p>
    ${D.left_out && D.left_out.length ? `<details class="dsc left"><summary>${esc(M.left_h(D.left_out.length))}${ICON_CHEV}</summary>${table(M.left_cols, D.left_out.map((x) => `<tr><td class="mono">#${x.rank}</td><td>${esc(T(x.name))} <span class="mono" style="color:var(--ink-3)">${esc(T(x.symbol))}</span></td><td>${esc(T(x.reason))}${x.note ? PAR(esc(T(x.note))) : ""}</td></tr>`).join(""))}</details>` : ""}
    ${H("updates", "cad_h")}${ul(M.cad)}
    ${H("limits", "open_h")}${ul(M.open)}
    <h2 id="versions">${esc(L("mv_h"))}</h2>${table(L("mv_cols"), (D.methods || []).slice().reverse().map((m) => `<tr><td class="mono">v${esc(m.version)}</td><td class="mono">${dayCell(fmtDate(m.date))}</td><td>${esc(T(m))}</td></tr>`).join(""), "mvt")}
    <p><a href="${D.base}data/method-versions.csv">${esc(L("mv_dl"))}</a> · <a href="${D.base}data/stage-history.csv">${esc(L("hist_dl"))}</a></p>
    <h2 id="dates">${esc(L("dates_h"))}</h2>${ul(L("dates")(fmtDate(D.asof), fmtDate(D.checked)))}
    ${cite}
    <p>${esc(M.rules_link)}${SEP(M.rules_link)}<a href="${blob("docs/stages.md")}" target="_blank" rel="noopener" class="mono">docs/stages.md</a></p>`)}
  </article></section>`;
}
/* the counting behind the home page's three figures, moved off the home page; numbers from headline() in build_site.py */
function numbersHTML() {
  const H = D.head; if (!H) return "";
  DF.kpi = kpiDefs(H);
  const stages = [...new Set(H.big.map((b) => b.stage))];
  const bigLine = stages.map((st) => esc(L("big")(list(H.big.filter((b) => b.stage === st).map((b) => b[lang] || b.en)), st, "\u0001")).replace("\u0001", stageTerm(st))).join(lang === "zh" ? "" : " ");
  const nn = list(H.not_nat.map((b) => b[lang] || b.en)), ne = list((H.nat_extra || []).map((b) => b[lang] || b.en));
  /* the sentence names both differences, and only when they add up */
  const migOk = H.nat_mig !== H.default && H.nat_mig === H.default - H.not_nat.length + (H.nat_extra || []).length;
  return `<section class="numbers"><h2 id="numbers">${esc(L("nums_h"))}</h2><p>${bigLine}</p>
    <p>${esc(L("recon")(H.all, H.cats, H.top, H.use, H.default, H.optin, H.usable_top.length))}</p>
    <ul>${H.dated < H.use ? `<li>${esc(L("recon_dates")(H.dated, H.use))}</li>` : ""}${migOk ? `<li>${esc(L("recon_mig")(H.nat_mig, H.default, ne, (H.nat_extra || []).length, nn, H.not_nat.length))}</li>` : ""}<li>${esc(DF.kpi.x)}</li></ul>
    <p>${esc(L("scope_eyebrow")(H.top, fmtDate(D.mcap_date || D.checked)))}${lang === "zh" ? "。" : ". "}${esc(L("who"))}</p></section>`;
}
/* the glossary (data/glossary.json): on /questions/ since 0.7.4 §6.4; the method page keeps the #terms anchor with a link to it */
const foldBtn = (n) => `<button type="button" class="tb-x" aria-expanded="false" aria-label="${esc(L("tb_x")(n))}">${ICON_CHEV}</button>`; /* 0.7.63: what opens a line of a list on a phone; not there on a desk */
const glossHTML = () => (D.gloss || []).length ? `<section class="layer how" id="terms"><div class="sec-h"><div class="h2row"><h2>${esc(L("gl_h"))}</h2></div></div>
    <div class="tscroll"><table class="scale gl-t"><thead><tr><th scope="col">${esc(L("gl_cols")[0])}</th><th scope="col">${esc(L("gl_cols")[1])}</th></tr></thead><tbody>${D.gloss.map((g) => `<tr><th scope="row"><span>${esc(g.t)}</span>${foldBtn(g.t)}</th><td>${esc(g.d)}</td></tr>`).join("")}</tbody></table></div></section>` : "";
function renderMethod() {
  chrome("method");
  const ec = ((D.extra || {}).pages || []).find((x) => x.slug === "edge-cases");
  const qp = ((D.extra || {}).pages || []).some((x) => x.slug === "questions");
  const gl = qp ? `<p class="go-line" id="terms"><a href="${href("questions/")}#terms">${esc(L("gl_h"))}\u00a0→</a></p>` : glossHTML();

  put("app", () => `<div class="page">${howHTML()}${ec ? `<p class="go-line"><a href="${href("edge-cases/")}">${esc(L("ec_more"))}\u00a0→</a></p>` : ""}${gl}
    ${submitBox()}</div>`);
  if (PRE) return;
  const openTo = () => { const t = HASH() && document.getElementById(decHash(HASH().slice(1))); const d = t && t.closest("details.m-more"); if (d && !d.open) { d.open = true; t.scrollIntoView(); hashOpened(d, () => { d.open = false; }); } };
  openTo(); addEventListener("hashchange", openTo);
}

/* ---------- about and disclaimer ---------- */
function renderAbout() {
  chrome("about");
  const urls = [URL_FIX, URL_SUBMIT, URL_ASK, URL_VULN, URL_MAIL];
  const sec = (id, h, body) => `<h2 id="${id}">${esc(h)}</h2>${body}`;
  const toc = [["who", "ab_who_h"], ["rating", "ab_how_h"], ["review", "ab_review_h"], ["funding", "ab_money_h"], ["disclosure", "ab_disc_h"], ["contact", "ab_contact_h"]];
  put("app", () => `<div class="page"><section class="how"><article class="prose">
    <h1>${esc(L("ab_title"))}</h1>
    ${tocNav(toc.map(([id, k]) => [id, L(k)]))}
    ${sec("who", L("ab_who_h"), `<p>${esc(L("about_who"))}</p><p class="about-l"><span>${esc(L("about_links"))}${CO()}</span><a href="https://github.com/Balance0014" target="_blank" rel="noopener">GitHub · Balance0014\u00a0↗</a><a href="${URL_X}" target="_blank" rel="noopener">X · @balance0014\u00a0↗</a></p>`)}<!--pg-share-->
    ${sec("rating", L("ab_how_h"), `<p>${esc(L("ab_how")(D.method))}${SEP(L("ab_how")(D.method))}<a href="${href("method/")}">${esc(L("nav_method"))}\u00a0→</a></p>`)}
    ${sec("review", L("ab_review_h"), `<p>${esc(L("ab_review"))}${SEP(L("ab_review"))}<a href="${URL_REC}" target="_blank" rel="noopener">${esc(L("ct_log"))}\u00a0↗</a></p>`)}
    ${sec("funding", L("ab_money_h"), `<p>${esc(L("about_money"))}</p>`)}
    ${sec("disclosure", L("ab_disc_h"), `<p>${esc(L("ab_disc"))}</p>`)}
    ${sec("contact", L("ab_contact_h"), `<p>${esc(L("ab_public"))}${SEP(L("ab_public"))}<a href="${href("fix/")}">${esc(L("ab_go_fix"))}\u00a0→</a> · <a href="${href("changes/")}">${esc(L("nav_changes"))}\u00a0→</a></p>
      <p>${esc(L("ab_private"))}</p>
      <div class="contacts">${L("ct").map(([h, sub], i) => `<a class="card ct" href="${urls[i]}"${urls[i] === URL_MAIL ? "" : ' target="_blank" rel="noopener"'}><b>${esc(h)}${urls[i] === URL_MAIL ? "" : '\u00a0<span aria-hidden="true">↗</span>'}</b><span>${esc(sub)}${urls[i] === URL_MAIL ? `${lang === "zh" ? "" : " "}<span translate="no">${MAIL}</span>` : ""}</span></a>`).join("")}</div>`)}
    <p class="note-small"><a href="${href("disclaimer/")}">${esc(L("nav_disc"))}\u00a0→</a></p>
  </article></section></div>`);
}
function renderDisclaimer() {
  chrome("disclaimer");
  const ds = L("ds").map(([h, p], i) => [h, p, `d${i + 1}`]); ds.splice(2, 0, [L("ab_disc_h"), L("ab_disc"), "disclosure"]); /* the same sentence as on the page about us (0.7.54) */
  put("app", () => `<div class="page"><section class="how"><article class="prose">
    <h1>${esc(L("ds_title"))}</h1>
    ${ds.length > 2 ? tocNav(ds.map(([h, , id]) => [id, h])) : ""}<!--pg-share-->
    ${ds.map(([h, p, id]) => `<h2 id="${id}">${esc(h)}</h2>${[].concat(p).map((x) => `<p>${esc(x)}</p>`).join("")}`).join("")}
    <p class="note-small"><a href="${href("about/")}">${esc(L("nav_about"))}\u00a0→</a> · <a href="${href("method/")}">${esc(L("nav_method"))}\u00a0→</a></p>
  </article></section></div>`);
}

/* ---------- text pages (data/pages/*.json): headings, paragraphs, lists and notes, in the page's language ---------- */
/* a link to this site, written in the data as its public address, opens relative to wherever this copy is served
   (a preview, an archived version), not on the public site */
/* a link to this site: a page opens in the reader's language, a file (openapi.json) at its one address */
/* 0.7.31: the address check's form (/quantum-address-check/), written into the page so it is there before any script; address.js
   answers it. The box has no name and the form has nowhere to go (method="dialog" outside a dialog does nothing), so an address
   can never end up in our address bar, with or without the script; and no spelling service, autofill or keyboard learns it. An iPhone offers "AutoFill Contact" over any box whose words say name or address, whatever its type (0.7.44, on a real one): this one has to say address; no other box does */
const toolHTML = (u) => `<form class="adr" id="adr" method="dialog" novalidate><label class="adr-l" for="adr-in">${esc(u.label)}</label><div class="adr-row"><input id="adr-in" type="text" enterkeyhint="go" placeholder="${esc(u.ph)}" aria-describedby="adr-key adr-who" ${RAW}><button type="submit" class="btn primary">${esc(u.go)}</button></div>
    <p class="adr-ex" id="adr-ex">${esc(u.ex)}${lang === "zh" ? "" : " "}${u.exs.map((x) => `<button type="button" class="btn" data-a="${esc(x.a)}">${esc(x.t)}</button>`).join(" ")}</p>
    <p class="adr-m" id="adr-m" role="status"></p><p class="adr-key" id="adr-key">${esc(u.key)}</p><p class="note-small" id="adr-who">${esc(u.who)}${lang === "zh" ? "" : " "}<a href="#privacy">${esc(u.whol)}</a></p><noscript><p class="note-small">${esc(u.nojs)}</p></noscript></form><div id="adr-out"></div><!--pg-share-->`;
const siteLink = (u) => { if (!D.public_root || !u.startsWith(D.public_root)) return null; const r = u.slice(D.public_root.length); return /\.[a-z]+(#|$)/.test(r) || r.startsWith("zh/") ? D.base + r : href(r); };
const QL_IC = Object.fromEntries(Object.entries({
  wallet: '<rect x="2" y="4" width="12" height="9.5" rx="2"/><path d="M4 4V3.2A1.2 1.2 0 0 1 5.2 2H11v2M10.5 8.8h1"/>', cli: '<rect x="1.8" y="2.5" width="12.4" height="11" rx="2"/><path d="m4.5 6 2 2-2 2M8.5 10.2h3"/>',
  sdk: '<path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5"/>', none: '<circle cx="8" cy="8" r="6"/><path d="M5.5 8h5"/>', key: '<path d="M13.5 6.5A5.7 5.7 0 0 0 3 5.6M3 2.8v2.9h2.9M2.5 9.5A5.7 5.7 0 0 0 13 10.4m0 2.8v-2.9h-2.9"/>', move: '<path d="M2.5 8h11M9.5 4l4 4-4 4"/>',
}).flatMap(([k, d]) => (k === "wallet" ? ["wallet", "wallet3"] : [k]).map((n) => [n, `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`])));
/* what a holder does with the coins already held */
const oldCoins = (v) => { const [k, m, or] = L("ql_old"), one = (i, t) => `<span class="nb-w">${QL_IC[i]}${esc(t)}</span>`; return v === "in_place" ? one("key", k) : v === "new_address" ? one("move", m) : !v ? esc(L("no_rec")) : `${one("key", k)} <i>${esc(or)}</i> ${one("move", m)}`; };
/* 0.7.67 (the owner, 31 December: a source stands beside what a reader decides by, and only the most direct one): the background ones, at the foot of the page, each with what it is for */
const moreSrc = (xs) => xs && xs.length ? `<details class="dsc more-src"><summary>${esc(L("ms_h"))}${ICON_CHEV}</summary><ul>${xs.map((x) => `<li>${esc(x.for)}${CO()}<a href="${esc(x.href)}" target="_blank" rel="noopener">${x.lang ? `<span lang="${x.lang}" translate="no">${esc(x.text)}</span>` : esc(x.text)}\u00a0↗</a></li>`).join("")}</ul></details>` : "";
function renderProse() {
  const d = D.doc;
  chrome(d.slug);
  /* a list item may carry the sources of its one statement: bracketed links after it, as the data writes them */
  const [bo, bc, sp] = lang === "zh" ? ["〔", "〕", "<wbr>"] : ["[", "]", " "]; /* <wbr>: Safari does not break a line between two pieces that each hold together */
  const srcA = (a) => { const own = siteLink(a.href); return own ? `<a href="${esc(own)}">${esc(a.text)}</a>` : `<a href="${esc(tplZh(a.href))}" target="_blank" rel="noopener">${esc(a.text)}</a>`; };
  const named = (x) => !(x.chain && x.chain.own) ? (x.chain ? chainIcon(x.chain, 20) + " " : "") + esc(x.text) : x.text.startsWith(x.chain.name) ? `<a class="li-c" href="${href(`chains/${x.chain.id}/`)}">${chainIcon(x.chain, 20)}<span>${esc(x.chain.name)}</span></a>${esc(x.text.slice(x.chain.name.length))}` : `<a class="li-c" href="${href(`chains/${x.chain.id}/`)}" aria-label="${esc(x.chain.name)}">${chainIcon(x.chain, 20)}</a>${esc(x.text)}`; /* 0.7.41, 0.7.43: a row about one chain leads to that chain's page by its mark and its name */
  /* 0.7.67: a source stands after the words it is for (`after`), or is the link on a name in the sentence (`on`); one that says neither stands at the end */
  const srcIn = (h, src) => { const br = (a) => `${sp}<span${lang === "zh" ? ' class="nb-l"' : a.text.length > 28 ? "" : ' class="nb-w"'}>${bo}${srcA(a)}${bc}</span>`, put1 = (a, w, f) => { const i = h.lastIndexOf(esc(w)); if (i < 0) return false; h = h.slice(0, i) + f(esc(w)) + h.slice(i + esc(w).length); return true; };
    const end = (src || []).filter((a) => !(a.on ? put1(a, a.text, () => srcA(a)) : a.after && put1(a, a.after, (w) => w + br(a)))); return h + end.map(br).join(""); };
  const li = (x) => typeof x === "string" ? esc(x) : srcIn(named(x), x.src); /* 0.7.28: a bracketed link is one piece ("〔出 / 处〕" broke across lines on a phone); a long one breaks between its words, or it runs past the edge of a phone (0.7.31), in Chinese every one goes to the next line whole when it fits there: browsers left the closing bracket alone at the start of a line, and Safari broke inside a nowrap piece (0.7.43) */
  /* 0.7.31 (P215): the list page's cards (logo, name, signature) and rows (with what to turn it on, what to do with the coins already held) */
  const coin = (x) => `<a class="qls-c" href="${esc(siteLink(x.href))}">${chainIcon(x.chain, 32)}<span><b>${esc(x.name)}</b><small>${esc(x.sig)}</small></span></a>`;
  const rows = (b) => `<div class="qls-t"><div class="qls-h" aria-hidden="true">${L("ql_h").map((x) => `<span>${esc(x)}</span>`).join("")}</div><ul>${b.rows.map((x) => `<li>${coin(x)}<div class="qls-w"><span class="vh">${esc(L("ql_h")[1])}${CO()}</span><b class="qls-k k-${x.tool.kind}">${QL_IC[x.tool.kind]}${esc(L("ql_kind")[x.tool.kind])}</b><a href="${esc(x.tool.url)}" target="_blank" rel="noopener">${esc(x.tool.text)}\u00a0↗</a></div><div class="qls-o"><span class="qls-ol">${esc(L("ql_old_l"))}</span>${oldCoins(x.old)}</div></li>`).join("")}</ul></div>`;
  const hy = (t) => esc(t).replace(/[A-Za-z]+-[A-Za-z]+/g, '<span class="nb-w">$&</span>').replace(/，([^，]{1,6})$/, '，<span class="nb-w">$1</span>'); /* a narrow box: "opt-" ended one line and "in" began the next; 「有工」「具」 */
  const bar = (x) => `<p class="qls-lead">${esc(x.lead)}${CO()}</p><nav class="qls-bar" aria-label="${esc(x.lead)}">${x.parts.map((p, i) => `<a href="#${p.id}" class="p${i}" style="flex-grow:${p.n}"><b>${p.n}</b><span>${hy(p.a)}<small>${hy(p.b)}</small></span></a>`).join("")}</nav>`;
  /* 0.7.31: a coin with the two answers about it side by side (the privacy coins); a list in which every line is about one chain has the marks for bullets */
  const coinRow = (b) => `<div class="qa-coin">${coin(b.coin)}<ul>${b.list.map((x) => `<li>${li(x).replace(/^[^：:<]+[：:]/, "<b>$&</b>")}</li>`).join("")}</ul></div>`;
  /* 0.7.56: a table of facts; on a phone each row is a card, its cells named by their column */
  const named1 = (x) => { let h = esc(x.t); const rest = x.by.filter((a) => { const w = esc(a.text), i = h.replace(/<a\b.*?<\/a>/g, (m) => "\0".repeat(m.length)).indexOf(w); if (i < 0) return true; h = h.slice(0, i) + srcA(a) + h.slice(i + w.length); return false; }); return h + rest.map((a) => `${sp}<span class="nb-l">${bo}${srcA(a)}${bc}</span>`).join(""); };
  const cellT = (x) => typeof x === "string" ? dayCell(x) : x.by ? named1(x) : x.t == null ? x.src.map(srcA).join(" · ") : `${x.chain ? (x.chain.own === false ? `<span class="li-c">${chainIcon(x.chain, 20)}<span>${esc(x.t)}</span></span>` : `<a class="li-c" href="${href(`chains/${x.chain.id}/`)}">${chainIcon(x.chain, 20)}<span>${esc(x.t)}</span></a>`) : x.href ? srcA({ href: x.href, text: x.t }) : esc(x.t)}${x.sub ? `<small>${esc(x.sub)}</small>` : ""}${(x.src || []).map((a) => `${sp}<span class="nb-l">${bo}${srcA(a)}${bc}</span>`).join("")}`;
  /* 0.7.63: two short lists under a row take its whole width; inside its first cell they were a strip twenty lines tall on a desk */
  const twoT = (r, n) => r.filter((x) => x.two).map((x) => `<tr role="row" class="tb-c tb-n"><td role="cell" colspan="${n - 1}"><div class="tb-two">${x.two.map(([h, w]) => `<div><b>${esc(h)}</b><p>${esc(w)}</p></div>`).join("")}</div></td></tr>`).join("");
  const plainT = (x) => typeof x === "string" ? x : x.t || "", cellK = (x) => { const w = cellT(x), k = esc(plainT(x)); return w.startsWith(k) ? `<span class="tb-a">${k}</span>${w.slice(k.length)}` : `<span class="tb-a">${w}</span>`; };
  /* `group`: several rows of one chain stand under its name and mark, said once; `mute`: columns a phone shows without their name (the words say it) */
  /* `fold` (0.7.63): the column that answers. On a phone a row is one line, the name and that answer, and the rest opens under it; on a desk nothing changes */
  const table = (t) => {
    const fo = t.fold;
    const of1 = (r) => t.group && r[0].chain ? r[0].chain.id : null, mute = new Set(t.mute || []);
    const first = t.rows.map((r, i) => !i || of1(r) == null || of1(r) !== of1(t.rows[i - 1])), last = (i) => { let j = i + 1; while (j < t.rows.length && !first[j]) j++; return j - i; }, wide = (x) => String(x).length >= 140, span = (n) => last(n) + t.rows.slice(n, n + last(n)).reduce((k, q) => k + q.filter((x) => x.two).length, 0); /* a phone gives such a cell the whole row */
    const many = (rs) => { const w = [...new Set(rs.map((q) => plainT(q[fo])))]; return w.length === 1 ? w[0] : L("tb_n")(rs.length); }; /* several rows of one chain: their one answer, or that it depends */
    const openB = (name, w) => `<button type="button" class="tb-x" aria-expanded="false" aria-label="${esc(L("tb_x")(name) + (w ? CO() + w : ""))}">${w ? `<span>${esc(w)}</span>` : ""}${ICON_CHEV}</button>`; /* what it shows is part of its spoken name */
    return `<table class="tb-f tb-${t.cols.length}${t.cls ? ` tb-${t.cls}` : ""}${fo ? ` tb-fold tb-f${fo}" data-h="${esc(t.cols[fo])}` : ""}" role="table"><thead role="rowgroup"><tr role="row">${t.cols.map((h) => `<th role="columnheader" scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody role="rowgroup">${t.rows.map((r, n) => `<tr role="row"${first[n] && !wide(r[1]) && !(fo && last(n) > 1) ? "" : ` class="${[first[n] ? "" : "tb-c", wide(r[1]) ? "tb-w" : "", fo && first[n] && last(n) > 1 ? "tb-g" : ""].filter(Boolean).join(" ")}"`}${r[0].id ? ` id="${r[0].id}"` : ""}>${r.map((x, i) => i ? `<td role="cell"${fo === i ? ' class="tb-k"' : ""}${mute.has(i) ? fo && fo !== i ? ` data-f="${esc(t.cols[i])}"` : "" : ` data-l="${esc(t.cols[i])}"`}><div>${fo === i ? cellK(x) : cellT(x)}</div></td>` : first[n] ? `<th role="rowheader" scope="row"${span(n) > 1 ? ` rowspan="${span(n)}"` : ""}>${cellT(x)}${fo ? openB(x.t || x, last(n) > 1 ? x.many || many(t.rows.slice(n, n + last(n))) : "") : ""}</th>` : "").join("")}</tr>${twoT(r, t.cols.length)}`).join("")}</tbody></table>`;
  };
  /* 0.7.60: /topics/: a card for each question; the whole card is the link. The covers are drawings of our own (scripts/covers.py) */
  const cover = (s) => s.replaceAll("%BASE%", D.base);
  const topics = (xs) => `<ul class="tpc">${xs.map((x) => `<li><a class="tpc-a" href="${esc(siteLink(x.href))}">${cover(x.cover)}<span class="tpc-k">${esc(x.k)}</span><h2>${esc(x.q)}</h2>${Array.isArray(x.a) ? `<p class="tpc-r">${cases(x.a, false)}</p>` : `<p>${esc(x.a)}</p>`}<span class="tpc-d">${esc(x.d)}</span></a></li>`).join("")}</ul>`;
  const usDay = (g) => g.map((x) => x.d).sort().pop();
  const usList = (b) => b.usage.map((g, i) => `<h3 class="us-h3">${esc(L("us_g")[i])} </h3>${upd("day", usDay(g.filter((x) => x.every === "day")))}<ol class="us-l">${g.map((x) => { const w = [x.tip ? T(x.tip) : "", x.every === "week" ? upText("week", x.d) : x.d === usDay(g) ? "" : fmtDate(x.d), ...usBits({ ...x, active: 0, pct: x.txs ? x.pct : null }, x)].filter(Boolean).join(" · "); return `<li><a class="li-c" href="${chainURL(x.id)}">${chainIcon(x, 24)}<span>${esc(x.name)}</span></a><b>${esc(N0(x.n))}</b>${w ? `<small>${esc(w)}</small>` : ""}</li>`; }).join("")}</ol>`).join("") + b.no.map((g) => `<p class="us-x"><b>${esc(T(g.t))}</b></p><p class="us-c">${g.of.map((x) => `<a class="li-c" href="${chainURL(x.id)}">${chainIcon(x, 24)}<span>${esc(x.name)}</span></a>`).join(" ")}</p>`).join("");
  const byCoin = (b) => !b.ordered && b.list.length > 1 && b.list.every((x) => x.chain);
  /* 0.7.41: a folded list says its rule and names its chains; the rows, with their marks (65 KB), come when it is opened */
  const block = (b) => b.fold ? `<details class="dsc fold-l"><summary><span><b>${esc(b.label)}</b>${CO()}${b.list.map((x) => esc(x.chain.name)).join(lang === "zh" ? "、" : ", ")}</span>${ICON_CHEV}</summary>${block({ list: b.list })}</details>` : b.topics ? topics(b.topics) : b.cards ? `<ul class="qls-cards">${b.cards.map((x) => `<li>${coin(x)}</li>`).join("")}</ul>` : b.rows ? rows(b) : b.table ? table(b.table) : b.usage ? usList(b) : b.coin ? coinRow(b) : b.p ? `<p>${b.label ? `<b>${esc(b.label)}</b>${SEP(b.label)}` : ""}${srcIn(esc(b.p), b.src)}</p>` : b.list ? `${b.label ? `<p class="ul-l"><b>${esc(b.label)}</b></p>` : ""}${b.ordered ? `<ol class="ol-n">` : byCoin(b) ? `<ul class="by-coin">` : "<ul>"}${b.list.map((x) => `<li>${li(x)}</li>`).join("")}${b.ordered ? "</ol>" : "</ul>"}`
    : b.links ? `<p class="row-btns">${b.label ? `<b class="rb-l">${esc(b.label)}</b>` : ""}${b.links.map((a) => { const own = siteLink(a.href); return own ? `<a class="btn" href="${esc(own)}">${a.mark ? chainIcon(a.mark, 20) : ""}<span>${esc(a.text)}${SEP(a.text) ? "\u00a0" : ""}→</span></a>` : `<a class="btn" href="${esc(tplZh(a.href))}" target="_blank" rel="noopener"><span>${esc(a.text)}\u00a0↗</span></a>`; }).join("")}</p>` : `<p class="note-small">${esc(b.note)}</p>`;
  const heads = d.sections.filter((x) => x.h && x.toc !== false);
  const toc = heads.length > 2 && !d.bar ? /* the bar's three parts lead to their lists */ tocNav([...heads.map((x) => [x.id, x.h]), ...(d.slug === "questions" ? [["terms", L("gl_h")]] : [])], d.slug === "questions" ? " toc-w" : "") : ""; /* 0.7.14: on a phone the questions are scanned as headings, with no list of them above; 0.7.32: a computer has them at the right, where the page stood empty */
  /* a topic reads as an article: its kind, the question, the answer, a line with the day, the time it takes and Share, its cover, the text */
  const day = d.updated ? `<p class="pg-date">${esc(L("tp_updated")(fmtDate(d.updated)))}</p>` : d.checked ? `<p class="pg-date">${esc(d.checked)}${d.checked_def ? info(d.checked_def, d.checked) : ""}</p>` : "";
  const lead = d.lede ? `<p class="lede" data-desc>${d.lede_rows ? cases(d.lede_rows, true) : esc(d.lede)}</p>` : "", folded = d.bar ? `<details class="dsc qls-txt"><summary>${esc(d.bar.text)}${ICON_CHEV}</summary>${lead}</details>` : "";
  const head = d.topic ? `${d.bar ? bar(d.bar) : lead}<div class="art-by">${day}<!--pg-share--></div>${cover(d.cover)}${folded}` : d.bar ? `${bar(d.bar)}<div class="qls-r">${folded}<!--pg-share--></div>` : lead;
  put("app", () => `<div class="page${d.topic ? " art" : d.slug === "topics" ? " tpp" : ""}">${d.topic ? `<div class="crumb"><a href="${href("topics/")}">← ${esc(L("nav_topics"))}</a></div>` : ""}<section class="how"><article class="prose${d.bar ? " qlist" : ""}">
    ${d.topic ? `<p class="art-k">${esc(d.kind)}</p>` : ""}<h1>${esc(d.title).replace(/（[^）]*）$|\([^)]*\)$/, '<span class="nb-w">$&</span>').replace(/^[^？]+？(?=.)/, '<span class="nb-q">$&</span>') /* the question on its own line(s), the month in brackets whole */}</h1>${head}${d.nums ? `<ul class="nums">${d.nums.map((x) => { const own = siteLink(x.href); return `<li><a href="${esc(own || x.href)}"${own ? "" : ' target="_blank" rel="noopener"'}><b>${esc(x.n)}</b><span>${hy(x.t)}<small>${hy(x.s)}</small></span></a></li>`; }).join("")}</ul>` : ""}${d.tool ? toolHTML(d.ui) : ""}
    ${d.topic ? "" : day}${toc}
    ${d.sections.map((x, i) => `${x.h ? `<h2 id="${x.id}"${x.marks ? ' class="h-mk"' : ""}>${(x.marks || []).map((m) => chainIcon(m, 24)).join("")}${hT(x.h)}</h2>` : `<div id="${x.id}"></div>`}${x.tl ? `<p class="m-tl">${esc(x.tl)}</p>` : ""}${x.body.map(block).join("")}${i === d.sections.length - 1 && !d.lede ? "<!--pg-share-->" : ""}`).join("")}
    ${d.slug === "questions" ? glossHTML() : ""}${moreSrc(d.more)}
    <p class="note-small"><a href="${href("about/")}">${esc(L("nav_about"))}\u00a0→</a> · <a href="${href("method/")}">${esc(L("nav_method"))}\u00a0→</a></p>
  </article></section></div>`);
}

/* ---------- one card for every chart (0.7.15) ----------
   Every chart popup is made here, in the same order: the date, the number, the change on the period before (arrow and percent),
   the rank, one plain line when the value is unusual, one thin bar of the parts, and what happened (with its source). A card
   with none of change, rank, unusual line, parts or event is not made: a popup that only repeats the label says nothing new.
   o: ci the chain it is about (its mark and name head the card), t any other heading; d title or date; v the number (text), u its unit; chg {p percent (number or null), vs what it is measured against};
   rank "7th of 36"; hi the unusual line; x one more plain line; bar [[label, count, colour]]; ev [{t short name, w what, url, href}] */
const pctTxt = (p) => `${N0(Math.abs(p))}%`;
const cardArrow = (up) => `<svg class="pqc-ar" viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path d="${up ? "M5 1.5 9 8.5H1z" : "M5 8.5 1 1.5h8z"}"/></svg>`;
function cardHTML(o) {
  const hasChg = !!o.chg && o.chg.p != null, bar = o.bar && o.bar.reduce((n, b) => n + b[1], 0) > 0 ? o.bar : null, evs = (o.ev || []).filter(Boolean);
  if (!hasChg && !o.rank && !o.hi && !bar && !evs.length) return ""; /* a line of plain extra text alone is no reason for a popup */
  const kinds = [hasChg && "chg", o.rank && "rank", bar && "share", evs.length && "event"].filter(Boolean).join(" ");
  const tot = bar ? bar.reduce((n, b) => n + b[1], 0) : 0, pc = bar ? bar.map((b) => Math.round(b[1] / tot * 100)) : [];
  const up = hasChg && o.chg.p >= 0;
  return `<div class="pqc" data-pqc="${kinds}">
    ${o.t ? `<div class="pqc-t">${o.c || o.ci ? chainLab(o.c || chainById(o.ci), 18) : esc(o.t)}</div>` : ""}<div class="pqc-d">${esc(o.d)}</div>
    ${o.v != null ? `<div class="pqc-v"><b class="num">${esc(o.v)}</b>${o.u ? `<span>${esc(o.u)}</span>` : ""}</div>` : ""}
    ${hasChg ? `<div class="pqc-c ${up ? "up" : "down"}">${cardArrow(up)}<b>${esc((up ? "+" : "−") + pctTxt(o.chg.p))}</b><span>${esc(o.chg.vs)}</span><span class="vh">${esc(L("at_c_ar")[up ? "up" : "down"])}</span></div>` : ""}
    ${o.rank ? `<div class="pqc-r">${esc(o.rank)}</div>` : ""}
    ${o.hi ? `<div class="pqc-h">${esc(o.hi)}</div>` : ""}
    ${o.x ? `<div class="pqc-x">${esc(o.x)}</div>` : ""}
    ${bar ? `<div class="pqc-b" role="img" aria-label="${esc(bar.map((b, i) => `${b[0]} ${o.bn ? b[1] : `${pc[i]}%`}`).join(", "))}">${bar.map((b) => b[1] ? `<i style="flex:${b[1]};background:${b[2]}"></i>` : "").join("")}</div><div class="pqc-bl" aria-hidden="true">${bar.map((b, i) => b[1] ? `<span><i style="background:${b[2]}"></i>${esc(b[0])} ${o.bn ? b[1] : `${pc[i]}%`}</span>` : "").join("")}</div>` : ""}
    ${evs.map((e) => `<div class="pqc-e"><span class="pqc-eh">${esc(o.evh || "")}</span><b>${esc(e.t)}</b>${e.w ? `<p>${esc(e.w)}</p>` : ""}<span class="pqc-el">${e.href ? `<a href="${esc(e.href)}">${esc(L("at_c_more"))} ↓</a>` : ""}${e.url ? `<a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(L("at_c_src"))}\u00a0↗</a>` : ""}</span></div>`).join("")}
  </div>`;
}
/* "unusual", said in plain words in two cases only: the most since an earlier period, or at least twice the average of the year before.
   vals: numbers, null where a period must not count (flagged, unfinished); k the index; gap how far back the last higher one must be to be worth
   saying; yr the periods in a year; lbl(j) names period j; hi0 the line when nothing before it is higher; x(n) the line for "n times the average" */
function pqUnusual(vals, k, o) {
  const t = vals[k]; if (t == null) return "";
  let j = k - 1; while (j >= 0 && (vals[j] == null || vals[j] < t)) j--;
  if (j < 0) return k >= o.gap ? o.hi0 : "";
  if (k - j >= o.gap) return L("at_c_hi")(o.lbl(j));
  const base = vals.slice(Math.max(0, k - o.yr), k).filter((v) => v != null);
  if (base.length >= o.yr / 2) { const avg = base.reduce((n, v) => n + v, 0) / base.length; if (avg && t >= 2 * avg) return o.x((t / avg).toFixed(1)); }
  return "";
}
/* where a card sits on a desktop: beside the line, on a side with room (a phone docks it under the chart). It never covers the point it is about (keep: its flag with the
   leader) nor the time axis (axis: the plot's bottom edge), and it keeps clear of the last-7-days reading (soft) when any size of it can: as it is, wider, or wider without the
   events' long text, which the list under the chart has too. All in px of the chart's box */
const cardBeside = (tip, box, { x, keep = [], soft = [], axis }) => { const W = box.clientWidth, l = Math.min(x, ...keep.map((k) => k.l)) - 12, r = Math.max(x, ...keep.map((k) => k.r)) + 12, side = Math.floor(Math.max(l, W - r));
  const SIZES = [[268, false], [400, false], [400, true]], size = ([w, brief]) => { tip.style.width = Math.min(w, side) + "px"; tip.classList.toggle("brief", brief); };
  const spots = () => { const w = tip.offsetWidth, h = tip.offsetHeight, low = axis - 6 - h, o = [];
    for (const left of [r, l - w]) if (left >= 0 && left + w <= W) for (const t of [6, ...soft.map((b) => b.b + 6), low]) if (t <= low) o.push([left, t, soft.some((b) => left < b.r && left + w > b.l && t < b.b && t + h > b.t), t < 0]);
    return o; };
  let at = null, any = null;
  for (const s of SIZES) { size(s); const o = spots(); at = o.find((q) => !q[2] && !q[3]); if (at) break; any = any || [s, o.find((q) => !q[3])]; if (!any[1]) any = null; }
  if (!at && any) { size(any[0]); at = any[1]; }
  if (!at) at = spots()[0] || [0, axis - 6 - tip.offsetHeight];
  tip.style.left = at[0] + "px"; tip.style.top = at[1] + "px"; };
/* the point under the card: a line down the plot and a dot on the count. ys: the height of every point, written on the drawing by whoever drew it */
const curAt = (svg, X, i) => { const ln = svg.querySelector(".att-cur"), dot = svg.querySelector(".att-curd"); ln.setAttribute("x1", X); ln.setAttribute("x2", X); ln.style.opacity = .5;
  dot.setAttribute("cx", X); dot.setAttribute("cy", svg.dataset.ys.split(" ")[i]); dot.style.opacity = 1; };
const curOff = (box) => box.querySelectorAll(".att-cur, .att-curd").forEach((e) => { e.style.opacity = 0; });
const boxIn = (e, bx) => { const r = e.getBoundingClientRect(); return { l: r.left - bx.left, r: r.right - bx.left, t: r.top - bx.top, b: r.bottom - bx.top }; };
const ATT_CUR = (y1, y2, fill) => `<line class="att-cur" x1="0" x2="0" y1="${y1}" y2="${y2}" style="stroke:var(--ink-2);opacity:0"/><circle class="att-curd" cx="0" cy="0" r="4.5" style="fill:${fill};stroke:var(--surface);stroke-width:1.5;opacity:0;pointer-events:none"/>`;
/* the change on the period before, in percent; null when there is nothing to divide by */
const pctChange = (cur, prev) => (prev ? Math.round((cur - prev) / prev * 100) : null);
/* ---------- quantum attention (/attention/): posts on X per week mentioning quantum and crypto keywords ---------- */
const N0 = (n) => Math.round(n).toLocaleString("en-US");
const codeify = (s) => esc(s).replace(/`([^`]+)`/g, '<code translate="no">$1</code>'); /* `terms` in method text are search terms, shown as code */
const ordinal = (k) => k + (k % 100 >= 11 && k % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][k % 10] || "th");
const addDays = (d, k) => { const t = new Date(d + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + k); return t.toISOString().slice(0, 10); };
const ATT_C = { en: "var(--att-en)", zh: "var(--att-zh)", other: "var(--att-o)" };
/* the hatch for flagged weeks and the faded fill of the week still running, both from the theme's tokens */
const ATT_HATCH = `<pattern id="att-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" style="fill:var(--surface);fill-opacity:.55"/><line x1="0" y1="0" x2="0" y2="6" style="stroke:var(--ink-2);stroke-width:1.6"/></pattern>`;
/* the weekly chart as an SVG string: three stacked layers (English, Chinese, other languages), linear or log scale, numbered
   flags on the peaks (each links to its row in the table), flagged weeks striped, the week still running outlined with
   dashes, and the credit in the corner so a saved copy keeps it. rows: [week, en, zh, other, ratio, complete, flagged] */
const ATT_G = (Wd) => ({ Wd, Ht: 300, ml: Wd < 500 ? 38 : 48, mr: Wd < 500 ? 8 : 14, mt: 44, mb: 26 }); /* 0.7.39: the unit stands at the top of the y axis it belongs to; under the dates it read as the name of the time axis */
function attChart(rows, eps, log, Wd = 720, gran = "w", l7on = true, room = 0, strip = 0) {
  const G = ATT_G(Wd), { ml, mr, mb } = G, Ht = G.Ht + room + strip, mt = G.mt + room + strip, iw = Wd - ml - mr, ih = Ht - mt - mb;
  /* the rolling 7 days is a week-sized number: drawn on the weekly chart only */
  const L7 = gran === "w" && l7on && D.att && D.att.last7, tot = rows.map((r) => r[1] + r[2] + r[3]), mx = Math.max(...tot, L7 ? L7.all : 0, 1);
  /* linear: a round step (1, 2 or 5 times a power of ten) giving four or five gridlines; log: powers of ten */
  const step = (() => { const raw = mx / 4, p = Math.pow(10, Math.floor(Math.log10(raw))); return [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw); })();
  const lo = 10, top = log ? Math.pow(10, Math.ceil(Math.log10(mx))) : Math.ceil(mx / step) * step;
  const y = (v) => mt + ih - (log ? (Math.log10(Math.max(v, lo)) - Math.log10(lo)) / (Math.log10(top) - Math.log10(lo)) : v / top) * ih;
  const x = (i) => ml + (rows.length < 2 ? iw / 2 : i / (rows.length - 1) * iw);
  const ticks = log ? Array.from({ length: Math.log10(top) - 1 }, (_, k) => Math.pow(10, k + 2)) : Array.from({ length: Math.round(top / step) + 1 }, (_, k) => k * step);
  const layer = (from, to, c) => {
    const up = rows.map((r, i) => `${x(i).toFixed(1)},${y(to(r)).toFixed(1)}`), down = rows.map((r, i) => `${x(i).toFixed(1)},${y(from(r)).toFixed(1)}`).reverse();
    return `<path d="M${up.join("L")}L${down.join("L")}Z" style="fill:${c}"/>`;
  };
  /* one week's share of the area: from the midpoint with the week before to the midpoint with the week after */
  const col = (i) => { const a = Math.max(i - 1, 0), b = Math.min(i + 1, rows.length - 1), xa = (x(a) + x(i)) / 2, xb = (x(i) + x(b)) / 2, ya = (y(tot[a]) + y(tot[i])) / 2, yb = (y(tot[i]) + y(tot[b])) / 2, B = (mt + ih).toFixed(1);
    return `${xa.toFixed(1)},${B} ${xa.toFixed(1)},${ya.toFixed(1)} ${x(i).toFixed(1)},${y(tot[i]).toFixed(1)} ${xb.toFixed(1)},${yb.toFixed(1)} ${xb.toFixed(1)},${B}`; };
  const hatch = rows.map((r, i) => r[6] ? `<polygon class="att-flagged" points="${col(i)}" style="fill:url(#att-hatch)"/>` : "").join("");
  const L1 = rows.length - 1;
  const run = rows.length && !rows[L1][5] ? `<polygon class="att-run" points="${col(L1)}" style="fill:var(--surface);fill-opacity:.5;stroke:var(--ink-2);stroke-width:1.2;stroke-dasharray:4 3"/>` : "";
  const idx = Object.fromEntries(rows.map((r, i) => [r[0], i])), ek = (e) => gran === "m" ? (e.day || e.week).slice(0, 7) : gran === "d" ? (e.day || e.week) : e.week; /* a peak sits in the month (or day) of its peak day */
  /* the time axis: labels at month starts (or Mondays on a short stretch), as sparse as the width needs; the unit is named at the right end */
  const dnum = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +(d.slice(8, 10) || 1)) / 864e5, ym = (d) => +d.slice(0, 4) * 12 + +d.slice(5, 7) - 1;
  const pos = gran === "m" ? (d) => ym(d) - ym(rows[0][0]) + (+d.slice(8, 10) - 1) / 30 : (d) => (dnum(d) - dnum(rows[0][0])) / (gran === "w" ? 7 : 1);
  const lastD = gran === "m" ? rows[L1][0] + "-28" : gran === "w" ? addDays(rows[L1][0], 6) : rows[L1][0], firstD = gran === "m" ? rows[0][0] + "-01" : rows[0][0];
  const lab = (d, yr) => { const m = +d.slice(5, 7), y = d.slice(0, 4); return lang === "zh" ? (yr ? `${y} 年 ${m} 月` : `${m} 月`) : `${MON[m - 1]}${yr ? " " + y : ""}`; };
  let xt = [];
  const tpx = (t) => [...t].reduce((n, ch) => n + (/[\u3000-\u9fff]/.test(ch) ? 11 : 6.6), 0), tx = (d) => ml + pos(d) / Math.max(rows.length - 1, 1) * iw;
  const tfit = (d, t) => { const q = pos(d) / Math.max(rows.length - 1, 1), h = tpx(t) / 2; return q >= 0 && q <= 1 && tx(d) - h >= ml - 4 && tx(d) + h <= Wd - 2; }; /* a label centred near the left edge would run under the y-axis "0" (wider letters, as in Firefox's Chinese font): measured, not nudged */
  if (gran === "d" && rows.length <= 45) {
    const dl = (d, yr) => lang === "zh" ? `${yr ? d.slice(0, 4) + "年" : ""}${+d.slice(5, 7)}月${+d.slice(8, 10)}日` : `${+d.slice(8, 10)} ${MON[+d.slice(5, 7) - 1]}${yr ? " " + d.slice(0, 4) : ""}`, Y = (d) => d.slice(0, 4);
    for (let t = dnum(firstD); t <= dnum(lastD); t++) if (new Date(t * 864e5).getUTCDay() === 1) { const d = new Date(t * 864e5).toISOString().slice(0, 10); xt.push([d, dl(d)]); }
    /* 0.7.41: a stretch over the turn of a year, or in an earlier year, had no year on it ("29 Dec, 5 Jan"): it stands on the first Monday of the new year, else on the first one with room for it; a label it would run into is left out */
    if (Y(firstD) !== Y(lastD) || Y(lastD) !== Y(D.checked)) { const nw = xt.find(([d]) => Y(d) !== Y(firstD)), y1 = [nw, ...xt].find((a) => a && tfit(a[0], dl(a[0], 1)));
      if (y1) { const w = dl(y1[0], 1); xt = xt.filter(([d, t]) => d === y1[0] || Math.abs(tx(d) - tx(y1[0])) >= (tpx(t) + tpx(w)) / 2 + 8).map(([d, t]) => [d, d === y1[0] ? w : t]); } }
  }
  else {
    const months = []; for (let k = ym(firstD) + (gran === "m" || firstD.slice(8, 10) === "01" ? 0 : 1); k <= ym(lastD); k++) months.push(`${Math.floor(k / 12)}-${String(k % 12 + 1).padStart(2, "0")}-01`);
    const need = Math.min(tpx(lab("2025-01-01", true)) + 14, 68) /* 0.7.31: a year label and the month beside it fit in 68px; the Chinese one asked for more and lost its quarters on a phone */, step = [1, 2, 3, 6, 12, 24, 36].find((st) => months.length < 2 || (pos(months[Math.min(st, months.length - 1)]) - pos(months[0])) / Math.min(st, months.length - 1) * st / Math.max(rows.length - 1, 1) * iw >= (st >= 12 ? tpx("2025") + 14 : need)) || 36;
    const sel = months.filter((d) => step >= 12 ? +d.slice(5, 7) === 1 && (+d.slice(0, 4)) % (step / 12) === 0 : (ym(d) % step) === 0);
    xt = sel.map((d) => [d, step >= 12 ? d.slice(0, 4) : lab(d, +d.slice(5, 7) === 1 || (d === sel[0] && !(sel[1] && sel[1].slice(5, 7) === "01")))]);
  }
  xt = xt.filter(([d, t]) => tfit(d, t));
  /* flags closer than a flag's width are spread sideways, each with a leader to its week, so every one stays readable and tappable */
  const fl = eps.filter((e) => ek(e) in idx).map((e) => ({ e, i: idx[ek(e)], X: x(idx[ek(e)]) }));
  fl.forEach((f, k) => { f.cx = Math.max(f.X, k ? fl[k - 1].cx + 23 : ml + 12); }); /* the first flag stays clear of the y-axis labels */
  for (let k = fl.length - 1; k >= 0; k--) fl[k].cx = Math.min(fl[k].cx, k < fl.length - 1 ? fl[k + 1].cx - 23 : Wd - mr - 11);
  fl.forEach((f, k) => { f.lv = k && f.cx - fl[k - 1].cx < 24 && !fl[k - 1].lv ? 1 : 0; });
  /* the leader runs from the peak (P) up to the flag; a flag on the second height sits 24px higher */
  const fgeo = fl.map((f) => ({ cx: f.cx, X: f.X, P: Math.max(y(tot[f.i]), mt + 10), cy: Math.max(Math.max(y(tot[f.i]), mt + 10) - 22 - f.lv * 24, 13 + strip) }));
  /* a flag where the unit stands, right above the axis: the plot steps down a line and the unit goes above every flag */
  if (!strip && fgeo.some((f) => f.cx - 13 < 96 && f.cy - 13 < mt - 8)) return attChart(rows, eps, log, Wd, gran, l7on, room, 14);
  let LB = null; /* the last-7-days label's box, set when it is placed (below) */
  const flags = fl.map(({ e, i, X, cx, lv }) => { const P = Math.max(y(tot[i]), mt + 10), cy = Math.max(P - 22 - lv * 24, 13 + strip), C = cx.toFixed(1);
    return `<a href="#ev-${e.n}" aria-label="${esc(L("at_flag")(e.n, fmtDate(e.day)))}"><circle class="att-hit" cx="${C}" cy="${cy.toFixed(1)}" r="23" style="fill:transparent"/><line x1="${X.toFixed(1)}" x2="${C}" y1="${P.toFixed(1)}" y2="${(cy + 11).toFixed(1)}" style="stroke:var(--ink-3)"/><circle cx="${C}" cy="${cy.toFixed(1)}" r="11" style="fill:var(--surface);stroke:var(--ink-2)"/><text x="${C}" y="${(cy + 3.5).toFixed(1)}" text-anchor="middle" style="font:600 12px var(--f-mono);fill:var(--ink)">${e.n}</text></a>`; }).join("");
  const l7g = L7 ? (() => { const X = x(L1), Y = y(L7.all), fs = 13.5; /* the last 7 days: a dot at its count at the right edge, with the number */
      /* the two-line label goes left of the dot, at the first height that clears every flag; a halo keeps it readable over the layers */
      const lw = Math.max(N0(L7.all).length * fs * .62, [...L("at_mark")(fmtDate(L7.to))].reduce((n, ch) => n + (/[\u3000-\u9fff\uff00-\uffef]/.test(ch) ? 1 : .6) * (fs - 1.5), 0)) + 4, lh = fs * 2.6;
      const box = (t) => ({ l: X - 8 - lw, r: X - 8, t, b: t + lh });
      /* what the label must clear: each flag with its leader down to its peak, and the top of the layers under the label */
      const obst = fgeo.map((f) => ({ l: Math.min(f.cx, f.X) - 13, r: Math.max(f.cx, f.X) + 13, t: f.cy - 12, b: f.P }));
      /* a flag counts ten times the curve: when no height is clear, the label may cross the layers (its halo keeps it readable), never a flag */
      const over = (q) => obst.filter((o) => o.r > q.l && o.l < q.r && o.b > q.t && o.t < q.b).length * 10 + (rows.some((r, i) => x(i) > q.l - 2 && x(i) < q.r + 2 && y(tot[i]) < q.b + 2) ? 1 : 0);
      /* the preferred heights first, then every height down the plot in 4 px steps */
      const tops = [Y - fs - 1, Y - lh - 8, mt + 2, Y + 8, mt + ih - lh - 2, 2 + strip, ...Array.from({ length: Math.ceil(Ht / 4) }, (_, i) => 2 + strip + i * 4)].map((t) => Math.min(Math.max(t, 2 + strip), Ht - mb - lh));
      /* 0.7.25: on a log scale (which lifts the low weeks to the top), or when no height is clear, the plot steps down and the label sits above it, off the data */
      if (!room && (log || tops.every((t) => over(box(t))))) { LB = "up"; return ""; }
      const T = tops.find((t) => !over(box(t))) ?? tops.reduce((a, t) => (over(box(t)) < over(box(a)) ? t : a), tops[0]), halo = "paint-order:stroke;stroke:var(--surface);stroke-width:3px;stroke-linejoin:round";
      const lead = Math.abs(T + lh / 2 - Y) > lh ? `<line x1="${X.toFixed(1)}" x2="${X.toFixed(1)}" y1="${(T < Y ? T + lh : T).toFixed(1)}" y2="${(T < Y ? Y - 6 : Y + 6).toFixed(1)}" style="stroke:var(--ink-3);stroke-dasharray:2 2"/>` : ""; /* a far label points to its dot */
      LB = box(T); /* the watermark below steps aside for this box */
      return `<g class="att-l7">${lead}<circle class="att-pulse" cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="4.5" aria-hidden="true"/><circle cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="4.5" style="fill:var(--ink);stroke:var(--surface);stroke-width:1.5"/><text x="${(X - 8).toFixed(1)}" y="${(T + fs).toFixed(1)}" text-anchor="end" style="font:700 ${fs}px var(--f-mono);fill:var(--ink);${halo}">${N0(L7.all)}</text><text x="${(X - 8).toFixed(1)}" y="${(T + fs * 2.35).toFixed(1)}" text-anchor="end" style="font:500 ${fs - 1.5}px var(--f-body);fill:var(--ink-2);${halo}">${esc(L("at_mark")(fmtDate(L7.to)))}</text></g>`; })() : "";
  /* the watermark sits in the middle of the plot, under the data. No date of the data may put it under the last-7-days label or a flag: then it moves, to
     the nearest clear place (6 px steps up or down, 12 px sideways) */
  const wmAt = (() => {
    const s = Math.min((iw * .4) / WM_EM, ih * .5), hw = (s * WM_EM) / 2 + 2, wbox = (cx, cy) => ({ l: cx - hw, r: cx + hw, t: cy - s * .62, b: cy + s * .62 }), hit = (p, o) => o.r > p.l && o.l < p.r && o.b > p.t && o.t < p.b;
    const blocks = [...(LB && LB !== "up" ? [{ l: LB.l - 10, r: LB.r + 10, t: LB.t - 4, b: LB.b + 4, w: 100 }] : []), ...fgeo.map((f) => ({ l: Math.min(f.cx, f.X) - 13, r: Math.max(f.cx, f.X) + 13, t: f.cy - 12, b: f.P, w: 1 }))];
    const mid = [ml + iw / 2, mt + ih / 2, 0], spots = [];
    for (let dy = -ih; dy <= ih; dy += 6) for (let dx = -iw; dx <= iw; dx += 12) { const b = wbox(mid[0] + dx, mid[1] + dy); if (b.l >= ml && b.r <= ml + iw && b.t >= mt && b.b <= mt + ih) spots.push([mid[0] + dx, mid[1] + dy, dx * dx + dy * dy]); }
    spots.push(mid); spots.sort((p, q) => p[2] - q[2]);
    const score = (q) => blocks.reduce((n, o) => n + (hit(wbox(q[0], q[1]), o) ? o.w : 0), 0);
    return spots.find((q) => !score(q)) ?? spots.reduce((p, q) => (score(q) < score(p) ? q : p), mid);
  })();
  const svgOut = `<svg viewBox="0 0 ${Wd} ${Ht}" data-ys="${tot.map((v) => Math.round(y(v))).join(" ")}" role="group" aria-label="${esc(L("at_chart_alt")(fmtDate(firstD), fmtDate(lastD), L("at_ax")[gran]))}" style="font-family:var(--f-body)"><defs>${ATT_HATCH}</defs>
    ${ticks.map((v) => `<line x1="${ml}" x2="${Wd - mr}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" style="stroke:var(--line)"/><text x="${ml - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" style="font:500 12px var(--f-mono);fill:var(--ink-3)">${lang === "zh" && v >= 1e4 ? N0(v / 1e4) + " 万" : v >= 1e6 ? N0(v / 1e6) + "M" : v >= 1000 && lang !== "zh" ? N0(v / 1000) + "k" : N0(v)}</text>`).join("")}
    ${wmText(wmAt[0], wmAt[1], iw, ih)}
    ${layer(() => 0, (r) => r[1], ATT_C.en)}${layer((r) => r[1], (r) => r[1] + r[2], ATT_C.zh)}${layer((r) => r[1] + r[2], (r) => r[1] + r[2] + r[3], ATT_C.other)}${hatch}${run}
    ${xt.map(([d, t], k) => { const X = ml + pos(d) / Math.max(rows.length - 1, 1) * iw, an = X < ml + 22 ? "start" : "middle"; return `<text x="${X.toFixed(1)}" y="${Ht - 8}" text-anchor="${an}" style="font:500 12px var(--f-mono);fill:var(--ink-3)">${esc(t)}</text>`; }).join("")}
    <text class="att-ax" x="2" y="${strip ? 12 : mt - 14}" style="font:500 12px var(--f-body);fill:var(--ink-3)">${esc(L("at_ax")[gran])}</text>
    ${l7g}
    ${ATT_CUR(mt, mt + ih, "var(--ink)")}
    ${flags}
  </svg>`;
  return LB === "up" ? attChart(rows, eps, log, Wd, gran, l7on, 44, strip) : svgOut;
}
/* 欠账总表 §6.6 (12-09): monthly Wikipedia page views of the article on post-quantum cryptography (data/attention/wiki_monthly.json,
   scripts/wiki_views.py): how much the general public looks the subject up, next to the posts on X */
function wikiChart(W = 720) {
  const w = D.att && D.att.wiki, en = w && w.articles.find((a) => a.lang === "en");
  if (!en || !en.months.length) return "";
  const H = 190, ml = 48, mr = 12, mt = 14, mb = 26, iw = W - ml - mr, ih = H - mt - mb, rs = en.months, n = rs.length;
  const mx = Math.max(...rs.map((r) => r[1]), 1), p = Math.pow(10, Math.floor(Math.log10(mx / 4))), step = [1, 2, 5, 10].map((m) => m * p).find((v) => v >= mx / 4), top = Math.ceil(mx / step) * step;
  const x = (i) => ml + (n < 2 ? iw / 2 : (i / (n - 1)) * iw), y = (v) => mt + ih - (v / top) * ih;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, k) => k * step);
  const line = rs.map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(r[1]).toFixed(1)}`).join("");
  const yrs = rs.map((r, i) => [r[0], i]).filter(([m]) => m.endsWith("-01") && +m.slice(0, 4) % 2 === 0);
  return `<svg viewBox="0 0 ${W} ${H}" data-ys="${rs.map((r) => Math.round(y(r[1]))).join(" ")}" role="img" aria-label="${esc(L("at_wk_alt")(fmtDate(rs[0][0] + "-01").slice(0, lang === "zh" ? 7 : 99), N0(rs[n - 1][1])))}" style="font-family:var(--f-body)">
    ${ticks.map((v) => `<line x1="${ml}" x2="${W - mr}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" style="stroke:var(--line)"/><text x="${ml - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" style="font:500 12px var(--f-mono);fill:var(--ink-3)">${lang === "zh" && v >= 1e4 ? N0(v / 1e4) + " 万" : v >= 1e6 ? N0(v / 1e6) + "M" : v >= 1000 && lang !== "zh" ? N0(v / 1000) + "k" : N0(v)}</text>`).join("")}
    ${wmText(ml + iw / 2, mt + ih / 2, iw, ih)}
    <path d="${line}" style="fill:none;stroke:${ATT_C.en};stroke-width:2"/>
    <circle class="att-pulse" cx="${x(rs.length - 1).toFixed(1)}" cy="${y(rs[rs.length - 1][1]).toFixed(1)}" r="3.5" style="fill:${ATT_C.en}" aria-hidden="true"/><circle cx="${x(rs.length - 1).toFixed(1)}" cy="${y(rs[rs.length - 1][1]).toFixed(1)}" r="3.5" style="fill:${ATT_C.en};stroke:var(--surface);stroke-width:1.5"/>
    ${ATT_CUR(mt, mt + ih, ATT_C.en)}
    ${yrs.map(([m, i]) => `<text x="${x(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" style="font:500 12px var(--f-mono);fill:var(--ink-3)">${m.slice(0, 4)}</text>`).join("")}
  </svg>`;
}
/* the hover and tap card of the page views chart: one month's views, the change on the month before, and a plain line when it is unusual */
function wikiTip(box) {
  const w = D.att.wiki, en = w && w.articles.find((a) => a.lang === "en"), rs = en ? en.months : [], tip = box.querySelector(".att-tip"), docked = () => matchMedia("(max-width: 640px)").matches;
  const vals = rs.map((r) => r[1]), geo = () => { const Wd = box.clientWidth < 520 ? Math.max(300, Math.round(box.clientWidth)) : 720; return { Wd, ml: 48, iw: Wd - 48 - 12 }; };
  const lbl = (m) => L("at_month")(+m.slice(0, 4), +m.slice(5, 7));
  let pinned = false;
  const idle = () => { tip.dataset.idle = ""; setHTML(tip, esc(L("at_c_idle").m)); tip.removeAttribute("style"); };
  const hide = (force) => { if (pinned && !force) return; pinned = false; delete box.dataset.i; curOff(box); idle(); };
  const show = (i, pin) => { i = Math.min(Math.max(i, 0), rs.length - 1); const svg = box.querySelector("svg"), g = geo(), r = svg.getBoundingClientRect(), X = g.ml + i / Math.max(rs.length - 1, 1) * g.iw;
    const html = cardHTML({ d: lbl(rs[i][0]), v: N0(vals[i]), u: L("at_c_views"), chg: i ? { p: pctChange(vals[i], vals[i - 1]), vs: L("at_c_vs").m } : null,
      hi: pqUnusual(vals, i, { gap: 6, yr: 12, lbl: (j) => lbl(rs[j][0]), hi0: L("at_c_hi0")(rs[0][0].slice(0, 4)), x: (n) => L("at_c_x")(n, L("at_c_unit").m) }) });
    if (!html) { hide(true); return; }
    curAt(svg, X, i);
    setHTML(tip, html); tip.removeAttribute("data-idle"); box.dataset.i = i; if (pin != null) pinned = pin;
    if (docked()) { tip.removeAttribute("style"); tip.classList.remove("brief"); return; }
    const bx = box.getBoundingClientRect(); cardBeside(tip, box, { x: r.left + X / g.Wd * r.width - bx.left, axis: r.top - bx.top + (190 - 26) / 190 * r.height }); };
  const move = (e) => { if (e.target.closest(".att-tip")) return; if (pinned && !e.buttons) return; const svg = box.querySelector("svg"), r = svg.getBoundingClientRect(), g = geo(), fx = (e.clientX - r.left) / r.width * g.Wd;
    if (fx < g.ml || fx > g.Wd - 12) { if (e.type === "pointerdown") hide(true); else hide(); return; } show(Math.round((fx - g.ml) / g.iw * (rs.length - 1)), e.type === "pointerdown" ? true : null); };
  box.addEventListener("pointermove", move); box.addEventListener("pointerdown", move);
  box.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hide(); });
  document.addEventListener("pointerdown", (e) => { if (!box.contains(e.target)) hide(true); });
  box.addEventListener("keydown", (e) => { const n = rs.length, at = box.dataset.i == null ? n : +box.dataset.i, to = { ArrowLeft: at - 1, ArrowRight: at + 1, ArrowDown: at - 1, ArrowUp: at + 1, Home: 0, End: n - 1 }[e.key];
    if (e.key === "Escape") { hide(true); return; } if (to == null) return; e.preventDefault(); show(box.dataset.i == null && e.key !== "Home" ? n - 1 : to); });
  box.addEventListener("blur", () => hide());
}
function wikiHTML() {
  const w = D.att && D.att.wiki; if (!w) return "";
  const en = w.articles.find((a) => a.lang === "en"), zh = w.articles.find((a) => a.lang === "zh"), last = (a) => a && a.months[a.months.length - 1];
  const mon = (m) => lang === "zh" ? L("at_month")(+m.slice(0, 4), +m.slice(5, 7)) : L("at_month")(+m.slice(0, 4), +m.slice(5, 7));
  return `<section class="card att-fig att-wiki" aria-labelledby="att-wk-h"><div class="att-fig-h"><h2 id="att-wk-h">${esc(L("at_wk_h"))}</h2></div>
    <p class="note-small">${esc([L("at_wk_p")(N0(last(en)[1])), zh ? L("at_wk_zh")(N0(last(zh)[1])) : ""].filter(Boolean).join(" · "))} · ${upd("month", last(en)[0], "span")}</p>
    <p class="att-key"><span><i style="background:${ATT_C.en}"></i><b>${esc(L("at_wk_k")(en.title))}</b></span></p><p class="note-small">${esc(L("at_wk_from")(mon(en.months[0][0])))}</p>
    <div class="att-wiki-c att-chart" id="att-wiki" tabindex="0" role="group" aria-label="${esc(L("at_wk_kb"))}">${wikiChart()}<div class="att-tip" id="wk-tip" data-idle>${esc(L("at_c_idle").m)}</div></div>
    <p class="note-small">${esc(L("source"))}${CO()}<a href="${D.base}data/attention/wiki_monthly.json">wiki_monthly.json</a></p></section>`;
}
function renderAttention() {
  chrome("attention");
  const A = D.att, S = A.last7;
  const all = A.weeks, eps = A.episodes, up = S.vs_prev7_pct >= 0, pc = N0(Math.abs(S.vs_prev7_pct)), x52 = S.vs_52w_avg_x.toFixed(2);
  const st = { range: "1y", log: false }, st0 = { ...st };
  /* 0.7.15: the chart shows a window of days, not a range and an interval. A preset (2 years, 5 years, all) is a window; the strip
     under the chart moves and resizes it; the interval follows the window (days up to about 5 months, weeks up to 5 years, months
     beyond). The week still running is not drawn on the weekly chart (the 7-day dot says it); the running month is dashed. */
  const DAY = 864e5, dn = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / DAY, iso = (n) => new Date(n * DAY).toISOString().slice(0, 10);
  const START = A.start, END = A.end, N0d = dn(START), N1d = dn(END), SPAN = N1d - N0d, MINW = 13;
  const PRESET = { "3m": [iso(N1d - 90), END], "1y": [iso(N1d - 364), END], "5y": [iso(N1d - 1825), END], all: [START, END] }, LEGACY = { "2y": [iso(N1d - 729), END] }; /* range=2y in an older link still opens the last two years (no button is lit) */
  let win = PRESET["1y"].slice(), daily = null;
  const wk52 = all.filter((r) => r[5]), sum3 = (r) => r[1] + r[2] + r[3];
  const granOf = (w) => { const n = dn(w[1]) - dn(w[0]) + 1; return n <= 150 ? (daily ? "d" : "w") : n <= 2000 ? "w" : "m"; };
  const rowsOf = (g, w) => g === "d" ? daily.filter((r) => r[0] >= w[0] && r[0] <= w[1]) : g === "m" ? A.months.filter((r) => r[0] >= w[0].slice(0, 7) && r[0] <= w[1].slice(0, 7)) : wk52.filter((r) => r[0] >= w[0] && r[0] <= w[1]);
  const runTxt = (rs, g) => g === "m" && rs.length && !rs[rs.length - 1][5] ? L("at_run_m")(rs[rs.length - 1][7], rs[rs.length - 1][8]) : "";
  const g0 = granOf(win), rs0 = rowsOf(g0, win);
  /* the peaks that have a sourced event, numbered in order; a peak with none has no number (the line under the list names them) */
  const eps2 = eps.filter((e) => e.events.length).map((e, k) => ({ ...e, n: k + 1 }));
  const btn = (k, v, t, aria) => `<button type="button" class="btn sm" data-${k}="${v}"${aria ? ` aria-label="${esc(t)} · ${esc(aria)}"` : ""} aria-pressed="${String(st[k]) === String(v)}">${esc(t)}</button>`;
  const pctX = (d) => ((dn(d) - N0d) / SPAN * 100).toFixed(3);
  const navArea = (() => { const v = all.map((r) => [dn(r[0]), Math.sqrt(sum3(r))]), mx = Math.max(...v.map((x) => x[1]), 1);
    return `M0,40L${v.map(([t, x]) => `${((t - N0d) / SPAN * 1000).toFixed(1)},${(40 - x / mx * 37).toFixed(1)}`).join("L")}L1000,40Z`; })();
  const navYears = (() => { const o = []; for (let y = +START.slice(0, 4) + 1; y <= +END.slice(0, 4); y++) if (y % 2 === 0) o.push(`<span style="left:${pctX(`${y}-01-01`)}%">${y}</span>`); return o.join(""); })();
  const navHTML = `<div class="att-nav" id="att-nav"><div class="nv-tr"><svg viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="${navArea}"/></svg>
    <div class="nv-dim nv-dl" style="width:${pctX(win[0])}%"></div><div class="nv-dim nv-dr" style="width:${(100 - pctX(win[1])).toFixed(3)}%"></div>
    <div class="nv-win" tabindex="0" role="group" aria-label="${esc(L("at_nv_m"))}" style="left:min(${pctX(win[0])}%, calc(100% - 10px));width:${Math.max(pctX(win[1]) - pctX(win[0]), .3).toFixed(3)}%">
      <button type="button" class="nv-h nv-l" role="slider" aria-label="${esc(L("at_nv_l"))}" aria-valuemin="0" aria-valuemax="${SPAN}" aria-valuenow="${dn(win[0]) - N0d}" aria-valuetext="${esc(fmtDate(win[0]))}"><i></i></button>
      <button type="button" class="nv-h nv-r" role="slider" aria-label="${esc(L("at_nv_r"))}" aria-valuemin="0" aria-valuemax="${SPAN}" aria-valuenow="${dn(win[1]) - N0d}" aria-valuetext="${esc(fmtDate(win[1]))}"><i></i></button></div>
    <div class="nv-yrs" aria-hidden="true">${navYears}</div></div></div>`;
  /* an event: what happened, its primary source and the quoted line */
  const evHTML = (x) => `<p>${esc(fmtDate(x.date))}${CO()}${esc(x.what)}${SEP(x.what)}${srcRow(x.url)}</p>${x.quote ? `<blockquote class="att-quote" lang="en">${lang === "zh" ? `<span class="q-src" lang="zh">原文</span>` : ""}${QT(esc(x.quote))}</blockquote>` : ""}`;
  /* the day the event happened, which is not the peak's busiest day (0.7.39: "2026-12-03 · Anthropic’s papers" read as their date); the year only when it is another one */
  const evDay = (x, near) => { const same = x.date.slice(0, 4) === near.slice(0, 4); return L("at_ev_on")(lang === "zh" ? (same ? x.date.slice(5) : x.date) : (same ? fmtDate(x.date).replace(/ \d{4}$/, "") : fmtDate(x.date)).replace(/ /g, "\u00a0")); };
  /* 0.7.31 (P215): one line a peak: its day, what happened, how many times the usual level as a bar, how long until it fell back; the full sentence, its source and the quoted
     line open with a tap */
  /* 0.7.61: what each date and the bar mean stands at the head of its column, on a phone in front of it; a paragraph above the list used to explain it */
  const top = Math.max(...eps2.map((e) => e.ratio), 1), lab = (t, on) => `<small class="att-l${on ? " on" : ""}">${esc(t)}${lang === "zh" ? "" : " "}</small>`;
  const head = `<div class="att-hdr" aria-hidden="true"><span></span>${L("at_ev_l").map((t) => `<span>${esc(t)}</span>`).join("")}<span></span></div>`;
  const row = (id, n, d, evs, q, r, b) => `<li${id ? ` id="${id}"` : ""} class="att-ev"><details><summary><span class="att-n mono${typeof n === "number" ? "" : " now"}">${n}</span><span class="att-day">${r ? lab(L("at_ev_l")[0]) : lab(L("at_ev_d"), 1)}<span class="mono">${esc(fmtDate(d))}</span></span><b class="att-what">${evs.map((x) => `${esc(x.short || x.what)}${/* the space stands outside: the date then moves to a line of its own when the column is narrow */ lang === "zh" ? "" : " "}${r ? `<span class="att-evd">${esc(evDay(x, d))}</span>` : ""}`).join(lang === "zh" ? "；" : "; ")}</b>${r ? `<span class="att-mult">${lab(L("at_ev_x"))}<i aria-hidden="true"><i style="width:${(r / top * 100).toFixed(1)}%"></i></i><b class="mono">${r.toFixed(1)}×</b></span><span class="att-back">${esc(L("at_ev_b")(b))}</span>` : ""}${ICON_CHEV}</summary><div class="att-ev-b">${evs.map(evHTML).join("")}<p class="note-small">${esc(q)}</p></div></details></li>`;
  const pend = A.pending.map((x) => row("", esc(L("at_ev_now")), x.date, [x], x.week_complete === false ? L("at_ev_run")(N0(x.day_count || 0), fmtDate(x.peak_day), A.days_in_last) : L("at_ev_nopk")(N0(x.day_count || 0), fmtDate(x.peak_day))));
  /* the peaks and the flagged weeks, newest first: a flagged week shows why it is flagged instead of an event */
  /* every numbered peak has its row (12-03): one with no sourced event says so instead of being left out */
  /* 0.7.14: a peak with no sourced event has no row; one line under the list names them, each number still an anchor for the chart's flags */
  const items = eps2.map((e) => [e.week, row(`ev-${e.n}`, e.n, e.day, e.events, L("at_ev_q")(N0(e.all), e.ratio.toFixed(1)), e.ratio, e.back_weeks)])
    .sort((a, b) => (a[0] < b[0] ? 1 : -1)).map((x) => x[1]);
  /* peaks with no cause found and flagged weeks (spam or a jump with no matching news) are listed in the method note, newest first */
  const hc = L("hist_cols"), xTable = (rs) => `<div class="scalebox"><table class="scale"><thead><tr><th scope="col">${esc(hc[0])}</th><th scope="col">${esc(L("at_posts"))}</th><th scope="col">${esc(hc[2])}</th></tr></thead><tbody>${rs.map(([id, d, n, why]) => `<tr id="${id}"><td class="mono" data-l="${esc(hc[0])}">${esc(fmtDate(d))}</td><td data-l="${esc(L("at_posts"))}">${esc(N0(n))}</td><td data-l="${esc(hc[2])}">${esc(why)}</td></tr>`).join("")}</tbody></table></div>`;
  const noCause = eps.filter((e) => !e.events.length).sort((a, b) => a.n - b.n);
  const flagged = A.flagged.slice().sort((a, b) => (a.week < b.week ? 1 : -1));
  const rows = pend.concat(items).join("");
  const M = A.method || {}, R = A.rules;
  /* O7: like every other citation, this one carries the data version and the day the reader took it */
  const accD = S.to; /* 0.7.8 第 12 条: the date the numbers run to, not the day they were read */
  const cite = L("at_cite")(N0(S.all), fmtDate(S.from), fmtDate(S.to), up, pc, x52) + L("at_cite_acc")("v" + D.release.data_version, fmtDate(accD));
  /* the rank is that of the latest complete Monday–Sunday week among all complete, unflagged weeks; the week in progress is not ranked */
  const rk = S.rank_among_weeks, rkLine = rk ? L("at_rank")(rk, S.weeks_ranked, fmtDate(S.rank_week)) : ""; /* from summary.json, as in llms.txt and the data file */
  const fold = (h, body) => `<details class="dsc att-fold"><summary>${esc(h)}${ICON_CHEV}</summary><div class="att-fold-b">${body}</div></details>`;
  const dl = (f, t) => `<a class="btn sm" href="${D.base}data/attention/${f}" download>${ICON_DL}${esc(t)}</a>`;
  const o = D.origin + D.base, page = `${o}${lang === "zh" ? "zh/" : ""}attention/`, svg = `${o}data/attention/chart${lang === "zh" ? "-zh" : ""}.svg`;
  const emb = `<a href="${page}"><img src="${svg}" alt="${L("at_emb_alt")}" width="960" height="500" style="max-width:100%;height:auto"></a>`;
  const stat1 = () => `<div class="att-big"><b>${N0(S.all)}</b><span>${esc(L("at_s1"))} <span class="note-small">${esc(L("at_cmp")(fmtDate(S.from), fmtDate(S.to)))}</span></span></div>`;
  put("app", () => `<div class="page att">
    <section class="issue"><h1>${esc(L("at_h")(fmtDate(S.to)))}</h1><p class="att-risk">${esc(L("at_risk"))}${M.spot_check ? info(M.spot_check, L("at_sc_h")) : ""}</p>${upd("two", S.to)}</section>
    ${nwBox("nw_pha", "nw_ta")}
    <div class="card att-main">${stat1()}<div class="att-line">${`<div><b>${up ? "+" : "−"}${pc}%</b> ${esc(L("at_s2"))} <span class="note-small">${lang === "zh" ? "（" : "("}${esc(L("at_s2s")(N0(S.prev7)))}${lang === "zh" ? "）" : ")"}</span></div><div>${lang === "zh" ? `${esc(L("at_s3"))} <b>${(+x52).toFixed(1)} 倍</b>` : `<b>${x52}×</b> ${esc(L("at_s3"))}`} <span class="note-small">${lang === "zh" ? "（" : "("}${esc(L("at_s3s")(N0(S.avg52)))}${lang === "zh" ? "）" : ")"}</span></div>${rk ? `<div>${esc(rkLine)}${info(L("at_rank_def"), rkLine)}</div>` : ""}`}</div></div><!--pg-share-->
    <section class="card att-fig" aria-labelledby="att-ch"><div class="att-fig-h"><div class="att-hd"><h2 id="att-ch">${esc(L("at_ch"))}</h2><div class="fig-sh att-sh">${shareMenu({ ...attShareOpts({ rs: rs0, g: g0, range: "1y", win }), label: L("sh_page"), live: true })}</div></div>
      <div class="att-ctl" role="group" aria-label="${esc(L("at_ctl"))}"><span class="att-g">${btn("range", "3m", L("at_r3m"), L("at_r3m_l"))}${btn("range", "1y", L("at_r1y"), L("at_r1y_l"))}${btn("range", "5y", L("at_r5"), L("at_r5_l"))}${btn("range", "all", L("at_rall"), L("at_rall_l"))}</span><button type="button" class="btn sm att-reset" data-reset hidden>${esc(L("at_reset"))}</button>
        <details class="att-menu"><summary class="btn sm">${esc(L("at_scale"))}<span class="att-co">${CO()}</span><span class="att-sc">${esc(L("at_lin"))}</span>${ICON_CHEV}</summary><div class="att-menu-b">${btn("log", "false", L("at_lin"))}${btn("log", "true", L("at_log"))}</div></details></div></div>
      <p class="att-key">${[["en", "at_en"], ["zh", "at_zh"], ["other", "at_other"]].map(([k, t]) => `<span><i style="background:${ATT_C[k]}"></i>${esc(L(t))}</span>`).join("")}<span class="att-k-flagw"${rs0.some((r) => r[6]) ? "" : " hidden"}><i class="att-k-flag"></i>${esc(L("at_k_flag"))}${info(L("at_ch_note")(R.peak_ratio, N0(R.peak_min)), L("at_k_flag"))}</span><span class="att-k-runl" hidden><i class="att-k-run"></i><span></span></span><span class="att-k-numl"><i class="att-k-num">1</i><b>${esc(L("at_k_num"))}</b></span></p>
      <div class="att-chart" id="att-chart" data-gran="${g0}" data-n="${rs0.length}">${attChart(rs0, eps2, false, 720, g0, true)}<div class="att-tip" id="att-tip" data-idle>${esc(L("at_c_idle")[g0])}</div></div>
      ${navHTML}
      <p class="note-small att-nvh">${esc(L("at_zoom"))}</p>
      <div class="fig-f att-f"><span class="row-btns"><button type="button" class="btn sm" data-att-dl="png">${ICON_DL}PNG</button><button type="button" class="btn sm" data-att-dl="svg">${ICON_DL}SVG</button></span></div></section>
    ${wikiHTML()}
    <section class="att-sec" aria-labelledby="att-ev-h"><h2 id="att-ev-h">${esc(L("at_ev_h"))}</h2><p class="note-small">${esc(L("at_ev_p"))}</p>${head}<ol class="att-evs">${rows}</ol>${noCause.length ? `<p class="note-small att-none">${esc(L("at_ev_none")([...new Set(noCause.map((e) => L("at_month")(+e.day.slice(0, 4), +e.day.slice(5, 7))))].join(lang === "zh" ? "、" : ", ")))}</p>` : ""}</section>
    <section class="att-sec dcb" aria-labelledby="att-dl-h"><h2 id="att-dl-h">${esc(L("at_dl_h"))}</h2>
      <div class="dcb-row"><span class="dcb-l">${esc(L("dp_dl_h"))}</span><span class="row-btns">${dl("x_daily.csv", L("at_dl_d"))}</span></div>
      <div class="dcb-row"><span class="dcb-l">${esc(L("dp_cr_h"))}</span><div class="dcb-credit"><pre class="mono" id="att-credit" style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(L("dp_credit_line")(D.site_root + (lang === "zh" ? "zh/" : ""), fmtDate(S.to)))}</pre><button type="button" class="btn sm" data-copy="att-credit">${esc(L("copy"))}</button></div></div>
      ${fold(L("at_ec"), `<a class="att-emb-prev" href="${local(svg)}"><img src="${local(svg)}" alt="${esc(L("at_emb_alt"))}" width="960" height="500" loading="lazy"></a>
      <div class="snips">${snipBox("att-emb", L("at_emb_code"), emb)}${snipBox("att-cite", L("at_cite_h"), cite)}</div>
      <p class="note-small">${esc(L("at_dl_o"))}${lang === "zh" ? "：" : ": "}${[["x_weekly.csv", "at_dl_w"], ["x_daily.json", "at_dl_dj"], ["x_weekly.json", "at_dl_wj"]].map(([f, k]) => `<a href="${D.base}data/attention/${f}" download>${esc(L(k))}</a>`).join(" · ")}</p>`)}</section>
    <section class="att-sec prose" aria-labelledby="att-m-h"><details class="dsc att-fold att-m"><summary><h2 id="att-m-h">${esc(L("at_m_h"))}</h2>${ICON_CHEV}</summary><div class="att-fold-b">
      <p><b>${esc(L("at_m8h"))}</b>${SEP(L("at_m8h"))}${esc(L("at_m8")(fmtDate(A.end)))}</p>
      <p><b>${esc(L("at_m1h"))}</b>${SEP(L("at_m1h"))}${esc(L("at_m1")(fmtDate(A.start), fmtDate(A.archive_to), fmtDate(A.recent_from), A.overlap))}</p>
      <p><b>${esc(L("at_m2h"))}</b>${SEP(L("at_m2h"))}${codeify(L("at_m2"))}</p>
      ${M.excluded ? `<p><b>${esc(L("at_m3h"))}</b>${SEP(L("at_m3h"))}${list(M.excluded.map(codeify))}${lang === "zh" ? "。" : "."}</p>` : ""}
      ${A.cleaning ? `<p><b>${esc(L("at_mch"))}</b>${SEP(L("at_mch"))}${esc(A.cleaning)}</p>` : ""}
      <p><b>${esc(L("at_m5h"))}</b>${SEP(L("at_m5h"))}${esc(L("at_m5")(R.peak_ratio, N0(R.peak_min)))}</p>
      ${flagged.length ? `<p><b>${esc(L("at_k_flag"))}</b></p>${xTable(flagged.map((f) => [`fl-${f.week}`, f.week, f.all, f.reason]))}` : ""}
      ${M.limits ? `<p><b>${esc(L("at_m6h"))}</b></p><ul>${M.limits.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
      <p><b>${esc(L("at_m7h"))}</b>${SEP(L("at_m7h"))}<a href="${D.base}data/attention/query.txt">query.txt</a></p>${A.query_note ? `<p>${esc(A.query_note)}</p>` : ""}</div></details>${A.wiki ? moreSrc(A.wiki.articles.map((a) => ({ for: L("at_wk_src"), href: a.url, text: a.title, lang: a.lang === lang ? "" : a.lang }))) : ""}</section>
  </div>`);
  if (PRE) return;
  initCopy();
  const box = document.getElementById("att-chart"), tip = document.getElementById("att-tip"), nav = document.getElementById("att-nav"), winEl = nav.querySelector(".nv-win"), hl = nav.querySelector(".nv-l"), hr = nav.querySelector(".nv-r"), ctl = document.querySelector(".att-ctl");
  const width = () => box.clientWidth < 520 ? Math.max(300, Math.round(box.clientWidth)) : 720, /* 0.7.24: a phone draws at its own width so chart text stays at 12px, not shrunk from 380 */ docked = () => matchMedia("(max-width: 640px)").matches;
  { const m = ctl && ctl.querySelector(".att-menu"); if (m) document.addEventListener("keydown", (e) => { if (e.key === "Escape" && m.open) { m.open = false; m.querySelector("summary").focus(); } }); } /* wherever the last press was (12-24) */
  let cur = { g: g0, rs: rs0 }, pinned = false;
  const same = (a, b) => a[0] === b[0] && a[1] === b[1], presetOf = () => Object.keys(PRESET).find((k) => same(PRESET[k], win)) || "";
  SHARE_LIVE["sh-att"] = () => attShareOpts({ rs: cur.rs, g: cur.g, range: presetOf(), win, log: st.log }); /* the panel is made again each time it opens: the window then on the chart */
  /* the day by day counts, fetched the first time a reader reaches for the strip (a narrow window draws days) */
  let dailyP = null;
  const loadDaily = () => dailyP || (dailyP = fetch(D.base + "data/attention/x_daily.json").then((r) => r.json()).then((j) => { const f = A.flags;
    daily = j.days.map((x) => { const mo = iso(dn(x.date) - (new Date(dn(x.date) * DAY).getUTCDay() + 6) % 7); return [x.date, x.en, x.zh, x.other, null, 1, f[mo] ? mo : 0]; });
    if (granOf(win) === "d") draw(); }).catch(() => { dailyP = null; }));
  const navSet = () => { const a = +pctX(win[0]), b = +pctX(win[1]);
    winEl.style.left = `min(${a}%, calc(100% - 10px))`; winEl.style.width = Math.max(b - a, .3) + "%"; nav.querySelector(".nv-dl").style.width = a + "%"; nav.querySelector(".nv-dr").style.width = 100 - b + "%";
        for (const [h, d] of [[hl, win[0]], [hr, win[1]]]) { h.setAttribute("aria-valuenow", dn(d) - N0d); h.setAttribute("aria-valuetext", fmtDate(d)); } };
  /* the tip: one card (cardHTML) for the week, month or day under the pointer, finger or arrow key */
  const full = (g) => g === "d" ? daily : g === "w" ? wk52 : A.months, idxCache = {};
  const idxOf = (g, d) => { const S = full(g); if (!idxCache[g] || idxCache[g].n !== S.length) { const m = new Map(); S.forEach((x, i) => m.set(x[0], i)); idxCache[g] = { m, n: S.length }; } return idxCache[g].m.get(d); };
  const prevRow = (g, r) => { if (g === "d") { const k = idxOf("d", iso(dn(r[0]) - 7)); return k == null ? null : daily[k]; } const k = idxOf(g, r[0]); return k > 0 ? full(g)[k - 1] : null; };
  const lbl = (g, x) => g === "d" ? fmtDate(x[0]) : g === "m" ? L("at_month")(+x[0].slice(0, 4), +x[0].slice(5, 7)) : L("at_c_wk")(fmtDate(x[0]));
  /* "unusual" is said only in two plain cases: the most since some earlier period, or at least twice the average of the year before */
  const valsCache = {}, valsOf = (g) => { const S = full(g); if (!valsCache[g] || valsCache[g].n !== S.length) valsCache[g] = { n: S.length, v: S.map((r) => (r[6] || !r[5] ? null : sum3(r))) }; return valsCache[g].v; };
  const unusual = (g, r) => { if (r[6] || !r[5]) return ""; const S = full(g); return pqUnusual(valsOf(g), idxOf(g, r[0]), { gap: { w: 26, m: 6, d: 60 }[g], yr: { w: 52, m: 12, d: 364 }[g], lbl: (j) => lbl(g, S[j]), hi0: L("at_c_hi0")(START.slice(0, 4)), x: (n) => L("at_c_x")(n, L("at_c_unit")[g]) }); };
  const EV = eps2.flatMap((e) => e.events.map((x) => ({ ...x, n: e.n })));
  const evFor = (g, r) => EV.filter((x) => g === "w" ? x.week === r[0] : g === "m" ? x.peak_day.slice(0, 7) === r[0] : x.date === r[0] || x.peak_day === r[0]);
  const cardOf = (g, r) => { const t = sum3(r), p = prevRow(g, r), flag = r[6] ? A.flags[r[6]] : "";
    const d = g === "d" ? fmtDate(r[0]) : g === "m" ? L("at_month")(+r[0].slice(0, 4), +r[0].slice(5, 7)) : L("at_span")(fmtDate(r[0]), fmtDate(addDays(r[0], 6)));
    return cardHTML({ d, v: N0(t), u: L("at_posts").toLowerCase(), chg: r[5] && !flag && p && !p[6] ? { p: pctChange(t, sum3(p)), vs: L("at_c_vs")[g] } : null, hi: unusual(g, r),
      x: flag || (r[5] ? "" : L("at_c_part")(r[7], r[8])), bar: [[L("at_en"), r[1], ATT_C.en], [L("at_zh"), r[2], ATT_C.zh], [L("at_other"), r[3], ATT_C.other]],
      evh: L("at_c_ev"), ev: evFor(g, r).map((x) => ({ t: (x.short || x.what) + evDay(x, r[0]), w: x.short ? x.what : "", url: x.url, href: `#ev-${x.n}` })) }); };
  const idle = () => { tip.dataset.idle = ""; setHTML(tip, esc(L("at_c_idle")[cur.g])); tip.removeAttribute("style"); };
  const epKey = (e) => cur.g === "m" ? (e.day || e.week).slice(0, 7) : cur.g === "d" ? (e.day || e.week) : e.week;
  const show = (i, pin) => { const svg = box.querySelector("svg"), rs = cur.rs, g = ATT_G(width()), iw = g.Wd - g.ml - g.mr, r = svg.getBoundingClientRect();
    i = Math.min(Math.max(i, 0), rs.length - 1);
    const X = g.ml + i / Math.max(rs.length - 1, 1) * iw; curAt(svg, X, i);
    setHTML(tip, cardOf(cur.g, rs[i])); tip.removeAttribute("data-idle"); box.dataset.i = i; if (pin != null) pinned = pin;
    if (docked()) { tip.removeAttribute("style"); tip.classList.remove("brief"); return; }
    const bx = box.getBoundingClientRect(), ep = eps2.find((e) => epKey(e) === rs[i][0]), fl = ep && svg.querySelector(`a[href="#ev-${ep.n}"]`), l7 = [...svg.querySelectorAll(".att-l7 text")], k = r.width / g.Wd;
    cardBeside(tip, box, { x: r.left + X * k - bx.left, axis: r.bottom - bx.top - g.mb * k, keep: fl ? [...fl.querySelectorAll("line, circle:not(.att-hit)")].map((e) => boxIn(e, bx)) : [], soft: l7.length ? [boxIn(l7[0], bx)].map((a) => { const b = boxIn(l7[1], bx); return { l: Math.min(a.l, b.l), r: Math.max(a.r, b.r), t: a.t, b: b.b }; }) : [] }); };
  const hide = (force) => { if (pinned && !force) return; pinned = false; delete box.dataset.i; delete box.dataset.ev; curOff(box); idle(); };
  const move = (e) => { if (e.target.closest("a, .att-tip")) return; if (pinned && !e.buttons) return; const svg = box.querySelector("svg"), r = svg.getBoundingClientRect(), g = ATT_G(width()), iw = g.Wd - g.ml - g.mr;
    const fx = (e.clientX - r.left) / r.width * g.Wd; if (fx < g.ml || fx > g.Wd - g.mr) { if (e.type === "pointerdown") hide(true); else hide(); return; }
    show(Math.round((fx - g.ml) / iw * (cur.rs.length - 1)), e.type === "pointerdown" ? true : null); };
  box.addEventListener("pointermove", move); box.addEventListener("pointerdown", move);
  /* a mouse leaving takes an unpinned card away; a press (mouse or finger) pins it until the next press elsewhere or Escape */
  box.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hide(); });
  document.addEventListener("pointerdown", (e) => { if (!box.contains(e.target)) hide(true); });
  /* a link to a peak opens its row */
  const openEv = () => { const d = /^#ev-\d+$/.test(HASH()) && document.querySelector(`${HASH()} details`); if (d) d.open = true; };
  openEv(); addEventListener("hashchange", openEv);
  /* a flag: the first press shows the card with the event's name, a second opens its row below */
  box.addEventListener("click", (e) => { const a = e.target.closest("a[href^='#ev-']"); if (!a) return; const n = a.getAttribute("href").slice(4), ep = eps2.find((x) => String(x.n) === n); if (!ep) return;
    const key = epKey(ep), k = cur.rs.findIndex((r) => r[0] === key);
    if (k < 0 || box.dataset.ev === n) return; e.preventDefault(); show(k, true); box.dataset.ev = n; });
  /* the same values by keyboard: the chart is a stop of its own; arrows move one period, Home and End the first and the last, Escape closes */
  box.tabIndex = 0; box.setAttribute("role", "group"); box.setAttribute("aria-label", L("at_kb"));
  box.addEventListener("keydown", (e) => { const n = cur.rs.length, at = box.dataset.i == null ? n : +box.dataset.i;
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, ArrowDown: at - 1, ArrowUp: at + 1, Home: 0, End: n - 1 }[e.key];
    if (e.key === "Escape") { hide(true); return; } if (to == null) return; e.preventDefault(); show(box.dataset.i == null && e.key !== "Home" ? n - 1 : to); });
  box.addEventListener("blur", () => hide());
  const draw = () => { const g = granOf(win), rs = rowsOf(g, win); cur = { g, rs }; hide(true);
    box.querySelector("svg").outerHTML /* html-ok: the chart is an svg, which zhKeep leaves alone */ = attChart(rs, eps2, st.log, width(), g, g === "w" && win[1] === END); box.dataset.n = rs.length; box.dataset.gran = g;
    document.getElementById("att-ch").textContent = L("at_ch_" + g);
    document.querySelector(".att-k-flagw").hidden = !rs.some((r) => r[6]);
    const rt = runTxt(rs, g), rk = document.querySelector(".att-k-runl"); rk.hidden = !rt; rk.querySelector("span").textContent = rt;
    document.querySelector(".att-k-numl").hidden = !box.querySelector("svg a[href^='#ev-']"); /* every mark the drawing uses is in the legend, in every range */
    const pr = presetOf(); ctl.querySelectorAll("[data-range]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.range === pr)));
    ctl.querySelectorAll("[data-log]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.log === String(st.log)))); ctl.querySelector(".att-sc").textContent = L(st.log ? "at_log" : "at_lin");
    ctl.querySelector("[data-reset]").hidden = pr === "1y" && !st.log; navSet(); };
  /* a window from days: keeps it inside the data and at least 14 days wide; false when it did not change */
  const setWin = (a, b) => { a = Math.round(a); b = Math.round(b); if (b > N1d) { a -= b - N1d; b = N1d; } if (a < N0d) { b += N0d - a; a = N0d; }
    if (b - a < MINW) { b = Math.min(N1d, a + MINW); a = Math.max(N0d, b - MINW); }
    const w = [iso(a), iso(b)]; if (same(w, win)) return false; win = w; if (b - a + 1 <= 150) loadDaily(); draw(); return true; };
  const setPreset = (k) => { const w = PRESET[k] || LEGACY[k] || PRESET["1y"]; return setWin(dn(w[0]), dn(w[1])); };
  const commit = (e, quiet) => { const k = presetOf(); VSTEP.setAll([["range", k || null, "1y"], ["win", k ? null : win[0] + "_" + win[1], null]], e, quiet); };
  ctl.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.range) { loadDaily(); if (!setPreset(b.dataset.range)) draw(); commit(e); }
    else if (b.dataset.log) { st.log = b.dataset.log === "true"; draw(); VSTEP.set("log", st.log, st0.log, e); const m = ctl.querySelector(".att-menu"); m.open = false; m.firstElementChild.focus({ preventScroll: true }); }
    else if (b.hasAttribute("data-reset")) { st.log = false; setPreset("1y"); draw(); VSTEP.setAll([["range", null], ["win", null], ["log", null]], e); } });
  /* the strip: drag an end to zoom, the middle to move, or press anywhere on it to centre the window there. touch-action pan-y keeps the page scrolling up and down */
  let drag = null, px0 = null, raf = 0, pushOk = true, pushT = 0;
  nav.addEventListener("pointerdown", (e) => { loadDaily(); const h = e.target.closest(".nv-h"), r = nav.querySelector(".nv-tr").getBoundingClientRect(), a = dn(win[0]), b = dn(win[1]), day = N0d + (e.clientX - r.left) / r.width * SPAN;
    let kind = h ? (h.classList.contains("nv-l") ? "l" : "r") : e.target.closest(".nv-win") ? "m" : "j"; const w0 = win.slice();
    if (kind === "j") { setWin(day - (b - a) / 2, day + (b - a) / 2); kind = "m"; }
    drag = { kind, x0: e.clientX, a0: dn(win[0]), b0: dn(win[1]), w: r.width, id: e.pointerId, w0 }; try { nav.setPointerCapture(e.pointerId); } catch (x) { /* a synthetic press */ } });
  const applyDrag = () => { raf = 0; if (!drag) return; const dd = (px0 - drag.x0) / drag.w * SPAN; let a = drag.a0, b = drag.b0;
    if (drag.kind === "l") a = Math.max(N0d, Math.min(a + dd, b - MINW)); else if (drag.kind === "r") { b = Math.min(N1d, Math.max(b + dd, a + MINW)); if (N1d - b < 6) b = N1d; } else { a += dd; b += dd; if (N1d - b < 6 && N1d - b >= 0) { a += N1d - b; b = N1d; } }
    setWin(a, b); };
  nav.addEventListener("pointermove", (e) => { if (!drag || e.pointerId !== drag.id) return; px0 = e.clientX; if (!raf) raf = requestAnimationFrame(applyDrag); });
  /* the last move is applied before the drag ends: a quick flick must not lose its final position */
  const endDrag = (e) => { if (!drag || e.pointerId !== drag.id) return; if (raf) { cancelAnimationFrame(raf); applyDrag(); } const d = drag; drag = null; if (!same(d.w0, win) && e.type === "pointerup") commit(e); };
  nav.addEventListener("pointerup", endDrag); nav.addEventListener("pointercancel", endDrag);
  nav.addEventListener("focusin", loadDaily);
  nav.addEventListener("keydown", (e) => { const h = e.target.closest(".nv-h"), d = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1, PageDown: -1, PageUp: 1 }[e.key]; if (!d || !(h || e.target === winEl)) return; e.preventDefault(); loadDaily();
    const a = dn(win[0]), b = dn(win[1]), mv = /^Page/.test(e.key) ? d * 30 : d * (b - a + 1 > 150 ? 7 : 1) * (e.shiftKey ? 4 : 1); /* PageUp/PageDown: a month (0.7.25) */
    if (h === hl) setWin(Math.max(N0d, Math.min(a + mv, b - MINW)), b); else if (h === hr) setWin(a, Math.min(N1d, Math.max(b + mv, a + MINW))); else setWin(a + mv, b + mv);
    commit(e, !pushOk); pushOk = false; clearTimeout(pushT); pushT = setTimeout(() => { pushOk = true; }, 900); });
  VSTEP.bind("range", "1y", (v) => { setPreset(v); });
  VSTEP.bind("win", "", (v) => { const m = /^(\d{4}-\d\d-\d\d)_(\d{4}-\d\d-\d\d)$/.exec(v || ""); if (m && dn(m[1]) < dn(m[2])) { setWin(dn(m[1]), dn(m[2])); } });
  VSTEP.bind("log", "false", (v) => { st.log = v === "true"; draw(); });
  const wkb = document.getElementById("att-wiki"); if (wkb) wikiTip(wkb);
  if (width() !== 720) { draw(); if (wkb) wkb.querySelector("svg").outerHTML /* html-ok: the chart is an svg, which zhKeep leaves alone */ = wikiChart(width()); } /* phones get a narrower drawing, so its text stays readable */
  document.querySelectorAll("[data-att-dl]").forEach((b) => { const go = (k) => attSave(k, cur.rs, st.log, cur.g, cur.g === "w" && win[1] === END, b); b.addEventListener("click", () => go(b.dataset.attDl));
    if (PHOTOS && b.dataset.attDl === "png") { let t = 0; const rd = () => { clearTimeout(t); t = setTimeout(() => go("ready"), 600); }; rd(); new MutationObserver(rd).observe(document.getElementById("att-chart"), { childList: true }); } }); /* got ready again each time the chart is drawn */
  if (!PRE) initUpd(true);
}
/* 0.7.13: the chart as a share image. What the image draws is what the visitor has selected: the range (2 years, 5 years, since the
   first year of data) and the interval (week or month), the complete weeks or months only. The facts (say.js "attc") say the
   busiest week or month with its number; the drawing is cards.js "lines". The link reopens the page at the same choices
   (#v?range=5y&gran=m, which the page reads: VSTEP). The image maker takes the same two choices (k=attention&r=5y&i=m). */
const ATT_RANGES = ["3m", "1y", "2y", "5y", "all"], ATT_GRANS = ["w", "m"];
const attSeries = () => D.att ? { weeks: D.att.weeks, months: D.att.months } : D.attc;
/* the complete weeks or months in the range chosen, and the period still running (a week or month not over, with the data it has so far) */
function attRows(range, gran) {
  const S = attSeries(), all = gran === "m" ? S.months : S.weeks, per = gran === "m" ? 12 : 52, src = all.filter((r) => r[5]);
  return { rows: range === "all" ? src : src.slice(-Math.round({ "3m": .25, "1y": 1, "2y": 2, "5y": 5 }[range] * per)), run: all.filter((r) => !r[5]).pop() || null };
}
function attFacts(range, gran) { const { rows, run } = attRows(range, gran); return attFactsOf(rows, run, range, gran); }
/* the facts of a window: done the complete periods in it, run the period still running (a month), range the preset's name or "win" with win its two days */
function attFactsOf(done, run, range, gran, win) {
  const tot = (r) => r[1] + r[2] + r[3], flagged = (r) => !!r[6];
  /* the busiest, as the page counts peaks: a flagged week (spam, no matching news) is drawn but never the answer; a month with a flagged week in it likewise */
  const best = Math.max(-1, ...done.filter((r) => !flagged(r)).map(tot));
  /* the period still running is the busiest when it is already above every complete one: said as unfinished, with the last day of data, and drawn */
  const running = !!run && !flagged(run) && tot(run) > best, rs = running ? [...done, run] : done, ts = rs.map(tot);
  const ok = rs.map((r) => !flagged(r)); if (!ok.some(Boolean)) ok.fill(true);
  let pk = ok.indexOf(true); ts.forEach((v, i) => { if (ok[i] && v >= ts[pk]) pk = i; });
  const end = D.att ? D.att.end : D.attc.end, w = rs[pk][0], day = (d) => lang === "zh" ? `${+d.slice(0, 4)} 年 ${+d.slice(5, 7)} 月 ${+d.slice(8, 10)} 日` : fmtDate(d);
  return { t: "attc", r: range, g: gran, ...(range === "win" ? { a: day(win[0]), b: day(win[1]) } : {}), y0: +rs[0][0].slice(0, 4), n: N0(ts[pk]), d: gran === "m" ? L("at_month")(+w.slice(0, 4), +w.slice(5, 7)) : day(w), at: pk, ...(running && pk === rs.length - 1 ? { run: 1, to: lang === "zh" ? `${+end.slice(8, 10)} 日` : fmtDate(end).replace(/ \d{4}$/, "") } : {}),
    v: rs.map((r) => [r[1], r[2], r[3]]), yr: rs.reduce((o, r, i) => { const y = r[0].slice(0, 4); if (!o.length || o[o.length - 1][1] !== y) o.push([i, y]); return o; }, []) };
}
/* the address of a chart window: a preset by name, a window by its two days */
const attLink = (range, win, log) => { const q = range === "1y" ? [] : range ? [`range=${range}`] : win && win.length === 2 ? [`win=${win[0]}_${win[1]}`] : []; if (log) q.push("log=true"); return `${D.site_url}attention/${q.length ? "#v?" + q.join("&") : ""}`; };
/* o: rs the rows drawn, g their interval (d, w, m), range the preset's name or "" for a window of the reader's own, win its two days */
const attShareOpts = (o) => { const done = o.rs.filter((r) => r[5]), last = o.rs[o.rs.length - 1], run = last && !last[5] ? last : null, f = attFactsOf(done, run, o.range || "win", o.g, o.win);
  if (o.log) f.log = 1;
  return { id: "att", date: D.asof, url: attLink(o.range, o.win, o.log), say: PQSay.of(f).post, job: { kind: "attention", size: "og", path: "attention/", ...byDay(), f }, make: `k=attention&r=${o.range || "2y"}&i=${o.g === "m" ? "m" : "w"}`, fn: `post-quantum-attention-${o.range || "window"}-${o.g}${lang === "zh" ? "-zh" : ""}`, ms: "attention" }; };
/* a saved chart: the colors resolved (a file has no page styles), a background, and two bottom lines: what is counted, for the interval drawn (day, week or month), and whose it is */
function attSave(kind, rows, log, gran = "w", l7 = false, from = null) {
  const cs = getComputedStyle(document.documentElement), res = (s) => s.replace(/var\((--[a-z0-9-]+)\)/g, (_, v) => (cs.getPropertyValue(v).trim() || "#888").replace(/"/g, "'"));
  const txt = (x, y, t) => `<text x="${x}" y="${y}" style="font:500 11px sans-serif;fill:${cs.getPropertyValue("--ink-3").trim()}">${esc(t)}</text>`;
  const s0 = res(attChart(rows, D.att.episodes.filter((e) => e.events.length).map((e, k) => ({ ...e, n: k + 1 })), log, 720, gran, l7)), h = +(/viewBox="0 0 720 (\d+)"/.exec(s0) || [0, 300])[1]; /* 300, or taller when the last-7-days label sits above the plot */
  /* 0.7.39: the picture leaves the page, so the legend goes with it: every mark the drawing uses, in rows that fit its width */
  const run = rows.length && !rows[rows.length - 1][5] && rows[rows.length - 1], sq = (st) => (x, y) => `<rect x="${x}" y="${y - 9}" width="10" height="10" rx="2" style="${st}"/>`;
  const marks = [[sq(`fill:${ATT_C.en}`), L("at_en")], [sq(`fill:${ATT_C.zh}`), L("at_zh")], [sq(`fill:${ATT_C.other}`), L("at_other")], s0.includes("att-flagged") && [sq("fill:url(#att-hatch);stroke:var(--ink-3)"), L("at_k_flag")],
    run && [sq("fill:none;stroke:var(--ink-2);stroke-dasharray:3 2"), gran === "m" ? L("at_run_m")(run[7], run[8]) : L("at_run")(run[7])], s0.includes("#ev-") && [(x, y) => `<circle cx="${x + 5}" cy="${y - 4}" r="6.5" style="fill:var(--surface);stroke:var(--ink-2)"/><text x="${x + 5}" y="${y - 1}" text-anchor="middle" style="font:600 9px sans-serif;fill:var(--ink)">1</text>`, L("at_sv_num")]].filter(Boolean);
  let kx = 48, ky = h + 18; const key = marks.map(([m, t]) => { const w = 15 + [...t].reduce((n, ch) => n + (/[\u3000-\u9fff\uff00-\uffef]/.test(ch) ? 11.5 : 6.3), 0); if (kx + w > 700) { kx = 48; ky += 20; } const o = m(kx, ky) + txt(kx + 15, ky, t); kx += w + 16; return o; }).join("");
  const H = ky + 52, foot = res(key) + L("at_save_foot")(fmtDate(D.att.end), gran, D.release.data_version).map((t, i) => txt(48, ky + 20 + i * 20, t)).join("");
  const s = s0.replace(/viewBox="0 0 720 \d+"/, `viewBox="0 0 720 ${H}" width="1440" height="${H * 2}" xmlns="http://www.w3.org/2000/svg"`)
    .replace(/(<svg[^>]*>)/, `$1<rect width="720" height="${H}" fill="${cs.getPropertyValue("--surface").trim()}"/>`).replace(/<\/svg>$/, `${foot}</svg>`).replace(/<a [^>]*>|<\/a>/g, "");
  const name = `quantum-attention-${gran === "m" ? "monthly-" : gran === "d" ? "daily-" : ""}${D.att.end}${lang === "zh" ? "-zh" : ""}`;
  /* an app's own browser (X, Telegram, WeChat, Instagram) cannot download: the picture is shown under the buttons, with the line to press and hold it (as on /make/) */
  const hold = (blob) => { if (!inApp() || !from) return; let f = document.getElementById("att-hold");
    if (!f) { f = document.createElement("figure"); f.className = "mk-hold"; f.id = "att-hold"; setHTML(f, `<img alt="${esc(L("mk_hold_alt"))}"><figcaption><span role="status">${esc(L("mk_hold"))}</span></figcaption>`); (from.closest(".fig-f") || from).insertAdjacentElement("afterend", f); }
    const im = f.querySelector("img"); if (im.src) URL.revokeObjectURL(im.src); im.src = URL.createObjectURL(blob); f.hidden = false; im.scrollIntoView({ block: "nearest" }); };
  const save = (b, ext) => { blobDown(from, b, `${name}.${ext}`); hold(b); };
  const blob = new Blob([s], { type: "image/svg+xml" });
  if (kind === "svg") return save(blob, "svg");
  const png = () => new Promise((ok, no) => { const img = new Image(); img.onload = () => { const c = document.createElement("canvas"); c.width = 1440; c.height = H * 2; c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); c.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), "image/png"); }; img.onerror = no; img.src = URL.createObjectURL(blob); });
  if (kind === "ready") picGet(s, `${name}.png`, png); /* the drawing itself is the key: another range is another picture */
  else savePic(from, s, `${name}.png`, png, () => png().then((b) => save(b, "png")));
}

/* a script error on the page: kept in this browser only (the last ten: time, page path and message; nothing about the
   reader) and offered as a one-click report to a GitHub issue form, with the path and the message filled in. On the page where an
   address is typed the message could hold it, so there it is neither kept nor filled in. That it happened is counted by err.js, on every other page */
function initErrors() {
  let shown = false;
  const note = (m) => {
    m = D.doc && D.doc.tool ? "" : String(m || "").slice(0, 300);
    try { const k = "pq-errors", a = JSON.parse(localStorage.getItem(k) || "[]"); a.push({ t: new Date().toISOString(), p: location.pathname, m }); localStorage.setItem(k, JSON.stringify(a.slice(-10))); } catch (e) { /* storage off: still offer the report */ }
    if (shown) return; shown = true;
    const u = `${URL_BUG}&page=${encodeURIComponent(location.pathname)}&error=${encodeURIComponent(m)}`;
    const bar = document.createElement("div");
    bar.className = "errbar"; bar.setAttribute("role", "status");
    setHTML(bar, `<span>${esc(L("err_t"))}</span><a href="${u}" target="_blank" rel="noopener">${esc(L("err_l"))}\u00a0↗</a><button type="button" class="btn icon sm" aria-label="${esc(L("err_x"))}">×</button>`);
    bar.querySelector("button").addEventListener("click", () => bar.remove());
    document.body.appendChild(bar);
  };
  window.addEventListener("error", (e) => { if (e.target && e.target !== window) return; note(e.message); }); /* a missing image or file is not a script error */
  /* a view transition the browser skipped (A6) is no fault of the page: not reported */
  const skipped = (r) => r && /^(AbortError|InvalidStateError)$/.test(r.name) && /transition/i.test(r.message || "");
  window.addEventListener("unhandledrejection", (e) => { if (skipped(e.reason)) { e.preventDefault(); return; } note(e.reason && e.reason.message || e.reason); });
}
/* ---------- milestone timeline: when post-quantum signatures reached mainnet, three views of the same dates ---------- */
function renderMilestones() {
  chrome("milestones");
  put("app", () => `<div class="page ms">
    <section class="issue"><h1>${esc(L("tl_h"))}</h1><p class="lede" data-desc hidden>${esc(L("ms_lede"))}</p></section>
    ${cumHTML()}${monthsHTML()}
    <p class="go-line"><a href="${href("")}#chains">${esc(L("of_tbl"))}\u00a0→</a></p></div>`);
  if (PRE) return;
  document.getElementById("app").addEventListener("click", (e) => {
    const rm = e.target.closest("[data-run]");
    if (rm) { const box = document.getElementById("goal-rows"), open = !box.classList.contains("all"); box.classList.toggle("all", open); rm.setAttribute("aria-expanded", String(open)); rm.textContent = open ? L("show_less") : L("gz_all")(box.children.length); VSTEP.set("run", open ? 1 : 0, 0, e); }
    const rg = e.target.closest("[data-rng]");
    if (rg) { mrange = rg.dataset.rng; setHTML(document.getElementById("mbody"), monthsBody(mrange)); moSub(); document.querySelectorAll("[data-rng]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.rng === mrange))); VSTEP.set("rng", mrange, "y2", e); }
  });
  VSTEP.bind("run", "0", (v) => { const rm = document.querySelector("#app [data-run]"), box = document.getElementById("goal-rows"); if (rm && box && box.classList.contains("all") !== (v === "1")) rm.click(); });
  VSTEP.bind("rng", "y2", (v) => { const b = document.querySelector(`#app [data-rng="${CSS.escape(v)}"]`); if (b && b.getAttribute("aria-pressed") !== "true") b.click(); });
  /* 0.7.60: a link shared from the chart in another range opens at the chart, unfolded, not at the top of the page */
  if (VSTEP.get("rng") && !PLACE.pending) { const f = document.getElementById("fig-months"), b = f.querySelector(".mf-b"); f.classList.add("open"); if (b) b.setAttribute("aria-expanded", "true");
    showAt(f); }
}
/* ---------- signature size scatter (P108): public-key bytes vs signature bytes ---------- */
const SZ_COL = { "lattice-based": "#2866b2", "hash-based": "#b84d21", multivariate: "#157952", classical: "#69647b" };
const szCat = (p) => p.cat == null ? L("sz_nocat") : p.kind === "target" ? L("sz_tgt")(p.cat) : L("sz_nist")(p.cat);
const szLabel = (p) => lang === "zh" ? String(p.name)
  .replace("compressed signature", "压缩签名").replace("compact public key", "精简公钥")
  .replace("expanded public key", "展开公钥").replace("round 3", "第 3 轮").replace("tree height", "树高")
  .replace(/\s*\(/g, "（").replace(/\)/g, "）").replace(/, /g, "，") : p.name; /* B7: no space before a full-width bracket */
const szChain = (id) => { const c = (D.scatter && D.scatter.chains || []).find((x) => x.id === id) || (D.names && D.names[id] && { id, name: D.names[id].en, zh_name: D.names[id].zh, icon: D.names[id].icon }); return c; };
const szName = (id) => { const c = szChain(id); return c ? (lang === "zh" && c.zh_name ? c.zh_name : c.name) : id; };
function scatterSection() {
  const S = D.scatter; if (!S) return "";
  const plot = scatterSVG("main");
  return `<section class="sigsz" id="sig-sizes" aria-labelledby="sig-sizes-h">
    <div class="sigsz-h"><h2 id="sig-sizes-h">${esc(L("sz_h"))}</h2>${shareMenu(scatterShare("main", true))}</div>
    <div class="sigsz-tog" role="group" aria-label="${esc(L("sz_h"))}">
      <button type="button" class="btn sm" data-sigszm="main" aria-pressed="true">${esc(L("sz_btn")(L("sz_main"), S.groups.main.n))}</button>
      <button type="button" class="btn sm" data-sigszm="all" aria-pressed="false">${esc(L("sz_btn")(L("sz_all"), S.groups.all.n))}</button>
    </div>
    <div class="sigsz-leg" role="group" aria-label="${esc(L("sz_h"))}">${Object.keys(L("sz_fam")).map((k) => `<button type="button" class="sigsz-fam" data-sigszf="${k}" aria-pressed="false"><i style="--point:${SZ_COL[k]}"${k === "classical" ? ` class="ho"` : ""}></i>${esc(L("sz_fam")[k])}</button>`).join("")}<span class="sigsz-marks" id="sigsz-marks">${scatterMarks("main", plot)}</span>${S.unused.length ? `<span class="sigsz-unused">${esc(L("sz_unused")(S.unused.slice(0, 2).map((f) => L("nfam")[f]).join(lang === "zh" ? "、" : ", "), S.unused.length > 2, S.n))}</span>` : ""}</div>
    <p class="note-small sigsz-num" id="sigsz-num">${esc(scatterNum("main"))}</p>
    <label class="sigsz-picker"><span>${esc(L("sz_pick"))}</span><select id="sigsz-choice"><option value="">${esc(L("sz_choose"))}</option>${scatterChoices("main")}</select></label>
    <div class="sigsz-stage">
      <div class="sigsz-plot" id="sigsz-plot">${plot}<div class="sigsz-tip" id="sigsz-tip" hidden></div></div>
      <div class="sigsz-sheet" id="sigsz-sheet" hidden></div>
    </div>
    <div id="sigsz-out">${scatterOut("main")}</div>
    <p class="note-small sigsz-foot">${esc(L("sz_note"))}</p>
    <details class="dsc sigsz-more"><summary>${esc(L("sz_more"))}${ICON_CHEV}</summary>
      <p class="note-small">${esc(L("sz_falcon"))}</p>
      <p class="note-small">${esc(L("sz_src"))} · <a href="${esc(D.repo)}" target="_blank" rel="noopener">GitHub\u00a0↗</a></p>
    </details>
  </section>`;
}
/* the marks of the drawing the reader sees, each as it is drawn: a white ring, a hollow circle, and the small dot a moved circle leaves behind */
const scatterMarks = (mode, svg) => [["sigsz-own\"", "sigsz-ownk", "<i></i>", L("sz_own")], ["sigsz-ref\"", "sigsz-holk", `<i class="ho"></i>`, L("sz_hol")[mode]],
  ["sigsz-true\"", "sigsz-truek", `<svg viewBox="0 0 26 14" width="26" height="14" aria-hidden="true"><line x1="3.5" y1="10.5" x2="17" y2="6"/><circle cx="3.5" cy="10.5" r="2.5"/><circle class="sigsz-big" cx="19.5" cy="5.5" r="5"/></svg>`, L("sz_true")]]
  .filter(([c]) => svg.includes(c)).map(([, k, ico, t]) => `<span class="${k}">${ico}<b>${esc(t)}</b></span>`).join("");
/* the chains of the chosen button: how many are in the chart, and the rest by name and reason under it (sig_scatter.py chart_groups), so the
   two always add up to the number on the button */
const outN = (mode) => D.scatter.groups[mode].out.reduce((n, [, ids]) => n + ids.length, 0);
const scatterNum = (mode) => L("sz_num")(D.scatter.groups[mode].drawn, outN(mode));
const OUT_MAX = 12; /* chains named per reason before "Show N more" */
const scatterOut = (mode) => { const n = outN(mode); if (!n) return "";
  return `<div class="sigsz-outb"><h3>${esc(L("sz_out")(n))}</h3>${D.scatter.groups[mode].out.map(([why, ids]) => { const rest = ids.length - OUT_MAX;
    return `<div class="sigsz-why" data-why="${why}"><b>${esc(L("sz_why")[why])}<span>\u00a0·\u00a0${ids.length}</span></b><ul class="chs pill">${ids.map((id, i) => `<li${rest > 1 && i >= OUT_MAX ? " data-x hidden" : ""}>${chainLink(szChain(id), 20)}</li>`).join("")}${rest > 1 ? `<li><button type="button" class="link-btn" data-fold data-n="${rest}" aria-expanded="false">${esc(L("list_more")(rest))}</button></li>` : ""}</ul></div>`; }).join("")}</div>`; };
function scatterCount(p, mode) {
  if (mode === "main") return p.n_main;
  return p.n_all;
}
/* the same in share.py scatter_facts: the picture and the link of the group picked (0.7.60) */
const scatterFacts = (mode) => ({ t: "scatter", n: D.scatter.groups[mode].drawn, ...(mode === "main" ? { m: "main" } : {}), pts: scatterPoints(mode).map((p) => ({ id: p.id, name: p.name, fam: p.family, pk: p.pk, sig: p.sig, n: scatterCount(p, mode), ids: (mode === "main" ? ["mainnet"] : ["mainnet", "verify", "proposal", "testnet"]).flatMap((k) => p.chains[k]) })) });
const scatterShare = (mode, card, fam, dot) => { const path = `designers/share/sizes${mode === "all" ? "-all" : ""}/`, f = { ...scatterFacts(mode), ...(fam ? { on: fam } : {}) }, q = [["family", fam], ["point", dot]].filter((x) => x[1]).map((x) => x.join("=")).join("&"), url = D.site_url + path + (q ? "?" + q : "");
  return { id: "sig-sizes", ico: L("share") + CO() + L("sz_h"), say: PQSay.of(f).post, url, date: D.asof, ...(card ? { card: ogOf(url), imageError: true } : { job: { kind: "scatter", size: "og", path, ...byDay(), f } }), fn: `post-quantum-signature-sizes${mode === "all" ? "-all" : ""}${fam ? "-" + fam : ""}${lang === "zh" ? "-zh" : ""}` }; };
const scatterPoints = (mode) => D.scatter.points.filter((p) => scatterCount(p, mode) > 0 || p.ref || p.family === "classical");
/* 0.7.25: the picker's points grouped by family (the legend's order and words), by name inside each */
const scatterChoices = (mode, family = "") => { const ps = scatterPoints(mode).filter((p) => !family || p.family === family);
  return Object.keys(SZ_COL).map((f) => { const g = ps.filter((p) => p.family === f).sort((a, b) => szLabel(a).localeCompare(szLabel(b), undefined, { numeric: true }));
    return g.length ? `<optgroup label="${esc(L("sz_fam")[f] || f)}">${g.map((p) => `<option value="${esc(p.id)}" translate="no">${esc(szLabel(p))}</option>`).join("")}</optgroup>` : ""; }).join("")
    + ps.filter((p) => !Object.hasOwn(SZ_COL, p.family)).map((p) => `<option value="${esc(p.id)}" translate="no">${esc(szLabel(p))}</option>`).join(""); };
function scatterSVG(mode, compact = false) {
  const S = D.scatter, pts = scatterPoints(mode);
  const W = compact ? 560 : 920, H = compact ? 520 : 500; /* 0.7.24: taller on a phone, so the dots crowd less */
  const Lx = compact ? 94 : 72, Rx = 32, Ty = 36, By = 66;
  const xs = S.points.map((p) => p.pk), ys = S.points.map((p) => p.sig);
  const xmin = Math.log10(Math.min(...xs) * 0.7), xmax = Math.log10(Math.max(...xs) * 1.4);
  const ymin = Math.log10(Math.min(...ys) * 0.7), ymax = Math.log10(Math.max(...ys) * 1.4);
  const X = (v) => Lx + (Math.log10(v) - xmin) / (xmax - xmin) * (W - Lx - Rx);
  const Y = (v) => (H - By) - (Math.log10(v) - ymin) / (ymax - ymin) * (H - Ty - By);
  const ticks = (lo, hi) => { const a = Math.ceil(lo), b = Math.floor(hi), o = []; for (let e = a; e <= b; e++) o.push(10 ** e); return o; };
  const lab = (v) => v >= 1e6 ? (v / 1e6) + "M" : v >= 1e3 ? (v / 1e3) + "k" : String(v);
  const grid = ticks(xmin, xmax).map((v) => `<line class="sigsz-g" x1="${X(v)}" y1="${Ty}" x2="${X(v)}" y2="${H - By}"/><line class="sigsz-tk" x1="${X(v)}" y1="${H - By}" x2="${X(v)}" y2="${H - By + 6}"/><text class="sigsz-t" x="${X(v)}" y="${H - By + 18}" text-anchor="middle">${lab(v)}</text>`).join("")
    + ticks(ymin, ymax).map((v) => `<line class="sigsz-g" x1="${Lx}" y1="${Y(v)}" x2="${W - Rx}" y2="${Y(v)}"/><line class="sigsz-tk" x1="${Lx - 6}" y1="${Y(v)}" x2="${Lx}" y2="${Y(v)}"/><text class="sigsz-t" x="${Lx - 10}" y="${Y(v) + 4}" text-anchor="end">${lab(v)}</text>`).join("");
  const axes = `<line class="sigsz-axl" x1="${Lx}" y1="${Ty}" x2="${Lx}" y2="${H - By}"/><line class="sigsz-axl" x1="${Lx}" y1="${H - By}" x2="${W - Rx}" y2="${H - By}"/>`;
  /* 0.7.25: big dots are drawn first (under the small ones). 0.7.26 (B3): dots that would cover each other are moved apart until
     none overlaps, so every count can be read and every dot tapped; a dot moved off its value (more than 0.85 of its radius) keeps
     a thin line to a small mark at its true point (where the crosshair goes); no dot is moved to another value */
  const placed = pts.map((p) => { const n = scatterCount(p, mode), x = X(p.pk), y = Y(p.sig); return { p, n, x, y, x0: x, y0: y, r: (compact ? 14 : 10) + Math.sqrt(n) * 2 }; }).sort((a, b) => b.r - a.r);
  for (let it = 0; it < 120; it++) {
    let moved = false;
    for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i], b = placed[j], need = a.r + b.r + 2;
      let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d >= need) continue;
      if (d < 0.01) { dx = 1; dy = -1; d = Math.SQRT2; } /* the same value: the later one steps up and right */
      const push = (need - d) / 2, ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push; moved = true;
    }
    for (const q of placed) { const ox = q.x - q.x0, oy = q.y - q.y0, o = Math.hypot(ox, oy), m = q.r * 2.5; if (o > m) { q.x = q.x0 + ox / o * m; q.y = q.y0 + oy / o * m; }
      q.x = Math.min(W - Rx - q.r, Math.max(Lx + q.r, q.x)); q.y = Math.min(H - By - q.r, Math.max(Ty + q.r, q.y)); }
    if (!moved) break;
  }
  const leads = placed.filter((q) => Math.hypot(q.x - q.x0, q.y - q.y0) > q.r * 0.85).map((q) => `<line class="sigsz-lead" x1="${q.x0}" y1="${q.y0}" x2="${q.x}" y2="${q.y}"/><circle class="sigsz-true" cx="${q.x0}" cy="${q.y0}" r="2.5"/>`).join("");
  const dots = placed.map(({ p, n, r, x, y, x0, y0 }) => {
    const title = `${szLabel(p)} · ${szCat(p)} · ${L("sz_pk")} ${p.pk} / ${L("sz_sig")} ${p.sig}`;
    return `<g class="sigsz-pt${n ? "" : " sigsz-ref"}" data-id="${esc(p.id)}" data-fam="${esc(p.family)}" tabindex="0" role="button" aria-pressed="false" aria-label="${esc(title)}">
      <circle class="sigsz-dot" cx="${x}" cy="${y}" r="${r}" data-vx="${x0}" data-vy="${y0}" style="--point:${SZ_COL[p.family] || "#888"}"/>
      ${n ? `<text class="sigsz-n" x="${x}" y="${y}" dy=".35em" text-anchor="middle">${n}</text>` : ""}${p.own && n ? `<circle class="sigsz-own" cx="${x}" cy="${y}" r="${r - 2.2}"/>` : ""}</g>`;
  }).join("");
  const cross = `<g class="sigsz-xh" aria-hidden="true"><line class="sigsz-xh-x"/><line class="sigsz-xh-y"/></g>`;
  return `<svg class="sigsz-svg" viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(L("sz_h"))}" data-lx="${Lx}" data-by="${By}" data-h="${H}">${grid}${axes}${wmText((Lx + W - Rx) / 2, (Ty + H - By) / 2, W - Lx - Rx, H - Ty - By)}
    <text class="sigsz-ax" x="${(Lx + W - Rx) / 2}" y="${H - 12}" text-anchor="middle">${esc(L("sz_pk_ax"))}</text>
    <text class="sigsz-ax" transform="translate(${compact ? 24 : 18} ${(Ty + H - By) / 2}) rotate(-90)" text-anchor="middle">${esc(L("sz_sig_ax"))}</text>
    ${cross}<g aria-hidden="true">${leads}</g>${dots}</svg>`;
}
function scatterDetail(p, mode) {
  const bags = mode === "main" ? { mainnet: p.chains.mainnet } : p.chains;
  const groups = ["mainnet", "verify", "testnet", "proposal"].filter((k) => (bags[k] || []).length);
  const logos = (ids) => ids.map((id) => { const c = szChain(id) || { id, name: id }; return `<a class="sigsz-ch" href="${chainURL(id)}">${chainIcon(c, 28)}<span>${esc(szName(id))}</span></a>`; }).join("");
  const apart = !p.apart ? [] : [...new Set(mode === "main" ? p.apart.mainnet : Object.values(p.apart).flat())];
  const body = groups.length ? groups.map((k) => `<div class="sigsz-grp"><h3>${esc(L("sz_g")[k])} · ${bags[k].length}</h3><div class="sigsz-chs">${logos(bags[k])}</div></div>`).join("") : `<p>${esc(L("sz_ref")[mode])}</p>`;
  return `<div class="sigsz-card" data-id="${esc(p.id)}">
    <div class="sigsz-chd"><b translate="no">${esc(szLabel(p))}</b><button type="button" class="btn sm" data-sigszx>${esc(L("sz_close"))}</button></div><div class="sigsz-cb">
    <p>${esc(szCat(p))} · ${esc(L("sz_fam")[p.family] || p.family)}${p.own ? ` · ${esc(L("sz_ownp"))}` : ""}</p>
    <p>${esc(L("sz_pk"))} ${esc(L("sz_bytes")(p.pk))} · ${esc(L("sz_sig"))} ${esc(L("sz_bytes")(p.sig))}</p>
    <p class="note-small">${[esc(lang === "zh" ? String(p.encoding).replace(/\(/g, "（").replace(/\)/g, "）").replace(/, /g, "，") : p.encoding), p.src && `<a href="${esc(p.src)}" target="_blank" rel="noopener">${esc(L("dz_src"))}\u00a0↗</a>`].filter(Boolean).join(" · ")}</p>
    ${body}
    ${apart.length ? `<div class="sigsz-grp sigsz-apart"><h3>${esc(L("dz_apart"))} · ${apart.length}</h3><div class="sigsz-chs">${logos(apart)}</div></div>` : ""}
    </div><button type="button" class="link-btn sigsz-dn" data-sigszd hidden></button>
  </div>`;
}
function scatterTip(p, mode) {
  const n = scatterCount(p, mode), ids = mode === "main" ? p.chains.mainnet : [...new Set(["mainnet", "verify", "testnet", "proposal"].flatMap((k) => p.chains[k]))];
  const ex = L("sz_ex")(ids.slice(0, 3).map((id) => chainLab(szChain(id) || { id, name: id })).join(lang === "zh" ? "、" : ", "), n - Math.min(3, n)); /* 0.7.39: three names after "10 chains" read as all of them */
  return `<b translate="no">${esc(szLabel(p))}</b><span>${esc(L("sz_fam")[p.family] || p.family)}</span>
    <span>${esc(L("sz_pk"))} ${esc(L("sz_bytes")(p.pk))} · ${esc(L("sz_sig"))} ${esc(L("sz_bytes")(p.sig))}</span>
    <span>${n ? esc(L("sz_n")(n)) + CO() + ex : esc(L("sz_ref")[mode])}</span>`;
}
function bindScatter() {
  const root = document.getElementById("sig-sizes"); if (!root || !D.scatter) return;
  let mode = "main", locked = "", fam = "", spot = "";
  const plot = document.getElementById("sigsz-plot"), sheet = document.getElementById("sigsz-sheet");
  const choice = document.getElementById("sigsz-choice");
  const points = () => plot.querySelectorAll(".sigsz-pt");
  const updateChoices = () => {
    setHTML(choice, `<option value="">${esc(L("sz_choose"))}</option>${scatterChoices(mode, fam)}`);
    choice.value = locked;
  };
  const tipEl = () => document.getElementById("sigsz-tip");
  const narrow = matchMedia("(max-width: 720px)");
  const phone = () => narrow.matches;
  /* 0.7.25: a clicked point's card opens beside the dot on a desktop (a popover, turned to whichever side has room); on a phone or any
     screen without hover it is a sheet that slides up from the bottom, closed by a swipe down, a tap outside, × or Escape */
  const asSheet = () => phone() || touchScreen();
  const stage = root.querySelector(".sigsz-stage"), bg = document.createElement("div");
  bg.className = "sigsz-bg"; bg.hidden = true; stage.appendChild(bg);
  const dotOf = () => [...points()].find((g) => g.dataset.id === locked);
  const svgOf = () => plot.querySelector("svg");
  const hideTip = () => { const tip = tipEl(); if (tip) { tip.hidden = true; setHTML(tip, ""); } };
  const hideCross = () => { const xh = plot.querySelector(".sigsz-xh"); if (xh) xh.classList.remove("on"); root.querySelectorAll(".sigsz-pt").forEach((g) => g.classList.remove("sigsz-hov")); };
  const paintFam = () => {
    const on = fam || spot;
    root.querySelectorAll(".sigsz-pt").forEach((g) => {
      const dim = !!(on && g.dataset.fam !== on);
      g.classList.toggle("sigsz-dim", dim);
      g.classList.toggle("sigsz-hot", !!(on && g.dataset.fam === on));
      g.setAttribute("tabindex", fam && dim ? "-1" : "0");
    });
    root.querySelectorAll("[data-sigszf]").forEach((b) => {
      b.classList.toggle("sigsz-hot", b.dataset.sigszf === on);
      b.setAttribute("aria-pressed", String(b.dataset.sigszf === fam));
    });
  };
  const close = () => {
    locked = ""; sheet.hidden = true; setHTML(sheet, ""); choice.value = "";
    sheet.classList.remove("sigsz-bs", "sigsz-pop", "sigsz-in"); sheet.removeAttribute("role"); sheet.removeAttribute("aria-label"); sheet.style.cssText = "";
    bg.hidden = true; document.documentElement.classList.remove("sigsz-open");
    hideTip(); hideCross();
    points().forEach((g) => { g.classList.remove("sigsz-on"); g.setAttribute("aria-pressed", "false"); });
  };
  const showCross = (pt) => {
    const svg = svgOf(), xh = svg && svg.querySelector(".sigsz-xh"), dot = pt.querySelector(".sigsz-dot"); if (!svg || !xh || !dot) return;
    const cx = +(dot.dataset.vx || dot.getAttribute("cx")), cy = +(dot.dataset.vy || dot.getAttribute("cy")); /* the crosshair marks the value, not the eased dot */
    const { lx, by, h } = svg.dataset;
    const vx = xh.querySelector(".sigsz-xh-x"), hy = xh.querySelector(".sigsz-xh-y");
    vx.setAttribute("x1", cx); vx.setAttribute("x2", cx); vx.setAttribute("y1", cy); vx.setAttribute("y2", +h - +by);
    hy.setAttribute("x1", lx); hy.setAttribute("x2", cx); hy.setAttribute("y1", cy); hy.setAttribute("y2", cy);
    xh.classList.add("on");
    root.querySelectorAll(".sigsz-pt").forEach((g) => g.classList.toggle("sigsz-hov", g === pt));
  };
  const open = (id) => {
    const pt = [...points()].find((g) => g.dataset.id === id);
    if (!pt || (fam && pt.dataset.fam !== fam)) { close(); return; }
    const p = D.scatter.points.find((x) => x.id === id);
    locked = id; hideTip(); choice.value = id;
    setHTML(sheet, scatterDetail(p, mode)); sheet.hidden = false; place(pt, p);
    points().forEach((g) => {
      g.classList.toggle("sigsz-on", g === pt);
      g.setAttribute("aria-pressed", String(g === pt));
    });
    showCross(pt);
  };
  /* 0.7.39: a card longer than its room ends on a whole row and says how many chains are further down; the button (or a scroll) goes there */
  const below = () => { const cb = sheet.querySelector(".sigsz-cb"), dn = sheet.querySelector("[data-sigszd]"); if (!cb || !dn || dn.hidden) return;
    /* a chain can stand in two groups (NEAR: on mainnet, and a proposal for the rest): it counts once, where it is first read */
    const end = cb.getBoundingClientRect().bottom + 2, rows = [...cb.querySelectorAll(".sigsz-ch")], low = rows.filter((a) => a.getBoundingClientRect().bottom > end), ids = (l) => new Set(l.map((a) => a.getAttribute("href")));
    const up = ids(rows.filter((a) => !low.includes(a))), n = [...ids(low)].filter((h) => !up.has(h)).length || low.length;
    dn.style.visibility = n ? "" : "hidden"; if (n) setHTML(dn, `${esc(L("sz_dn")(n))}${ICON_CHEV}`); };
  const fit = () => {
    const cb = sheet.querySelector(".sigsz-cb"), dn = sheet.querySelector("[data-sigszd]"); if (!cb || !dn) return;
    cb.style.maxHeight = ""; dn.hidden = true;
    if (cb.scrollHeight <= cb.clientHeight + 1) return;
    dn.hidden = false; setHTML(dn, `${esc(L("sz_dn")(1))}${ICON_CHEV}`);
    const top = cb.getBoundingClientRect().top - cb.scrollTop, room = cb.clientHeight;
    const ends = [...cb.querySelectorAll("p, .sigsz-ch")].map((e) => Math.ceil(e.getBoundingClientRect().bottom - top)).filter((b) => b <= room);
    if (ends.length) cb.style.maxHeight = Math.max(...ends) + 1 + "px";
    below();
  };
  sheet.addEventListener("scroll", below, { capture: true, passive: true });
  /* 0.7.39: neither the popup nor the card lies on the numbers under the chart */
  const floorY = () => Math.max(...[...root.querySelectorAll(".sigsz-axl")].map((l) => l.getBoundingClientRect().bottom)) - 6;
  const place = (pt, p) => {
    sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-label", szLabel(p));
    if (asSheet()) {
      sheet.classList.remove("sigsz-pop"); sheet.classList.add("sigsz-bs"); sheet.style.cssText = "";
      if (!sheet.querySelector(".sigsz-grab")) sheet.insertAdjacentHTML("afterbegin", `<i class="sigsz-grab" aria-hidden="true"></i>`); /* html-ok: a drawn bar, no page text */
      bg.hidden = false; document.documentElement.classList.add("sigsz-open"); fit();
      requestAnimationFrame(() => sheet.classList.add("sigsz-in"));
      return;
    }
    sheet.classList.remove("sigsz-bs", "sigsz-in"); sheet.classList.add("sigsz-pop"); bg.hidden = true; document.documentElement.classList.remove("sigsz-open");
    const sb = stage.getBoundingClientRect(), r = (pt.querySelector(".sigsz-dot") || pt).getBoundingClientRect(), gap = 12;
    sheet.style.left = "0px"; sheet.style.top = "0px"; sheet.style.maxHeight = Math.round(Math.max(300, Math.min(560, innerHeight - 16, floorY() - sb.top))) + "px"; fit();
    const w = sheet.offsetWidth, h = sheet.offsetHeight, vw = document.documentElement.clientWidth;
    /* right of the dot; the left side when the right has no room; over the dot's column, clear of it, when neither has */
    let x = r.right + gap;
    if (x + w > Math.min(sb.right, vw - 8)) x = r.left - gap - w;
    if (x < Math.max(sb.left, 8)) x = Math.max(sb.left, Math.min(r.left + r.width / 2 - w / 2, Math.min(sb.right, vw - 8) - w));
    let y = r.top + r.height / 2 - h / 2;
    y = Math.max(sb.top, Math.max(8, Math.min(y, Math.min(sb.bottom, innerHeight - 8, floorY() - h >= sb.top - 1 ? floorY() : Infinity) - h)));
    sheet.style.left = x - sb.left + "px"; sheet.style.top = y - sb.top + "px";
  };
  const remember = (e) => VSTEP.setAll([["sizes", mode, "main"], ["family", fam, ""], ["point", locked, ""]], e);
  const select = (id, e) => {
    if (id) open(id); else close();
    remember(e);
    if (locked && e.type === "keydown") { const x = sheet.querySelector("[data-sigszx]"); if (x) x.focus({ preventScroll: true }); }
  };
  const showTip = (pt) => {
    const tip = tipEl(); if (!tip || phone() || pt.dataset.id === locked) return;
    const p = D.scatter.points.find((x) => x.id === pt.dataset.id); if (!p) return;
    setHTML(tip, scatterTip(p, mode)); tip.hidden = false;
    const box = plot.getBoundingClientRect(), r = pt.getBoundingClientRect();
    let x = r.left - box.left + r.width + 8, y = r.top - box.top - 8;
    tip.style.left = "0px"; tip.style.top = "0px";
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    if (x + tw > box.width - 8) x = r.left - box.left - tw - 8;
    y = Math.min(y, floorY() - box.top - th);
    if (y < 8) y = 8; if (x < 8) x = 8;
    tip.style.left = x + "px"; tip.style.top = y + "px";
  };
  const nearest = (ev) => {
    let best = null, bd = phone() ? 28 : 16;
    root.querySelectorAll(".sigsz-pt").forEach((g) => {
      if (g.classList.contains("sigsz-dim") && fam) return;
      const r = (g.querySelector(".sigsz-dot") || g).getBoundingClientRect();
      /* B3: measured from the dot's edge, so a tap within 28 px (a phone) or 16 px of a dot picks it, whatever its size */
      const d = Math.max(0, Math.hypot(ev.clientX - (r.left + r.width / 2), ev.clientY - (r.top + r.height / 2)) - r.width / 2);
      if (d < bd || (best && d === bd)) { bd = d; best = g; } /* ties go to the topmost dot */
    });
    return best;
  };
  const render = (id) => {
    const svg = scatterSVG(mode, phone());
    setHTML(plot, svg + `<div class="sigsz-tip" id="sigsz-tip" hidden></div>`); setHTML(document.getElementById("sigsz-marks"), scatterMarks(mode, svg));
    root.querySelectorAll("[data-sigszm]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.sigszm === mode)));
    setHTML(document.getElementById("sigsz-num"), esc(scatterNum(mode))); setHTML(document.getElementById("sigsz-out"), scatterOut(mode));
    close(); paintFam(); updateChoices(); if (id) open(id);
  };
  const restore = () => {
    mode = VSTEP.get("sizes") === "all" ? "all" : "main";
    const family = VSTEP.get("family");
    fam = Object.hasOwn(SZ_COL, family) ? family : "";
    spot = "";
    render(VSTEP.get("point"));
  };
  if (phone() && !location.hash.startsWith("#v?")) render("");
  VSTEP.bind("sizes", "main", restore);
  SHARE_LIVE["sh-sig-sizes"] = () => scatterShare(mode, false, fam, locked);
  if ((VSTEP.get("sizes") || fam) && !locked) showAt(document.getElementById("sig-sizes")); /* a link to the group "All", or to a family, opens at the chart */
  /* B5: a link to one dot (#v?point=…) opens at the chart, its card open, not at the top of the page */
  /* 0.7.26 (独立验收 #3): kept in place while the page settles (fonts, lazily drawn sections above), until the reader scrolls or
     touches; on a phone the chosen dot sits in the space above the sheet, so the sheet covers the chart's lower part, not other text */
  if (locked && !PLACE.pending) {
    let quit = false; const IN = ["wheel", "touchstart", "keydown", "pointerdown"], stop = () => { quit = true; IN.forEach((k) => removeEventListener(k, stop, true)); };
    IN.forEach((k) => addEventListener(k, stop, { capture: true, passive: true }));
    const go = () => {
      const sz = document.getElementById("sig-sizes"), d = dotOf(); if (quit || !sz || !locked) return;
      if (!d) { sz.scrollIntoView({ block: "start" }); return; }
      const top = parseFloat(getComputedStyle(sz).scrollMarginTop) || 64, r = d.getBoundingClientRect(), mid = r.top + r.height / 2;
      if (asSheet()) { const sh = sheet.offsetHeight || innerHeight / 2; scrollBy(0, mid - (top + (innerHeight - sh - top) / 2)); }
      else { const st = sz.getBoundingClientRect().top - top; scrollBy(0, mid - st < innerHeight - top - 40 ? st : mid - (top + (innerHeight - top) / 2)); place(d, D.scatter.points.find((x) => x.id === locked)); }
    };
    requestAnimationFrame(() => { go(); requestAnimationFrame(go); });
    if (document.fonts) document.fonts.ready.then(() => requestAnimationFrame(go));
    if (document.readyState !== "complete") addEventListener("load", go, { once: true });
    [300, 800, 1600].forEach((t) => setTimeout(go, t)); setTimeout(stop, 1700);
  }
  const restoreFromAnchor = () => {
    if (location.hash && !location.hash.startsWith("#v?") && (mode !== "main" || fam || locked)) restore();
  };
  addEventListener("hashchange", restoreFromAnchor);
  narrow.addEventListener("change", () => render(locked));
  choice.addEventListener("change", (e) => select(choice.value, e));
  root.addEventListener("click", (e) => {
    const m = e.target.closest("[data-sigszm]");
    if (m) {
      if (mode !== m.dataset.sigszm) { mode = m.dataset.sigszm; render(locked); remember(e); }
      return;
    }
    const fb = e.target.closest("[data-sigszf]");
    if (fb) {
      fam = fam === fb.dataset.sigszf ? "" : fb.dataset.sigszf; spot = "";
      paintFam(); updateChoices(); if (locked) open(locked); remember(e); return;
    }
    if (e.target.closest("[data-sigszd]")) { const cb = sheet.querySelector(".sigsz-cb"); cb.scrollBy({ top: cb.clientHeight - 24, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); return; }
    if (e.target.closest("[data-sigszx]")) { const d = dotOf(); select("", e); (d && !asSheet() ? d : choice.nextElementSibling && choice.nextElementSibling.classList.contains("ddsel") ? choice.nextElementSibling.querySelector(".dd-btn") : choice).focus({ preventScroll: true }); return; }
    if (e.target.closest(".sigsz-svg")) {
      const pt = nearest(e);
      select(pt && pt.dataset.id !== locked ? pt.dataset.id : "", e);
    }
  });
  bg.addEventListener("click", (e) => select("", e));
  /* a click anywhere else on the page closes the card (the chart itself picks or closes on its own click) */
  document.addEventListener("pointerdown", (e) => { if (locked && !asSheet() && !sheet.contains(e.target) && !e.target.closest(".sigsz-svg, .ddsel, #sigsz-choice, .share")) select("", e); }, true);
  addEventListener("resize", () => { const d = dotOf(); if (locked && d && !asSheet()) place(d, D.scatter.points.find((x) => x.id === locked)); });
  /* the sheet follows a finger down and closes like every other sheet (dragOff); while its text is scrolled, the finger scrolls that */
  dragOff(sheet, { can: (e) => { const cb = sheet.querySelector(".sigsz-cb"); return sheet.classList.contains("sigsz-bs") && !(cb && cb.scrollTop > 0 && cb.contains(e.target)); }, done: () => select("", new Event("close")) });
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && locked && !root.querySelector(".share-b[aria-expanded='true']")) {
      const d = dotOf(), inside = sheet.contains(e.target);
      select("", e); if (inside && d) d.focus({ preventScroll: true }); return;
    }
    const pts = [...root.querySelectorAll(".sigsz-pt[tabindex='0']")];
    const pt = e.target.closest(".sigsz-pt");
    if (pt && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); select(pt.dataset.id === locked ? "" : pt.dataset.id, e); return; }
    if (pt && (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === "ArrowLeft" || e.key === "ArrowUp")) {
      e.preventDefault(); const i = pts.indexOf(pt), n = pts.length; if (!n) return;
      const to = pts[(i + (e.key === "ArrowLeft" || e.key === "ArrowUp" ? n - 1 : 1)) % n]; to.focus();
    }
  });
  root.addEventListener("pointerover", (e) => {
    const fb = e.target.closest("[data-sigszf]"); if (fb && !fam) { spot = fb.dataset.sigszf; paintFam(); }
  });
  root.addEventListener("pointermove", (e) => {
    if (!e.target.closest(".sigsz-svg")) return;
    /* 0.7.25: with a card open, hovering another dot still tells its sizes (the crosshair stays on the chosen one) */
    const pt = nearest(e);
    if (locked) { if (pt && pt.dataset.id !== locked) showTip(pt); else hideTip(); return; }
    if (pt) { showCross(pt); showTip(pt); } else { hideTip(); hideCross(); }
  });
  root.addEventListener("pointerout", (e) => {
    if (e.target.closest("[data-sigszf]") && (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest("[data-sigszf]"))) { spot = ""; paintFam(); }
    if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest("#sigsz-plot")) { hideTip(); if (!locked) hideCross(); }
  });
  root.addEventListener("focusin", (e) => { const pt = e.target.closest(".sigsz-pt"); if (pt) { showCross(pt); showTip(pt); } });
  root.addEventListener("focusout", (e) => { if (!locked && (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest(".sigsz-pt"))) { hideTip(); hideCross(); } });
}

/* ---------- signature designers (NIST's public record) ---------- */
/* a name's search form: no accents or case, ß as ss, and ue/oe/ae folded to u/o/a so Hülsing, Huelsing and Hulsing meet */
const deKey = (s) => String(s || "").replace(/ß/g, "ss").replace(/([AaOoUu])\u0308/g, "$1").replace(/[äÄ]/g, "a").replace(/[öÖ]/g, "o").replace(/[üÜ]/g, "u");
const wordDist = (w, t) => { const a = w.replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u"), b = t.replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u");
  return Math.min(PQSearch.ed(a, b, 3), b.length > a.length ? PQSearch.ed(a, b.slice(0, a.length), 3) : 9); };
const nameKey = (s) => deKey(s).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[.'’]/g, "").replace(/[^a-z0-9一-鿿]+/g, " ").trim();
function renderDesigners() {
  chrome("designers");
  const P = D.people, algos = P.algos, NO = 'translate="no"';
  const stepL = (a) => L("dz_step")[a.step];
  const src = (a) => `<a href="${esc(a.url)}" target="_blank" rel="noopener">${esc(L("dz_src"))}\u00a0↗</a>`;
  const chips = (a) => (a.kem ? `<span class="chip">${esc(L("dz_kem"))}</span>` : "") + (a.wd ? `<span class="chip">${esc(L("dz_wd")[a.wd])}</span>` : "");
  const note = (a) => a.note ? `<p class="dz-st">${esc(T(a.note))}</p>` : "";
  /* F5: each standard's card lists four names, then "Show all 18", so the three cards stand level */
  /* §6.2 (12-09): a standard's card leads with its NIST status and the chains using it; the designers sit in a fold */
  /* a final standard with a NIST note shows only "Final standard": the note under it gives the date in NIST's words (build_site.py checks it does) */
  const stChip = (o) => `<span class="chip">${esc(L(o.status === "final" ? "dz_final_l" : "dz_indev_l"))}</span>`;
  const stLine = (o, noted) => (o.status === "final" && noted ? "" : `<p class="reach">${esc(o.status === "final" ? L("dz_final")(fmtDate(o.date)) : L("dz_indev")(dayShort(o.checked)))}</p>`);
  /* 0.7.8 §6: every name opens that person's page */
  const slugOf = new Map(P.people.map((p) => [p.n, p.slug]));
  const who = (n) => (slugOf.has(n) ? `<a class="dz-pl" href="${href(`designers/${slugOf.get(n)}/`)}" ${NO}><b>${esc(n)}</b></a>` : `<b ${NO}>${esc(n)}</b>`);
  const teamAll = (a) => `<ul class="authors">${a.team.map((p) => `<li hidden data-x>${who(p.n)}${p.a.length ? `<span class="org" lang="en" title="${esc(L("dz_affil"))}">${esc(p.a.join(" · "))}</span>` : ""}</li>`).join("")}</ul>`;
  /* the chains whose algo_chips name this scheme (worked out in build_site.py from data/chains.json), each linking to its page */
  const usedBy = (a, always) => { const u = (D.uses || {})[a.id] || []; if (!u.length && !always) return "";
    const sep = " ", link = (c) => c.var ? `<span class="dz-v">${chainLink(c, 16, " " + NO)}<span class="note-small">${lang === "zh" ? "（" : "("}${esc(L("nist_var"))}${lang === "zh" ? "）" : ")"}</span></span>` : chainLink(c, 16, " " + NO); /* 0.7.63: the note keeps to its chain; on a phone it ended beside the logo of the next one */
    /* 0.7.56: three counts, each saying where the scheme runs; the first ten of each show, the rest sit behind "+n" */
    const part = ([k, t], i) => { const l = u.filter((c) => c.at === k); return l.length ? `<div class="dz-use${i && l.length > 3 ? " dz-fo" : ""}"><span class="k">${esc(t)} · ${l.length}</span>${i && l.length > 3 ? foldBtn(t) : ""}${l.slice(0, 10).map(link).join(sep)}${l.length > 10 ? `<details class="dsc dz-more"><summary>+${l.length - 10}${ICON_CHEV}</summary>${l.slice(10).map(link).join(sep)}</details>` : ""}</div>` : ""; };
    const ap = (D.apart || {})[a.id] || []; /* named after the scheme, not shown to be it: said on a line of its own, never counted (0.7.39) */
    return `${u.length ? Object.entries(L("dz_use")).map(part).join("") : `<div class="dz-use"><span class="none">${esc(L("dz_use0"))}</span></div>`}${ap.length ? `<p class="dz-apart"><span class="k">${esc(L("dz_apart"))} · ${ap.length}</span>${ap.map(link).join(sep)}</p>` : ""}`; };
  /* the three NIST signature standards of the post-quantum project in one row: final ones first (oldest publication first),
     then the one NIST is still writing; the older standard for stateful hash-based signatures (SP 800-208) runs the full
     width below, its few lines side by side, so no card in the row is half empty (12-09) */
  const stdCard = (a) => `<div class="card dz-card" id="a-${esc(a.id)}"><div class="dz-h"><h3 ${NO}>${esc(a.std.name)}</h3><span class="chip std" ${NO}>${esc(a.std.fips)}</span>${stChip(a.std)}</div>
      ${stLine(a.std, !!a.note)}${usedBy(a, true)}${note(a)}<details class="dsc dz-who"><summary>${esc(L("dz_team")(a.team.length))}${ICON_CHEV}</summary>${teamAll(a)}</details><p class="note-small"><a href="${esc(a.std.url)}" target="_blank" rel="noopener"${a.std.status === "final" ? ` ${NO}>${esc(a.std.fips)}` : `>${esc(L("dz_proj"))}`}\u00a0↗</a></p></div>`;
  const moreCard = (o) => `<div class="card dz-card dz-wide" id="a-${esc(o.id)}"><div class="dz-h"><h3 ${NO}>${esc(o.name)}</h3><span class="chip std" ${NO}>${esc(o.doc)}</span>${stChip(o)}</div>
      ${stLine(o)}${usedBy(o, true)}<p class="note-small"><a href="${esc(o.url)}" target="_blank" rel="noopener" ${NO}>${esc(o.doc)}\u00a0↗</a>${lang === "zh" ? "" : `<br>${esc(o.title)}`}</p></div>`;
  const std = algos.filter((a) => a.step === "standard").sort((x, y) => (x.std.status === "final" ? 0 : 1) - (y.std.status === "final" ? 0 : 1) || (x.std.date || "").localeCompare(y.std.date || "") || x.std.fips.localeCompare(y.std.fips)), rest = algos.filter((a) => a.step !== "standard");
  /* each group carries the day NIST announced that round (round 1 of the original call: the day the call closed; NIST's page
     gives no announcement day), from NIST's own pages; groups run newest first, withdrawn submissions last */
  const DZ_ROUND = { on3: ["2026-05-14", "https://csrc.nist.gov/News/2026/nist-advances-9-candidates-to-the-3rd-round-of-pqc"],
    on2: ["2024-10-24", "https://csrc.nist.gov/pubs/ir/8528/final"], on1: ["2023-07-17", "https://csrc.nist.gov/News/2023/additional-pqc-digital-signature-candidates"],
    r3f: ["2020-07-22", "https://csrc.nist.gov/pubs/ir/8309/final"], r3a: ["2020-07-22", "https://csrc.nist.gov/News/2020/pqc-third-round-candidate-announcement"],
    r2: ["2019-01-30", "https://csrc.nist.gov/news/2019/pqc-standardization-process-2nd-round-candidates"],
    r1: ["2017-11-30", "https://csrc.nist.gov/projects/post-quantum-cryptography/post-quantum-cryptography-standardization/round-1-submissions", true] };
  const byStep = new Map(); for (const a of rest) { if (!byStep.has(a.step)) byStep.set(a.step, []); byStep.get(a.step).push(a); }
  const groups = [...byStep].map(([k, a]) => ({ k, a, d: DZ_ROUND[k] })).sort((x, y) => (y.d ? y.d[0] : "0").localeCompare(x.d ? x.d[0] : "0"));
  const gDate = (g) => g.d ? `<span class="dz-d mono">${esc(L(g.d[2] ? "dz_closed" : "dz_ann")(fmtDate(g.d[0])))}</span>` : "";
  put("app", () => `<div class="page"><section class="how dz"><article class="prose wide">
    <h1>${esc(L("dz_title"))}</h1><p class="lede" data-desc hidden>${esc(L("dz_lede"))}</p>
    ${"" /* 0.7.8 (专页 12-10): the name search is the page's first tool, in a phone's first screen; results show in place under it */}
    <form class="dzq" id="dzq" role="search"><label for="dzq-i">${esc(L("dz_q_l"))}</label><span class="search">${ICON_SEARCH}<input id="dzq-i" type="search" placeholder="${esc(L("dz_q_ph"))}" ${RAW}></span><button type="submit" class="btn primary">${esc(L("dz_q_go"))}</button></form>
    <div class="dz-res" id="dz-res" role="status" aria-live="polite"></div>
    <h2 id="standards">${esc(L("dz_std_h"))}</h2>
    <div class="dz-std">${std.map(stdCard).join("")}${(P.more_std || []).map(moreCard).join("")}</div>
    ${scatterSection()}
    <h2 id="who">${esc(L("dz_who_h"))}</h2>
    <p class="dz-counts"><b>${esc(L("dz_counts")(P.counts, [true, false].map((f) => std.filter((a) => (a.std.status === "final") === f).map((a) => a.std.name))))}</b>${lang === "zh" ? "" : " "}${info(L("dz_note"), L("dz_title"))}</p>
    <p class="note-small">${esc(L("dz_where"))}</p>
    <h2 id="others">${esc(L("dz_other_h"))}</h2>
    <p class="note-small">${esc(L("dz_extra")(P.counts))}</p>
    ${groups.map((g) => `<details class="dsc dz-g" id="g-${g.k}"${g.d ? ` data-d="${g.d[0]}"` : ""}><summary><b>${esc(L("dz_step")[g.k])}</b><span class="n">${g.a.length}</span>${gDate(g)}${ICON_CHEV}</summary><div class="dz-list">${g.d ? `<p class="note-small dz-gs"><a href="${esc(g.d[1])}" target="_blank" rel="noopener">${esc(L("dz_gsrc")[g.k])}\u00a0↗</a></p>` : ""}${g.a.map((a) => `<div class="dz-row" id="a-${esc(a.id)}"><div class="dz-h"><b ${NO}>${esc(a.name)}</b><span class="dz-c">${chips(a)}${src(a)}</span></div>${note(a)}<p class="dz-names" ${NO}>${a.team.map((p) => esc(p.n)).join(", ")}</p>${usedBy(a)}</div>`).join("")}</div></details>`).join("")}
    <p><a href="${D.base}data/nist-signature-people.json">${ICON_DL} ${esc(L("dz_dl"))}</a></p>
  </article></section></div>`);
  if (PRE) return;
  bindScatter();
  document.getElementById("app").addEventListener("click", (e) => { const fd = e.target.closest("[data-fold]"); if (fd) foldList(fd); });
  for (const d of document.querySelectorAll("details.dz-who")) d.addEventListener("toggle", () => { for (const li of d.querySelectorAll("li[data-x]")) li.hidden = !d.open; });
  const byId = new Map(algos.map((a) => [a.id, a]));
  const keys = P.people.map((p) => [p.n, ...p.v, ...(p.s || [])].map((n) => nameKey(n).split(" ")));
  const res = document.getElementById("dz-res"), inp = document.getElementById("dzq-i");
  const openTo = (id) => { const el = document.getElementById("a-" + id); if (!el) return; const d = el.closest("details"); if (d) d.open = true; };
  res.addEventListener("click", (e) => {
    const a = e.target.closest("a[data-to]"); if (a) openTo(a.dataset.to);
    const b = e.target.closest("[data-dz]"); if (b) { inp.value = b.dataset.dz; document.getElementById("dzq").requestSubmit(); }
  });
  /* 0.7.8 第 11 条 (专页 12-10): the name looked up is in the address (?q=), a step, read back on load, on Back and in the other
     language */
  let dzAddr = false;
  document.getElementById("dzq").addEventListener("submit", (e) => {
    e.preventDefault();
    const q = inp.value.trim().slice(0, 80), words = nameKey(q).split(" ").filter(Boolean);
    if (!dzAddr) { const u = location.pathname + (q ? "?q=" + encodeURIComponent(q) : "") + location.hash; if (u !== location.pathname + location.search + location.hash) setURL(u, true); }
    dzAddr = false;
    if (!words.length) { setHTML(res, `<p class="note-small">${esc(L("q_empty_d"))}</p>`); inp.focus(); return; } /* 0.7.8 §五.6 */
    /* every word typed must start a word of the name, or of one of its other spellings on NIST's pages; as in the
       table, from four letters on one letter may be wrong (two from eight), and ü/ue, ö/oe, ä/ae, ß/ss all match */
    /* how far each person's name is from the words typed (0: every word starts a word of the name); the closest ones win,
       so "Ducas" shows Léo Ducas and not also Lucas */
    const score = (i, lim) => Math.min(...keys[i].map((k) => {
      let sum = 0;
      for (const w of words) { const d = Math.min(...k.map((t) => (t.startsWith(w) ? 0 : wordDist(w, t)))); if (d > lim(w)) return Infinity; sum += d; }
      return sum;
    }));
    const scored = P.people.map((p, i) => [p, score(i, (w) => (w.length >= 8 ? 2 : w.length >= 4 ? 1 : 0))]).filter(([, d]) => d !== Infinity);
    const best = Math.min(...scored.map(([, d]) => d));
    const hits = scored.filter(([, d]) => d === best).map(([p]) => p);
    const asked = `<p class="note-small">${esc(L("dz_asked")(q))}</p>`;
    if (!hits.length) {
      const near = words.every((w) => w.length >= 3) ? P.people.map((p, i) => [p, score(i, (w) => Math.min(3, Math.ceil(w.length / 3)))])
        .filter(([, d]) => d !== Infinity).sort((a, b) => a[1] - b[1]).slice(0, 3).map(([p]) => p) : [];
      const dym = near.length ? `<p class="dym">${esc(L("dym"))}${near.map((p) => `<button type="button" class="link-btn" data-dz="${esc(p.n)}" ${NO}>${esc(p.n)}</button>`).join(lang === "zh" ? "、" : ", ")}</p>` : "";
      setHTML(res, asked + `<p class="dz-none">${esc(L("dz_none"))}</p>` + dym);
      return;
    }
    setHTML(res, asked + `<p>${esc(L("dz_found")(hits.length))}</p><ul class="dz-hits">${hits.slice(0, 10).map((p) => `<li class="card"><div class="dz-hn"><a class="dz-pl" href="${href(`designers/${p.slug}/`)}" aria-label="${esc(L("dz_open")(p.n))}" ${NO}><b>${esc(p.n)}</b></a>${lang === "zh" && p.z ? ` <span class="alt" lang="zh-Hans">${esc(p.z)}</span>` : ""}${shareMenu({ id: `dz-${p.slug}`, make: `k=designer&p=${p.slug}`, url: `${D.site_url}designers/${p.slug}/`, say: PQSay.of(dzFacts(p.n, p.g.map((id) => byId.get(id)).filter(Boolean).map((a) => [a.std ? a.std.name : a.name, a.step, a.std && a.std.fips, !!(a.std && a.std.published), a.team.length]), p.g.some((id) => (D.uses || {})[id]))).post, date: D.asof })}</div>${p.a.length ? `<span class="note-small">${esc(L("dz_affil"))}${CO()}<span lang="en">${esc(p.a.join(" · "))}</span></span>` : ""}${p.v.filter((v) => v !== p.n).length ? `<span class="note-small" ${NO}>${esc(L("dz_also")(p.v.filter((v) => v !== p.n).join(", ")))}</span>` : ""}<ul>${p.g.map((id) => byId.get(id)).filter(Boolean).map((a) => `<li><a href="#a-${esc(a.id)}" data-to="${esc(a.id)}" ${NO}>${esc(a.std ? (lang === "zh" ? `${a.std.name}（${a.name}）` : `${a.std.name} (${a.name})`) : a.name)}</a> · ${esc(a.step === "standard" ? `${a.std.fips} · ${a.std.published ? L("dz_pub") : L("dz_drafting")}` : stepL(a))}${a.wd ? ` · ${esc(L("dz_wd")[a.wd])}` : ""} · ${src(a)}</li>`).join("")}</ul></li>`).join("")}</ul>${hits.length > 10 ? `<p class="note-small">${esc(L("dz_more")(hits.length - 10))}</p>` : ""}`);
  });
  const dzFromAddr = (e) => { const v = (new URLSearchParams(location.search).get("q") || "").slice(0, 80); if (v === inp.value.trim() || (!e && !v)) return; /* on arrival, a name typed before this script ran stays */
    inp.value = v; if (v) { dzAddr = true; document.getElementById("dzq").requestSubmit(); } else setHTML(res, ""); };
  addEventListener("popstate", dzFromAddr); dzFromAddr();
}

/* ---------- one signature designer (0.7.8 §6) ---------- */
/* designers/<slug>/: the name and the affiliation at submission, each NIST signature submission with the round it reached,
   and the tracked chains using those schemes with their stages; the link preview is the same facts (say.js, designer) */
function renderDesigner() {
  chrome("designers"); VIEW_NOW = "designer";
  const p = D.person, NO = 'translate="no"', algos = D.algos, used = D.used;
  const zhName = lang === "zh" && p.z; /* a Chinese name only where a page prints it (data/nist-signature-people-zh.json, "source") */
  const pn = lang === "zh" ? p.n.replace(/\(/g, "（").replace(/\)/g, "）") : p.n;
  const sch = (a) => (a.std ? (lang === "zh" ? `${a.std.name}（${a.name}）` : `${a.std.name} (${a.name})`) : a.name);
  const st = (a) => (a.step === "standard" ? `${a.std.fips} · ${a.std.published ? L("dz_pub") : L("dz_drafting")}` : L("dz_step")[a.step]) + (a.wd ? ` · ${L("dz_wd")[a.wd]}` : "");
  const co = (a) => a.team.filter((n) => n !== p.n);
  const who = (n) => (D.slugs && D.slugs[n] ? `<a class="dz-pl" href="${href(`designers/${D.slugs[n]}/`)}" ${NO}><b>${esc(n)}</b></a>` : `<b ${NO}>${esc(n)}</b>`);
  const row = (a) => `<li class="card dzp-s" id="a-${esc(a.id)}"><div class="dz-h"><h3 ${NO}>${esc(sch(a))}</h3></div>
    <p class="reach">${esc(st(a))}</p>${a.note ? `<p class="dz-st">${esc(T(a.note))}</p>` : ""}
    ${a.team.length > 1 ? `<details class="dsc dzp-co note-small"><summary>${esc(L("dzp_team")(a.team.length))} · ${esc(L("dzp_co")(co(a).length))}${ICON_CHEV}</summary><ul class="authors">${co(a).map((n) => `<li>${who(n)}</li>`).join("")}</ul></details>` : `<p class="note-small">${esc(L("dzp_team")(1))}</p>`}
    <p class="note-small"><a href="${esc(a.url)}" target="_blank" rel="noopener">${esc(L("dz_src"))}\u00a0↗</a></p></li>`;
  const chainRow = (c) => `<li>${chainLink(c, 16, " " + NO)} ${badge(c.stage)} <span class="note-small">${esc(L("dzp_via"))}${CO()}<span ${NO}>${esc(c.via.join(lang === "zh" ? "、" : ", "))}</span></span></li>`;
  put("app", () => `<div class="page"><section class="how dz dzp"><article class="prose wide">
    <div class="crumb"><a href="${href("designers/")}#who">← ${esc(L("nav_designers"))}</a></div>
    <h1 ${NO}>${esc(p.n)}${zhName ? ` <span class="alt" lang="zh-Hans">${esc(p.z)}</span>` : ""}</h1>
    ${zhName ? `<p class="note-small"><a href="${esc(p.zu)}" target="_blank" rel="noopener">${esc(L("dz_zhsrc"))}\u00a0↗</a></p>` : ""}
    <p class="lede" data-desc>${esc(L("dzp_lede")(pn, algos.length, used.length))}</p><!--pg-share-->
    ${p.a.length ? `<p class="note-small">${esc(L("dz_affil"))}${CO()}<span lang="en">${esc(p.a.join(" · "))}</span></p>` : ""}
    ${p.v.filter((v) => v !== p.n).length ? `<p class="note-small" ${NO}>${esc(L("dz_also")(p.v.filter((v) => v !== p.n).join(", ")))}</p>` : ""}
    <h2 id="subs">${esc(L("dzp_subs_h")(algos.length))}</h2>
    <ul class="dzp-list">${algos.map(row).join("")}</ul>
    <h2 id="chains-using">${esc(L("dzp_use_h"))}</h2>
    ${used.length ? `<ul class="dzp-use">${used.map(chainRow).join("")}</ul>` : `<p class="none">${esc(L("dzp_use0"))}</p>`}
    <p class="note-small">${esc(L("dzp_src"))}</p>
    <p><a href="${href("designers/")}#who">${ICON_SEARCH} ${esc(L("dzp_search"))}</a> · <a href="${D.base}data/nist-signature-people.json">${ICON_DL} ${esc(L("dz_dl"))}</a></p>
  </article></section></div>`);
}

/* ---------- official timeline ---------- */
/* the first time a defined term appears in the page's text, it explains itself on hover, focus or tap */
function termer() {
  const seen = new Set();
  return (text) => {
    let out = esc(text);
    for (const [t, d, ms] of DF.terms) {
      if (seen.has(t)) continue;
      for (const m of ms) {
        const i = out.indexOf(esc(m));
        if (i < 0) continue;
        out = out.slice(0, i) + `<span class="term" tabindex="0" data-title="${esc(t)}" data-def="${esc(d)}">${esc(m)}</span>` + out.slice(i + esc(m).length);
        seen.add(t); break;
      }
    }
    return out;
  };
}
function renderOfficial() {
  chrome("official");
  const TL = D.tl, items = TL.items, today = dayNow(), y0 = +items[0].date.slice(0, 4), y1 = 2035;
  const T0 = Date.UTC(y0, 0, 1), T1 = Date.UTC(y1 + 1, 0, 1), x = (d) => ((msUTC(d) - T0) / (T1 - T0) * 100).toFixed(2);
  const years = []; for (let y = y0; y <= y1; y++) years.push(y);
  /* documents published within two weeks share one dot: on a line of fourteen years a day is a fifth of a pixel, so two dots a few days apart
     lay on each other and one of them could not be pressed (0.7.40: 2 and 3 December 2026) */
  const days = []; items.forEach((it, i) => { const g = days[days.length - 1]; if (g && msUTC(it.date) - msUTC(g.date) <= 14 * 864e5) { g.ix.push(i); g.end = it.date; } else days.push({ date: it.date, end: it.date, ix: [i] }); });
  /* the names above the line. 0.7.39: each runs to the right or the left of its stalk on one of six rows, so that no name lies on another,
     on another's stalk or on the "today" line (widths are estimated for a 560-pixel line, the narrowest one drawn; on a wider one they only
     move apart). The lowest rows win; the search is small (a handful of names) and stops after 20,000 steps */
  const now = +x(today) * 5.6, labs = days.map((g, k) => ({ k, lab: g.ix.map((i) => items[i].label).find(Boolean), c: +x(g.date) * 5.6 })).filter((o) => o.lab);
  labs.forEach((o) => { o.w = [...T(o.lab)].reduce((n, ch) => n + (/[\u3000-\u9fff\uff00-\uffef]/.test(ch) ? 11.5 : 6.6), 0) + 8; days[o.k].lab = o.lab; });
  const spots = (o) => [0, 1, 2, 3, 4, 5].flatMap((l) => (o.c > now / 2 ? ["end", "start"] : ["start", "end"]).map((side, n) => ({ l, side, cost: l + n / 10, c: o.c, a: side === "end" ? o.c - o.w : o.c - 1, b: side === "end" ? o.c + 1 : o.c + o.w })))
    .filter((q) => q.a >= -20 && q.b <= 580 && (q.b < now - 3 || q.a > now + 3 || (q.side === "end" && q.c <= now)));
  const meets = (p, q) => p.l === q.l ? p.a < q.b + 4 && q.a < p.b + 4 : p.l < q.l ? q.c > p.a - 1 && q.c < p.b + 1 : p.c > q.a - 1 && p.c < q.b + 1;
  let best = null, steps = 0;
  const fit = (n, got, cost) => { if (steps++ > 2e4 || (best && cost >= best.cost)) return; if (n === labs.length) { best = { got, cost }; return; }
    for (const q of spots(labs[n])) if (!got.some((p) => meets(p, q))) fit(n + 1, [...got, q], cost + q.cost); };
  fit(0, [], 0);
  const spot = new Map(labs.map((o, n) => [o.k, best ? best.got[n] : { l: n % 6, side: o.c > now / 2 ? "end" : "start" }]));
  const dyears = [...new Set(items.flatMap((it) => it.years))].filter((y) => y >= y0 && y <= y1).sort();
  const docsFor = (y) => items.map((it, i) => ({ it, i })).filter(({ it }) => it.years.includes(y));
  const catOf = (g) => g.ix.every((i) => items[i].cat === items[g.ix[0]].cat) ? items[g.ix[0]].cat : "mixed";
  const dotCats = [...Object.keys(L("of_cat")), "mixed"].filter((c) => days.some((g) => catOf(g) === c));
  /* a circle takes a press as far as halfway to the next one, so that none covers its neighbour */
  const apart = (k) => Math.min(...[k - 1, k + 1].filter((j) => days[j]).map((j) => Math.abs(x(days[j].date) - x(days[k].date))), 9).toFixed(2);
  const dot = (g, k) => { const cat = catOf(g);
    return `<a class="of-n c-${cat}${g.ix.length > 1 ? " of-many" : ""}" href="#of-${g.ix[0]}" data-day="${k}" style="left:${x(g.date)}%;--g:${apart(k)}%${spot.has(k) ? `;--l:${spot.get(k).l}` : ""}" aria-label="${esc(`${fmtDate(g.date)}${g.end === g.date ? "" : ` – ${fmtDate(g.end)}`} · ${[...new Set(g.ix.map((i) => T(items[i].body)))].join(lang === "zh" ? "、" : ", ")}`)}"><i>${g.ix.length > 1 ? g.ix.length : ""}</i>${g.lab ? `<span class="of-lb ${spot.get(k).side}">${esc(T(g.lab))}</span>` : ""}</a>`; };
  const yr = (y) => `<button type="button" class="of-dy" data-year="${y}" style="left:${x(`${y}-01-01`)}%" aria-label="${esc(L("of_year")(y, docsFor(y).length))}">${y}</button>`;
  const sched = (it) => it.sched.length ? `<div class="tscroll" tabindex="0" role="group" aria-label="${esc(L("of_sched"))}"><table class="of-sched"><caption>${esc(L("of_sched"))}</caption><thead><tr>${L("of_sched_cols").map((c) => `<th scope="col">${esc(c)}</th>`).join("")}</tr></thead><tbody>${it.sched.map((r) => `<tr><td>${esc(T(r.cat))}</td><td>${esc(T(r.say))}${lang === "zh" ? `<br><span class="note-small" lang="en">${esc(r.say.en)}</span>` : ""}</td></tr>`).join("")}</tbody></table></div>` : "";
  /* rule C: a quote is printed once on the page, where it first appears */
  const shownQ = new Set(), once = (q) => !q || !shownQ.has(q) ? (q && shownQ.add(q), true) : false;
  const quoted = (q, tm) => tm === plain || once(q) ? `<blockquote class="of-q" lang="en"><span class="note-small" lang="${lang}">${esc(L("of_quote"))}</span>${QT(esc(q))}</blockquote>` : "";
  const detail = (it, tm) => `<div class="of-d"><p class="of-meta"><span class="mono">${esc(fmtDate(it.date))}</span>\u00a0· <b>${esc(T(it.body))}</b>\u00a0· <span class="chip c-${it.cat}">${esc(L("of_cat")[it.cat])}</span></p>
    <p class="of-t" lang="en">${esc(it.title)}</p><p class="of-pt">${tm(T(it.point))}</p>
    ${quoted(it.quote, tm)}${sched(it)}
    <a href="${esc(it.url)}" target="_blank" rel="noopener">${esc(L("of_open"))}\u00a0↗</a></div>`;
  const plain = (s) => esc(s);
  const cats = Object.keys(L("of_cat"));
  const tm = termer();
  /* 1. the one-line conclusion: NIST's dates of 30 December 2026, quoted */
  const NI = TL.nist;
  /* O4: the countdown to 2032, counted from today's UTC year like every other date on the site (the page's data date before the script runs), in neutral ink */
  const cdY = 2032 - +today.slice(0, 4);
  const hero = `<section class="card of-hero" aria-labelledby="of-h1"><p class="of-big" id="of-hero" data-desc>${esc(L("of_hero"))}</p>${cdY > 0 ? ((p) => `<p class="of-cd" data-now>${esc(p[0])}<b class="mono">${cdY}</b>${esc(p[1])}</p>`)(L("of_cd")(cdY)) : ""}
    ${NI ? `<p class="of-src"><a href="${esc(NI.url)}" target="_blank" rel="noopener">${esc(L("of_hero_src")(fmtDate(NI.date)))}\u00a0↗</a></p>
    ${quoted(NI.quote)}` : ""}</section>`;
  /* 2. the deadline ladder: one row per country or region on 2024-2035 (rows and nodes come ready from build_site.py) */
  const LD = TL.ladder, KD = L("of_kind");
  let ladder = "";
  const nodes = [];
  const rowName = (r) => `${T(r.name)}${T(r.sub) ? (lang === "zh" ? `（${T(r.sub)}）` : ` (${T(r.sub)})`) : ""}`;
  const when = (n) => L("of_day")[n.says](fmtDate(n.at), n.year, +n.at.slice(5, 7)); /* the whole date, and how exactly the document puts it */
  if (LD && LD.rows.length) {
    const [ya, yb] = LD.years, span = yb - ya + 1;
    /* 0.7.39: one scale for the year lines, the points and today: a year's line is its 1 January, a point is the day of its deadline */
    const tx = (d) => ((msUTC(d) - Date.UTC(ya, 0, 1)) / (Date.UTC(yb + 1, 0, 1) - Date.UTC(ya, 0, 1)) * 100).toFixed(2);
    LD.rows.forEach((r) => r.nodes.forEach((n) => nodes.push(Object.assign({ row: r, ix: nodes.length }, n))));
    const lab = (n) => `${when(n)} · ${KD[n.kind]}${n.fw ? ` · ${T(n.fw)}` : ""} · ${rowName(n.row)}${CO()}${T(n.what)}`;
    const cap = (n) => L("of_cap")(n.year, +n.at.slice(5, 7), n.at.endsWith("-12-31"));
    const mk = (k, f) => `<i class="ld-mk k-${k}${f === "rule" ? " f-rule" : ""}" aria-hidden="true"></i>`;
    /* 0.7.56: how binding a date is and for whom, on a line of the row; a row whose dates differ says it per year */
    const tag = (n) => n.fw ? `<em class="ld-f${n.force === "rule" ? " f-rule" : ""}">${esc(T(n.fw))}</em>` : "";
    const tags = (ns) => { const gs = [];
      ns.filter((n) => n.fw).forEach((n) => { const k = T(n.fw) + T(n.who), g = gs.find((x) => x.k === k); if (g) g.ys.push(n.year); else gs.push({ k, n, ys: [n.year] }); });
      const all = gs.length === 1 && gs[0].ys.length === ns.length;
      return gs.length ? `<p class="ld-fs">${gs.map((g) => `<span>${all ? "" : `${esc(g.ys.join(lang === "zh" ? "、" : ", "))} `}${tag(g.n)} ${esc(L("of_for"))}${CO()}${esc(T(g.n.who))}</span>`).join("")}</p>` : ""; };
    /* .ld-lo: the caption of a point less than a year and a half after the one before it drops a line where the years stand close (a tablet) */
    const dot = (n, i, k, lo) => `<button type="button" class="ld-n k-${n.kind}${lo ? " ld-lo" : ""}" data-ld="${i}" style="left:${tx(n.at)}%;--k:${k}" aria-label="${esc(lab(n))}" data-tip="" data-title="${esc(`${rowName(n.row)} · ${n.part ? T(n.part) : KD[n.kind]}`)}" data-def="${esc(`${n.fw ? `${T(n.fw)} · ${L("of_for")}${CO()}${T(n.who)}${lang === "zh" ? "。" : ". "}` : ""}${when(n)}${CO()}${T(n.what)}`)}">${mk(n.kind, n.force)}<span class="ld-y">${esc(cap(n))}</span></button>`;
    const rowHTML = (r) => { const seen = {}; return `<div class="ld-row"><div class="ld-name"><b>${esc(T(r.name))}</b>${T(r.sub) ? `<span>${esc(T(r.sub))}</span>` : ""}</div><div class="ld-track">${nodes.filter((n) => n.row === r).map((n, i, all) => { const k = seen[n.at] = (seen[n.at] || 0) + 1, p = all[i - 1], lo = p && msUTC(n.at) - msUTC(p.at) < 550 * 864e5 && !(all[i - 2] && msUTC(p.at) - msUTC(all[i - 2].at) < 550 * 864e5); return dot(n, n.ix, k - 1, lo); }).join("")}</div>${tags(nodes.filter((n) => n.row === r))}</div>`; };
    const groups = [...new Set(LD.rows.map((r) => r.group))];
    const gname = (g) => T(LD.rows.find((r) => r.group === g).name);
    const years = [...new Set(nodes.map((n) => n.year))].sort();
    const ty = +today.slice(0, 4);
    /* the list (a phone) has today as a line of its own, between what is past and what is ahead */
    const first = [...nodes].sort((a, b) => a.at.localeCompare(b.at)).find((n) => n.at >= today), nowLine = `<p class="ld-now"><span>${esc(L("of_today"))} · ${esc(fmtDate(today))}</span></p>`;
    const said = (n) => n.says === "day" ? fmtDate(n.at) : cap(n);
    /* 0.7.40: a deadline for a part names the part ("Critical infrastructure · done by the end of 2030"): "Transition complete by" read as everything */
    const doneBy = (n) => L("of_done")(T(n.part), lang === "zh" ? cap(n) : cap(n).replace(/^End /, "the end of "));
    const what = (n) => n.part ? doneBy(n) : `${KD[n.kind]}${said(n) ? ` · ${said(n)}` : ""}`;
    const item = (n) => `${n === first ? nowLine : ""}<details class="dsc ld-it" data-at="${n.at}" data-g="${esc(n.row.group)}"><summary>${mk(n.kind, n.force)}<span class="ld-it-h"><b>${esc(T(n.row.name))}</b> ${tag(n)}${n.fw ? " " : "· "}${esc(what(n))}</span><span class="ld-it-w">${esc(T(n.what))}${n.who ? `<small>${esc(L("of_for"))}${CO()}${esc(T(n.who))}</small>` : ""}</span>${ICON_CHEV}</summary>${quoteHTML(n, false)}</details>`;
    ladder = `<h2 id="deadlines">${esc(L("of_lad_h"))}</h2>${LD.checked ? `<p class="note-small of-chk">${esc(L("of_chk")(fmtDate(LD.checked), LD.rows.filter((r) => r.checked).map((r, i, all) => [all.some((o) => o !== r && T(o.name) === T(r.name)) ? (T(r.name) + (lang === "zh" ? `（${T(r.sub)}）` : ` (${T(r.sub)})`)) : T(r.name), fmtDate(r.checked)])))}</p>` : ""}
    <figure class="card of-lad"><div class="ld-legend">${Object.keys(KD).filter((k) => k !== "plan").map((k) => `<span>${mk(k)}${esc(k === "start" ? L("of_circle") : KD[k])}</span>`).join("")}<span><i class="ld-mk k-complete f-rule" aria-hidden="true"></i>${esc(L("of_solid"))}</span><span><i class="ld-mk k-complete" aria-hidden="true"></i>${esc(L("of_hollow"))}</span><span class="ld-lt"><i aria-hidden="true"></i>${esc(L("of_today"))}</span></div>
      <div class="ld-filter" role="group" aria-label="${esc(L("of_lad_h"))}">${["", ...groups].map((g) => `<button type="button" class="fbtn" data-ldg="${esc(g)}" aria-pressed="${!g}">${esc(g ? gname(g) : L("of_all"))}</button>`).join("")}</div>
      <div class="ld-grid" style="--tx:${tx(today)}">${WM_BOX}
        <div class="ld-ticks" aria-hidden="true">${Array.from({ length: span + 1 }, (_, k) => `<i style="left:${tx(`${ya + k}-01-01`)}%${k < span ? `;width:${(100 / span).toFixed(2)}%"><b>${ya + k}</b>` : '">'}</i>`).join("")}</div>
        <div class="ld-row ld-head" aria-hidden="true"></div>
        ${LD.rows.map(rowHTML).join("")}
        <div class="ld-today" aria-hidden="true"><span>${esc(L("of_today"))}</span></div>
      </div>
      <div class="ld-list">${years.map((y) => `<section class="ld-yg" data-y="${y}"><h3>${y}${y === ty ? ` <span class="ld-ty">${esc(L("of_this_year"))}</span>` : ""}</h3>${nodes.filter((n) => n.year === y).sort((a, b) => a.at.localeCompare(b.at)).map(item).join("")}</section>`).join("")}</div>
      <div class="of-panel ld-panel" id="ld-panel" aria-live="polite"></div>
    </figure>`;
  }
  /* what: the panel under the chart (wide screens). The list with the same quotes is not on the screen there, so the panel always prints them (0.7.56: it had none) */
  function quoteHTML(n, what = true) {
    const one = (k) => what || once(k);
    return `<div class="of-d">${what ? `<p class="of-pt">${esc(T(n.what))}</p>` : ""}${n.fw && what ? `<p class="of-pt note-small"><b>${esc(T(n.fw))}</b> · ${esc(L("of_for"))}${CO()}${esc(T(n.who))}</p>` : ""}${quoted(n.quote, what ? plain : undefined)}
      <p class="note-small cite"><span lang="${T(n.doc) && n.doc.zh !== n.doc.en ? lang : "en"}">${esc(T(n.doc) || n.body)}</span> · <a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(L("of_open"))}\u00a0↗</a></p>${n.snote && one("snote:" + T(n.snote)) ? `<p class="note-small">${esc(T(n.snote))}</p>` : ""}${n.row && n.row.scope && one("scope:" + T(n.row.name)) ? `<p class="note-small">${esc(T(n.row.scope))}</p>` : ""}</div>`;
  }
  /* 3. what it means for coins */
  /* 0.7.66: what NIST's dates of 30 December mean for the curve of Bitcoin and Ethereum, and for chains that sign twice */
  const NIST_TT = "https://csrc.nist.gov/projects/crypto-transitions/timelines", NIST_186 = "https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-186.pdf#page=72";
  const said = (k, us) => L(k).map((s, i) => i % 2 ? `<a href="${esc(us[(i - 1) / 2])}" target="_blank" rel="noopener">${esc(s)}\u00a0↗</a>` : esc(s)).join("");
  const kr = items.find((x) => /fsc\.go\.kr/.test(x.url || "")); /* 0.7.56: said without a source, and no Korean row in the chart */
  const mean = `<h2 id="coins">${esc(L("of_mean_h"))}</h2><p><b>${esc(L("of_mean_a"))}</b>${kr ? `${lang === "zh" ? "" : " "}${esc(L("of_mean_kr")[0])}${CO()}<a href="${esc(kr.url)}" target="_blank" rel="noopener">${esc(L("of_mean_kr")[1])}\u00a0↗</a>` : ""}</p>
    <p>${said("of_mean_k1", [NIST_TT, NIST_186])}</p><p>${said("of_mean_two", [NIST_TT])}</p>
    <p class="of-mean-a"><a href="${href("")}#chains?sort=stage_d">${esc(L("of_mean_link"))}\u00a0→</a></p>`;
  put("app", () => `<div class="page"><section class="how of"><article class="prose wide">
    <h1 id="of-h1">${esc(L("nav_official"))}</h1>
    ${hero}<!--pg-share-->${ladder}${mean}
    <details class="dsc of-all" id="all"><summary><span><b>${esc(L("of_all_h"))}</b><span class="note-small">${esc(L("of_all_n")(items.length))}</span></span>${ICON_CHEV}</summary><div class="of-all-b">
    <p>${esc(L("of_lede"))}</p>
    <figure class="card of-axis-box"><figcaption>${esc(L("of_axis"))}</figcaption>
      <div class="of-legend"><span class="of-lg-d">${esc(L("of_lg_doc"))}</span>${dotCats.map((c) => `<span class="of-lg-d" data-lg="${c}"><i class="c-${c}"></i>${esc(c === "mixed" ? L("of_lg_mixed") : L("of_cat")[c])}</span>`).join("")}${days.some((g) => g.ix.length > 1) ? `<span class="of-lg-d" data-lg="n"><i class="c-mixed of-lg-n">2</i>${esc(L("of_lg_n"))}</span>` : ""}<span data-lg="y"><b class="of-dy">${dyears[0]}</b>${esc(L("of_lg_y"))}</span><span class="of-lg-d" data-lg="today"><i class="of-lg-t"></i>${esc(L("of_today"))}</span></div>
      <div class="of-scroll"><div class="of-axis">
        <div class="of-line"></div><div class="of-today" style="left:${x(today)}%"><span>${esc(L("of_today"))}</span></div>
        ${years.filter((y) => !dyears.includes(y)).map((y) => `<span class="of-y" style="left:${x(`${y}-01-01`)}%">${y}</span>`).join("")}
        ${days.map(dot).join("")}${dyears.map(yr).join("")}
      </div></div>
      <div class="of-panel" id="of-panel" aria-live="polite"></div>
    </figure>
    <p class="go-line">${D.extra && D.extra.designers ? `<a href="${href("designers/")}">${esc(L("of_std"))}\u00a0→</a> · ` : ""}<a href="${href("")}#chains">${esc(L("of_tbl"))}\u00a0→</a></p>
    <h2 id="next">${esc(L("of_next_h"))}</h2><p class="note-small">${esc(L("of_next_note"))}</p>
    <ul class="of-next">${TL.next.map((n) => `<li><b>${esc(T(n.when))}</b><span>${esc(T(n.what))}</span><span class="note-small"><a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(T(n.src))}\u00a0↗</a></span></li>`).join("")}</ul>
    <h2 id="list">${esc(L("of_list_h"))}</h2>
    <div class="of-filter" role="group" aria-label="${esc(L("of_list_h"))}">${["", ...cats].map((k) => `<button type="button" class="fbtn" data-ofc="${k}" aria-pressed="${!k}">${esc(k ? L("of_cat")[k] : L("of_all"))}</button>`).join("")}</div>
    <ol class="of-list">${items.map((it, i) => ({ it, i })).reverse().map(({ it, i }) => `<li id="of-${i}" data-cat="${esc(it.cat)}">${detail(it, tm)}</li>`).join("")}</ol>
    <p><a class="solo-a" href="${D.base}data/authority-timeline.json">${ICON_DL} ${esc(L("of_dl"))}</a>${LD ? `<br><a class="solo-a" href="${D.base}data/authority-deadlines.json">${ICON_DL} ${esc(L("of_dl2"))}</a>` : ""}</p>${moreSrc([...new Map(nodes.filter((n) => n.fu).map((n) => [n.fu, { for: `${T(n.row.name)}${lang === "zh" ? "，" : ", "}${T(n.fw)}`, href: n.fu, text: srcShort(n.fu) }])).values()])}
    </div></details>
  </article></section></div>`);
  if (PRE) return;
  /* 0.7.53: the page was written on the day of its data; "Today", "this year" and the countdown follow the reader's day (tests/e2e/time-zones.spec.js) */
  if (today > D.asof) {
    const cd = document.querySelector(".of-cd b"), ax = document.querySelector(".of-today"), g = document.querySelector(".ld-grid"), nl = document.querySelector(".ld-now"), ty = document.querySelector(".ld-ty");
    if (cd) { if (cdY > 0) cd.textContent = cdY; else cd.parentNode.remove(); }
    if (ax) ax.style.left = `${x(today)}%`;
    if (g && LD) { const [ya, yb] = LD.years, a = Date.UTC(ya, 0, 1); g.style.setProperty("--tx", ((msUTC(today) - a) / (Date.UTC(yb + 1, 0, 1) - a) * 100).toFixed(2)); }
    if (nl) {
      nl.firstChild.textContent = `${L("of_today")} · ${fmtDate(today)}`;
      const nx = [...document.querySelectorAll(".ld-it")].find((e) => e.dataset.at >= today);
      if (nx && nx.previousElementSibling !== nl) nx.before(nl); else if (!nx) nl.remove();
    }
    if (ty) ty.remove();
    const h = document.querySelector(`.ld-yg[data-y="${today.slice(0, 4)}"] h3`); /* a year with no deadline of its own has no heading in the list */
    if (h) { const s = document.createElement("span"); s.className = "ld-ty"; s.textContent = L("of_this_year"); h.append(" ", s); }
  }
  /* ladder: a point opens its quote below the rows (wide screens); on phones each step is its own expandable line */
  const lp = document.getElementById("ld-panel");
  if (lp) {
    document.querySelector(".ld-grid").addEventListener("click", (e) => {
      const b = e.target.closest("[data-ld]"); if (!b) return; const n = nodes[+b.dataset.ld];
      document.querySelectorAll(".ld-n").forEach((z) => z.classList.toggle("on", z === b));
      const y = b.getBoundingClientRect().top;
      setHTML(lp, `<p class="of-meta">${esc(when(n))}\u00a0· <b>${esc(rowName(n.row))}</b>\u00a0· ${esc(KD[n.kind])}</p>${quoteHTML(n)}`);
      /* 0.7.60: the reader's press opens it under the row pressed (under the whole chart it was below the screen); the point stays under the pointer,
         and only what is still off the screen brings the page along. The one open from the start stays under the chart */
      if (!e.isTrusted) return;
      b.closest(".ld-row").after(lp);
      const by = (d) => { if (Math.abs(d) > 1) window.scrollBy({ top: d, behavior: "instant" }); };
      by(b.getBoundingClientRect().top - y);
      const r = lp.getBoundingClientRect(), hd = document.querySelector("header.top"), top = b.getBoundingClientRect().top - (hd ? hd.getBoundingClientRect().bottom : 0) - 16;
      if (r.bottom > innerHeight - 16) by(Math.max(0, Math.min(r.bottom - innerHeight + 16, top)));
    });
    document.querySelector(".ld-filter").addEventListener("click", (e) => {
      const b = e.target.closest("[data-ldg]"); if (!b) return; const g = b.dataset.ldg; VSTEP.set("g", g, "", e);
      document.querySelectorAll("[data-ldg]").forEach((z) => z.setAttribute("aria-pressed", String(z === b)));
      document.querySelectorAll(".ld-it").forEach((it) => { it.hidden = !!g && it.dataset.g !== g; });
      document.querySelectorAll(".ld-yg").forEach((s) => { s.hidden = !s.querySelector(".ld-it:not([hidden])"); });
    });
    VSTEP.bind("g", "", (v) => { const b = document.querySelector(`.ld-filter [data-ldg="${CSS.escape(v)}"]`); if (b && b.getAttribute("aria-pressed") !== "true") b.click(); });
  }
  /* "All sources" stays closed until asked for; a link into it (#of-3, #next, #list) opens it */
  const all = document.getElementById("all");
  const openFor = () => { const h = HASH().slice(1); if (h && (h === "all" || /^of-\d+$/.test(h) || h === "next" || h === "list")) { all.open = true; const t = document.getElementById(h); if (t) t.scrollIntoView(); } };
  window.addEventListener("hashchange", openFor); openFor();
  const panel = document.getElementById("of-panel"), sc = document.querySelector(".of-scroll");
  let placed = false;
  /* on a narrow screen the line scrolls sideways; it opens with today a third of the way in, so the latest documents
     are on its left and the deadlines ahead on its right (measured once the section is open) */
  const place = () => { if (placed || !all.open) return; placed = true;
    if (sc.scrollWidth > sc.clientWidth + 4) {
      const now = sc.querySelector(".of-today");
      sc.scrollLeft = Math.max(0, now.getBoundingClientRect().left - sc.getBoundingClientRect().left - sc.clientWidth / 3);
    } };
  all.addEventListener("toggle", place); place();
  const mark = (el) => document.querySelectorAll(".of-n, .of-dy").forEach((b) => b.classList.toggle("on", b === el));
  /* what is drawn after the page has loaded goes through the same line-break rules as the built page (zhKeep): without them a phone
     showed "第" at the end of a line and "14412 号" on the next (0.7.11) */
  document.querySelector(".of-axis").addEventListener("click", (e) => {
    const n = e.target.closest("[data-day]"), y = e.target.closest("[data-year]");
    if (n) { e.preventDefault(); mark(n); setHTML(panel, days[+n.dataset.day].ix.map((i) => detail(items[i], plain)).join("")); }
    else if (y) { mark(y); const yy = +y.dataset.year;
      setHTML(panel, `<p class="of-yh"><b>${esc(L("of_year")(yy, docsFor(yy).length))}</b></p>` + docsFor(yy).map(({ it, i }) => `<div class="of-d"><p class="of-meta"><span class="mono">${esc(fmtDate(it.date))}</span>\u00a0· <b>${esc(T(it.body))}</b></p><p class="of-pt">${esc(T(it.point))}</p>${it.sched.filter((r) => r.say.en.includes(String(yy))).map((r) => `<p class="note-small">${esc(T(r.cat))}${CO()}${esc(T(r.say))}</p>`).join("")}<a href="#of-${i}">${esc(L("of_list_h"))} ↓</a> · <a href="${esc(it.url)}" target="_blank" rel="noopener">${esc(L("of_open"))}\u00a0↗</a></div>`).join("")); }
  });
  /* the panels open on the next deadline from today, so they are never empty */
  const nextIx = (arr, d) => { const i = arr.findIndex((x) => (d(x) || "") >= D.asof); return i < 0 ? arr.length - 1 : i; };
  const n0 = document.querySelector(`.of-axis [data-day="${nextIx(days, (x) => x.date)}"]`); if (n0) n0.click();
  const l0 = lp && document.querySelector(`.ld-grid [data-ld="${nextIx(nodes, (x) => x.at)}"]`); if (l0) l0.click();
  document.querySelector(".of-filter").addEventListener("click", (e) => {
    const b = e.target.closest("[data-ofc]"); if (!b) return; const k = b.dataset.ofc; VSTEP.set("c", k, "", e);
    document.querySelectorAll("[data-ofc]").forEach((z) => z.setAttribute("aria-pressed", String(z === b)));
    document.querySelectorAll(".of-list > li").forEach((li) => { li.hidden = !!k && li.dataset.cat !== k; });
  });
  VSTEP.bind("c", "", (v) => { const b = document.querySelector(`.of-filter [data-ofc="${CSS.escape(v)}"]`); if (b && b.getAttribute("aria-pressed") !== "true") b.click(); });
}

/* ---------- definitions popover, chart tooltips, theme and language ---------- */
if (!PRE) {
const pop = document.getElementById("pop");
let pinned = null, touch = false, flashT = 0;
const ownSize = () => { pop.classList.remove("on"); pop.style.minWidth = pop.style.minHeight = ""; };
function place(el) {
  pop.hidden = false; pop.classList.remove("pqc-pop"); ownSize();
  const r = el.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, mid = Math.min(Math.max(12, r.left + r.width / 2 - w / 2), innerWidth - w - 12);
  const cell = el.closest("td"), x0 = cell && innerWidth > 640 ? cell.getBoundingClientRect().right + 8 : null; /* in a table it starts past the column of names, as a chain's card does */
  /* 0.7.39: under the mark; a mark whose numbers stand right below it names their block (data-under), and the text opens under that, so both can be read */
  /* 0.7.41: a mark in the signature table: under its whole row, or above it, so the row being explained stays readable */
  const tr = el.closest(".sigtab tr"), box = tr ? tr.getBoundingClientRect() : r;
  const under = el.dataset.under && document.querySelector(el.dataset.under), low = under && under.getBoundingClientRect().bottom + 8, x = x0 != null && x0 + w <= innerWidth - 12 ? x0 : mid;
  const y = low && low + h <= innerHeight - 4 ? low : box.bottom + 8 + h > innerHeight ? box.top - h - 8 : box.bottom + 8;
  pop.style.left = x + "px"; pop.style.top = Math.max(8, y) + "px";
}
/* 0.7.38: the short "Copied" note stands on the control that was pressed and fills it, as if the button itself said so: it covers no words
   beside it (under "Copy link" it lay on the next heading, above "Copy text" on the text just copied) and leaves no half-covered word on
   a wide button; by a control much narrower than the note it stays beside it */
function placeOn(el) {
  place(el);
  const r = el.getBoundingClientRect();
  if (pop.offsetWidth > r.width + 28 || pop.offsetHeight > r.height + 12) return;
  pop.classList.add("on"); pop.style.minWidth = r.width + "px"; pop.style.minHeight = r.height + "px";
  const w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = Math.min(Math.max(4, r.left + r.width / 2 - w / 2), innerWidth - w - 4) + "px"; pop.style.top = Math.max(4, r.top + r.height / 2 - h / 2) + "px";
}
/* where each defined term is explained in full on the method page */
function methodAnchor(ref) {
  const k = ref.split(".")[0];
  if (["ss", "sgn", "cov", "mig", "audit", "agility", "design", "scope", "cat"].includes(k)) return "groups";
  if (k === "hybrid") return "hybrid";
  if (k === "xtalk") return "xtalk";
  if (k === "kpi") return "numbers";
  if (k === "chips" || k === "level") return "algorithms";
  if (k === "stage") return "stages";
  if (k.startsWith("st_")) return "network";
  return "";
}
let described = null; /* the term the open tooltip describes (aria-describedby="pop") */
function undescribe() { if (described) described.removeAttribute("aria-describedby"); described = null; }
/* a chart mark's card: beside it on a desktop (above or below, never over it); on a phone a full-width card on the half of the screen the mark is not in */
function placeCard(el) {
  pop.hidden = false; ownSize();
  const r = el.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  if (innerWidth <= 640) { pop.style.left = "12px"; pop.style.top = (r.top + r.height / 2 > innerHeight / 2 ? 8 : innerHeight - h - 8) + "px"; return; }
  /* 0.7.25: a chain's card on a name in a table starts past the name's column, so the names of the rows under it stay readable */
  const cell = pop.classList.contains("hc") && el.closest("td"), x0 = cell ? cell.getBoundingClientRect().right + 8 : null;
  const left = x0 != null && x0 + w <= innerWidth - 12 ? x0 : Math.min(Math.max(12, r.left + r.width / 2 - w / 2), innerWidth - w - 12), top = r.bottom + 10 + h > innerHeight ? r.top - h - 10 : r.bottom + 10;
  pop.style.left = left + "px"; pop.style.top = Math.max(8, top) + "px";
}
function showPop(el, tapped) {
  if (el.dataset.card) { pop.classList.add("pqc-pop"); setHTML(pop, cardHTML(JSON.parse(el.dataset.card)) + (tapped && el.matches("a[href]") ? `<span class="hint">${esc(L("tap_open"))}</span>` : "")); placeCard(el); return; }
  pop.classList.remove("pqc-pop");
  const def = [el.dataset.scope, el.dataset.def || (el.dataset.ref && refDef(el.dataset.ref))].filter(Boolean).join(" ");
  const more = el.dataset.ref && methodAnchor(el.dataset.ref);
  if (def) setHTML(pop, (el.dataset.title ? `<b>${esc(el.dataset.title)}</b>` : "") + esc(def) + (more ? `<a class="pmore" href="${href("method/")}#${more}">${esc(L("pop_more"))}\u00a0→</a>` : ""));
  else setHTML(pop, esc(el.dataset.tip) + (tapped && el.matches("a[href]") ? `<span class="hint">${esc(L("tap_open"))}</span>` : ""));
  place(el);
  if (described !== el) { undescribe(); if (el.matches(".term")) { el.setAttribute("aria-describedby", "pop"); described = el; } }
}
function hidePop() { pop.hidden = true; pinned = null; pop.classList.remove("pinned"); undescribe(); }
function pin(el, tapped) { pinned = el; pop.classList.add("pinned"); showPop(el, tapped); }
/* for the code outside this block (0.7.41: it named what is in here, and every turn of a phone was an error) */
TIP.say = (el, text) => { clearTimeout(flashT); pop.textContent = text; pop.classList.remove("pinned"); pinned = null; placeOn(el); flashT = setTimeout(() => { pop.hidden = true; }, 4000); };
TIP.hide = hidePop;
TIP.fit = () => { if (pop.hidden) return; if (pinned && pinned.isConnected && pinned.getClientRects().length) showPop(pinned); else hidePop(); };
/* copy text, confirm next to the control; if the browser refuses, select the text instead */
TIP.copy = (el, text, done, selectEl) => {
  const ok = () => { clearTimeout(flashT); pop.textContent = done; pop.classList.remove("pinned"); pinned = null; placeOn(el); document.querySelectorAll("button.done, a.done").forEach((x) => { if (x !== el) x.classList.remove("done"); }); /* a second copy within 1.6 s stopped the first one's timer, and that button kept its tick for good */ el.classList.add("done"); flashT = setTimeout(() => { pop.hidden = true; el.classList.remove("done"); }, 1600); };
  /* refused (or no clipboard): say so in words and leave the text selected, so the reader can copy it by hand */
  const sel = (n) => { const r = document.createRange(); r.selectNodeContents(n); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
  const pick = () => { clearTimeout(flashT);
    pin(el); /* (showPop writes the control's own tip; the words go in after it) */
    if (selectEl) { pop.textContent = L("copy_no_sel"); place(el); sel(selectEl); return; }
    pop.textContent = L("copy_no") + " "; const t = document.createElement("span"); t.textContent = text; pop.appendChild(t); place(el); sel(t); };
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(ok, pick); else pick();
};
/* 0.7.60: what comes to lie under a mouse that has not moved is not pointed at: "Show all days" was pressed, the rows opened under the pointer and Bitcoin's card
   came up over them. The browser's own mouseover is held back until the mouse moves, then it is given to what is under it. mousemove always follows mouseover, so the place of the
   last one is still the old place when the reader does move. Not for marks that stand close together: the nearest one comes to the front under the pointer, Firefox then says "out" and
   "over" once more at the same place, and with the "over" held back the card was gone as soon as the pointer stopped */
if (!PRE) { let mx = -1, my = -1, held = false;
  window.addEventListener("mouseover", (e) => { if (!e.isTrusted || e.clientX !== mx || e.clientY !== my || (e.target.closest && e.target.closest("#pop, .cum .pt, .of-n"))) { if (e.isTrusted) held = false; return; } held = true; e.stopImmediatePropagation(); }, true);
  window.addEventListener("mousemove", (e) => { if (!e.isTrusted || (e.clientX === mx && e.clientY === my)) return; mx = e.clientX; my = e.clientY;
    if (held) { held = false; e.target.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, clientX: mx, clientY: my, relatedTarget: null })); } }, true); }
const tipOf = (t) => t && t.closest && t.closest(".term, [data-tip], [data-card]");
/* 0.7.39: marks that stand closer together than their targets are wide: the one whose centre is nearest is the one meant, for the card and for the link. The last
   drawn used to win, so pointing at one chain at the top of the line showed its neighbour */
const nearMark = (e) => { const a = e.target.closest && e.target.closest(".cum .pt, .of-n"); if (!a) return null; let n = a, d = 1e9;
  for (const p of a.parentElement.children) if (p.classList[0] === a.classList[0]) { const r = p.getBoundingClientRect(), q = Math.hypot(r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY); if (q < d) { d = q; n = p; } }
  return n; };
const nearUp = (e) => { const n = nearMark(e); if (!n || n.classList.contains("near")) return; for (const p of n.parentElement.querySelectorAll(".near")) p.classList.remove("near"); n.classList.add("near"); if (e.type === "pointermove" && !touch && !pinned && !pop.hidden) showPop(n); }; /* Firefox does not look again at what is under a pointer that has stopped, so the card is set here too */
document.addEventListener("pointermove", nearUp, { passive: true }); document.addEventListener("pointerdown", nearUp, true);
document.addEventListener("pointerdown", (e) => { touch = e.pointerType === "touch" || e.pointerType === "pen"; }, true);
let tipT; /* 0.7.24: while a chain's hover card is open, a tip the pointer crosses on its way to the card waits 300 ms and gives way if the pointer reaches the card */
document.addEventListener("mouseover", (e) => { const t = nearMark(e) || tipOf(e.target); if (!t || pinned || touch) return; clearTimeout(tipT); if (pop.classList.contains("hc") && !pop.hidden) { tipT = setTimeout(() => { if (!pop.matches(":hover")) showPop(t); }, 300); return; } showPop(t); });
document.addEventListener("mouseout", (e) => { const t = tipOf(e.target); if (t && !pinned && !t.contains(e.relatedTarget)) { clearTimeout(tipT); if (pop.classList.contains("hc") && !pop.hidden) return; /* the chain card stays: only its own timer hides it */ pop.hidden = true; undescribe(); } });
document.addEventListener("focusin", (e) => { const t = tipOf(e.target); if (t && !touch) showPop(t); });
document.addEventListener("focusout", (e) => { if (tipOf(e.target) && !pinned) { pop.hidden = true; undescribe(); } });
document.addEventListener("click", (e) => {
  const t = e.target.closest(".term");
  if (t) { e.preventDefault(); e.stopPropagation(); if (pinned === t) hidePop(); else pin(t); return; }
  /* on a touch screen the first tap on a chart mark shows its values; a second tap on a link opens it */
  const m1 = touch && nearMark(e), d = m1 && m1.dataset.card ? m1 : touch && e.target.closest("[data-tip], [data-card]");
  if (d && !d.matches("button")) {
    if (pinned !== d) { e.preventDefault(); e.stopPropagation(); pin(d, true); return; }
    if (d === m1 && !d.contains(e.target)) { e.preventDefault(); location.href = d.href; return; }
    if (!d.matches("a[href]")) { e.preventDefault(); hidePop(); return; }
  }
  if (!e.target.closest("#pop")) hidePop();
  const m = document.querySelector("details.menu[open]");
  if (m && (!e.target.closest("details.menu") || e.target.closest(".menu-pop a"))) m.open = false;
}, true);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { hidePop(); const m = document.querySelector("details.menu[open]"); if (m) { m.open = false; m.querySelector("summary").focus(); } }
  const t = e.target.closest && e.target.closest(".term");
  if (t && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.stopPropagation(); if (pinned === t) hidePop(); else pin(t); }
}, true);
window.addEventListener("scroll", () => { if (pop.hidden) return; if (pop.classList.contains("hc") && HC.kb && HC.el) placeCard(HC.el); /* a card that a focus opened follows its link as the page scrolls it into view */ else hidePop(); }, { passive: true });
/* 0.7.16: a small card on a chain's name or logo (desktop, a pointer that hovers): resting on it for 300 ms, or focusing it with the keyboard.
   Name, stage with its bar, whether it can be used on mainnet today, the last review date and the latest event. It is the chart cards' own card
   (cardHTML, placeCard) in the one #pop; it never takes the click (the link works as always), stays while the pointer is on the card, Esc closes it,
   and nothing is asked for on page load (a page without every chain fetches assets/find.json the first time a card is wanted). A touch screen: no card. */
const HC = { t: 0, h: 0, el: null, ptr: 0, kb: false };
let hcPT = ""; /* what pressed last: "mouse", "pen" or "touch". Not matchMedia("(hover:hover) and (pointer:fine)"): a headless browser and Firefox on Linux report no hovering pointer while a mouse is in use */
document.addEventListener("pointerover", (e) => { hcPT = e.pointerType; }, true);
const hcFine = () => hcPT === "mouse" || hcPT === "pen" || (hcPT !== "touch" && !(matchMedia("(hover:none)").matches && (matchMedia("(pointer:coarse)").matches || navigator.maxTouchPoints > 0))); /* a touch screen (nothing hovers, and the finger is coarse or there are touch points): no card. Before any pointer has moved, a browser that reports no pointer at all is a desktop (keyboard focus shows the card) */
const HC_SEL = 'main#main a[href*="chains/"], #check-l li[data-id], #fd-l li[data-url]';
const hcId = (el) => { if (el.dataset.id) return el.dataset.id; const m = (el.dataset.url || el.getAttribute("href") || "").match(/chains\/([^/?#]+)\/?(?:[?#]|$)/); return m ? m[1] : ""; };
const hcTrig = (t) => { const el = t && t.closest && t.closest(HC_SEL); return el && !el.dataset.card && !el.closest(".crumb, .toc, nav, header.top") && hcId(el) ? el : null; }; /* a mark of a chart (data-card) has a card of its own: after 0.3 s this one took its place (0.7.38) */
function hcHide() { clearTimeout(HC.t); clearTimeout(HC.h); if (HC.el) { if (HC.el.dataset.hcT) { HC.el.setAttribute("title", HC.el.dataset.hcT); delete HC.el.dataset.hcT; } HC.el = null; } if (pop.classList.contains("hc")) { pop.hidden = true; pop.classList.remove("hc", "pqc-pop"); } }
function hcShow(el) {
  fdChains().then((list) => {
    if (HC.el !== el) return;
    const c = list.find((x) => x.id === hcId(el)); if (!c) return;
    const rv = c.reviewed || c.rv, lt = (c.prog && c.prog.last) || c.lt, ltx = lt && (lt.news && T(lt.news) ? T(lt.news) : lang === "zh" ? lt.zh || lt.en : lt.en || lt.zh); /* the home table's "Latest milestone" */
    const html = cardHTML({ c, t: name(c), d: `${L("hc_rv")} ${rv ? fmtDate(rv) : L("v_ns")}`, rank: L("hc_use")(c.stage >= 4), evh: lt && lt.date ? `${L("hc_ev")} · ${fmtDate(lt.date)}` : L("hc_ev"), ev: ltx ? [{ t: ltx }] : [] });
    pop.classList.add("pqc-pop", "hc"); pop.classList.remove("pinned");
    setHTML(pop, html.replace(/(<div class="pqc-t">.*?<\/div>)/, `$1<div class="hc-st">${badge(c.stage)}${bar6(c.stage)}</div>`));
    placeCard(el);
  });
}
function hcWant(el, wait, kb) { HC.kb = !!kb; if (HC.el === el && !pop.hidden && pop.classList.contains("hc")) { clearTimeout(HC.h); return; } hcHide(); HC.el = el; if (el.title) { el.dataset.hcT = el.title; el.removeAttribute("title"); } HC.t = setTimeout(() => hcShow(el), wait); }
document.addEventListener("mouseover", (e) => { if (!hcFine() || pinned) return; const el = hcTrig(e.target); if (el) hcWant(el, 300); else if (e.target.closest && e.target.closest("#pop.hc")) { clearTimeout(HC.h); clearTimeout(tipT); } }); /* Firefox can send a mouseover to the document itself, which has no closest() */
document.addEventListener("mouseout", (e) => { if (HC.el && (hcTrig(e.target) === HC.el || e.target.closest && e.target.closest("#pop.hc")) && !(e.relatedTarget && e.relatedTarget.closest && (e.relatedTarget.closest("#pop.hc") || hcTrig(e.relatedTarget) === HC.el))) { clearTimeout(HC.h); HC.h = setTimeout(hcHide, 160); } });
document.addEventListener("focusin", (e) => { if (!hcFine() || pinned || touch) return; const el = hcTrig(e.target); if (el && Date.now() - HC.ptr > 400) hcWant(el, 0, true); }); /* focus that no press of the pointer just caused */
document.addEventListener("pointerdown", () => { HC.ptr = Date.now(); }, true);
document.addEventListener("focusout", (e) => { if (hcTrig(e.target)) hcHide(); });
/* 0.7.25: a title="" shows the system's grey bubble beside the site's own tips. Where a pointer hovers, the first hover or focus moves it into
   the site's tip (data-tip), unless it only repeats the visible words; an element with no other name keeps it as its aria-label. A chain
   link's title gives way to its card. Touch screens never show either, so nothing changes there */
const titleTip = (e) => {
  if (e.type === "mouseover" ? !hcFine() : touch) return;
  const el = e.target.closest && e.target.closest("[title]");
  if (!el || el === document.documentElement || el.closest("#pop, head")) return;
  const t = (el.getAttribute("title") || "").trim(); el.removeAttribute("title");
  if (!t) return;
  if (hcTrig(el)) { el.dataset.hcT = t; return; }
  const own = (el.getAttribute("aria-label") || el.getAttribute("alt") || el.textContent || "").replace(/\s+/g, " ").trim();
  if (!own && !el.hasAttribute("aria-labelledby")) el.setAttribute("aria-label", t);
  const cut = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1; /* words cut short by an ellipsis or a line clamp */
  if (!el.matches(".term, [data-card], [data-tip]") && (own !== t || cut)) el.dataset.tip = t;
};
document.addEventListener("mouseover", titleTip, true);
document.addEventListener("focusin", titleTip, true);
document.addEventListener("keydown", (e) => { if (e.key === "Escape") hcHide(); }, true);
document.addEventListener("click", () => hcHide(), true);
document.addEventListener("click", (e) => { const b = e.target.closest(".mf-b"); if (b) b.setAttribute("aria-expanded", String(b.closest(".mf").classList.toggle("open"))); });
/* the phone's menu: Back closes it. 0.7.43: it is a drawer from the right (style.css); a swipe to the right, a tap beside it and × close it too */
const drawer = () => matchMedia("(max-width:640px), (max-width:960px) and (max-height:500px)").matches;
{ const dm = document.querySelector("details.menu"), mp = dm && dm.querySelector(".menu-pop"); if (dm) dragOff(mp, { x: true, host: dm, k: 1.2, can: () => dm.open && drawer(), done: () => { dm.open = false; } }); if (dm) dm.addEventListener("click", (e) => { if (e.target === dm) dm.open = false; }); if (dm) offTap(dm, () => { dm.open = false; }); /* the dimmed page (a listener of its own: an iPhone sends no click to a box that has none) */ if (dm) dm.addEventListener("toggle", () => { if (dm.open) OVL.open("menu", () => { const back = dm.contains(document.activeElement); dm.open = false; if (back) dm.querySelector("summary").focus({ preventScroll: true }); }); else OVL.end("menu"); });
  document.addEventListener("keydown", (e) => { if (dm && dm.open) tabIn(e, dm); });
  let t = 0; addEventListener("resize", () => { cancelAnimationFrame(t); t = requestAnimationFrame(() => { const n = document.querySelector(".ng-b[aria-expanded='true']"); if (n && !n.offsetParent) ngClose(); refit(); }); }); }
/* header menu groups: a button opens its list; arrows move inside it, Escape or a click elsewhere closes it */
const ngClose = (except) => document.querySelectorAll(".ng-b[aria-expanded='true']").forEach((b) => { if (b !== except) { b.setAttribute("aria-expanded", "false"); document.getElementById(b.getAttribute("aria-controls")).hidden = true; } });
const ngOpen = (b, focusFirst) => { ngClose(b); b.setAttribute("aria-expanded", "true"); const p = document.getElementById(b.getAttribute("aria-controls")); p.hidden = false; if (focusFirst) p.querySelector("a").focus(); };
/* heard on the page, not on the buttons: adding a chain to a comparison draws the header bar again, and listeners on the old buttons went with them (the owner, 12-24: the three menus no longer opened) */
document.addEventListener("click", (e) => { const b = e.target.closest(".ng-b"); if (b) { if (b.getAttribute("aria-expanded") === "true") ngClose(); else ngOpen(b); } else if (!e.target.closest(".ng") || e.target.closest(".ng-pop a")) ngClose(); });
document.addEventListener("focusin", (e) => { if (!e.target.closest(".ng")) ngClose(); });
document.addEventListener("keydown", (e) => {
  const b = e.target.closest && e.target.closest(".ng-b"), p = e.target.closest && e.target.closest(".ng-pop"), on = document.querySelector(".ng-b[aria-expanded='true']");
  if (b && e.key === "ArrowDown") { e.preventDefault(); ngOpen(b, true); }
  else if (p && (e.key === "ArrowDown" || e.key === "ArrowUp")) { const as = [...p.querySelectorAll("a")], i = as.indexOf(document.activeElement); e.preventDefault(); as[(i + (e.key === "ArrowDown" ? 1 : as.length - 1)) % as.length].focus(); }
  else if (e.key === "Escape" && on) { ngClose(); on.focus(); }
});
/* back to top: shows once the reader is a screen down, on every page */
const toTop = document.createElement("button");
toTop.type = "button"; toTop.className = "totop"; toTop.hidden = true; toTop.setAttribute("aria-label", L("totop")); toTop.title = L("totop");
toTop.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'; /* html-ok: an icon, no text */
toTop.addEventListener("click", () => { scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); const h = document.querySelector("main h1, main"); if (h) { if (!h.hasAttribute("tabindex")) h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); } });
document.body.appendChild(toTop);
let toTopRaf = 0;
/* past the first screen; on a phone (0.7.4, 12-09) only while scrolling back up, so it never sits on the text being read; and (0.7.28,
   老板 12-21: it covered the last row of a chart, its number and its arrow) it goes again once the scrolling stops, unless a finger or
   the keyboard is on it, so nothing under it is covered for longer than the scroll itself */
let toTopY = scrollY, toTopIdle = 0;
const toTopPhone = matchMedia("(max-width:640px)");
const toTopRest = () => { clearTimeout(toTopIdle); toTopIdle = setTimeout(() => { if (document.activeElement !== toTop && !toTop.matches(":active")) toTop.hidden = true; }, 2500); };
window.addEventListener("scroll", () => { if (!toTopRaf) toTopRaf = requestAnimationFrame(() => {
  toTopRaf = 0; const up = scrollY < toTopY - 2, down = scrollY > toTopY + 2, auto = toTopPhone.matches || touchScreen();
  if (scrollY < innerHeight) toTop.hidden = true; else if (!auto) toTop.hidden = false; else if (up) { toTop.hidden = false; toTopRest(); } else if (down) toTop.hidden = true;
  /* 0.7.41: beside a card's own round Share button the arrow read as the pair of it: it keeps out of sight until the button has passed */
  toTop.style.visibility = ""; if (!toTop.hidden && auto) { const r = toTop.getBoundingClientRect(); if ([...document.querySelectorAll(".share-b")].some((b) => { const q = b.getBoundingClientRect(); return q.width && q.bottom > r.top - 8 && q.top < r.bottom + 8 && q.right > r.left - 24; })) toTop.style.visibility = "hidden"; }
  toTopY = scrollY; }); }, { passive: true });
/* theme: follows the system until the reader picks one; the choice is remembered on this device */
/* large text (a browser's minimum font size, or the root size raised): html.bt, so the wrapping rules for it apply then and never at normal size.
   A 10 px probe is as tall as it is set when nothing enlarges it. */
{ const pr = document.createElement("span"); pr.setAttribute("aria-hidden", "true"); pr.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;font:10px/1 sans-serif;left:0;top:0";
  pr.textContent = "x"; document.body.appendChild(pr);
  /* html.bx: the letters really are bigger (not only the root size): the header takes a second row on a computer. --hh follows a header that wrapped,
     so the phone menu opens under it and not over its own button */
  const bt = () => { const rs = document.documentElement, h = pr.getBoundingClientRect().height, hd = document.querySelector("header.top");
    rs.classList.toggle("bt", h > 14 || parseFloat(getComputedStyle(rs).fontSize) >= 24); rs.classList.toggle("bx", h > 12);
    rs.style.removeProperty("--hh"); if (hd && hd.offsetHeight > 64) rs.style.setProperty("--hh", `${hd.offsetHeight}px`); };
  bt(); addEventListener("resize", bt); }
const themeBtn = document.getElementById("theme");
function isDark() { const t = document.documentElement.getAttribute("data-theme"); return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; };
/* the button names what it does: "Switch to light mode" while the dark theme is on, and the other way round */
/* Safari's bars follow these two at once only when both change and the element is a new one: with the old element, or with the page's
   color-scheme left as it was, they kept the last theme's colour until the page was touched (0.7.45) */
const barTheme = () => { const dark = isDark(), cs = document.querySelector('meta[name="color-scheme"]'), m = document.querySelector('meta[name="theme-color"]');
  if (cs) cs.content = dark ? "dark" : "light"; if (m) { const n = m.cloneNode(); n.content = dark ? "#0d0c13" : "#f2f2f7"; m.replaceWith(n); } };
/* once the menu has been open, Safari (iOS 26 and 27) keeps the colour it read at the two edges, whatever the two lines above say, until something new stands there:
   two strips of the page's colour for a moment. Under 12 px or gone at once it does not look (0.7.45, an iPhone 12 and the simulator) */
const barDye = () => { const s = ["top", "bottom"].map((k) => { const e = document.createElement("i"); e.className = "bar-dye"; e.style[k] = "0"; e.setAttribute("aria-hidden", "true"); return document.body.appendChild(e); }); setTimeout(() => s.forEach((e) => e.remove()), 80); };
const syncTheme = () => { const lab = L(isDark() ? "theme_to_light" : "theme_to_dark"); themeBtn.setAttribute("aria-label", lab); themeBtn.title = lab; barTheme(); };
themeBtn.addEventListener("click", () => { const next = isDark() ? "light" : "dark"; document.documentElement.setAttribute("data-theme", next); try { localStorage.setItem("pq-theme", next); } catch (e) { /* storage blocked: the choice lasts for this page only */ } syncTheme(); barDye(); });
/* a tab left open takes the theme chosen in another one when the reader comes back to it (0.7.45, seen on an iPhone) */
document.addEventListener("visibilitychange", () => { if (document.hidden) return; let t = ""; try { t = localStorage.getItem("pq-theme"); } catch (e) { return; } if ((t !== "light" && t !== "dark") || t === (isDark() ? "dark" : "light")) return; document.documentElement.setAttribute("data-theme", t); syncTheme(); barDye(); });
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", syncTheme);
syncTheme();
/* the language switch opens the same page at the same place on screen (PLACE), with the same filters */
const langA = document.getElementById("lang");
/* 0.7.8 第 11 条 (专页 12-10): the other language opens the same view: the address's query (a comparison's chains, /make/'s
   choices, a looked-up name, a correction's chain) and its # part (filters, a month, a range) go along; ?via= (a share's
   count) does not */
langA.addEventListener("click", (e) => { const qs = location.search.replace(/([?&])via=[^&]*&?/, "$1").replace(/[?&]$/, ""); /* as written (a comma stays a comma) */
  langA.href = langA.getAttribute("href").split(/[?#]/)[0] + qs + TIP.pos(); PLACE.handOver(new URL(langA.href, location.href).pathname);
  /* the switch takes the place of this history entry, it adds none (12-16): Back from the other language goes where Back went from this one */
  if (!e.defaultPrevented && !e.button && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) { e.preventDefault(); location.replace(langA.href); } });
}

/* ---------- /v/{version}/: the images and data files of one data version, as published; #C03 or #bitcoin opens one. a.cards_at and
   a.files_at: where the cards, and the drawings and data files, are read in the repository when the site itself does not serve them ---------- */
function renderArchive() {
  chrome("archive");
  const a = D.arch, v = a.version, sfx = lang === "zh" ? "-zh" : "", dir = `${D.base}v/${v}/`;
  const orig = (latest) => { const [x, y, z] = L("arch_orig")(fmtDate(a.date)); return `<p class="note-small">${esc(x)}<a href="${latest}">${esc(y)}</a>${esc(z)}</p>`; };
  const raw = (f) => a.files_at.replace("/blob/", "/raw/") + f;
  const dl = (n) => ["png", "svg"].map((x) => a.files_at && x === "svg" ? `<a href="${raw(`${n}${sfx}.svg`)}">SVG</a>` : `<a href="${dir}${n}${sfx}.${x}" download="post-quantum-blockchains-v${v}-${n.replace("cards/", "")}${sfx}.${x}">${x.toUpperCase()}</a>`).join(" · ");
  const dim = (n) => { const d = (a.dims || {})[n + sfx]; return d ? ` width="${d[0]}" height="${d[1]}"` : ""; };
  const charts = a.files.filter((n) => !n.startsWith("cards/"));
  const cards = a.files.filter((n) => n.startsWith("cards/"));
  const nm = (id) => { const x = D.names[id]; return x ? (lang === "zh" && x.zh ? x.zh : x.en) : id; };
  put("app", () => `<div class="page"><article class="prose arch">
    <h1>${esc(L("arch_h")("v" + v))}</h1><p class="lede" data-desc>${esc(L("arch_lede")(fmtDate(a.date), "v" + v))}</p>
    ${orig(href(""))}
    <h2>${esc(L("arch_charts"))}</h2>
    ${charts.map((n) => `<section class="arch-i" id="${n}"><h3 class="mono">v${esc(v)}-${esc(n)}</h3>
      <img src="${dir}${n}${sfx}.png"${dim(n)} alt="v${esc(v)}-${esc(n)}" loading="lazy"><p class="dli">${ICON_DL}${dl(n)}</p></section>`).join("")}
    ${a.data && a.data.length ? `<h2>${esc(L("arch_data"))}</h2><ul class="arch-d">${a.data.map((f) => `<li><a class="mono" href="${a.files_at ? `${raw(`data/${f}`)}"` : `${dir}data/${f}" download`}>${esc(f)}</a></li>`).join("")}</ul>` : ""}
    ${cards.length ? `<details class="dsc arch-fold"><summary><h2>${esc(L("arch_cards"))}</h2>${ICON_CHEV}</summary>${a.cards_at ? `<p>${esc(L("arch_far"))}</p><ul class="arch-d">${cards.map((n) => { const id = n.slice(6);
      return `<li id="${id}"><a href="${a.cards_at}${n}${sfx}.png">${esc(nm(id))} <span class="mono">v${esc(v)}-${esc(id)}</span></a></li>`; }).join("")}</ul>` : `<div class="arch-c">${cards.map((n) => { const id = n.slice(6);
      return `<figure class="arch-i" id="${id}"><img src="${dir}${n}${sfx}.png" width="600" height="315" alt="${esc(nm(id))} · v${esc(v)}-${esc(id)}" loading="lazy">
        <figcaption><b class="mono">v${esc(v)}-${esc(id)}</b> · ${esc(nm(id))}<span class="dli">${dl(n)}</span></figcaption></figure>`; }).join("")}</div>`}</details>` : ""}
  </article></div>`);
}
/* ---------- /verify/: type the ID printed on an image. A version that keeps its pictures (no x.f) opens at its page; for any other
   the page is opened again with ?id= and names the version's data files, the one the picture was drawn from first ---------- */
const VF_CSV = { C01: "chart-top-stages.csv", C02: "chart-mainnet-since.csv", C03: "chart-milestones-month.csv", C04: "chart-mainnet-since.csv", C06: "chart-algorithm-map.csv" };
function renderVerify() {
  chrome("verify");
  put("app", () => `<div class="page"><article class="prose vf">
    <h1>${esc(L("vf_title"))}</h1><p class="lede" data-desc>${esc(L("vf_p"))}</p>
    <form class="vf-f" id="vf-f" novalidate><label for="vf-q">${esc(L("vf_label"))}</label><div class="vf-r"><input id="vf-q" class="mono" type="text" placeholder="v${esc(D.release.data_version)}-C03" ${RAW}>
      <button class="btn primary" type="submit">${esc(L("vf_go"))}</button></div><p class="vf-m" id="vf-m" role="alert" hidden></p></form>
    <div class="prose arch" id="vf-a" hidden></div>
    <h2 id="vf-w">${esc(L("vf_where"))}</h2><ul class="vf-w" aria-labelledby="vf-w">${L("vf_rows")(D.release.data_version).map(([t, d]) => `<li><b>${esc(t)}</b><p>${esc(d)}</p></li>`).join("")}</ul>
    <h2 id="vf-l">${esc(L("vf_list"))}</h2><p>${esc(L("vf_rule")(D.last_all))}</p><p><a class="vf-all" href="${D.repo}/tree/main/archive/v">${esc(L("vf_all"))}</a></p><nav class="vf-nav" aria-labelledby="vf-l"><ul>${[...D.archs.filter((x) => x.f == null).reverse().reduce((g, x) => g.set(x.d, [...(g.get(x.d) || []), x]), new Map())].map(([d, xs]) => `<li>${esc(fmtDate(d))}${CO()}${xs.map((x) => `<a class="mono" href="${href(`v/${x.v}/`)}">v${esc(x.v)}</a>`).join(lang === "zh" ? "、<wbr>" : ", ")}</li>`).join("")}</ul></nav>
  </article></div>`);
  if (PRE) return;
  const box = document.getElementById("vf-q"), msg = document.getElementById("vf-m"), ans = document.getElementById("vf-a");
  /* typed: from the form, not from the address */
  const open = (raw, typed) => {
    /* 0.7.41: as it is printed: "chart v0.7.40-C03", "图号 v0.7.40-C03", or the whole last line of an image. The word in front, other dashes and
       spaces are the image's, not a wrong ID ("we have published nothing with it" made a real picture look like a fake) */
    const said = raw.normalize("NFKC").replace(/[\u2010-\u2015\u2212]/g, "-").replace(/^.*(?:\/v\/|[?&]id=)v?/, "v").replace(/[\s\/.,;。]+$/, "").replace(/^\D*?(?=v?\d)/i, "");
    const m = /^v?(\d+(?:\.\d+){1,2})(?:[-\s#/]+([a-z0-9-]+))?$/i.exec(said) || /v?(\d+(?:\.\d+){1,2})-([a-z0-9-]+)/i.exec(said);
    if (typed && !raw) { msg.textContent = L("vf_empty")(D.release.data_version); msg.hidden = false; ans.hidden = true; return; }
    const a = m && D.archs.find((x) => x.v === m[1]), names = a ? D.lists[a.p] : [];
    const item = m && m[2] ? (/^c\d+$/i.test(m[2]) ? m[2].toUpperCase() : m[2].toLowerCase()) : "", chart = names.includes(item);
    msg.hidden = ans.hidden = true;
    if (a && item === "attention") { /* 0.7.40: drawn by the reader's browser: answered with its numbers */
      setHTML(ans, `<h2 class="mono">v${esc(a.v)}-attention</h2><p>${esc(L("vf_att"))}</p><ul class="arch-d">${["x_daily.csv", "x_weekly.csv"].map((f) => `<li><a class="mono" href="${D.base}data/attention/${f}">${f}</a></li>`).join("")}</ul><p><a href="${href("attention/")}">${esc(L("vf_att_go"))}</a></p>`);
      ans.hidden = false; return; }
    if (!a || (item && !chart && !names.includes("cards/" + item))) { msg.textContent = L(m ? "vf_bad" : "vf_part")(cut40(raw), D.release.data_version); msg.hidden = false; return; }
    const id = `v${a.v}${item && "-" + item}`;
    const to = a.f == null ? href(`v/${a.v}/`) + (item && "#" + item) : typed ? `${href("verify/")}?id=${id}` : "";
    if (to) { location[typed ? "assign" : "replace"](to); return; }
    const here = chart && a.v === D.release.data_version && hasShot(item), own = item && (chart ? VF_CSV[item] : "chains.csv");
    const files = D.lists[a.f].slice().sort((x, y) => (y === own) - (x === own)), at = `${D.repo}/raw/main/archive/v/${a.v}/data/`;
    const from = L("vf_from")("v" + a.v, fmtDate(a.d)), now = D.release.data_version, chain = item && !chart ? item.toLowerCase() : "";
    const what = chain ? (a.v === now ? L("vf_cnow") : L("vf_cold")("v" + a.v, now)) : L(here ? "vf_new" : "vf_none")(D.last_all);
    setHTML(ans, `<h2 class="mono">${esc(id)}</h2><p>${esc(from)}${SEP(from)}${esc(what)}</p>${chain ? `<div class="vf-c" id="vf-c" role="status">${esc(L("vf_ctake"))}</div>` : ""}${here ? `<img src="${shotURL(item, "png")}" alt="${esc(id)}">` : ""}
      ${chain || here ? `<p>${esc(L("vf_files"))}</p>` : ""}<ul class="arch-d">${files.map((f) => `<li><a class="mono" href="${at}${esc(f)}">${esc(f)}</a>${f === own ? esc(L(chart ? "vf_this" : "vf_row")(item)) : ""}</li>`).join("")}</ul>`);
    ans.hidden = false;
    { const im = ans.querySelector("img"); if (im) im.addEventListener("error", () => { const n = document.createElement("p"); n.textContent = L("vf_ifail"); im.replaceWith(n); }, { once: true }); }
    if (chain) chainNow(chain);
  };
  /* 0.7.39: a chain's ID is answered here, with its stage and the reason for it, from the chain's own data file (data/chains/<id>.json); it used to send the reader to look for a row in a CSV */
  const chainNow = async (id) => {
    const at = document.getElementById("vf-c"), page = href(`chains/${id}/`); let c = null;
    try { const r = await fetch(`${D.base}data/chains/${id}.json`); if (r.ok) c = await r.json(); } catch (e) { /* offline: the link to the chain's page */ }
    if (!at.isConnected) return; /* another ID was entered while it loaded */
    if (!c) { setHTML(at, `<a href="${page}">${esc(L("vf_cfail"))}</a>`); return; }
    const k = { ...c, icon: true };
    setHTML(at, `<p class="vf-cn">${chainLab(k, 28)}${badge(c.stage)}</p><p>${esc(c.basis[lang])}</p><p class="note-small">${esc(L("vf_cchk")(fmtDate(c.last_reviewed)))} · <a href="${page}">${esc(L("vf_cpage"))}</a></p>`);
    const im = at.querySelector("img.cic"); if (im) im.addEventListener("error", () => { im.outerHTML = chainIcon({ ...c, icon: false }, 28); /* html-ok: a mark, no page text */ }, { once: true });
  };
  document.getElementById("vf-f").addEventListener("submit", (e) => { e.preventDefault(); open(box.value.trim(), true); });
  const asked = new URLSearchParams(location.search).get("id");
  if (asked) { box.value = asked; open(asked.trim(), false); }
}

/* ---------- glossary: the first time a term appears in a page's text, it gets a dotted underline and explains itself
   on hover, focus or tap (data/glossary.json; the method page lists every term at #terms) ---------- */
const GL_SKIP = ".hero-lede, .wy-s .nm, .wy-s.none, .wy-s.next, .wy-s.later, a, button, label, summary, h1, h2, h3, code, pre, kbd, .term, .badge, .chip, .gs, input, select, textarea, svg, thead, table, #tbody, .fsheet, .toc, .hot, .menu, .mono, [aria-hidden='true'], [role='img'], .scale6, .legend6, .legend, .keybar, .of-axis, #terms";
/* 0.7.14 (A7): iOS Safari fires :active only when the page listens for touches. 0.7.32: the contents list marks the section being read
   (aria-current) and keeps that entry in view: in the row under the header (up to 1099 px) and in the rail at the right */
function initFeel() {
  document.addEventListener("touchstart", () => {}, { passive: true });
  const toc = document.querySelector("nav.toc"); if (!toc) return;
  const links = [...toc.querySelectorAll("a[href^='#']")], secs = links.map((a) => document.getElementById(decHash(a.getAttribute("href").slice(1))));
  const one = secs[1] || secs.find(Boolean); if (!one) return;
  let was = -1, tick = false;
  const show = (a, how) => { if (!a || (toc.scrollWidth <= toc.clientWidth && toc.scrollHeight <= toc.clientHeight)) return;
    const r = a.getBoundingClientRect(), t = toc.getBoundingClientRect();
    toc.scrollTo({ left: toc.scrollLeft + r.left - t.left - (t.width - r.width) / 2, top: toc.scrollTop + r.top - t.top - (t.height - r.height) / 2, behavior: how }); };
  const spy = () => { let i = 0; /* the last section whose heading has come up to the reading line */
    const y = secs.map((x) => (x ? x.getBoundingClientRect().top : Infinity)), dock = parseFloat(getComputedStyle(one).scrollMarginTop), line = Math.max(dock + 40, innerHeight / 3); /* 0.7.62: or into the top third of the screen: at 188 px of 900 "What happened recently" was read and the entry before it was lit */
    y.forEach((t, k) => { if (t <= line) i = k; });
    const put = y.findIndex((t) => t >= dock - 4 && t <= dock + 40); if (put >= 0) i = put; /* its heading is where a tap puts it: a short section keeps the mark though the next heading shows below it */
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) { const h = secs.findIndex((x) => x && x.id === decHash(location.hash.slice(1))); /* the end of the page: the short section asked for, else the last */
      i = h >= i && h >= 0 && y[h] < innerHeight ? h : secs.length - 1; }
    if (i === was) return;
    links.forEach((a, k) => { if (k === i) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current"); });
    show(links[i], was < 0 || reduced() ? "auto" : "smooth"); was = i; };
  addEventListener("scroll", () => { if (!tick) { tick = true; requestAnimationFrame(() => { tick = false; spy(); }); } }, { passive: true }); spy();
  toc.addEventListener("click", () => setTimeout(spy, 60)); /* at the end of the page a tap moves nothing: the mark still follows it */
  toc.addEventListener("keyup", (e) => { if (e.key === "Tab") show(e.target.closest("a"), "auto"); }); /* a reader going through the entries by key sees each one whole */
}
function glossify(root) {
  const G = (D.gloss || []).map((g) => ({ ...g, rx: new RegExp(g.m.map((m) => {
    const e = m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    /* a number joined to a Latin term belongs to it: BIP-360, ML-DSA-65, Falcon-512 */
    return /^[\x00-\x7f]/.test(m) ? `${e}(?:-[0-9]+)?(?![A-Za-z0-9])` : e;
  }).sort((a, b) => b.length - a.length).join("|"), "g") }));
  if (!root || !G.length) return;
  /* a term the page already explains (a definition chip or ⓘ) counts as seen */
  const seen = new Set(G.filter((g) => [...root.querySelectorAll(".term")].some((t) => glFind(g.rx, t.textContent))).map((g) => g.t));
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeValue.trim() && !n.parentElement.closest(GL_SKIP) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
  const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
  for (let node of nodes) {
    for (;;) {
      let best = null;
      for (const g of G) {
        if (seen.has(g.t)) continue;
        const m = glFind(g.rx, node.nodeValue);
        if (m && (!best || m.index < best.m.index || (m.index === best.m.index && m[0].length > best.m[0].length))) best = { g, m };
      }
      if (!best) break;
      const { g, m } = best;
      const mid = node.splitText(m.index), rest = mid.splitText(m[0].length);
      const span = document.createElement("span");
      /* no button role: a term stays part of the sentence for screen readers; its definition is the description */
      span.className = "term gl"; span.tabIndex = 0;
      span.dataset.title = g.t; span.dataset.def = g.d;
      mid.replaceWith(span); span.appendChild(mid);
      /* a term is nowrap, and Chrome breaks at its end even before 、 or 」: the term and the punctuation around it stay together */
      /* so is a character joined to the term by a no-break space (a number and its word, zhKeep): Chrome breaks there too */
      const cl = /^(?:[、，。；：？！）」』】》”’…%,.;:?!)]+|\u00a0[^\s])/.exec(rest.nodeValue), op = /(?:[「『（《“‘(]|[^\s]\u00a0)$/.exec(node.nodeValue);
      if ((cl || op) && m[0].length <= 14) {
        const kp = document.createElement("span"); kp.className = "zh-keep"; span.before(kp);
        if (op) kp.append(node.splitText(node.nodeValue.length - op[0].length));
        kp.append(span);
        if (cl) { const after = rest.splitText(cl[0].length); kp.append(rest); seen.add(g.t); node = after; continue; }
      }
      seen.add(g.t); node = rest;
    }
  }
}

/* ---------- the reader's place: kept on Back and Forward, on reload and across the language switch ---------- */
/* The browser's own scroll restoration is switched off: it puts back a bare scroll number before the page is drawn, and
   sections off screen are drawn lazily at an estimated height, so it lands elsewhere. Instead the place is saved per address
   (path and hash) in sessionStorage as anchors: the elements with an id (or the table row) at the top of the screen, each
   with its distance from the top, and put back once the page has been drawn. The language switch hands the same anchors
   to the other language's page, which has the same ids. */
const PLACE = (() => {
  const P = { pending: null, extra: () => ({}), restore: () => {}, ready: () => {} };
  if (PRE) return P;
  const KEY = "pq-place", LKEY = "pq-place-lang", BASE = "pq-base", MAX = 40;
  const here = () => location.pathname + (location.hash || window.PQ_HASH || "");
  const get = (k) => { try { return JSON.parse(sessionStorage.getItem(k) || "null"); } catch (e) { return null; } };
  const set = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked or full: the place is not kept */ } };
  const del = (k) => { try { sessionStorage.removeItem(k); } catch (e) { /* storage blocked */ } };
  /* set once (the page head usually has): Firefox counts every History call and refuses past 200 in 10 s */
  try { if (history.scrollRestoration !== "manual") history.scrollRestoration = "manual"; } catch (e) { /* not supported: the browser restores as before */ }
  /* fixed and sticky boxes sit at the same place on screen wherever the page is, so they cannot anchor it */
  const pinned = (el) => { for (let x = el; x && x.id !== "app"; x = x.parentElement) { const p = getComputedStyle(x).position; if (p === "fixed" || p === "sticky") return true; } return false; };
  const ref = (el) => (el.id ? { id: el.id } : { row: el.dataset.id });
  const find = (a) => (a.row ? document.querySelector(`#tbody tr.row[data-id="${CSS.escape(a.row)}"]`) : a.id && document.getElementById(a.id));
  /* 0.7.42: what stands in a closed <details> has a box of its own (Firefox and Chromium lay it out, unseen), at another height in the other
     language: taken as the anchor, it put the method page two sections further down */
  const seen = (el) => el.getClientRects().length > 0 && (!el.checkVisibility || el.checkVisibility());
  const now = (keepRow = false) => {
    const vh = window.innerHeight, a = [];
    const edge = keepRow ? document.querySelector("header.top").getBoundingClientRect().bottom : 0;
    let box = null, boxH = Infinity, row = null;
    const els = [...document.querySelectorAll("#app [id], #tbody tr.row[data-id]")].filter((e) => e instanceof HTMLElement && !/^(INPUT|SELECT|TEXTAREA|BUTTON|OPTION)$/.test(e.tagName));
    const vis = [];
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.top >= vh || r.bottom < 0 || !seen(el)) continue;
      if (keepRow && el.matches("#tbody tr.row[data-id]")) {
        const visible = Math.min(r.bottom, vh) - Math.max(r.top, edge);
        if (visible >= Math.min(r.height, vh - edge) / 2 && (!row || r.top < row.off)) row = { row: el.dataset.id, off: r.top };
      }
      if (r.top >= 0) vis.push([r.top, el]);
      else if (r.top < 0 && r.bottom > 0 && r.height < boxH && !pinned(el)) { box = [r, el]; boxH = r.height; } /* the smallest box across the top edge */
    }
    vis.sort((x, y) => x[0] - y[0]);
    for (const [t, el] of vis) { if (a.length >= 3) break; if (!pinned(el)) a.push(Object.assign(ref(el), { off: Math.round(t) })); }
    if (box) a.push(Object.assign(ref(box[1]), { off: Math.round(box[0].top), frac: -box[0].top / box[0].height }));
    if (row) a.unshift(row);
    const max = document.documentElement.scrollHeight - vh;
    /* mf: which folding blocks (the milestones charts, 12-09) are open, put back before the place so the heights match */
    const mf = Object.fromEntries([...document.querySelectorAll(".mf[id]")].map((e) => [e.id, e.classList.contains("open") ? 1 : 0]));
    /* "Show all" and the months range are not kept here: they are in the address (VSTEP), and a copy kept beside it pressed an old choice again on Back (12-17) */
    const o = opened(), more = P.extra();
    return Object.assign({ y: Math.round(window.scrollY), f: max > 0 ? window.scrollY / max : 0, a, mf }, o.length ? { o, w: 1 } : {}, more);
  };
  /* 0.7.34: what the reader opened or closed on a page ("Show all", "+N more", a folding section), on every page alike: noted with the place
     where it differs from how the page starts, and put back when the page is opened again with Back, Forward or a reload. A page has
     nothing to do for it. Left out: menus and sheets, and what is kept elsewhere (the address: VSTEP; exp: the home list; mf) */
  const FOLD = '#app button[aria-expanded]:not([aria-haspopup]):not([role]):not([data-run])', FOLD_D = "#app details";
  const folds = () => {
    const m = new Map(), put = (els, k, on) => { const by = {}; for (const e of els) { const c = e.getAttribute("aria-controls") || ""; (by[c] = by[c] || []).push(e); } /* the bars of a chart open one list: told apart by their order */
      for (const [c, es] of Object.entries(by)) es.forEach((e, i) => m.set(e.id ? "#" + e.id : `${k}${c}:${i}/${es.length}`, [e, on(e)])); };
    const inMenu = (e) => e.matches(".mf[id] > .mf-b, .mf[id] > * > .mf-b") || e.closest("#showall, #fsheet, .share, [popover], dialog, [role=dialog], .att-menu, .moref, .fmore, #tbody") || (e.hasAttribute("data-fold") && VSTEP.keys.some(([k]) => k === "o"));
    put([...document.querySelectorAll(FOLD)].filter((e) => !inMenu(e)), "b", (e) => e.getAttribute("aria-expanded") === "true");
    put([...document.querySelectorAll(FOLD_D)].filter((e) => !inMenu(e)), "d", (e) => e.open);
    return m;
  };
  let start = null; /* how the page starts, before anything is put back */
  const opened = () => { if (!start) return []; const r = []; for (const [k, [, on]] of folds()) if (on !== !!start.get(k)) r.push([k, on ? 1 : 0]); return r; };
  P.ready = (rec) => {
    start = new Map([...folds()].map(([k, [, on]]) => [k, on]));
    for (const [k, on] of (rec && rec.o) || []) { const f = folds().get(k); if (!f || f[1] === !!on) continue; if (f[0].tagName === "DETAILS") f[0].open = !!on; else f[0].click(); }
  };
  const save = (k, rec) => {
    const all = get(KEY) || {};
    delete all[k]; all[k] = rec || now(); /* the newest last; the oldest addresses are dropped past MAX */
    /* the # of a page just opened is put back into its address only after 1.6 s (PQ_HASH): leaving before that, Back finds the address without it, so the record says which it was (h) and the page head takes it from there: the tab or the month is on again */
    if (window.PQ_HASH && !location.hash && k === location.pathname + window.PQ_HASH) { delete all[location.pathname]; all[location.pathname] = { ...all[k], h: window.PQ_HASH }; }
    const ks = Object.keys(all); ks.slice(0, Math.max(0, ks.length - MAX)).forEach((x) => delete all[x]);
    set(KEY, all); last = k;
  };
  /* rec.x: from the other language, whose text has other heights: a box across the top edge keeps its fraction, not its pixels */
  /* true once the place is reached (the page may still be too short to scroll there: fonts and lazy sections pending) */
  const apply = (rec) => {
    /* the very top is a place too (the owner, 12-24: the language switch at the top of the home page landed on the chain list,
       because the address still said #chains): it is the top in the other language as well, whatever the heights */
    if (!(rec.y > 0)) { window.scrollTo(0, 0); return window.scrollY < 2; }
    for (const a of rec.a || []) {
      const el = find(a);
      if (!el || !seen(el)) continue;
      const r = el.getBoundingClientRect(), want = rec.x && a.frac != null ? -a.frac * r.height : a.off;
      window.scrollBy(0, r.top - want);
      return Math.abs(el.getBoundingClientRect().top - want) < (rec.x && a.row ? 2 : 40);
    }
    const y = rec.x ? rec.f * (document.documentElement.scrollHeight - window.innerHeight) : rec.y;
    window.scrollTo(0, y);
    return Math.abs(window.scrollY - y) < 40;
  };
  /* put it back now, after the next frames, once fonts and images have loaded and a little later (lazily drawn sections
     settle their height as they come near), unless the reader has started to scroll, touch or type */
  P.restore = (rec, kept) => {
    for (const [id, open] of Object.entries(rec.mf || {})) {
      const el = document.getElementById(id), b = el && el.querySelector(".mf-b");
      if (el && el.classList.contains("mf")) { el.classList.toggle("open", !!open); if (b) b.setAttribute("aria-expanded", String(!!open)); }
    }
    const INPUT = ["wheel", "touchstart", "keydown", "pointerdown"];
    let done = false;
    const stop = () => { done = true; INPUT.forEach((k) => window.removeEventListener(k, stop, true)); };
    INPUT.forEach((k) => window.addEventListener(k, stop, { capture: true, passive: true }));
    const root = document.documentElement;
    /* the page was held hidden only while its state (filters in the address) was not drawn yet: show it once it is in place */
    /* 欠账总表 §5.2: Firefox paints before the place is put back (no render-blocking), so the page stays hidden until the
       place is reached, or at the last try */
    const go = (last) => { if ((done || apply(rec)) || last === true) root.classList.remove("pq-hold"); };
    /* kept: the page comes out of the browser's memory (iPhone). Safari shows it in place and about 20 ms later puts it at the very top, so the
       place is put back right after that jump, once; tried at every frame, the page flickered between the two (0.7.40, on an iPhone 16 Pro) */
    if (kept) window.addEventListener("scroll", go, { once: true, passive: true }); else { go(); requestAnimationFrame(() => { go(); requestAnimationFrame(go); }); }
    if (document.fonts) document.fonts.ready.then(() => requestAnimationFrame(go));
    if (document.readyState !== "complete") window.addEventListener("load", go, { once: true });
    [300, 800].forEach((t) => setTimeout(go, t));
    /* the early script took a plain #section off the address so the browser would not jump to it; it goes back now */
    const addr = () => setTimeout(P.back, 60); if (document.readyState === "complete") addr(); else window.addEventListener("load", addr, { once: true }); /* 0.7.46: right after the load, not 1.6 s later: a reader who refreshed and copied the address lost the place */
    setTimeout(() => { go(true); stop(); root.classList.remove("pq-cv"); P.back(); }, 1600);
  };
  P.back = () => { if (window.PQ_HASH && !location.hash) try { history.replaceState(history.state, "", window.PQ_HASH); } catch (e) { return; /* refused: kept for the next try */ } window.PQ_HASH = "";
    const all = get(KEY); if (all && all[location.pathname] && all[location.pathname].h) { delete all[location.pathname]; set(KEY, all); } }; /* used: the address says it again */
  /* where this page should open: the language switch's hand-over (used once, within a minute), else the saved place when
     the reader comes back with Back or Forward or reloads */
  const nav = performance.getEntriesByType ? performance.getEntriesByType("navigation")[0] : null;
  /* the early script in the page's head has usually read it already (window.PQ_PLACE) and scrolled there before the first paint */
  const h = window.PQ_PLACE ? null : get(LKEY);
  if (h) del(LKEY);
  if (window.PQ_PLACE) P.pending = window.PQ_PLACE;
  else if (h && h.to === location.pathname && Date.now() - h.at < 60000 && (!nav || nav.type === "navigate")) P.pending = Object.assign(h.rec, { x: 1 });
  else if (nav && (nav.type === "back_forward" || nav.type === "reload")) P.pending = (get(KEY) || {})[here()] || null;
  /* 0.7.26: a page opened at a #section (a chart's share address opens the home page at #fig-years): the browser jumps while the
     sections below the fold still have their estimated height (content-visibility), so on a phone it landed far from the
     section. The sections are drawn at their real height for a moment and the section is brought to the top again as the
     page settles, until the reader scrolls, touches or types */
  if (!P.pending && /^#[A-Za-z][\w-]*$/.test(location.hash) && (!nav || nav.type === "navigate")) {
    const id = location.hash.slice(1), root = document.documentElement, INPUT = ["wheel", "touchstart", "keydown", "pointerdown"];
    let done = false;
    const stop = () => { done = true; INPUT.forEach((k) => window.removeEventListener(k, stop, true)); };
    INPUT.forEach((k) => window.addEventListener(k, stop, { capture: true, passive: true }));
    window.addEventListener("hashchange", stop, { once: true }); /* another section asked for meanwhile: the page is not pulled back to the first */
    root.classList.add("pq-cv");
    const go = () => { const el = !done && document.getElementById(id); if (el && el.getClientRects().length && Math.abs(el.getBoundingClientRect().top - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0)) > 2) el.scrollIntoView({ block: "start" }); };
    requestAnimationFrame(() => { go(); requestAnimationFrame(go); });
    if (document.fonts) document.fonts.ready.then(() => requestAnimationFrame(go));
    if (document.readyState !== "complete") window.addEventListener("load", go, { once: true });
    [300, 800, 1600, 2400].forEach((t) => setTimeout(go, t)); /* 0.7.27: once more after the slower sections of a phone have settled */
    setTimeout(() => { stop(); root.classList.remove("pq-cv"); }, 2500);
  }
  /* saved as the reader scrolls (a pause of 0.2 s), when they follow a link and when the page is left */
  let last = here(), st = 0, left = null, leftT = 0;
  /* 0.7.8 §五.3 (专页 12-10): WebKit also fires popstate when a #section link is followed, after it has jumped, so the jump
     was saved as the place of the address being left and Back "put back" the section. The place saved at the click stays */
  window.addEventListener("scroll", () => { const k = here(); clearTimeout(st); st = setTimeout(() => { if (here() === k && k !== left) save(k); }, 200); }, { passive: true });
  const hop = () => { left = here(); clearTimeout(leftT); leftT = setTimeout(() => { left = null; }, 1500); };
  document.addEventListener("click", (e) => { const a = e.target.closest && e.target.closest("a[href]"); if (a) { P.back(); clearTimeout(st); save(here());
    if (a.getAttribute("href").startsWith("#") || (a.hash && a.pathname === location.pathname)) hop(); } }, true);
  window.addEventListener("pagehide", () => { clearTimeout(st); save(here()); });
  /* back from the browser's memory nothing is loaded again, so the part above that puts the place back does not run */
  window.addEventListener("pageshow", (e) => { if (!e.persisted) return; clearTimeout(st); { const s = history.state, b = s && s.pqb && !s.pqv && (get(BASE) || {})[s.pqb]; if (b && b.path === location.pathname) { location.reload(); return; } } /* left through the language switch: opened anew, as it was left (page.html) */ const r = (get(KEY) || {})[here()]; if (r) P.restore({ y: r.y, f: r.f, a: r.a || [] }, true); });
  /* 0.7.43: whether the page before this one is a page of ours (the swipe back goes there; opened from elsewhere it goes to the list). Kept per address, as the
     language switch stands in for the entry it replaces: opened from a search engine and switched, the page before is still the search engine's */
  { const IN = "pq-in", all = get(IN) || {}, l = get("pq-in-lang"), k = location.pathname; del("pq-in-lang");
    let r = ""; try { const u = new URL(document.referrer); if (u.origin === location.origin && u.pathname.startsWith(new URL(D.base, location.href).pathname)) r = u.pathname; } catch (e) { /* opened from nowhere */ }
    if (!nav || nav.type === "navigate" || !(k in all)) { delete all[k]; all[k] = l && l.to === k && Date.now() - l.at < 60000 ? l.v : r ? 1 : 0; const ks = Object.keys(all); ks.slice(0, Math.max(0, ks.length - MAX)).forEach((x) => delete all[x]); set(IN, all); }
    P.inside = () => history.length > 1 && !!(get(IN) || all)[k]; }
  /* the language switch: the other page reads the anchors once it has been drawn */
  P.handOver = (to) => { set(LKEY, { to, at: Date.now(), rec: now(D.page === "home") }); set("pq-in-lang", { to, at: Date.now(), v: P.inside() ? 1 : 0 }); const hs = history.state; if (!hs || !hs.pqv) return; set("pq-view-lang", { to, at: Date.now(), b: hs.pqb });
    /* 0.7.60: the switch stands in for the entry of the choices, so Back from the other language opened the page as it was before them. The entry before (pqb)
       is told what the page looked like when it was left, and opens like that (the script in the page's head); switched back again, it is forgotten */
    if (hs.pqb) { const all = get(BASE) || {}; if (all[hs.pqb]) delete all[hs.pqb]; else all[hs.pqb] = { path: location.pathname, url: location.pathname + location.search + location.hash }; const ks = Object.keys(all); ks.slice(0, Math.max(0, ks.length - MAX)).forEach((x) => delete all[x]); set(BASE, all); } };
  /* the page the switch opened is the same page with the same choices: it stands for that entry (a choice made on it replaces, as it did) */
  { const v = get("pq-view-lang"); if (v) { del("pq-view-lang"); if (v.to === location.pathname && Date.now() - v.at < 60000 && !(history.state && history.state.pqv)) try { history.replaceState({ pqv: 1, ...(v.b ? { pqb: v.b } : {}) }, "", location.href); } catch (e) { /* refused */ } } }
  /* the first choice on a page, one new entry in its history (setURL): the place being left is saved under its address first, so Back finds it */
  P.snap = () => now();
  P.push = (u, rec) => { clearTimeout(st); save(here(), rec); const b = Date.now().toString(36) + Math.random().toString(36).slice(2, 6); history.replaceState({ ...(history.state || {}), pqb: b }, "", location.href); history.pushState({ pqv: 1, pqb: b }, "", u); last = here(); };
  /* Back or Forward inside the page (between #… addresses): the browser no longer scrolls, so the saved place is put back;
     the place being left is saved first (the browser has not moved yet) */
  window.addEventListener("hashchange", () => { last = here(); left = null; });
  window.addEventListener("popstate", () => {
    const jump = left !== null && last === left; /* WebKit's popstate for a #section link just followed: the browser has jumped */
    if (last !== here()) { clearTimeout(st); const k = here(); if (!jump) save(last); last = k; left = null; }
    if (jump) return;
    const rec = (get(KEY) || {})[here()];
    if (rec) P.restore(rec);
  });
  return P;
})();

/* 0.7.4 (12-09): a second initMotion here counted the key numbers up and, declared later, replaced the one above, so a
   screenshot mid-count showed a wrong figure (1/73 for 6/73). Removed: the numbers show their final value at once */

/* ---------- 0.7.5: sharing (requirement sheet 需求_0.7.5_分享传播) ----------
   The facts the comparison page shows, said as the chain page says them (share images and texts take their words from say.js). Neutral: our stage, the chain's own sentences, the rule a stage implies; no scores or advice. */
const FACT = {
  lead: (c) => L("today_lead")(c.stage, !!(c.card && c.card.tool), /wallet|钱包/i.test(T(c.card && c.card.today) || "")),
  /* what is still exposed: the published figure, or what the stage means (the rule); never another field such as the chain's
     "keep in mind" sentence (专页 12-10: Pearl showed its XMSS caveat here) */
  exposed: (c) => { const k = c.card || {};
    if (k.expo) return { big: T(k.expo.fig), text: T(k.expo.what), src: k.expo.url, srcL: k.expo.pub };
    if (c.category === "native") return { text: L(c.gen_open ? "nat_open" : natExpo(c)) };
    return { text: c.stage === 5 ? L("cov")[c.cov] || "" : L("sf_exp")[c.stage], src: href("method/") + "#stages", srcL: L("sf_basis")(c.stage), basis: true }; },
};
/* the big numbers a reader can put on an image (requirement §2, style 2): each counted from data fields that have sources,
   with the page that lists what it counts */
function NUMS() {
  const t = top20(), n = D.chain_count, cnt = (f) => D.chains.filter(f).length, use = cnt((c) => c.stage >= 4), d = fmtDate(D.asof);
  const nat = D.chains.filter((c) => c.category === "native"), zero = cnt((c) => c.stage === 0), up = D.chains.filter((c) => c.card && c.card.up30);
  const out = [
    { id: "top20", big: `${t.filter((c) => c.stage >= 4).length}/20`, what: L("nums").top20, line: L("vw_top")(t.filter((c) => c.stage >= 4).length), src: L("num_src")(d), land: "view/top-20/", ids: t.filter((c) => c.stage >= 4).map((c) => c.id) },
    { id: "use", big: String(use), what: L("nums").use(n), line: L("num_line").use(use, n), src: L("num_src")(d), land: "view/view-use/", ids: D.chains.filter((c) => c.stage >= 4).map((c) => c.id) },
    { id: "native", big: String(nat.length), what: L("nums").native(n), line: L("t_native_l")(nat.length), src: L("num_src")(d), land: "view/cat-native/", ids: nat.map((c) => c.id) },
    { id: "zero", big: String(zero), what: L("nums").zero(n), line: L("num_line").zero(zero, n), src: L("num_src")(d), land: "view/stage-0/", ids: [] },
  ];
  if (up.length) out.push({ id: "up30", big: String(up.length), what: L("nums").up30, line: L("num_line").up30(up.length), src: L("num_src")(d), land: "changes/", ids: up.map((c) => c.id) });
  /* a published exposure figure (Bitcoin's share of coins with exposed keys, …), credited to its publisher */
  for (const c of D.chains.slice().sort((a, b) => (a.rank || 999) - (b.rank || 999))) {
    const e = c.card && c.card.x && c.card.expo; if (!e || !T(e.fig)) continue;
    out.push({ id: "expo-" + c.id, big: T(e.fig), what: T(e.what), line: `${name(c)}${lang === "zh" ? "：" : ": "}${lang === "zh" ? L("k_expo") : L("k_expo").toLowerCase()}`, src: `${lang === "zh" ? "出处：" : "Source: "}${T(e.pub)}`, land: `chains/${c.id}/`, ids: [c.id] });
  }
  return out;
}
/* the 20 largest chains we track, by market cap: the scope "20 largest" on images and /view/top-20/ */
const top20 = () => D.chains.filter((c) => c.rank != null).sort((a, b) => a.rank - b.rank).slice(0, 20);
/* a share address that X and Telegram can show a card for: a real path, never a #fragment (专页 12-09) */
const VIEW_SLUG = (k, v) => k === "top" ? "top-20" : `${k}-${String(v).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
const viewPath = (k, v) => `view/${VIEW_SLUG(k, v)}/`;
/* the filter views that have a page of their own: one value of one filter, with at least one chain (build_site.py reads this).
   0.7.30: every network status has its page always, with or without a chain today (0.7.31: and "audit unclear", whose last chains got an answer). A status changes with the reader's clock and with each
   daily check: once the check is 36 hours old every chain is "not checked", and the list's Share gave /view/net-old/, a page never built */
function viewIndex() {
  const out = [{ k: "top", v: "20", ids: top20().map((c) => c.id) }];
  for (const k of [...KEYS, "cov"]) for (const v of F[k].vals) { const ids = D.chains.filter((c) => F[k].test(c, v)).map((c) => c.id); if (ids.length || k === "net" || (k === "audit" && v === "unknown")) out.push({ k, v, ids }); } /* "cov": the availability pages stay at their address (0.7.25: the home row went) */
  return out.map((x) => ({ ...x, slug: VIEW_SLUG(x.k, x.v) }));
}
/* what the list's Share panel shares (0.7.13): the filter that is on, as text, image and link together. No filter: the home view.
   One filter: its own page (/view/<filter>/) with that page's card. Several, or a search: /view/?… with an image drawn for them.
   No chain left: the home view again, never a list of nothing */
function tableShareOpts() {
  const on = KEYS.filter((k) => state[k] != null), q = state.q.trim(), rows = filtered(), n = rows.length, url = tableShareURL(), o = { id: "tb", date: D.asof, url };
  if (!n || (!on.length && !q)) return { ...o, url: SORTED() ? url : D.site_url, make: "k=overview&s=top20", card: ogOf(D.site_url) };
  const make = `k=overview&s=pick&c=${PQSay.shownIds(rows.map((c) => c.id), 40).join(",")}`;
  if (on.length === 1 && !q) { const k = on[0], f = { t: "view", slug: VIEW_SLUG(k, state[k]), n, N: D.chain_count, ...(n === 1 ? { c: mini(rows[0]) } : {}) }; return { ...o, make, card: ogOf(D.site_url + viewPath(k, state[k])), say: PQSay.of(f).post }; }
  const f = { ...listFacts(rows), fig: { k: "grid", ids: PQSay.shownIds(rows.map((c) => c.id), 20), all: n, on: rows.filter((c) => c.stage >= 4).map((c) => c.id) } };
  return { ...o, make, job: { kind: "view", size: "og", path: "view/", f }, say: PQSay.of(f).post };
}
SHARE_LIVE["sh-tb"] = tableShareOpts;
/* where a filtered table is shared from: its own view page when one filter is on, else /view/?… with the filters as a query. 0.7.60: a list the reader
   put in another order is shared as the list itself, filters and order (those pages have an order of their own, and the order was lost on the way) */
const SORTED = () => state.sort !== "default";
function tableShareURL() {
  if (SORTED()) return `${D.site_url}#chains?${stateQS().replace(/&?all=1$/, "")}`;
  const on = KEYS.filter((k) => state[k] != null);
  if (on.length === 1 && !state.q.trim()) return D.site_url + viewPath(on[0], state[on[0]]);
  const qs = stateQS(); return D.site_url + (qs ? "view/?" + qs : "");
}
/* the counts the owner reads in Cloudflare Web Analytics (requirement §5): one hidden visit to a marker page per image made and
   per arrival from X, Telegram, LinkedIn (0.7.38) or a letter we wrote (its links end in ?via=mail). The marker pages carry only the
   analytics beacon; nothing about the reader is sent */
function hit(p) { if (PRE || (D.doc && D.doc.tool)) return; /* nothing is counted on a page where an address is typed */ const f = document.createElement("iframe"); f.hidden = true; f.setAttribute("aria-hidden", "true"); f.tabIndex = -1; f.title = "";
  f.referrerPolicy = "origin"; /* the page's own address, with its ?query, is no part of a count */
  f.src = `${D.base}_/${p}/`; document.body.appendChild(f); setTimeout(() => f.remove(), 15000); }
/* one thing leaving the site (专页 12-10): what it is (a maker style, "flash" for a ready news image, "page" for a page's share
   menu) and how it left (download, image, text, share, x, tg, reddit, linkedin, link, cite, embed): /_/made/<style>/<kind>/, the
   marker pages scripts/build_site.py writes (MADE_STYLES × MADE_KINDS) */
const made = (style, kind) => hit(`made/${style}/${kind}`);
/* 0.7.45: the one list of places a link can say it came from (?via=…). A new one is a word here and nothing else: scripts/build_site.py reads
   this line for the marker pages (/_/from/<word>/) and for the pages that only lead on. x, tg, linkedin: where it was posted; mail: a letter
   before 27 December 2026; research, author, team: letters to researchers, authors, small teams; news: newsletters; xtag, xreply: posts on X
   that name an account, and replies */
const VIA = ["x", "tg", "mail", "linkedin", "research", "author", "team", "news", "xtag", "xreply", "reddit", "docs", "video", "chat", "discord", "dm"];
function arrivals() {
  if (PRE) return;
  const q = new URLSearchParams(location.search), s = q.get("via"); /* "via", not "s": the image maker's scope is s= */
  let r = ""; try { r = new URL(document.referrer).hostname; } catch (e) { r = ""; }
  const from = VIA.includes(s) ? s : /(^|\.)(linkedin\.com|lnkd\.in|com\.linkedin\.android)$/.test(r) ? "linkedin" : /(^|\.)(t\.co|x\.com|twitter\.com)$/.test(r) ? "x" : /(^|\.)(t\.me|telegram\.org|telegram\.me)$/.test(r) ? "tg" : "";
  if (from) hit(`from/${from}`);
  if (s) { q.delete("via"); const qs = q.toString(); history.replaceState(history.state, "", location.pathname + (qs ? "?" + qs : "") + location.hash); }
}
/* the issue forms, filled in for one chain (the existing templates: correction.yml and new-project.yml, 专页 12-09) */
/* the correction form, prefilled: which project, and in the claim the page and the stage it is listed at now (scripts/triage.py reads "(id: …)") */
const fixURL = (c) => c ? `${URL_FIX}&title=${encodeURIComponent("Correction: " + c.name)}&project=${encodeURIComponent(`${c.name} (id: ${c.id})`)}&claim=${encodeURIComponent(`${L("fx_page")}${CO()}${D.site_url}chains/${c.id}/\n${L("fx_now")}${CO()}${stageTitle(c.stage)}\n\n`)}` : URL_FIX;
const makeURL = (q) => href("make/") + (q ? "?" + q : "");
const ICON_IMG = `<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="12" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M4.5 11 7 8.2l2 2 1.5-1.4L12 11" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
/* a small list of chains, as the home table draws them (the same rows) */
const ledger = (cs) => `<div class="tablebox"><table class="ledger${cs.length > 1 && cs.every((c) => c.stage === cs[0].stage) ? " same-stage" : ""}${cs.length > 1 && cs.every((c) => c.cov === cs[0].cov) ? " same-cov" : ""}"><thead><tr><th scope="col" class="c-chain">${esc(L("th_chain"))}</th><th scope="col" class="c-stage">${esc(L("th_stage"))}</th><th scope="col" class="c-algo">${esc(L("th_algo"))}</th><th scope="col" class="c-cov">${esc(L("th_cov"))}</th><th scope="col" class="c-latest">${esc(L("th_prog"))}</th><th scope="col" class="c-go"><span class="sr">${esc(L("th_open"))}</span></th></tr></thead><tbody>${cs.map((c) => rowHTML(c)).join("")}</tbody></table></div>`;

/* the news style (requirement §8; 0.7.8 item 13): a stage change of the last 30 days or new progress of the last 7, with its ready images (drawn at deploy
   by scripts/og_cards.py at flash/<lang>/<chain>-<date>-x.png and -tg.png) and the image maker for the text, sizes and a
   name. On /changes/ only (0.7.61): on a chain's page a box of downloads stood in the middle of what a reader was reading */
const flashImg = (f, z) => `${D.base}flash/${lang}/${f.slug}-${z}.png`;
function flashCard(items) {
  /* a table: the rows are one template (chain, what moved, date, images), read across like the feed below it */
  return `<section class="card flash"><p class="note-small">${esc(L("fl_d"))}</p><table class="fl-t"><tbody>${items.map((f) => `<tr>
    <th scope="row">${chainLink(chainById(f.id))}${CO()}${esc(f.kind === "stage" ? L("fl_new")(f.from, f.to, fmtDate(f.date)) : L("fl_ev")(L("types")[f.type] || f.type, fmtDate(f.date)))}</th>
    <td class="row-btns acts"><a class="btn sm fl-dl" href="${flashImg(f, "x")}" download="post-quantum-${f.slug}-x.png">${ICON_DL}<span>${esc(L("fl_x"))}</span></a><a class="btn sm fl-dl" href="${flashImg(f, "tg")}" download="post-quantum-${f.slug}-tg.png">${ICON_DL}<span>${esc(L("fl_tg"))}</span></a><a class="btn sm quiet" href="${esc(makeURL(`k=flash&e=${f.slug}`))}">${esc(L("fl_more"))}\u00a0→</a></td></tr>`).join("")}</tbody></table></section>`;
}
/* a ready image taken from /changes/ counts as an image made (requirement §5) */
const initFlash = () => document.querySelectorAll(".fl-dl").forEach((a) => a.addEventListener("click", () => made("flash", "download")));
/* a section folded behind its heading with a count, closed on a phone and open from 641px up (the evidence block's pattern; initFoldPh opens it) */
const foldSec = (id, h, n, body, cls = "", closed = false) => `<section class="dsec ${cls}" id="${id}" aria-labelledby="${id}-h"><details class="dsc ev-d fold-ph${closed ? " fold-closed" : ""}"><summary><h2 id="${id}-h">${esc(h)}</h2>${n ? `<span class="ev-n">${esc(L("ev_n")(n))}</span>` : ""/* no count, no unit: Chinese read a lone "条" */}${ICON_CHEV}</summary><div class="ev-b">${body}</div></details></section>`;
const initFoldPh = () => { if (matchMedia("(min-width:641px)").matches) document.querySelectorAll("details.fold-ph:not(.fold-closed)").forEach((d) => { d.open = true; }); };
/* 0.7.60: the badge and its code for a project's own site stand in the Share menu (#d-embed), and the image maker links there; an address that named the old block opens them */
const initTeam = () => { if (location.hash === "#d-team") { history.replaceState(history.state, "", location.pathname + location.search + "#d-embed"); dispatchEvent(new HashChangeEvent("hashchange")); } };
/* the chain page says where each line of its share card comes from (requirement §3): stage, exposure, deadline */
/* the source of the image's fact the page does not otherwise cite: the government deadline (what is still exposed has its source beside
   the figure, in what holders can do; the stage's own source is under the plan) */
/* /view/<filter>-<value>/ and /view/?…: one filtered view of the table on a page of its own, so the link a reader shares is a
   real address with its own preview card, and whoever opens it sees exactly that view */
/* 0.7.31 (P215): a chain at stage 1 or 2 is a row: how far its proposal is, how far the code is (and what it covers, when that is not accounts), the next date it set */
function earlyTable(cs) {
  const H = L("ea_h"), link = (x, t) => x.u ? `<a href="${esc(x.u)}" target="_blank" rel="noopener">${t}\u00a0↗</a>` : t;
  const cell = (x, i) => `<td${x.k === 0 ? ' class="na"' : ""}><span class="ea-l">${esc(H[i])}${CO()}</span>${x.s ? `<b>${esc(x.t)}</b> ${link(x, esc(x.s))} <small>${esc(x.b)}</small>${x.p ? ` <span class="wy-past">${esc(L("st_past"))}</span>` : ""}` : link(x, esc(x.t))}${x.g ? ` <span class="chip">${esc(x.g)}</span>` : ""}</td>`;
  return `<div class="tablebox"><table class="early"><thead><tr><th scope="col">${esc(L("th_chain"))}</th>${H.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${cs.map((c) => `<tr><th scope="row">${chainLink(c, 20)}</th>${D.early[c.id].map(cell).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function renderView() {
  chrome("view");
  const V = D.view;
  let cs, title, def, k = V && V.k, v = V && V.v, pk = [];
  /* a network status is worked out on the reader's clock, as the table does it: the page carries every chain (V.ids: the ones at the build) */
  const NET = V && k === "net", stale = NET && v !== "old" ? D.chains.filter((c) => F.net.test(c, "old")).length : 0;
  if (V) { cs = NET ? D.chains.filter((c) => F.net.test(c, v)) : D.chains; if (NET && !PRE && (stale || cs.length !== V.ids.length || cs.some((c) => !V.ids.includes(c.id)))) HYD = false; }
  else { /* the general page: the filters are in the query (?stage=4&cat=native), read as the table reads #chains?… */
    const p = PRE ? new URLSearchParams("") : new URLSearchParams(location.search);
    Object.assign(state, DEFAULT);
    for (const kk of KEYS) { const raw = p.get(kk); if (raw == null) continue; const vv = kk === "stage" ? +raw : raw; if (F[kk].vals.includes(vv)) state[kk] = vv; }
    if (p.get("q") || p.get("view") === "broken") state.q = (p.get("q") || "Raqcoin").slice(0, 80); /* 0.7.30: the view "broken" went; it held one chain, and its links still open that chain */
    if (!PRE && [...p.keys()].length) HYD = false;
    /* ?c=btc,eth,… (ids or the short ids an image prints): exactly those chains, the page a picked overview image links to */
    pk = [...new Set((p.get("c") || "").split(",").map((s) => s.trim() && (mkShort.id(s.trim()) || "")).filter(Boolean))];
    cs = pk.length ? D.chains.filter((c) => pk.includes(c.id)) : D.chains.filter((c) => matches(c));
  }
  cs = cs.slice().sort(defaultOrder);
  const n = cs.length, use = cs.filter((c) => c.stage >= 4).length;
  /* /view/ with no filter is the status list (12-16): every chain once, grouped by what a holder can do today, A to Z inside a
     group (no order that reads as a ranking), dated in its heading */
  const LIST = !V && !pk.length && !state.q && !KEYS.some((kk) => state[kk] != null);
  const at = (s) => cs.filter((c) => c.stage === s);
  const groups = () => L("vw_g").map((h, s) => s).reverse().filter((s) => at(s).length).map((s) => `<section class="vw-g" aria-labelledby="vw-g${s}"><h2 id="vw-g${s}">${esc(L("vw_g")[s])} <span class="vw-n">${at(s).length}</span></h2>
      ${((g) => s === 1 || s === 2 ? earlyTable(g) : chainList(g, 18, "vw-list"))(at(s).sort((a, b) => a.name.localeCompare(b.name, "en")))}</section>`).join("");
  if (LIST) { title = L("vw_use_h")(D.chain_count); def = L("vw_use_d")(at(4).length + at(5).length, D.chain_count, at(3).length, at(2).length, fmtDate(D.asof)); }
  else if (V && k === "top") { title = L("vw_top")(use); def = L("vw_top_d"); }
  else if (V) { title = NET && !n ? L("vw_net_h")(F[k].lab(v)) : L("vw_h")(n, D.chain_count, inTitle(k, v)); def = k === "sgn" && ["both", "pqs"].includes(v) ? Object.keys(L("need_l")).filter((h) => cs.some((c) => ((c.pr || {})[v] || {}).h === h)).map((h) => L("need_l")[h]) : F[k].def(v) || ""; }
  else if (pk.length) { title = L("vw_h")(n, D.chain_count, cs.map(name).join(" · ")); def = ""; }
  else { const on = KEYS.filter((kk) => state[kk] != null).map((kk) => inTitle(kk, state[kk])).concat(state.q ? [QT(state.q)] : []);
    title = on.length ? L("vw_h")(n, D.chain_count, on.join(" · ")) : L("vw_all_h")(n); def = ""; }
  const full = V ? (k === "top" ? `${href("")}#chains?scope=top&sort=stage_d` : `${href("")}#chains?${k}=${encodeURIComponent(v)}`) : `${href("")}#chains${stateQS() ? "?" + stateQS() : ""}`;
  const mk = V && k === "top" ? "k=overview&s=top20" : V && k === "cat" && v === "native" ? "k=overview&s=native" : `k=overview&s=pick&c=${PQSay.shownIds(cs.map((c) => c.id), 40).join(",")}`;
  const url = V ? D.site_url + viewPath(k, v) : D.site_url + "view/" + (PRE ? "" : location.search);
  const viewFacts = V ? null : { ...listFacts(cs), fig: { k: "grid", ids: PQSay.shownIds(cs.map((c) => c.id), 20), all: cs.length, on: cs.filter((c) => c.stage >= 4).map((c) => c.id) } }; /* a list of the reader's own: its image is drawn when the panel opens */
  put("app", () => `<div class="page vw">
    <div class="crumb"><a href="${href("")}#chains">← ${esc(L("vw_back"))}</a></div>
    <header class="dhead"><h1>${esc(title)}</h1>
      <p class="vw-d" data-desc>${Array.isArray(def) ? def.map((s) => `<span class="vw-s">${esc(s)}</span>`).join(lang === "zh" ? "" : " ") : esc(def || L("vw_d")(D.chain_count))}</p>
      <div class="pg-share">${shareMenu({ id: "view", label: L("sh_page"), url, date: D.asof, make: n ? mk : "", ...(V || LIST ? { card: ogOf(V ? url : D.site_url + "view/") } : { job: { kind: "view", size: "og", path: "view/", f: viewFacts }, fn: "post-quantum-view" + (lang === "zh" ? "-zh" : "") }), say: NET && n !== V.ids.length ? PQSay.of({ t: "view", slug: VIEW_SLUG(k, v), n, N: D.chain_count }).post : V ? undefined : PQSay.of(pk.length || KEYS.some((kk) => state[kk] != null) || state.q ? viewFacts : D.sf).post })}</div></header>
    ${n ? (LIST ? groups() : D.early && cs.every((c) => D.early[c.id]) ? earlyTable(cs) : ledger(cs)) : `<p class="vw-none">${esc(L("vw_none"))}${stale ? `${lang === "zh" ? "" : " "}<a href="${href(viewPath("net", "old"))}">${esc(L("st_old"))}${CO()}${stale}</a>` : ""}</p>`}
    <p class="row-btns"><a class="btn" href="${full}">${esc(L("vw_all"))}\u00a0→</a><a class="btn quiet" href="${href("fix/")}">${esc(L("fx_title"))}${SEP(L("fx_title")) ? "\u00a0" : ""}→</a></p>
  </div>`);
  if (!PRE && !V) { document.title = title; document.querySelectorAll('meta[property="og:title"], meta[name="twitter:title"]').forEach((m) => { m.content = title; }); } /* 0.7.38: a list the reader picked is named in the tab as in its heading (/compare/ does the same) */
}

/* /compare/ (any 2–4 chains, in the query: ?c=bitcoin,ethereum) and /compare/<a>-vs-<b>/ (every pair of the 20 largest) */
/* 0.7.8 §五.7 (专页 12-10): with fewer than two chains picked, two ready comparisons from the data: the two largest chains, and
   the largest against the largest that holders can already use post-quantum signatures on */
let CMP_HEAD = null; /* the built /compare/ page's title and descriptions, kept to put back when fewer than two chains are picked */
function cmpTry() {
  const r = D.chains.filter((c) => c.rank != null).sort((a, b) => a.rank - b.rank), u = r.find((c) => c.stage >= 4);
  const ex = [[r[0], r[1]], [r[0], u]].filter(([a, b]) => a && b && a !== b);
  return ex.length ? `<p class="cmp-ex">${esc(L("cmp_try"))}${lang === "zh" ? "" : " "}${ex.map((p) => `<a href="${href("compare/")}?c=${p.map((c) => c.id).join(",")}">${p.map((c) => chainLab(c)).join(lang === "zh" ? "&nbsp;对比&nbsp;" : "&nbsp;vs&nbsp;")}</a>`).join(" · ")}</p>` : "";
}
/* what a target has already reached: a fact per network, each with its own source (0.7.56) */
const goalDone = (t) => `${esc(L("gz_done"))}${CO()}${esc(T(t.done))}${(t.done.src || []).slice(-1).map((a) => ` <a class="wy-by" href="${esc(a.url)}" target="_blank" rel="noopener">${esc(L("source"))}\u00a0↗</a>`).join("")}${toFoot("next", T(t.done), ...(t.done.src || []).map((a) => a.url))}`; /* the last is the furthest it got (mainnet) */
/* the date a chain has set for its next step, who set it and where */
function cmpGoal(c) {
  const g = D.side && D.side[c.id] && D.side[c.id].goal;
  /* 0.7.63: a day alone reads as the day of the launch; what it is for stands under it (a draft, a testnet, contracts only), the conditions stay a tap away */
  const m = g && g.s && !g.o && g.s.match(/^(.*?)\s*[(（](.+)[)）]$/), what = m ? m[1] : (g && g.s) || "";
  return g ? `<b>${esc(g.t)}</b>${g.p ? ` <span class="wy-past">${esc(L("st_past"))}</span>` : ""}${what ? `<span class="cmp-s cmp-w">${esc(what)}</span>` : ""}${m ? `<span class="cmp-s"><a href="${chainURL(c.id)}#ha-next">${esc(L("c_goal_w"))}</a></span>` : ""}${g.u ? `<span class="cmp-s"><a href="${esc(g.u)}" target="_blank" rel="noopener">${esc(g.b || L("source"))}\u00a0↗</a></span>` : ""}` : esc(c.stage === 5 ? L("c_goal_on") : c.stage === 4 ? L("c_goal_4") : L("st_none"));
}
/* the largest chains, each with its stage and today's answer, and a link to every pair among them (the comparison pages that are
   linked there, build_site.py COMPARE_TOP): what /compare/ shows before anyone has picked a chain */
function cmpSummary(skip = []) {
  const all = (D.cmp_ids || []).map((id) => D.chains.find((c) => c.id === id)).filter(Boolean);
  if (all.length < 2) return "";
  const pairs = all.flatMap((a, i) => all.slice(i + 1).map((b) => [a, b]));
  /* the chains already side by side in the comparator are not drawn again below it */
  if (all.every((c) => skip.includes(c.id))) return "";
  const cs = all; /* the page keeps every row for readers without the comparator and for search; rows of chains already compared above are hidden */
  return `<section class="cmp-sum" aria-labelledby="cmp-sum-h"><h2 id="cmp-sum-h">${esc(L("cmp_sum_h")())}</h2>
    <div class="tablebox"><table class="cmp"><thead><tr><th scope="col">${esc(L("th_chain"))}</th><th scope="col">${esc(L("c_stage"))}</th><th scope="col">${esc(L("c_use"))}</th><th scope="col">${esc(L("c_goal"))}</th></tr></thead>
    <tbody>${cs.map((c) => `<tr${skip.includes(c.id) ? " hidden" : ""}><th scope="row"><a href="${chainURL(c.id)}">${chainIcon(c, 24)}${esc(name(c))}</a></th><td data-l="${esc(L("c_stage"))}">${badgeTerm(c.stage)}</td><td data-l="${esc(L("c_use"))}"><b class="cmp-use u${c.stage >= 4 ? "y" : c.stage === 3 ? "m" : "n"}">${esc(FACT.lead(c))}</b></td><td data-l="${esc(L("c_goal"))}">${cmpGoal(c)}</td></tr>`).join("")}</tbody></table></div>
    <details class="dsc cmp-more"><summary>${esc(L("cmp_pairs"))}${ICON_CHEV}</summary><p class="cmp-pairs">${pairs.map(([a, b]) => `<a href="${href(`compare/${a.id}-vs-${b.id}/`)}">${chainLab(a)}${lang === "zh" ? "&nbsp;对比&nbsp;" : "&nbsp;vs&nbsp;"}${chainLab(b)}</a>`).join(" ")}</p></details></section>`;
}
/* the address printed on a comparison's picture: the pair's own page when it has one, else these chains (0.7.60: it was /compare/, which opens the example) */
const cmpPath = (ids) => { const t = top20().map((c) => c.id); /* 0.7.46: the page of a pair is named in the order of rank, whichever coin was picked first */ return ids.length === 2 && ids.every((id) => t.includes(id)) ? `compare/${t.filter((id) => ids.includes(id)).join("-vs-")}/` : `compare/?c=${ids.map(mkShort.of).join(",")}`; };
function renderCompare() {
  chrome("compare");
  /* no chains in the address (not even "?c="): Bitcoin, Ethereum and Solana as an example, marked so; it is not written into the address until the reader changes something */
  const ex = !D.pick && (PRE || !new URLSearchParams(location.search).has("c"));
  const pick = () => { if (D.pick) return D.pick; if (ex) return ["bitcoin", "ethereum", "solana"].filter((id) => D.chains.some((c) => c.id === id)); const q = new URLSearchParams(location.search).get("c") || ""; return [...new Set(q.split(",").map((s) => mkShort.id(s.trim())).filter(Boolean))].slice(0, 4); /* ids or short ids */ };
  const ids = pick(), lost = PRE || D.pick || ex ? [] : new URLSearchParams(location.search).get("c").split(",").map((s) => s.trim()).filter((s) => s && !mkShort.id(s)); /* what the address asks for and no chain here answers to: said, not dropped (0.7.41) */
  if (!PRE && !D.pick && !ex) HYD = false;
  const cs = ids.map((id) => D.chains.find((c) => c.id === id));
  const cell = (t, src, srcL) => `${esc(t || L("v_ns"))}${src ? `<span class="cmp-s">${srcLink(src, srcL)}</span>` : ""}`;
  /* 0.7.31 (P215): the steps of each chain side by side, one line a step, then what differs: a row that says the same for all is dimmed. 0.7.63: a cell that was not what
     most of the chains have had a purple ground; nothing said what it meant, and with two chains almost every cell had it */
  const S = D.side || {};
  const lad = (c) => `${badgeTerm(c.stage)}<ol class="lad">${S[c.id].lad.map(([k, d], i) => `<li class="wy-s ${k === "open" ? "done open" : k === "skip" ? "none" : k} s${i + 1}"><span class="no" aria-hidden="true">${k === "done" ? "✓" : i + 1}</span><b class="nm">${esc(stageName(i + 1))}</b><span class="lad-d">${d ? esc(fmtDate(d)) : esc(L("lad")[k] || "")}</span></li>`).join("")}</ol>${ladTurned(S[c.id].lad).map((x) => `<span class="cmp-s">${esc(x)}</span>`).join("")}${c.card && c.card.src ? `<span class="cmp-s">${srcLink(c.card.src, L("cmp_basis"))}</span>` : ""}`;
  const rows = [
    ["c_stage", lad, (c) => c.stage],
    ["c_goal", cmpGoal],
    ["c_scheme", (c) => sigTags(c.tags, true)],
    ["sgn_label", (c) => esc(S[c.id].sgn)],
    ["ql_h", (c) => c.stage === 4 ? oldCoins(S[c.id].old) : esc(L(c.gen_open ? "nat_open" : c.mig_part ? "mig_part" : oldKeys(c) ? "mig_old" : c.stage === 5 ? "c_old5" : "c_old0"))],
    ["c_audit", (c) => esc(auditSay(c))], /* the words of the chain's own page */
    ["c_exp", (c) => { const e = FACT.exposed(c); return `${e.big ? `<b>${esc(e.big)}</b><br>` : ""}${cell(e.text, e.src, e.srcL)}`; }],
  ].map(([k, f, by]) => { const h = cs.map((c) => (c && S[c.id] ? f(c) : "")), v = by ? cs.map(by) : h, n = v.map((x) => v.filter((y) => y === x).length), most = Math.max(...n), all = k !== "c_exp" && most === cs.length; return { k, h, all }; });
  const table = cs.length >= 2 ? `<div class="tablebox"><table class="cmp"><thead><tr><th scope="col"><span class="sr">${esc(L("cmp_row"))}</span></th>${cs.map((c) => `<th scope="col"><a href="${chainURL(c.id)}">${chainIcon(c, 24)}${esc(name(c))}</a></th>`).join("")}</tr></thead>
    <tbody>${rows.map((r) => `<tr${r.all ? ' class="eq"' : ""}><th scope="row">${esc(r.k === "ql_h" ? L(r.k)[2] : L(r.k))}</th>${cs.map((c, i) => `<td data-l="${esc(name(c))}" data-c="${c.id}">${r.h[i]}</td>`).join("")}</tr>`).join("")}</tbody></table></div>${ex ? cmpTry() + cmpSummary(ids) : ""}` : cs.length === 1 ? `<p class="cmp-ex">${esc(L("cmp_pick")(name(cs[0])))}</p><p class="cmp-one">${D.chains.filter((c) => c.rank != null && c.id !== ids[0]).sort((a, b) => a.rank - b.rank).slice(0, 8).map((c) => `<a class="btn" href="${href("compare/")}?c=${ids[0]},${c.id}">${chainLab(c)}</a>`).join("")}</p>${cmpSummary(ids)}` : `<p class="vw-none">${esc(L("cmp_need"))}</p>${cmpTry()}`;
  /* 0.7.28: a pair's "Change the chains" sits beside Share in the head, not on a row of its own */
  const chg = D.pick ? `<a class="btn" href="${href("compare/")}?c=${ids.join(",")}">${esc(L("cmp_change"))}\u00a0→</a>` : "";
  const picker = D.pick ? ""
    : `<div class="cmp-pick"><label class="search">${ICON_SEARCH}<span class="sr">${esc(L("cmp_add"))}</span><input id="cmp-q" type="search" placeholder="${esc(L("cmp_add"))}" list="cmp-list" ${RAW}></label><datalist id="cmp-list">${D.chains.filter(listed).slice().sort((a, b) => name(a).localeCompare(name(b))).map((c) => `<option value="${esc(name(c))}" data-c="${c.id}"${ids.includes(c.id) ? " disabled" : ""}>${esc(c.ticker)}</option>`).join("")}</datalist>
      <div class="cmp-on">${cs.map((c) => `<button type="button" class="chip-x" data-rm="${c.id}" aria-label="${esc(L("cmp_rm")(name(c)))}">${chainLab(c)} ×</button>`).join("")}</div>
      <p class="note-small" id="cmp-full" role="status"${lost.length ? "" : " hidden"}>${lost.length ? esc(pickSay(lost.join(", "))) : ""}</p></div>`;
  const title = D.pick && cs.length === 2 ? L("cmp_pair")(name(cs[0]), name(cs[1])) : !ex && cs.length >= 2 ? L("cmp_t")(cs.map(name).join(lang === "zh" ? "、" : ", ")) : L("cmp_title");
  const url = D.pick ? `${D.site_url}compare/${ids.join("-vs-")}/` : `${D.site_url}compare/${ids.length && !ex ? "?c=" + ids.join(",") : ""}`;
  /* a page of its own menu entry has no back link, as its neighbours in the menu have none: the title stands where theirs does */
  put("app", () => `<div class="page cmpp">
    ${D.pick ? `<div class="crumb"><a href="${href("")}#chains">← ${esc(L("vw_back"))}</a></div>` : ""}
    <header class="dhead"><h1>${esc(title)}</h1><p class="vw-d" data-desc>${esc(D.pick && cs.length === 2 ? L("cmp_pair_d")(cs[0], cs[1]) : L("cmp_lede"))}</p>
      <div class="pg-share">${!ex && cs.length < 2 ? "" /* 0.7.60: one chain is no comparison yet; its link opened the example of three */ : shareMenu({ id: "cmp", label: L("sh_page"), url, date: D.asof, make: cs.length >= 2 && !ex ? `k=compare&s=pick&c=${ids.join(",")}` : "", ...(D.pick || ex || cs.length < 2 ? { card: ogOf(D.pick ? url : D.site_url + "compare/") } : { job: { kind: "compare", size: "og", path: cmpPath(ids), f: { t: "cmp", cs: cs.map(mini) } }, fn: "post-quantum-compare" + (lang === "zh" ? "-zh" : "") }), say: D.pick || ex || cs.length < 2 ? undefined : PQSay.of({ t: "cmp", cs: cs.map(mini) }).post })}${chg}</div></header>
    ${picker}${table}
    <p class="note-small">${esc(L("cmp_note"))}${SEP(L("cmp_note"))}<a href="${href("fix/")}">${esc(L("fx_title"))}${SEP(L("fx_title")) ? "\u00a0" : ""}→</a></p>
  </div>`);
  if (PRE || D.pick) return;
  /* 0.7.25: the tab title and the descriptions name the chains picked, as the heading does; the built page's own words otherwise */
  const metas = [...document.querySelectorAll('meta[name="description"], meta[property="og:description"], meta[name="twitter:description"], meta[property="og:title"], meta[name="twitter:title"]')];
  if (!CMP_HEAD) CMP_HEAD = { t: document.title, m: metas.map((m) => m.content) };
  const picked = cs.length >= 2 && !ex, desc = picked ? `${title} ${L("cmp_lede")}` : null;
  document.title = picked ? title : CMP_HEAD.t;
  metas.forEach((m, i) => { m.content = picked ? (/title/.test(m.getAttribute("name") || m.getAttribute("property")) ? title : desc) : CMP_HEAD.m[i]; });
  const mainT = cs.length >= 2 && document.querySelector("table.cmp"); /* the first table is the comparison; the summary comes after it */
  if (mainT) mainT.querySelectorAll("thead th[scope=col]").forEach((th, i) => { if (ids[i]) th.dataset.c = ids[i]; }); /* names each column for the glide (the static pages keep their markup) */
  /* a chain added or removed is a choice (setURL): Back puts the comparison as it was on arrival back.
     Only the table is drawn again. What listens on the whole page (initShare) is set up once, as the page opens: set up again with each
     chain, one press on Share opened the panel and closed it at once (the owner, 12-24; tests/e2e/used.spec.js, every kind of page) */
  cmpIds = ids;
  const go = (next) => { const u = "?c=" + next.join(","); setURL(location.pathname + u, true); HYD = false; cmpFlip(renderCompare); };
  if (!cmpPop) { cmpPop = true; window.addEventListener("popstate", () => { HYD = false; renderCompare(); }); }
  enterCommits(document.getElementById("cmp-q"));
  document.getElementById("cmp-q").addEventListener("change", (e) => { const t = e.target.value.trim(), c = chainNamed(t), say = document.getElementById("cmp-full"), more = c && !ids.includes(c.id);
    if (more && ids.length < 4) { cmpNext = ddFine() && NaN; go([...cmpIds, c.id]); return; }
    say.textContent = !t || (c && !more) ? "" : more ? L("cmp_full") : pickSay(t); say.hidden = !say.textContent; if (c) e.target.value = ""; });
  document.getElementById("cmp-q").addEventListener("input", () => { document.getElementById("cmp-full").hidden = true; });
  const xs = [...document.querySelectorAll("[data-rm]")];
  if (cmpNext !== false) { const f = xs[Math.min(cmpNext, xs.length - 1)] || (ddFine() && document.getElementById("cmp-q")); if (f) f.focus({ preventScroll: true }); cmpNext = false; }
  xs.forEach((b, i) => b.addEventListener("click", () => { const at = document.activeElement === b; cmpOut(b.dataset.rm, () => { if (at) cmpNext = i; go(cmpIds.filter((x) => x !== b.dataset.rm)); }); }));
}
/* 0.7.16: a chain added or removed moves the columns smoothly (the rows, on a phone): the chain that goes fades out (100 ms), the
   others glide from where they were to where they are (transform, 180 ms) and the one that comes fades in (opacity, 180 ms).
   Nothing moves with reduced motion. FLIP: measure, draw the new table, play from the old places */
const cmpCells = () => [...document.querySelectorAll("table.cmp [data-c]")];
function cmpOut(id, then) {
  const cs = cmpCells().filter((e) => e.dataset.c === id);
  if (reduced() || !cs.length) return then();
  cs.forEach((e) => e.classList.add("cmp-out"));
  setTimeout(then, 100);
}
function cmpFlip(draw) {
  if (reduced()) return draw();
  const key = (e, seen) => { const k = e.dataset.c; seen[k] = (seen[k] || 0) + 1; return k + "|" + seen[k]; };
  const before = new Map(), seen = {};
  cmpCells().forEach((e) => { const r = e.getBoundingClientRect(); before.set(key(e, seen), [r.left, r.top]); });
  draw();
  const now = cmpCells(), s2 = {}, moved = [];
  now.forEach((e) => {
    const b = before.get(key(e, s2)), r = e.getBoundingClientRect();
    if (!b) { e.style.opacity = "0"; moved.push([e, "fade"]); return; }
    const dx = b[0] - r.left, dy = b[1] - r.top;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) { e.style.transform = `translate(${dx}px, ${dy}px)`; moved.push([e, "move"]); }
  });
  if (!moved.length) return;
  void document.body.offsetWidth; /* the starting places are drawn before the ride begins */
  moved.forEach(([e, k]) => { e.style.transition = k === "fade" ? "opacity 180ms ease" : "transform 180ms ease"; e.style.transform = ""; e.style.opacity = ""; });
  setTimeout(() => moved.forEach(([e]) => e.removeAttribute("style")), 230); /* nothing is left on the cells */
}

/* Enter commits a box: WebKit fires no change event for Enter in a search box; leaving the box does. Every box that acts on "change" takes it */
/* a key that belongs to a Chinese, Japanese or Korean word still being typed is the input method's, not the page's: no box on the site sees it
   (12-24: Enter over unfinished pinyin added a chain to the comparison). 229 with "Enter": Safari ends the word before it sends the key */
if (!PRE) window.addEventListener("keydown", (e) => { if (e.isComposing || (e.keyCode === 229 && e.key === "Enter")) e.stopImmediatePropagation(); }, true);
function enterCommits(el) { if (el) el.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); el.blur(); if (el.isConnected && ddFine() && document.activeElement === document.body) el.focus({ preventScroll: true }); } }); } /* 0.7.41: the box keeps the focus where there is no keyboard on the screen to put away */
let cmpIds = []; /* the chains on the comparison now: two quick presses on × both count (the second reads this, not the list it was drawn with) */
let cmpPop = false, cmpNext = false; /* what has the focus once the page is drawn again: NaN the box a chain was just added from, a number the × that now stands where the pressed one did (0.7.41) */
/* /fix/: the address printed on every image. Two ways in, both the existing issue forms */
function renderFix() {
  chrome("fix");
  /* /fix/?c=<id> (the address on a one-chain image, and the chain page's link): that chain picked, its correction form filled */
  const q = PRE ? null : new URLSearchParams(location.search), cid = q && (q.get("c") || q.get("chain")), c = cid ? D.chains.find((x) => x.id === (mkShort.id(cid) || cid)) : null; /* an id or its short id */
  if (c) HYD = false; /* the prerendered page has no chain picked: draw it again with this one */
  put("app", () => `<div class="page"><section class="how"><article class="prose">
    <h1>${esc(L("fx_title"))}</h1>
    <p data-desc>${esc(L("fx_lede"))}</p>
    ${c ? `<p class="fx-on" id="fx-on">${esc(L("fx_on"))}${CO()}${chainLink(c)} · ${esc(L("stage_word"))} ${c.stage} · ${esc(stageName(c.stage))}</p>` : ""}
    <div class="fx-two">${c ? "" : `<div class="card"><h2>${esc(L("fx_add"))}</h2><p>${esc(L("fx_add_d"))}</p><a class="btn primary" href="${URL_SUBMIT}" target="_blank" rel="noopener">${esc(L("fx_add_b"))}\u00a0↗</a></div>`}
    <div class="card"><h2>${esc(L("fx_fix"))}</h2><p>${esc(L("fx_fix_d"))}</p><a class="btn primary" id="fx-fix" href="${c ? fixURL(c) : URL_FIX}" target="_blank" rel="noopener">${esc(L("fx_fix_b"))}\u00a0↗</a></div>${c ? `<div class="card"><h2>${esc(L("fx_add"))}</h2><p>${esc(L("fx_add_d"))}</p><a class="btn" href="${URL_SUBMIT}" target="_blank" rel="noopener">${esc(L("fx_add_b"))}\u00a0↗</a></div>` : ""}</div>
    ${noGh()}
    <h2>${esc(L("fx_rules"))}</h2><ul>${L("fx_rules_l").map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
    <p class="note-small"><a href="${href("method/")}">${esc(L("nav_method"))}\u00a0→</a> · <a href="${href("")}#chains">${esc(L("vw_back"))}\u00a0→</a></p>
  </article></section></div>`);
}

/* /make/: the image maker (requirement §2: six styles over one drawer, 专页 12-10). The page is plain HTML until it opens;
   then app.js loads cards.js (and its fonts) and draws */
const MK = { kinds: ["board", "chain", "number", "flash", "compare", "said", "steps", "gov", "designer", "overview", "attention", "eco"], scopes: ["top20", "native", "pick"], groups: ["stage", "fam", "use", "cat"], sizes: ["x", "tg"], themes: ["dark", "light"],
  max: { overview: 40, compare: 4, chain: 1, said: 1, steps: 5 }, min: { overview: 1, compare: 2, chain: 1, said: 1, steps: 2 },
  old: { tier: "overview", list: "overview", card: "chain" } }; /* addresses made before the six styles open the same image */
/* 0.7.32: the progress board, drawn at every deploy at one address for good (build_site.py, og_jobs) */
const BOARD_IMG = `board/${lang}.png`;
const mkPicks = (k) => k === "chain" || k === "compare" || k === "said" || k === "steps"; /* styles that always use the reader's own chains */
/* 0.7.37: the two styles drawn on a dark or a light ground (?t=light); the others are dark only */
const mkThemed = (k) => k === "said" || k === "steps";
/* 0.7.37: the chains the style can show: "said" needs two statements or more with what we found (data/said.json, D.said), largest first */
const mkCan = (k, id) => k !== "said" || !!(D.said && D.said[id]);
const mkSaid1 = () => (D.chains.filter((c) => mkCan("said", c.id)).sort((a, b) => (a.rank == null) - (b.rank == null) || (a.rank || 0) - (b.rank || 0))[0] || {}).id;
/* a chain in a custom overview's address (printed on the image, 专页 12-10): its ticker in lower case where no other chain
   has it, else its id; the maker reads either */
const mkShort = (() => { const n = {}; D.chains.forEach((c) => { const t = (c.ticker || "").toLowerCase(); if (t) n[t] = (n[t] || 0) + 1; });
  const ok = (c) => { const t = (c.ticker || "").toLowerCase(); return t && n[t] === 1 && !D.chains.some((o) => o.id === t && o !== c) ? t : ""; };
  const by = {}; D.chains.forEach((c) => { const t = ok(c); if (t) by[t] = c.id; });
  return { of: (id) => { const c = D.chains.find((x) => x.id === id); return (c && ok(c)) || id; }, id: (t) => { t = t.toLowerCase(); return D.chains.some((c) => c.id === t) ? t : by[t]; } }; })();
const mkFlash = () => D.flash || [], mkFresh = () => mkFlash().filter((f) => !f.old); /* old: opened by its own address only (share.py flash_items) */
/* the facts of a share image or text for PQSay (say.js), the same records scripts/share.py makes for the pages */
const mini = (c) => c.card ? { id: c.id, n: name(c), s: c.stage, u: c.card.u, x: c.card.x, ...(c.card.tk ? { tk: c.card.tk } : {}), ...(proofOnly(c) ? { pf: 1 } : {}), ...(c.cchk ? { cc: c.cchk } : {}) } : D.solo[c.id];
/* a chain's facts for its share text: mini plus ticker, group, restart and its plain line (D.sl, built for this page only) */
/* the freshest change among some chains (D.nw, made on the make page only; the same tie rule as share.py latest_of: the later day, then the smaller id) */
const ltOf = (cs) => { let b = null; for (const c of cs) { const w = D.nw && D.nw[c.id]; if (w && (!b || w.d > b.d || (w.d === b.d && c.id < b.id))) b = { ...w, n: name(c), id: c.id }; } if (b) delete b.id; return b ? { lt: b } : {}; };
const postMini = (c) => { const m = mini(c); return m ? { ...m, g: c.category, ...(c.ticker ? { k: c.ticker } : {}), ...(D.sl && D.sl[c.id] ? { v: D.sl[c.id] } : {}), ...(D.ns && D.ns[c.id] ? { ns: D.ns[c.id] } : {}), ...(D.nc && D.nc.includes(c.id) ? { nc: 1 } : {}), ...(D.hk && D.hk[c.id] ? { hk: D.hk[c.id] } : {}), ...(D.nw && D.nw[c.id] ? { nw: D.nw[c.id] } : {}), ...(c.since && c.since.basis === "relaunch" ? { rl: 1 } : {}), ...(c.since ? {} : { ns: 1 }) } : m; };
const dzFacts = (n, g, ch) => PQSay.desFacts(n, g, ch);
/* 0.7.25: a list (a /view/ page or the table shared with filters) carries no "newest news" line: that line goes only where the page is
   about it (the home page, the milestones, the updates), as scripts/share.py has it; the image maker's own pick of chains keeps it */
const listFacts = (cs) => ({ t: "list", n: cs.length, k: cs.filter((c) => c.stage >= 4).length, ids: cs.map((c) => c.id), on: cs.filter((c) => c.stage >= 4).map((c) => c.id), ...(cs.length === 1 ? { c: { id: cs[0].id, n: name(cs[0]), s: cs[0].stage } } : {}) });
/* 0.7.8 §6: the signature designers, [name, affiliation at submission, slug, [[scheme, round, FIPS, published, submitters]],
   chain ids, other spellings]; the default is the one whose schemes the most tracked chains use */
const mkDz = () => D.dz || [];
const mkDzFirst = () => (mkDz().slice().sort((x, y) => y[4].length - x[4].length || y[3].length - x[3].length || x[0].localeCompare(y[0]))[0] || [])[2] || "";
function mkState(qs) {
  const q = new URLSearchParams(qs !== undefined ? qs : PRE ? "" : location.search), k0 = MK.old[q.get("k")] || q.get("k");
  const st = { k: MK.kinds.includes(k0) ? k0 : "overview", s: MK.scopes.includes(q.get("s")) ? q.get("s") : "top20", g: MK.groups.includes(q.get("g")) ? q.get("g") : "stage",
    n: q.get("n") || "top20", e: q.get("e") || "", z: MK.sizes.includes(q.get("z")) ? q.get("z") : "x", t: q.get("t") === "light" ? "light" : "dark",
    r: ATT_RANGES.includes(q.get("r")) ? q.get("r") : "2y", i: ATT_GRANS.includes(q.get("i")) ? q.get("i") : "w", /* the attention chart's range and interval */
    by: (q.get("by") || "").replace(/https?:\/\/\S+|[\r\n<>]/g, "").slice(0, 32), c: [...new Set((q.get("c") || "").split(",").map((t) => mkShort.id(t.trim())).filter(Boolean))] };
  /* an old address that names a chain pending listing: it is not drawn (the maker offers listed chains only); the page says so and links to it */
  st.w = (q.get("c") || q.get("chain") || "").split(",").map((t) => (D.watch || []).find((w) => w.id === t.trim())).filter(Boolean)[0] || null;
  if (mkPicks(st.k)) st.s = "pick";
  /* C18: a name in the address that matches no listed chain is said, not silently replaced */
  st.bad = (q.get("c") || "").split(",").map((t) => t.trim()).filter((t) => t && !mkShort.id(t) && !(D.watch || []).some((w) => w.id === t)).slice(0, 3);
  if (st.k === "chain" && !st.c.length) { st.c = [top20()[0].id]; st.fb = true; }
  if (st.k === "said") { st.no = st.c.find((id) => !mkCan("said", id)) || ""; st.c = st.c.filter((id) => mkCan("said", id)); if (!st.c.length) { st.c = [mkSaid1()].filter(Boolean); st.fb = true; } }
  if (!NUMS().some((x) => x.id === st.n)) st.n = "top20";
  /* 0.7.41: the address names a chain (c=, or an item that has gone since) and the news style has nothing of it: its newest item when it has one, else the page says why it shows another (st.ff) */
  st.ff = "";
  if (!mkFlash().some((f) => f.slug === st.e)) { const w = st.k === "flash" && (st.e ? mkShort.id(st.e.replace(/-\d{4}-\d\d.*$/, "")) : st.c[0]), f = w && mkFresh().find((x) => x.id === w); if (w && !f) st.ff = w; st.e = (f || mkFresh()[0] || {}).slug || ""; }
  st.p = mkDz().some((d) => d[2] === q.get("p")) ? q.get("p") : mkDzFirst();
  st.c = st.c.slice(0, MK.max[st.k] || 40);
  return st;
}
/* the address keeps only the choices the style uses */
const mkQS = (st) => { const p = new URLSearchParams(); p.set("k", st.k);
  if (st.k === "overview") { p.set("s", st.s); if (st.g !== "stage") p.set("g", st.g); }
  if (st.k === "overview" && st.s === "pick") { if (st.c.length) p.set("c", st.c.map(mkShort.of).join(",")); }
  else if (mkPicks(st.k)) { if (st.c.length) p.set("c", st.c.join(",")); }
  if (st.k === "number") p.set("n", st.n);
  if (st.k === "flash" && st.e) p.set("e", st.e);
  if (st.k === "designer" && st.p) p.set("p", st.p);
  if (st.k === "attention") { if (st.r !== "2y") p.set("r", st.r); if (st.i !== "w") p.set("i", st.i); }
  if (st.k === "board") return p.toString(); /* one picture: no size, no name */
  if (st.z !== "x") p.set("z", st.z); if (mkThemed(st.k) && st.t === "light") p.set("t", "light"); if (st.by) p.set("by", st.by); return p.toString().replace(/%2C/g, ","); };
/* the address an image's link opens: the same view as a page of its own (requirement §2) */
function mkLanding(st) {
  if (st.k === "chain" || st.k === "said") return `${D.site_url}chains/${st.c[0]}/`;
  if (st.k === "steps" && st.c.length > MK.max.compare) return `${D.site_url}view/?c=${st.c.map(mkShort.of).join(",")}`; /* the comparison holds four */
  if (st.k === "flash") { const f = mkFlash().find((x) => x.slug === st.e); return f ? `${D.site_url}chains/${f.id}/` : `${D.site_url}changes/`; }
  if (st.k === "number") return D.site_url + (NUMS().find((x) => x.id === st.n) || NUMS()[0]).land;
  if (st.k === "gov") return `${D.site_url}official/`;
  if (st.k === "designer") return `${D.site_url}designers/${st.p}/`;
  if (st.k === "attention") return attLink(st.r);
  if (st.k === "eco" || st.k === "board") return D.site_url; /* the home page, where the table of every chain is */
  if (st.k === "compare" || st.k === "steps") return D.site_url + cmpPath(st.c);
  if (st.s === "top20") return D.site_url + "view/top-20/";
  if (st.s === "native") return D.site_url + "view/cat-native/";
  /* the picked chains' own overview, at its shortest address (专页 12-10: a card never sends the viewer to the maker) */
  return `${D.site_url}view/?c=${st.c.map(mkShort.of).join(",")}`;
}
/* 0.7.16: the ecosystem map's facts: every chain of the data, in the boxes of PQSay (say.js, ECO_KEYS) by the stage it has reached (0.7.39:
   by stage alone, so the two boxes on mainnet count what the home page's sentence counts). A chain whose main network is not live is
   never in those two, and is listed in `pre` (the picture rings it). In a box: market cap rank, then name */
/* a chain pending listing (data/chains.json listing.status "watch"; a missing field is listed) stays out of the images and the comparer's picker; search still finds it, labelled */
const watching = (c) => (((c.listing && c.listing.status) || c.listing_status || c.watch) === "watch" || c.watch === true);
const listed = (c) => !watching(c);
function ecoFacts() {
  const live = (c) => c.category !== "pre_mainnet", rk = (a, b) => (a.rank == null) - (b.rank == null) || (a.rank || 0) - (b.rank || 0) || byName(a, b);
  const key = (c) => { const s = live(c) ? c.stage : Math.min(c.stage, 3); return ["none", "res", "prop", "test", "opt", "def"][s]; };
  const boxes = PQSay.ECO_KEYS.map((k) => { const cs = D.chains.filter((c) => listed(c) && key(c) === k).sort(rk); return { k, ids: cs.map((c) => c.id), pre: cs.filter((c) => !live(c)).map((c) => c.id) }; });
  const a = boxes[0].ids.length;
  return { t: "eco", n: D.chains.filter(listed).length, k: a + boxes[1].ids.length, a, boxes };
}
/* what the chosen image says, as facts for PQSay; the chains of an overview go by market cap */
function mkFacts(st) {
  const by = (id) => D.chains.find((c) => c.id === id), t20 = top20(), n = D.chain_count, cap = (f) => D.chains.filter(f).sort((a, b) => (a.rank == null) - (b.rank == null) || (a.rank || 0) - (b.rank || 0));
  const ids = (cs) => cs.map((c) => c.id), v = (slug, cs) => ({ t: "view", slug, n: cs.length, N: n, ids: ids(cs), ...(cs.length === 1 ? { c: mini(cs[0]) } : {}) });
  const home = { t: "home", n: t20.length, can: t20.filter((c) => c.stage >= 4).map(mini), ids: ids(t20), ...ltOf(D.chains) };
  if (st.k === "chain") return { t: "chain", c: postMini(by(st.c[0])), ...(D.up ? { up: D.up } : {}) };
  if (st.k === "compare") return { t: "cmp", cs: st.c.map(by).map(mini), ...ltOf(st.c.map(by)) };
  if (st.k === "said") return { t: "said", c: mini(by(st.c[0])), d: D.asof, rows: D.said[st.c[0]] };
  if (st.k === "steps") return { t: "tl", cs: st.c.map(by).map(mini), d: D.asof, tl: Object.fromEntries(st.c.map((id) => [id, D.tl[id]])) };
  if (st.k === "flash") { const f = mkFlash().find((x) => x.slug === st.e); return { t: "news", k: f.kind, d: f.date, from: f.from, to: f.to, type: f.type, c: postMini(by(f.id)), tx: { en: f.en, zh: f.zh }, ...(f.nd ? { nd: 1 } : {}), ...(f.news ? { nw: { d: f.date, en: f.news.en, zh: f.news.zh } } : {}), ...(D.up ? { up: D.up } : {}) }; }
  if (st.k === "gov") { const ms = D.gov.find((g) => g.id === "us-nist").ms, off = ms.filter((m) => m.kind === "disallow").map((m) => m.year); return { t: "of", y: Math.min(...off), y2: Math.max(...off), y1: +D.asof.slice(0, 4), ...(["bitcoin", "ethereum"].every((id) => (by(id) || { stage: 9 }).stage < 4) ? { be: ["bitcoin", "ethereum"].map((id) => name(by(id))) } : {}), ...(D.up ? { up: D.up } : {}) }; }
  if (st.k === "designer") { const d = mkDz().find((x) => x[2] === st.p); return dzFacts(d[0], d[3], d[4].length); }
  if (st.k === "attention") return attFacts(st.r, st.i);
  if (st.k === "eco") return ecoFacts();
  if (st.k === "board") return D.board; /* share.py board_facts: the same record the deploy draws from */
  if (st.k === "number") {
    if (st.n === "use") return v("view-use", cap((c) => c.stage >= 4));
    if (st.n === "native") return v("cat-native", cap((c) => c.category === "native"));
    if (st.n === "zero") return v("stage-0", cap((c) => c.stage === 0));
    if (st.n === "up30") { const cs = cap((c) => c.card.up30); return { t: "ch", n: cs.length, ids: ids(cs) }; } /* the chains /changes/ counts (share.py up30) */
    if (st.n.startsWith("expo-")) return { t: "expo", c: mini(by(st.n.slice(5))) };
    return { ...home, top: 1 };
  }
  const cs = st.s === "top20" ? t20 : st.s === "native" ? cap((c) => c.category === "native") : cap((c) => st.c.includes(c.id)), P = L("mk_cols");
  if (st.g === "fam") { const has = (k) => cs.filter((c) => c.fam.includes(k)), none = cs.filter((c) => !c.fam.some((k) => P.fam[k] && k !== "none"));
    return { t: "group", g: "fam", top: st.s === "top20", n: cs.length, none: none.length, ids: ids(cs), cols: [{ l: P.fam.none, ids: ids(none) }, ...["other", "hash", "slhdsa", "falcon", "mldsa"].map((k) => ({ l: P.fam[k], ids: ids(has(k)) })).filter((x) => x.ids.length)] }; }
  if (st.g === "cat") return { t: "group", g: "cat", top: st.s === "top20", n: cs.length, nat: cs.filter((c) => c.category === "native").length, ids: ids(cs), cols: ["pre_mainnet", "needs_upgrade", "native"].map((k) => ({ l: P.cat[k], ids: ids(cs.filter((c) => c.category === k)) })).filter((x) => x.ids.length) };
  const steps = st.g === "stage" ? PQSay.onSteps(cs.map(mini)) : null;
  if (st.s === "top20") return { ...home, top: 1, fig: steps };
  if (st.s === "native") return v("cat-native", cs);
  return cs.length === 1 ? { t: "chain", c: postMini(cs[0]), ...(D.up ? { up: D.up } : {}) } : { ...listFacts(cs), ...ltOf(cs), fig: steps };
}
const mkJob = (st) => ({ kind: st.k, size: st.k === "board" ? "board" : st.z, by: st.k === "board" ? "" : st.by, path: mkLanding(st).slice(D.site_url.length).replace(/#.*$/, ""), f: mkFacts(st), ...(mkThemed(st.k) && st.t === "light" ? { theme: "light" } : {}) });
/* the text to post with the image: what the image says, the line that leads to the page, and the link that opens the same view;
   within X's 280, a link counted as 23 (say.js, post) */
const mkText = (st, url) => sayLink(PQSay.of(mkFacts(st)).post, url);
/* for the tests: the ready text and link of any maker address ("k=compare&c=bitcoin,ethereum") */
window.PQMK = { text: (qs) => { const st = mkState(qs), land = mkLanding(st); return { text: mkText(st, land), land, cap: PQSay.X_MAX, url: PQSay.X_LINK }; }, job: (qs) => mkJob(mkState(qs)) };
const mkOpts = (k) => D.chains.filter((c) => mkCan(k, c.id)).sort(byName).map((c) => `<option value="${esc(name(c))}" data-c="${c.id}">${esc(c.ticker)}</option>`).join("");
function renderMake() {
  chrome("make");
  const st = mkState();
  if (!PRE && st.bad.length) HYD = false; /* C18: the prerendered page has no note for a name that matched nothing: draw it again */
  const seg = (key, vals, labs, cur) => `<div class="mk-seg" role="radiogroup" aria-label="${esc(L("mk_" + key))}">${vals.map((v) => `<button type="button" role="radio" aria-checked="${v === cur}" data-mk="${key}" data-v="${v}">${esc(labs[v])}</button>`).join("")}</div>`;
  const nums = NUMS(), fl = mkFlash().filter((f) => !f.old || f.slug === st.e);
  put("app", () => `<div class="page mkp">
    <header class="dhead"><h1>${esc(L("mk_title"))}</h1><p class="vw-d" data-desc>${esc(L("mk_lede"))}</p></header>
    ${st.bad.length ? `<p class="note-small mk-watch" role="note">${esc(L("mk_bad")(st.bad.join(lang === "zh" ? "、" : ", "), st.fb ? name(D.chains.find((c) => c.id === st.c[0])) : ""))}</p>` : ""}
    ${st.w ? `<p class="note-small mk-watch" role="note"><b>${chainLab(st.w)}</b> ${wTag()} ${esc(L("mk_watch"))} <a href="${chainURL(st.w.id)}">${esc(L("mk_watch_go"))}\u00a0→</a></p>` : ""}
    <div class="mk-wrap">
      <form class="mk-f" id="mk-f">
        <fieldset><legend>${esc(L("mk_kind"))}</legend>${seg("kind", MK.kinds, L("mk_kinds"), st.k)}</fieldset>
        <fieldset id="mk-num-f"><legend>${esc(L("mk_num"))}</legend><select id="mk-num" class="mk-sel">${nums.map((x) => `<option value="${esc(x.id)}"${x.id === st.n ? " selected" : ""}>${esc(`${x.big} · ${x.line}`)}</option>`).join("")}</select></fieldset>
        <fieldset id="mk-fl-f"><legend>${esc(L("mk_flash"))}</legend>${fl.length ? `<select id="mk-fl" class="mk-sel">${["stage", "event"].map((g) => { const fs = fl.filter((f) => f.kind === g); return fs.length ? `<optgroup label="${esc(L("mk_fl_g")[g])}">${fs.map((f) => { const c = D.chains.find((x) => x.id === f.id), nm = c ? name(c) : f.id, t = T(f);
          return `<option value="${esc(f.slug)}" data-c="${f.id}"${f.slug === st.e ? " selected" : ""}>${esc(`${nm} · ${f.kind === "stage" ? L("fl_new")(f.from, f.to, fmtDate(f.date).replace(/ /g, "\u00a0")) : `${fmtDate(f.date)} · ${clipText(t, 68)}`}`)}</option>`; }).join("")}</optgroup>` : ""; }).join("")}</select>` : `<p class="note-small">${esc(L("mk_flash_none"))}</p>`}<p class="note-small" id="mk-fl-n" role="status" hidden></p></fieldset>
        <fieldset id="mk-dz-f"><legend>${esc(L("mk_dz"))}</legend><label class="search">${ICON_SEARCH}<span class="sr">${esc(L("mk_dz_pick"))}</span><input id="mk-dz" type="search" placeholder="${esc(L("mk_dz_pick"))}" list="mk-dz-list" ${RAW}></label>
          <datalist id="mk-dz-list" lang="en">${mkDz().map((d) => `<option value="${esc(d[0])}">${esc(d[1])}</option>`).join("")}</datalist><p class="note-small" id="mk-dz-n" role="status"></p></fieldset>
        <div id="mk-att-f" class="mk-two"><fieldset><legend>${esc(L("mk_range"))}</legend>${seg("range", ATT_RANGES, L("mk_ranges"), st.r)}</fieldset><fieldset><legend>${esc(L("mk_gran"))}</legend>${seg("gran", ATT_GRANS, L("mk_grans"), st.i)}</fieldset></div>
        <fieldset id="mk-g-f"><legend>${esc(L("mk_group"))}</legend>${seg("group", MK.groups, L("mk_groups"), st.g)}</fieldset>
        <fieldset id="mk-scope"><legend>${esc(L("mk_scope"))}</legend><div id="mk-scope-seg">${seg("scope", MK.scopes, L("mk_scopes"), st.s)}</div>
          <div class="mk-pick" id="mk-pick"><label class="search">${ICON_SEARCH}<span class="sr">${esc(L("mk_pick"))}</span><input id="mk-q" type="search" placeholder="${esc(L("mk_pick"))}" list="mk-list" ${RAW}></label>
          <datalist id="mk-list">${mkOpts("")}</datalist><p class="note-small" id="mk-q-n" role="status"></p>
          <div class="cmp-on" id="mk-on"></div><p class="note-small" id="mk-n" role="status"></p></div></fieldset>
        <fieldset id="mk-size-f"><legend>${esc(L("mk_size"))}</legend>${seg("size", MK.sizes, L("mk_sizes"), st.z)}</fieldset>
        <fieldset id="mk-theme-f" hidden><legend>${esc(L("mk_theme"))}</legend>${seg("theme", MK.themes, L("mk_themes"), st.t)}</fieldset>
        <label class="mk-by" id="mk-by-f"><span>${esc(L("mk_by"))}</span><input id="mk-by" type="text" maxlength="32" placeholder="@yourname" value="${esc(st.by)}" ${RAW}></label>
      </form>
      <div class="mk-out">
        <div class="mk-cv" id="mk-cv-box"><canvas id="mk-cv" width="1200" height="675" role="img" aria-label="${esc(L("mk_title"))}"></canvas><p class="mk-wait" id="mk-wait">${esc(L("mk_wait"))}</p><div class="mk-none" id="mk-none" role="status" hidden>${ICON_IMG}<b>${esc(L("mk_empty"))}</b><span id="mk-none-d"></span><button type="button" class="btn sm" id="mk-none-go">${esc(L("mk_go_pick"))} ↓</button></div></div>
        <figure class="mk-hold" id="mk-hold" hidden><img id="mk-hold-i" alt="${esc(L("mk_hold_alt"))}"><figcaption><span role="status">${esc(L("mk_hold"))}</span></figcaption></figure>
        <div class="row-btns mk-act"><button type="button" class="btn primary" id="mk-dl" disabled>${ICON_DL}<span>${esc(L("mk_dl"))}</span></button><button type="button" class="btn" id="mk-copy" disabled hidden>${esc(L("mk_copy"))}</button><button type="button" class="btn" id="mk-share" disabled hidden>${esc(L("mk_share"))}</button></div>
        <label class="mk-t"><span>${esc(L("mk_text"))}</span><textarea id="mk-text" rows="6" readonly></textarea></label>
        <div class="row-btns"><button type="button" class="btn" id="mk-copy-t">${esc(L("mk_copy_t"))}</button><a class="btn" id="mk-x" target="_blank" rel="noopener" href="#">${esc(L("mk_post_x"))}\u00a0↗</a><a class="btn" id="mk-tg" target="_blank" rel="noopener" href="#">${esc(L("mk_post_tg"))}\u00a0↗</a></div>
        <p class="note-small" id="mk-land-p">${esc(L("mk_link"))}${CO()}<a id="mk-land" href="#"></a></p>
        <p class="note-small" id="mk-fix" hidden>${esc(L("mk_fix"))}${CO()}<a href="${D.base}${BOARD_IMG}">${esc((D.public_root + BOARD_IMG).replace(/^https?:\/\//, ""))}</a></p>
        <p class="note-small">${esc(L("mk_note"))}${SEP(L("mk_note"))}<a href="${href("fix/")}">${esc(L("fx_title"))}${SEP(L("fx_title")) ? "\u00a0" : ""}→</a></p>
      </div>
    </div>
    <section class="mk-team" id="team" aria-labelledby="team-h"><h2 id="team-h">${esc(L("team_h"))}</h2><p>${esc(L("team_d"))}</p><form id="team-f" class="mk-tf"><label class="search">${ICON_SEARCH}<span class="sr">${esc(L("team_ph"))}</span><input id="team-q" type="search" placeholder="${esc(L("team_ph"))}" list="team-l" ${RAW}></label><datalist id="team-l">${D.chains.map((c) => `<option value="${esc(name(c))}">${esc(c.ticker)}</option>`).join("")}</datalist><button type="submit" class="btn">${esc(L("team_go"))}</button></form><p class="note-small" id="team-n" role="status"></p></section>
  </div>`);
  if (PRE) return;
  /* 0.7.60: a project's own badge: its chain, then the badge and its code in that chain's Share menu */
  document.getElementById("team-f").addEventListener("submit", (e) => { e.preventDefault(); const r = PQSearch.find(D.chains, document.getElementById("team-q").value, { lang }), c = r.go || (r.exact ? r.hits[0].c : null); if (c) location.href = chainURL(c.id) + "#d-embed"; else document.getElementById("team-n").textContent = L("team_no"); });
  document.getElementById("team-q").addEventListener("dd-pick", () => document.getElementById("team-f").requestSubmit()); /* a coin chosen in the list is the answer: no second Enter */
  document.getElementById("team-q").addEventListener("keydown", (e) => { if (e.key !== "Enter" || e.isComposing || e.defaultPrevented) return; e.preventDefault(); document.getElementById("team-f").requestSubmit(); }); /* on a phone the browser's own list takes the first Enter */
  const st2 = mkState(); let blob = null, drawing = 0, flFrom = st2.ff, listFor = "";
  /* the page is drawn ahead of time without the address: an old address that names a chain pending listing gets its notice here */
  if (st2.w && !document.querySelector(".mk-watch")) { const n = document.createElement("p"); n.className = "note-small mk-watch"; n.setAttribute("role", "note"); setHTML(n, `<b>${chainLab(st2.w)}</b> ${wTag()} ${esc(L("mk_watch"))} <a href="${chainURL(st2.w.id)}">${esc(L("mk_watch_go"))}\u00a0→</a>`); const h = document.querySelector(".mkp .dhead"); if (h) h.after(n); }
  /* Back (setURL): the first choice is one step in the browser's history, later ones replace it, so Back returns the
     controls and the image to how they were on arrival and the next Back leaves /make/; loading the page only tidies its address */
  let step = false;
  const choose = () => { step = true; };
  const mkAddr = () => { const u = location.pathname + "?" + mkQS(st2), push = step; step = false;
    if (u === location.pathname + location.search) return;
    setURL(u, push); };
  window.addEventListener("popstate", () => { Object.assign(st2, mkState(location.search)); $("mk-by").value = st2.by; step = false; flFrom = st2.ff; draw(); });
  document.getElementById("mk-f").addEventListener("submit", (e) => e.preventDefault()); /* nothing to send: the choices only redraw */
  document.getElementById("mk-by").value = st2.by; /* the page was written ahead of time without the address's choices */
  const $ = (id) => document.getElementById(id);
  const cv = $("mk-cv"), mkFile = () => st2.k === "board" ? `post-quantum-progress-board-${D.asof}${lang === "zh" ? "-zh" : ""}` : `post-quantum-${st2.k}-${st2.z}${mkThemed(st2.k) && st2.t === "light" ? "-light" : ""}`;
  /* the chain asked for has no image in this style: say so, and which one is shown instead */
  const saidNo = () => { const c = st2.no && D.chains.find((x) => x.id === st2.no), f = D.chains.find((x) => x.id === st2.c[0]); $("mk-q-n").textContent = c ? L("mk_said_no")(name(c), f ? name(f) : "") : ""; st2.no = ""; };
  if (st2.k === "board") { cv.width = 1080; cv.height = 1440; } /* the room it will take, before it is drawn */
  const sync = () => {
    document.querySelectorAll("[data-mk]").forEach((b) => { const cur = { kind: st2.k, scope: st2.s, size: st2.z, group: st2.g, range: st2.r, gran: st2.i, theme: st2.t }[b.dataset.mk]; b.setAttribute("aria-checked", String(b.dataset.v === cur)); });
    const picks = mkPicks(st2.k) || (st2.k === "overview" && st2.s === "pick");
    $("mk-scope").hidden = !(mkPicks(st2.k) || st2.k === "overview"); $("mk-scope-seg").hidden = st2.k !== "overview";
    ["mk-size-f", "mk-by-f"].forEach((id) => { $(id).hidden = st2.k === "board"; }); $("mk-fix").hidden = st2.k !== "board"; $("mk-theme-f").hidden = !mkThemed(st2.k);
    { const w = st2.k === "said" ? "said" : ""; if (w !== listFor) { listFor = w; setHTML($("mk-list"), mkOpts(w)); } } if (st2.no) saidNo(); /* only the chains the style can show are offered */
    $("mk-g-f").hidden = st2.k !== "overview"; $("mk-att-f").hidden = st2.k !== "attention"; $("mk-num-f").hidden = st2.k !== "number"; $("mk-fl-f").hidden = st2.k !== "flash";
    const flC = st2.k === "flash" && flFrom && mkFlash().length ? D.chains.find((x) => x.id === flFrom) : null;
    $("mk-fl-n").hidden = !flC; $("mk-fl-n").textContent = flC ? L("mk_fl_other")(name(flC)) : "";
    const dz = st2.k === "designer" && mkDz().find((d) => d[2] === st2.p);
    $("mk-dz-f").hidden = st2.k !== "designer"; $("mk-dz-n").textContent = dz ? L("mk_dz_on")(dz[0], dz[1]) : "";
    if ($("mk-num")) $("mk-num").value = st2.n; if ($("mk-fl")) $("mk-fl").value = st2.e;
    $("mk-pick").hidden = !picks; { const t = L(MK.max[st2.k] === 1 && st2.c.length ? "mk_swap" : "mk_pick"); $("mk-q").placeholder = t; $("mk-pick").querySelector(".sr").textContent = t; }
    setHTML($("mk-on"), st2.c.map((id) => { const c = D.chains.find((x) => x.id === id); return `<button type="button" class="chip-x" data-rm="${id}" aria-label="${esc(L("cmp_rm")(name(c)))}">${chainLab(c)} ×</button>`; }).join(""));
    const need = picks && st2.c.length < MK.min[st2.k];
    $("mk-n").textContent = picks ? (need ? L("mk_need")(MK.min[st2.k]) : L("mk_picked")(st2.c.length, MK.max[st2.k])) : "";
    mkAddr();
    return !need && !(st2.k === "flash" && !st2.e);
  };
  const draw = async () => {
    const ok = sync(); const me = ++drawing;
    $("mk-hold").hidden = true; /* a new picture: the saved-by-pressing copy of the last one goes */
    ["mk-dl", "mk-copy", "mk-share"].forEach((id) => { $(id).disabled = true; });
    /* nothing to draw yet (12-16): no image, no text, no link and no button that would send the last ones */
    $("mk-none").hidden = ok; cv.hidden = !ok; $("mk-copy-t").disabled = !ok; $("mk-land-p").hidden = !ok;
    ["mk-x", "mk-tg"].forEach((id) => { if (ok) $(id).removeAttribute("aria-disabled"); else { $(id).removeAttribute("href"); $(id).setAttribute("aria-disabled", "true"); } });
    if (!ok) { blob = null; $("mk-wait").hidden = true; $("mk-text").value = ""; $("mk-none-d").textContent = st2.k === "flash" ? L("mk_flash_none") : L("mk_empty_d")(MK.min[st2.k]); $("mk-none-go").hidden = st2.k === "flash"; return; }
    /* the text, the page and the links are those of this choice before the picture is: while it was drawn they were the last chain's (12-24) */
    const land = mkLanding(st2), text = mkText(st2, land);
    /* written only when they differ: another size has the same words, and writing them again made Safari move the page by a line under the finger */
    if ($("mk-text").value !== text) $("mk-text").value = text;
    if ($("mk-land").getAttribute("href") !== land) { $("mk-land").href = land; $("mk-land").textContent = land.replace(/^https?:\/\//, ""); }
    $("mk-x").href = `https://x.com/intent/post?text=${encodeURIComponent(text.replace(land, "").trim())}&url=${encodeURIComponent(land)}`; /* the address once, in its own url value */
    $("mk-tg").href = `https://t.me/share/url?url=${encodeURIComponent(land)}&text=${encodeURIComponent(text.replace(land, "").trim())}`;
    $("mk-wait").hidden = false; $("mk-wait").classList.remove("on"); $("mk-wait").textContent = L("mk_wait");
    await loadCards();
    if (me !== drawing) return;
    if (!window.PQCards) { $("mk-wait").textContent = L("mk_fail"); return; }
    const job = mkJob(st2), [w, h] = window.PQCards.SIZES[job.size];
    let tmp, png;
    const paint = (c) => { cv.width = w; cv.height = h; cv.getContext("2d").drawImage(c, 0, 0); cv.style.aspectRatio = `${w} / ${h}`; };
    /* 0.7.56: the picture is there within a second, in the fonts at hand; the note stays on it until the finished one is */
    const early = (c) => { if (me === drawing && inked(c)) { paint(c); $("mk-wait").classList.add("on"); } };
    try { [tmp, png] = await drawnPNG(job, () => me === drawing, early); } catch (e) { if (me === drawing) { blob = null; $("mk-wait").textContent = L("mk_fail"); } return; }
    if (me !== drawing) return; /* also after the file was made: a second choice while it was being made got its buttons lit by the first, over a picture not drawn yet (0.7.39) */
    paint(tmp);
    cv.setAttribute("aria-label", mkThemed(st2.k) ? window.PQCards.alt : st2.k === "board" ? window.PQCards.board.rows.map((r) => `${r.name}: ${r.step}. ${r.lines.join(" ")}`).join(" ") : L("mk_title")); /* the board read aloud, cell by cell */
    $("mk-wait").hidden = true;
    blob = png;
    $("mk-dl").disabled = false;
    const file = new File([blob], `${mkFile()}.png`, { type: "image/png" }); if (PHOTOS) picGet(png, file.name, () => Promise.resolve(png));
    $("mk-copy").hidden = !(navigator.clipboard && window.ClipboardItem); $("mk-copy").disabled = false;
    $("mk-share").hidden = !(navigator.canShare && navigator.canShare({ files: [file] })); $("mk-share").disabled = false;
    $("mk-share").onclick = () => navigator.share({ files: [file], text }).then(() => made(st2.k, "share")).catch(() => {});
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-mk]");
    if (b && !b.disabled) { const k = { kind: "k", scope: "s", size: "z", group: "g", range: "r", gran: "i", theme: "t" }[b.dataset.mk]; if (st2[k] === b.dataset.v) return; st2[k] = b.dataset.v; choose(); if (k === "k") $("mk-q-n").textContent = "";
      if (k === "k" && st2.k === "said") { const on = st2.c.filter((id) => mkCan("said", id)); st2.no = st2.c.length && !on.length ? st2.c[0] : ""; st2.c = (on.length ? on : [mkSaid1()].filter(Boolean)).slice(0, 1); }
      /* Stage change keeps the chain already chosen when it has a change to show; else it says why it shows another (12-10 audit) */
      if (k === "k" && st2.k === "flash" && st2.c.length === 1) { const f = mkFresh().find((x) => x.id === st2.c[0]); if (f) st2.e = f.slug; flFrom = f ? "" : st2.c[0]; }
      if (k === "k") { if (mkPicks(st2.k)) st2.s = "pick"; else if (st2.k !== "overview") st2.s = "top20"; } /* a style with no choice of chains keeps none: the address does not hold it, so Forward would not bring it back */
      if (k === "k" && st2.k === "overview" && !st2.c.length) st2.s = "top20";
      if (mkPicks(st2.k) && st2.c.length < MK.min[st2.k]) st2.c = [...new Set([...st2.c, ...top20().map((c) => c.id)])].slice(0, MK.max[st2.k] === 1 ? 1 : 3);
      st2.c = st2.c.slice(0, MK.max[st2.k] || 40); draw(); return; }
    const rm = e.target.closest("#mk-on [data-rm]");
    if (rm) { st2.c = st2.c.filter((x) => x !== rm.dataset.rm); choose(); draw(); return; }
  });
  $("mk-num").addEventListener("change", (e) => { st2.n = e.target.value; choose(); draw(); });
  if ($("mk-fl")) $("mk-fl").addEventListener("change", (e) => { st2.e = e.target.value; flFrom = ""; choose(); draw(); });
  /* a designer: the name or any spelling the designers page searches (accents optional, 丁金泰 or Ding); else the one
     person whose name has every word typed */
  $("mk-dz").addEventListener("change", (e) => { const v = nameKey(e.target.value); if (!v) return;
    const ws = v.split(" "), all = mkDz().map((d) => [d, [d[0], ...(d[5] || [])].map(nameKey)]);
    const hit = all.filter(([, ks]) => ks.includes(v)), part = all.filter(([, ks]) => ks.some((k) => ws.every((w) => k.split(" ").some((t) => t.startsWith(w)))));
    const d = (hit.length === 1 ? hit : part.length === 1 ? part : [])[0];
    if (d) { st2.p = d[0][2]; e.target.value = ""; choose(); draw(); } else $("mk-dz-n").textContent = L("mk_dz_none"); });
  /* C17: the empty image says where to pick the chains, and takes the reader there (on a phone it is below the image and the text) */
  $("mk-none-go").addEventListener("click", () => { $("mk-scope").scrollIntoView({ block: "start", behavior: reduced() ? "auto" : "smooth" }); const q = $("mk-q"); if (q && q.offsetParent) q.focus({ preventScroll: true }); });
  enterCommits($("mk-q")); enterCommits($("mk-dz"));
  $("mk-q").addEventListener("input", () => { $("mk-q-n").textContent = ""; });
  $("mk-q").addEventListener("change", (e) => { const t = e.target.value.trim(), c = chainNamed(t), say = $("mk-q-n"); say.textContent = t && !c ? pickSay(t) : c && !mkCan(st2.k, c.id) ? L("mk_said_no")(name(c), "") : ""; if (!c || !mkCan(st2.k, c.id)) return;
    e.target.value = ""; if (c && !st2.c.includes(c.id)) { st2.c = (MK.max[st2.k] === 1 ? [c.id] : [...st2.c, c.id]).slice(0, MK.max[st2.k] || 40); choose(); draw(); } });
  let byT = 0; $("mk-by").addEventListener("input", (e) => { clearTimeout(byT); byT = setTimeout(() => { st2.by = e.target.value.replace(/https?:\/\/\S+|[\r\n<>]/g, "").slice(0, 32); step = true; draw(); }, 350); });
  /* a browser that will not download or copy (an app's own browser, as inside X or Telegram, or a copy that was refused): the finished picture is shown as an image, which a long press can save */
  const IN_APP = inApp();
  let holdURL = "";
  const hold = () => { if (!blob) return; if (holdURL) URL.revokeObjectURL(holdURL); holdURL = URL.createObjectURL(blob); $("mk-hold-i").src = holdURL; $("mk-hold").hidden = false; };
  $("mk-dl").addEventListener("click", (e) => { if (!blob) return; const b = blob, fn = `${mkFile()}.png`; savePic(e.currentTarget, b, fn, () => Promise.resolve(b), () => blobDown($("mk-dl"), b, fn)); if (IN_APP) hold(); made(st2.k, "download"); });
  $("mk-copy").addEventListener("click", (e) => { if (!blob) return; const b = e.currentTarget; navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]).then(() => { b.textContent = L("mk_copied"); setTimeout(() => { b.textContent = L("mk_copy"); }, 1600); made(st2.k, "image"); }).catch(() => { b.textContent = L("mk_copy_no"); hold(); setTimeout(() => { b.textContent = L("mk_copy"); }, 4000); }); });
  $("mk-copy-t").addEventListener("click", (e) => { TIP.copy(e.currentTarget, $("mk-text").value, L("copied"), $("mk-text")); made(st2.k, "text"); });
  $("mk-x").addEventListener("click", () => made(st2.k, "x"));
  $("mk-tg").addEventListener("click", () => made(st2.k, "tg"));
  /* scripts/og_cards.py opens /make/?render=1 and calls PQCards.png(job) for every link-preview card and ready image */
  if (/[?&]render=1\b/.test(location.search)) { const s = document.createElement("script"); s.src = (document.querySelector('script[src*="assets/app.js"]') || {}).src.replace("app.js", "cards.js"); s.onload = () => { document.documentElement.setAttribute("data-cards", "ready"); }; document.body.appendChild(s); return; }
  draw();
}

/* ---------- 0.7.16: search from anywhere ----------
   Cmd+K (Ctrl+K) on every page, and the header's "Check a coin" button, open one small dialog over PQSearch.find (search.js), the
   matcher every other box uses: chains by name, ticker, alias and pinyin, and the site's main pages (their names and a few words
   readers type for them go through the same matcher, as pages shaped like chains). Pages that carry every chain (the home page, the
   maker, compare) search D.chains; the others fetch assets/find.json, the index the 404 page also carries, at the first sign of
   interest (Ctrl or Cmd pressed, the button hovered or touched) or when the dialog opens. Arrow keys, Enter and Esc; focus goes in,
   stays in and returns to where it was; the page behind is inert; a screen reader hears the number of results; Back closes it
   (OVL); a phone gets it as a sheet at the top of the screen with the keyboard up. It does not open over another dialog */
const FD = { list: null, ask: null, bad: 0, pages: null, el: null, from: null, open: false, act: -1, rows: [], key: 0 };
/* 0.7.56: a page that got a new name is still found by its old one */
const fdWords = { topics: "专题 话题 questions answers", data: "api json csv download openapi llms badge badges embed widget license 下载 接口 徽章 嵌入 许可", make: "progress board 进度榜 image share card picture png 图 分享 做图", fix: "misplaced missing report error correction mistake 报错 纠错", method: "stages methodology rules how 方法 阶段", changes: "changes updates news latest changelog 更新 动态 变更", official: "nist government deadline 政府 期限 美国", designers: "dilithium falcon sphincs standard 设计者 签名", attention: "x posts twitter 关注度", milestones: "timeline mainnet 时间线 主网", compare: "versus vs 对比", about: "contact who email 联系 关于", questions: "faq glossary terms help 常见问题 术语 问答", listing: "submit add new project listed 收录 提交", "edge-cases": "hard edge cases borderline special exceptions notes 难判 边界案例 边界 特殊情况 特例", disclaimer: "advice legal 免责" };
/* the pages: the menu's own, in its order, then the two tools; each is an object shaped like a chain, for PQSearch.find */
function fdPages() {
  if (FD.pages) return FD.pages;
  const ex = D.extra || {};
  const items = [["", L("nav_overview")], ["#chains", L("ng_chains")], ex.milestones && ["milestones/", L("ng_timeline")], ex.attention && ["attention/", L("nav_att_s")], D.has_changes && ["changes/", L("nav_changes")], ["x/", L("nav_x")],
    ex.designers && ["designers/", L("nav_designers")], ["method/", L("nav_method")], ["data/", L("ng_data")], ex.official && ["official/", L("nav_official")], ["about/", L("nav_about")], ["disclaimer/", L("nav_disc")], ["compare/", L("cmp_title")], ["make/", L("mk_title")], ["fix/", L("fx_title")],
    ...((ex.pages || []).map((x) => [x.slug + "/", x.nav]))].filter(Boolean);
  FD.pages = items.map(([p, label]) => { const slug = p.replace(/[#/]/g, "") || "home"; return { id: "pg-" + slug, name: label, zh_name: "", ticker: "", aliases: String(fdWords[slug] || "").split(" ").filter(Boolean), pinyin: [], rank: null, stage: 0, url: p.startsWith("#") ? href("") + p : href(p), label }; });
  return FD.pages;
}
const fdIndexURL = () => { const s = document.querySelector('script[src*="assets/app.js"]'); return s ? s.src.replace("app.js", "find.json") : D.base + "assets/find.json"; };
/* the chains: all of them already in the page, or the index file (once) */
function fdChains() {
  if (FD.list && !FD.bad) return Promise.resolve(FD.list);
  /* the chains in the page are the listed ones; a page that carries the watchlist too (with its stage and the watch mark) searches both */
  if ((D.chains || []).length >= D.chain_count && (D.chains[0] || {}).pinyin) return Promise.resolve((FD.list = D.chains.concat((D.watch || []).map((w) => ({ ...w, watch: true })))));
  /* a failed ask (no connection) leaves an empty list so the box still answers with the pages, and is asked again the next time the box opens or draws (FD.bad), never kept for the life of the page */
  if (!FD.ask) FD.ask = fetch(fdIndexURL()).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((j) => { FD.list = j; FD.bad = false; return j; }).catch(() => { FD.ask = null; FD.bad = Date.now(); FD.list = []; return []; });
  return FD.ask;
}
/* ---------- 0.7.60: one search over the updates (news.js): the box on Updates, the box on Attention (posts only, with the coin's week) and the header's dialog ----------
   assets/news.json is asked for when the box is touched or the address carries ?q=; a failed ask is asked again with the next letter */
const NW = { idx: null, xc: {}, ask: null, bad: false };
function nwLoad() {
  if (NW.idx) return Promise.resolve();
  if (!NW.ask) NW.ask = Promise.all([fetch(fdIndexURL().replace("find.json", "news.json")).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }), fdChains()]).then(([j]) => {
    NW.idx = j.n.map((e) => ({ ...e, c: [].concat(e.i), s: PQNews.fold([e.en, e.zh, e.w, e.s].filter(Boolean).join(" | ")) })); NW.xc = j.x; NW.bad = false;
    const st = {}; Object.entries(j.s || {}).forEach(([k, v]) => { st[k] = { ...v, t: v[lang] || v.en }; }); D.steps = { ...st, ...D.steps }; }).catch(() => { NW.ask = null; NW.bad = true; });
  return NW.ask;
}
/* an entry as the stream's card takes it (its address stays with the card in the stream: an id is on a page once) */
const nwE = (e) => ({ ...(e.c.length > 1 ? { ids: e.c } : { id: e.c[0] }), d: e.d, x: e.x, role: e.r, who: e.w, rel: e.l && (e.l[lang] || e.l.en), t: lang === "zh" ? e.zh : e.en, url: e.u, k0: e.k });
const nwMv = (k) => (NW.mv = NW.mv || mvMap(NW.idx.map((e) => ({ ...nwE(e), k: e.k })))).get(k);
/* v: "x" the posts, "p" the progress, "s" what moved a stage */
const nwSet = (v) => !v ? NW.idx : ((NW.by = NW.by || {})[v] = NW.by[v] || NW.idx.filter((e) => (v === "x" ? e.x : v === "p" ? !e.x : nwMv(e.k))));
const nwFind = (q, v, open) => PQNews.find(nwSet(v), q, { lang, open, chains: FD.list || [] });
const nwAt = (e) => e.k ? `${href(`changes/${e.d.slice(0, 7)}/`)}#u-${e.k}` : `${chainURL(e.c[0])}#d-prog`;
const NW_N = 20;
const nwRow = (e) => { const c = (FD.list || []).find((x) => x.id === e.c[0]); return `<li class="nw-i"><p class="nw-h">${c ? `<a href="${chainURL(c.id)}">${chainIcon(c, 20)}<b>${esc(name(c))}</b></a>` : ""}${e.c.length > 1 ? `<span>+${e.c.length - 1}</span>` : ""}<time datetime="${esc(e.d)}">${esc(fmtDate(e.d))}</time>${e.x ? `<span class="nw-w">${ICON_X}<span class="vh">X</span> ${esc(e.w)}</span>` : ""}</p><p class="nw-t">${esc(lang === "zh" ? e.zh : e.en)} <a href="${esc(e.u)}" target="_blank" rel="noopener">${esc(L(e.x ? "xt_post" : "source"))}\u00a0↗</a></p></li>`; };
const nwList = (es) => { const n = es.length - NW_N; return `<ul class="nw-l">${es.map((e, i) => (i < NW_N ? nwRow(e) : nwRow(e).replace("<li ", "<li hidden "))).join("")}</ul>${n > 0 ? `<button type="button" class="link-btn" data-nw-more>${esc(L("nw_more")(Math.min(n, NW_N)))}</button>` : ""}`; };
/* 0.7.67: on Updates what is found looks as it does without a search: the same cards under the same days, the full width */
const nwDays = (es, lim) => { const L1 = es.slice(0, lim).map(nwE), n = es.length - lim; return [...new Set(L1.map((e) => e.d))].map((d) => { const D1 = L1.filter((e) => e.d === d);
  return `<section class="upd-day"><h3 class="upd-d"><time datetime="${esc(d)}">${esc(dayHead(d))}</time></h3><ol class="upds">${D1.map((e, i) => updCard(e, { ...updSt(D1, i), again: again(D1, i), mv: !e.x && nwMv(e.k0) })).join("")}</ol></section>`; }).join("") + (n > 0 ? `<button type="button" class="btn st-more" data-nw-days="${lim + NW_N}">${esc(L("nw_more")(Math.min(n, NW_N)))}</button>` : ""); };
const nwCards = (es) => { NW.es.push(es); return `<div class="stream all" data-nw-es="${NW.es.length - 1}">${nwDays(es, NW_N)}</div>`; };
/* 0.7.64: what the search read, as tags that come off one by one; what there is or is not, first; what stands in the way and what is left without it. Nothing else is
   listed under "none": five entries of other chains under a small "nothing found" read as the answer */
const nwDay = (w) => { const k = w.k; if (!k) return w.raw; const zh = lang === "zh", M = (m) => new Date(Date.UTC(2026, m - 1, 1)).toLocaleString("en", { month: "long", timeZone: "UTC" }), p = (n) => String(n).padStart(2, "0");
  return k.d ? (k.y ? fmtDate(`${k.y}-${p(k.m)}-${p(k.d)}`) : zh ? `${k.m} 月 ${k.d} 日` : `${k.d} ${M(k.m).slice(0, 3)}`) : k.m ? (zh ? `${k.y ? `${k.y} 年 ` : ""}${k.m} 月` : `${M(k.m)}${k.y ? ` ${k.y}` : ""}`) : zh ? `${k.y} 年` : String(k.y); };
function nwHTML(q, posts, open, v) {
  NW.es = []; const list1 = posts ? nwList : nwCards;
  const r = nwFind(q, posts ? "x" : v, open), q0 = cut40(q), sec = (h, es) => (es && es.length ? `<h2 class="nw-s">${esc(h)}</h2>${list1(es)}` : ""), zh = lang === "zh";
  const c1 = r.coins.length === 1 ? r.coins[0] : null, all = r.lit.length + r.near.length + (r.also || []).length;
  const cs = [...r.coins.map((c) => ({ k: "coins", t: name(c), w: name(c), c })), ...(r.wh ? [{ k: "when", t: nwDay(r.wh), w: r.wh.raw }] : []), ...(r.asked || []).map((w) => ({ k: "terms", t: w, w }))];
  const without = (f) => cs.filter((x) => !f(x)).map((x) => x.w).join(" "), what = cs.map((x) => x.t).join(" · "), btn = (to, t) => `<button type="button" class="btn" data-nw-q="${esc(to)}">${esc(t)}</button>`;
  let h = r.fix.map(([a, b]) => `<p class="note-small">${esc(L("nw_fix")(a, b))}</p>`).join("");
  if (cs.length > 1 || r.wh) h += `<div class="nw-tags" role="group" aria-label="${esc(L("nw_cond"))}">${cs.map((x, i) => `<button type="button" class="nw-tag" data-nw-q="${esc(without((y) => y === cs[i]))}" aria-label="${esc(L("nw_rm")(x.t))}">${x.c ? chainIcon(x.c, 20) : ""}<span>${esc(x.t)}</span><span class="nw-x" aria-hidden="true">×</span></button>`).join("")}${c1 ? `<a href="${chainURL(c1.id)}">${esc(L("nw_go")(name(c1)))}\u00a0→</a>` : ""}</div>`;
  else if (c1) h += `<p class="nw-c"><a href="${chainURL(c1.id)}">${chainIcon(c1, 24)}<b>${esc(name(c1))}</b></a> ${badge(c1.stage)} <a href="${chainURL(c1.id)}">${esc(L("nw_page"))}\u00a0→</a></p>`;
  /* "none": in one line what is not there, the nearest day there is one, and a button for each condition that alone is in the way */
  const none = () => { const w = r.wh && r.wh.k, d = (r.drop || []).find((x) => x.what === "when"), p = w && w.y ? `${w.y}${w.m ? `-${String(w.m).padStart(2, "0")}` : ""}` : "", day = d && p ? (p < d.first.slice(0, p.length) ? L("nw_first")(fmtDate(d.first)) : p > d.last.slice(0, p.length) ? L("nw_last")(fmtDate(d.last)) : "") : "";
    const rest = v ? nwFind(q, "", open) : null, more = rest && !rest.none ? `<button type="button" class="btn" data-nw-all>${esc(L("nw_all")(N0(rest.lit.length + rest.near.length + (rest.also || []).length)))}</button>` : "";
    const go = more + (r.drop || []).map((x) => (x.what === "rest" ? btn(without((y) => y.k !== "coins"), L("nw_rest")(name(r.coins[0]), N0(x.n))) : btn(without((y) => y.k === x.what), L("nw_drop")(cs.filter((y) => y.k === x.what).map((y) => y.t).join(zh ? "、" : ", "), N0(x.n))))).join("");
    return `<div class="nw-no" role="note"><b>${esc(cs.some((x) => x.k !== "terms") ? L("nw_zero")(what, posts) : L("nw_no")(q0))}</b>${day ? `<span>${esc(day)}</span>` : posts && c1 && cs.length === 1 ? `<span>${esc(L("nw_nopost"))}</span>` : ""}${c1 ? "" : dymHTML(suggest(q, FD.list))}<div class="nw-go">${go}${posts && c1 && cs.length > 1 && NW.xc[c1.id] ? btn(name(c1), L("nw_only")(name(c1))) : go ? "" : btn("", L(posts ? "nw_clear" : "nw_newest"))}</div></div>`; };
  const list = r.none ? none() : (r.lit.length ? `<h2 class="nw-s${!posts && r.lit.length <= NW_N && all === r.lit.length ? " nw-one" : ""}">${esc(cs.length ? what : q0)} · ${esc(L("nw_n")(N0(r.lit.length)))}</h2>${list1(r.lit)}` : "") + sec(L("nw_near")(r.via.slice(0, 3).join(zh ? "」「" : "”, “")), r.near) + sec(L("nw_also")(r.coins.map(name).join(zh ? "、" : ", ")), r.also);
  if (!posts) return { h: h + list, n: r.none ? 0 : all };
  /* Attention: two different things, each in its own frame: how many people talk (counted by name), and what the project's own people said (read one by one) */
  const said = `<section class="nw-b"><h2 class="nw-bh">${esc(L("nw_team"))}</h2>${list}</section>`, talk = c1 && cs.length === 1 && NW.xc[c1.id] /* a month or a topic narrows the posts, not the count: its number stood there as if it were the answer (0.7.64) */ ? `<div class="nw-b">${communityBlock({ ...c1, xc: NW.xc[c1.id] }, true)}</div>` : "";
  return { h: h + talk + said, n: r.none ? 0 : all };
}
/* mid: what stands between the box and its results (the row of views on Updates, which narrows them too) */
const nwBox = (ph, t, mid) => `<form class="nwf" id="nw" role="search" onsubmit="return false"><span class="search">${ICON_SEARCH}<input id="nw-q" name="q" type="search" enterkeyhint="search" aria-label="${esc(L(t))}" placeholder="${esc(L(ph))}" ${RAW}></span></form>${mid || ""}<div id="nw-r" class="nw-r${mid ? " nw-up" : ""}" hidden></div><p class="vh" id="nw-s" role="status" aria-live="polite"></p>`;
function initUpd(posts) {
  const f = document.getElementById("nw"), inp = document.getElementById("nw-q"), box = document.getElementById("nw-r"), st = document.getElementById("nw-s"); if (!f) return; const page = f.closest(".page"); let t = 0, open = false; /* open: the last word may still be half typed */
  const addr = () => new URLSearchParams(location.search).get("q") || "";
  const draw = () => { const v = inp.value.trim(), q = /^[\x20-\x7e]$/.test(v) ? "" : v; /* one letter is a word being typed, and "not found" was no answer to it (0.7.64) */ page.classList.toggle("nw-on", !!q && !!(NW.idx || NW.bad)); box.hidden = !q; /* until the updates are here the page keeps its list: it went blank for the first second (0.7.63) */ if (!q) { setHTML(box, ""); st.textContent = ""; return; }
    if (!NW.idx) { setHTML(box, `<p class="note-small">${esc(L(NW.bad ? "nw_fail" : "nw_wait"))}</p>`); nwLoad().then(() => { if (inp.value.trim()) { if (NW.idx) draw(); else page.classList.add("nw-on"), setHTML(box, `<p class="note-small">${esc(L("nw_fail"))}</p>`); } }); return; }
    const r = nwHTML(q, posts, open, page.dataset.v); setHTML(box, r.h); st.textContent = r.n ? L("nw_n")(N0(r.n)) : L("nw_no")(q); };
  const write = () => { const q = inp.value.trim().slice(0, 80), u = new URLSearchParams(location.search); if (q) u.set("q", q); else u.delete("q"); const s = u.toString(); setURL(location.pathname + (s ? "?" + s : "") + (posts ? (q ? "" : HASH()) : page.dataset.v === "x" && q ? "#posts" : HASH())); };
  /* another view of what was found */
  if (!posts) { page.addEventListener("pq-view", () => { if (inp.value.trim()) draw(); });
    box.addEventListener("click", (e) => { const b = e.target.closest("[data-nw-days]"); if (e.target.closest("[data-nw-all]")) page.querySelector('.upd-tabs a[data-v=""]').click(); if (b) { const w = b.parentElement; setHTML(w, nwDays(NW.es[+w.dataset.nwEs], +b.dataset.nwDays)); } }); }
  inp.addEventListener("input", (e) => { clearTimeout(t); t = setTimeout(() => { open = true; draw(); write(); }, 80); });
  f.addEventListener("submit", (e) => { e.preventDefault(); clearTimeout(t); open = false; draw(); write(); inp.blur(); });
  ["pointerdown", "focus"].forEach((k) => inp.addEventListener(k, () => nwLoad(), { once: true, passive: true }));
  /* a tag taken off, or a way out of "none": the box says what is searched now; a phone's keyboard stays down */
  box.addEventListener("click", (e) => { const b = e.target.closest("[data-nw-q]"); if (!b) return; inp.value = b.dataset.nwQ; clearTimeout(t); open = false; draw(); write(); if (matchMedia("(hover:hover)").matches || !inp.value) inp.focus({ preventScroll: true }); else { box.tabIndex = -1; box.focus({ preventScroll: true }); } f.scrollIntoView({ block: "nearest" }); });
  box.addEventListener("click", (e) => { const b = e.target.closest("[data-nw-more]"); if (!b) return; const hid = [...b.previousElementSibling.querySelectorAll("li[hidden]")]; hid.slice(0, NW_N).forEach((x) => { x.hidden = false; }); const n = hid.length - NW_N; if (n > 0) b.textContent = L("nw_more")(Math.min(n, NW_N)); else b.remove(); });
  const sync = () => { const q = addr(); if (q !== inp.value.trim()) { inp.value = q; open = false; draw(); } };
  addEventListener("popstate", sync); if (!inp.value) sync(); /* letters typed before this script came stay: the box was filled from an address that had none (0.7.64) */
}
const fdHay = (c) => c.h != null ? c.h : hayText(c);
/* what the dialog lists for a text: {chains: [chain], pages: [page], more, none, dym} */
function fdFind(q) {
  const chains = FD.list || [], n = norm(q);
  if (!n) return { chains: chains.filter((c) => c.rank != null).sort((a, b) => a.rank - b.rank).slice(0, 5), pages: fdPages().slice(0, 8), go: null, none: false, dym: false };
  const r0 = PQSearch.find(chains, q, { lang, hay: fdHay, tokens: LEFT[0] }), named = r0.hits.filter((h) => h.tier < 6);
  const r = r0.exact > 0 && named.length ? Object.assign({}, r0, { hits: named }) : r0;
  const pr = PQSearch.find(fdPages(), q, { lang }), guess = onlyGuess(r0) && !pr.exact && pr.hits.every((h) => h.tier >= 5) && !PQ_WORDS.test(q) && !isAddr(q);
  const pages = guess || (r0.token && !pr.exact) ? [] : pr.hits.filter((h) => h.tier < 6).map((h) => h.c).slice(0, 4); /* a page that is itself a guess is no answer to a coin's name */
  /* C12: a word that only turns up in chains' algorithm text (数据, 抗量子, changes) lists no coins when a page answers it or it is
     the subject of the whole site; a page that matches comes before chains that only half match */
  const loose = pages.length > 0 || PQ_WORDS.test(q), cs = (loose ? named.filter((h) => h.tier < 5) : r.hits).map((h) => h.c); /* and no "did you mean" coin */
  const pagesFirst = pages.length > 0 && !(r0.exact > 0) && (pr.exact > 0 || !named.length || named[0].tier >= 3);
  return { chains: cs.slice(0, 7), pages, pagesFirst, go: pagesFirst ? null : r.go, more: cs.length > 7 ? cs.length : 0, none: !cs.length && !pages.length, dym: !loose && !r.exact && !r.go && r.hits.length > 0 && r.hits[0].tier === 5, guess, token: r0.token, q };
}
const fdRow = (i, c, nav) => nav ? `<li id="fd-o${i}" role="option" aria-selected="false" data-url="${esc(c.url)}"><svg class="fd-pg" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 2.5h7l3 3v8H3z M10 2.5v3h3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg><span class="cn">${esc(c.label)}</span><span class="ln">${esc(L("fd_page"))}</span></li>`
  : `<li id="fd-o${i}" role="option" aria-selected="false" data-url="${esc(chainURL(c.id))}">${chainIcon(c)}<span class="cn">${esc(name(c))}</span><span class="mono ct">${esc(c.ticker)}</span>${lineTag(c)}${watching(c) ? `<span class="fd-w">${esc(L("fd_watch"))}</span>` : ""}<b class="gs s${c.stage}" aria-label="${esc(stageTitle(c.stage))}">${c.stage}</b></li>`;
function fdDraw() {
  const ul = document.getElementById("fd-l"), inp = document.getElementById("fd-q"), st = document.getElementById("fd-s");
  if (!FD.list) { setHTML(ul, `<li class="cl-h" role="presentation">${esc(L("fd_wait"))}</li>`); FD.rows = []; return; }
  if (FD.bad && Date.now() - FD.bad > 3000 && !FD.ask) fdChains().then(() => { if (FD.open && !FD.bad) fdDraw(); }); /* back online: the index is asked for again (not on every key) */
  const q = inp.value, r = fdFind(q), rows = [];
  let h = "";
  const head = (t) => `<li class="cl-h" role="presentation">${esc(t)}</li>`;
  /* 0.7.60: and the updates that have the words: three, then all of them on their page */
  const nq = norm(q).length > 1 && !r.token && !isAddr(q); if (nq && !NW.idx && !NW.bad) nwLoad().then(() => { if (FD.open && NW.idx) fdDraw(); });
  const nr = nq && NW.idx ? nwFind(q) : null, ns = nr && !nr.none ? nr.lit.concat(nr.near, nr.also || []) : [];
  if (r.none && !ns.length) { setHTML(ul, `<li class="cl-none" role="presentation">${notFound(q, dymHTML(suggest(q, FD.list)))}</li>`); st.textContent = L("fd_none"); FD.rows = []; FD.act = -1; inp.removeAttribute("aria-activedescendant"); return; }
  const pgs = () => { if (r.pages.length) { h += head(L("fd_pages")); r.pages.forEach((p) => { h += fdRow(rows.length, p, true); rows.push(p.url); }); } };
  if (r.pagesFirst) pgs();
  if (r.token) h += leftRow(r.token); else if (r.guess && !ns.length) h += unlisted(q);
  if (r.chains.length) { h += head(!norm(q) ? L("fd_big") : r.dym ? L("dym").replace(/[:：]\s*$/, "") : L("fd_chains")); r.chains.forEach((c) => { h += fdRow(rows.length, c, false); rows.push(chainURL(c.id)); }); }
  if (r.more) { const all = href("") + "#chains?q=" + encodeURIComponent(q.trim().slice(0, 80)); h += `<li id="fd-o${rows.length}" role="option" aria-selected="false" class="cl-all" data-url="${esc(all)}">${esc(L("cl_all")(r.more))} <span aria-hidden="true">→</span></li>`; rows.push(all); }
  if (!r.pagesFirst) pgs();
  if (ns.length) { h += head(L("nw_h")); ns.slice(0, 3).forEach((e) => { const c = FD.list.find((x) => x.id === e.c[0]); h += `<li id="fd-o${rows.length}" role="option" aria-selected="false" class="fd-nw" data-url="${esc(nwAt(e))}">${c ? chainIcon(c) : ""}<span class="fd-nt">${esc(lang === "zh" ? e.zh : e.en)}</span><time class="mono">${esc(fmtDate(e.d))}</time></li>`; rows.push(nwAt(e)); });
    const u = href("changes/") + "?q=" + encodeURIComponent(q.trim().slice(0, 80)); h += `<li id="fd-o${rows.length}" role="option" aria-selected="false" class="cl-all" data-url="${esc(u)}">${esc(L("nw_all")(N0(ns.length)))} <span aria-hidden="true">→</span></li>`; rows.push(u); }
  setHTML(ul, h); FD.rows = rows; FD.go = r.go && norm(q) ? chainURL(r.go.id) : null;
  fdMark(FD.go || r.pagesFirst ? 0 : -1);
  st.textContent = L("fd_n")(rows.length);
}
function fdMark(i) {
  const inp = document.getElementById("fd-q"); FD.act = i;
  document.querySelectorAll("#fd-l [role=option]").forEach((li, k) => li.setAttribute("aria-selected", String(k === i)));
  if (i >= 0) { inp.setAttribute("aria-activedescendant", `fd-o${i}`); const li = document.getElementById(`fd-o${i}`); if (li && li.scrollIntoView) li.scrollIntoView({ block: "nearest" }); } else inp.removeAttribute("aria-activedescendant");
}
const fdGo = (u) => { if (!u) return; fdClose(false, () => { location.href = u; }); };
function fdBuild() {
  const d = document.createElement("div"); d.id = "fd"; d.hidden = true;
  setHTML(d, `<div class="fd-bg"></div><div class="fd-box" role="dialog" aria-modal="true" aria-labelledby="fd-t"><h2 class="vh" id="fd-t">${esc(L("fd_t"))}</h2>
    <div class="fd-f"><span class="search">${ICON_SEARCH}<input id="fd-q" type="search" role="combobox" aria-expanded="true" aria-controls="fd-l" aria-autocomplete="list" aria-label="${esc(L("fd_t"))}" enterkeyhint="search" placeholder="${esc(L("fd_ph"))}" ${RAW}></span><button type="button" class="btn fd-x">${esc(L("fd_close"))}</button></div>
    <ul class="check-l fd-l" id="fd-l" role="listbox" aria-label="${esc(L("fd_t"))}"></ul><p class="fd-k" aria-hidden="true">${esc(L("fd_keys"))}</p><p class="vh" id="fd-s" role="status" aria-live="polite"></p></div>`);
  document.body.appendChild(d);
  const inp = d.querySelector("#fd-q"), ul = d.querySelector("#fd-l");
  inp.addEventListener("input", () => fdDraw());
  inp.addEventListener("keydown", (e) => {
    const n = FD.rows.length;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (n) fdMark(e.key === "ArrowDown" ? (FD.act + 1) % n : (FD.act <= 0 ? n - 1 : FD.act - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); if (FD.act >= 0) fdGo(FD.rows[FD.act]); else if (FD.go) fdGo(FD.go); }
  });
  ul.addEventListener("mousedown", (e) => { if (e.target.closest("a")) return; e.preventDefault(); });
  ul.addEventListener("click", (e) => { const li = e.target.closest("li[data-url]"); if (li) fdGo(li.dataset.url); });
  ul.addEventListener("touchmove", () => { if (document.activeElement === inp) inp.blur(); }, { passive: true }); /* 0.7.43: the phone's keyboard goes away and more results show; a tap in the box brings it back, with what was typed */
  d.addEventListener("click", (e) => { if (e.target.classList.contains("fd-bg") || e.target.closest(".fd-x")) fdClose(true); });
  d.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); fdClose(true); return; }
    if (e.key !== "Tab") return;
    const f = [...d.querySelectorAll("input, button, a[href]")].filter((x) => x.offsetParent);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });
  /* the phone's keyboard takes the lower part of the screen: the sheet is as tall as what is left */
  if (window.visualViewport) { const fit = () => d.style.setProperty("--fd-h", window.visualViewport.height + "px"); window.visualViewport.addEventListener("resize", fit); fit(); }
  FD.el = d;
}
const fdBehind = () => document.querySelectorAll("header.top, main, footer.site");
/* another dialog is open: a sheet, the menu, a share panel, an open picker */
const fdBlocked = () => !!(OVL.cur || OVL.skip || PK.cur || document.querySelector('[role="dialog"]:not([hidden]):not(.fd-box), .citepop:not([hidden])'));
function fdOpen(text) {
  if (FD.open || PRE) return;
  if (fdBlocked()) { const dm = document.querySelector("details.menu"); if (OVL.cur && OVL.cur.id === "menu" && dm) { dm.open = false; OVL.end("menu"); } else return; }
  if (!FD.el) fdBuild();
  FD.open = true; FD.from = document.activeElement && document.activeElement !== document.body ? document.activeElement : document.getElementById("hd-check");
  FD.el.hidden = false; document.documentElement.classList.add("fd-open");
  fdBehind().forEach((e) => { e.inert = true; });
  const inp = document.getElementById("fd-q"); inp.value = text || "";
  OVL.open("find", () => fdClose(true));
  inp.focus({ preventScroll: true }); /* in the press that opened it: a phone raises its keyboard */
  requestAnimationFrame(() => FD.el.classList.add("on"));
  fdChains().then(() => { if (FD.open) fdDraw(); });
  fdDraw();
}
function fdClose(refocus, then) {
  if (!FD.open) { if (then) then(); return; }
  FD.open = false; FD.el.classList.remove("on"); FD.el.hidden = true; document.documentElement.classList.remove("fd-open");
  fdBehind().forEach((e) => { e.inert = false; });
  const to = FD.from; FD.from = null;
  if (refocus && to && to.isConnected) to.focus({ preventScroll: true });
  OVL.end("find", then);
}
function initFind() {
  const rt = document.documentElement; rt.setAttribute("data-k", /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "m" : "p"); rt.classList.add("fk"); /* the header's icon and key hint (style.css .gh::before and ::after) */
  const hb = document.getElementById("hd-check"); if (hb) { hb.setAttribute("aria-keyshortcuts", "Control+K Meta+K"); }
  const btn = document.getElementById("hd-check");
  const warm = () => { fdChains(); };
  if (btn) {
    btn.addEventListener("click", (e) => { if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); fdOpen(); });
    ["pointerenter", "touchstart", "focus"].forEach((k) => btn.addEventListener(k, warm, { once: true, passive: true }));
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Control" || e.key === "Meta") { warm(); return; }
    if ((e.key !== "k" && e.key !== "K") || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
    if (FD.open) { e.preventDefault(); const i = document.getElementById("fd-q"); i.focus(); i.select(); return; }
    if (fdBlocked()) return;
    e.preventDefault(); fdOpen();
  });
}

/* ---------- start ---------- */
({ views: () => { OUT.views = viewIndex(); }, view: renderView, compare: renderCompare, make: renderMake, fix: renderFix, home: renderHome, chain: renderChain, changes: renderChanges, x: renderX, method: renderMethod, data: renderData, about: renderAbout, disclaimer: renderDisclaimer, prose: renderProse, attention: renderAttention, designers: renderDesigners, designer: renderDesigner, milestones: renderMilestones, official: renderOfficial, archive: renderArchive, verify: renderVerify })[D.page]();
/* what the share image of the page says, for its alternative text (og:image:alt) */
if (PRE && D.sf) { const o = PQSay.of(D.sf), who = (o.who && (D.chains || []).find((c) => c.id === o.who)); OUT.alt = [o.big || (who && name(who)), PQSay.plain(o.h)].filter(Boolean).join(CO()) + (o.sub && !Array.isArray(o.sub) ? (lang === "zh" ? "。" : ". ") + PQSay.plain(o.sub) : ""); if (lang === "zh") OUT.alt = OUT.alt.replace(/ ?\(([^()]*)\) ?/g, "（$1）"); }
if (PRE) globalThis.OUT = OUT;
else if ((D.page === "home" || D.page === "milestones") && /[?&]shot=1\b/.test(location.search)) buildShots();
else { glossify(document.getElementById("app")); initFeel(); initMovingPress(); initCite(); initShare(); picWatch(document); initMotion(); initFit(); initXc(); initFind(); PLACE.ready(PLACE.pending); if (PLACE.pending) PLACE.restore(PLACE.pending); arrivals(); }
if (!PRE) initErrors();
if (!PRE && D.doc && D.doc.tool && typeof initAddress === "function") initAddress();
if (!PRE) initDDSel();
if (!PRE)
/* page.html asks for this script after the first paint: text typed into a search box before it arrived is read now, as if
   just typed (every box is autocomplete="off", so the browser never refills one on Back), and the page says it is ready (data-app, which the browser tests wait for) */
if (!PRE) { document.querySelectorAll('input:not([type]), input[type="search"], input[type="text"]').forEach((i) => { if (i.value) i.dispatchEvent(new Event("input", { bubbles: true })); }); document.documentElement.classList.remove("q-wait"); document.documentElement.setAttribute("data-app", "ready");
  /* the last button pressed (or select changed) from the first line of the page on, kept by page.html: done now, once, unless it is over 8 s old
     or the reader has moved the page since. 0.7.45: the page's own jump to a section (#chains) is not the reader's, and a button drawn again is found
     by its words, so the first press counts there too; links are never held (they work without the script) */
  document.querySelectorAll(".pq-w").forEach((b) => b.classList.remove("pq-w")); /* 0.7.60: a button pressed before this script came looks pressed until now; day and night switched at once (page.html) */
  const c = EARLY; delete window.pqC; /* read at the first line of this file: a button this script itself pressed since (a list opened again on Back) is not the reader's */
  if (c && Date.now() - c[1] < 8000) { const el = c[0].isConnected ? c[0] : [...document.querySelectorAll(c[0].tagName)].find((x) => x.cloneNode(false).outerHTML === c[2]);
    if (el && c[3]) el.dispatchEvent(new Event("change", { bubbles: true })); else if (el && el instanceof SVGElement) { const d = (el.querySelector(".sigsz-dot") || el).getBoundingClientRect(), at = [d.left + d.width / 2, d.top + d.height / 2]; /* 0.7.67: a dot of the size chart is no button of the browser's, and was not kept; the chart reads where it was pressed */
      el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, clientX: at[0], clientY: at[1] })); }
    else if (el) el.click(); }
  /* the fonts, for the next page (font_css in scripts/build_site.py): fetched once this one has loaded, into the store the service worker answers from */
  const ff = document.getElementById("ff");
  if (ff && ff.media !== "all" && window.caches && !(navigator.connection && navigator.connection.saveData)) { const get = () => setTimeout(async () => { try {
    const box = await caches.open("pq-fonts"), us = [...ff.textContent.matchAll(/url\(([^)]+-latin\.[^)]+)\)/g)].map((m) => m[1]);
    await Promise.all(us.map(async (u) => { if (await box.match(u)) return; const r = await fetch(u, { priority: "low" }); if (!r.ok) throw r.status; await box.put(u, r); }));
    const sw = navigator.serviceWorker, done = () => localStorage.setItem("pq-ff", ff.dataset.h);
    if (sw && sw.controller) done(); else if (sw) sw.addEventListener("controllerchange", done, { once: true });
  } catch (e) { /* offline or no room: the system's letters again */ } }, 1500);
    if (document.readyState === "complete") get(); else addEventListener("load", get); } }
