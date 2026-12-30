// the per-chain "Signature algorithms" table (sig_sets): Raqcoin's six configurations plus legacy and mixed, no sideways page scroll
const { test, expect, openEverything } = require('./helpers');

test.describe('Signature algorithms', () => {
  test('Raqcoin lists every configuration and the page does not scroll sideways', async ({ page, u, lang }) => {
    await page.goto(u('chains/raqcoin/'));
    const rows = page.locator('table.sigtab tbody tr.sig-r');
    await expect(rows).toHaveCount(8);
    await expect(page.locator('#ha-sig table.sigtab')).toBeVisible(); // 0.7.60: the table stands open, right under the lines
    const t = (await page.locator(".sigs").first().innerText()).replace(/ 彩虹/g, ''); // its Chinese name stands between the name and the numbers
    expect(t).toContain('Rainbow(16,72,8,48)');
    expect(t).toContain('Rainbow(16,32,32,32)');
    await expect(page.locator('#ha-sig')).toContainText(lang === 'zh' ? /非标准参数/ : /non-standard parameters/i); // said once, in the lines above the table
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });
  test('one table: no overflow at 390 and 1024, no clipped cell, sizes with their heading, those in use first and the old keys last, in the same style as the others', async ({ page, u }) => {
    for (const w of [390, 1024]) {
      await page.setViewportSize({ width: w, height: 900 });
      await expect.poll(() => page.evaluate(() => !(history.state || {}).pqo)).toBe(true); /* a sheet the last round opened closes on the wider screen with a step back in the history, which would stop the page being opened next */
      await page.goto(u('chains/raqcoin/'));
      /* 0.7.60: nothing is folded: every set is on show */
      const lastOld = await page.evaluate(() => /Rainbow(?: 彩虹)?\(16,32,32,32\)/.test([...document.querySelectorAll('table.sigtab tr.sig-r')].pop().textContent));
      await openEverything(page);
      const r = await page.evaluate(() => {
        const t = document.querySelector('table.sigtab'), box = t.closest('.sigs').getBoundingClientRect();
        const rows = [...t.querySelectorAll('tr.sig-r')];
        const cells = [...t.querySelectorAll('tbody td')];
        return {
          sw: document.documentElement.scrollWidth, iw: innerWidth,
          clipped: cells.filter((c) => c.getBoundingClientRect().right > box.right + 1 || c.scrollWidth > c.clientWidth + 1).length,
          cols: t.querySelectorAll('thead th').length,
          unlabelled: rows.flatMap((x) => [...x.children].slice(1)).filter((c) => !c.dataset.l).length, hidden: rows.filter((x) => !x.getClientRects().length).length,
          styles: new Set(rows.map((x) => getComputedStyle(x.children[0]).backgroundColor)).size, firstDefault: /Rainbow(?: 彩虹)?\(16,72,8,48\)/.test(rows[0].innerText),
          breaks: [...t.querySelectorAll('td')].filter((c) => /^\s*[—–-]\s*$/.test(c.textContent)).length,
        };
      });
      expect(r.sw, 'page width at ' + w).toBeLessThanOrEqual(r.iw);
      expect(r.cols, 'no sizes measured for these sets: no empty columns').toBe(1); expect(r.hidden).toBe(0); expect(r.clipped, 'clipped cells at ' + w).toBe(0); expect(r.unlabelled).toBe(0);
      expect(lastOld).toBe(true); expect(r.styles, 'one background for every row').toBe(1); expect(r.firstDefault).toBe(true); expect(r.breaks).toBe(0);
    }
  });
  test('the summary line is made from the rows; the combination row says both signatures must verify', async ({ page, u, lang }) => {
    await page.goto(u('chains/raqcoin/'));
    const sum = (await page.locator('#ha-sig').innerText()).replace(/\s+/g, ' ');
    expect(sum).toMatch(lang === 'zh' ? /默认 ?Rainbow NIST 第 1 类（16,72,8,48）/ : /Default Rainbow NIST category 1 \(16,72,8,48\)/);
    expect(sum).toMatch(lang === 'zh' ? /旧密钥.*Rainbow\(16,32,32,32\)，2023-02-01 前生成，2022/ : /Old keys Rainbow\(16,32,32,32\), made before 1 February 2023, publicly broken in 2022/);
    expect(sum).toMatch(lang === 'zh' ? /非标准参数；没查到这些参数组?的?公开的?攻击|非标准参数；没查到/ : /[Nn]on-standard parameters; no published break of these parameter sets found/);
    await expect(page.locator('table.sigtab b[data-tip]').filter({ hasText: lang === 'zh' ? '两种抗量子都要（数学基础相同）' : '2 post-quantum signatures (same math)' })).toHaveAttribute('data-tip', lang === 'zh' ? '一笔交易同时带两个签名，两个都通过才有效。' : /both must verify/);
  });
  test('a selected scheme whose parameter set the project has not named is called selected, not non-standard', async ({ page, u, lang }) => {
    await page.goto(u('chains/mantle/')); // proposes FN-DSA (FIPS 206, in development) without naming a set
    const sum = (await page.locator('#ha-sig').innerText()).replace(/\s+/g, ' ');
    expect(sum).toMatch(lang === 'zh' ? /FN-DSA ?（参数没写明） ?：FIPS 206 制定中/ : /FN-DSA \([^)]*\): FIPS 206 /);
    expect(sum).not.toContain(lang === 'zh' ? '非标准参数' : 'on-standard parameters');
  });
  test('a chain without sig_sets shows no table', async ({ page, u }) => {
    await page.goto(u('chains/litecoin/'));
    await expect(page.locator('table.sigtab')).toHaveCount(0);
  });
});

test('pre-standard versions are named as such, with the exact FIPS number only on ML-DSA and SLH-DSA rows', async ({ page, u, lang }) => {
  await page.goto(u('chains/cellframe/')); await openEverything(page);
  const t = await page.locator(".sigs").first().innerText();
  expect(t.replace(/\s+/g, '')).toContain(lang === 'zh' ? '标准前版本（第2轮）' : 'Pre-standard(round2)');
  expect(t.replace(/\s+/g, '')).toContain(lang === 'zh' ? '标准前版本（第3轮）' : 'Pre-standard(round3)');
  expect(t).not.toContain('FIPS 204/205');
  // the three older schemes the node still accepts were never standard drafts of today's names: their rows, the last three, say what became of them; no row above them does
  const own = (await page.locator('.sigs').first().locator('tr.sig-r').allInnerTexts()).map((x) => (lang === 'zh' ? /没有参加 NIST|没有进入第 3 轮|未被选用/ : /never in the NIST|not advanced|not selected/).test(x.replace(/\s/g, ' ')));
  expect(own).toEqual([false, false, false, false, true, true, true]);
  expect((await page.locator('#ha-sig').innerText()).replace(/\s+/g, '')).toMatch(lang === 'zh' ? /Dilithium、Falcon、SPHINCS\+：标准前版本/ : /Dilithium,Falcon,SPHINCS\+:pre-standardversions?/i);
  await page.goto(u('chains/dogecoin/')); await openEverything(page);
  expect(await page.locator('#ha-sig .sigs').innerText()).toContain(lang === 'zh' ? 'NIST 正式标准（FIPS 204）' : 'NIST standard (FIPS 204)');
});

test('every chain with sig_sets shows its table (or the one line when the list is empty), and its lines at the top say no more than the table', async ({ lang }) => {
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
    // 0.7.45: the sentence under the table is gone; what it said stands in the lines at the top (#ha-sig) and, where there is nothing to describe, in the fold
    const line = text((html.match(/<section[^>]*id="ha-sig"[\s\S]*?<\/section>/) || [''])[0]), all = text(html.replace(/<script[\s\S]*?<\/script>/g, ''));
    expect(line, `${id}: no signature lines`).toBeTruthy();
    if (n === 0) {
      // 0.7.29: no post-quantum signature to describe (Nimiq has none, Ozone Chain only claims one), so the one line says so, and the
      // section offers no share (a share of "0 parameter sets" said a standard and break status, and linked to a page never built)
      expect(all, id).toContain(lang === 'zh' ? '未找到可核实的抗量子签名实现' : 'No verifiable post-quantum signature implementation found');
      expect(html.includes('id="sh-sec-d-sigs"'), `${id}: no share of an empty signature section`).toBe(false);
      continue;
    }
expect(html.includes('id="d-sigs"'), id).toBe(true);
    expect(/class="[^"]*\bsigtab\b/.test(html), `${id}: no table`).toBe(true);
    const rows = [...html.matchAll(/<tr class="sig-r[^"]*"[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => text(c[1])));
    expect(rows.length, id).toBe(n);
    if (notLive) { // nothing of it on mainnet: the lines do not say it is, and a project's own claim is called one
      expect(line, `${id}: not on mainnet`).not.toMatch(lang === 'zh' ? /(默认|可选) ?(ML-DSA|SLH-DSA|Falcon|XMSS)/ : /(Default|Optional) (ML-DSA|SLH-DSA|Falcon|XMSS)/);
      if (claims.includes(id)) expect(all, id).toMatch(lang === 'zh' ? /称主网[^。]{0,40}[，；]我们还没有核实/ : /not (yet )?(been )?(confirmed|verified)/);
    }
    if (!/不用签名，用证明|proof, no signature/.test(line)) expect(line, `${id}: whether an attack is published`).toMatch(lang === 'zh' ? /公开的?攻击|被公开攻破/ : /published (attack|break)|publicly broken/);
    // a row never shows one date twice, and no track line is an either-or
    for (const r of rows) {
      const t = r[0] || '';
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

test('Mochimo: its signature on the page, its table, its progress and what the project says on X', async ({ page, u, lang }) => {
  await page.goto(u('chains/mochimo/'));
  await expect(page.locator('#ha-sig')).toContainText('WOTS+');
  await expect(page.locator('#ha-sig table.sigtab')).toBeVisible();
  const progress = page.locator('#d-prog');
  await expect(progress.locator('.timeline .body')).not.toHaveCount(0);
  await expect(progress.locator('.timeline .body a').first()).toBeVisible();
  await expect(progress.locator('.xtalk a[href*="/status/"]').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});
