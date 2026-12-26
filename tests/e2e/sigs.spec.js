// the per-chain "Signature algorithms" table (sig_sets): Raqcoin's six configurations plus legacy and mixed, no sideways page scroll
const { test, expect } = require('./helpers');

test.describe('Signature algorithms', () => {
  test('Raqcoin lists every configuration and the page does not scroll sideways', async ({ page, u, lang }) => {
    await page.goto(u('chains/raqcoin/'));
    const rows = page.locator('table.sigtab tbody tr.sig-r');
    await expect(rows).toHaveCount(8);
    const t = await page.locator(".sigs").first().innerText();
    expect(t).toContain('Rainbow(16,72,8,48)');
    expect(t).toContain('Rainbow(16,32,32,32)');
    expect(t).toMatch(lang === 'zh' ? /非标准参数/ : /Non-standard parameters/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });
  test('one table of six columns: no overflow at 390 and 1024, no clipped cell, a visible label on every phone cell, the legacy row last, in the same style as the others', async ({ page, u }) => {
    for (const w of [390, 1024]) {
      await page.setViewportSize({ width: w, height: 900 });
      await page.goto(u('chains/raqcoin/'));
      const r = await page.evaluate(() => {
        const t = document.querySelector('table.sigtab'), box = t.closest('.sigs').getBoundingClientRect();
        const rows = [...t.querySelectorAll('tr.sig-r')];
        const cells = [...t.querySelectorAll('tbody td')];
        return {
          sw: document.documentElement.scrollWidth, iw: innerWidth,
          clipped: cells.filter((c) => c.getBoundingClientRect().right > box.right + 1 || c.scrollWidth > c.clientWidth + 1).length,
          cols: t.querySelectorAll('thead th').length,
          unlabelled: rows.flatMap((x) => [...x.children]).filter((c) => !c.dataset.l || (innerWidth < 760 && getComputedStyle(c, '::before').content === 'none')).length,
          lastOld: /Rainbow\(16,32,32,32\)/.test(rows[rows.length - 1].innerText), styles: new Set(rows.map((x) => getComputedStyle(x.children[1]).backgroundColor)).size, firstDefault: /Rainbow\(16,72,8,48\)/.test(rows[0].innerText),
          breaks: [...t.querySelectorAll('td')].filter((c) => /^\s*[—–-]\s*$/.test(c.textContent)).length,
        };
      });
      expect(r.sw, 'page width at ' + w).toBeLessThanOrEqual(r.iw);
      expect(r.cols).toBe(6); expect(r.clipped, 'clipped cells at ' + w).toBe(0); expect(r.unlabelled).toBe(0);
      expect(r.lastOld).toBe(true); expect(r.styles, 'one background for every row').toBe(1); expect(r.firstDefault).toBe(true); expect(r.breaks).toBe(0);
    }
  });
  test('the summary line is made from the rows; the combination row says both signatures must verify', async ({ page, u, lang }) => {
    await page.goto(u('chains/raqcoin/'));
    const sum = await page.locator('.sigs-sum').innerText();
    expect(lang === 'zh' ? sum.replace(/\s/g, '') : sum).toMatch(lang === 'zh' ? /新密钥默认用Rainbow。现用7个参数集都是非标准参数，没有已公开的攻击。$/ : /Default: Rainbow\. All 7 current parameter sets are non-standard; none has a published break\.$/);
    await expect(page.locator('table.sigtab b[data-tip]').filter({ hasText: lang === 'zh' ? '复合签名' : 'Composite signature' })).toHaveAttribute('data-tip', lang === 'zh' ? '一笔交易同时带两个签名，两个都通过才有效。' : /both must verify/);
  });
  test('a chain without sig_sets shows no table', async ({ page, u }) => {
    await page.goto(u('chains/litecoin/'));
    await expect(page.locator('table.sigtab')).toHaveCount(0);
  });
});

test('pre-standard versions are named as such, with the exact FIPS number only on ML-DSA and SLH-DSA rows', async ({ page, u, lang }) => {
  await page.goto(u('chains/cellframe/'));
  const t = await page.locator(".sigs").first().innerText();
  expect(t.replace(/\s+/g, '')).toContain(lang === 'zh' ? '标准前版本（第2轮）' : 'Pre-standard(round2)');
  expect(t.replace(/\s+/g, '')).toContain(lang === 'zh' ? '标准前版本（第3轮）' : 'Pre-standard(round3)');
  expect(t).not.toContain('FIPS 204/205');
  expect(t).not.toContain(lang === 'zh' ? '非标准参数' : 'Non-standard parameters');
  expect(t.replace(/\s+/g, '')).toContain(lang === 'zh' ? '现用的3个参数集都是标准前版本，与NIST正式标准不兼容' : 'All3currentparametersetsarepre-standardversions');
  await page.goto(u('chains/dogecoin/'));
  expect(await page.locator('table.sigtab').innerText()).toContain(lang === 'zh' ? 'NIST 正式标准（FIPS 204）' : 'NIST standard (FIPS 204)');
});

test('every chain with sig_sets shows its table (or the one line when the list is empty), and no Chinese summary ends in an ASCII period', async ({ lang }) => {
  // the built HTML on disk, no browser: 96 pages in a browser ran past 90 s on a phone engine
  test.setTimeout(240_000);
  const fs = require('fs'), path = require('path');
  const root = path.join(process.env.SERVE_DIR || path.join(__dirname, '../../_serve'), 'post-quantum-blockchains', lang === 'zh' ? 'zh' : '', 'chains');
  const text = (h) => h.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const ids = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../../data/chains.json'), 'utf8')).chains.filter((c) => Array.isArray(c.sig_sets)).map((c) => [c.id, c.sig_sets.length, c.sig_sets.length > 0 && c.sig_sets.every((r) => ['proposed', 'experimental', 'testnet'].includes(r.role))]);
  // a project says its main network uses them and we could not confirm it (Canton Network, 0.7.42): the page says so, not "not enabled"
  const claims = Object.entries(JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/steps.json'), 'utf8')).chains).filter(([, c]) => c.code && c.code.state === 'running_mainnet_not_verified').map(([id]) => id);
  expect(ids.length).toBeGreaterThan(20);
  for (const [id, n, notLive] of ids) {
    const html = fs.readFileSync(path.join(root, id, 'index.html'), 'utf8');
    const sumM = html.match(/<p class="sigs-sum"[^>]*>([\s\S]*?)<\/p>/);
    expect(sumM, `${id}: no status sentence`).toBeTruthy();
    const sum = text(sumM[1]);
    if (n === 0) {
      // 0.7.29: no post-quantum signature to describe (Nimiq has none, Ozone Chain only claims one), so the one line says so, and the
      // section offers no share (a share of "0 parameter sets" said a standard and break status, and linked to a page never built)
      expect(sum, id).toContain(lang === 'zh' ? '未找到可核实的抗量子签名实现' : 'No verifiable post-quantum signature implementation found');
      expect(html.includes('id="sh-sec-d-sigs"'), `${id}: no share of an empty signature section`).toBe(false);
      continue;
    }
    expect(text((html.match(/<h3[^>]*id="d-sigs"[^>]*>([\s\S]*?)<\/h3>/) || [])[1] || ''), id).toBe(lang === 'zh' ? '签名算法明细' : 'Signature algorithms');
    expect(/class="[^"]*\bsigtab\b/.test(html), `${id}: no table`).toBe(true);
    const rows = [...html.matchAll(/<tr class="sig-r[^"]*"[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => text(c[1])));
    expect(rows.length, id).toBe(n);
    if (notLive) expect(sum, id).toContain(claims.includes(id) ? (lang === 'zh' ? '项目称主网已启用，我们尚未核实' : 'Reported live on mainnet; not confirmed by us') : lang === 'zh' ? '主网尚未启用' : 'Not enabled on mainnet');
    if (lang === 'zh') expect(sum.endsWith('.'), `${id}: ${sum}`).toBe(false);
    expect(/[.。]$/.test(sum), `${id}: summary ends with a full stop: ${sum}`).toBe(true);
    // the 起用 / Since cell (4th column) never shows one date twice, and no track line is an either-or
    for (const r of rows) {
      const t = r[3] || '';
      const days = t.match(/\d{4}-\d{2}-\d{2}/g) || [];
      expect(new Set(days).size, `${id}: the same date twice in: ${t}`).toBe(days.length);
      for (const day of days) expect(t.replace(/\d{4}-\d{2}-\d{2}/g, '').includes(day.slice(0, 7)), `${id}: the month of ${day} is also written beside it: ${t}`).toBe(false);
      if (lang === 'zh') expect((r[0] || '').includes('或'), `${id}: a track line with 或: ${r[0]}`).toBe(false);
    }
  }
});

test('no rendered chain page says "204/205": each standard is named on its own', async ({ lang }) => {
  // the built HTML on disk, no browser: 96 chains in one language take a moment
  const fs = require('fs'), path = require('path');
  const root = path.join(process.env.SERVE_DIR || path.join(__dirname, '../../_serve'), 'post-quantum-blockchains', lang === 'zh' ? 'zh' : '', 'chains');
  const ids = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/chains.json'), 'utf8')).chains.map((c) => c.id);
  expect(ids.length).toBeGreaterThan(90);
  for (const id of ids) expect(fs.readFileSync(path.join(root, id, 'index.html'), 'utf8').includes('204/205'), `${id}: 204/205 on the page`).toBe(false);
});

test('Mochimo shows its algorithm summary and its progress list', async ({ page, u }) => {
  await page.goto(u('chains/mochimo/'));
  await expect(page.locator('#d-algo .algo-fact')).toHaveCount(4);
  await expect(page.locator('#d-algo table.sigtab')).toBeVisible();
  const details = page.locator('#d-algo .algo-details');
  await expect(details.locator('.algo-field-list')).toBeHidden();
  await details.locator('summary').click();
  await expect(details.locator('.algo-field-list')).toBeVisible();
  const progress = page.locator('#d-prog .progress-body');
  await expect(progress.locator('.timeline .body')).not.toHaveCount(0);
  await expect(progress.locator('.timeline .body a').first()).toBeVisible();
  await expect(progress.locator('.prog-watch .progress-context')).toBeVisible();
  await expect(progress.locator('.xtalk')).toBeHidden();
  await progress.locator('.prog-x summary').click();
  await expect(progress.locator('.xtalk a[href*="/status/"]').first()).toBeVisible();
  const share = page.locator('#sh-sec-d-prog');
  await expect(share).toHaveAttribute('data-t', /\$MCM/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});
