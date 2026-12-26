// The reader's place: the language switch, Back and the theme switch keep the reader where they were on the page.
const { test, expect, pathOf } = require('./helpers');

const other = (lang, path) => (lang === 'zh' ? path.replace('/zh/', '/') : path.replace('/post-quantum-blockchains/', '/post-quantum-blockchains/zh/'));
// On /x/ a month can be longer than the first page of posts, so its posts count as places too.
const HEADS = 'main h2, main h3, main .upd-x';
// the page puts the place back in steps while it settles (fonts, lazily drawn sections) for up to 1.6 s
const settled = (page) => page.waitForTimeout(1800);

// scrolls to the middle of the page (a few times: sections drawn lazily change the page's height as they come near), then
// brings the heading nearest the middle of the screen to 40% of the screen, and returns its position among the page's
// headings. The heading is more than a screen down the page, so a page that opened at the top would not show it.
async function middle(page) {
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) / 2));
    await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  }
  const i = await page.evaluate((sel) => {
    const hs = [...document.querySelectorAll(sel)];
    /* (a page under three screens long, such as the milestones page on a phone with its charts folded, has no such heading) */
    const low = document.documentElement.scrollHeight > 3 * innerHeight ? 1.3 * innerHeight : 0;
    let i = -1, best = Infinity;
    hs.forEach((h, j) => { const t = h.getBoundingClientRect().top; if (h.getClientRects().length && !h.closest('details:not([open]), #ha-sq') && t + scrollY > low && Math.abs(t - innerHeight / 2) < best) { best = Math.abs(t - innerHeight / 2); i = j; } });
    if (i >= 0) window.scrollBy(0, hs[i].getBoundingClientRect().top - 0.4 * innerHeight);
    return i;
  }, HEADS);
  expect(i, 'a heading near the middle of the page').toBeGreaterThanOrEqual(0);
  await page.waitForTimeout(300);
  await expect(page.locator(HEADS).nth(i)).toBeInViewport();
  return i;
}

// The same heading in the other language: the nearest id at or above it, and its number among the headings under that id. (Until
// 0.7.30 it was its number on the page; an English chain page now has one question more than the Chinese one, "Is it quantum safe?",
// so every heading after it was compared with its neighbour.) middle() never picks that question, which has no twin.
const nameOf = (page, i) => page.evaluate(([sel, i]) => {
  const h = document.querySelectorAll(sel)[i], box = h.closest('[id]');
  return { id: box.id, n: [...box.querySelectorAll(sel)].indexOf(h) };
}, [HEADS, i]);
const indexOf = (page, k) => page.evaluate(([sel, k]) => {
  const box = document.getElementById(k.id), h = box && (k.n < 0 ? box : box.querySelectorAll(sel)[k.n]);
  return h ? [...document.querySelectorAll(sel)].indexOf(h) : -1;
}, [HEADS, k]);

test.describe('The reader keeps their place', () => {
  for (const path of ['', 'chains/bitcoin/', 'chains/tron/', 'chains/zcash/', 'x/', 'milestones/', 'method/']) {
    test(`The language switch keeps the place: /${path}`, async ({ page, u, lang }) => {
      await page.goto(u(path));
      const from0 = await middle(page), key = await nameOf(page, from0);
      const text = await page.locator(HEADS).nth(from0).innerText();
      const from = pathOf(page);
      await page.locator('#lang').click();
      await page.waitForURL((url) => url.pathname === other(lang, from));
      await settled(page);
      const i = await indexOf(page, key);
      expect(i, `"${text}" (#${key.id}) is on the page in the other language`).toBeGreaterThanOrEqual(0);
      await expect(page.locator(HEADS).nth(i), `"${text}" is still on screen in the other language`).toBeInViewport();
    });
  }

  /* 0.7.42: at one place in twenty the method page took a rule inside a closed fold as its anchor, and the other language opened two sections
     further down. The place is noted here at every step down the page: what it holds on to must be something the reader can see */
  test('What the place is held by is never inside a closed fold', async ({ page, u }) => {
    for (const path of ['method/', 'chains/bitcoin/', 'questions/']) {
      await page.goto(u(path)); await settled(page);
      const { n, bad } = await page.evaluate(async () => { const bad = []; let n = 0;
        for (let y = 40; y < Math.min(document.documentElement.scrollHeight - innerHeight, 9000); y += 37) { window.scrollTo(0, y); if (n++ % 8 === 0) await new Promise((ok) => requestAnimationFrame(ok));
          for (const a of PLACE.snap().a) { const e = a.id && document.getElementById(a.id); if (e && !e.checkVisibility()) bad.push(`${y}: #${a.id}`); } }
        return { n, bad }; });
      expect(n, path).toBeGreaterThan(20); expect(bad, path).toEqual([]);
    }
  });

  test('Back from a chain page lands on the same row, with the filter still on', async ({ page, u, phone, secondLanguage }) => {
    test.skip(secondLanguage, 'no words here: one language is enough');
    await page.goto(u(''));
    if (phone) await page.locator('#fopen').click(); // on a phone the filters live in a sheet
    await page.locator('#fsheet details.moref').evaluate((d) => { d.open = true; });
    await page.locator('.fbtn[data-k="cat"][data-v="needs_upgrade"]').click();
    if (phone) await page.locator('#fsheet .fs-done').click();
    // the table checks its own scroll 0.9 s and 1.8 s after a filter (app.js toTable) and is only stopped by a reader's input, which a script's
    // scrollBy is not: the test waits those checks out, as a reader who scrolls after 2 s does (traced 12-16: a jump of 489 px at +0.9 s)
    await page.waitForTimeout(2200);
    const row = page.locator('#tbody tr.row').nth(phone ? 2 : 5); // a phone shows three rows per group before "Show all" (GROUP_FIRST_M)
    const id = await row.getAttribute('data-id');
    await row.evaluate((r) => window.scrollBy(0, r.getBoundingClientRect().top - innerHeight / 2));
    const at = page.locator(`#tbody tr.row[data-id="${id}"]`);
    // the row's place is measured once the page has stopped moving (sections drawn lazily change the page's height as they come near);
    // measured after a fixed 300 ms, a slow runner took it mid-way and Back was then compared with a place that was never held
    let y = -1;
    await expect.poll(async () => { const now = Math.round((await at.boundingBox()).y); const same = now === y; y = now; return same; }, { intervals: [400], timeout: process.env.CI ? 20000 : 8000 }).toBe(true);
    await at.locator('a[href*="/chains/"]').first().click();
    await page.waitForURL(`**/chains/${id}/`);
    await page.goBack();
    await expect(page.locator('.fbtn[data-k="cat"][data-v="needs_upgrade"]')).toHaveAttribute('aria-pressed', 'true');
    expect(decodeURIComponent(new URL(page.url()).hash)).toContain('cat=needs_upgrade');
    await settled(page);
    await expect(at, 'the row the reader was at is on screen').toBeInViewport();
    expect(Math.abs((await at.boundingBox()).y - y), 'at the same place on screen').toBeLessThan(40);
  });

  test('Back to a chain page from another page lands at the same place', async ({ page, u, secondLanguage }) => {
    test.skip(secondLanguage, 'no words here: one language is enough');
    await page.goto(u('chains/bitcoin/'));
    const i = await middle(page);
    const y = (await page.locator(HEADS).nth(i).boundingBox()).y;
    await page.goto(u('method/'));
    await page.goBack();
    await page.waitForURL('**/chains/bitcoin/');
    await settled(page);
    expect(Math.abs((await page.locator(HEADS).nth(i).boundingBox()).y - y), 'the heading is where it was').toBeLessThan(40);
  });

  test('The skip link still works, and a #name in the address lands on its section', async ({ page, u, secondLanguage }) => {
    test.skip(secondLanguage, 'no words here: one language is enough');
    await page.goto(u('method/'));
    await page.locator('a.skip').focus(); // (WebKit does not move to links with Tab by default)
    await page.keyboard.press('Enter');
    await expect(page.locator('#main')).toBeFocused();
    await page.goto(u('method/#versions'));
    await expect(page.locator('#versions')).toBeInViewport();
  });

  test('The theme switch does not move the page', async ({ page, u, secondLanguage }) => {
    test.skip(secondLanguage, 'no words here: one language is enough');
    await page.goto(u('method/'));
    const i = await middle(page);
    const y = await page.evaluate(() => window.scrollY);
    const top = (await page.locator(HEADS).nth(i).boundingBox()).y;
    await page.locator('#theme').click();
    await page.waitForTimeout(300);
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - y)).toBeLessThan(2);
    expect(Math.abs((await page.locator(HEADS).nth(i).boundingBox()).y - top)).toBeLessThan(2);
  });
});
