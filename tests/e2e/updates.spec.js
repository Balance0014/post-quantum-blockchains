// 0.7.31 (P205, P216, P208): "Updates" in the menu with its green dot, the one stream of progress and posts (/changes/, /x/), and the news
// card on the home page's first screen. What is shown is compared with data/chains.json and with the other places, never with fixed numbers
const { test, expect } = require('./helpers');

const HOUR = 36e5;
const newestDay = (page) => page.locator('#stream .upd-d time').first().getAttribute('datetime');

test.describe('Updates in the menu', () => {
  test('one tap from every page; the green dot only while the newest entry is from today or yesterday', async ({ page, u, lang, phone }) => {
    await page.goto(u('changes/'));
    const d = await newestDay(page);
    for (const [hours, on] of [[20, true], [80, false]]) {
      await page.clock.setFixedTime(new Date(Date.parse(d + 'T00:00:00Z') + hours * HOUR));
      await page.goto(u('about/'));
      if (phone) await page.locator('details.menu summary').click();
      const link = page.locator(phone ? '#mnav a[href$="/changes/"]' : '#nav > .ng > a[href$="/changes/"]');
      await expect(link).toBeVisible();
      await expect(link).toContainText(lang === 'zh' ? '动态' : 'Updates');
      const dot = link.locator('.q-dot');
      if (on) await expect(dot).toBeVisible(); else await expect(dot).toBeHidden();
      await expect(dot, 'the dot has words for a screen reader').toHaveAttribute('aria-label', /\S/);
    }
  });

  test('the attention page has no second tab, and /x/ opens on the posts', async ({ page, u }) => {
    await page.goto(u('attention/'));
    await expect(page.locator('main .upd-tabs, main [role="tab"]')).toHaveCount(0);
    await page.goto(u('x/'));
    await expect(page.locator('.upd-tabs')).toHaveCount(0); // 0.7.67: the page of its own has a way back, not the four views; those stand on Updates
    await expect(page.locator('.crumb a[href$="/changes/"]').first()).toBeVisible();
    await expect(page.locator('#xlist .upd-x').first()).toBeVisible();
    await expect(page.locator('#xlist .upd-p')).toHaveCount(0);
  });
});

test.describe('The stream', () => {
  test('All, Stage changes, Progress, Posts on X: four views, each with an address; Back returns', async ({ page, u }) => {
    await page.goto(u('changes/'));
    const tabs = page.locator('.upd-tabs a'), on = page.locator('.upd-tabs a[aria-current="page"]');
    await expect(tabs).toHaveCount(4);
    await expect(on).toHaveAttribute('data-v', '');
    const kinds = () => page.locator('#stream .upd:visible').evaluateAll((l) => [...new Set(l.map((x) => (x.classList.contains('upd-x') ? 'x' : 'p')))].sort());
    // the first days show what they have: a day can pass without a post; the whole stream has both kinds
    expect(await kinds()).toContain('p');
    expect(await page.locator('#stream .upd-x').count()).toBeGreaterThan(0);
    // 0.7.33: the stage changes have a view of their own: every one of the last 90 days, and nothing else
    await expect(page.locator('.rel-rows')).toBeHidden();
    await tabs.nth(1).click();
    await expect(page).toHaveURL(/#stages$/);
    await expect(on).toHaveAttribute('data-v', 's');
    await expect(page.locator('#stream')).toBeHidden();
    await expect(page.locator('.rel-rows .rel-ch > li:visible')).toHaveCount(await page.evaluate(() => window.PQ.stage90.length));
    await tabs.nth(2).click();
    await expect(page).toHaveURL(/#progress$/);
    await expect(on).toHaveAttribute('data-v', 'p');
    expect(await kinds()).toEqual(['p']);
    // no heading stands over an empty day
    const empty = await page.locator('#stream .upd-day:visible').evaluateAll((s) => s.filter((x) => ![...x.querySelectorAll('.upd')].some((e) => e.offsetParent)).length);
    expect(empty).toBe(0);
    // the button counts the whole stream's progress entries, more than the page came with
    const n = +(await page.locator('#st-more').getAttribute('data-np'));
    expect(n).toBeGreaterThan(await page.locator('#stream .upd-p').count());
    await expect(page.locator('#st-more')).toContainText(String(n));
    await page.goBack(); // the choices on one page are one step back
    await expect(on).toHaveAttribute('data-v', '');
    await page.goto(u('changes/#progress'));
    expect(await kinds()).toEqual(['p']);
    await tabs.nth(3).click(); // 0.7.67: the posts come in the same place, with their own filters
    await expect(page).toHaveURL(/#posts$/);
    await expect(on).toHaveAttribute('data-v', 'x');
    await expect(page.locator('#xlist .upd-x:visible').first()).toBeVisible();
  });

  test('Each of the four views opens in place: the row of buttons does not move on the screen (0.7.67)', async ({ page, u }) => {
    await page.goto(u('changes/')); const row = page.locator('.upd-tabs'), tabs = row.locator('a'), top = () => row.evaluate((e) => Math.round(e.getBoundingClientRect().top));
    for (const from of [0, 300]) {
      await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), from);
      for (const i of [1, 2, 3, 0]) {
        const was = await top(); await tabs.nth(i).evaluate((e) => e.click()); await expect(tabs.nth(i)).toHaveAttribute('aria-current', 'page');
        if (i === 3) await expect(page.locator('#xlist .upd-x:visible').first()).toBeVisible();
        expect(Math.abs(await top() - was), `view ${i} from ${from}`).toBeLessThanOrEqual(1);
      }
    }
  });

  // 0.7.33: a reader who comes for "did anything move" gets it first: the changes of the last seven days of the data, each marked once in the stream
  test('The week\'s stage changes stand first, are those in the data, and mark one entry each', async ({ page, u }) => {
    await page.goto(u('changes/'));
    const want = await page.evaluate(() => { const D = window.PQ, lo = new Date(Date.parse(D.checked) - 7 * 864e5).toISOString().slice(0, 10); return D.stage90.filter((s) => s.event && s.event > lo).map((s) => [s.id, s.from, s.to]); });
    const got = await page.locator('.week-c li').evaluateAll((l) => l.map((x) => [x.querySelector('a').getAttribute('href').split('/').filter(Boolean).pop(), +x.querySelector('.wk-s b').textContent, +x.querySelector('.wk-s .badge').textContent.match(/\d/)[0]]));
    expect(got).toEqual(want.slice(0, 8));
    if (want.length) expect(+(await page.locator('.week-c h2').textContent()).match(/\d+/)[0] || 0).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.querySelector('.week-c').getBoundingClientRect().top < document.querySelector('.upd-tabs').getBoundingClientRect().top)).toBe(true);
    const marks = await page.locator('#stream .upd-mv').evaluateAll((l) => l.map((x) => x.closest('.upd').id));
    expect(new Set(marks).size).toBe(marks.length);
    // 0.7.52: a tag stands on the day the box counts by, never on a later entry from the same address (Injective: 4 December, tagged on 27 December)
    const off = await page.locator('#stream .upd').evaluateAll((l) => l.filter((x) => x.querySelector('.upd-mv')).map((x) => {
      const [, id, day] = x.id.match(/^u-(.+)-(\d{4}-\d{2}(?:-\d{2})?)(?:-\d+)?$/), t = x.querySelector('.upd-mv').textContent.match(/\d/g).map(Number);
      return [x.id, window.PQ.stage90.some((s) => s.id === id && s.from === t[0] && s.to === t[1] && (!s.event || s.event === day))]; }).filter(([, ok]) => !ok));
    expect(off).toEqual([]);
    expect(marks.length).toBeLessThanOrEqual(await page.evaluate(() => window.PQ.stage90.length));
    await page.locator('.upd-tabs a[data-v="s"]').click();
    await expect(page).toHaveURL(/#stages$/);
    await expect(page.locator('.upd-tabs a[aria-current="page"]')).toHaveAttribute('data-v', 's');
  });

  test('every post stands beside the latest step of its chain, with the stage it has everywhere else', async ({ page, u, lang, request }) => {
    const data = await (await request.get('data/chains.json')).json();
    const stage = Object.fromEntries(data.chains.map((c) => [c.id, c.stage]));
    await page.goto(u('changes/'));
    const rows = await page.locator('#stream .upd-x').evaluateAll((l) => l.map((x) => ({ id: x.querySelector('a.upd-c').getAttribute('href').match(/\/chains\/([^/]+)\/$/)[1], ck: (x.querySelector('.upd-ck') || { textContent: '' }).textContent.trim(),
      told: !x.querySelector('.upd-ck') && [...x.parentElement.children].some((y) => y !== x && y.querySelector('.upd-now, .upd-mv') && (y.querySelector('a.upd-c') || {}).href === x.querySelector('a.upd-c').href),
      step: [...x.parentElement.children].some((y) => y !== x && !y.classList.contains('upd-x') && (y.querySelector('a.upd-c') || {}).href === x.querySelector('a.upd-c').href),
      st: (x.querySelector('.upd-ck .badge') || { textContent: '' }).textContent.match(/\d/), src: (x.querySelector('.upd-src') || {}).href || '', k: x.querySelector('.upd-k').textContent })));
    expect(rows.length).toBeGreaterThan(0);
    const label = lang === 'zh' ? '这条链最近一步' : 'Latest step on this chain', none = lang === 'zh' ? '这条链还没有进展记录' : 'No step on record for this chain yet';
    for (const r of rows) {
      if (r.told) continue; // 0.7.45: where a chain stands is said once per chain and day
      expect(r.st, `${r.id}: its stage is on none of its entries of that day`).toBeTruthy();
      expect(+r.st[0], r.id).toBe(stage[r.id]);
      expect(r.src).toMatch(/^https:\/\/(x|twitter)\.com\//);
      if (!r.ck.startsWith(label) && r.step) continue; // 12-30: the step itself is an entry of the same day (updSt), so the post beside it says only where the chain stands
      if (!r.ck.startsWith(label)) expect(r.ck, 'nothing on record is said in words').toMatch(none);
    }
    // the progress entries carry the same stage, and no post is tagged as progress
    const prog = await page.locator('#stream .upd-p:has(a.upd-c):has(> .upd-now)').evaluateAll((l) => l.map((x) => [x.querySelector('a.upd-c').getAttribute('href').match(/\/chains\/([^/]+)\/$/)[1], +x.querySelector(':scope > .upd-now .badge').textContent.match(/\d/)[0]]));
    expect(prog.length).toBeGreaterThan(0);
    expect(prog.filter(([id, s]) => stage[id] !== s)).toEqual([]);
    const tag = lang === 'zh' ? '项目进展' : 'Project progress';
    expect(rows.filter((r) => r.k.includes(tag))).toEqual([]);
  });

  test('a mark is as wide as it is high, also beside a short name (Sui)', async ({ page, u }) => {
    for (const path of ['changes/', 'x/']) {
      await page.goto(u(path));
      const odd = await page.locator('.upd-c .cic').evaluateAll((a) => a.filter((e) => e.checkVisibility()).filter((e) => Math.abs(e.offsetWidth - e.offsetHeight) > 0.5).map((e) => `${e.parentElement.textContent.trim()} ${e.offsetWidth}×${e.offsetHeight}`));
      expect([...new Set(odd)], path).toEqual([]);
    }
  });

  test('an entry has an address: it opens the stream at that entry, also when it is past the first days', async ({ page, u }) => {
    await page.goto(u('changes/'));
    const id = await page.locator('#stream .upd').last().getAttribute('id');
    await page.goto(u(`method/`));
    await page.goto(u(`changes/#${id}`));
    await expect(page.locator(`#${id}`)).toBeInViewport();
  });

  test('without script the days on the page are all out, and the months lead to the rest', async ({ browser, baseURL, u }) => {
    const cx = await browser.newContext({ javaScriptEnabled: false, baseURL }), p = await cx.newPage();
    await p.goto(u('changes/'));
    const n = await p.locator('#stream .upd').count();
    await expect(p.locator('#stream .upd:visible')).toHaveCount(n);
    await expect(p.locator('#st-more')).toBeHidden();
    await p.locator('.st-months a').first().click();
    await expect(p.locator('#stream .upd').first()).toBeVisible();
    await cx.close();
  });
});

test.describe('The news card on the first screen', () => {
  test('it is the top of the stream, one entry per chain, and an entry opens itself in the stream', async ({ page, u, phone }) => {
    await page.goto(u('changes/'));
    const want = []; const seen = new Set();
    for (const e of await page.locator('#stream .upd').evaluateAll((l) => l.map((x) => ({ k: x.id, id: (x.querySelector('a.upd-c') || { getAttribute: () => '' }).getAttribute('href').split('/chains/')[1], x: x.classList.contains('upd-x') })))) if (e.id && !seen.has(e.id)) { seen.add(e.id); want.push(e); }
    await page.goto(u(''));
    const got = await page.locator('.news-l .news-a').evaluateAll((l) => l.map((a) => ({ k: a.hash.slice(1), x: !!a.querySelector('.upd-k') })));
    expect(got.length).toBe(3); // 0.7.45: the three newest, and they stand still
    expect(got.map((g) => g.k)).toEqual(want.slice(0, got.length).map((w) => w.k));
    expect(got.map((g) => g.x), 'a post says that it is one').toEqual(want.slice(0, got.length).map((w) => w.x));
    // on a computer on the first screen, beside the question; on a phone under the answer and the stages
    const q = await page.locator('.news').boundingBox(), h = await page.locator('.hero').boundingBox(), vh = page.viewportSize().height;
    if (!phone) expect(q.y + q.height).toBeLessThan(vh);
    else { const s = await page.locator('.sst').boundingBox(); expect(q.y, 'under the list of stages (0.7.44)').toBeGreaterThanOrEqual(s.y + s.height); }
    if (phone) { expect(q.height, 'its name and three entries, each on two or three lines').toBeLessThan(330); await expect(page.locator('.news-l > li:visible')).toHaveCount(3); }
    else expect(q.x).toBeGreaterThanOrEqual(h.x + h.width);
    await expect(page.locator('.news-go')).toBeVisible(); await expect(page.locator('.news-go')).toHaveAttribute('href', /\/changes\/$/);
    // one news block on the page
    await expect(page.locator('.lp-strip')).toHaveCount(0);
    await page.locator('.news-a').first().click();
    await expect(page).toHaveURL(new RegExp(`/changes/#${got[0].k}$`));
    await expect(page.locator(`#${got[0].k}`)).toBeInViewport();
  });

  test('the three newest, each with its chain and its day, stand still', async ({ page, u }) => {
    await page.clock.install();
    await page.goto(u(''));
    const look = () => page.locator('.news-l > li').evaluateAll((l) => l.map((x) => [x.querySelector('.news-n').textContent.trim(), x.querySelector('time').textContent.trim(), Math.round(x.getBoundingClientRect().top), x.getClientRects().length]));
    const a = await look();
    expect(a).toHaveLength(3);
    for (const [name, day, , shown] of a) { expect(name).not.toBe(''); expect(day).toMatch(/\d/); expect(shown).toBe(1); }
    await page.clock.runFor(20000);
    expect(await look()).toEqual(a);
    await expect(page.locator('.news button')).toHaveCount(0);
  });

  test('nothing on the first screen shifts when the card appears; Share keeps its size', async ({ page, u, phone }) => {
    page.ownFonts = true; await page.addInitScript(() => { window.__ownFonts = true; }); // off CI the tests' stand-in font arrives after the first paint and moves the page by itself (0.7.61)
    await page.addInitScript(() => { window.__cls = 0; try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.__cls += e.value; })).observe({ type: 'layout-shift', buffered: true }); } catch (e) { /* only Chromium reports shifts */ } });
    await page.goto(u(''));
    await page.locator('.news').scrollIntoViewIfNeeded();
    const box = () => page.evaluate(() => ['.hero', '.hero .shb, .hero [data-share]', '.news', '#chains'].map((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x, r.y + scrollY, r.width, r.height].map(Math.round); }));
    const a = await box();
    await page.waitForTimeout(700);
    expect(await box()).toEqual(a);
    expect(await page.evaluate(() => window.__cls)).toBeLessThan(0.01);
    if (a[1]) expect(a[1][3], 'the Share button is a button, not a bar').toBeLessThan(50);
  });
});

test('With one entry in the address, Share sends that entry: its sentence and its place', async ({ page, u, lang }) => {
  await page.goto(u('changes/'));
  const li = page.locator('#app li.upd[id]').first(), id = await li.getAttribute('id');
  await page.goto(u(`changes/#${id}`)); await page.reload();
  await page.locator('#app .pg-share .share-b[aria-controls="sh-page"]').click();
  const pop = page.locator('#sh-page');
  await expect(pop).toBeVisible();
  const at = await pop.getAttribute('data-u');
  expect(at).toMatch(new RegExp(`${lang === 'zh' ? '/zh' : ''}/changes/20\\d\\d-\\d\\d/#${id}$`));
  expect(await pop.getAttribute('data-t')).toContain((await li.locator('.upd-c').textContent()).trim());
  await page.goto(u(`changes/${at.split('/changes/')[1]}`));
  await expect(page.locator(`[id="${id}"]`)).toBeInViewport();
});
