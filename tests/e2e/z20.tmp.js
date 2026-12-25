const { chromium } = require('@playwright/test');
(async () => { const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), p = await c.newPage();
 await p.goto('http://127.0.0.1:8398/post-quantum-blockchains/zh/'); await p.locator('#check input, .form.check input').first().fill('量子'); await p.waitForTimeout(600);
 console.log(await p.evaluate(() => { const l = document.getElementById('check-l'); const r = [...l.querySelectorAll('li,a,[role=option]')].find((x) => /ETH/.test(x.innerText)); return r.outerHTML.replace(/<svg.*?<\/svg>/g, '').slice(0, 900) + '\n' + r.className + ' ' + getComputedStyle(r).display + ' ' + getComputedStyle(r).gridTemplateColumns; })); await b.close(); })();
