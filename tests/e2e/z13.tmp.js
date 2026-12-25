const { chromium } = require('@playwright/test'), fs = require('fs');
(async () => { const b = await chromium.launch(), out = process.argv[2], css = fs.readFileSync('../../scripts/site/style.css', 'utf8'); let k = 0;
 for (const [w, z] of [[390, ''], [390, 'zh/'], [330, ''], [900, '']]) { const c = await b.newContext({ viewport: { width: w, height: 700 }, isMobile: w < 500, hasTouch: w < 500 }), p = await c.newPage(); await p.goto('http://127.0.0.1:8398/post-quantum-blockchains/' + z); await p.addStyleTag({ content: css });
  await p.evaluate(() => document.querySelector('#chains .ledger').classList.add('full')); await p.waitForTimeout(400); const l = p.locator('#tbody tr', { hasText: 'BNB' }).first(); await l.evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 260)); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/t${k++}.png` }); }
 await b.close(); })();
