// 0.7.14 (A12): no endless or silent wait on an outside service. The images drawn in the browser need the web fonts; when the font
// service does not answer at all (the request is left hanging), the image still comes within about 6 s, in the system font, and until
// then its box says it is drawing. The page itself never waits on that service.
const { test, expect } = require('./helpers');

const hangFonts = (page) => page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, () => { /* no answer, ever */ });

test.describe('Fonts that never answer', () => {
  test('the attention chart\'s share panel says it is drawing at once, and shows the image within 6 s', async ({ page, u, lang }) => {
    await hangFonts(page);
    await page.goto(u('attention/'), { waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-app', 'ready', { timeout: 6000 }); // the page itself does not wait on the fonts
    await page.locator('.att-fig-h .share-b').click();
    const fig = page.locator('.share-pop:visible .sp-img');
    await expect(fig.locator('.sp-wait')).toHaveText(lang === 'zh' ? '正在画图…' : 'Drawing the image…', { timeout: 1500 });
    await expect(fig).toHaveAttribute('data-ready', '1', { timeout: 6000 });
    await expect(fig.locator('img')).toHaveJSProperty('naturalWidth', 1200);
    expect(await page.evaluate(() => window.PQCards.cuts), 'the layout still fits in the system font').toEqual([]);
  });

  test('the image maker says it is drawing, then draws within 6 s', async ({ page, u, lang }) => {
    await hangFonts(page);
    await page.goto(u('make/?k=chain&c=bitcoin'), { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#mk-wait')).toHaveText(lang === 'zh' ? '正在画图…' : 'Drawing…', { timeout: 6000 });
    await expect(page.locator('#mk-wait')).toBeHidden({ timeout: 6000 });
    expect(await page.evaluate(() => document.getElementById('mk-cv').width)).toBeGreaterThan(1000);
    await expect(page.locator('#mk-dl')).toBeEnabled();
    expect(await page.evaluate(() => window.PQCards.cuts), 'the layout still fits in the system font').toEqual([]);
  });
});
