// What search engines and browsers read from each page's head: canonical address, language alternates, structured data and the
// Content-Security-Policy that allows exactly what the page loads.
const { test, expect, pathOf } = require('./helpers');

const PUBLIC = 'https://balance0014.github.io';
const PAGES = ['', 'chains/bitcoin/', 'chains/ethereum/', 'method/', 'about/', 'disclaimer/', 'data/', 'attention/', 'changes/', 'view/', 'compare/', 'compare/bitcoin-vs-ethereum/'];

test.describe('Page head', () => {
  for (const p of PAGES) {
    test(`/${p}: canonical, language alternates and the twin page`, async ({ page, u, lang, request }) => {
      const r = await page.goto(u(p));
      if (r.status() === 404) test.skip(true, `/${p} is not built`);
      const here = pathOf(page); // /post-quantum-blockchains/zh/method/
      expect(await page.locator('link[rel=canonical]').count(), 'exactly one canonical').toBe(1);
      // 0.7.30: /view/ is a tool; the list page answers its question for search engines, so its canonical is that page
      const canon = (h) => PUBLIC + h.replace(/\/view\/$/, '/quantum-resistant-blockchains/');
      expect(await page.locator('link[rel=canonical]').getAttribute('href')).toBe(canon(here));
      const alts = await page.locator('link[rel=alternate][hreflang]').evaluateAll((ls) => Object.fromEntries(ls.map((l) => [l.getAttribute('hreflang'), l.getAttribute('href')])));
      const enPath = here.replace('/post-quantum-blockchains/zh/', '/post-quantum-blockchains/');
      const zhPath = enPath.replace('/post-quantum-blockchains/', '/post-quantum-blockchains/zh/');
      expect(alts.en).toBe(canon(enPath));
      expect(alts['zh-Hans']).toBe(canon(zhPath));
      expect(alts['x-default']).toBe(canon(enPath));
      // the other language's page exists and points back to this one
      const twin = await request.get(new URL(lang === 'zh' ? enPath : zhPath, page.url()).href);
      expect(twin.status()).toBe(200);
      const html = await twin.text();
      expect(html).toContain(`<link rel="canonical" href="${canon(lang === 'zh' ? enPath : zhPath)}">`);
      expect(html).toContain(`hreflang="${lang === 'zh' ? 'zh-Hans' : 'en'}" href="${canon(here)}"`);
    });
  }

  for (const p of ['', 'data/']) {
    test(`/${p || '(home)'}: the structured data parses and describes a Dataset with its license, creator and downloads`, async ({ page, u, lang }) => {
      await page.goto(u(p));
      const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
      expect(blocks.length).toBeGreaterThan(0);
      const ds = blocks.map((b) => JSON.parse(b)).find((j) => j['@type'] === 'Dataset');
      expect(ds, 'a Dataset block').toBeTruthy();
      expect(ds['@context']).toBe('https://schema.org');
      expect(ds.name).toBeTruthy();
      expect(ds.description.length).toBeGreaterThan(40);
      expect(ds.license).toBe('https://creativecommons.org/licenses/by/4.0/');
      expect(ds.creator && ds.creator.name).toBeTruthy();
      expect(ds.url).toBe(PUBLIC + pathOf(page));
      expect(ds.dateModified).toMatch(/^\d{4}-\d{2}-\d{2}/);
      expect(ds.inLanguage).toBe(lang === 'zh' ? 'zh-Hans' : 'en');
      const urls = ds.distribution.map((d) => d.contentUrl);
      expect(urls).toContain(PUBLIC + '/post-quantum-blockchains/data/chains.csv');
      expect(urls).toContain(PUBLIC + '/post-quantum-blockchains/data/chains.json');
      for (const d of ds.distribution) expect(d['@type']).toBe('DataDownload');
    });
  }

  test('a chain page and the other pages carry structured data that parses', async ({ page, u }) => {
    for (const p of ['chains/bitcoin/', 'attention/', 'method/']) {
      await page.goto(u(p));
      for (const b of await page.locator('script[type="application/ld+json"]').allTextContents()) {
        const j = JSON.parse(b);
        expect(j['@type'], p).toBeTruthy();
      }
    }
  });

  test('every page has a Content-Security-Policy that blocks other scripts and sends nothing to other hosts', async ({ page, u }) => {
    for (const p of ['', 'chains/bitcoin/', '404.html']) {
      await page.goto(u(p));
      const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
      expect(csp, p).toMatch(/script-src 'self'/);
      expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
      expect(csp).not.toMatch(/script-src[^;]*'unsafe-eval'/);
      expect(csp).toMatch(/object-src 'none'/);
      expect(csp).toMatch(/base-uri 'self'/);
      expect(csp).toMatch(/connect-src 'self'/);
    }
  });

  test('the policy blocks nothing the pages and their controls use', async ({ page, u, phone }) => {
    await page.addInitScript(() => {
      window.__csp = [];
      document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
    });
    const seen = async () => (await page.evaluate(() => window.__csp)).filter((v) => !/fonts\.(googleapis|gstatic)\.com/.test(v));
    for (const p of ['', 'chains/bitcoin/', 'method/', 'about/', 'data/', 'attention/', 'chains/nope-nope/']) {
      await page.goto(u(p));
      await page.waitForLoadState('load');
      expect(await seen(), `blocked on /${p}`).toEqual([]);
    }
    await page.goto(u(''));
    await page.fill('#check-q', 'eth');
    await expect(page.locator('#check-l')).toBeVisible();
    await page.goto(u('chains/bitcoin/'));
    await page.locator('.dhead .share-b').click();
    await expect(page.locator('#sh-chain')).toBeVisible();
    expect(await seen(), 'blocked after using the controls').toEqual([]);
  });

  test('the privacy sentence about visit counts is on the disclaimer page', async ({ page, u, lang }) => {
    await page.goto(u('disclaimer/'));
    await expect(page.locator('main')).toContainText(lang === 'zh'
      ? '访问统计：我们用 Cloudflare Web Analytics 统计访问量和来源网站。它不用 cookie，不记录你的身份，也不跨网站追踪。'
      : 'Visit statistics: we use Cloudflare Web Analytics to count visits and referring sites. It sets no cookies, does not identify you and does not track you across sites.');
  });
});
