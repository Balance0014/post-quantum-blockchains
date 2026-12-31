// 0.7.63: the footer of every Chinese page on a phone read "CC BY4.0". A link made flex for a finger-sized target sets the pieces of its
// words apart as columns, and the spaces between them are gone. Text beside another element inside a flex box needs a gap, or a box of its own.
const { test, expect } = require('./helpers');

const PAGES = ['', 'chains/bitcoin/', 'chains/raqcoin/', 'method/', 'official/', 'designers/', 'compare/bitcoin-vs-ethereum/', 'questions/', 'quantum-resistant-blockchains/', 'data/', 'attention/', 'changes/'];

for (const path of PAGES) test(`no space between two words is lost: /${path}`, async ({ page, u }) => {
  await page.goto(u(path));
  await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
  const lost = await page.evaluate(() => {
    document.querySelectorAll('details').forEach((d) => { d.open = true; });
    const out = [];
    for (const e of document.querySelectorAll('body *')) {
      const s = getComputedStyle(e);
      if (!/flex|grid/.test(s.display) || (parseFloat(s.columnGap) || 0) >= 3 || !e.getClientRects().length) continue;
      const kids = [...e.childNodes];
      kids.forEach((t, i) => {
        if (t.nodeType !== 3 || !t.data.trim()) return;
        const next = kids[i + 1], prev = kids[i - 1];
        if ((next && next.nodeType === 1 && /[ \n]$/.test(t.data)) || (prev && prev.nodeType === 1 && /^[ \n]/.test(t.data))) out.push(`${e.tagName}.${e.className.baseVal ?? e.className}: ${e.textContent.trim().slice(0, 60)}`);
      });
    }
    return [...new Set(out)];
  });
  expect(lost).toEqual([]);
});

// 0.7.63: "post-quantum signature" ended a line on Bitcoin's page on a phone and its full stop began the next one: the empty box drawn after
// a defined term for the finger let the line break there. It takes a line that ends at the word, so each kind of word is put in one: a box a
// hair too narrow for the mark behind it. The mark has to take the word along or stay beside it.
for (const path of ['chains/bitcoin/', 'chains/raqcoin/', 'questions/']) test(`a full stop is never left alone at the start of a line: /${path}`, async ({ page, u }) => {
  await page.goto(u(path));
  await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
  const r = await page.evaluate(() => {
    document.querySelectorAll('details').forEach((d) => { d.open = true; });
    const kinds = new Map(), bad = [], g = document.createRange();
    for (const t of document.querySelectorAll('main .term, main a')) {
      const x = t.nextSibling;
      if (!x || x.nodeType !== 3 || !/^[.,;:。，；：]/.test(x.data) || !t.getClientRects().length || getComputedStyle(t).display !== 'inline') continue;
      const k = t.tagName + '.' + t.className; if (!kinds.has(k)) kinds.set(k, t);
    }
    for (const [k, t] of kinds) {
      const box = document.createElement('div'), w = t.cloneNode(true), dot = document.createTextNode('.');
      box.style.cssText = 'position:absolute;left:0;top:0;width:2000px;white-space:normal;overflow-wrap:normal;word-break:normal'; box.append(w, dot); t.parentElement.append(box);
      box.style.width = `${w.getBoundingClientRect().width + 1}px`;
      g.setStart(dot, 0); g.setEnd(dot, 1);
      const at = [...w.getClientRects()].filter((q) => q.width > 1).pop(), q = g.getBoundingClientRect();
      if (q.top > at.top + 8 && q.left < at.left + 1) bad.push(`${k}: ${t.textContent.trim()}`);
      box.remove();
    }
    return { bad, n: kinds.size };
  });
  expect(r.n, 'kinds of words with a mark behind them').toBeGreaterThan(0);
  expect(r.bad).toEqual([]);
});

// 0.7.63: "Where each chain stands now: the tracker table" filled a phone's line and its arrow stood alone on the next one: an arrow is tied to
// the word before it by a space that does not break.
test('the arrow behind a link stays with its last word', async ({ page, u }) => {
  const bad = [];
  let n = 0;
  for (const path of ['', 'milestones/', 'about/', 'method/', 'official/', 'data/', 'changes/', 'questions/', 'quantum-threat/', 'chains/zcash/']) {
    await page.goto(u(path));
    await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
    const r = await page.evaluate(() => {
      const t = [...document.querySelectorAll('main a')].filter((a) => /[→↗]\s*$/.test(a.textContent));
      return { n: t.length, bad: t.filter((a) => / [→↗]\s*$/.test(a.textContent) && a.getClientRects().length && getComputedStyle(a).whiteSpace !== 'nowrap').map((a) => a.textContent.trim()) };
    });
    n += r.n; bad.push(...[...new Set(r.bad)].map((x) => `/${path}: ${x}`));
  }
  expect(n, 'links with an arrow').toBeGreaterThan(20);
  expect(bad).toEqual([]);
});
