const { chromium } = require('@playwright/test');
(async () => { const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1280, height: 900 } }), p = await c.newPage(), B = 'http://127.0.0.1:8398/post-quantum-blockchains/';
 await p.goto(B + 'token-economics/'); console.log(await p.evaluate(() => [...document.querySelectorAll('main tbody tr')].map((r) => [Math.round(r.getBoundingClientRect().height), r.innerText.replace(/\s+/g, ' ').slice(0, 260)]).filter((x) => x[0] > 90)));
 await p.goto(B + 'chains/mochimo/'); await p.screenshot({ path: process.argv[2] + '/moch.png', fullPage: true }); await b.close(); })();
