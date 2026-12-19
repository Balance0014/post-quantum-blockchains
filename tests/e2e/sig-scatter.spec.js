// P108: the signature-size scatter on /designers/ (English and Chinese). A reader can switch
// mainnet/all, open a point, follow a chain logo, and open the share panel.
const { test, expect } = require('./helpers');

test.describe('Signature size scatter', () => {
  test('the chart sits under the NIST standards and above the designers; Raqcoin is reachable', async ({ page, u, lang }) => {
    await page.goto(u('designers/'));
    const std = page.locator('#standards');
    const chart = page.locator('#sig-sizes');
    const who = page.locator('#who');
    await expect(chart).toBeVisible();
    expect(await std.evaluate((e) => e.getBoundingClientRect().top)).toBeLessThan(await chart.evaluate((e) => e.getBoundingClientRect().top));
    expect(await chart.evaluate((e) => e.getBoundingClientRect().top)).toBeLessThan(await who.evaluate((e) => e.getBoundingClientRect().top));
    await expect(page.locator('#sig-sizes-h')).toHaveText(lang === 'zh' ? '三大类算法：公钥和签名有多大' : /public key and the signature/i);
    await expect(page.locator('#sig-sizes')).toContainText(lang === 'zh' ? '不是交易大小' : 'not transaction sizes');
    await expect(page.locator('#sig-sizes')).toContainText(lang === 'zh' ? '公钥（字节）' : 'Public key (bytes)');
    await expect(page.locator('#sig-sizes')).toContainText(lang === 'zh' ? '签名（字节）' : 'Signature (bytes)');
    await expect(page.locator('.sigsz-leg')).toBeVisible();
    const phone = await page.evaluate(() => matchMedia('(max-width:720px)').matches);
    await expect(page.locator(phone ? 'p.sigsz-hint-m' : 'p.sigsz-hint-d')).toBeVisible();
    await expect(page.locator(phone ? 'p.sigsz-hint-d' : 'p.sigsz-hint-m')).toBeHidden();
    await page.locator('[data-sigszm="all"]').click();
    const raq = page.locator('.sigsz-pt[data-id="raq-rb-16-72-8-48"]');
    await expect(raq).toHaveCount(1);
    await raq.click();
    const sheet = page.locator('#sigsz-sheet');
    await expect(sheet).toBeVisible();
    if (!(await page.evaluate(() => matchMedia('(max-width:720px)').matches))) {
      const plot = await page.locator('#sigsz-plot').boundingBox(), box = await sheet.boundingBox();
      expect(box.x, 'the detail panel sits beside the chart on a desktop').toBeGreaterThan(plot.x + plot.width - 8);
    }
    await expect(sheet).toContainText(/Rainbow\(16,72,8,48\)|Rainbow（16,72,8,48）/);
    await expect(sheet.locator('a[href$="chains/raqcoin/"]')).toHaveCount(1);
    await sheet.locator('a[href$="chains/raqcoin/"]').click();
    await expect(page).toHaveURL(/chains\/raqcoin\/$/);
  });

  test('mainnet toggle hides proposal-only points; share panel opens for the chart', async ({ page, u }) => {
    await page.goto(u('designers/#sig-sizes'));
    await expect(page.locator('#sig-sizes')).toBeVisible();
    const mainN = await page.locator('.sigsz-pt').count();
    await page.locator('[data-sigszm="all"]').click();
    const allN = await page.locator('.sigsz-pt').count();
    expect(allN).toBeGreaterThanOrEqual(mainN);
    await page.locator('#sig-sizes .share-b').click();
    await expect(page.locator('#sh-sig-sizes')).toBeVisible();
  });
});
