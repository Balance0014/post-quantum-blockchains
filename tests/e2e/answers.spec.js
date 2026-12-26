// 12-16 search and quoting: the home page's one answer block, the chain page's "Is Bitcoin quantum safe?" answer, the status list at
// /view/ and the summary on /compare/. The structured data says what the page shows (the byte-for-byte checks are in
// tests/test_search_answers.py); here the pages are looked at as a reader sees them, on a desktop and a phone, in both languages.
const { test, expect, pathOf } = require('./helpers');

const ld = (page) => page.locator('script[type="application/ld+json"]').allTextContents().then((b) => b.map((x) => JSON.parse(x)));
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

test.describe('Search answers', () => {
  test('Home: one answer block under the first screen, and its FAQ says the same', async ({ page, u, lang }) => {
    await page.goto(u(''));
    const block = page.locator('.hq-ans');
    await expect(block).toHaveCount(1);
    await expect(block.locator('h2')).toHaveText(lang === 'zh' ? '主流链里，今天有几条能用抗量子签名？' : 'How many major chains offer post-quantum signatures today?');
    const faq = (await ld(page)).find((j) => j['@type'] === 'FAQPage');
    expect(faq.mainEntity).toHaveLength(1);
    expect((await block.evaluate((el, zh) => [...el.querySelectorAll('.fig-b > p:not(.hq-go), .fig-b > ul')].map((n) => (n.tagName === 'UL' ? [...n.children].map((li) => li.textContent.trim()).join(zh ? '' : ' ') : n.textContent.trim())).join(zh ? '' : ' '), lang === 'zh')).replace(/\s+/g, ' ').trim()).toBe(faq.mainEntity[0].acceptedAnswer.text);
    // the first screen is as it was: the block starts below it
    const top = await block.evaluate((el) => el.getBoundingClientRect().top);
    expect(top).toBeGreaterThan(page.viewportSize().height);
    // 0.7.28 (老板 12-21 "做减法"): one sentence, the names and one "Full list" link to the answer page; the other links moved to the footer
    await expect(block.locator('.hq-go a')).toHaveCount(1);
    // 0.7.41: the address check is under the coin search, where a holder looks first
    await expect(page.locator('#check .check-a a')).toHaveAttribute('href', /\/quantum-address-check\/$/);
    await expect(page.locator('footer a[href$="/view/"]')).toHaveCount(1);
    await block.locator('.hq-go a').first().click();
    await expect(page).toHaveURL(/\/quantum-resistant-blockchains\/$/);
    expect(await noSideScroll(page)).toBe(true);
  });

  test('Chain page: the searcher\'s question is answered with facts, in the page and in its FAQ', async ({ page, u, lang }) => {
    await page.goto(u('chains/bitcoin/'));
    // 0.7.30: "quantum safe?" is asked in English only; in Chinese the last question is what a holder can do
    const h = lang === 'zh' ? '持币人要做什么' : 'Is Bitcoin quantum safe?', q = lang === 'zh' ? `比特币：${h}` : h; // 0.7.31: a heading that stands under the chain's name on the page has the name before it in the FAQ
    if (lang === 'zh') await expect(page.locator('main')).not.toContainText('量子安全');
    const dt = page.locator('.holder .hs h2', { hasText: h });
    await expect(dt).toBeVisible();
    // the FAQ has the answer's words; the link to the source of a figure (0.7.30: the count of coins with an exposed key) is the page's
    const dd = (await dt.locator('xpath=following-sibling::div[1]').evaluate((el) => { const src = [...el.querySelectorAll('a.bp-src')]; src.forEach((a) => { a.style.display = 'none'; }); const t = el.innerText; src.forEach((a) => { a.style.display = ''; }); return t; })).replace(/\s+/g, ' ').trim();
    const faq = (await ld(page)).find((j) => j['@type'] === 'FAQPage');
    const item = faq.mainEntity.find((x) => x.name === q);
    expect(item.acceptedAnswer.text.replace(/\s+/g, '')).toBe(dd.replace(/\s+/g, ''));
    expect(dd).not.toMatch(/\b(is|are) (quantum[- ])?safe\b|不安全|(?<!不)是安全/i); // "不是安全评级" (not a safety rating) is the allowed disclaimer (0.7.25 wording)
    expect(await noSideScroll(page)).toBe(true);
  });

  // 0.7.31: the questions a holder asks, each with its answer and a source to open; and the privacy-coin page
  for (const id of ['tron', 'monero', 'zcash']) {
    test(`/chains/${id}/: a holder's questions, each answered with a source`, async ({ page, u, lang }) => {
      await page.goto(u(`chains/${id}/`));
      const asks = page.locator('.holder .hs .ask');
      expect(await asks.count()).toBeGreaterThanOrEqual(3);
      for (const a of await asks.all()) {
        await expect(a.locator('h3')).toHaveText(lang === 'zh' ? /？$/ : /\?$/);
        await expect(a.locator('p').first()).toBeVisible();
        expect(await a.locator('.ask-src a[href^="https://"]').count()).toBeGreaterThan(0);
        const s = a.locator('.ask-src a').first();
        expect((await s.getAttribute('aria-label')).length, 'the arrow says which source it opens').toBeGreaterThan(5);
      }
      expect(await noSideScroll(page)).toBe(true);
    });
  }

  test('Privacy coins: the answer comes first, then theft and past payments for each coin; reached from the coin and the list', async ({ page, u, lang }) => {
    const slug = 'quantum-resistant-privacy-coins/';
    await page.goto(u(slug));
    const at = await page.evaluate(() => document.querySelector('[data-desc]').getBoundingClientRect());
    expect(at.top).toBeLessThan(page.viewportSize().height);
    const items = await page.locator('main li').allInnerTexts();
    const n = (re) => items.filter((x) => re.test(x.trim())).length;
    const coins = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../../data/privacy-coins.json'), 'utf8')).coins.length; // every coin on the page, however many the data has
    expect(n(lang === 'zh' ? /^被偷：/ : /^Theft: /)).toBe(coins);
    expect(n(lang === 'zh' ? /^过去的付款：/ : /^Past payments: /)).toBe(coins);
    expect(await noSideScroll(page)).toBe(true);
    for (const from of ['chains/monero/', 'quantum-resistant-blockchains/']) {
      await page.goto(u(from));
      await page.locator(`main a[href$="${slug}"]`).first().click();
      await expect(page).toHaveURL(new RegExp(`${slug}$`));
    }
  });

  // 0.7.30: whoever comes from a search sees the question and its answer before anything else, Share included
  for (const id of ['bitcoin', 'dogecoin', 'zcash', 'qrl', 'zetaphy']) {
    test(`/chains/${id}/: the question, then its answer, on the first screen and before Share; the steps and short answers under their own headings`, { tag: '@fit' }, async ({ page, u, lang }) => {
      await page.goto(u(`chains/${id}/`));
      await expect(page.locator('h1')).toContainText(lang === 'zh' ? '能抗量子吗？' : 'quantum resistant?');
      const ans = page.locator('.dhead .ans');
      await expect(ans).toHaveText(lang === 'zh' ? /^(能|部分能|还不能|尚未确认)，\d{4}-\d{2}-\d{2}\s核对：.+/ : /^(Yes|Partly|Not yet|Not confirmed yet), checked \d{1,2} \w{3} \d{4}: .+/);
      const at = await page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return { h1: r('h1').bottom, top: r('.dhead .ans').top, bottom: r('.dhead .ans').bottom, share: r('.dhead .share-b').top, h: innerHeight }; });
      expect(at.top).toBeGreaterThanOrEqual(at.h1 - 1);
      expect(at.bottom, 'the whole answer is on the first screen').toBeLessThan(at.h);
      expect(at.share, 'Share comes after the answer').toBeGreaterThanOrEqual(at.bottom - 1);
      if (id !== 'zetaphy') { // a chain pending listing shows what is missing instead
        await expect(page.locator('.holder .hs')).toHaveCount(lang === 'zh' ? 2 : 3);
        await expect(page.locator('.answer .wy-s.now .wy-here')).toBeVisible();
        for (const b of await page.locator('.holder .hs .hs-b').all()) expect((await b.innerText()).trim().length).toBeGreaterThan(4);
      }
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
