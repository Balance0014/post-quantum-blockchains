// 0.7.56: no English word is cut in its middle at the end of a line ("Decemb|er 2026" in a table), on any kind of page, at six widths.
// 0.7.63: nor a day: "2026-12-" stood over "27" in all thirteen rows of a table, on a desktop; "29 Dec" over "2026" beside every step of an English chain page.
// A break after a slash, a hyphen or a space is fine; the letters of an address, of code and of text that only a screen reader gets are left out.
const { test, expect } = require('./helpers');
const fs = require('fs'), path = require('path');

const SITE = path.resolve(__dirname, process.env.SERVE_DIR || '../../_serve', 'post-quantum-blockchains');
const CHAINS = ['bitcoin', 'ethereum', 'quantumcoin', 'qorechain', 'dash', 'raqcoin', 'zcash', 'starknet', 'nostra', 'cardano', 'cellframe', 'aptos'].map((c) => `chains/${c}/`);
const WIDTHS = [1440, 1280, 1024, 820, 390, 320], PARTS = 4;
const pages = () => ['', ...fs.readdirSync(SITE).filter((d) => d !== 'zh' && d !== '_' && fs.existsSync(`${SITE}/${d}/index.html`)).map((d) => `${d}/`), 'changes/2026-12/', 'compare/bitcoin-vs-ethereum/', ...CHAINS];

const cut = () => {
  const out = [], w = document.createTreeWalker(document.querySelector('main') || document.body, NodeFilter.SHOW_TEXT);
  const unseen = (e) => { for (let a = e; a && a !== document.body; a = a.parentElement) { const s = getComputedStyle(a), b = a.getBoundingClientRect(); if (s.position === 'absolute' && (b.width <= 2 || b.height <= 2 || s.clipPath !== 'none' || (s.clip && s.clip !== 'auto'))) return true; } return false; };
  for (let t; (t = w.nextNode());) {
    const e = t.parentElement;
    if (!/[A-Za-z]{4}|\d{4}-\d\d-\d\d|^\s*\d{1,2} [A-Z][a-z]{2} \d{4}\s*$/.test(t.data) || !e || e.closest('script,style,code,pre,textarea,svg') || !e.checkVisibility({ contentVisibilityAuto: false, visibilityProperty: true })) continue;
    for (const m of t.data.matchAll(/[A-Za-z]{4,}|(?<![\w/-])\d{4}-\d\d-\d\d(?![\w/-])|^\s*\d{1,2} [A-Z][a-z]{2} \d{4}\s*$/g)) {
      const from = t.data.slice(0, m.index).search(/\S*$/), token = t.data.slice(from).match(/^\S*/)[0];
      if (/:\/\/|\.(?:io|com|org)\b/.test(token)) continue;
      const r = document.createRange(); r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length);
      const b = [...r.getClientRects()].filter((q) => q.width > 0);
      if (b.length > 1 && Math.abs(b[0].top - b[b.length - 1].top) > 4 && !unseen(e)) out.push(`${m[0]} in "${(e.closest('td,th,li,p,a,button,h1,h2,h3') || e).textContent.trim().slice(0, 40)}"`);
    }
  }
  return [...new Set(out)];
};

test.describe('English words stay whole', () => {
  for (let part = 0; part < PARTS; part++) {
    test(`At six widths, part ${part + 1} of ${PARTS}`, async ({ page, u }, info) => {
      test.skip(!/^(en|zh)-desktop$/.test(info.project.name), 'this test sets the six widths itself: once in each language');
      const list = pages().filter((_, i) => i % PARTS === part), bad = [];
      expect(list.length).toBeGreaterThan(8);
      for (const p of list) {
        if (!fs.existsSync(`${SITE}/${u(p)}index.html`)) continue; // a page made in one language
        await page.setViewportSize({ width: WIDTHS[0], height: 900 });
        await page.goto(u(p));
        await page.evaluate(() => { document.querySelectorAll('main details').forEach((d) => { d.open = true; }); return document.fonts.ready; }); // what a reader folds out is read as well
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 900 });
          await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
          for (const x of await page.evaluate(cut)) bad.push(`/${u(p)} at ${width}: ${x}`);
        }
      }
      expect(bad).toEqual([]);
    });
  }
});
