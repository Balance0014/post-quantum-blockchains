// 12-16 search and quoting: the home page's one answer block, the chain page's "Is Bitcoin quantum safe?" answer, the status list at
// /view/ and the summary on /compare/. The structured data says what the page shows (the byte-for-byte checks are in
// tests/test_search_answers.py); here the pages are looked at as a reader sees them, on a desktop and a phone, in both languages.
const { test, expect, pathOf } = require('./helpers');

const ld = (page) => page.locator('script[type="application/ld+json"]').allTextContents().then((b) => b.map((x) => JSON.parse(x)));
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

test.describe('Search answers', () => {
  test('Home: the address check is under the coin search, the list by stage in the footer', async ({ page, u }) => {
    await page.goto(u(''));
    // 0.7.45: the block that said the list page's answer once more is gone
    await expect(page.locator('.hq-ans')).toHaveCount(0);
    await expect(page.locator('footer a[href$="/view/"]')).toHaveCount(1);
    expect(await noSideScroll(page)).toBe(true);
    await page.locator('#check .check-a a').first().click(); // 0.7.41: where a holder looks first
    await expect(page).toHaveURL(/\/quantum-address-check\/$/);
  });

  // 0.7.45: a chain page answers four questions (which stage, which signatures, what next, what happened), facts with a source; its FAQ asks the same
  for (const id of ['bitcoin', 'tron', 'monero', 'zcash']) {
    test(`/chains/${id}/: the four questions are answered with facts, in the page and in its FAQ`, async ({ page, u, lang }) => {
      await page.goto(u(`chains/${id}/`));
      for (const s of ['#ha-plan', '#ha-sig', '#ha-next', '#d-prog']) await expect(page.locator(`${s} h2`).first(), s).toBeVisible();
      expect(await page.locator('#ha-plan a[target="_blank"]').count(), 'the stage has a source').toBeGreaterThan(0);
      const faq = (await ld(page)).find((j) => j['@type'] === 'FAQPage').mainEntity;
      expect(faq.map((x) => x.name).filter((q) => (lang === 'zh' ? /？$/ : /\?$/).test(q))).toHaveLength(3);
      const words = (await page.locator('.answer').innerText()).replace(/[\s\u2060↗]+/g, '');
      // each value the FAQ names is on the page: the signature in use, word for word
      const sig = await page.locator('#ha-sig dd').first().innerText();
      expect(faq[1].acceptedAnswer.text.replace(/[\s\u2060]+/g, '')).toContain(sig.replace(/[\s\u2060↗]+/g, ''));
      expect(words).not.toMatch(/\b(is|are)(quantum-?)?safe\b|不安全|(?<!不)是安全|量子安全/i);
      expect(await noSideScroll(page)).toBe(true);
    });
  }

  test('Chain text links use the heading of the section they open', async ({ page, u, lang }) => {
    const ids = ['pearl', 'starknet', 'nervos-ckb', 'xrp-ledger'];
    if (lang === 'zh') ids.push('bnb-chain');
    for (const id of ids) {
      await page.goto(u(`chains/${id}/`));
      if (id === 'bnb-chain') {
        const fold = page.locator('#d-note details');
        if (!(await fold.evaluate((d) => d.open))) await fold.locator('summary').click();
      }
      const links = page.locator('.answer a.wy-a[href="#d-prog"], .nt-b a.wy-a[href="#d-prog"]');
      const heading = page.locator('#d-prog h2');
      await expect(heading, id).toHaveCount(1);
      const text = await heading.innerText();
      expect(await links.count(), id).toBeGreaterThan(0);
      for (const link of await links.all()) await expect(link, id).toHaveText(text);
      await links.first().click();
      await expect(page).toHaveURL(/#d-prog$/);
      await expect(heading, id).toBeInViewport();
    }
  });

  test('Privacy coins: the answer comes first, then theft and past payments for each coin; reached from the coin and the list', async ({ page, u, lang }) => {
    const slug = 'quantum-resistant-privacy-coins/';
    await page.goto(u(slug));
    const at = await page.evaluate(() => document.querySelector('[data-desc]').getBoundingClientRect());
    expect(at.top).toBeLessThan(page.viewportSize().height);
    const items = await page.locator('main li').allInnerTexts();
    const n = (re) => items.filter((x) => re.test(x.trim())).length;
    const coins = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../../data/privacy-coins.json'), 'utf8')).coins.length; // every coin on the page, however many the data has
    expect(n(lang === 'zh' ? /^付款签名：/ : /^Payments: /)).toBe(coins);
    expect(n(lang === 'zh' ? /^过去的付款：/ : /^Past payments: /)).toBe(coins);
    expect(await noSideScroll(page)).toBe(true);
    for (const from of ['chains/monero/', 'quantum-resistant-blockchains/']) {
      await page.goto(u(from));
      await page.locator(`main a[href$="${slug}"]`).first().click();
      await expect(page).toHaveURL(new RegExp(`${slug}$`));
    }
  });

  // 0.7.45: whoever comes from a search sees the coin's name, its stage and the day it was checked first, then how far it is and what it signs with
  for (const id of ['bitcoin', 'dogecoin', 'zcash', 'qrl', 'zetaphy']) {
    test(`/chains/${id}/: the name and the stage on the first screen, then how far it is and which signatures`, { tag: '@fit' }, async ({ page, u, lang }) => {
      await page.goto(u(`chains/${id}/`));
      await expect(page.locator('.dhead .badge').first()).toBeInViewport();
      await expect(page.locator('.dhead .meta')).toContainText(lang === 'zh' ? /\d{4}-\d{2}-\d{2}/ : /\d{1,2} \w{3} \d{4}/);
      const at = await page.evaluate(() => { const t = (s) => document.querySelector(s).getBoundingClientRect().top; return [t('h1'), t('#ha-plan'), t('#ha-sig'), t('#d-prog')]; });
      expect(at, 'in this order down the page').toEqual([...at].sort((a, b) => a - b));
      await expect(page.locator('.answer .wy-s.now .wy-here')).toBeVisible();
      for (const b of await page.locator('#ha-sig dd').all()) expect((await b.innerText()).trim().length).toBeGreaterThan(2);
      expect(await noSideScroll(page)).toBe(true);
    });
  }

  test('Status list: every chain once, by what a holder can do, dated in its intro; filters still give the table', async ({ page, u, lang }) => {
    await page.goto(u('view/'));
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(page.locator('p.vw-d')).toContainText(/2026/);
    const groups = page.locator('.vw-g');
    expect(await groups.count()).toBeGreaterThanOrEqual(4);
    const n = await page.locator('.vw-g .vw-list li, .vw-g .early tbody tr').count();
    const total = (await page.evaluate(() => window.PQ.chains.length));
    expect(n).toBe(total);
    await expect(page.locator('table.ledger')).toHaveCount(0);
    expect(await noSideScroll(page)).toBe(true);
    // a link goes to the chain page
    const first = page.locator('.vw-g .vw-list a').first();
    const href = await first.getAttribute('href');
    await first.click();
    expect(pathOf(page)).toBe(href);
    // with a filter in the address the page is still the table of exactly those chains
    await page.goto(u('view/?stage=4'));
    expect(await page.locator('table.ledger tbody tr').count()).toBeGreaterThan(0);
    await expect(page.locator('.vw-g')).toHaveCount(0);
  });

  test('Compare: the largest chains side by side before anything is picked, each pair a link to a page with a table', async ({ page, u }) => {
    await page.goto(u('compare/'));
    const sum = page.locator('.cmp-sum');
    await expect(sum).toBeVisible();
    expect(await sum.locator('tbody tr').count()).toBe(6);
    expect(await sum.locator('.cmp-pairs a').count()).toBe(15);
    expect(await noSideScroll(page)).toBe(true);
    await sum.locator('.cmp-more summary').click(); // the pair links sit behind one line
    await sum.locator('.cmp-pairs a').first().click();
    await expect(page.locator('table.cmp thead th[scope="col"] a')).toHaveCount(2);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/); // 0.7.30: a page to share, out of search
    // picking a chain still works as before
    await page.goto(u('compare/?c=bitcoin,ethereum'));
    await expect(page.locator('table.cmp thead th[scope="col"] a')).toHaveCount(2);
  });
});
