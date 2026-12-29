// 0.7.31 (P215): the comparison opens with the steps of each chain side by side, one line per stage; then the target date, the signatures, the coins
// already held and the audit. What is the same for all is dimmed and says so; a cell that is not what most chains have is marked. A chain added or
// removed moves the columns smoothly: transform and opacity, 200 ms at most, nothing under reduced motion.
const { test, expect } = require('./helpers');

const ladders = (page) => page.evaluate(() => [...document.querySelectorAll('table.cmp tbody tr:first-child td')].map((td) => ({ id: td.dataset.c, h: Math.round(td.querySelector('.lad').getBoundingClientRect().height),
  now: [...td.querySelectorAll('.lad > li')].findIndex((li) => li.classList.contains('now')) + 1, n: td.querySelectorAll('.lad > li').length,
  colour: ((e) => e && getComputedStyle(e).backgroundColor)(td.querySelector('.lad .now .no')), badge: getComputedStyle(td.querySelector('.badge')).backgroundColor })));

test.describe('Compare: the steps, the marked differences and the moving columns', () => {
  test('The Stage row has the five steps of each chain, the present one in the colour of its badge, and the two long rows are gone', async ({ page, u }) => {
    await page.goto(u('compare/?c=bitcoin,ethereum,near,algorand'));
    const first = page.locator('table.cmp').first().locator('tbody tr').first();
    await expect(first.locator('th')).toHaveText(/Stage|阶段/);
    await expect(first.locator('td .badge')).toHaveCount(4);
    const r = await ladders(page), stages = await page.evaluate(() => ['bitcoin', 'ethereum', 'near', 'algorand'].map((id) => D.chains.find((c) => c.id === id).stage));
    expect(r.map((x) => x.id)).toEqual(['bitcoin', 'ethereum', 'near', 'algorand']);
    r.forEach((x, i) => { expect(x.n).toBe(5); expect(x.now, x.id).toBe(stages[i]); expect(x.colour, x.id).toBe(x.badge); });
    const heads = await page.locator('table.cmp').first().locator('tbody th').allTextContents();
    expect(heads.join('|')).not.toMatch(/Use today|Next to watch|今天能用|下一步看什么/);
    const ROWS = [/^(Stage|阶段)/, /^(Target date|目标日期)/, /^(Signatures|签名)$/, /^(Signatures per payment|一笔转账要几种签名)/, /^(Coins you already hold|原来的币怎么办)/, /^(Outside audit|这部分代码的外部审计)/, /^(Exposure data|公钥暴露数据)/];
    expect(heads.map((h) => ROWS.findIndex((r) => r.test(h.trim())))).toEqual(ROWS.map((_, i) => i)); // 0.7.52: named, not counted
    for (const id of ['near', 'algorand']) await expect(page.locator(`table.cmp td[data-c="${id}"] svg`).first(), `${id}: how the coins already held move`).toBeVisible();
  });

  test('A row that says the same for all is dimmed and says so; in the others the cells that differ are marked', async ({ page, u, phone, lang }) => {
    await page.goto(u('compare/?c=bitcoin,near,algorand'));
    const rows = await page.locator('table.cmp').first().locator('tbody tr').evaluateAll((trs) => trs.map((tr) => ({ eq: tr.classList.contains('eq'), t: tr.querySelector('th').textContent, v: [...tr.querySelectorAll('td')].map((td) => [td.textContent.trim(), td.classList.contains('df')]) })));
    for (const r of rows.slice(1, -1)) {
      const vs = r.v.map((x) => x[0]), same = new Set(vs).size === 1;
      expect(r.eq, r.t).toBe(same);
      if (same) expect(r.t).toMatch(lang === 'zh' ? /都一样/ : /Same for selected chains/);
      const cnt = (t) => vs.filter((x) => x === t).length, most = Math.max(...vs.map(cnt)), tie = new Set(vs.filter((t) => cnt(t) === most)).size > 1;
      r.v.forEach(([t, df]) => expect(df, `${r.t}: ${t}`).toBe(!same && (tie || cnt(t) < most)));
    }
    expect(rows[0].v.map((x) => x[1]), 'one at stage 2, two at stage 4').toEqual([true, false, false]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'no sideways scroll').toBe(true);
    expect(await page.locator('table.cmp').first().evaluate((t) => t.scrollWidth <= t.parentElement.clientWidth + 1)).toBe(true);
    if (phone) { const [a, b] = await page.locator('table.cmp').first().locator('tbody tr').first().locator('td').evaluateAll((ts) => ts.map((t) => t.getBoundingClientRect().top)); expect(Math.abs(a - b), 'two chains side by side on a phone').toBeLessThan(2); }
  });

  test('On a phone each cell is named by its chain; the static pair pages have the steps too', async ({ page, u, phone }) => {
    await page.goto(u('compare/bitcoin-vs-ethereum/'));
    expect((await ladders(page)).map((x) => x.id)).toEqual(['bitcoin', 'ethereum']);
    test.skip(!phone, 'phone only');
    expect(await page.locator('table.cmp tbody tr').first().locator('td').first().evaluate((e) => getComputedStyle(e, '::before').content)).toMatch(/Bitcoin|比特币/);
  });

  test('Adding a chain: the others glide and the new column fades in, within 200 ms, with transform and opacity only; then nothing is left on the cells', async ({ page, u, secondLanguage }) => {
    test.skip(secondLanguage, 'no words here: one language is enough');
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

  test('Removing a chain: its column fades out first, the rest close the gap; reduced motion changes it at once with no style left', async ({ page, u, secondLanguage }) => {
    test.skip(secondLanguage, 'no words here: one language is enough');
    await page.goto(u('compare/?c=bitcoin,ethereum,near'));
    // the fading class is on the column for only 100 ms: the page itself writes down when it came and how many columns there were then (asking from outside misses it on a slow machine)
    await page.evaluate(() => { window.__out = []; new MutationObserver((ms) => ms.forEach((m) => { if (m.target.matches('table.cmp thead th.cmp-out')) window.__out.push([m.target.dataset.c, document.querySelectorAll('table.cmp thead th[data-c]').length]); })).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] }); });
    await page.locator('[data-rm="ethereum"]').click();
    await expect(page.locator('table.cmp thead th[data-c]')).toHaveCount(2);
    expect(await page.evaluate(() => window.__out), 'it fades').toContainEqual(['ethereum', 3]);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => document.querySelectorAll('table.cmp [data-c][style]:not([style=""])').length)).toBe(0); // Chromium may leave an empty style attribute behind: it styles nothing
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(() => { window.__n = 0; new MutationObserver((ms) => ms.forEach((m) => { if (m.target.closest && m.target.closest('table.cmp') && m.attributeName === 'style') window.__n++; if (m.target.classList && m.target.classList.contains('cmp-out')) window.__n++; })).observe(document.body, { subtree: true, attributes: true }); });
    await page.locator('[data-rm="near"]').click();
    await expect(page.locator('table.cmp thead th[data-c]')).toHaveCount(0); // one chain left: the page asks for another
    expect(await page.evaluate(() => window.__n)).toBe(0);
  });
});
