// 多页一次截完：node z12.tmp.js <输出目录> <名=路径|宽|主题|选择器> …
const { chromium } = require('@playwright/test');
(async () => { const out = process.argv[2], b = await chromium.launch(), jobs = process.argv.slice(3); let i = 0;
 const work = async () => { while (i < jobs.length) { const [n, r] = jobs[i++].split('='), [path, w, th, sel] = r.split('|'); const ph = +w < 500, c = await b.newContext({ viewport: { width: +w, height: ph ? 844 : 1000 }, deviceScaleFactor: ph ? 1.5 : 1, isMobile: ph, hasTouch: ph });
   await c.addInitScript((t) => { try { localStorage.setItem('pq-theme', t); } catch (e) {} }, th); const p = await c.newPage(); p.on('pageerror', (e) => console.log(n, 'ERR', e.message));
   await p.goto(`http://127.0.0.1:8398/post-quantum-blockchains/${path.replace(/~/g, '=')}`); await p.waitForTimeout(900); const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (wide > 1) console.log(n, '横向多出', wide);
   if (sel) { const l = p.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await l.screenshot({ path: `${out}/${n}.png` }); } else await p.screenshot({ path: `${out}/${n}.png` }); await c.close(); } };
 await Promise.all([work(), work(), work()]); await b.close(); })();
