// 0.7.34: every menu, list and panel a page can open stays inside the screen and never slides the page sideways, at every width. Found by eye on
// the posts page: its chain list, opened beside the right edge, moved the whole page 90 px to the left. The width tests load a page and measure
// it closed; this one opens everything that opens.
const { test, expect } = require('./helpers');
const PAGES = ['', 'changes/', 'x/', 'milestones/', 'attention/', 'designers/', 'official/', 'compare/', 'make/', 'data/', 'chains/bitcoin/', 'chains/solana/'];
const OPENERS = 'header button[aria-haspopup], header [aria-expanded][aria-controls], #app button[aria-haspopup], #app details.att-menu > summary, #app details.moref > summary, #app details.fmore > summary, #app .term, #app button.i';
for (const w of [1280, 1100, 1000, 820]) test(`Everything that opens stays inside the page, ${w} px wide`, async ({ page, u, phone, browserName }) => {
  test.skip(browserName !== 'chromium', 'where a list opens is worked out by the page, the same in every browser'); test.skip(phone, 'a phone opens sheets as wide as its screen (menus.spec.js, back-rule.spec.js)'); test.slow();
  await page.setViewportSize({ width: w, height: 800 }); const bad = [];
  for (const path of PAGES) {
    await page.goto(u(path)); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
    const n = await page.evaluate((sel) => { const seen = {}; let k = 0; document.querySelectorAll(sel).forEach((e) => { const c = e.className + '|' + (e.getAttribute('aria-controls') || '').replace(/\d+/g, ''), v = e.getClientRects().length && e.checkVisibility(); if (!v || (seen[c] = (seen[c] || 0) + 1) > 6) return; e.setAttribute('data-op', k++); }); return k; }, OPENERS);
    for (let i = 0; i < n; i++) {
      const b = page.locator(`[data-op="${i}"]`); if (!(await b.isVisible().catch(() => false))) continue;
      try { await b.click({ timeout: 1500 }); } catch (e) { await page.keyboard.press('Escape'); continue; }
      const r = await page.evaluate((i) => { const d = document.documentElement, cw = d.clientWidth, o = [];
        if (scrollX || d.scrollWidth > cw + 1) o.push(`page ${d.scrollWidth} wide in ${cw}, moved ${scrollX}, by ${[...document.querySelectorAll('#app *')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > cw + 1).slice(0, 4).map((e) => e.tagName + '.' + e.className + '#' + e.id).join(' ')}`);
        for (const e of document.querySelectorAll('[role=listbox], [role=dialog], [popover], .dd-pop, .pk-p, .share-p, .att-menu > div, .moref > div, #pop')) { const s = getComputedStyle(e); if (!e.getClientRects().length || s.visibility === 'hidden' || !/absolute|fixed/.test(s.position)) continue; const r = e.getBoundingClientRect(); if (r.width && (r.left < -1 || r.right > cw + 1)) o.push(`${e.id || e.className} from ${Math.round(r.left)} to ${Math.round(r.right)} in ${cw}`); }
        const b = document.querySelector(`[data-op="${i}"]`); return o.length ? [`${b ? b.id || b.className : i} «${b ? b.textContent.trim().slice(0, 24) : ''}»: ${o.join('; ')}`] : []; }, i);
      if (r.length) bad.push(`/${path} ${r[0]}`);
      await page.keyboard.press('Escape'); await page.evaluate(() => { document.activeElement && document.activeElement.blur(); document.querySelectorAll('#app details.att-menu[open], #app details.moref[open]').forEach((d) => { d.open = false; }); scrollTo(0, scrollY); });
      if (new URL(page.url()).pathname !== new URL(u(path), page.url()).pathname && !page.url().includes(u(path))) await page.goto(u(path));
    }
  }
  expect(bad).toEqual([]);
});
