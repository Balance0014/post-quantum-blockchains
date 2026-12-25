const { chromium } = require('@playwright/test');
(async () => { const [,, port, path, out, w = '1440', h = '1000', theme = 'dark', sel = '', full = ''] = process.argv; const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +w < 500 ? 2 : 1, isMobile: +w < 500, hasTouch: +w < 500 });
  await c.addInitScript((t) => { try { localStorage.setItem('theme', t); localStorage.setItem('pq-theme', t); } catch (e) {} }, theme); const p = await c.newPage();
  p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('C', m.text().slice(0, 200)));
  await p.goto(`http://127.0.0.1:${port}/post-quantum-blockchains/${path}`); await p.waitForTimeout(1200); await p.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
  if (sel) { const l = p.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); if (full === 'el') await l.screenshot({ path: out }); else await p.screenshot({ path: out }); } else await p.screenshot({ path: out, fullPage: full === 'full' });
  await b.close(); })();
