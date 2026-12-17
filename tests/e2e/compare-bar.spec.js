// 0.7.16: the comparison's first row shows each chain's stage as the six-step bar in the site's stage colours (who is further, at
// once), and a chain added or removed moves the columns smoothly: transform and opacity, 200 ms at most, nothing under reduced motion.
const { test, expect } = require('./helpers');

const bars = (page) => page.evaluate(() => [...document.querySelectorAll('table.cmp tbody tr:first-child td')].map((td) => {
  const b = td.querySelector('.bar6'), on = [...b.querySelectorAll('i.on')];
  return { id: td.dataset.c, n: b.children.length, on: on.length, label: b.getAttribute('aria-label'), role: b.getAttribute('role'), colour: on.length ? getComputedStyle(on[on.length - 1]).backgroundColor : '' };
}));

test.describe('Compare: the bar row and the moving columns', () => {
  test('The Stage row is the six-step bar of each chain with its pill and source link, as many lit as its stage, in the colour of its stage badge', async ({ page, u }) => {
    await page.goto(u('compare/?c=bitcoin,ethereum,near,algorand'));
    const first = page.locator('table.cmp tbody tr').first();
    await expect(first.locator('th')).toHaveText(/Stage|阶段/); // one row: the bar, the pill and the source link together
    await expect(page.locator('table.cmp tbody th', { hasText: /How far|走到哪一步/ })).toHaveCount(0);
    await expect(first.locator('td .badge')).toHaveCount(4);
    const r = await bars(page);
    expect(r.map((x) => x.id)).toEqual(['bitcoin', 'ethereum', 'near', 'algorand']);
    const stages = await page.evaluate(() => ['bitcoin', 'ethereum', 'near', 'algorand'].map((id) => D.chains.find((c) => c.id === id).stage));
    r.forEach((x, i) => { expect(x.n).toBe(6); expect(x.on, x.id).toBe(stages[i] + 1); expect(x.role).toBe('img'); expect(x.label).toMatch(/\d/); });
    // the colour is the stage's own: the badge in the next row has it
    const badge = await page.evaluate(() => [...document.querySelectorAll('table.cmp tbody tr:first-child td .badge')].map((b) => getComputedStyle(b).backgroundColor));
    r.forEach((x, i) => expect(x.colour, x.id).toBe(badge[i]));
    // two chains at the same stage look the same, one further looks further
    expect(r[2].on).toBeGreaterThan(r[0].on);
  });

  test('The static pair pages have the row too', async ({ page, u }) => {
    await page.goto(u('compare/bitcoin-vs-ethereum/'));
    expect((await bars(page)).length).toBe(2);
  });

  test('On a phone each bar is named by its chain', async ({ page, u, phone }) => {
    test.skip(!phone, 'phone only');
    await page.goto(u('compare/?c=bitcoin,near'));
    const td = page.locator('table.cmp tbody tr').first().locator('td').first();
    await expect(td).toBeVisible();
    expect(await td.evaluate((e) => getComputedStyle(e, '::before').content)).toMatch(/Bitcoin|比特币/);
    expect((await td.locator('.bar6').boundingBox()).width).toBeGreaterThan(60);
  });

  test('Adding a chain: the others glide and the new column fades in, within 200 ms, with transform and opacity only; then nothing is left on the cells', async ({ page, u }) => {
    await page.goto(u('compare/?c=bitcoin,ethereum'));
    await page.evaluate(() => {
      window.__log = [];
      new MutationObserver((ms) => ms.forEach((m) => { if (m.target.closest && m.target.closest('table.cmp') && m.attributeName === 'style') window.__log.push([m.target.dataset.c || '', m.target.getAttribute('style')]); })).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style'] });
    });
    const input = page.locator('#cmp-q');
    await input.fill(await page.evaluate(() => name(D.chains.find((c) => c.id === 'near'))));
    await input.blur();
    await expect(page.locator('table.cmp thead th[data-c]')).toHaveCount(3);
    await page.waitForTimeout(450);
    const log = await page.evaluate(() => window.__log);
    const styles = log.map((x) => x[1]).join(' ');
    expect(styles, 'something moved or faded').toMatch(/transform|opacity/);
    // only transform and opacity, never longer than 200 ms
    for (const [, s0] of log) {
      const s = s0 || ''; // the attribute is taken off when the ride ends
      for (const m of s.matchAll(/transition:\s*([^;]+)/g)) { expect(m[1]).toMatch(/^(transform|opacity) \d+ms/); expect(+m[1].match(/(\d+)ms/)[1]).toBeLessThanOrEqual(200); }
      expect(s).not.toMatch(/\b(left|top|width|height|margin)\s*:/);
    }
    expect(await page.evaluate(() => document.querySelectorAll('table.cmp [data-c][style]').length), 'nothing left behind').toBe(0);
  });

  test('Removing a chain: its column fades out first, the rest close the gap; reduced motion changes it at once with no style left', async ({ page, u }) => {
    await page.goto(u('compare/?c=bitcoin,ethereum,near'));
    // the fading class is on the column for only 100 ms: the page itself writes down when it came and how many columns there were then (asking from outside misses it on a slow machine)
    await page.evaluate(() => { window.__out = []; new MutationObserver((ms) => ms.forEach((m) => { if (m.target.matches('table.cmp thead th.cmp-out')) window.__out.push([m.target.dataset.c, document.querySelectorAll('table.cmp thead th[data-c]').length]); })).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] }); });
    await page.locator('[data-rm="ethereum"]').click();
    await expect(page.locator('table.cmp thead th[data-c]')).toHaveCount(2);
    expect(await page.evaluate(() => window.__out), 'it fades').toContainEqual(['ethereum', 3]);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => document.querySelectorAll('table.cmp [data-c][style]').length)).toBe(0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(() => { window.__n = 0; new MutationObserver((ms) => ms.forEach((m) => { if (m.target.closest && m.target.closest('table.cmp') && m.attributeName === 'style') window.__n++; if (m.target.classList && m.target.classList.contains('cmp-out')) window.__n++; })).observe(document.body, { subtree: true, attributes: true }); });
    await page.locator('[data-rm="near"]').click();
    await expect(page.locator('table.cmp thead th[data-c]')).toHaveCount(0); // one chain left: the page asks for another
    expect(await page.evaluate(() => window.__n)).toBe(0);
  });
});
