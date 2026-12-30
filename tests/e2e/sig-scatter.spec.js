// P108: the signature-size scatter on /designers/ (English and Chinese). A reader can switch
// mainnet/all, spotlight a family, hover a point, lock a point, follow a chain logo, and share.
const { test, expect } = require('./helpers');

test.describe('Signature size scatter', () => {
  // 0.7.31 (P204): the chart accounts for every chain of the chosen button: in the chart, or named under it with the reason
  test('the chart and the list under it hold every chain of the button', async ({ page, u, lang }) => {
    await page.goto(u('designers/'));
    const box = page.locator('#sig-sizes');
    for (const mode of ['main', 'all']) {
      const btn = box.locator(`[data-sigszm="${mode}"]`);
      await btn.click();
      const n = +(await btn.textContent()).match(/\d+/)[0];
      const [drawn, named] = (await page.locator('#sigsz-num').textContent()).match(/\d+/g).map(Number);
      expect(drawn + named, mode).toBe(n);
      // the numbers are what the page draws: the chains behind the dots, and the names in the list (the folded ones too)
      const seen = await page.evaluate((m) => { const dots = [...document.querySelectorAll('.sigsz-pt')].map((g) => D.scatter.points.find((p) => p.id === g.dataset.id));
        const inChart = new Set(dots.flatMap((p) => m === 'main' ? p.chains.mainnet : Object.values(p.chains).flat()));
        const ids = [...document.querySelectorAll('#sigsz-out .chs a')].map((a) => a.getAttribute('href').match(/\/chains\/([^/]+)/)[1]);
        return { chart: inChart.size, list: ids.length, twice: ids.filter((i, k) => inChart.has(i) || ids.indexOf(i) !== k), all: new Set([...inChart, ...ids]).size,
          noMark: [...document.querySelectorAll('#sigsz-out .chs a')].filter((a) => !a.querySelector('.cic')).length,
          sums: [...document.querySelectorAll('.sigsz-why')].map((w) => [+w.querySelector('b > span:last-child').textContent.match(/\d+/)[0], w.querySelectorAll('.chs a').length]) }; }, mode);
      expect(seen.chart, mode).toBe(drawn);
      expect(seen.list, mode).toBe(named);
      expect(seen.all, mode).toBe(n);
      expect(seen.twice, mode).toEqual([]);
      expect(seen.noMark, mode).toBe(0);
      for (const [a, b] of seen.sums) expect(a).toBe(b);
    }
    // only checking such a signature is not using it (Stellar, Cosmos)
    await box.locator('[data-sigszm="main"]').click();
    expect(await page.evaluate(() => D.scatter.points.filter((p) => p.chains.mainnet.some((i) => i === 'stellar' || i === 'cosmos')).length)).toBe(0);
    // "Show N more" opens the rest in place
    await box.locator('[data-sigszm="all"]').click();
    const none = box.locator('[data-why="none"]'), more = none.locator('[data-fold]');
    const shut = await none.locator('li:visible a').count();
    await more.click();
    expect(await none.locator('li:visible a').count()).toBe(shut + +(await more.getAttribute('data-n')));
    // a project's own parameters carry a white ring, and the legend says what it means
    await expect(box.locator('.sigsz-ownk')).toContainText(lang === 'zh' ? '白圈：项目自己定的参数' : "White ring: the project's own parameters");
    expect(await page.evaluate(() => [...document.querySelectorAll('.sigsz-pt:not(.sigsz-ref)')].filter((g) => !!g.querySelector('.sigsz-own') !== D.scatter.points.find((p) => p.id === g.dataset.id).own).length)).toBe(0);
// the families named are the data's (0.7.31: a chain now proposes an isogeny-based signature, so that one left the sentence)
    const un = await page.evaluate(() => D.scatter.unused.slice(0, 2).map((f) => L('nfam')[f]));
    expect(un.length).toBeGreaterThan(0);
    const say = await box.locator('.sigsz-unused').textContent();
    expect(say).toMatch(lang === 'zh' ? /^.+?等几类：\d+\s条链里没有一条在用。$/ : /^.+ and other families: none of the \d+ chains uses them\.$/);
    for (const f of un) expect(say).toContain(f);
  });

  test('the chart sits under the NIST standards and above the designers; Raqcoin is reachable', async ({ page, u, lang }) => {
    await page.goto(u('designers/'));
    const std = page.locator('#standards');
    const chart = page.locator('#sig-sizes');
    const who = page.locator('#who');
    await expect(chart).toBeVisible();
    // the watermark is in the plot (0.7.31, P206), not in the note under the chart, which is the chart's own caveat
    await expect(chart.locator('.sigsz-svg .wm-c-svg')).toHaveCount(1);
    await expect(chart.locator('.sigsz-foot')).not.toContainText('@balance0014');
    expect(await std.evaluate((e) => e.getBoundingClientRect().top)).toBeLessThan(await chart.evaluate((e) => e.getBoundingClientRect().top));
    expect(await chart.evaluate((e) => e.getBoundingClientRect().top)).toBeLessThan(await who.evaluate((e) => e.getBoundingClientRect().top));
    await expect(page.locator('#sig-sizes-h')).toHaveText(lang === 'zh' ? '抗量子签名：公钥和签名有多大' : /public key and the signature/i);
    await expect(page.locator('#sig-sizes')).toContainText(lang === 'zh' ? '非整笔交易体积' : 'not full transaction size');
    await expect(page.locator('#sig-sizes')).not.toContainText(lang === 'zh' ? '算法编码大小' : 'Encoding sizes');
    await expect(page.locator('#sig-sizes')).toContainText(lang === 'zh' ? '公钥（字节）' : 'Public key (bytes)');
    await expect(page.locator('#sig-sizes')).toContainText(lang === 'zh' ? '签名（字节）' : 'Signature (bytes)');
    await expect(page.locator('.sigsz-leg')).toBeVisible();
    const phone = await page.evaluate(() => matchMedia('(max-width:720px)').matches);
    await expect(page.locator('.sigsz p.note-small').filter({ visible: true })).toHaveCount(2); // 0.7.31 (P204): one line above the chart (what the numbers mean) and the caveat under it; the hover hint went
    await expect(page.locator('details.sigsz-more')).toBeVisible();
    await page.locator('[data-sigszm="all"]').click();
    const raq = page.locator('.sigsz-pt[data-id="raq-rb-16-72-8-48"]');
    await expect(raq).toHaveCount(1);
    await raq.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await raq.locator('.sigsz-dot').click({ force: true });
    const sheet = page.locator('#sigsz-sheet');
    await expect(sheet).toBeVisible();
    // 0.7.25: a desktop shows the card beside the dot, over the chart; a phone slides it up from the bottom of the screen
    const plot = await page.locator('#sigsz-plot').boundingBox();
    await expect(sheet).toHaveClass(phone ? /sigsz-bs/ : /sigsz-pop/);
    await expect(sheet).toHaveAttribute('role', 'dialog');
    if (phone) {
      await expect(sheet).toHaveClass(/sigsz-in/);
      const vh = await page.evaluate(() => innerHeight);
      await expect.poll(async () => { const b = await sheet.boundingBox(); return Math.abs(b.y + b.height - vh); }).toBeLessThan(2);
    } else {
      const b = await sheet.boundingBox(), d = await raq.locator('.sigsz-dot').boundingBox();
      expect(b.y).toBeLessThan(plot.y + plot.height);
      expect(b.x >= d.x + d.width || b.x + b.width <= d.x).toBe(true); // beside the dot, never over it
    }
    await expect(sheet).toContainText(/Rainbow\(16,72,8,48\)|Rainbow（16,72,8,48）/);
    await expect(sheet.locator('a[href$="chains/raqcoin/"]')).toHaveCount(1);
    await expect(sheet.locator('.share-b')).toHaveCount(0);
    const state = await page.evaluate(() => location.hash);
    await sheet.locator('a[href$="chains/raqcoin/"]').click();
    await expect(page).toHaveURL(/chains\/raqcoin\/$/);
    await page.goBack();
    await expect(page.locator('#sigsz-sheet')).toBeVisible();
    expect(await page.evaluate(() => location.hash)).toBe(state);
    // by keyboard: a click outside closes the card (desktop), and the phone's sheet covers the page behind it
    await page.locator('#lang').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#sigsz-choice')).toHaveValue('raq-rb-16-72-8-48');
    await page.locator('#sigsz-sheet [data-sigszx]').click();
    await expect(page.locator('#sigsz-sheet')).toBeHidden();
  });

  test('A family picked goes with the link: whoever opens it finds it picked, with the group beside it', async ({ page, u }) => {
    for (const all of [false, true]) {
      await page.goto(u('designers/'));
      if (all) await page.locator('[data-sigszm="all"]').click();
      await page.locator('[data-sigszf="hash-based"]').click();
      await page.locator('#sig-sizes .share-b').click();
      const url = new URL(new URL(await page.locator('#sh-sig-sizes a[data-net="x"]').getAttribute('href')).searchParams.get('url'));
      expect(url.pathname).toMatch(all ? /designers\/share\/sizes-all\/$/ : /designers\/share\/sizes\/$/);
      expect(url.searchParams.get('family')).toBe('hash-based');
      await page.goto('about:blank');
      await page.goto(u(url.pathname.replace(/^\/post-quantum-blockchains\/(zh\/)?/, '') + url.search));
      await expect(page).toHaveURL(all ? /designers\/#v\?sizes=all&family=hash-based$/ : /designers\/#v\?family=hash-based$/);
      await expect(page.locator('[data-sigszf="hash-based"]')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator(`[data-sigszm="${all ? 'all' : 'main'}"]`)).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('#sig-sizes')).toBeInViewport();
    }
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
    expect(new URL(x.searchParams.get('url')).pathname).toMatch(/designers\/share\/sizes-all\/$/); // 0.7.60: the group picked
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
    await page.route(/assets\/cards\.js/, (route) => route.abort()); // 0.7.60: the picture is drawn here, for the group picked
    await page.goto(u('designers/#sig-sizes'));
    await page.locator('#sig-sizes .share-b').click();
    const panel = page.locator('#sh-sig-sizes');
    await expect(panel.locator('.sp-wait')).toBeVisible();
    await expect(panel.locator('.sp-wait')).toContainText(lang === 'zh' ? '图没画出来' : /image/i);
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
      await expect(page.locator('.sigsz-xh')).toHaveClass(/(^| )on( |$)/);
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
    // a desktop: an empty spot of the chart; a phone: the dimmed page above the sheet (the sheet may cover the chart's middle)
    if (phone) await page.mouse.click(20, 20); else await page.mouse.click(box.x + 8, box.y + box.height / 2);
    await expect(sheet).toBeHidden();

    await pt.focus();
    await expect(pt).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(sheet).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
  });

  test('0.7.25: a desktop card closes on a click outside; a phone sheet closes on a tap outside and on a swipe down', async ({ page, u }) => {
    await page.goto(u('designers/'));
    const phone = await page.evaluate(() => matchMedia('(max-width:720px)').matches);
    const pt = page.locator('.sigsz-pt').first(), sheet = page.locator('#sigsz-sheet');
    await pt.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await pt.locator('.sigsz-dot').click({ force: true });
    await expect(sheet).toBeVisible();
    if (!phone) {
      await page.locator('#sig-sizes-h').click();
      await expect(sheet).toBeHidden();
      return;
    }
    await expect(sheet).toHaveClass(/sigsz-in/);
    await page.mouse.click(20, 20); // the dimmed page above the sheet
    await expect(sheet).toBeHidden();
    await pt.locator('.sigsz-dot').click({ force: true });
    await expect(sheet).toHaveClass(/sigsz-in/);
    const b = await sheet.boundingBox();
    await sheet.evaluate((el, b) => {
      // WebKit has no Touch constructor: a plain event carrying the touch list the sheet reads
      const t = window.__t1 = (type, y) => { const ev = new Event(type, { bubbles: true, cancelable: true }); Object.defineProperty(ev, 'touches', { value: type === 'touchend' ? [] : [{ identifier: 1, target: el, clientX: 100, clientY: y }] }); el.dispatchEvent(ev); };
      t('touchstart', b.y + 20); t('touchmove', b.y + 34); t('touchmove', b.y + 20 + b.height / 5);
    }, b);
    // 0.7.63: like the other sheets: a finger that stops a fifth of the way down and is lifted after a rest puts it back, half the way closes it
    await page.waitForTimeout(150); await sheet.evaluate(() => window.__t1('touchend', 0));
    await page.waitForTimeout(400); await expect(sheet).toHaveClass(/sigsz-in/); await expect(sheet).toBeVisible();
    await sheet.evaluate((el, b) => { const t = window.__t1; t('touchstart', b.y + 20); t('touchmove', b.y + 34); t('touchmove', b.y + 20 + b.height / 2); t('touchend', 0); }, b);
    await expect(sheet).toBeHidden();
  });
});
