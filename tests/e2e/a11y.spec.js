// Using the site with the keyboard alone, and the structure a screen reader relies on:
// landmarks, names on buttons and links, and a text alternative for every chart.
const { test, expect, pathOf } = require('./helpers');

// Tab until the element matching `selector` has focus (at most `max` presses)
async function tabTo(page, selector, max = 150) {
  for (let i = 0; i < max; i++) {
    if (await page.evaluate((s) => !!document.activeElement && document.activeElement.matches(s), selector)) return i;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Tab never reached ${selector}`);
}

test.describe('Keyboard only', () => {
  test('Check a coin, the chain page, the Share menu, its copy button and the citation', async ({ page, u, phone, lang, browserName }) => {
    test.skip(phone, 'a phone has no keyboard; the same controls are clicked in live.spec.js and pages.spec.js');
    await page.goto(u(''));
    // 1. into the search box: the first Tab stops are the skip link, then the header
    await tabTo(page, '#check-q');
    await page.keyboard.type(lang === 'zh' ? '比特币' : 'bitcoin');
    const list = page.locator('#check-l');
    await expect(list).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await expect(list.locator('[role=option][aria-selected=true]')).toHaveCount(1);
    await page.keyboard.press('Enter');
    await page.waitForURL('**/chains/bitcoin/');
    expect(pathOf(page)).toMatch(/\/chains\/bitcoin\/$/);
    // 2. on the chain page, Tab to the Share button; Enter opens the menu
    await expect(page.locator('h1')).toBeVisible();
    const b = page.locator('.dhead .share-b');
    await tabTo(page, '.dhead .share-b');
    await expect(b).toBeFocused();
    await page.keyboard.press('Enter');
    const pop = page.locator('#sh-chain');
    await expect(pop).toBeVisible();
    await expect(pop).toHaveAttribute('aria-label', /.+/);
    await expect(b).toHaveAttribute('aria-expanded', 'true');
    // 3. Tab into the menu to the link's copy button and copy it with the keyboard
    // the ready-made text is a small row below the buttons: open it from the keyboard first
    await tabTo(page, '#sh-chain .sp-txt > summary');
    await page.keyboard.press('Enter');
    const cb = pop.locator('[data-shu]');
    await tabTo(page, '#sh-chain [data-shu]');
    await expect(cb).toBeFocused();
    const url = await cb.getAttribute('data-shu');
    await page.keyboard.press('Enter');
    await expect(page.locator('#pop')).toHaveText(/^(Link copied|链接已复制|Copied|已复制)$/);
    if (browserName === 'chromium') expect((await page.evaluate(() => navigator.clipboard.readText())).trim()).toBe(`${await cb.getAttribute('data-t')}${/[：。]$/.test(await cb.getAttribute('data-t')) ? '' : ' '}${url}`); // the share text, then the link (12-16)
    // 4. the citation formats open from the keyboard too
    await tabTo(page, '#sh-chain .sp-cite > summary');
    await page.keyboard.press('Enter');
    await expect(pop.locator('.sp-cite pre')).toHaveCount(3);
    // 5. Escape closes the menu and gives focus back to the button
    await page.keyboard.press('Escape');
    await expect(pop).toBeHidden();
    await expect(b).toBeFocused();
    await expect(b).toHaveAttribute('aria-expanded', 'false');
  });

  test('the first Tab on any page offers "Skip to content", which moves focus past the menu to the content', async ({ page, u, phone }) => {
    test.skip(phone, 'no keyboard on a phone');
    for (const p of ['', 'chains/bitcoin/', 'method/']) {
      await page.goto(u(p));
      await page.keyboard.press('Tab');
      const s = page.locator('a.skip');
      await expect(s, `first stop on /${p}`).toBeFocused();
      await expect(s).toBeInViewport();
      await expect(s, `the first stop on /${p} has a name`).toHaveText(/\S/);
      await page.keyboard.press('Enter');
      await expect(page.locator('main#main'), `/${p}: focus is in the content`).toBeFocused();
    }
  });
});

const PAGES = ['', 'chains/bitcoin/', 'attention/', 'method/', 'about/', 'data/'];

test.describe('Structure for assistive technology', () => {
  for (const p of PAGES) {
    test(`/${p}: one main, a banner, a footer, named navigation, one h1`, async ({ page, u }) => {
      await page.goto(u(p));
      await expect(page.locator('main')).toHaveCount(1);
      await expect(page.locator('header.top, [role=banner]')).toHaveCount(1);
      await expect(page.locator('footer.site, [role=contentinfo]')).toHaveCount(1);
      await expect(page.locator('h1')).toHaveCount(1);
      const navs = await page.locator('nav').evaluateAll((ns) => ns.map((n) => n.getAttribute('aria-label') || n.getAttribute('aria-labelledby') || ''));
      expect(navs.length).toBeGreaterThan(0);
      expect(navs.filter((l) => !l), 'every nav has a name').toEqual([]);
      const lang = await page.locator('html').getAttribute('lang');
      expect(lang).toMatch(/^(en|zh-Hans)$/);
    });

    test(`/${p}: every button, link, input and image has a name`, async ({ page, u }) => {
      await page.goto(u(p));
      const bad = await page.evaluate(() => {
        const name = (el) => {
          const t = (el.getAttribute('aria-label') || '').trim();
          if (t) return t;
          const by = el.getAttribute('aria-labelledby');
          if (by && by.split(/\s+/).some((id) => (document.getElementById(id)?.textContent || '').trim())) return 'ref';
          if (el.labels && el.labels.length && [...el.labels].some((l) => l.textContent.trim())) return 'label';
          if ((el.textContent || '').trim()) return 'text';
          if (el.getAttribute('title')) return 'title';
          if (el.querySelector('img[alt]:not([alt=""]), [aria-label]')) return 'inner';
          return '';
        };
        const shown = (el) => { return !el.closest('[hidden]') && getComputedStyle(el).display !== 'none'; };
        const out = [];
        document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, summary').forEach((el) => {
          if (!shown(el)) return;
          if (!name(el)) out.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className ? '.' + String(el.className).split(' ')[0] : ''}`);
        });
        document.querySelectorAll('img').forEach((i) => { if (!i.hasAttribute('alt')) out.push(`img ${i.getAttribute('src')} without alt`); });
        return out;
      });
      expect(bad, 'controls without a name').toEqual([]);
    });
  }

  test('every chart on the home and milestones pages has a title, a source line and a text alternative', async ({ page, u, phone }) => {
    const figs = [];
    for (const p of ['', 'milestones/']) {
    await page.goto(u(p));
    figs.push(...await page.evaluate(() => [...document.querySelectorAll('figure.fig')].map((f) => {
      const body = f.querySelector('.fig-b');
      const alt = body && body.querySelector('[role=img][aria-label], img[alt]:not([alt=""]), table, ul, ol, dl');
      const text = body ? (body.textContent || '').replace(/\s+/g, ' ').trim() : '';
      return { id: f.id, titled: !!(f.getAttribute('aria-labelledby') && document.getElementById(f.getAttribute('aria-labelledby'))?.textContent.trim()),
               caption: !!f.querySelector('figcaption'), alt: !!alt, chars: text.length };
    })));
    }
    expect(figs.length).toBeGreaterThanOrEqual(5); // 0.7.31: the dates ahead joined the first chart of /milestones/, the chart of running times went
    for (const f of figs) {
      expect(f.titled, `${f.id} has a heading naming it`).toBe(true);
      expect(f.caption, `${f.id} has a caption with its source`).toBe(true);
      expect(f.alt || f.chars > 60, `${f.id} has a text alternative (a labelled image role, a table or list, or readable text)`).toBe(true);
    }
  });

  test('every chart, drawn as an SVG or a role=img block, has a label on the attention and chain pages too', async ({ page, u }) => {
    for (const p of ['attention/', 'chains/bitcoin/']) {
      await page.goto(u(p));
      const bad = await page.evaluate(() => [...document.querySelectorAll('svg')]
        .filter((s) => !s.closest('button, a, summary, [aria-hidden=true]') && s.getAttribute('aria-hidden') !== 'true' && s.getBoundingClientRect().width > 120)
        .filter((s) => !(s.getAttribute('aria-label') || s.querySelector('title') || s.closest('[role=img][aria-label], figure')?.querySelector('figcaption, [role=img][aria-label]')))
        .map((s) => (s.closest('[id]') || {}).id || 'svg'));
      expect(bad, `${p}: large drawings without a text alternative`).toEqual([]);
    }
  });
});

// 0.7.41: axe on one page of each kind, English on a desktop in light colours and Chinese on a phone in dark ones.
// What it reports and we leave is in tests/check_ignore.tsv, one line each with the reason.
const AXE_PAGES = ['', 'chains/', 'chains/bitcoin/', 'compare/', 'compare/bitcoin-vs-ethereum/', 'designers/', 'milestones/', 'official/',
  'questions/', 'attention/', 'x/', 'data/', 'make/', 'use/', 'view/cov-testnet/', 'method/', 'about/', 'changes/', 'quantum-address-check/',
  'listing/', 'verify/', 'fix/', 'disclaimer/', 'edge-cases/', 'ethereum-layer-2/', 'quantum-threat/', 'ml-dsa/',
  'quantum-resistant-blockchains/', 'quantum-resistant-privacy-coins/', 'topics/', 'did-ai-break-bitcoin/', 'notes/', 'no-such-page/'];
const AXE_IGNORED = require('fs').readFileSync(require('path').join(__dirname, '..', 'check_ignore.tsv'), 'utf8').split('\n')
  .map((l) => l.split('\t')).filter((c) => c[0] === 'axe').map((c) => [c[1].split(' ')[0], c[1].slice(c[1].indexOf(' ') + 1)]);

test('axe finds nothing on one page of each kind', async ({ page, u }, info) => {
  test.skip(!['en-desktop', 'zh-phone'].includes(info.project.name), 'one run on a desktop, one on a phone');
  test.setTimeout(240_000);
  await page.emulateMedia({ colorScheme: info.project.name === 'en-desktop' ? 'light' : 'dark', reducedMotion: 'reduce' });
  await page.addInitScript({ path: require.resolve('axe-core/axe.min.js') });
  const bad = [];
  const look = async (p) => {
    await page.goto(u(p));
    // what a fold holds is looked at too (axe leaves closed content out), from the top of the page (a header over a link is not the link's fault)
    await page.evaluate(() => { document.querySelectorAll('details').forEach((d) => { d.open = true; }); window.scrollTo(0, 0); });
    // /chains/ jumps to its table once it is drawn, unless the reader has begun to scroll: a turn of the wheel says so. 12-30: without it the jump
    // came while axe was measuring, and three links under the header were called too small
    await page.evaluate(() => window.dispatchEvent(new WheelEvent('wheel', { bubbles: true })));
    await expect(async () => { await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(150); expect(await page.evaluate(() => window.scrollY)).toBe(0); }).toPass();
    const found = await page.evaluate(async (ignored) => {
      const r = await window.axe.run(document, {
        preload: false /* the fonts' style sheet is another site's: the page may not fetch it */, resultTypes: ['violations'],
        rules: { 'label-content-name-mismatch': { enabled: true }, 'target-size': { enabled: true } },
      });
      return r.violations.flatMap((v) => v.nodes
        .filter((n) => !ignored.some(([id, sel]) => id === v.id && document.querySelector(n.target[0])?.matches(sel)))
        .map((n) => `${v.id} ${n.target.join(' ')}`));
    }, AXE_IGNORED);
    for (const f of found) bad.push(`/${u(p)}: ${f}`);
    expect(await page.evaluate(() => window.scrollY), `/${u(p)} stood still while it was measured`).toBe(0);
  };
  for (const p of AXE_PAGES) await look(p);
  // and one month's changes (0.7.45: no page of a single day any more) and one designer's page, whose addresses move with the data
  for (const [from, to] of [['changes/', /\/changes\/(\d{4}-\d\d\/)/], ['designers/', /\/(designers\/[a-z0-9-]+\/)/]]) {
    await page.goto(u(from));
    const found = (await page.locator('main').innerHTML()).match(to);
    expect(found, `a page to look at under /${from}`).not.toBeNull();
    await look(from === 'changes/' ? `changes/${found[1]}` : found[1]);
  }
  expect(bad, 'axe violations').toEqual([]);
});

// 0.7.67: the page of one coin was looked at for all of them, and on 91 of 146 two sources of one line lay over each other
test('on every chain page a link is big enough and clear of the next one, also in what opens', async ({ page, u }, info) => {
  test.skip(!['en-desktop', 'zh-phone'].includes(info.project.name), 'one run on a desktop, one on a phone');
  test.setTimeout(400_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript({ path: require.resolve('axe-core/axe.min.js') });
  await page.goto(u('chains/bitcoin/'));
  const ids = await page.evaluate(async (at) => (await (await fetch(at)).json()).chains.map((c) => c.id), '/post-quantum-blockchains/data/chains.json');
  expect(ids.length).toBeGreaterThan(100);
  const bad = [];
  for (const id of ids) {
    await page.goto(u(`chains/${id}/`));
    const found = await page.evaluate(async () => {
      document.querySelectorAll('details').forEach((d) => { d.open = true; }); window.scrollTo(0, 0);
      const r = await window.axe.run(document.querySelector('main'), { preload: false, resultTypes: ['violations'], runOnly: { type: 'rule', values: ['target-size'] }, rules: { 'target-size': { enabled: true } } });
      return r.violations.flatMap((v) => v.nodes.map((n) => n.target.join(' ')));
    });
    for (const f of found) bad.push(`${id}: ${f}`);
  }
  expect(bad).toEqual([]);
});
