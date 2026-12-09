// 0.7.5 sharing, checked in both languages (requirement: 需求_0.7.5_分享传播.md):
//  - /make/ draws the image in the page: four styles, two sizes, an optional name; text on a posted image is never under 22 px;
//    the address keeps every choice, so the link reopens the same image; the ready text carries the landing link.
//  - Each single filter and every top-20 pair has a page at a real path (/view/stage-4/, /compare/bitcoin-vs-ethereum/), kept
//    out of search engines; the general pages (/view/?…, /compare/?c=…) show any other combination.
//  - "Report an error" on a chain page opens the existing correction form with the chain and the page already filled in.
//  - A link shared to X or Telegram carries ?via=x / ?via=tg: the landing page counts one visit to /_/from/x/ (or tg) and
//    removes the marker from the address bar. Making an image counts one visit to /_/made/.
const { test, expect } = require('./helpers');

const canvas = (page) => page.evaluate(() => { const c = document.getElementById('mk-cv'); return [c.width, c.height]; });
const drawn = (page) => expect(page.locator('#mk-dl')).toBeEnabled({ timeout: 20000 });

test.describe('Sharing: the image maker, view and compare pages', () => {
  test('/make/ draws each style in both sizes with legible text, and the address reopens the same image', async ({ page, u }) => {
    await page.goto(u('make/'));
    await drawn(page);
    expect(await canvas(page)).toEqual([1080, 1350]);
    for (const [k, extra] of [['tier', ''], ['list', ''], ['compare', '&s=pick&c=bitcoin,ethereum,solana'], ['card', '&s=pick&c=bitcoin']]) {
      for (const z of ['x', 'tg']) {
        await page.goto(u(`make/?k=${k}${extra}&z=${z}`));
        await drawn(page);
        expect(await canvas(page), `${k} ${z}`).toEqual(z === 'x' ? [1080, 1350] : [1080, 1080]);
        expect(await page.evaluate(() => window.PQCards.minFont), `${k} ${z}: smallest text`).toBeGreaterThanOrEqual(22);
        const q = new URL(page.url()).searchParams;
        expect(q.get('k'), 'the style stays in the address').toBe(k);
        if (extra) expect(q.get('c'), 'the chains stay in the address').toBe(extra.split('c=')[1]);
      }
    }
    // a choice made on the page goes into the address; reloading shows the same choice
    await page.goto(u('make/'));
    await drawn(page);
    await page.locator('[data-mk="size"][data-v="tg"]').click();
    await expect(page).toHaveURL(/[?&]z=tg\b/);
    await page.locator('#mk-by').fill('@alice');
    await page.locator('#mk-by').blur();
    await expect(page).toHaveURL(/[?&]by=%40alice\b/);
    await page.reload();
    await drawn(page);
    expect(await canvas(page)).toEqual([1080, 1080]);
    await expect(page.locator('#mk-by')).toHaveValue('@alice');
  });

  test('/make/: the ready text links to the page the image shows, the download is a PNG and counts one image made', async ({ page, u, lang }) => {
    await page.goto(u('make/?k=card&s=pick&c=bitcoin'));
    await drawn(page);
    const site = `https://balance0014.github.io/post-quantum-blockchains/${lang === 'zh' ? 'zh/' : ''}`;
    await expect(page.locator('#mk-text')).toHaveValue(new RegExp(`${site.replace(/\./g, '\\.')}chains/bitcoin/`));
    const x = new URL(await page.locator('#mk-x').getAttribute('href'));
    expect(x.origin + x.pathname).toBe('https://x.com/intent/tweet');
    const dl = page.waitForEvent('download');
    await page.locator('#mk-dl').click();
    expect((await dl).suggestedFilename()).toMatch(/\.png$/);
    await expect(page.locator('iframe[src$="/_/made/"]')).toHaveCount(1);
  });

  test('A filter view has a page of its own at a real path, out of search engines, listing exactly its chains', async ({ page, u }) => {
    await page.goto(u('view/stage-4/'));
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    const n = await page.locator('table.ledger tbody tr').count();
    expect(n).toBeGreaterThan(0);
    await expect(page.locator('h1')).toContainText(String(n));
    // the general page shows the same chains for the same filter
    await page.goto(u('view/?stage=4'));
    await expect(page.locator('table.ledger tbody tr')).toHaveCount(n);
    await page.goto(u('view/top-20/'));
    await expect(page.locator('table.ledger tbody tr')).toHaveCount(20);
  });

  test('A comparison: every top-20 pair at a real path; up to four chains on the general page; removing one updates the link', async ({ page, u }) => {
    await page.goto(u('compare/bitcoin-vs-ethereum/'));
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.locator('table.cmp thead th[scope="col"] a')).toHaveCount(2);
    await page.goto(u('compare/?c=bitcoin,ethereum,solana'));
    await expect(page.locator('table.cmp thead th[scope="col"] a')).toHaveCount(3);
    await page.locator('.chip-x[data-rm="solana"]').click();
    await expect(page).toHaveURL(/[?&]c=bitcoin,ethereum$/);
    await expect(page.locator('table.cmp thead th[scope="col"] a')).toHaveCount(2);
  });

  test('"Report an error" opens the correction form with the chain, the page and its stage filled in', async ({ page, u, lang }) => {
    await page.goto(u('chains/bitcoin/'));
    const href = await page.locator('.appeal a').getAttribute('href');
    const q = new URL(href).searchParams;
    expect(q.get('template')).toBe(lang === 'zh' ? 'correction-zh.yml' : 'correction.yml');
    expect(q.get('project')).toBe('Bitcoin (id: bitcoin)');
    expect(q.get('claim')).toContain(`/post-quantum-blockchains/${lang === 'zh' ? 'zh/' : ''}chains/bitcoin/`);
    await page.goto(u('fix/'));
    await expect(page.locator('.fx-two a[href*="template=new-project"]')).toHaveCount(1);
    await expect(page.locator('.fx-two a[href*="template=correction"]')).toHaveCount(1);
  });

  test('A visit from a link shared to X is counted once and the marker leaves the address bar', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/?via=x'));
    await expect(page).toHaveURL(/\/chains\/bitcoin\/$/);
    await expect(page.locator('iframe[src$="/_/from/x/"]')).toHaveCount(1);
    await page.goto(u('chains/bitcoin/'));
    await expect(page.locator('iframe[src*="/_/from/"]')).toHaveCount(0);
  });
});
