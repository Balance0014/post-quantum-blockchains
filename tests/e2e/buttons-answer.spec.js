// Every kind of button, tab, select and fold on the main pages must answer on the screen the reader is looking at when it is pressed.
// (老板 12-17: the numbers of the home answer were pressed and nothing in view changed. answers-on-screen.spec.js covers in-page links, this one the buttons.)
// "Answers" = something in view changes (text, how far the page is scrolled), or the control itself looks different (its text, colours,
// shadow, opacity, or the fold it heads), or a panel/popup/dialog opens, or the address changes, or a download, a copy or a window.open is asked for.
// The first control of each kind is pressed (same tag, role, id, class, data-* names, section). A control already in its selected state is not pressed.
// Written exceptions (no silent skips): a control already in its selected state is listed as "(already selected)" and not pressed; a select with one
// option is listed as "(one option only)"; a slider handle is moved with the arrow key, as it is not pressed. Nothing else is excused: EXCEPT stays empty
// unless a kind is added here with its reason.
const { test, expect } = require('./helpers');

const EXCEPT = [];

const PAGES = ['', 'x/', 'attention/', 'milestones/', 'official/', 'compare/?c=bitcoin,ethereum', 'designers/', 'make/', 'changes/', 'chains/bitcoin/', 'data/'];

// before any script of the page: counters for what happens outside the view
const hooks = () => {
  window.__acts = 0;
  const note = () => { window.__at = performance.now(); };
  new MutationObserver(note).observe(document, { subtree: true, childList: true, attributes: true, characterData: true }); addEventListener('scroll', note, true);
  const bump = () => { window.__acts++; note(); };
  window.open = () => { bump(); return null; };
  const c = navigator.clipboard;
  if (c) for (const m of ['writeText', 'write']) { const f = c[m] && c[m].bind(c); if (f) try { Object.defineProperty(c, m, { value: (...a) => { bump(); return f(...a).catch(() => {}); }, configurable: true }); } catch (e) { /* locked */ } }
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.hasAttribute('download') || /^blob:|^data:/.test(this.href)) bump(); return click.apply(this, arguments); };
  if (navigator.share) { const s = navigator.share.bind(navigator); navigator.share = (...a) => { bump(); return s(...a).catch(() => {}); }; }
};

// what is in view (text with its height on the screen), the scroll position, open panels, and the address
const view = () => {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), r = document.createRange(), out = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (!n.data.trim() || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(n.parentElement.tagName)) continue;
    r.selectNodeContents(n); const b = r.getBoundingClientRect();
    if (b.height && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth) out.push(n.data.trim() + '@' + Math.round(b.top / 10));
  }
  const panels = [...document.querySelectorAll('dialog[open], [role=dialog]:not([hidden]), #pop:not([hidden]), [aria-modal=true]:not([hidden]), details[open]')].length;
  const h = document.documentElement;
  return JSON.stringify([out.join('|'), Math.round(scrollY), panels, location.href, h.dataset.theme, h.lang, window.__acts]);
};
// how the control itself looks
const self = (el) => {
  const s = getComputedStyle(el), d = el.closest('details');
  return JSON.stringify([el.textContent.trim(), el.value, d && d.open, s.color, s.backgroundColor, s.borderTopColor, s.fontWeight, s.boxShadow, s.opacity, s.textDecorationLine, s.transform, el.getBoundingClientRect().width]);
};

// tags the visible, enabled controls in page order; returns one entry per kind
const tag = () => {
  const sel = 'button, [role=button], [role=tab], select, summary';
  const seen = new Set(), list = [];
  [...document.querySelectorAll(sel)].forEach((el, i) => {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    if (!r.width || !r.height || s.visibility === 'hidden' || s.display === 'none' || el.disabled || el.closest('[hidden], [inert], [aria-hidden="true"], #pop')) return;
    if (r.bottom < 0 || r.right < 0) return;
    for (let d = el.parentElement.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) if (!d.open && !(el.tagName === 'SUMMARY' && el.parentElement === d)) return;
    const sec = (el.closest('[id]:not(#app)') || {}).id || '';
    const key = [el.tagName, el.getAttribute('role'), el.id, String(el.className).split(' ')[0], el.getAttributeNames().filter((n) => n.startsWith('data-')).join(','), sec.replace(/\d+/g, '#')].join('|');
    const on = el.getAttribute('aria-pressed') === 'true' || el.getAttribute('aria-checked') === 'true' || el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-current') === 'true' || el.getAttribute('aria-current') === 'page' || /(^|\s)(on|sel|active|is-on|cur)(\s|$)/.test(el.className);
    if (seen.has(key + on)) return;
    seen.add(key + on); el.setAttribute('data-e2e-b', String(i));
    list.push({ i, key, on, label: (el.textContent || el.getAttribute('aria-label') || el.id || '').trim().slice(0, 30) });
  });
  return list;
};

// Whether the page answers within 3 s of the press. A reading of the whole view is slow (3.8 s on the page of 677 updates with a busy Safari runner, longer
// than the limit itself: in 0.7.42 a button that had answered at once was called silent), so the page is left alone while it works: it is read only once
// something on it has changed (hooks: a note of the time, which costs nothing), and once more when the 3 s are over. The limit is as it was: what comes later is silent.
const LIMIT = 3000;
async function answered(page, el, before, mine) {
  const t0 = Date.now(); let seen = 0;
  for (;;) {
    const at = await page.evaluate(() => window.__at || 0).catch(() => -1), over = Date.now() - t0 >= LIMIT;
    if (at !== seen || over) {
      seen = at;
      if ((await page.evaluate(view).catch(() => 'gone')) !== before || (await el.evaluate(self).catch(() => 'gone')) !== mine) return true;
      if (over) return false;
    }
    await page.waitForTimeout(50);
  }
}

// the longest pages in two parts (12-26): more than two minutes in one test on the Firefox and Safari runners
const PARTS = PAGES.flatMap((p) => (['', 'designers/', 'changes/'].includes(p) ? [[p, 0, 2], [p, 1, 2]] : [[p, 0, 1]]));
for (const [path, part, of] of PARTS) {
  test(`Every kind of button answers on screen: /${path}${of > 1 ? ` (part ${part + 1} of ${of})` : ''}`, async ({ page, u }) => {
    test.setTimeout(path === 'changes/' ? 300000 : 150000); // the longest page: Safari's engine needed 2.6 minutes for it on the test machine (0.7.32)
    await page.addInitScript(hooks);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const open = async () => {
      await page.goto('about:blank');
      await page.goto(u(path));
      await page.evaluate(() => document.fonts.ready);
      if (path === 'make/') await expect(page.locator('#mk-dl')).toBeEnabled({ timeout: 20000 });
      return page.evaluate(tag);
    };
    const kinds = await open();
    expect(kinds.length, 'the page has controls').toBeGreaterThan(3);
    const silent = [], pressed = [];
    for (const k of kinds.filter((x, i) => i % of === part)) {
      const why = EXCEPT.find((re) => re.test(k.key));
      if (k.on) { pressed.push(`${k.label} (already selected)`); continue; }
      const el = page.locator(`[data-e2e-b="${k.i}"]`);
      if (!(await el.count())) { await open(); }
      if (!(await el.count())) continue;
      await el.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const before = await page.evaluate(view), mine = await el.evaluate(self);
      const isSelect = await el.evaluate((e) => e.tagName === 'SELECT');
      if (isSelect) {
        const v = await el.evaluate((e) => { const o = [...e.options].find((x) => x.value !== e.value && !x.disabled); return o && o.value; });
        if (v == null) { pressed.push(`${k.label} (one option only)`); continue; }
        await el.selectOption(v);
      } else if (await el.evaluate((e) => e.getAttribute('role') === 'slider')) { await el.focus(); await page.keyboard.press('ArrowRight'); // a slider handle is moved by keys or drag, not pressed
      } else await el.click({ timeout: 8000 });
      const changed = await answered(page, el, before, mine);
      if (!changed && !why) { silent.push(`${k.key} "${k.label}"`); }
      pressed.push(k.label);
      // back to a clean page when the press moved us or opened something
      await open(); // every press starts on a fresh page: an open menu or a filter would swallow or change the next press
    }
    test.info().annotations.push({ type: 'pressed', description: pressed.join(' | ') });
    if (process.env.PRESSED) console.log(`PRESSED ${path} (${pressed.length}): ${pressed.join(' | ')}`);
    expect(silent, 'pressed and nothing in view changed').toEqual([]);
  });
}

test('The measure itself: a button that answers after the limit is called silent, one on a page that is slow to read is not', async ({ page, u }) => {
  await page.addInitScript(hooks);
  await page.goto(u('disclaimer/'));
  await page.evaluate(() => { document.body.insertAdjacentHTML('afterbegin', '<button id="late">late</button><button id="soon">soon</button><button id="busy">busy</button>');
    const say = (id, ms) => { const b = document.getElementById(id); b.addEventListener('click', () => setTimeout(() => { b.textContent = 'done'; }, ms)); }; say('late', 4600); say('soon', 500); say('busy', 700);
    document.getElementById('busy').addEventListener('click', () => { document.body.dataset.x = '1'; }); // something else on the page changes first
    const w = document.createTreeWalker.bind(document); document.createTreeWalker = (...a) => { const t = performance.now(); while (performance.now() - t < 900) { /* every reading takes 0.9 s */ } return w(...a); }; });
  for (const [id, right] of [['#soon', true], ['#busy', true], ['#late', false]]) {
    const el = page.locator(id), before = await page.evaluate(view), mine = await el.evaluate(self);
    await el.evaluate((e) => e.click());
    expect(await answered(page, el, before, mine), id).toBe(right);
  }
});
