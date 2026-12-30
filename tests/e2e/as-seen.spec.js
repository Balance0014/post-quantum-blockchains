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
const CHARTS = [['', ['fig-stages', 'fig-years', 'fig-algo']], ['milestones/', ['fig-since', 'fig-months']]];

for (const [p, ids] of CHARTS) test(`${p || 'home'}: a chart's picture is dark by night and light by day`, async ({ page, u }) => {
  await page.goto(u(p)); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
  for (const theme of ['dark', 'light']) {
    if (await page.locator('html').getAttribute('data-theme') !== theme) await page.locator('#theme').evaluate((b) => b.click());
    for (const id of ids) {
      const g = await open(page, id);
      for (const src of [g.img, g.dl.find((h) => h.endsWith('.png')), g.dl.find((h) => h.endsWith('.svg'))]) {
        const l = await luma(page, src);
        if (theme === 'dark') expect(l, `${id} by night: ${src}`).toBeLessThan(70); else expect(l, `${id} by day: ${src}`).toBeGreaterThan(200);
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
