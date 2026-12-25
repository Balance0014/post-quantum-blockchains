// 时间线图：每个点指到自己；期限页的圆圈也一样
const { chromium } = require('@playwright/test');
(async () => { const b = await chromium.launch();
 for (const [w, z, path, sel] of [[1440, 'zh/', 'milestones/', '.cum .pt'], [1440, '', 'milestones/', '.cum .pt'], [820, '', 'milestones/', '.cum .pt'], [1440, 'zh/', 'official/', 'a.of-n'], [390, 'zh/', 'milestones/', '.cum .pt']]) {
  const ph = w < 500, c = await b.newContext({ viewport: { width: w, height: 900 }, isMobile: ph, hasTouch: ph }), p = await c.newPage(); await p.goto('http://127.0.0.1:8398/post-quantum-blockchains/' + z + path); await p.waitForTimeout(700);
  const n = await p.locator(sel).count(), bad = []; if (!n) { console.log(w, path, '没有'); await c.close(); continue; } await p.locator(sel).first().scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
  for (let i = 0; i < n; i++) { const el = p.locator(sel).nth(i); const box = await el.evaluate((e) => { if (e.getBoundingClientRect().top > innerHeight - 80 || e.getBoundingClientRect().top < 120) e.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
   if (ph) { await p.touchscreen.tap(...box); await p.waitForTimeout(60); } else { await p.mouse.move(box[0] - 3, box[1] + 40); await p.mouse.move(box[0], box[1], { steps: 3 }); await p.waitForTimeout(60); }
   const r = await p.evaluate(([x, y, s]) => { const t = document.elementFromPoint(x, y), m = t && t.closest(s), pop = document.getElementById('pop'); return { i: m ? [...document.querySelectorAll(s)].indexOf(m) : -1, pop: pop && !pop.hidden ? pop.innerText.slice(0, 40) : '' }; }, [box[0], box[1], sel]);
   const want = await el.evaluate((e) => e.dataset.card ? JSON.parse(e.dataset.card).t || '' : ''); if (r.i !== i || (want && !r.pop.includes(want))) bad.push([i, r.i, want, r.pop.replace(/\n/g, ' ')]); if (ph) { await p.touchscreen.tap(5, 300); await p.waitForTimeout(30); } }
  console.log(w, z + path, n, '个，指错', bad.length, JSON.stringify(bad.slice(0, 6))); await c.close(); }
 await b.close(); })();
