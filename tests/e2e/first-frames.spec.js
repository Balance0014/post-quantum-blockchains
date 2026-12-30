// 0.7.57: no page is wider than a phone in any frame, from the first one drawn. The other width tests look at a page that has settled; on an iPhone the page to
// make an image could be pushed 304 px to the side for its first second, until the site's own list had taken the place of a plain <select>.
const { test, expect } = require('./helpers');
const fs = require('fs'), path = require('path');

const SITE = path.resolve(__dirname, process.env.SERVE_DIR || '../../_serve', 'post-quantum-blockchains');
const PARTS = 3;
const pages = () => ['', ...fs.readdirSync(SITE).filter((d) => d !== 'zh' && d !== '_' && fs.existsSync(`${SITE}/${d}/index.html`)).map((d) => `${d}/`),
  'changes/2026-12/', 'compare/bitcoin-vs-ethereum/', 'compare/?c=bitcoin,ethereum,solana,zcash', 'view/sgn-both/', 'view/?stage=4', 'make/?k=board', 'chains/bitcoin/', 'chains/ethereum/', 'chains/starknet/', 'chains/nostra/'];

for (let part = 0; part < PARTS; part++) {
  test(`No page is wider than the phone, from its first frame on, part ${part + 1} of ${PARTS}`, async ({ page, u, isMobile }) => {
    test.skip(!isMobile, 'a phone screen is the narrow one');
    await page.addInitScript(() => {
      const w = window.__wide = { n: 0, max: 0, at: 0, who: '' };
      const look = () => {
        const se = document.documentElement, over = se ? se.scrollWidth - innerWidth : 0;
        if (document.body) { w.n++; if (over > w.max) { w.max = over; w.at = Math.round(performance.now()); w.who = [...document.querySelectorAll('select,table,pre,svg,img')].filter((e) => e.scrollWidth > innerWidth || e.getBoundingClientRect().right > innerWidth + 1).slice(0, 3).map((e) => `${e.localName}#${e.id}.${e.className.baseVal ?? e.className}`).join(' '); } }
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    const list = pages().filter((_, i) => i % PARTS === part), bad = [];
    expect(list.length).toBeGreaterThan(8);
    for (const p of list) {
      if (!p.includes('?') && !fs.existsSync(`${SITE}/${u(p)}index.html`)) continue; // a page made in one language
      await page.goto(u(p));
      await page.waitForTimeout(400); await expect.poll(() => page.evaluate(() => window.__wide.n), `/${u(p)}: frames drawn`).toBeGreaterThan(3);
      const w = await page.evaluate(() => window.__wide);
      expect(w.n, `/${u(p)}: frames looked at`).toBeGreaterThan(3);
      if (w.max > 1) bad.push(`/${u(p)}: ${w.max}px too wide, ${w.at} ms after it was opened ${w.who}`);
    }
    expect(bad).toEqual([]);
  });
}
