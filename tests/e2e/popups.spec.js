// 0.7.34: every menu, list and panel a page can open stays inside the screen and never slides the page sideways, at every width. Found by eye on
// the posts page: its chain list, opened beside the right edge, moved the whole page 90 px to the left. The width tests load a page and measure
// it closed; this one opens everything that opens.
const { test, expect } = require('./helpers');
const PAGES = ['', 'changes/', 'x/', 'milestones/', 'attention/', 'designers/', 'official/', 'compare/', 'make/', 'data/', 'chains/bitcoin/', 'chains/solana/'];
const OPENERS = 'header button[aria-haspopup], header [aria-expanded][aria-controls], #app button[aria-haspopup], #app details.att-menu > summary, #app details.moref > summary, #app details.fmore > summary, #app .term, #app button.i';
for (const w of [1280, 1100, 1000, 820]) test(`Everything that opens stays inside the page, ${w} px wide`, async ({ page, u, phone, browserName }) => {
  test.skip(browserName !== 'chromium', 'where a list opens is worked out by the page, the same in every browser'); test.skip(phone, 'a phone opens sheets as wide as its screen (menus.spec.js, back-rule.spec.js)'); test.setTimeout(270_000);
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

// 0.7.41: a window made smaller, or a phone turned round, with something open. The Share panel stayed where the old size had put it: below the
// screen, the page dark and nothing to press. Whatever is open afterwards stands whole inside the screen; what has closed leaves nothing dark.
const OPEN = [
  ['share, home list', '', '.toolbar .share-b'], ['share, a chart', 'attention/', '.att-fig-h .share-b'], ['share, a chain', 'chains/bitcoin/', '.dhead .share-b'],
  ['menu', '', 'header.top details.menu > summary, header.top .ng-b'], ['search', 'method/', '#hd-check'],
  ['filters', '', '#fopen'], ['sort', '', '#sortdd .dd-btn'], ['chain list', 'x/', '#pk-xc-b'], ['image maker, its lists', 'make/?k=overview&s=pick&c=btc,eth', '#app .dd-btn'], ['image maker, share', 'make/?k=compare&s=pick&c=btc,eth', '#app .share-b'],
];
const LAYER = '.share-pop, .menu-pop, .ng-pop, .fd-box, #fsheet[role=dialog], .dd-pop, .pk-p, #pop';
for (const [name, path, opener] of OPEN) test(`Open, then the screen changes size or turns round: it is still whole on the screen (${name})`, async ({ page, u, phone }) => {
  const sizes = phone ? [[390, 844], [844, 390], [390, 844], [390, 520]] : [[1280, 800], [600, 800], [1280, 800], [900, 480], [1280, 600]], bad = [];
  for (const [i, [w, h]] of sizes.entries()) {
    if (!i) continue;
    await page.setViewportSize({ width: sizes[i - 1][0], height: sizes[i - 1][1] });
    await page.goto(u(path)); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
    const b = page.locator(opener).locator('visible=true').first(); if (!(await b.count())) continue;
    await b.click(); await page.waitForTimeout(450);
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(450);
    const r = await page.evaluate((sel) => { const out = [], vw = document.documentElement.clientWidth;
      for (const e of document.querySelectorAll(sel)) { if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue; const q = e.getBoundingClientRect();
        if (q.top < -0.5 || q.left < -0.5 || q.bottom > innerHeight + 0.5 || q.right > vw + 0.5) out.push(`${e.id || e.className}: ${Math.round(q.left)},${Math.round(q.top)} to ${Math.round(q.right)},${Math.round(q.bottom)} in ${vw}×${innerHeight}`); }
      return out; }, LAYER);
    if (r.length) bad.push(`${sizes[i - 1].join('×')} to ${w}×${h}: ${r.join('; ')}`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(500);
    const at = await page.evaluate(() => { const e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return e && !e.closest('main, header, footer') && e !== document.body && e !== document.documentElement ? e.id || e.className : ''; });
    if (at) bad.push(`${w}×${h}: after Escape "${at}" still covers the page`);
  }
  expect(bad).toEqual([]);
});

// 0.7.41: with a window open over the page, Tab goes round inside it, both ways, and what opened it has the focus again once it is closed
for (const [name, path, opener] of [...OPEN.slice(0, 3), ['menu', '', 'header.top details.menu > summary'], ['search', 'method/', '#hd-check'], ['filters', '', '#fopen']]) test(`Tab stays inside what is open, and Escape goes back to its button (${name})`, async ({ page, u }) => {
  await page.goto(u(path)); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
  const b = page.locator(opener).locator('visible=true').first(); test.skip(!(await b.count()), 'not on this screen');
  await b.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(450);
  const at = () => page.evaluate((sel) => { const a = document.activeElement; return [!!a.closest(sel + ', details.menu'), a.id || a.textContent.trim().slice(0, 20) || a.tagName]; }, LAYER), seen = new Set(), out = [];
  for (let i = 0; i < 24; i++) { await page.keyboard.press(i < 14 ? 'Tab' : 'Shift+Tab'); const [ok, who] = await at(); seen.add(who); if (!ok) out.push(`${i + 1}: ${who}`); }
  expect(out, 'the focus left the open window').toEqual([]);
  if (name !== 'search' && name !== 'filters') expect(seen.size, 'every control in it can be reached').toBeGreaterThan(4);
  await page.keyboard.press('Escape'); await expect(b).toBeFocused();
});

// 0.7.41: a control that draws its page again keeps the focus: only the keyboard, nothing pressed with a pointer
test('With the keyboard: a chain taken out or put in, and another scale, leave the focus where it was', async ({ page, u, phone }) => {
  await page.goto(u('compare/?c=bitcoin,ethereum,solana')); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
  await page.locator('[data-rm=ethereum]').focus(); await page.keyboard.press('Enter'); await expect(page.locator('[data-rm]')).toHaveCount(2); await expect(page.locator('[data-rm=solana]')).toBeFocused();
  await page.keyboard.press('Enter'); await expect(page.locator('[data-rm]')).toHaveCount(1); await expect(page.locator('[data-rm=bitcoin]')).toBeFocused();
  if (!phone) { const q = page.locator('#cmp-q'); // (a phone puts its keyboard away)
    await q.fill('zzqx'); await q.press('Enter'); await expect(page.locator('#cmp-full')).toBeVisible(); await expect(q).toBeFocused();
    await q.fill('qrl'); await q.press('Enter'); await expect(page.locator('[data-rm]')).toHaveCount(2); await expect(q).toBeFocused(); }
  await page.goto(u('attention/')); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
  const s = page.locator('.att-menu > summary'); await s.focus(); await page.keyboard.press('Enter'); await page.locator('.att-menu [data-log="true"]').focus(); await page.keyboard.press('Enter');
  await expect(page.locator('.att-menu')).not.toHaveAttribute('open'); await expect(s).toBeFocused();
});

// 0.7.41: on an iPhone the Chinese panel slid sideways once "Cite" was open: a Chinese line has no spaces, so all of it was one piece that could not break
test('A phone: with every fold of the Share panel open nothing slides sideways and nothing is cut at its edge', async ({ page, u, phone }) => {
  test.skip(!phone, 'a phone\'s');
  for (const w of [390, 360, 320]) for (const [path, b] of [['', '.toolbar .share-b'], ['attention/', '.att-fig-h .share-b'], ['chains/solana/', '.dhead .share-b'], ['milestones/', '.fig-sh .share-b']]) {
    await page.setViewportSize({ width: w, height: 760 }); await page.goto(u(path)); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
    await page.locator(b).locator('visible=true').first().click(); await page.waitForTimeout(300);
    const cut = await page.evaluate(() => { const p = document.querySelector('.share-pop:not([hidden])'); p.querySelectorAll('details').forEach((d) => { d.open = true; }); p.scrollLeft = 200; const q = p.getBoundingClientRect(), moved = p.scrollLeft; p.scrollLeft = 0;
      return [moved && `moved ${moved}`, ...[...p.querySelectorAll('pre')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => `text wider than its box: ${e.textContent.slice(0, 24)}`),
        ...[...p.querySelectorAll('button, a, pre, summary, b')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > q.right - 8).map((e) => `${e.tagName} «${e.textContent.trim().slice(0, 16)}» at the edge`)].filter(Boolean).slice(0, 5); });
    expect(cut, `/${path} at ${w}`).toEqual([]);
  }
});
