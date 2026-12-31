// The deadline chart on /official/ says how binding each date is and for whom without a click, and no text of a row runs into another.
const { test, expect } = require('@playwright/test');

for (const p of ['official/', 'zh/official/']) {
  test(`every deadline says whether it is a rule and for whom: ${p}`, async ({ page, baseURL }) => {
    const F = await (await page.request.get(new URL('data/authority-deadlines.json', baseURL).href)).json();
    const zh = p.startsWith('zh/'), k = zh ? 'zh' : 'en';
    await page.goto(p);
    const phone = page.viewportSize().width <= 600;
    const shown = F.jurisdictions.map((j) => ({ j, ms: j.milestones.filter((m) => m.verified && m.year >= 2024 && m.year <= 2035) })).filter((x) => x.ms.length);
    expect(shown.length).toBeGreaterThan(5);
    const n = shown.reduce((s, x) => s + x.ms.length, 0);
    if (phone) {
      const rows = await page.locator('.ld-it').evaluateAll((a) => a.map((e) => { e.open = true; return e.querySelector('summary').innerText; })); // 0.7.63: a phone shows one line a date, for whom stands in the opened line
      expect(rows.length).toBe(n);
      for (const { ms } of shown) for (const m of ms) if (m.force) expect(rows.some((r) => r.includes(m[`force_${k}`]) && r.includes(m[`who_${k}`])), `${m.year} ${m[`who_${k}`]}`).toBe(true);
    } else {
      const rows = await page.locator('.ld-row:not(.ld-head)').evaluateAll((a) => a.map((e) => e.innerText));
      expect(rows.length).toBe(shown.length);
      for (const { j, ms } of shown) for (const m of ms) if (m.force) expect(rows.some((r) => r.includes(m[`force_${k}`]) && r.includes(m[`who_${k}`])), `${j.id} ${m.year}`).toBe(true);
      const hits = await page.evaluate(() => [...document.querySelectorAll('.ld-row:not(.ld-head)')].flatMap((r) => {
        const box = (s) => [...r.querySelectorAll(s)].map((e) => [e.textContent, e.getBoundingClientRect()]);
        const dates = box('.ld-y'), texts = box('.ld-fs>span, .ld-name>*');
        return dates.flatMap(([a, x]) => texts.filter(([, y]) => x.left < y.right && y.left < x.right && x.top < y.bottom && y.top < x.bottom).map(([b]) => `${a} on ${b}`));
      }));
      expect(hits).toEqual([]);
      /* a date opened from the chart shows the document's own words */
      const quotes = shown.flatMap((x) => x.ms.map((m) => m.quote)), flat = (s) => s.replace(/\s+/g, ' ');
      for (let i = 0; i < n; i++) {
        await page.locator(`.ld-n[data-ld="${i}"]`).dispatchEvent('click');
        const said = flat(await page.locator('#ld-panel .of-q').innerText());
        expect(quotes.some((q) => said.includes(flat(q).slice(0, 40))), `date ${i}: ${said}`).toBe(true);
      }
    }
    /* solid is a rule, outline is anything else */
    const marks = await page.locator(phone ? '.ld-it .ld-mk' : '.ld-n .ld-mk').evaluateAll((a) => a.filter((e) => e.classList.contains('f-rule')).length);
    expect(marks).toBe(shown.reduce((s, x) => s + x.ms.filter((m) => m.force === 'rule').length, 0));
  });
}
