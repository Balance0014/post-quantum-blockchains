const { chromium } = require('@playwright/test');
(async () => { const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await c.newPage(), B = 'http://127.0.0.1:8398/post-quantum-blockchains/';
 await p.goto(B + 'zh/milestones/'); await p.waitForTimeout(400); const s = p.locator('#mo-sub').locator('xpath=ancestor::*[contains(@class,"fig") or self::section][1]');
 for (const t of ['按年', '按月', '按周']) { await p.getByText(new RegExp(t)).first().click(); await p.waitForTimeout(500); const last = p.locator('#mbody .mc').last(); await last.scrollIntoViewIfNeeded(); await last.hover(); await p.waitForTimeout(600); console.log(t, await p.evaluate(() => [[...document.querySelectorAll('#mbody .yax span')].map((x) => x.textContent).join('/'), (document.getElementById('pop') || {}).innerText])); }
 await p.goto(B + 'zh/ml-dsa/'); console.log(await p.evaluate(() => [...document.querySelectorAll('main tr, main li')].filter((r) => /Mantle|Polygon PoS/.test(r.innerText)).map((r) => r.innerText.replace(/\s+/g, ' ').slice(0, 160))));
 await b.close(); })();
