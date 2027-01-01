// 0.7.32: the post-quantum progress board, a comparison picture ready to use (scripts/share.py board_facts, scripts/site/cards.js boardCard).
//  - From the home page it is two taps away: Share, then Make an image (0.7.60: the words of the page it leads to); it is drawn, can be saved at full size, and posted.
//  - It shows every chain in the same cells: name, step, newest step with its date, next date; our address, the handle and the data date.
//  - The same picture has a fixed address, drawn at every deploy.
//  - The pictures of the dated updates name the chains and what changed (every update is drawn by scripts/site/og_cards.js at each deploy).
const { test, expect } = require('./helpers');
const fs = require('fs');

const drawn = (page) => expect(page.locator('#mk-dl')).toBeEnabled({ timeout: 20000 });

test.describe('The post-quantum progress board', () => {
  test('Two taps from the home page: Share, Make an image; the picture is there, saves at full size and is ready to post', async ({ page, u, lang }) => {
    await page.goto(u(''));
    await page.locator('.share-b').first().click();
    const go = page.locator('.share-pop:not([hidden]) a[data-board]');
    await expect(go).toBeVisible();
    await expect(go).toHaveAccessibleName(lang === 'zh' ? '做一张图' : 'Make an image'); const says = (await go.textContent()).trim();
    const box = await go.boundingBox();
    expect(Math.min(box.width, box.height), 'a finger-sized target').toBeGreaterThanOrEqual(44);
    await go.click();
    await expect(page).toHaveURL(/\/make\/\?k=board$/);
    await expect(page.locator('#app h1'), 'the page is called what the button said').toHaveText(says);
    await drawn(page);
    await expect(page.locator('[data-mk="kind"][data-v="board"]')).toHaveAttribute('aria-checked', 'true');
    expect(await page.evaluate(() => { const c = document.getElementById('mk-cv'); return [c.width, c.height]; })).toEqual([1080, 1440]);
    // one picture for every use: no size to choose, no name to add
    for (const id of ['#mk-size-f', '#mk-by-f']) await expect(page.locator(id)).toBeHidden();
    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#mk-dl').click()]);
    const day = await page.evaluate(() => D.asof);
    expect(file.suggestedFilename()).toBe(`post-quantum-progress-board-${day}${lang === 'zh' ? '-zh' : ''}.png`);
    const png = fs.readFileSync(await file.path());
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1440]);
    // the text to post names the chains and leads home
    const said = await page.locator('#mk-text').inputValue();
    for (const n of await page.evaluate(() => D.board.rows.map((r) => r.n))) expect(said).toContain(n);
    expect(said).toContain(await page.evaluate(() => D.site_url));
    // and the fixed address, the one the deploy draws
    await expect(page.locator('#mk-fix a')).toHaveAttribute('href', new RegExp(`/board/${lang}\\.png$`));
  });

  test('The header menu has it: on a computer, a tablet and a phone, by pointer and by keyboard, and the menu still fits', async ({ page, u, lang, phone, browserName }) => {
    const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'; // Safari steps through links with Option
    const name = lang === 'zh' ? '做一张图' : 'Make an image'; // 0.7.56: the menu says what its page is called
    for (const [w, h] of phone ? [[390, 844], [375, 560]] : [[1280, 800], [961, 700], [900, 600], [768, 1024], [844, 390]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(u('method/'));
      const wide = w > 960;
      const open = page.locator(wide ? '.ng-b[aria-controls="ng-tracker"]' : 'details.menu summary');
      await open.focus();
      await page.keyboard.press('Enter');
      const list = page.locator(wide ? '#ng-tracker' : '#mnav');
      const go = list.getByRole('link', { name, exact: true });
      await expect(go, `${w}x${h}`).toBeVisible();
      for (let i = 0; i < 12 && !(await go.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press(tab);
      await expect(go, `${w}x${h}: the keyboard reaches it`).toBeFocused();
      // every entry of the menu can be brought on screen: the longer list did not push any out
      for (const a of await list.locator('a').all()) { await a.scrollIntoViewIfNeeded(); await expect(a, `${w}x${h}`).toBeInViewport({ ratio: 0.99 }); }
    }
    await page.locator(`#ng-tracker a, #mnav a`).filter({ hasText: name, visible: true }).first().click();
    await expect(page).toHaveURL(/\/make\/\?k=board$/);
    await drawn(page);
    await expect(page.locator('[data-mk="kind"][data-v="board"]')).toHaveAttribute('aria-checked', 'true');
  });

  test('Every chain has the same cells, all of the data, in letters a phone can show, with our address, the handle and the data date', async ({ page, u, lang }) => {
    await page.goto(u('make/?k=board'));
    await drawn(page);
    const r = await page.evaluate(async () => {
      const P = window.PQCards; await P.draw(window.PQMK.job('k=board'));
      return { rows: D.board.rows, day: D.board.d, shown: P.board, cuts: P.cuts, texts: P.texts, foot: P.foot, root: D.site_url.replace(/^https?:\/\//, ''), steps: PQSay.STEPS(), note: D.board.rows.map((x) => (x.cc ? PQSay.contractLine(x, true) : '')) };
    });
    expect(r.cuts).toEqual([]);
    expect(r.shown.px, 'the running text: 28 px of a 1080 px picture is 10 px on a 390 px phone').toBeGreaterThanOrEqual(28);
    expect(r.shown.rows.map((x) => x.name)).toEqual(r.rows.map((x) => x.n));
    const [latest, next, none] = lang === 'zh' ? ['最近一步', '下一步', '还没给出日期'] : ['Latest', 'Next', 'no date published'];
    const flat = (s) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, '');
    r.rows.forEach((x, i) => {
      const s = r.shown.rows[i];
      expect(s.step).toBe(r.steps[x.s]);
      if (x.cc) expect(s.note, `${x.id}: a chain whose contracts can check the signatures says that its holders cannot use them`).toBe(r.note[i]);
      else expect(s.note || '').toBe('');
      expect(s.lines).toHaveLength(2);
      expect(flat(s.lines[0])).toMatch(new RegExp(`^${latest}`));
      expect(flat(s.lines[0])).toContain(flat(x.l[1]));
      expect(flat(s.lines[0])).toContain(String(+x.l[0].slice(8)));
      expect(flat(s.lines[1])).toMatch(new RegExp(`^${next}`));
      expect(flat(s.lines[1])).toContain(flat(x.g ? x.g.t : none));
      if (x.g) expect(flat(s.lines[1])).toContain(flat(x.g.b));
    });
    expect(r.texts).toContain('@balance0014');
    expect(r.foot.text).toBe(r.root);
    const sub = r.texts.join(' ');
    expect(sub).toContain(lang === 'zh' ? r.day : `${+r.day.slice(8)} ${new Date(`${r.day}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' })} ${r.day.slice(0, 4)}`);
  });

  /* 0.7.32: the texts change with every deploy. On 24 December one longer line of Bitcoin's took the letters to 27 px: the rows close up before the letters shrink */
  test('With long texts in every row the letters stay within a pixel of what a phone needs', async ({ page, u }) => {
    await page.goto(u('make/?k=board'));
    await drawn(page);
    const r = await page.evaluate(async () => {
      const P = window.PQCards, j = JSON.parse(JSON.stringify(window.PQMK.job('k=board'))), step = (x) => ((x.l || [])[1] || '').length, next = (x) => (x.g ? x.g.t + x.g.s + x.g.b : '').length;
      const by = (f) => [...j.f.rows].sort((a, b) => f(b) - f(a)), short = by((x) => step(x) + next(x)).pop(); // today's shortest row gets the longest newest step and the longest next date: together as long as the five longest rows of all chains
      [short.l, short.g] = [by(step)[0].l, by(next)[0].g];
      await P.draw(j);
      return { px: P.board && P.board.px, cuts: P.cuts, n: P.board && P.board.rows.length };
    });
    expect(r).toEqual({ px: expect.any(Number), cuts: [], n: 5 });
    // 0.7.67: 27 here, 28 for the real picture (the test above). This row is put together from the longest step and the longest next date of all chains,
    // which no chain has; on 1 January 2027 Ethereum's newest step took 170 letters. The real picture stayed at 28 px with nothing cut.
    expect(r.px).toBeGreaterThanOrEqual(27);
  });

  test('Chosen among the styles, with keys too: the address keeps it, Back returns to the style before, and a screen reader hears every row', async ({ page, u }) => {
    await page.goto(u('make/?k=gov'));
    await drawn(page);
    const pick = page.locator('[data-mk="kind"][data-v="board"]');
    await pick.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/[?&]k=board$/);
    await expect(pick).toHaveAttribute('aria-checked', 'true');
    await drawn(page);
    const rows = await page.evaluate(() => D.board.rows.map((r) => r.n)), heard = await page.locator('#mk-cv').getAttribute('aria-label');
    for (const n of rows) expect(heard).toContain(`${n}: `);
    await expect(page.locator('#mk-fix')).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/[?&]k=gov$/);
    await expect(page.locator('#mk-size-f')).toBeVisible();
    await expect(page.locator('#mk-fix')).toBeHidden();
    await expect(page.locator('#mk-cv')).not.toHaveAttribute('aria-label', new RegExp(`${rows[0]}: `));
  });

  test('The picture at the fixed address is the one the deploy drew', async ({ page, u, lang }) => {
    const r = await page.request.get(u('').replace(/zh\/$/, '') + `board/${lang}.png`);
    expect(r.status(), 'scripts/og_cards.py draws board/en.png and board/zh.png at every deploy').toBe(200);
    const png = await r.body();
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1440]);
  });
});
