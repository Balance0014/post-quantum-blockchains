// The one Back rule (12-16), on every page type that has controls, in English and Chinese, on a desktop and a phone, in Chromium,
// WebKit and Firefox:
//  - the first choice on a page adds one history entry, every later choice replaces it, so a page never takes more than two
//    presses of Back to leave: one returns it to how it was on arrival, at the same place, the next leaves;
//  - Forward brings the choices back, and the address always says what is shown;
//  - an open overlay (the phone's menu, the filter sheet, the share sheet) closes on Back, and leaves nothing behind when it is
//    closed another way;
//  - the language switch keeps the choices and adds no entry.
// Each page is entered from /method/, so "leaving" is a change of path.
const { test, expect, pathOf, pickSort } = require('./helpers');

/* everything on the page that folds, except the phone's menu (a reader does not open that to read the page) */
const openContent = (page) => page.evaluate(() => {
  document.querySelectorAll('details:not(.menu)').forEach((d) => { d.open = true; });
  document.querySelectorAll('[data-fold][aria-expanded="false"]').forEach((b) => b.click());
  document.querySelectorAll('.mf:not(.open) .mf-b').forEach((b) => b.click()); // a phone folds the charts
});

/* what the page shows: which buttons and options are on, the search box, how many table rows (the address alone could say one thing while the page shows another) */
const shown = (page) => page.evaluate(() => JSON.stringify([
  [...document.querySelectorAll('[aria-pressed], [aria-selected], [aria-checked]')].map((e) => (e.getAttribute('aria-pressed') || e.getAttribute('aria-selected') || e.getAttribute('aria-checked') || '') + (e.dataset.k || '') + (e.dataset.v || '')).join(),
  (document.querySelector('#q') || {}).value || '', document.querySelectorAll('#tbody tr.row, table.cmp [data-c]').length]));

const CAP = 8;
/* presses of Back until the page's path changes; the path of the page left behind is `from` */
async function pressesToLeave(page, from) {
  let n = 0;
  while (n < CAP && pathOf(page) === from) { await page.goBack(); n++; await page.waitForTimeout(150); }
  return n;
}
const hash = (page) => decodeURIComponent(new URL(page.url()).hash);

/* a real click on the first control that matches and is not on yet (a phone's folded sections opened first) */
async function clickNth(page, sel, i = 0) {
  const b = page.locator(sel).nth(i);
  await b.scrollIntoViewIfNeeded();
  await b.click();
  await page.waitForTimeout(120);
}
/* one choice from the controls of a group that are visible and not on; none left (all on) is no choice */
const choose = async (page, sel) => {
  const all = page.locator(sel);
  const n = await all.count();
  for (let i = 0; i < n; i++) {
    const b = all.nth(i);
    if (!(await b.isVisible()) || (await b.getAttribute('aria-pressed')) === 'true' || (await b.getAttribute('aria-disabled')) === 'true' || (await b.isDisabled())) continue;
    await b.scrollIntoViewIfNeeded();
    await b.click();
    await page.waitForTimeout(120);
    return true;
  }
  return false;
};

/* page type: where, what to do first, and six choices (functions; a choice that finds no control to press counts as not made) */
const PAGES = [
  { name: 'home table', path: '', pick: async (page, phone) => {
    // the filter buttons are pressed through the page's own handler (on a phone they sit in a sheet), the rest as a reader would
    const f = async (k) => { const b = page.locator(`.fbtn[data-k="${k}"]:not([aria-pressed="true"]):not([aria-disabled="true"]):not([data-v=""])`); if (!(await b.count())) return false; /* the choices before it may leave none of this group */ await b.first().dispatchEvent('click'); await page.waitForTimeout(120); return true; };
    const out = [];
    out.push(await f('cat'), await f('stage'), await f('cons'));
    await page.locator('#q').fill('co'); await page.waitForTimeout(200); out.push(true);
    const sb = page.locator('#sortdd .dd-btn');
    if (await sb.isVisible()) { await pickSort(page, '[data-v="since_d"]'); out.push(true); } else out.push(false);
    out.push(await f('fam'));
    const all = page.locator('#showall button');
    if (await all.isVisible()) { await all.click(); out.push(true); }
    return out;
  } },
  { name: 'x feed', path: 'x/', pick: async (page) => {
    const d = async (sel, i) => { const b = page.locator(sel); if ((await b.count()) <= i) return false; await b.nth(i).dispatchEvent('click'); await page.waitForTimeout(120); return true; };
    return [await d('[data-xt]:not([data-xt=""])', 0), await d('[data-xt]:not([data-xt=""])', 1), await d('[data-xc]:not([data-xc=""])', 0), await d('[data-xc]:not([data-xc=""])', 1),
      await d('[data-xm]:not([data-xm=""]):not([disabled]):not([aria-disabled="true"])', 0), await d('[data-xt]:not([data-xt=""])', 2)];
  } },
  { name: 'attention', path: 'attention/', open: true, pick: async (page) => [await choose(page, '.att-ctl [data-range]'), await choose(page, '.att-ctl [data-range]'), await choose(page, '.att-ctl [data-range]'),
    await choose(page, '.att-ctl [data-range]'), await choose(page, '.att-ctl [data-range]'), await choose(page, '.att-ctl [data-range]')] },
  { name: 'milestones', path: 'milestones/', open: true, pick: async (page) => [await choose(page, '#app [data-rng]'), await choose(page, '#app [data-rng]'), await choose(page, '#app [data-rng]'),
    await choose(page, '#app [data-rng]'), await choose(page, '#app [data-rng]'), await choose(page, '#app [data-rng]')] },
  { name: 'compare', path: 'compare/', pick: async (page) => {
    const add = async (n) => { await page.locator('#cmp-q').fill(n); await page.locator('#cmp-q').press('Enter'); await page.waitForTimeout(250); return true; };
    const out = [await add('Bitcoin'), await add('Ethereum'), await add('Solana'), await add('Algorand')];
    await page.locator('[data-rm]').first().click(); await page.waitForTimeout(250); out.push(true);
    out.push(await add('Sui'));
    return out;
  } },
  { name: 'make', path: 'make/', pick: async (page) => [await choose(page, '[data-mk="kind"]:not([data-v="board"])'), await choose(page, '[data-mk="size"]'), await choose(page, '[data-mk="kind"]:not([data-v="board"])'),
    await choose(page, '[data-mk="size"]'), await choose(page, '[data-mk="kind"][data-v="board"]') /* one size: no size buttons */, await choose(page, '[data-mk="kind"]')] },
  { name: 'designers', path: 'designers/', pick: async (page) => {
    const out = [];
    for (const q of ['dilithium', 'falcon', 'bernstein', 'ding', 'lyubashevsky', 'sphincs']) { await page.locator('#dzq-i').fill(q); await page.locator('#dzq-i').press('Enter'); await page.waitForTimeout(200); out.push(true); }
    return out;
  } },
  { name: 'official', path: 'official/', open: true, pick: async (page) => {
    const out = [];
    for (let i = 0; i < 6; i++) out.push((await choose(page, '.ld-filter [data-ldg]')) || (await choose(page, '.of-filter [data-ofc]')));
    return out;
  } },
  { name: 'chain page', path: 'chains/bitcoin/', pick: async (page) => {
    const b = page.locator('#app [data-fold]');
    const out = [];
    for (let i = 0; i < 3; i++) { await clickNth(page, '#app [data-fold]', 0); out.push((await b.count()) > 0); }
    return out;
  } },
];

for (const pg of PAGES) {
  test(`Back rule: /${pg.path} six choices, then at most two presses to leave; Forward brings them back`, async ({ page, u, phone }) => {
    test.setTimeout(240_000);
    await page.goto(u('method/'));
    await page.goto(u(pg.path));
    const from = pathOf(page);
    if (pg.open) await openContent(page);
    const arrival = page.url();
    const arrivalShown = await shown(page);
    const made = (await pg.pick(page, phone)).filter(Boolean).length;
    expect(made, `choices made on /${pg.path}`).toBeGreaterThanOrEqual(pg.name === 'chain page' ? 3 : 4);
    const chosen = page.url(), chosenShown = await shown(page);
    // an open menu has its own history entry, taken away a moment after it closes (history.back(), then the choice is written over the one before);
    // history.length cannot show that (it keeps the entry ahead of the current one), so the rule is checked by pressing Back below
    await page.waitForTimeout(600);
    // Back once: the page as it was on arrival
    await page.goBack();
    await page.waitForTimeout(200);
    if (pathOf(page) === from) {
      expect(page.url(), 'Back shows the arrival address').toBe(arrival);
      expect(await shown(page), 'Back shows the page as it was on arrival, not only its address').toBe(arrivalShown);
      if (chosen !== arrival) {
        await page.goForward();
        await page.waitForTimeout(200);
        expect(page.url(), 'Forward brings the choices back').toBe(chosen);
        expect(await shown(page), 'Forward shows the choices again, not only their address').toBe(chosenShown);
        await page.goBack();
        await page.waitForTimeout(200);
      }
      expect(await pressesToLeave(page, from) + 1, `presses to leave /${pg.path} after ${made} choices`).toBeLessThanOrEqual(2);
    }
    expect(pathOf(page)).toMatch(/\/method\/$/);
  });
}

test('Back rule: a link to another section is an ordinary step and returns to where it was tapped', async ({ page, u }) => {
  await page.goto(u('method/'));
  await page.goto(u('about/'));
  // the contents: a rail beside the text on a wide screen, a row of chapters under the header on a phone (0.7.32)
  const toc = page.locator('nav.toc a[href="#review"]');
  await toc.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const y0 = await page.evaluate(() => scrollY);
  await toc.click();
  await expect.poll(() => hash(page)).toBe('#review');
  await page.goBack();
  await expect.poll(() => hash(page)).toBe('');
  await expect.poll(async () => Math.abs((await page.evaluate(() => scrollY)) - y0)).toBeLessThan(80);
  await page.goBack();
  expect(pathOf(page)).toMatch(/\/method\/$/);
});

test('Back rule: the language switch keeps the choices and adds no entry', async ({ page, u, lang }) => {
  await page.goto(u('method/'));
  await page.goto(u(''));
  await page.locator('.fbtn[data-k="cat"]:not([data-v=""])').first().dispatchEvent('click');
  await page.locator('.fbtn[data-k="stage"]:not([data-v=""]):not([aria-disabled="true"])').first().dispatchEvent('click');
  const h = hash(page);
  expect(h).toContain('cat=');
  const n = await page.evaluate(() => history.length);
  await page.locator('#lang').click();
  await page.waitForURL((url) => url.pathname.includes('/zh/') !== (lang === 'zh'));
  expect(hash(page), 'the choices went with it').toBe(h);
  expect(await page.evaluate(() => history.length), 'the switch added no entry').toBe(n);
  // a choice made after the switch replaces the entry, as before it
  await page.locator('.fbtn[data-k="cons"]:not([data-v=""]):not([aria-disabled="true"])').first().dispatchEvent('click');
  expect(await page.evaluate(() => history.length)).toBe(n);
  let presses = 0;
  while (presses < CAP && !/\/method\/$/.test(pathOf(page))) { await page.goBack(); presses++; await page.waitForTimeout(150); }
  expect(presses, 'presses to get back to /method/ after a switch with choices').toBeLessThanOrEqual(2);
});

test('Back rule: after the language switch, Back opens the page as it was left, then leaves; switched back again, Back takes the choice off', async ({ page, u, lang }) => {
  const other = (url) => url.pathname.includes('/zh/') !== (lang === 'zh'), own = (url) => !other(url);
  const CASES = [['milestones/', async () => { const b = page.locator('[data-rng="m3"]'); if (!(await b.isVisible())) await page.locator('#fig-months .mf-b').click(); await b.click(); }, () => page.locator('[data-rng][aria-pressed="true"]').getAttribute('data-rng'), 'm3'],
    ['compare/?c=bitcoin,ethereum,zcash', async () => { await page.locator('.chip-x').nth(1).click(); }, () => page.evaluate(() => new URLSearchParams(location.search).get('c')), 'bitcoin,zcash']];
  for (const [p, choose, read, want] of CASES) {
    await page.goto(u('method/')); await page.goto(u(p)); const was = await read();
    await choose(); await expect.poll(read).toBe(want);
    await page.locator('#lang').click(); await page.waitForURL(other); await expect.poll(read, `${p}: the other language`).toBe(want);
    await page.goBack(); await page.waitForURL(own); await expect.poll(read, `${p}: back in the first language`).toBe(want);
    await page.goBack(); await expect.poll(() => pathOf(page), `${p}: one Back more leaves`).toMatch(/\/method\/$/);
    // there and back again: nothing is left of it, Back takes the choice off as it always did
    await page.goto(u(p)); await choose(); await expect.poll(read).toBe(want);
    await page.locator('#lang').click(); await page.waitForURL(other); await page.locator('#lang').click(); await page.waitForURL(own); await expect.poll(read).toBe(want);
    await page.goBack(); await expect.poll(read, `${p}: switched twice, then Back`).toBe(was);
  }
});

test.describe('Overlays on a phone', () => {
  test.beforeEach(({ phone }) => { test.skip(!phone, 'the menu, the filter sheet and the share sheet are sheets on a phone only'); });

  test('The filter sheet closes on Back; closed with its button it leaves nothing behind; choices made in it are kept', async ({ page, u }) => {
    await page.goto(u('method/'));
    await page.goto(u(''));
    const from = pathOf(page), sheet = page.locator('#fsheet');
    // Back closes it
    await page.locator('#fopen').click();
    await expect(sheet).toHaveClass(/open/);
    await page.goBack();
    await expect(sheet).not.toHaveClass(/open/);
    expect(pathOf(page)).toBe(from);
    // closed with its own button: nothing left behind, so one Back leaves the page
    await page.locator('#fopen').click();
    await expect(sheet).toHaveClass(/open/);
    await sheet.locator('.fs-x').click();
    await expect(sheet).not.toHaveClass(/open/);
    await page.waitForTimeout(300);
    // choices made inside it: one entry, the address says them; Back closes the sheet and keeps them (0.7.25), Back again undoes them
    await page.locator('#fopen').click();
    await sheet.locator('.moref > summary').click(); // folded until asked for (0.7.60)
    await sheet.locator('.fbtn[data-k="cat"]:not([data-v=""])').first().click();
    await sheet.locator('.fbtn[data-k="stage"]:not([data-v=""]):not([aria-disabled="true"])').first().click();
    const chosen = page.url();
    expect(hash(page)).toContain('cat=');
    await page.goBack();
    await expect(sheet).not.toHaveClass(/open/);
    await expect.poll(() => page.url()).toBe(chosen);
    await expect(page.locator('#fopen .fon')).toHaveText('2');
    await page.waitForTimeout(300);
    await page.goBack();
    await expect.poll(() => hash(page)).not.toContain('cat=');
    expect(pathOf(page)).toBe(from);
    // the same with its "Show N" button
    await page.locator('#fopen').click();
    await sheet.locator('.moref > summary').click();
    await sheet.locator('.fbtn[data-k="cat"]:not([data-v=""])').first().click();
    const chosen2 = page.url();
    await sheet.locator('.fs-done').click();
    await expect(sheet).not.toHaveClass(/open/);
    await expect.poll(() => page.url()).toBe(chosen2);
    await page.waitForTimeout(300);
    await page.goBack();
    await expect.poll(() => hash(page)).not.toContain('cat=');
    expect(pathOf(page)).toBe(from);
    await page.goBack();
    expect(pathOf(page)).toMatch(/\/method\/$/);
  });

  test('Back that never produces a popstate: a link click still goes somewhere', async ({ page, u }) => {
    // history.back() refused or rate-limited: no popstate comes, and the overlay's wait must not swallow the links
    await page.addInitScript(() => { history.back = () => {}; });
    await page.goto(u(''));
    await page.locator('#fopen').click();
    await expect(page.locator('#fsheet')).toHaveClass(/open/);
    await page.locator('#fsheet .fs-x').click();
    await expect(page.locator('#fsheet')).not.toHaveClass(/open/);
    await page.locator('a[href*="method/"]').first().evaluate((a) => a.click());
    await expect.poll(() => pathOf(page), { timeout: 5000 }).toMatch(/\/method\//);
  });

  test('The menu closes on Back; closed another way, or by following a link in it, it leaves nothing behind', async ({ page, u }) => {
    await page.goto(u('method/'));
    await page.goto(u('about/'));
    const from = pathOf(page), menu = page.locator('details.menu'), summary = menu.locator('summary');
    await summary.click();
    await expect(menu).toHaveAttribute('open', '');
    await page.goBack();
    await expect(menu).not.toHaveAttribute('open', '');
    expect(pathOf(page)).toBe(from);
    await summary.click();
    await expect(menu).toHaveAttribute('open', '');
    await page.keyboard.press('Escape');
    await expect(menu).not.toHaveAttribute('open', '');
    await page.waitForTimeout(300);
    // a link in it: Back from the next page is one press, and returns here
    await summary.click();
    await expect(menu).toHaveAttribute('open', '');
    await menu.locator('#mnav a[href$="/data/"], #mnav a[href$="/method/"]').first().click();
    await page.waitForURL((url) => url.pathname !== from);
    await page.goBack();
    await expect.poll(() => pathOf(page)).toBe(from);
    await expect(menu).not.toHaveAttribute('open', '');
    await page.goBack();
    expect(pathOf(page)).toMatch(/\/method\/$/);
  });

  // 0.7.13: the list's Share button and the attention chart's open the same panel; Back closes it first and leaves the filter or the chart's range as it was
  test('The list\'s and the attention chart\'s share sheets close on Back and leave the filter and the range as they were', async ({ page, u }) => {
    await page.goto(u('method/'));
    await page.goto(u('') + '#chains?cat=native');
    let from = page.url(), b = page.locator('.toolbar .share-b'), pop = page.locator('#sh-tb');
    await b.scrollIntoViewIfNeeded(); await b.click(); await expect(pop).toBeVisible();
    await page.goBack();
    await expect(pop).toBeHidden();
    expect(page.url()).toBe(from);
    await expect(page.locator('#active .fchip')).toHaveCount(1);
    await page.goto(u('method/'));
    await page.goto(u('attention/'));
    await page.locator('.att-ctl [data-range="5y"]').click();
    await expect(page).toHaveURL(/#v\?range=5y/);
    from = page.url(); b = page.locator('.att-fig-h .share-b'); pop = page.locator('#sh-att');
    await b.scrollIntoViewIfNeeded(); await b.click(); await expect(pop).toBeVisible();
    await page.goBack();
    await expect(pop).toBeHidden();
    expect(page.url(), 'the range stays').toBe(from);
    await expect(page.locator('.att-ctl [data-range="5y"]')).toHaveAttribute('aria-pressed', 'true');
  });

  // 0.7.41: the code to embed (chain, language, format) was back at its start when a reader came back from another page
  test('/data/: the embed code keeps its chain, language and format when a reader leaves and comes back', async ({ page, u, lang }) => {
    await page.goto(u('data/'));
    const other = lang === 'zh' ? 'en' : 'zh', sel = page.locator('#emb-c'), v = await sel.locator('option').nth(3).getAttribute('value');
    await sel.evaluate((s, x) => { s.value = x; s.dispatchEvent(new Event('change', { bubbles: true })); }, v); // the select or the site's own menu: tested in pickers-charts.spec.js
    await page.locator(`[data-elang="${other}"]`).click();
    await page.locator('[data-efmt="html"]').click();
    const code = await page.locator('#emb-b').textContent();
    expect(code).toContain(v);
    await page.goto(u('method/'));
    await page.goBack();
    await expect(sel).toHaveValue(v);
    await expect(page.locator(`[data-elang="${other}"]`)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-efmt="html"]')).toHaveAttribute('aria-pressed', 'true');
    expect(await page.locator('#emb-b').textContent()).toBe(code);
  });

  test('The share sheet closes on Back; closed another way it leaves nothing behind', async ({ page, u }) => {
    await page.goto(u('method/'));
    await page.goto(u('chains/bitcoin/'));
    const from = pathOf(page), b = page.locator('.share-b').first(), pop = page.locator(`#${await b.getAttribute('aria-controls')}`);
    await b.scrollIntoViewIfNeeded();
    await b.click();
    await expect(pop).toBeVisible();
    await page.goBack();
    await expect(pop).toBeHidden();
    expect(pathOf(page)).toBe(from);
    await b.click();
    await expect(pop).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(pop).toBeHidden();
    await page.waitForTimeout(300);
    await page.goBack();
    expect(pathOf(page)).toMatch(/\/method\/$/);
  });
});

// 0.7.40 (a real iPhone, iOS Safari 27.2): Back takes the page out of memory (pageshow, persisted) and, because the site keeps the scroll
// position itself, Safari then puts the page at its very top. Playwright's browsers keep no page in memory, so the two steps are made here
for (const p of ['', 'compare/', 'chains/bitcoin/', 'milestones/']) {
  test(`/${p}: a page the browser kept in memory comes back at the reader's place, not at the top`, async ({ page, u }) => {
    await page.goto(u(p));
    await page.evaluate(() => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) / 2));
    await page.waitForTimeout(700);
    await page.evaluate(() => window.scrollBy(0, 1));
    await page.waitForTimeout(300);
    const y = await page.evaluate(() => scrollY);
    expect(y, 'the page is long enough to test').toBeGreaterThan(300);
    const seen = await page.evaluate(async () => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
      window.scrollTo(0, 0);
      const l = [], t = performance.now();
      while (performance.now() - t < 1000) { await new Promise((ok) => requestAnimationFrame(ok)); l.push(Math.round(scrollY)); }
      return l;
    });
    expect(Math.abs(seen.at(-1) - y), `at ${seen.at(-1)}, was at ${y}`).toBeLessThanOrEqual(40);
    // put back once, not fought over: after the first right frame every later one is right
    const i = seen.findIndex((v) => Math.abs(v - y) <= 40);
    expect(seen.slice(i).filter((v) => Math.abs(v - y) > 40), 'no jumping up and down').toEqual([]);
    await page.waitForTimeout(700);
    expect(Math.abs(await page.evaluate(() => scrollY) - y), 'and it stays there').toBeLessThanOrEqual(40);
  });
}
