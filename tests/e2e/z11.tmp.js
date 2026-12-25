const { chromium } = require('@playwright/test');
(async () => { const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
 for (const [n, u] of [['新', 'http://127.0.0.1:8398/post-quantum-blockchains/'], ['线上', 'https://balance0014.github.io/post-quantum-blockchains/']]) { const p = await c.newPage(); await p.goto(u); await p.waitForTimeout(800);
  console.log(n, await p.evaluate(() => { document.querySelectorAll('main section, .figs, footer.site').forEach((s) => { s.style.contentVisibility = 'visible'; }); const l = document.querySelector('#chains').nextElementSibling.nextElementSibling; const w = (e, d) => d > 3 ? [] : [...e.children].flatMap((k) => [`${'-'.repeat(d)}${k.tagName}.${String(k.className).slice(0, 18)} ${k.offsetHeight} ${k.children.length ? '' : k.textContent.slice(0, 70)}`, ...w(k, d + 1)]); return w(l, 0).join('\n'); })); }
 await b.close(); })();
