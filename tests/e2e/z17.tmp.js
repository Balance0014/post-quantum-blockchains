// 滚到某一块再截屏：node z17.tmp.js <目录> 名=路径|宽|主题|选择器 …；一处找不到只报一句
const { chromium } = require('@playwright/test');
(async () => { const b = await chromium.launch(), out = process.argv[2], jobs = process.argv.slice(3); let k = 0;
 const work = async () => { while (k < jobs.length) { const [n, r] = jobs[k++].split('='), [path, w, th, sel] = r.split('|'), ph = +w < 500; const c = await b.newContext({ viewport: { width: +w, height: ph ? 844 : 1000 }, deviceScaleFactor: ph ? 1.5 : 1, isMobile: ph, hasTouch: ph });
  await c.addInitScript((t) => { try { localStorage.setItem('pq-theme', t); } catch (e) {} }, th); const p = await c.newPage(); await p.goto('http://127.0.0.1:8398/post-quantum-blockchains/' + path); await p.waitForTimeout(700);
  if (sel) { const ok = await p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; for (let d = e.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; e.scrollIntoView({ block: 'start', behavior: 'instant' }); scrollBy(0, -90); return true; }, sel); if (!ok) console.log(n, '没有', sel); await p.waitForTimeout(600); }
  await p.screenshot({ path: `${out}/${n}.png` }); await c.close(); } };
 await Promise.all([work(), work(), work()]); await b.close(); })();
