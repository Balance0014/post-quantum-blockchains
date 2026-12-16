// 0.7.8 §6 (需求_0.7.8_图表和返回键.md): each signature designer has a page of their own at designers/<slug>/, in English and
// Chinese, with a link preview drawn from the same facts. Checked as a reader does it, on the phone and the desktop projects:
// 丁金泰 and Ding reach the same person; the Share menu beside the result gives that page's address; its link preview is the
// person's own card; the page opens on him; every number the card states matches the page; the other language keeps him;
// Back returns to the same search results. /make/ has a Designer style that draws the same card.
const { test, expect } = require('./helpers');

const SITE = 'https://balance0014.github.io/post-quantum-blockchains/';
const local = (h) => h.replace(/^https:\/\/balance0014\.github\.io\/post-quantum-blockchains\//, '');
const search = async (page, q) => { await page.locator('#dzq-i').fill(q); await page.locator('#dzq-i').press('Enter'); };

test.describe('Signature designers: one page each (0.7.8 §6)', () => {
  // 12-16: a designer's Chinese name is shown only where a page of theirs (their own page, their university or a paper) prints the
  // characters, and the page it came from is linked beside it. No guessed characters; English pages show the Latin name alone.
  test('Chinese name beside the Latin one: only with its source, and only in Chinese', async ({ page, u, lang }) => {
    await page.goto(u('designers/jintai-ding/'));
    const h1 = page.locator('h1');
    if (lang === 'zh') {
      await expect(h1.locator('.alt')).toHaveText('丁津泰');
      const src = page.locator('a', { hasText: '中文名出处' });
      await expect(src).toHaveAttribute('href', /^https:\/\/www\.tsinghua\.edu\.cn\//);
    } else {
      await expect(h1).not.toContainText(/[\u4e00-\u9fff]/);
      await expect(page.locator('a', { hasText: /Chinese name from/ })).toHaveCount(0);
    }
    // a designer with no source page shows no Chinese name in either language
    await page.goto(u('designers/'));
    await search(page, 'Peter Schwabe');
    await expect(page.locator('.dz-hits li.card').first()).toBeVisible();
    await expect(page.locator('.dz-hits li.card .alt')).toHaveCount(0);
  });

  test('丁金泰 and Ding reach the same person; Share gives his page; Back returns to the results', async ({ page, u, lang }) => {
    const me = `${SITE}${u('designers/jintai-ding/')}`;
    await page.goto(u('designers/'));
    for (const q of ['丁金泰', '丁津泰', 'Ding', 'jintai ding']) {
      await search(page, q);
      const hit = page.locator('.dz-hits li.card').filter({ hasText: 'Jintai Ding' });
      await expect(hit, q).toHaveCount(1);
      await expect(hit.locator('a.dz-pl'), q).toHaveAttribute('href', new RegExp(`/${u('designers/jintai-ding/')}$`));
    }
    await expect(page).toHaveURL(/designers\/\?q=jintai(%20|\+)ding/);
    /* Share beside the result: the link it copies and posts is his page */
    const hit = page.locator('.dz-hits li.card').filter({ hasText: 'Jintai Ding' });
    await hit.locator('.share-b').click();
    await expect(hit.locator('.share-pop [data-shu]')).toHaveAttribute('data-shu', me);
    await expect(hit.locator('.share-pop [data-net="x"]')).toHaveAttribute('href', new RegExp(encodeURIComponent(me).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    await page.keyboard.press('Escape');
    /* the name opens his page; Back shows the same results again */
    await hit.locator('a.dz-pl').click();
    await expect(page).toHaveURL(new RegExp(`/${u('designers/jintai-ding/')}$`));
    await expect(page.locator('h1')).toHaveText(lang === 'zh' ? 'Jintai Ding 丁津泰' : 'Jintai Ding');
    await page.goBack();
    await expect(page).toHaveURL(/designers\/\?q=jintai(%20|\+)ding/);
    await expect(page.locator('#dzq-i')).toHaveValue('jintai ding');
    await expect(page.locator('.dz-hits li.card').filter({ hasText: 'Jintai Ding' })).toHaveCount(1);
  });

  test("His page: the link preview is his own card, the numbers match, and the other language keeps him", async ({ page, u, lang, request }) => {
    await page.goto(u('designers/jintai-ding/'));
    await expect(page.locator('h1')).toHaveText(lang === 'zh' ? 'Jintai Ding 丁津泰' : 'Jintai Ding');
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', `${SITE}${u('designers/jintai-ding/')}`);
    for (const sel of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) {
      const img = await page.locator(sel).getAttribute('content');
      expect(img, sel).toMatch(new RegExp(`/og/${lang}/designers/jintai-ding\\.png\\?v=[0-9a-f]{10}$`));
      const r = await request.get(local(img));
      expect(r.status(), img).toBe(200);
      const b = await r.body();
      expect([b.readUInt32BE(16), b.readUInt32BE(20)], 'a 1200 x 630 card').toEqual([1200, 630]);
    }
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /^Jintai Ding[:：]/);
    /* the page's numbers */
    const subs = await page.locator('.dzp-list > li').count();
    const chains = await page.locator('.dzp-use > li').evaluateAll((ls) => ls.map((l) => [l.querySelector('a').getAttribute('href').match(/\/chains\/([^/]+)\/$/)[1], +l.querySelector('.badge b').textContent]));
    expect(subs).toBeGreaterThan(0);
    await expect(page.locator('#subs')).toContainText(String(subs));
    /* the card's facts, as the maker draws them for this person (the link preview is drawn from the same job by og_cards.py) */
    await page.goto(u('make/?k=designer&p=jintai-ding'));
    await expect(page.locator('#mk-dl')).toBeEnabled({ timeout: 20000 });
    const card = await page.evaluate(() => { const d = window.PQ.dz.find((x) => x[2] === 'jintai-ding'); return { g: d[3].length, ids: d[4].map((id) => [id, window.PQ.chains.find((c) => c.id === id).stage]) }; });
    expect(card.g, 'submissions on the card').toBe(subs);
    expect(card.ids, 'chains and their stages on the card').toEqual(chains);
    await expect(page.locator('#mk-land')).toHaveAttribute('href', `${SITE}${u('designers/jintai-ding/')}`);
    /* the ready text opens with his name and the number of his designs, and is what his page's Share sends (12-16) */
    const ready = await page.locator('#mk-text').inputValue();
    expect(ready).toMatch(new RegExp(lang === 'zh' ? `^Jintai Ding 参与设计了 ${subs} 套` : `^Jintai Ding helped design ${subs} `));
    /* the other language keeps the person */
    await page.goto(u('designers/jintai-ding/'));
    const sent = await page.locator('#app [data-shu]').first().getAttribute('data-t');
    expect(ready.startsWith(sent), `${sent} / ${ready}`).toBe(true);
    await page.locator('#lang').click();
    await expect(page).toHaveURL(new RegExp(`/${lang === 'zh' ? '' : 'zh/'}designers/jintai-ding/$`));
    await expect(page.locator('h1')).toHaveText(lang === 'zh' ? 'Jintai Ding' : 'Jintai Ding 丁津泰');
  });

  test('/make/ Designer style: pick a person by any spelling, add a name, both sizes draw', async ({ page, u, lang }) => {
    await page.goto(u('make/'));
    await expect(page.locator('#mk-dl')).toBeEnabled({ timeout: 20000 });
    await page.locator('[data-mk="kind"][data-v="designer"]').click();
    await expect(page.locator('#mk-dz-f')).toBeVisible();
    await page.locator('#mk-dz').fill('丁金泰');
    await page.locator('#mk-dz').dispatchEvent('change');
    await expect(page.locator('#mk-dz-n')).toContainText('Jintai Ding');
    await expect(page).toHaveURL(/[?&]k=designer&p=jintai-ding\b/);
    await expect(page.locator('#mk-dl')).toBeEnabled({ timeout: 20000 });
    expect(await page.evaluate(() => [document.getElementById('mk-cv').width, document.getElementById('mk-cv').height])).toEqual([1200, 675]);
    await page.locator('#mk-by').fill('@reader');
    await page.locator('[data-mk="size"][data-v="tg"]').click();
    await expect(page).toHaveURL(/[?&]z=tg&by=%40reader|by=%40reader.*z=tg|z=tg.*by=%40reader/);
    await expect(page.locator('#mk-dl')).toBeEnabled({ timeout: 20000 });
    expect(await page.evaluate(() => [document.getElementById('mk-cv').width, document.getElementById('mk-cv').height])).toEqual([1080, 1080]);
    expect(await page.evaluate(() => window.PQCards.cuts.length), 'nothing cut on the image').toBe(0);
    await page.locator('#mk-dz').fill('Zzqq Nobody');
    await page.locator('#mk-dz').dispatchEvent('change');
    await expect(page.locator('#mk-dz-n')).toHaveText(lang === 'zh' ? '没有这个名字的设计者，请从列表里选' : 'No designer by that name: pick one from the list');
  });
});
