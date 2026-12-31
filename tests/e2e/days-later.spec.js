// A page is read for days after it was built. Opened a week and five weeks later it has the same blocks, says nothing broken, and no count goes
// below nothing (0.7.63; until then only the calendar tests moved the clock, on three pages).
const { NO_FADE, test, expect } = require('./helpers');

const PAGES = ['', 'changes/', 'attention/', 'milestones/', 'official/', 'quantum-threat/', 'chains/bitcoin/', 'chains/xrp-ledger/', 'chains/bittensor/', 'chains/tempo/', 'chains/cronos/', 'chains/zcash/', 'chains/raqcoin/'];

const read = (page) => page.evaluate(() => {
  document.querySelectorAll('main details').forEach((d) => { d.open = true; });
  const shown = (e) => e.checkVisibility();
  return { heads: [...document.querySelectorAll('main :is(h1,h2,h3)')].filter(shown).map((e) => e.textContent.replace(/\d[\d,.]*/g, 'N').replace(/\s+/g, ' ').trim()),
    broken: document.querySelector('main').innerText.split('\n').filter((l) => /\bNaN\b|undefined|Invalid Date|(^|[\s（(])-\d+ ?(天|days?|hours?|小时|年|years?)/.test(l)) };
});

test('a week and five weeks after the build: the same blocks, nothing broken', async ({ page, u, browserName, phone }) => {
  test.skip(browserName !== 'chromium' || phone, 'the dates are worked out by the same script everywhere');
  test.slow();
  const err = []; page.on('pageerror', (e) => { if (!NO_FADE.test(e.message)) err.push(e.message); });
  await page.goto(u('changes/'));
  const d0 = Date.parse(await page.locator('#stream .upd-d time').first().getAttribute('datetime') + 'T12:00:00Z');
  for (const p of PAGES) {
    let first;
    for (const days of [0, 7, 35]) {
      await page.clock.setFixedTime(new Date(d0 + days * 864e5));
      await page.goto(u(p), { waitUntil: 'domcontentloaded' });
      await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
      const r = await read(page);
      expect(r.broken, `/${p} ${days} days later`).toEqual([]);
      if (days) expect(r.heads, `/${p} ${days} days later: its blocks`).toEqual(first); else first = r.heads;
    }
  }
  expect(err).toEqual([]);
});
