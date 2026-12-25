const { chromium } = require('@playwright/test');
(async () => { const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
 for (const [n, base] of [['新', 'http://127.0.0.1:8398/post-quantum-blockchains/'], ['线上', 'https://balance0014.github.io/post-quantum-blockchains/']]) { const p = await c.newPage(); await p.goto(base); await p.waitForTimeout(800);
  console.log(n, await p.evaluate(() => { document.querySelectorAll('main section, .figs, #fig-algo, footer.site').forEach((s) => { s.style.contentVisibility = 'visible'; }); return JSON.stringify([document.documentElement.scrollHeight / innerHeight, [...document.querySelectorAll('#app > *')].map((e) => (e.id || e.className.slice(0, 20)) + ' ' + e.offsetHeight), document.querySelector('.news').offsetHeight]); })); 
  await p.goto(base + 'zh/'); await p.waitForTimeout(800); console.log(n, 'zh news', await p.evaluate(() => document.querySelector('.news').offsetHeight + ' ' + document.querySelector('.news').innerText.slice(0, 120))); }
 await b.close(); })();
