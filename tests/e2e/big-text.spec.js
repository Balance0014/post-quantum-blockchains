// A reader whose system or browser makes text large: every text size doubled (an Android or iOS "largest text" setting), or no text smaller than 24 px
// (Chrome's "minimum font size"). Both are made here by setting each element's own font size from what it computes to, as the site's sizes are in px and
// only these two settings reach them. On a 390 px phone and a 1280 px desktop, on the home page (header, table, buttons, cards), a chain page and the
// pages with cards and buttons: no text drawn over other text, no sideways scroll, no text cut by its box, no control cut off the screen's right edge.
// The scaling is applied once more after each press, to what the press added.
const { test, expect } = require('./helpers');
const { layoutIssues } = require('./gaps');
const { scale, problems } = require('./bigtext');

const PAGES = ['', 'chains/bitcoin/', 'changes/', 'milestones/', 'official/', 'make/'];
const WIDTHS = [390, 1280];
// Faults found by this test and not yet fixed (fixing them means laying out the home list, its phone cards again, which is a design
// change, not a patch): [width, what the line says, why]. Anything else that appears fails the test.
const KNOWN = [
  [390, /^\/: overlap: /, 'home, phone cards: the stage badge sits over the chain name and its ticker line (the card is a two-column grid with a column that cannot give way)'],
  [1280, /^\/: cut: div\.tablebox /, 'home, desktop table: the table is wider than its box at large text and the box cuts its right side'],
  [390, /^\/: the page is 39\dpx wide/, 'home, English: 3 px sideways at 200% text; a bisect points at the "native chains" card (.en-n), not fixed by min-width: 0 on it'],
  [390, /^\/: cut: a\.brand /, 'home, not a fault: when the whole site name does not fit beside the buttons, the logo stands alone (header-brand.spec.js counts its lines)'],
];
const MODES = [['text at 200%', { k: 2, min: 0 }], ['no text under 24 px', { k: 1, min: 24 }]];

for (const [mode, m] of MODES) {
  for (const w of WIDTHS) {
    test(`${mode} at ${w} px: no overlap, no cut text, no sideways scroll`, async ({ page, u, phone }) => {
      test.skip(phone, 'sets its own widths');
      test.setTimeout(240_000);
      await page.setViewportSize({ width: w, height: 900 });
      const bad = [];
      for (const p of PAGES) {
        await page.goto(u(p));
        await page.evaluate(() => document.fonts.ready);
        if (p === 'make/') await expect(page.locator('#mk-dl')).toBeEnabled({ timeout: 20000 });
        await page.evaluate(scale, m);
        await page.waitForTimeout(200);
        const { overlaps } = await page.evaluate(layoutIssues);
        const rest = await page.evaluate(problems);
        for (const x of [...overlaps.map((o) => `overlap: ${o}`), ...rest]) bad.push(`/${p}: ${x}`);
      }
      if (process.env.BT_ALL) console.log(`ALL ${mode} ${w}:\n${bad.join('\n')}`);
      const known = bad.filter((x) => KNOWN.some(([kw, re]) => kw === w && re.test(x)));
      test.info().annotations.push({ type: 'known, not fixed', description: `${known.length} lines` });
      bad.splice(0, bad.length, ...bad.filter((x) => !known.includes(x)));
      expect(bad, 'what a reader with large text sees broken').toEqual([]);
    });
  }
}

// The header's buttons stay, on every kind of page, at every width, with the text as it is, at 150% and never under 24 px: the search was hidden at
// 340 px and under (150% on a phone is 268 px), and on a computer bigger letters laid the menu over the site's name.
const HEADS = ['', 'chains/bitcoin/', 'changes/', 'method/', 'compare/', 'make/', 'no-such-page/'];
const lost = () => {
  const W = document.documentElement.clientWidth, on = (e) => e && e.getClientRects().length > 0;
  const all = [...document.querySelectorAll('.top .brand, .top nav.main :is(.ng-b, .ng-a), .top .tools > :is(a, button), .top .menu summary')].filter(on);
  const bad = all.filter((e) => { const q = e.getBoundingClientRect(), hit = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return q.left < -1 || q.right > W + 1 || !(hit && (e === hit || e.contains(hit))); }).map((e) => `${e.id || e.className}: out or covered`);
  const box = all.map((e) => [e.id || e.className, (e.querySelector('.bn') || e).getBoundingClientRect()]).filter(([, r]) => r.width > 2);
  box.forEach(([a, p], i) => box.slice(i + 1).forEach(([b, q]) => { if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) bad.push(`${a} lies on ${b}`); }));
  if (document.querySelector('#hd-check') && !(innerWidth <= 640 && document.querySelector('#check')) && !on(document.querySelector('#hd-check'))) bad.push('the search button is gone');
  return bad;
};

for (const [mode, m] of [['text as it is', null], ['text at 150%', { k: 1.5, min: 0 }], ['no text under 24 px', { k: 1, min: 24 }]]) {
  // a test for each page (12-26): all seven in one took the Firefox runner more than two minutes
  for (const p of HEADS) test(`the header keeps its buttons, ${mode}: /${p}`, async ({ page, u, phone }) => {
    test.skip(phone, 'sets its own widths');
    test.setTimeout(240_000);
    const bad = [];
    {
      for (const w of [1280, 961, 768, 390, 320, 268]) {
        // a load per width: the sizes set here are fixed ones, and would be carried from one layout into the next
        await page.setViewportSize({ width: w, height: 800 });
        await page.goto(u(p));
        if (p !== 'no-such-page/') await page.locator('html[data-app="ready"]').waitFor({ state: 'attached' });
        if (m) await page.evaluate(scale, m);
        // a browser's own minimum leaves "font-size: 0" (the icon-only search button) alone; this stand-in does not
        if (m && m.min && w <= 960) await page.evaluate(() => document.querySelectorAll('#hd-check, #hd-check *').forEach((e) => e.style.removeProperty('font-size')));
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        for (const x of await page.evaluate(lost)) bad.push(`/${p} ${w}: ${x}`);
        // the phone's menu lies over the header (0.7.43: a drawer from the right); its button stands clear on it and closes it, and the header is as before
        if (w === 390 && p !== 'no-such-page/') {
          await page.locator('details.menu summary').click();
          await page.evaluate(() => Promise.all(document.querySelector('.menu-pop').getAnimations().map((a) => a.finished)));
          const x = await page.evaluate(() => { const s = document.querySelector('.menu summary'), q = s.getBoundingClientRect(), hit = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return q.left < 0 || q.right > innerWidth || !(hit && s.contains(hit)); });
          if (x) bad.push(`/${p} ${w}, menu open: its button is out or covered`);
          await page.locator('details.menu summary').click();
          for (const y of await page.evaluate(lost)) bad.push(`/${p} ${w}, menu closed again: ${y}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
}

