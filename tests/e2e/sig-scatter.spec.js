// P108: the signature-size scatter on /designers/ (English and Chinese). A reader can switch
// mainnet/all, spotlight a family, hover a point, lock a point, follow a chain logo, and share.
const { test, expect } = require('./helpers');

test.describe('Signature size scatter', () => {
  test('the chart sits under the NIST standards and above the designers; Raqcoin is reachable', async ({ page, u, lang }) => {
    await page.goto(u('designers/'));
    const std = page.locator('#standards');
    const chart = page.locator('#sig-sizes');
    const who = page.locator('#who');
    await expect(chart).toBeVisible();
    await expect(chart.locator('.sigsz-svg .wm-c-svg')).toHaveCount(0);
    await expect(chart.locator('.sigsz-foot .fig-wm')).toContainText('@balance0014');
    expect(await std.evaluate((e) => e.getBoundingClientRect().top)).toBeLessThan(await chart.evaluate((e) => e.getBoundingClientRect().top));
    expect(await chart.evaluate((e) => e.getBoundingClientRect().top)).toBeLessThan(await who.evaluate((e) => e.getBoundingClientRect().top));
    await expect(page.locator('#sig-sizes-h')).toHaveText(lang === 'zh' ? '三大类算法：公钥和签名有多大' : /public key and the signature/i);
    await expect(page.locator('#sig-sizes')).toContainText(lang === 'zh' ? '非整笔交易体积' : 'not full transaction size');
    await expect(page.locator('#sig-sizes')).not.toContainText(lang === 'zh' ? '算法编码大小' : 'Encoding sizes');
    await expect(page.locator('#sig-sizes')).toContainText(lang === 'zh' ? '公钥（字节）' : 'Public key (bytes)');
    await expect(page.locator('#sig-sizes')).toContainText(lang === 'zh' ? '签名（字节）' : 'Signature (bytes)');
    await expect(page.locator('.sigsz-leg')).toBeVisible();
    const phone = await page.evaluate(() => matchMedia('(max-width:720px)').matches);
    if (phone) await expect(page.locator('p.sigsz-hint-d')).toBeHidden();
    else await expect(page.locator('p.sigsz-hint-d')).toBeVisible();
    await expect(page.locator('details.sigsz-more')).toBeVisible();
    await page.locator('[data-sigszm="all"]').click();
    const raq = page.locator('.sigsz-pt[data-id="raq-rb-16-72-8-48"]');
    await expect(raq).toHaveCount(1);
    await raq.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await raq.locator('.sigsz-dot').click({ force: true });
    const sheet = page.locator('#sigsz-sheet');
    await expect(sheet).toBeVisible();
    const plot = await page.locator('#sigsz-plot').boundingBox(), box = await sheet.boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(plot.y + plot.height);
    await expect(sheet).toContainText(/Rainbow\(16,72,8,48\)|Rainbow（16,72,8,48）/);
    await expect(sheet.locator('a[href$="chains/raqcoin/"]')).toHaveCount(1);
    await expect(sheet.locator('.share-b')).toHaveCount(0);
    const state = await page.evaluate(() => location.hash);
    await sheet.locator('a[href$="chains/raqcoin/"]').click();
    await expect(page).toHaveURL(/chains\/raqcoin\/$/);
    await page.goBack();
    await expect(page.locator('#sigsz-sheet')).toBeVisible();
    expect(await page.evaluate(() => location.hash)).toBe(state);
    await page.locator('#lang').click();
    await expect(page.locator('#sigsz-choice')).toHaveValue('raq-rb-16-72-8-48');
    await page.locator('#sigsz-choice').selectOption('');
    await expect(page.locator('#sigsz-sheet')).toBeHidden();
  });

  test('mainnet toggle hides proposal-only points; share panel opens for the chart', async ({ page, u }) => {
    await page.goto(u('designers/share/sizes/'));
    await expect(page).toHaveURL(/designers\/#sig-sizes$/);
    await expect(page.locator('#sig-sizes')).toBeVisible();
    const mainN = await page.locator('.sigsz-pt').count();
    await page.locator('[data-sigszm="all"]').click();
    const allN = await page.locator('.sigsz-pt').count();
    expect(allN).toBeGreaterThanOrEqual(mainN);
    await page.locator('#sig-sizes .share-b').click();
    const panel = page.locator('#sh-sig-sizes');
    await expect(panel).toBeVisible();
    const x = new URL(await panel.locator('a[data-net="x"]').getAttribute('href'));
    const plotted = await page.evaluate(() => new Set(D.scatter.points.flatMap((point) => Object.values(point.chains).flat())).size);
    expect(x.searchParams.get('text')).toContain(String(plotted));
    expect(new URL(x.searchParams.get('url')).pathname).toMatch(/designers\/share\/sizes\/$/);
    await expect(panel.locator('[data-ready="1"] img')).toBeVisible();
    expect(await panel.locator('img').evaluate((im) => [im.naturalWidth, im.naturalHeight])).toEqual([1200, 630]);
    await expect(panel.locator('.sp-wait')).toBeHidden();
    await page.goBack();
    await expect(panel).toBeHidden();
    await page.goBack();
    await expect(page).toHaveURL(/#sig-sizes$/);
    await expect(page.locator('[data-sigszm="main"]')).toHaveAttribute('aria-pressed', 'true');
    await page.goForward();
    await expect(page.locator('[data-sigszm="all"]')).toHaveAttribute('aria-pressed', 'true');
  });

  test('an offline image leaves a clear failure and a usable share link', async ({ page, u, lang }) => {
    await page.route('**/og/*/designers/share/sizes.png', (route) => route.abort());
    await page.goto(u('designers/#sig-sizes'));
    await page.locator('#sig-sizes .share-b').click();
    const panel = page.locator('#sh-sig-sizes');
    await expect(panel.locator('.sp-error')).toBeVisible();
    await expect(panel.locator('.sp-error')).toContainText(lang === 'zh' ? '图没画出来' : /image/i);
    await expect(panel.locator('[data-sv]')).toBeHidden();
    await expect(panel.locator('[data-cpl]')).toBeVisible();
  });

  test('legend spotlight and isolate, hover crosshair, lock, Escape, and keyboard', async ({ page, u, lang, phone }) => {
    await page.goto(u('designers/#sig-sizes'));
    const chart = page.locator('#sig-sizes');
    await expect(chart).toBeVisible();
    const lattice = page.locator('[data-sigszf="lattice-based"]');
    await expect(lattice).toHaveText(lang === 'zh' ? '格密码' : 'Lattice');
    if (!phone) {
      await lattice.hover();
      await expect(page.locator('.sigsz-pt[data-fam="lattice-based"]').first()).toHaveClass(/sigsz-hot/);
      await expect(page.locator('.sigsz-pt[data-fam="hash-based"]').first()).toHaveClass(/sigsz-dim/);
      await page.locator('#sig-sizes-h').hover();
      await expect(page.locator('.sigsz-pt.sigsz-dim')).toHaveCount(0);
    }
    await lattice.click();
    await expect(lattice).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.sigsz-pt[data-fam="hash-based"]').first()).toHaveClass(/sigsz-dim/);
    await lattice.click();
    await expect(lattice).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.sigsz-pt.sigsz-dim')).toHaveCount(0);

    const pt = page.locator('.sigsz-pt[data-fam="lattice-based"]').first();
    await pt.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    if (!phone) {
      await pt.locator('.sigsz-dot').hover({ force: true });
      const tip = page.locator('#sigsz-tip');
      await expect(tip).toBeVisible();
      await expect(tip).toContainText(lang === 'zh' ? '公钥' : 'Public key');
      await expect(tip).toContainText(lang === 'zh' ? '签名' : 'Signature');
      await expect(page.locator('.sigsz-xh')).not.toHaveAttribute('hidden', /.*/);
    }
    await pt.locator('.sigsz-dot').click({ force: true });
    const sheet = page.locator('#sigsz-sheet');
    await expect(sheet).toBeVisible();
    await expect(pt).toHaveClass(/sigsz-on/);
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();

    await pt.locator('.sigsz-dot').click({ force: true });
    await expect(sheet).toBeVisible();
    const svg = page.locator('.sigsz-svg');
    await svg.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const box = await svg.boundingBox();
    await page.mouse.click(box.x + 8, box.y + box.height / 2);
    await expect(sheet).toBeHidden();

    await pt.focus();
    await expect(pt).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(sheet).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
  });
});
