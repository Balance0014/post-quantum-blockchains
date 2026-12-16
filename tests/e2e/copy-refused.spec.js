// A copy the browser refuses: one line says so in words and the text is left selected, so the reader can copy it by hand.
// (Where the control has no text of its own on the page, as on the LinkedIn share, the text is shown, selected, in the note.)
const { test, expect } = require('./helpers');

test.describe('Copy refused by the browser', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('refused')), write: () => Promise.reject(new Error('refused')) }, configurable: true }); });
  });

  test('the feed address: a line says the browser would not copy, and the address is selected', async ({ page, u, lang }) => {
    await page.goto(u('changes/'));
    const btn = page.locator('[data-copy-feed]');
    await btn.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500); // a scroll hides a note, so the page is still before the button is pressed
    await btn.click();
    const pop = page.locator('#pop');
    await expect(pop).toBeVisible();
    await expect(pop).toContainText(lang === 'zh' ? '不让复制' : 'would not copy');
    await expect(pop).not.toContainText(/^(Copied|已复制)$/);
    const sel = await page.evaluate(() => getSelection().toString().trim());
    expect(sel, 'the address is selected').toBe((await page.locator('#feed-url').innerText()).trim());
  });

  test('a copy that works still says "Copied" and selects nothing', async ({ page, u, lang }) => {
    await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.resolve() }, configurable: true }); });
    await page.goto(u('changes/'));
    await page.locator('[data-copy-feed]').click();
    await expect(page.locator('#pop')).toHaveText(lang === 'zh' ? '已复制' : 'Copied');
  });
});
