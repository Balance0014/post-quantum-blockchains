const { chromium } = require('@playwright/test');
(async () => { const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await c.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); await p.goto('http://127.0.0.1:8398/post-quantum-blockchains/official/'); await p.waitForTimeout(700);
 await p.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; })); await p.waitForTimeout(400);
 const n = await p.locator('a.of-n').count(); let bad = [], close = 0;
 for (let i = 0; i < n; i++) { const [x, y, w] = await p.locator('a.of-n').nth(i).evaluate((e) => { e.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width]; });
  await p.mouse.move(x, y + 50); await p.mouse.move(x, y, { steps: 3 }); await p.waitForTimeout(50);
  const g = await p.evaluate(([x, y]) => { const m = document.elementFromPoint(x, y), a = m && m.closest('a.of-n'); return a ? [...document.querySelectorAll('a.of-n')].indexOf(a) : (m ? m.tagName + '.' + m.className : null); }, [x, y]); if (g !== i) bad.push([i, g, Math.round(x), Math.round(y), Math.round(w)]); }
 console.log(n, '指错', bad.length, JSON.stringify(bad)); await b.close(); })();
