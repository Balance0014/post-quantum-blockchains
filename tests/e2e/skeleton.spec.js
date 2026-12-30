// 0.7.25 (走查C): one site skeleton. One expand/collapse (details.dsc) everywhere, one page-title size, no eyebrow above a title,
// one "← back" link, every page with contents marks the section being read, the 404 page in the site's own header and footer,
// the Star link in the phone menu, the page behind the phone menu and the search held still, a footer "More" that does not repeat
// the main links, /compare/ naming the chains picked in its title, /changes/ corrections under h3, page words the search knows,
// and 44 px tap areas on the short links a phone reader taps.
const { test, expect, flipTheme } = require('./helpers');

const FOLD_PAGES = ['', 'method/', 'changes/', 'data/', 'designers/', 'official/', 'chains/bitcoin/', 'attention/', 'milestones/'];

test('every expand/collapse is the one component: its chevron, no browser triangle, the same size and height', async ({ page, u }) => {
  const seen = new Set();
  for (const p of FOLD_PAGES) {
    await page.goto(u(p));
    const rows = await page.evaluate(() => [...document.querySelectorAll('details:not(.menu):not(.att-menu) > summary:not(.att-ev summary, .tl-d > summary)')].filter((s) => s.getClientRects().length).map((s) => {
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
  // 0.7.45: under a row of a chain's record the fold is the chevron alone, at the end of its sentence; what a finger meets is 44 px
  await page.goto(u('chains/bitcoin/'));
  const marks = await page.locator('.tl-d > summary').evaluateAll((all) => all.filter((s) => s.getClientRects().length).map((s) => [!!s.querySelector(':scope > .chev'), getComputedStyle(s).listStyleType, s.getBoundingClientRect().height - 2 * parseFloat(getComputedStyle(s, '::after').top) >= 43.5].join()));
  expect(marks.length).toBeGreaterThan(1);
  expect([...new Set(marks)]).toEqual(['true,none,true']);
  // 0.7.31: a peak on /attention/ is a row of a list that opens where it stands; it carries the same chevron, no triangle, and is as tall as a finger needs
  await page.goto(u('attention/'));
  const peaks = await page.locator('.att-ev summary').evaluateAll((all) => all.map((s) => [!!s.querySelector(':scope > .chev'), getComputedStyle(s).listStyleType, s.getBoundingClientRect().height >= 43.5].join()));
  expect(peaks.length).toBeGreaterThan(5);
  expect([...new Set(peaks)]).toEqual(['true,none,true']);
});

// 0.7.33 (24 December, a reader who went from the home page to Compare saw the whole head move): from page to page the head stays put
test('from page to page the head stays put: the title on one line across the menu\'s pages, the sentence under it one step below and in one size', async ({ page, u }) => {
  const at = {};
  for (const p of ['compare/', 'quantum-resistant-blockchains/', 'quantum-resistant-privacy-coins/', 'ethereum-layer-2/', 'milestones/', 'changes/', 'attention/', 'x/', 'official/', 'quantum-threat/', 'topics/', 'did-ai-break-bitcoin/', 'questions/', 'method/', 'data/', 'verify/', 'make/', 'fix/', 'about/', 'listing/']) {
    await page.goto(u(p));
    at[p] = await page.evaluate(() => { const h = [...document.querySelectorAll('#app h1')].find((e) => e.getClientRects().length), r = h.getBoundingClientRect(), n = h.nextElementSibling, lede = n && n.matches('p:not(.pg-date, .note-small)') && n.getClientRects().length ? [Math.round(n.getBoundingClientRect().top - r.bottom), getComputedStyle(n).fontSize].join() : ''; return { x: Math.round(r.left), y: Math.round(r.top + scrollY), lede, up: !!document.querySelector('#app .crumb') }; });
  }
  // 0.7.56: a page under Topics has the way back above its title; 0.7.60: it is an article in a column of its own in the middle: those are compared with each other
  const odd = (k, up) => { const L = Object.entries(at).filter(([, o]) => o.up === up), v = L.map(([, o]) => o[k]).filter((x) => x !== ''), most = v.sort((a, b) => v.filter((x) => x === b).length - v.filter((x) => x === a).length)[0]; return L.filter(([, o]) => o[k] !== '' && o[k] !== most).map(([p, o]) => `${p} ${k}=${o[k]}, the others ${most}`); };
  expect(['x', 'y', 'lede'].flatMap((k) => [...odd(k, false), ...odd(k, true)])).toEqual([]);
});

// the header is drawn before the script runs: when it takes over, nothing in it may move (24 December: the search box was 58 px wider for the first moment of every page)
test('the header stands still when the script takes over', async ({ page, u }) => {
  const look = () => page.evaluate(() => [...document.querySelectorAll('.top .brand, #nav > *, .top .tools > *')].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return { k: e.id || e.className || e.textContent.trim().slice(0, 12), l: r.left, w: r.width }; }));
  for (const p of ['', 'chains/bitcoin/', 'compare/']) {
    await page.route(/\.js(\?|$)/, (r) => r.abort());
    await page.goto(u(p)); const before = await look();
    await page.unroute(/\.js(\?|$)/);
    await page.goto(u(p)); await page.waitForFunction(() => document.documentElement.dataset.app === 'ready'); const after = await look();
    expect(before.length, p).toBeGreaterThan(2); // a phone's home page: the name, the language, the menu
    expect(after.map((a, i) => [a.k, Math.abs(a.l - (before[i] || {}).l) > 2 || Math.abs(a.w - (before[i] || {}).w) > 2]).filter((x) => x[1]).map((x) => x[0]), `/${p}`).toEqual([]);
  }
});

test('no page is wider than the screen on a tablet either (641 to 1180 px)', async ({ page, u, isMobile }) => {
  test.skip(isMobile, 'the widths are set by the test');
  test.setTimeout(240_000);
  const wide = [];
  for (const p of ['', 'milestones/', 'quantum-resistant-blockchains/', 'changes/#stages', 'compare/', 'official/', 'attention/', 'designers/', 'method/', 'chains/bitcoin/', 'data/', 'make/']) {
    await page.goto(u(p));
    for (const w of [641, 700, 768, 820, 900, 1024, 1180]) { await page.setViewportSize({ width: w, height: 800 }); const d = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (d > 0) wide.push(`/${p} at ${w}: ${d} px`); }
  }
  expect(wide).toEqual([]);
});

test('one page-title size, no eyebrow above a title, one back link', async ({ page, u, phone }) => {
  const sizes = new Set();
  for (const p of ['', 'method/', 'about/', 'changes/', 'compare/', 'chains/bitcoin/', 'view/stage-4/', 'designers/', 'attention/', 'x/', 'data/', 'questions/']) {
    await page.goto(u(p));
    if (p || !phone) sizes.add(await page.locator('h1').first() /* 0.7.44: on a phone the home page's question is larger, it is the page's one message */.evaluate((h) => getComputedStyle(h).fontSize));
    expect(await page.locator('#app .eyebrow + h1, #app .eyebrow + h1 + *').count(), p).toBe(0);
  }
  expect([...sizes], 'one H1 size').toHaveLength(1);
  const backs = new Set();
  for (const p of ['compare/bitcoin-vs-ethereum/', 'chains/bitcoin/', 'view/stage-4/']) {
    await page.goto(u(p));
    backs.add(await page.locator('#app .crumb a').first().evaluate((a) => { const c = getComputedStyle(a); return [c.fontSize, c.textDecorationLine, c.color].join(); }));
  }
  expect([...backs], 'one back link style').toHaveLength(1);
});

test('a page with contents marks the section being read, on a phone and a computer', async ({ page, u }) => {
  for (const p of ['about/', 'listing/', 'method/', 'data/']) {
    await page.goto(u(p));
    await expect(page.locator('nav.toc'), p).toBeVisible();
    await page.locator('#app h2').nth(2).scrollIntoViewIfNeeded();
    await page.evaluate(() => scrollBy(0, 300));
    await expect(page.locator('nav.toc a[aria-current="location"]'), p).toHaveCount(1);
  }
});

test('the 404 page has the site header and footer; its buttons are one height', async ({ page, u, phone }) => {
  await page.goto(u('no-such-page/'));
  await expect(page.locator('header.top #lang')).toBeVisible();
  await expect(page.locator(phone ? 'header.top details.menu > summary' : 'header.top #theme')).toBeVisible();
  await expect(page.locator('footer.site .fmain a')).toHaveCount(4);
  const hs = await page.locator('.nf-l:not([hidden]) .btn, .nf-l:not([hidden]) input').evaluateAll((a) => a.map((e) => Math.round(e.getBoundingClientRect().height)));
  expect(new Set(hs).size, hs.join()).toBe(1);
  const before = await page.evaluate(() => document.documentElement.dataset.theme);
  await flipTheme(page);
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).not.toBe(before);
  await flipTheme(page);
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
  expect(await page.evaluate(() => document.documentElement.classList.contains('q-wait'))).toBe(false);
  await page.goto(u('compare/'));
  await expect(page).not.toHaveTitle(lang === 'zh' ? /以太坊、/ : /Ethereum, /);
});

test('/changes/: the page writes its dates one way', async ({ page, u, lang }) => {
  await page.goto(u('changes/'));
  const days = await page.locator('.rel-days .rel-d').allInnerTexts();
  for (const d of days) expect(d.trim(), d).toMatch(lang === 'zh' ? /^(日期：)?\d{4}-\d{2}-\d{2}$/ : /^(Date: )?\d{1,2} [A-Z][a-z]{2} \d{4}$/);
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
  await check('changes/#stages', '.rel-rows .rel-c a'); // their own view since 0.7.33
  await check('data/', '.dcard .more-l');
  await check('method/', 'td > a');
});
