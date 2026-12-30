// 0.7.60: what a press brings must be where the reader looks. buttons-answer.spec.js asks whether anything changed; three presses had passed it (30 December 2026: Raqcoin's
// folded signature sets, the dates of the official deadlines, mainnet or all on the size chart) because what changed was off the screen, on a page it did not open, or in a fold it skipped.
// Here: every chain page and every main page, each fold open, two controls of each kind (three on the main pages), on a computer and on a phone. If words appear that were not on the page
// before, at least one of them is on the screen. Words are read as text nodes: a sentence with a link in it counts as much as one without.
const { test, expect } = require('./helpers');
const fs = require('fs'), path = require('path');

const CHAINS = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/chains.json'), 'utf8')).chains.map((c) => c.id);
const MAIN = ['', 'topics/', 'milestones/', 'changes/', 'designers/', 'attention/', 'x/', 'official/', 'questions/', 'method/', 'data/', 'listing/', 'make/', 'about/', 'edge-cases/', 'quantum-resistant-blockchains/',
  'ml-dsa/', 'ethereum-layer-2/', 'quantum-resistant-privacy-coins/', 'quantum-threat/', 'did-ai-break-bitcoin/', 'verify/', 'quantum-address-check/', 'compare/?c=bitcoin,ethereum'];
const SETS = [...MAIN.map((p) => [p]), ...Array.from({ length: Math.ceil(CHAINS.length / 6) }, (_, i) => CHAINS.slice(i * 6, i * 6 + 6).map((c) => `chains/${c}/`))];

// every word shown on the page, and whether it is on the screen, below the header; a word in a panel is another word than the same one on the page ("Telegram" is in the footer too)
const words = (early) => {
  const hd = document.querySelector('header.top'), top = hd ? hd.getBoundingClientRect().bottom : 0, w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), r = document.createRange(), out = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const t = n.data.trim(); if (t.length < 2 || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(n.parentElement.tagName)) continue;
    r.selectNodeContents(n); const b = r.getBoundingClientRect(); if (b.height < 5 || b.width < 2 || n.parentElement.closest('.sr, .vh')) continue;
    const over = n.parentElement.closest('header.top, #pop, dialog, [role=dialog], [popover]');
    out.push([over ? `panel: ${t}` : t, (over || b.bottom > top) && b.top < innerHeight - 8 && b.bottom > 0 && b.right > 0 && b.left < innerWidth ? 1 : 0]);
  }
  /* a picture is an answer too: the Share panel of /about/ showed its image and the platforms' marks, with every word of it just below the edge (30 December 2026) */
  for (const e of document.querySelectorAll('img')) {
    const b = e.getBoundingClientRect(); if (b.width < 120 || b.height < 60 || (!early && (!e.complete || !e.naturalWidth))) continue; // early: taken before the press, a lazy picture that has its place and is still loading was there already (0.7.62)
    out.push([`picture: ${e.getAttribute('src')}`, b.bottom > top && b.top < innerHeight - 60 && b.right > 0 && b.left < innerWidth ? 1 : 0]);
  }
  return out;
};
const tag = (max) => {
  const seen = {}, out = [];
  document.querySelectorAll('button, summary, [role=button], [role=tab], [role=switch]').forEach((e, i) => {
    const r = e.getBoundingClientRect(); if (!r.width || !r.height || e.disabled || e.closest('[hidden], [inert], [popover]:not(:popover-open), #pop, footer')) return;
    const cls = String(e.className.baseVal === undefined ? e.className : '').split(/\s+/).filter((x) => !/^(on|act|cur|sel)/.test(x)).join('.');
    const k = [e.tagName, cls, Object.keys(e.dataset).join('+')].join('|'); seen[k] = (seen[k] || 0) + 1; if (seen[k] > max) return;
    e.dataset.e2eT = i; out.push({ i, k, t: (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40) });
  });
  return out;
};

for (const set of SETS) {
  test(`What a press brings is on the screen: /${set[0]}${set.length > 1 ? ` and ${set.length - 1} more` : ''}`, async ({ page, u, phone }) => {
    test.skip(!['en-desktop', 'zh-phone'].includes(test.info().project.name), 'one computer and one phone: where things stand does not depend on the engine');
    test.setTimeout(240000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const away = []; let n = 0;
    for (const p of set) {
      const open = async () => {
        await page.goto('about:blank'); await page.goto(u(p));
        await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
        await page.evaluate(() => { document.querySelectorAll('main details').forEach((d) => { if (!d.matches('.menu, .att-menu, .moref, .share')) d.open = true; }); });
        await page.waitForTimeout(80);
      };
      await open();
      for (const x of await page.evaluate(tag, set.length > 1 ? 2 : 3)) {
        const el = page.locator(`[data-e2e-t="${x.i}"]`);
        if (!(await el.count()) || !(await el.isVisible())) continue;
        await el.evaluate((e) => { if (!e.closest('header.top')) window.scrollBy({ top: e.getBoundingClientRect().top - innerHeight * 0.55, behavior: 'instant' }); });
        const url = page.url().split('#')[0], before = new Set((await page.evaluate(words, true)).map((w) => w[0]));
        try { await (phone ? el.tap({ timeout: 2000 }) : el.click({ timeout: 2000 })); } catch (e) { await page.keyboard.press('Escape'); continue; } // under an open panel: buttons-answer.spec.js presses each on a fresh page
        n++;
        const fresh = async () => (await page.evaluate(words)).filter((w) => !before.has(w[0]));
        await page.waitForTimeout(150);
        if (page.url().split('#')[0] !== url) { await open(); await page.evaluate(tag, set.length > 1 ? 2 : 3); continue; }
        let f = await fresh();
        for (let t = 0; t < 8 && f.length && !f.some((w) => w[1]); t++) { await page.waitForTimeout(150); f = await fresh(); }
        if (f.length && !f.some((w) => w[1])) away.push(`/${p} "${x.t}" (${x.k}): ${f.length} new, none on the screen, e.g. "${f[0][0].slice(0, 50)}"`);
        await page.keyboard.press('Escape');
      }
    }
    expect(n, 'controls pressed').toBeGreaterThan(0);
    expect(away, 'pressed, and what came is off the screen').toEqual([]);
  });
}
