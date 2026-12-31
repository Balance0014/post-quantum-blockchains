const { test, expect, onPageClock, settle, pressAt } = require('./helpers');

const frames = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

test('language switch keeps the same filtered row within half its height', async ({ page, u, lang }) => {
  await page.goto(u('#chains?stage=0&all=1'));
  const rows = page.locator('#tbody tr.row');
  const row = rows.nth(Math.floor(await rows.count() / 2));
  const id = await row.getAttribute('data-id');
  const at = page.locator(`#tbody tr.row[data-id="${id}"]`);
  const place = () => at.evaluate((r) => {
    const y = document.querySelector('header.top').getBoundingClientRect().bottom + 6;
    scrollBy(0, r.getBoundingClientRect().top - y);
  });
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  await place();
  await frames(page);
  await place();
  const before = await at.boundingBox();
  expect(before.y).toBeGreaterThan(0);
  await pressAt(page, '#lang');
  await page.waitForURL((url) => url.pathname.endsWith(lang === 'en' ? '/zh/' : '/post-quantum-blockchains/'));
  expect(new URLSearchParams(new URL(page.url()).hash.slice(8)).get('stage')).toBe('0');
  await expect(page.locator('#showall button')).toHaveAttribute('aria-expanded', 'true');
  await onPageClock(page, 1700); // includes PLACE's last correction
  await expect(at).toBeInViewport();
  const after = await at.boundingBox();
  expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(Math.min(before.height, after.height) / 2);
});

test('a news item opened from the Chinese home stays at the same height on reload', async ({ page, u, lang }) => {
  test.skip(lang !== 'zh', 'Chinese news entry');
  await page.goto(u(''));
  const news = page.locator('.news-a').first();
  const url = await news.getAttribute('href');
  const card = page.locator(new URL(url, page.url()).hash);
  const top = () => card.evaluate((e) => e.getBoundingClientRect().top);
  await news.click();
  await page.waitForURL(url);
  await onPageClock(page, 2550); // the last correction on a fresh fragment navigation
  const before = await top();
  expect(Math.abs(before - 90)).toBeLessThan(12);
  await page.reload();
  await onPageClock(page, 1700);
  expect(Math.abs((await top()) - before)).toBeLessThan(8);
  await expect(card).toBeInViewport();
});

test('a phone can open Filter immediately after a stage and reopen it while it is closing', async ({ page, u, phone }) => {
  test.skip(!phone, 'phone only');
  await page.goto(u(''));
  await page.evaluate(() => {
    window.addEventListener('hashchange', () => {
      const section = document.querySelector('#chains');
      window.stageGap = Math.abs(section.getBoundingClientRect().top - parseFloat(getComputedStyle(section).scrollMarginTop));
    }, { once: true });
  });
  await page.locator('.sst-k[href="#chains?stage=3"]').tap();
  await expect(page).toHaveURL(/#chains\?stage=3$/);
  await expect.poll(() => page.evaluate(() => window.stageGap)).toBeLessThan(3);
  const button = page.locator('#fopen'), sheet = page.locator('#fsheet');
  const { x, y, width, height } = await button.boundingBox();
  const tap = () => page.touchscreen.tap(x + width / 2, y + height / 2);
  await tap();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await sheet.locator('.fs-x').tap();
  expect(await sheet.evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('none');
  await tap();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect.poll(() => page.evaluate(() => history.state && history.state.pqo)).toBe(1);
  await page.goBack();
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(page).toHaveURL(/#chains\?stage=3$/);
});

test('three home search suggestions fit in the phone visual viewport with the keyboard up', async ({ page, u, phone }) => {
  test.skip(!phone, 'phone only');
  await page.addInitScript(() => {
    const viewport = new EventTarget();
    Object.defineProperties(viewport, {
      height: { get: () => window.keyboardHeight || innerHeight },
      offsetTop: { get: () => window.keyboardHeight ? 18 : 0 },
      scale: { value: 1 },
    });
    Object.defineProperty(window, 'visualViewport', { value: viewport });
  });
  await page.goto(u(''));
  await page.locator('#check').evaluate((e) => { e.style.marginTop = '110px'; });
  const input = page.locator('#check-q'), list = page.locator('#check-l');
  await input.fill('bitcoin');
  const options = list.locator('li[data-id]');
  await expect(options.nth(2)).toBeAttached();
  await list.evaluate((e) => {
    window.keyboardHeight = e.getBoundingClientRect().top + 50 - 18;
    visualViewport.dispatchEvent(new Event('resize'));
  });
  await expect.poll(() => list.evaluate((e) => {
    const listBottom = e.getBoundingClientRect().bottom;
    const keyboardTop = visualViewport.height + visualViewport.offsetTop;
    const third = e.querySelectorAll('li[data-id]')[2].getBoundingClientRect().bottom;
    return Math.max(listBottom - keyboardTop, third - listBottom);
  })).toBeLessThanOrEqual(1);
  await expect(input).toBeFocused();
  await page.evaluate(() => {
    window.keyboardHeight = 0;
    visualViewport.dispatchEvent(new Event('resize'));
  });
  expect(await list.evaluate((e) => e.style.getPropertyValue('--check-room'))).toBe('');
});

test('the suggestions are shut when the page is left, so Back does not find them open', async ({ page, u }) => {
  await page.goto(u(''));
  await page.locator('#check-q').fill('near');
  await expect(page.locator('#check-l')).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
  await expect(page.locator('#check-l')).toBeHidden();
  await expect(page.locator('#check-q')).toHaveAttribute('aria-expanded', 'false');
  // back with the name still in the box: the down key, or a press on the box, brings the list again
  await page.locator('#check-q').focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#check-l')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#check-l')).toBeHidden();
  await page.locator('#check-q').click();
  await expect(page.locator('#check-l')).toBeVisible();
});

test('the count and its copy icon have room beside Compact at phone widths', async ({ page, u, phone }) => {
  test.skip(!phone, 'phone only');
  await page.setViewportSize({ width: 360, height: 844 });
  await page.goto(u('#chains?stage=3'));
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  for (const width of [360, 375, 390, 412]) {
    await page.setViewportSize({ width, height: 844 });
    const overlaps = await page.locator('#count').evaluate((count) => {
      const copy = document.querySelector('#chains .h2row .anchor');
      const compact = document.querySelector('[data-dens="c"]');
      const bad = [], original = count.textContent;
      for (const label of [original, ...[0, 1, 33, 100, 118, 119].map((n) => L('shown')(n, 119))]) {
        count.textContent = label;
        const a = count.getBoundingClientRect(), b = copy.getBoundingClientRect(), c = compact.getBoundingClientRect();
        if (!b.width || a.right > b.left + .5 || b.right > c.left + .5 || a.right > c.left + .5) bad.push(label);
      }
      count.textContent = original;
      return bad;
    });
    expect(overlaps, `overlapping counts at ${width}px`).toEqual([]);
  }
});

/* 12-30: the sheet grows once its list is scrolled; a key the finger was already on slid from under it, and nothing was chosen */
test('a key pressed just before the filter sheet grows is chosen all the same', async ({ page, u, phone }) => {
  test.skip(!phone, 'the filters are a sheet on a phone only');
  await page.goto(u('')); await page.locator('#fopen').click(); await settle(page);
  /* the further filters start folded (0.7.60) and stand open when one of them is set: the sheet is small again the second time */
  await page.locator('#fsheet .moref > summary').click(); await settle(page); await page.locator('#fsheet .fbtn[data-k="cat"]:not([data-v=""])').first().click();
  await page.locator('#fsheet .fs-x').click(); await expect(page.locator('#fsheet')).not.toHaveClass(/open/); await settle(page);
  await page.locator('#fopen').click(); await settle(page);
  const b = page.locator('#fsheet .fbtn[data-k="cons"]:not([data-v=""]):not([hidden]):not([aria-disabled="true"])').last();
  await expect(page.locator('#fsheet')).not.toHaveClass(/tall/);
  await b.click({ delay: 300 });
  await expect(page.locator('#fsheet')).toHaveClass(/tall/); await expect(b).toHaveAttribute('aria-pressed', 'true');
});
test('a key pressed while the filter sheet is still moving is the key that counts', async ({ page, u, phone }) => {
  test.skip(!phone, 'phone only');
  await page.goto(u('#chains'));
  await page.addStyleTag({ content: '#chains .fsheet.open{transition-duration:1500ms !important;transition-timing-function:linear !important}' });
  const button = page.locator('#fopen'), key = page.locator('#fsheet [data-f="stage"], #fsheet .frow button').nth(2);
  await button.click();
  /* the sheet nearly stands still while the finger goes down and has slid on when it lifts: the same on a fast and on a slow machine */
  const slide = (time) => page.evaluate((ms) => {
    const a = document.getElementById('fsheet').getAnimations().find((x) => x.effect.getKeyframes().some((k) => k.transform));
    if (!a) return false;
    a.playbackRate = 0.0001; a.currentTime = ms;
    return a.playState === 'running';
  }, time);
  await expect.poll(() => slide(1000)).toBe(true);
  const at = await key.boundingBox(), was = await key.getAttribute('aria-pressed'), x = at.x + at.width / 2, y = at.y + 4;
  await page.mouse.move(x, y);
  await page.mouse.down();
  expect(await slide(1400)).toBe(true);
  expect(await key.evaluate((e, p) => e.contains(document.elementFromPoint(p[0], p[1])), [x, y]), 'the key has left the finger').toBe(false);
  await page.mouse.up();
  await expect(key).not.toHaveAttribute('aria-pressed', was);
  await expect(page.locator('#fsheet')).toHaveClass(/open/);
});

test('the first tap on a logo of the milestones charts names the chain, the second opens it', async ({ page, u, phone }) => {
  test.skip(!phone, 'phone only');
  await page.goto(u('milestones/'));
  for (const sel of ['#fig-since .goal-s a.goal-d', '#fig-since a.sl']) {
    const mark = page.locator(sel).first(), href = await mark.getAttribute('href'), chain = href.match(/chains\/([^/]+)/)[1];
    await mark.scrollIntoViewIfNeeded();
    await mark.tap();
    await expect(page.locator('#pop')).toBeVisible();
    await expect(page.locator('#pop')).toContainText(/20\d\d/);
    expect(page.url(), 'the first tap opens no page').toContain('milestones/');
    if (sel.endsWith('goal-d')) { await mark.tap(); await expect(page).toHaveURL(new RegExp(`chains/${chain}/`)); await page.goBack(); }
  }
});
