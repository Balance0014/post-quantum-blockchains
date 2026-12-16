// /make/ in a browser that will not download or copy (an app's own browser, as inside X or Telegram): the finished picture
// is shown as an image with one line, "Press and hold the image to save it", so a long press can save it. The same when a copy
// is refused (the old hint, "use Download", led nowhere there).
const { test, expect } = require('./helpers');
const drawn = (page) => expect(page.locator('#mk-dl')).toBeEnabled({ timeout: 20000 });

test.describe('/make/: saving where Download does not work', () => {
  test('no picture to hold until it is needed; a refused copy shows it as an image with the line', async ({ page, u, lang }) => {
    await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { write: () => Promise.reject(new Error('refused')) }, configurable: true }); window.ClipboardItem = window.ClipboardItem || function () {}; });
    await page.goto(u('make/'));
    await drawn(page);
    await expect(page.locator('#mk-hold')).toBeHidden();
    await page.locator('#mk-copy').click();
    await expect(page.locator('#mk-hold')).toBeVisible();
    await expect(page.locator('#mk-hold figcaption')).toHaveText(lang === 'zh' ? '长按图片即可保存' : 'Press and hold the image to save it');
    await expect(page.locator('#mk-copy')).not.toContainText(/Download|下载/);
    const img = page.locator('#mk-hold-i');
    await expect(img).toHaveAttribute('src', /^blob:/);
    await expect.poll(() => img.evaluate((i) => i.complete && i.naturalWidth)).toBeGreaterThan(300);
    await expect(img).toHaveAttribute('alt', /./);
  });

  test('inside an app browser (X, Telegram) Download also shows the image', async ({ page, u }) => {
    await page.addInitScript(() => { Object.defineProperty(navigator, 'userAgent', { get: () => navigator.appVersion + ' Twitter for iPhone', configurable: true }); });
    await page.goto(u('make/'));
    await drawn(page);
    await expect(page.locator('#mk-hold')).toBeHidden();
    await page.locator('#mk-dl').click();
    await expect(page.locator('#mk-hold')).toBeVisible();
    await expect(page.locator('#mk-hold-i')).toHaveAttribute('src', /^blob:/);
  });

  test('an ordinary browser downloads and does not show the extra image', async ({ page, u }) => {
    await page.goto(u('make/'));
    await drawn(page);
    await page.locator('#mk-dl').click();
    await page.waitForTimeout(300);
    await expect(page.locator('#mk-hold')).toBeHidden();
  });
});
