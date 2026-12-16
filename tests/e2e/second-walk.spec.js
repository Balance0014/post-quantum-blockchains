// 12-16 second walk, small things: every line of a chain's evidence list has its bullet (a flex list item loses it); /official/ says
// when the deadlines were last checked, from the data's own date; /v/ and a version page do not scroll sideways with the text at 200%.
const { test, expect } = require('./helpers');

test.describe('Second walk: small things', () => {
  test('a chain page\'s evidence list: every line is a list item with its bullet', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/'));
    const rows = await page.locator('ul.src').first().evaluate((ul) => [...ul.children].map((li) => getComputedStyle(li).display));
    expect(rows.length).toBeGreaterThan(3);
    expect(rows.filter((d) => d !== 'list-item'), 'lines without a bullet').toEqual([]);
  });

  test('/official/ says when the deadlines were checked, the date in the data', async ({ page, u, lang, request }) => {
    const data = await (await request.get(`http://127.0.0.1:${process.env.E2E_PORT || 8090}/post-quantum-blockchains/data/authority-deadlines.json`)).json();
    await page.goto(u('official/'));
    const line = page.locator('.of-chk');
    await expect(line).toHaveCount(1);
    const [y, m, d] = data.checked_at.split('-').map(Number);
    await expect(line).toContainText(lang === 'zh' ? new RegExp(`${data.checked_at}|${y}\\s*年\\s*${m}\\s*月\\s*${d}\\s*日`) : new RegExp(`${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`));
  });

  for (const p of ['v/', 'v/0.7.11/']) {
    test(`/${p} does not scroll sideways with the text at 200%`, async ({ page, u, phone }) => {
      test.skip(phone, 'the width is set by the test itself');
      await page.setViewportSize({ width: 390, height: 800 });
      await page.goto(u(p));
      await page.addStyleTag({ content: 'html{font-size:200% !important}' });
      await page.waitForTimeout(300);
      const w = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
      expect(w[0], `page width ${w[0]} against ${w[1]}`).toBeLessThanOrEqual(w[1]);
    });
  }
});
