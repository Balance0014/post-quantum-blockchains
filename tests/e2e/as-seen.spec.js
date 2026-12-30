// 0.7.59: what the Share panel gives is what the reader has on the screen. Every chart's picture was the light archived original at its first range,
// so a reader at night, or one looking at the last three months, saved and sent another picture than the one in front of them. For each chart and both
// themes: the picture in the panel and the one under Download are dark by night and light by day; for the milestones chart in each range: the picture,
// the data and the link are that range's, and the link opens at it.
const { test, expect } = require('./helpers');
const luma = (page, src) => page.evaluate(async (s) => {
  const i = new Image(); i.src = s; await i.decode();
  const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext('2d'); x.drawImage(i, 0, 0);
  const [r, g, b] = x.getImageData(4, Math.round(c.height / 2), 1, 1).data; return Math.round(0.299 * r + 0.587 * g + 0.114 * b);
}, src);
const open = async (page, id) => {
  const f = page.locator(`#${id}`); await f.locator('.fig-sh .share-b').first().evaluate((b) => b.click());
  const p = f.locator('.share-pop'); await expect(p.locator('.sp-img')).toHaveAttribute('data-ready', '1', { timeout: 15_000 });
  const got = await p.evaluate((e) => ({ img: e.querySelector('.sp-img img').src, dl: [...e.querySelectorAll('.sp-dl a')].map((a) => a.href), url: e.querySelector('[data-shu]').dataset.shu }));
  await page.keyboard.press('Escape'); return got;
};
// 0.7.60: the charts are found, not listed: every page of the sitemap (one of each kind) is read, and every Share button on it is a chart's unless it
// stands in LINK. Those give the card of a link, which is dark for everybody, as the one the reader's friend will see. A chart that comes later is in.
const LINK = ['page', 'tb', 'cmp', 'chain', 'view'];

test('Every chart with a Share button of its own: its picture is dark by night and light by day', async ({ page, u, request, lang }) => {
  test.setTimeout(120_000);
  const pre = lang === 'zh' ? 'zh/' : '', all = [...(await (await request.get('sitemap.xml')).text()).matchAll(/<loc>[^<]*?\/post-quantum-blockchains\/([^<]*)<\/loc>/g)].map((m) => m[1]);
  const kinds = new Map();
  for (const p of all.filter((x) => x.startsWith('zh/') === !!pre).map((x) => x.slice(pre.length))) { const k = p.split('/').length > 2 ? `${p.split('/')[0]}/*` : p; if (!kinds.has(k)) kinds.set(k, p); }
  expect(kinds.size, 'the sitemap was read').toBeGreaterThan(15);
  const at = [];
  for (const p of kinds.values()) {
    const ids = [...new Set([...(await (await request.get(u(p))).text()).matchAll(/class="share-b[^>]*aria-controls="sh-([\w-]+)"/g)].map((m) => m[1]))].filter((i) => !LINK.includes(i));
    if (ids.length) at.push([p, ids]);
  }
  expect(at.flatMap(([, i]) => i).length, `charts found: ${JSON.stringify(at)}`).toBeGreaterThanOrEqual(7);
  for (const [p, ids] of at) {
    await page.goto(u(p)); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
    for (const theme of ['light', 'dark']) { // the last one is dark: the next page opens as this one was left
      if (await page.locator('html').getAttribute('data-theme') !== theme) await page.locator('#theme').evaluate((b) => b.click());
      for (const id of ids) {
        await page.locator(`[aria-controls="sh-${id}"]`).evaluate((b) => b.click());
        const pop = page.locator(`#sh-${id}`); await expect(pop.locator('.sp-img'), `${p} ${id}`).toHaveAttribute('data-ready', '1', { timeout: 20_000 });
        const src = await pop.evaluate((e) => [e.querySelector('.sp-img img').src, ...[...e.querySelectorAll('.sp-dl a')].map((a) => a.href).filter((h) => /\.(png|svg)$/.test(h))]); await page.keyboard.press('Escape');
        for (const x of src) { const l = await luma(page, x); if (theme === 'dark') expect(l, `${p} ${id} by night: ${x}`).toBeLessThan(70); else expect(l, `${p} ${id} by day: ${x}`).toBeGreaterThan(200); }
      }
    }
  }
});

test('The milestones chart in each range: its picture, its data and its link are that range\'s, and the link opens at it', async ({ page, u, request }) => {
  await page.goto(u('milestones/')); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
  const seen = new Map();
  for (const r of ['y2', 'all', 'm3']) {
    await page.locator(`[data-rng="${r}"]`).evaluate((b) => b.click());
    const n = await page.locator('#mbody .mc').count(), g = await open(page, 'fig-months');
    const bytes = (await (await request.get(g.img)).body()).toString('base64'); expect([...seen.values()], `${r}: a picture of its own`).not.toContain(bytes); seen.set(r, bytes);
    const csv = (await (await request.get(g.dl.find((h) => h.endsWith('.csv')))).text()).trim().split('\n').slice(1).map((l) => l.split(',').slice(1).reduce((a, x) => a + +x, 0));
    expect(csv, `${r}: the data has the bars on the screen`).toEqual(await page.locator('#mbody .mc').evaluateAll((b) => b.map((x) => +(x.querySelector('.yv') || { textContent: 0 }).textContent)));
    expect(csv.length).toBe(n);
    await page.goto('about:blank'); await page.goto(g.url.split('/post-quantum-blockchains/')[1]); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
    await expect(page.locator(`[data-rng="${r}"]`)).toHaveAttribute('aria-pressed', 'true'); await expect(page.locator('#fig-months')).toBeInViewport(); expect(await page.locator('#mbody .mc').count()).toBe(n);
  }
});

test('Before the page\'s script has come: day and night switch at once, and any other button looks pressed', async ({ page, u, phone }) => {
  let go; const held = new Promise((ok) => { go = ok; });
  await page.route(/assets\/app\.js/, async (r) => { await held; await r.continue(); });
  page.noReadyWait = true; await page.goto(u(''), { waitUntil: 'domcontentloaded' }); const h = page.locator('html');
  await expect(page.locator('#theme')).toBeAttached(); await expect(h).toHaveAttribute('data-theme', 'dark');
  const t = phone ? '#theme-m' : '#theme';
  if (phone) await page.locator('details.menu > summary').click();
  await page.locator(t).click(); expect(await h.getAttribute('data-theme')).toBe('light');
  expect(await page.evaluate(() => [localStorage.getItem('pq-theme'), document.querySelector('meta[name="color-scheme"]').content])).toEqual(['light', 'light']);
  await page.locator(t).click(); expect(await h.getAttribute('data-theme')).toBe('dark'); await page.locator(t).click();
  if (phone) await page.locator('details.menu > summary').click();
  const b = page.locator('.toolbar .share-b').first(); await b.evaluate((x) => x.click()); await expect(b).toHaveClass(/pq-w/);
  go(); await expect(h).toHaveAttribute('data-app', 'ready', { timeout: 20_000 });
  await expect(h, 'and it is not switched back').toHaveAttribute('data-theme', 'light'); await expect(page.locator('.pq-w')).toHaveCount(0); await expect(b).toHaveAttribute('aria-expanded', 'true');
});

// 0.7.60: the same for everything else the reader can switch before sharing
const panel = async (page, scope) => {
  await page.locator(`${scope} .share-b`).first().evaluate((b) => b.click());
  const p = page.locator('.share-pop:not([hidden])'); await expect(p.locator('.sp-img')).toHaveAttribute('data-ready', '1', { timeout: 20_000 });
  const got = await p.evaluate((e) => ({ img: e.querySelector('.sp-img img').src, url: e.querySelector('[data-shu]').dataset.shu, text: e.querySelector('[data-shu]').dataset.t }));
  const texts = await page.evaluate(() => (window.PQCards ? [...window.PQCards.texts] : [])); await page.keyboard.press('Escape'); return { ...got, texts };
};
const own = (url) => url.split('/post-quantum-blockchains/')[1];

test('The size chart: the picture, the text and the link are the group picked, by night and by day', async ({ page, u }) => {
  await page.goto(u('designers/#sig-sizes')); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
  const seen = [];
  for (const m of ['main', 'all']) {
    await page.locator(`[data-sigszm="${m}"]`).evaluate((b) => b.click());
    const g = await panel(page, '#sig-sizes'), n = await page.evaluate((k) => window.PQ.scatter.groups[k].drawn, m);
    expect(g.text, `${m}: the number of chains in the chart`).toMatch(new RegExp(`(^|\\D)${n}(\\D|$)`)); seen.push(g.url);
    expect(await luma(page, g.img)).toBeLessThan(70);
    await page.locator('#theme').evaluate((b) => b.click()); expect(await luma(page, (await panel(page, '#sig-sizes')).img), 'by day').toBeGreaterThan(200); await page.locator('#theme').evaluate((b) => b.click());
  }
  expect(seen[0]).not.toBe(seen[1]);
  await page.goto('about:blank'); await page.goto(own(seen[1])); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
  await expect(page.locator('[data-sigszm="all"]')).toHaveAttribute('aria-pressed', 'true'); await expect(page.locator('#sig-sizes')).toBeInViewport();
});

test('The attention chart: the picture follows night and day and the scale', async ({ page, u }) => {
  await page.goto(u('attention/#v?range=5y')); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
  const bytes = (src) => page.evaluate(async (s) => { const i = new Image(); i.src = s; await i.decode(); const c = document.createElement('canvas'); c.width = 300; c.height = 158; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 300, 158); let h = 0; for (const v of x.getImageData(0, 0, 300, 158).data) h = (h * 31 + v) | 0; return h; }, src);
  const a = await panel(page, '.att-fig-h'); expect(await luma(page, a.img)).toBeLessThan(70); const h1 = await bytes(a.img);
  await page.goto('about:blank'); await page.goto(u('attention/#v?range=5y&log=true')); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
  const b = await panel(page, '.att-fig-h'); expect(await bytes(b.img), 'the log scale is another picture').not.toBe(h1); expect(b.url).toContain('log=true');
  await page.locator('#theme').evaluate((x) => x.click()); expect(await luma(page, (await panel(page, '.att-fig-h')).img), 'by day').toBeGreaterThan(200);
});

test('The list: a filter and an order are both in the link, an order alone too', async ({ page, u }) => {
  for (const q of ['stage=4&sort=name', 'sort=name']) {
    await page.goto('about:blank'); await page.goto(u(`#chains?${q}`)); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
    const ids = () => page.locator('#tbody tr.row').evaluateAll((r) => r.slice(0, 10).map((x) => x.dataset.id)), want = await ids(), g = await panel(page, '.toolbar');
    await page.goto('about:blank'); await page.goto(own(g.url)); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready'); expect(await ids(), g.url).toEqual(want);
  }
});

test('A comparison: its picture prints its own address, and one chain alone is not shared', async ({ page, u }) => {
  await page.goto(u('compare/?c=ethereum,bitcoin')); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
  expect((await panel(page, '.dhead')).texts.join(' ')).toContain('compare/bitcoin-vs-ethereum/');
  await page.goto(u('compare/?c=bitcoin,qrl')); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
  expect((await panel(page, '.dhead')).texts.join(' ')).toContain('compare/?c=btc,qrl');
  await page.locator('[data-rm="qrl"]').click(); await expect(page.locator('[data-rm]')).toHaveCount(1); await expect(page.locator('.dhead .share-b')).toHaveCount(0);
});

test('The link icon of a section leaves the filters and the order in the address', async ({ page, u }) => {
  await page.goto(u('#chains?stage=4&sort=name')); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
  await page.locator('.anchor[data-anchor="charts"]').evaluate((b) => b.click());
  expect(new URL(page.url()).hash).toBe('#chains?stage=4&sort=name');
});
