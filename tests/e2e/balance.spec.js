// Side-by-side balance (rule F13, 12-03), at 1440 on a desktop and 375 on a phone:
//  - cards that sit side by side in one row are within 1.5 times each other's height;
//  - a card's content fills at least 70% of its height (no card is mostly empty space);
//  - no text inside a card runs past the card's edge (the TRON line on the home cards did);
//  - no one container holds more than 20 pills (chips, tags, filter buttons): past that a list or a menu reads better.
const { test, expect } = require('./helpers');

const PAGES = ['', 'chains/bitcoin/', 'chains/ethereum/', 'chains/raqcoin/', 'milestones/', 'designers/', 'about/', 'data/', 'official/', 'attention/', 'method/', 'x/'];
const PILLS = '.chip, .tag, .ttag, .nptag, .fbtn, .hot-c, .toc a';

const scan = (PILLS) => {
  // sections off screen skip layout (content-visibility: auto) and report a placeholder height: lay them out first
  document.querySelectorAll('*').forEach((e) => { if (getComputedStyle(e).contentVisibility === 'auto') e.style.contentVisibility = 'visible'; });
  const vis = (e) => e.offsetParent && e.getBoundingClientRect().height > 0;
  const cards = [...document.querySelectorAll('main .card')].filter(vis).filter((c) => !c.closest('[hidden], details:not([open])') && !c.parentElement.closest('.card'));
  const out = [];
  // rows: cards with the same parent and the same top
  const rows = new Map();
  for (const c of cards) { const k = c.parentElement; if (!rows.has(k)) rows.set(k, []); rows.get(k).push(c); }
  for (const list of rows.values()) {
    const byTop = new Map();
    for (const c of list) { const t = Math.round(c.getBoundingClientRect().top); byTop.set(t, [...(byTop.get(t) || []), c]); }
    for (const row of byTop.values()) {
      if (row.length < 2) continue;
      const hs = row.map((c) => c.getBoundingClientRect().height), hi = Math.max(...hs), lo = Math.min(...hs);
      if (hi / lo > 1.5) out.push(`cards side by side differ in height ${Math.round(hi)} / ${Math.round(lo)}: ${row.map((c) => (c.querySelector('h2,h3,b')?.textContent || c.className).trim().slice(0, 30)).join(' | ')}`);
    }
  }
  for (const c of cards) {
    const r = c.getBoundingClientRect(), cs = getComputedStyle(c);
    const inner = r.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - parseFloat(cs.borderTopWidth) - parseFloat(cs.borderBottomWidth);
    const kids = [...c.children].filter((k) => vis(k) && getComputedStyle(k).position !== 'absolute');
    if (inner > 120 && kids.length) {
      const top = Math.min(...kids.map((k) => k.getBoundingClientRect().top)), bot = Math.max(...kids.map((k) => k.getBoundingClientRect().bottom));
      const used = (bot - top) / inner;
      if (used < 0.7) out.push(`card "${(c.querySelector('h2,h3,b')?.textContent || c.className).trim().slice(0, 30)}" is ${Math.round((1 - used) * 100)}% empty`);
    }
    for (const e of c.querySelectorAll('*')) {
      if (!vis(e) || e.closest('.share-pop, .amx-w, .scalebox, .scalebox6, svg, [class*="scroll"]')) continue;
      const er = e.getBoundingClientRect();
      if (e.children.length === 0 && e.textContent.trim() && er.right > r.right + 1) { out.push(`text runs past its card: "${e.textContent.trim().slice(0, 40)}"`); break; }
    }
  }
  const counts = new Map();
  for (const p of document.querySelectorAll(PILLS)) { if (!vis(p)) continue; counts.set(p.parentElement, (counts.get(p.parentElement) || 0) + 1); }
  for (const [box, n] of counts) if (n > 20) out.push(`${n} pills in one ${box.tagName.toLowerCase()}.${[...box.classList].join('.')}`);
  return out;
};

test.describe('Balance', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'layout is the same in every engine; one is enough');
  test('Cards side by side are level, not mostly empty, keep their text inside; no container holds more than 20 pills', async ({ page, u, phone }) => {
    test.setTimeout(120_000);
    const bad = [];
    for (const p of PAGES) { await page.goto(u(p)); bad.push(...(await page.evaluate(scan, PILLS)).map((x) => `/${p} ${phone ? '375' : '1440'}: ${x}`)); }
    expect(bad).toEqual([]);
  });
});
