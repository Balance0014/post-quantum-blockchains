// 0.7.25 (走查C): one site skeleton. One expand/collapse (details.dsc) everywhere, one page-title size, no eyebrow above a title,
// one "← back" link, every page with contents gets the phone's "On this page" menu, the 404 page in the site's own header and footer,
// the Star link in the phone menu, the page behind the phone menu and the search held still, a footer "More" that does not repeat
// the main links, /compare/ naming the chains picked in its title, /changes/ corrections under h3, page words the search knows,
// and 44 px tap areas on the short links a phone reader taps.
const { test, expect } = require('./helpers');

const FOLD_PAGES = ['', 'method/', 'changes/', 'data/', 'designers/', 'official/', 'chains/bitcoin/', 'attention/', 'milestones/'];

test('every expand/collapse is the one component: its chevron, no browser triangle, the same size and height', async ({ page, u }) => {
  const seen = new Set();
  for (const p of FOLD_PAGES) {
    await page.goto(u(p));
    const rows = await page.evaluate(() => [...document.querySelectorAll('details:not(.menu):not(.att-menu) > summary:not(.att-ev summary)')].filter((s) => s.getClientRects().length).map((s) => {
      const cs = getComputedStyle(s);
      return { cls: s.parentElement.className, dsc: s.parentElement.classList.contains('dsc'), chev: !!s.querySelector(':scope > .chev'), list: cs.listStyleType, display: cs.display, h: s.getBoundingClientRect().height, fs: cs.fontSize, fw: cs.fontWeight };
    }));
    for (const r of rows) {
      seen.add(r.fs + '/' + r.fw);
      expect(r.dsc, `${p} ${r.cls}`).toBe(true);
      expect(r.chev, `${p} ${r.cls}: the chevron`).toBe(true);
      expect(r.list, `${p} ${r.cls}: no browser triangle`).toBe('none');
      expect(r.h, `${p} ${r.cls}: 44 px`).toBeGreaterThanOrEqual(43.5);
    }
  }
  expect([...seen].length, [...seen].join(' ')).toBe(1);
  // 0.7.31: a peak on /attention/ is a row of a list that opens where it stands; it carries the same chevron, no triangle, and is as tall as a finger needs
  await page.goto(u('attention/'));
  const peaks = await page.locator('.att-ev summary').evaluateAll((all) => all.map((s) => [!!s.querySelector(':scope > .chev'), getComputedStyle(s).listStyleType, s.getBoundingClientRect().height >= 43.5].join()));
  expect(peaks.length).toBeGreaterThan(5);
  expect([...new Set(peaks)]).toEqual(['true,none,true']);
});

test('one page-title size, no eyebrow above a title, one back link', async ({ page, u }) => {
  const sizes = new Set();
  for (const p of ['', 'method/', 'about/', 'changes/', 'compare/', 'chains/bitcoin/', 'view/stage-4/', 'designers/', 'attention/', 'x/', 'data/', 'questions/']) {
    await page.goto(u(p));
    sizes.add(await page.locator('h1').first().evaluate((h) => getComputedStyle(h).fontSize));
    expect(await page.locator('#app .eyebrow + h1, #app .eyebrow + h1 + *').count(), p).toBe(0);
  }
  expect([...sizes], 'one H1 size').toHaveLength(1);
  const backs = new Set();
  for (const p of ['compare/', 'chains/bitcoin/', 'view/stage-4/']) {
    await page.goto(u(p));
    backs.add(await page.locator('#app .crumb a').first().evaluate((a) => { const c = getComputedStyle(a); return [c.fontSize, c.textDecorationLine, c.color].join(); }));
  }
  expect([...backs], 'one back link style').toHaveLength(1);
});

test('a page with contents has the phone menu "On this page"; the side list marks the section read', async ({ page, u, phone }) => {
  for (const p of ['about/', 'listing/', 'method/', 'data/']) {
    await page.goto(u(p));
    if (phone) await expect(page.locator('nav.toc .ddsel .dd-btn').first(), p).toBeVisible(); // 0.7.28: the site's own menu for the select
    else {
      await page.locator('#app h2').nth(2).scrollIntoViewIfNeeded();
      await page.mouse.wheel(0, 300);
      await expect(page.locator('nav.toc a[aria-current="location"]'), p).toHaveCount(1);
    }
  }
});

test('the 404 page has the site header and footer; its buttons are one height', async ({ page, u }) => {
  await page.goto(u('no-such-page/'));
  await expect(page.locator('header.top #lang')).toBeVisible();
  await expect(page.locator('header.top #theme')).toBeVisible();
  await expect(page.locator('footer.site .fmain a')).toHaveCount(4);
  const hs = await page.locator('.nf-l:not([hidden]) .btn, .nf-l:not([hidden]) input').evaluateAll((a) => a.map((e) => Math.round(e.getBoundingClientRect().height)));
  expect(new Set(hs).size, hs.join()).toBe(1);
  const before = await page.evaluate(() => document.documentElement.dataset.theme);
  await page.locator('#theme').click();
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).not.toBe(before);
  await page.locator('#theme').click();
});

test('the phone menu carries the Star link and holds the page still; so does the search', async ({ page, u, phone }) => {
  await page.goto(u('method/'));
  await page.evaluate(() => window.scrollTo(0, 400));
  if (phone) {
    await page.locator('details.menu > summary').click();
    await expect(page.locator('.menu-pop a[href*="github.com/Balance0014/post-quantum-blockchains"]')).toBeVisible();
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('hidden');
    // acceptance 12-21: locking body too made it the scroller and the sticky header jumped to the top of the page (off screen)
    expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe('visible');
    expect(await page.evaluate(() => Math.round(document.querySelector('header.top').getBoundingClientRect().top))).toBe(0);
    await page.locator('details.menu > summary').click();
  }
  await page.keyboard.press('ControlOrMeta+KeyK');
  await expect(page.locator('#fd')).toBeVisible();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('hidden');
});

test('the footer "More" does not repeat the four main links', async ({ page, u }) => {
  await page.goto(u('about/'));
  const main = await page.locator('footer.site .fmain a').evaluateAll((a) => a.map((x) => x.getAttribute('href')));
  const more = await page.locator('footer.site .fcols a').evaluateAll((a) => a.map((x) => x.getAttribute('href')));
  for (const h of main) expect(more, h).not.toContain(h);
});

test('/compare/ names the chains picked in the tab title and the description', async ({ page, u, lang }) => {
  await page.goto(u('compare/?c=ethereum,solana'));
  await expect(page).toHaveTitle(lang === 'zh' ? /以太坊/ : /Ethereum/);
  expect(await page.locator('meta[name="description"]').getAttribute('content')).toMatch(lang === 'zh' ? /以太坊/ : /Ethereum/);
  expect(await page.evaluate(() => document.documentElement.classList.contains('cmp-wait'))).toBe(false);
  await page.goto(u('compare/'));
  await expect(page).not.toHaveTitle(lang === 'zh' ? /以太坊、/ : /Ethereum, /);
});

test('/changes/: each correction is under an h3, and the page writes its dates one way', async ({ page, u, lang }) => {
  await page.goto(u('changes/'));
  expect(await page.locator('.cr-g h2').count()).toBe(0);
  expect(await page.locator('.cr-g h3').count()).toBeGreaterThan(0);
  const days = await page.locator('.rel-days .rel-d').allInnerTexts();
  for (const d of days) expect(d.trim(), d).toMatch(lang === 'zh' ? /^\d{4}-\d{2}-\d{2}$/ : /^\d{1,2} [A-Z][a-z]{2} \d{4}$/);
});

test('the search knows the words readers type for pages', async ({ page, u, lang }) => {
  await page.goto(u('chains/bitcoin/'));
  await page.keyboard.press('ControlOrMeta+KeyK');
  const q = page.locator('#fd-q');
  const first = async (t) => { await q.fill(t); await expect(page.locator('#fd-l [role=option]').first()).toBeVisible(); return page.locator('#fd-l [role=option]').first().getAttribute('data-url'); };
  for (const [w, path] of [['faq', 'questions/'], ['glossary', 'questions/'], ['badge', 'data/'], ['embed', 'data/'], ['api', 'data/'], ['csv', 'data/'], ['json', 'data/'], ['download', 'data/'], ['methodology', 'method/'], ['compare', 'compare/'], ['changelog', 'changes/']]) {
    expect(await first(w), w).toContain(path);
  }
});

test('phone: short links answer a tap 44 px around them', async ({ page, u, phone }) => {
  test.skip(!phone, 'touch screens only');
  const check = async (p, sel) => {
    await page.goto(u(p));
    const el = page.locator(sel).first();
    await el.scrollIntoViewIfNeeded();
    const ok = await el.evaluate((e) => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return [[x - 20, y], [x + 20, y], [x, y - 20], [x, y + 20]].every(([a, b]) => { const t = document.elementFromPoint(a, b); return t && (t === e || e.contains(t) || !!(t.closest('a[href],button'))); }); });
    expect(ok, `${p} ${sel}`).toBe(true);
  };
  await check('changes/', '.rel-rows .rel-c a');
  await check('data/', '.dcard .more-l');
  await check('method/', 'td > a');
});
