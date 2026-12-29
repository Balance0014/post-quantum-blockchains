// 0.7.44: a page that only leads on (a share address, an address that moved) keeps where the reader came from. Before, the chain page behind
// /chains/zcash/share/progress/ saw our own site as the referrer and no ?via=, so every visit from a shared link was counted nowhere.
const { test, expect } = require('./helpers');

const LEADS = [['chains/zcash/share/progress/', /chains\/zcash\/#d-prog$/], ['chains/bitcoin/share/sigs/', /chains\/bitcoin\/#/], ['view/view-broken/', /chains\/raqcoin\/$/],
  ['use/', /data\/#license$/], ['notes/', /edge-cases\/#lattice-2026-11-30$/], ['notes/lattice-papers-2026-11-30/', /edge-cases\/#lattice-2026-11-30$/], ['v/0.7.33/', /verify\/\?id=v0\.7\.33$/]];
const FROM = [['?via=x', null, 'x'], ['?via=mail', null, 'mail'], ['', 'https://t.co/abc', 'x'], ['', 'https://t.me/', 'tg'], ['', 'https://www.linkedin.com/', 'linkedin'], ['', null, null]];

const CODES = ['x', 'tg', 'mail', 'linkedin', 'research', 'author', 'team', 'news', 'xtag', 'xreply', 'reddit', 'docs', 'video', 'chat'];

test.describe('Where a reader came from', () => {
  // 0.7.45: every letter and post has a word of its own, so the owner can tell which of them brings readers
  test('Every ?via= word counts one visit to its own marker, from a chain page and from a share address; an unknown word counts none', async ({ page, u, request, baseURL }) => {
    test.slow();
    const hits = [];
    page.on('request', (r) => { const m = r.url().match(/\/_\/from\/([a-z]+)\/$/); if (m) hits.push(m[1]); });
    for (const p of ['chains/bitcoin/', 'chains/zcash/share/progress/']) for (const v of [...CODES, 'letter']) {
      hits.length = 0;
      await page.goto(u(p) + '?via=' + v).catch(() => {});
      await expect(page, `${p} ${v}`).toHaveURL(/chains\/(bitcoin\/|zcash\/#d-prog)$/);
      await page.waitForLoadState('load');
      if (v !== 'letter') await expect.poll(() => hits.join(), `${p} ${v}`).toBe(v);
      await page.waitForTimeout(250);
      expect(hits, `${p} ${v}`).toEqual(v === 'letter' ? [] : [v]);
    }
    for (const v of CODES) expect((await request.get(baseURL.replace(/zh\/$/, '') + `_/from/${v}/`)).status(), v).toBe(200);
  });


  for (const [p, to] of LEADS) test(`/${p} hands it on: counted once, and the reader lands where the address says`, async ({ page, u }) => {
    test.slow();
    const hits = [];
    page.on('request', (r) => { const m = r.url().match(/\/_\/from\/([a-z]+)\/$/); if (m) hits.push(m[1]); });
    for (const [q, referer, want] of FROM) {
      hits.length = 0;
      await page.goto(u(p) + q, referer ? { referer } : {}).catch(() => {}); // the page is left before it has loaded
      await expect(page, `${q || referer || 'opened directly'}: where it lands, without the marker`).toHaveURL(to);
      await page.waitForLoadState('load');
      if (want) await expect.poll(() => hits.join(), `${q || referer}: counted`).toBe(want);
      await page.waitForTimeout(300);
      expect(hits, `${q || referer || 'opened directly'}: counted once at most`).toEqual(want ? [want] : []);
    }
  });

  test('Every page of the site that leads on does it the same way', async ({ request, baseURL }) => {
    for (const p of ['badges/', 'badges/zh/', 'use/', 'zh/use/', 'zh/notes/', 'zh/view/view-broken/', 'zh/v/0.7.33/', 'zh/chains/zcash/share/progress/', 'chains/zcash/share/progress/']) {
      const h = await (await request.get(baseURL.replace(/zh\/$/, '') + p)).text();
      expect(h, p).toContain("u.searchParams.set('via',v);location.replace(u.href)");
    }
  });
});
