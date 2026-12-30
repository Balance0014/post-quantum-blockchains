// 0.7.60: one search over everything that happened: the box on Updates, the box on Attention and the header's dialog. Which entries come is
// tests/test_news_search.py; here is what a reader does with the box
const { test, expect } = require('./helpers');
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const items = (page) => page.locator('#nw-r .nw-i:visible');

test('Updates: typed words narrow the page at once, stand in the address, and Back and an empty box bring everything again', async ({ page, u, lang }) => {
  await page.goto(u('changes/')); const box = page.locator('#nw-q'), all = page.locator('.page > .stream, .page .stream').first();
  await expect(all).toBeVisible();
  await box.click(); await box.pressSequentially(lang === 'zh' ? '审计' : 'audit', { delay: 30 });
  await expect(items(page).first()).toBeVisible(); await expect(all).toBeHidden();
  await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe(lang === 'zh' ? '审计' : 'audit');
  expect(await noSideScroll(page)).toBe(true);
  const n = await items(page).count(); expect(n).toBeGreaterThan(3);
  await page.reload(); await expect(items(page)).toHaveCount(n); await expect(box).toHaveValue(lang === 'zh' ? '审计' : 'audit'); // a sent address opens the same results
  await items(page).first().locator('.nw-h a').click(); await expect(page).toHaveURL(/\/chains\//);
  await page.goBack(); await expect(items(page)).toHaveCount(n);
  await box.fill(''); await expect(all).toBeVisible(); await expect(page.locator('#nw-r')).toBeHidden();
  await expect.poll(() => new URL(page.url()).search).toBe('');
});

test('The same entries for a word of either language; a letter wrong is read as the coin and said so', async ({ page, u, lang }) => {
  const said = async (q) => { await page.goto(u(`changes/?q=${encodeURIComponent(q)}`)); await expect(items(page).first()).toBeVisible(); return items(page).locator('.nw-t').allTextContents(); };
  expect([...await said('以太坊 钱包')].sort()).toEqual([...await said('ethereum wallet')].sort());
  await said('bitcion'); await expect(page.locator('#nw-r')).toContainText(lang === 'zh' ? '按「比特币」找的' : 'Showing “Bitcoin”');
});

test('A day as people write it gives that day; until the updates are here the page keeps its list (0.7.62)', async ({ page, u, lang }) => {
  let go; const held = new Promise((r) => { go = r; });
  await page.route('**/news.json*', async (r) => { await held; await r.continue(); });
  await page.goto(u('changes/')); const box = page.locator('#nw-q'), all = page.locator('.page > .stream, .page .stream').first();
  const day = await all.locator('time[datetime]').first().getAttribute('datetime'), [y, m, d] = day.slice(0, 10).split('-').map(Number);
  await box.click(); await box.pressSequentially(day.slice(5, 10), { delay: 20 });
  await expect(page.locator('#nw-r')).toContainText(lang === 'zh' ? '正在读全部动态' : 'Loading all updates'); await expect(all).toBeVisible();
  go(); await expect(items(page).first()).toBeVisible(); await expect(all).toBeHidden();
  const n = await items(page).count(), mon = new Date(Date.UTC(y, m - 1, d)).toLocaleString('en', { month: 'short', timeZone: 'UTC' });
  for (const q of [day.slice(0, 10), `${m}月${d}日`, `${mon} ${d}`]) { await box.fill(q); await expect(items(page), q).toHaveCount(n); }
});

test('Nothing found: it says so and gives the newest updates', async ({ page, u, lang }) => {
  await page.goto(u('changes/?q=qwxzvkj')); await expect(page.locator('.nw-no')).toContainText('qwxzvkj'); await expect(items(page).first()).toBeVisible();
  await expect(page.locator('#nw-r h2').last()).toHaveText(lang === 'zh' ? '最新动态' : 'The newest updates');
});

test('Attention: a coin gives its own chart and its posts', async ({ page, u, lang }) => {
  await page.goto(u('attention/')); const box = page.locator('#nw-q'); await box.fill(lang === 'zh' ? '比特币' : 'btc');
  await expect(page.locator('#nw-r #d-x svg')).toBeVisible(); await expect(items(page).first().locator('.nw-w')).toBeVisible();
  expect(await noSideScroll(page)).toBe(true);
});

test('The header\u2019s search finds updates too and leads to all of them', async ({ page, u, lang }) => {
  await page.goto(u('chains/bitcoin/')); await page.locator('#hd-check').click(); const q = lang === 'zh' ? '审计' : 'audit';
  await page.locator('#fd-q').fill(q); await expect(page.locator('#fd-l .fd-nw').first()).toBeVisible();
  const all = page.locator('#fd-l .cl-all[data-url*="changes/?q="]'); await expect(all).toHaveText(lang === 'zh' ? /看全部\s*[\d,]+\s*条动态/ : /All [\d,]+ updates/); await all.click();
  await expect(page).toHaveURL(/changes\/\?q=/); await expect(items(page).first()).toBeVisible();
});

test('Letters come up while a phone types: no key waits', async ({ page, u, phone }) => {
  test.skip(!phone, 'the slow one is the phone');
  await page.goto(u('changes/')); const box = page.locator('#nw-q'); await box.click(); await box.fill('a'); await expect(items(page).first()).toBeVisible();
  const slow = await page.evaluate(async () => { const e = document.getElementById('nw-q'), out = [];
    for (const w of ['b', 'bi', 'bitcoin', 'bitcoin w', 'bitcoin wallet', '审计', 'privacy coin', 'which chains have wallets']) { const t = performance.now(); e.value = w; e.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((ok) => setTimeout(ok, 85)); document.body.offsetHeight; await new Promise((ok) => requestAnimationFrame(ok)); out.push(Math.round(performance.now() - t - 85)); }
    return Math.max(...out); });
  expect(slow).toBeLessThan(400);
});

/* 0.7.60: the chain page's X block, and the theme switch on the narrowest phone */
test('A coin few talk about gets one sentence, not an empty chart; one with posts gets a bar for each day', async ({ page, u, request }) => {
  const ids = ((await (await request.get('data/chains.json')).json()).chains).map((c) => c.id); let few = 0, many = 0;
  for (const id of ids) { const h = await (await request.get(`${u(`chains/${id}/`)}`)).text(), i = h.indexOf('id="d-x"'); if (i < 0) continue;
    const b = h.slice(i, h.indexOf('</section>', i)); if (b.includes('xc-few')) { few++; expect(b, id).not.toContain('<svg viewBox="0 0 6'); } else { many++; expect((b.match(/class="xcbar/g) || []).length, id).toBeGreaterThan(4); } }
  expect(few).toBeGreaterThan(5); expect(many).toBeGreaterThan(20);
});
test('The day and night switch stands in the header of the narrowest phone, nothing over anything', async ({ page, u, phone }) => {
  test.skip(!phone, 'phones only');
  for (const w of [320, 360, 393]) { await page.setViewportSize({ width: w, height: 700 });
    for (const p of ['chains/bitcoin/', '']) { await page.goto(u(p)); const r = await page.evaluate(() => { const b = [...document.querySelectorAll('header.top :is(.brand, #theme, #lang, #hd-check, details.menu > summary)')].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect()).sort((x, y) => x.left - y.left);
      return { over: b.slice(1).filter((x, i) => x.left < b[i].right - 1).length, out: b.some((x) => x.right > innerWidth + 1 || x.left < 0), sw: document.documentElement.scrollWidth <= innerWidth }; });
      expect(r, `${p || 'home'} at ${w}`).toEqual({ over: 0, out: false, sw: true });
      const h = page.locator('html'), was = await h.getAttribute('data-theme'); await page.locator('#theme').click(); await expect(h).not.toHaveAttribute('data-theme', was); } }
});
test('Old addresses of blocks that moved still lead to what they held', async ({ page, u }) => {
  await page.goto(u('chains/bitcoin/#d-hist')); await expect(page.locator('#ha-plan')).toBeInViewport();
  await page.goto(u('chains/raqcoin/#d-sigs')); await expect(page.locator('table.sigtab')).toBeInViewport();
});
test('The strip of sections marks the one being read: the table, the posts, the limits', async ({ page, u }) => {
  await page.goto(u('chains/raqcoin/')); const on = () => page.locator('nav.toc a[aria-current]').getAttribute('href');
  for (const [at, want] of [['table.sigtab', '#ha-sig'], ['#d-x', '#d-x'], ['#d-note', '#d-note']]) {
    await page.locator(at).evaluate((e) => scrollTo({ top: e.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(document.getElementById('ha-sig')).scrollMarginTop), behavior: 'instant' }));
    await expect.poll(on, { message: at }).toBe(want); }
});
test('Compare with one chain left: the list of others does not hold the chain itself', async ({ page, u }) => {
  await page.goto(u('compare/?c=btc')); await expect(page.locator('.cmp-sum tbody tr:visible').first()).toBeVisible();
  await expect(page.locator('.cmp-sum tbody tr:visible a[href$="/chains/bitcoin/"]')).toHaveCount(0);
});
test('How many addresses: the number of the file, its day, a source and how far it was checked; without one the page says why', async ({ page, u, request, lang }) => {
  const doc = await (await request.get('data/usage.json')).json(), no = (n) => n.toLocaleString('en-US');
  for (const id of ['raqcoin', 'zcash', 'nexus', 'algorand', 'bittensor']) { const x = doc.chains[id]; await page.goto(u(`chains/${id}/`)); const b = page.locator('#ha-use');
    await expect(b.locator('.us-n b'), id).toHaveText(no(x.count)); await expect(b.locator('.us-n')).toContainText(x.what[lang].split(' ')[0]);
    expect((await b.innerText()).replace(/[\s\u2060]+/g, ''), id).toContain(doc.checks[x.check][lang].replace(/\s+/g, '')); await expect(b.locator(`a[href="${x.source}"]`)).toHaveCount(x.source_shows_count ? 1 : 0); /* a source is linked only where a reader finds the same number on it */
    await expect(b.locator('svg[role=img]')).toHaveCount(x.history.length >= 14 ? 1 : 0); expect(await noSideScroll(page), id).toBe(true); }
  if (doc.chains.midstate.tip) { await page.goto(u('quantum-resistant-blockchains/')); await expect(page.locator('.us-l li', { hasText: 'Midstate' })).toContainText(doc.chains.midstate.tip[lang]); }
  await page.goto(u('chains/abelian/')); await expect(page.locator('#ha-use')).toContainText(lang === 'zh' ? '隐私链，看不到一共有多少地址' : 'A privacy chain');
  await page.goto(u('chains/bitcoin/')); await expect(page.locator('#ha-use')).toHaveCount(0);
  await page.goto(u('quantum-resistant-blockchains/#addresses')); for (const l of await page.locator('.us-l').all()) { const n = (await l.locator('b').allTextContents()).map((t) => +t.replace(/,/g, '')); expect(n.length).toBeGreaterThan(3); expect(n).toEqual([...n].sort((a, b) => b - a)); }
});
