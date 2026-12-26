// 0.7.43: the language button names the other language in its own words: 中文 on an English page, English on a Chinese one, EN where its header is narrow
const { test, expect, pathOf } = require('./helpers');
test('the language button: its words, its size, its full name, and the place kept', async ({ page, u, lang, phone }) => {
  await page.goto(u('chains/ethereum/'));
  const b = page.locator('#lang'), say = lang === 'en' ? '中文' : phone ? 'EN' : 'English';
  expect((await b.innerText()).trim()).toBe(say);
  await expect(b).toHaveAccessibleName(lang === 'en' ? '切换到中文' : 'Switch to English (EN)');
  const r = await b.boundingBox(); if (phone) { expect(r.width).toBeGreaterThanOrEqual(44); expect(r.height).toBeGreaterThanOrEqual(44); }
  await expect(b.locator('svg, img')).toHaveCount(0);
  const line = await page.evaluate(() => { const l = [...document.querySelectorAll('.top .brand, .top .tools > *')].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect()); return { wrap: Math.max(...l.map((x) => x.top)) - Math.min(...l.map((x) => x.bottom)), wide: document.documentElement.scrollWidth - innerWidth }; });
  expect(line.wrap).toBeLessThan(0); expect(line.wide).toBeLessThanOrEqual(0);
  await page.evaluate(() => { const e = document.getElementById('d-ev') || document.querySelectorAll('#app h2')[3]; scrollTo(0, e.getBoundingClientRect().top + scrollY - 200); }); await page.waitForTimeout(400);
  const y = await page.evaluate(() => scrollY / document.documentElement.scrollHeight), was = pathOf(page);
  await b.click(); await expect.poll(() => pathOf(page)).not.toBe(was); await page.waitForSelector('html[data-app="ready"]'); await page.waitForTimeout(1200);
  expect(Math.abs(await page.evaluate(() => scrollY / document.documentElement.scrollHeight) - y)).toBeLessThan(.12);
});
