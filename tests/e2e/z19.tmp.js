const { chromium } = require('@playwright/test');
(async () => { const b = await chromium.launch(), out = process.argv[2], B = 'http://127.0.0.1:8398/post-quantum-blockchains/';
 const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }), p = await c.newPage();
 await p.goto(B + 'zh/'); await p.locator('#check input, .form.check input').first().fill('量子'); await p.waitForTimeout(600); await p.screenshot({ path: out + '/se1.png' });
 await p.goto(B); await p.locator('#check input, .form.check input').first().fill('bitc'); await p.waitForTimeout(600); await p.screenshot({ path: out + '/se2.png' });
 const d = await b.newContext({ viewport: { width: 1440, height: 900 } }), q = await d.newPage(); await q.goto(B + 'zh/'); await q.waitForTimeout(500);
 const t = q.locator('.hero button.tip, .hero [data-tip], .hero .q').first(); console.log('问号', await t.count()); if (await t.count()) { await t.click(); await q.waitForTimeout(400); } await q.screenshot({ path: out + '/tip1.png' });
 await q.goto(B + 'zh/milestones/'); await q.waitForTimeout(500); const m = await q.evaluate(() => { const e = document.getElementById('mo-sub'); const s = e && e.closest('section,.fig,.card'); const x = document.querySelector('#fig-since'); return [s ? s.innerText.replace(/\s+/g, ' ').slice(0, 700) : '', x ? x.id : '', [...document.querySelectorAll('main *')].filter((n) => n.children.length === 0 && /^2027/.test(n.textContent.trim())).map((n) => n.textContent.trim()).slice(0, 40)]; }); console.log(JSON.stringify(m));
 await b.close(); })();
