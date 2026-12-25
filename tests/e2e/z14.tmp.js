const { test } = require('./helpers');
test('len', async ({ page, u }) => { await page.setViewportSize({ width: 375, height: 812 }); await page.goto(u('')); await page.waitForTimeout(1500);
  console.log('LEN ' + JSON.stringify(await page.evaluate(() => { const o = [['all', document.documentElement.scrollHeight]]; const go = (e, d, m) => [...e.children].forEach((c) => { const r = c.getBoundingClientRect(); if (r.height > 6) { o.push(['.'.repeat(d) + c.tagName.toLowerCase() + '.' + String(c.className).slice(0, 14) + '#' + c.id + ' ' + (d > 1 ? c.textContent.trim().slice(0, 24) : ''), Math.round(r.height), Math.round(r.top + scrollY)]); if (d < m) go(c, d + 1, m); } }); go(document.querySelector('#chains'), 0, 1); go(document.querySelector('#overview'), 0, 1); return o; })));
});
