// 0.7.34 (the owner, 12-24: "I switch the language on the home page and it jumps to the chain list; should it not stay where I am?").
// An address keeps its "#section" after the reader has scrolled away from it. At the very top the switch took "position 0" for "no
// position" and followed the address. The rule, on every kind of page: the language switch, a reload and Back leave the reader where
// they were, the top included, and no frame shows another place on the way. The places further down: place.spec.js, return.spec.js.
const { test, expect } = require('./helpers');

const PAGES = ['', 'changes/', 'x/', 'milestones/', 'attention/', 'designers/', 'official/', 'compare/', 'method/', 'data/', 'listing/', 'about/', 'chains/bitcoin/', 'chains/solana/', 'did-ai-break-bitcoin/'];
const ready = (page) => expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
// the furthest the page has been from the top since it opened, read on every frame
const watch = (page) => page.addInitScript(() => { window.__far = 0; const f = () => { window.__far = Math.max(window.__far, window.scrollY); requestAnimationFrame(f); }; requestAnimationFrame(f); });
const far = async (page) => { await ready(page); await page.waitForTimeout(1900); return page.evaluate(() => [Math.round(window.scrollY), Math.round(window.__far)]); };
const toTop = async (page) => { await page.evaluate(() => { window.dispatchEvent(new WheelEvent('wheel')); window.scrollTo(0, 0); }); await page.waitForTimeout(500); };
const reload = (page) => Promise.all([page.waitForNavigation(), page.evaluate(() => { setTimeout(() => location.reload(), 0); })]);

for (const path of PAGES) {
  test(`At the top, with a #section still in the address, the language switch, a reload and Back stay at the top: /${path}`, async ({ page, u }) => {
    test.setTimeout(270_000); await watch(page);
    await page.goto(u(path)); await ready(page);
    // the section furthest down that a link on the page leads to; a page without one is opened at its last titled block
    const id = path === '' ? 'chains' : await page.evaluate(() => {
      const ok = (e) => e && e.getClientRects().length && e.getBoundingClientRect().top + scrollY > innerHeight * 0.7;
      const l = [...document.querySelectorAll('#app a[href^="#"]')].map((a) => a.getAttribute('href').slice(1)).filter((x) => /^[A-Za-z][\w-]*$/.test(x) && ok(document.getElementById(x)));
      const h = [...document.querySelectorAll('#app section[id], #app h2[id], #app h3[id]')].filter(ok).map((e) => e.id).filter((x) => /^[A-Za-z][\w-]*$/.test(x));
      return l.pop() || h.pop() || '';
    });
    test.skip(!id, 'nothing further down to link to');
    await page.evaluate((x) => { location.hash = x; }, id); await page.waitForTimeout(900);
    for (const how of path === '' ? ['the switch', 'the switch again', 'a reload', 'Back'] : ['the switch', 'a reload', 'Back']) {
      await toTop(page);
      expect(await page.evaluate(() => Math.round(window.scrollY)), `${how}: starts at the top`).toBeLessThan(3);
      if (how.startsWith('the switch')) { const was = page.url().split('#')[0]; await page.locator('#lang').evaluate((a) => a.click()); await page.waitForURL((x) => String(x).split('#')[0] !== was); }
      else if (how === 'a reload') await reload(page);
      else { await page.goto(u('disclaimer/')); await ready(page); await page.goBack(); }
      const [y, max] = await far(page);
      expect(y, `after ${how} the page is at the top`).toBeLessThan(3);
      expect(max, `after ${how} no frame shows another place`).toBeLessThan(3);
    }
  });
}

test('Home with a filter in the address: at the top the switch, a reload and Back stay at the top, and the filter stays on', async ({ page, u }) => {
  test.setTimeout(270_000); await watch(page);
  await page.goto(u('') + '#chains?stage=4'); await ready(page); await page.waitForTimeout(1200);
  const rows = await page.locator('#tbody tr.row').count(); expect(rows).toBeGreaterThan(3);
  for (const how of ['the switch', 'a reload', 'Back']) {
    await toTop(page);
    if (how === 'the switch') { const was = page.url().split('#')[0]; await page.locator('#lang').evaluate((a) => a.click()); await page.waitForURL((x) => String(x).split('#')[0] !== was); }
    else if (how === 'a reload') await reload(page);
    else { await page.goto(u('disclaimer/')); await ready(page); await page.goBack(); }
    const [y] = await far(page);
    expect(y, `after ${how} the page is at the top`).toBeLessThan(3);
    expect(page.url(), `after ${how} the address`).toContain('stage=4');
    expect(await page.locator('#tbody tr.row').count(), `after ${how} the rows`).toBe(rows);
  }
});
