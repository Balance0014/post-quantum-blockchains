// The /attention/ weekly chart: a flag on a peak jumps to its row without a script error (the link is inside the SVG, which has
// no .hash); a light tap shows the week's numbers and leaves them until the next tap elsewhere; the arrow keys read the same
// numbers one week at a time. (A script error fails every test through the shared fixture.)
const { test, expect } = require('./helpers');

test.describe('/attention/ chart', () => {
  test('a flag on a peak jumps to its row; no script error', async ({ page, u }) => {
    await page.goto(u('attention/'));
    const flag = page.locator('#att-chart svg a[href^="#"]').first();
    await expect(flag).toHaveCount(1);
    const id = (await flag.getAttribute('href')).slice(1);
    // 0.7.15: the first press shows the card with the event's name; a second press opens its row
    await flag.dispatchEvent('click');
    await expect(page.locator('#att-tip .pqc-e')).toContainText(/\S/);
    await flag.dispatchEvent('click');
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#' + id);
    await expect(page.locator('#' + id)).toBeAttached();
  });

  test('a tap (or a mouse press) shows the week; it stays until the next tap elsewhere', async ({ page, u, phone }) => {
    await page.goto(u('attention/'));
    const chart = page.locator('#att-chart svg');
    await chart.scrollIntoViewIfNeeded();
    const b = await chart.boundingBox(), x = b.x + b.width * 0.6, y = b.y + b.height * 0.5;
    const tip = page.locator('#att-tip');
    if (phone) await page.touchscreen.tap(x, y); else { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); }
    await expect(tip).toBeVisible();
    await expect(tip).toContainText(/\d/);
    // 0.7.15: a press (mouse or finger) pins the card until the next press elsewhere or Escape; on a phone the card has a fixed place under
    // the chart (idle text when nothing is pinned), on a desktop it is beside the line and gone when idle
    await page.waitForTimeout(600);
    await expect(tip).toBeVisible();
    await expect(tip).not.toHaveAttribute('data-idle', /.*/);
    if (!phone) { await page.mouse.move(5, 5); await expect(tip).toBeVisible(); }
    if (phone) await page.touchscreen.tap(x - 40, b.y - 30); else await page.mouse.click(5, 5);
    await expect(tip).toHaveAttribute('data-idle', /.*/);
    if (!phone) await expect(tip).toBeHidden();
  });

  test('the arrow keys read each week: the chart is a keyboard stop with a name', async ({ page, u }) => {
    await page.goto(u('attention/'));
    const box = page.locator('#att-chart');
    await expect(box).toHaveAttribute('tabindex', '0');
    await expect(box).toHaveAttribute('aria-label', /./);
    await box.focus();
    const tip = page.locator('#att-tip');
    await box.press('ArrowLeft');
    await expect(tip).toBeVisible();
    const last = await tip.innerText();
    await box.press('ArrowLeft');
    expect(await tip.innerText(), 'another week').not.toBe(last);
    await box.press('Home');
    const first = await tip.innerText();
    await box.press('End');
    expect(await tip.innerText()).not.toBe(first);
    await box.press('Escape');
    await expect(tip).toHaveAttribute('data-idle', /.*/);
  });
});
