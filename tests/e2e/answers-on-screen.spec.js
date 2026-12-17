// Pressing a link to the same page must answer on the screen the reader is looking at: the page goes to what it names, or something in view changes.
// (老板 12-17: the three numbers of the home answer changed the table below and stayed where they were: it looked as if nothing had happened.)
const { test, expect } = require('./helpers');

const PAGES = ['', 'about/', 'method/', 'listing/', 'data/', 'chains/bitcoin/', 'chains/qrl/'];
// every piece of text in view with its height on the screen
const seen = () => {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), r = document.createRange(), out = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (!n.data.trim() || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(n.parentElement.tagName)) continue;
    r.selectNodeContents(n); const b = r.getBoundingClientRect();
    if (b.height && b.bottom > 0 && b.top < innerHeight) out.push(n.data.trim() + '@' + Math.round(b.top / 10));
  }
  return out.join('|');
};
const links = () => [...new Set([...document.querySelectorAll('#app a[href*="#"]')].filter((a) => a.pathname === location.pathname && a.hash.length > 1 && a.target !== '_blank' && a.getClientRects().length && !a.closest('details:not([open])')).map((a) => a.hash))];

for (const path of PAGES) {
  test(`Every in-page link answers on screen: /${path}`, async ({ page, u }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(u(path));
    const all = await page.evaluate(links);
    if (!path) expect(all.filter((h) => h.startsWith('#chains?')).length, 'the three numbers').toBeGreaterThanOrEqual(3);
    for (const h of all.slice(0, 12)) {
      await page.goto('about:blank');
      await page.goto(u(path));
      await page.evaluate(() => document.fonts.ready);
      const a = page.locator('#app a[href$="' + h + '"]:visible').first();
      await a.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await page.waitForTimeout(150);
      const before = await page.evaluate(seen);
      await a.evaluate((e) => e.click());
      await expect.poll(async () => (await page.evaluate(seen)) !== before, { message: `${h} changes nothing in view` }).toBe(true);
    }
  });
}
