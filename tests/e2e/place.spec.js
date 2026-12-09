// The reader's place never flashes (boss 12-03: switching 中文/English first showed the new page at the top, then jumped back).
// Every frame the browser renders after the navigation is sampled from the very start of the new document (an init script on
// requestAnimationFrame, which runs before each paint): a frame that shows the page (body not hidden) while the reader was
// mid-page must already be at the reader's place, never at the top. The same holds for Back and a reload, on every page type,
// and the theme is right from the first rendered frame.
const { test, expect } = require('./helpers');

const sample = () => {
  const fr = []; window.__fr = fr;
  const tick = () => {
    const b = document.body, de = document.documentElement;
    fr.push({ y: Math.round(window.scrollY), vis: !!b && !!document.getElementById('app') && getComputedStyle(b).visibility !== 'hidden', theme: de ? de.getAttribute('data-theme') : null }); // Firefox runs this before the root element exists
    if (fr.length < 90) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};
// the frames that showed the page; none may sit near the top
const shownFrames = async (page) => { await page.waitForTimeout(1800); return (await page.evaluate(() => window.__fr)).filter((f) => f.vis); };

// where to put the reader on each page type (an element in the middle of the page), and a state to set first
const CASES = [
  { p: '', at: '#charts' },
  { p: '', at: '#tbody tr.row:nth-child(6)', q: '#chains?stage=5&sort=since_d' },
  { p: 'chains/ethereum/', at: '.timeline' },
  { p: 'x/', at: '#xlist .xmon:nth-of-type(2)', pick: true },
  { p: 'attention/', frac: 0.5 },
  // on a phone the charts start folded and the page is short: the reader opens them all first, and the open charts come back too
  { p: 'milestones/', frac: 0.7, unfold: true },
];

// the reader is back: the anchor is on screen (or, for a place given as a share of the page, well below the top)
const back = async (page, c) => { if (c.at) await expect(page.locator(c.at).first()).toBeInViewport(); else expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(300); };
async function goMid(page, u, c) {
  await page.goto(u(c.p + (c.q || '')));
  if (c.unfold) { for (const b of await page.locator('.mf:not(.open) .mf-b').all()) if (await b.isVisible()) await b.click(); c.opened = await page.locator('.mf.open').count(); }
  if (c.pick) {
    const o = await page.locator('.xbar [data-xc]:not([data-xc=""])').nth(1).getAttribute('data-xc'), phone = await page.locator('#fopen').isVisible();
    if (phone) await page.locator('#fopen').click();
    await page.locator(`.xbar [data-xc="${o}"]`).click();
    if (phone) await page.locator('#xdone').click();
    c.picked = o;
  }
  if (c.frac) await page.evaluate((f) => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f), c.frac);
  else { await page.locator(c.at).first().scrollIntoViewIfNeeded(); await page.evaluate((s) => { const e = document.querySelector(s); window.scrollBy(0, e.getBoundingClientRect().top - 120); }, c.at); }
  await page.waitForTimeout(400); // the place is saved after a 0.2 s pause in scrolling
  // a page still settling (fonts, folded charts opening) can move the reader once; put them back mid-page and wait again
  if (c.frac && await page.evaluate(() => window.scrollY) < 600) { await page.evaluate((f) => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f), c.frac); await page.waitForTimeout(400); }
  const y = await page.evaluate(() => window.scrollY);
  expect(y, 'the reader is mid-page').toBeGreaterThan(600);
  return y;
}

test.describe('The reader\'s place never flashes', () => {
  test.beforeEach(async ({ page }) => { await page.addInitScript(sample); });

  // Known CI environment issue (12-09, not a page fault): on the Firefox CI machine /#chains?stage=5&sort=since_d can show
  // the top for a frame after the language switch or Back. The page is held hidden until app.js puts the reader back, with a
  // 3 s safety timer; that slow machine sometimes reaches 3 s first. The timer stays at 3 s on purpose (a blank page for longer
  // on a slow phone is worse than a glimpse of the top); locally the case passes 20/20 in Firefox, en and zh.
  for (const c0 of CASES) {
    test(`/${c0.p}${c0.q || ''}${c0.frac ? ' (half way down)' : ''}${c0.pick ? ' (a chain picked)' : ''}: the language switch, Back and a reload never show the top`, async ({ page, u, lang, browserName }) => {
      const c = { ...c0 };
      await goMid(page, u, c);
      // 1. the language switch
      await page.locator('#lang').click();
      await page.waitForURL((url) => url.pathname.includes('/zh/') !== (lang === 'zh'));
      let fr = await shownFrames(page);
      expect(fr.length, 'frames sampled').toBeGreaterThan(0);
      expect(fr.filter((f) => f.y < 300), 'frames that showed the top after the language switch').toEqual([]);
      await back(page, c);
      if (c.pick) await expect(page.locator(`.xbar [data-xc="${c.picked}"]`)).toHaveAttribute('aria-pressed', 'true');
      if (c.unfold) await expect(page.locator('.mf.open'), 'the charts the reader opened are open again').toHaveCount(c.opened);
      if (c.q) expect(decodeURIComponent(new URL(page.url()).hash)).toContain('stage=5');
      // 2. Back to the first language
      await page.goBack();
      fr = await shownFrames(page);
      expect(fr.filter((f) => f.y < 300), 'frames that showed the top after Back').toEqual([]);
      await back(page, c);
      if (c.pick) await expect(page.locator(`.xbar [data-xc="${c.picked}"]`)).toHaveAttribute('aria-pressed', 'true');
      if (c.unfold) await expect(page.locator('.mf.open'), 'the charts the reader opened are open again').toHaveCount(c.opened);
      // 3. a reload. Playwright's Firefox reports page.reload() and location.reload() as a "navigate", not a "reload"
      // (Chromium and WebKit report "reload", as Firefox itself does), so a reload cannot be told apart there (欠账总表 §5.2)
      if (browserName === 'firefox') return;
      await page.reload();
      fr = await shownFrames(page);
      expect(fr.filter((f) => f.y < 300), 'frames that showed the top after a reload').toEqual([]);
      await back(page, c);
    });
  }

  test('The theme is right from the first rendered frame: dark by default, light once chosen', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/'));
    let fr = await shownFrames(page);
    expect([...new Set(fr.map((f) => f.theme))]).toEqual(['dark']);
    await page.locator('#theme').click();
    await page.reload();
    fr = await shownFrames(page);
    expect([...new Set(fr.map((f) => f.theme))]).toEqual(['light']);
    await page.goto(u('attention/'));
    fr = await shownFrames(page);
    expect([...new Set(fr.map((f) => f.theme))]).toEqual(['light']);
  });
});
