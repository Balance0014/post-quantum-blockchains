// 0.7.64: every chain is treated the same: a list cut to "+N" shows its first n in the page's own order, and no program gives a chain a place by name
const { test, expect } = require('./helpers');
const fs = require('fs'), path = require('path');

test('a cut list is the first of its own order, whoever is in it', async ({ page, u }) => {
  await page.goto(u(''));
  const r = await page.evaluate(() => {
    const ids = ['qrl', 'mochimo', 'tidecoin', 'abelian', 'cellframe', 'quantumcoin', 'neptune-cash', 'raqcoin'];
    return { cut: PQSay.shownIds(ids, 4), whole: PQSay.shownIds(ids, 8), turned: PQSay.shownIds([...ids].reverse(), 2) };
  });
  expect(r.cut).toEqual(['qrl', 'mochimo', 'tidecoin', 'abelian']); expect(r.whole).toHaveLength(8); expect(r.turned).toEqual(['raqcoin', 'neptune-cash']);
});

test('no program moves a chain by its name', () => {
  const root = path.join(__dirname, '../../scripts'), ids = Object.keys(JSON.parse(fs.readFileSync(path.join(root, '../data/chains.json'), 'utf8')).chains || {}).concat(['raqcoin', 'qrl', 'bitcoin']);
  const move = new RegExp(`(?:unshift|splice|indexOf|includes|FEATURED\\w* = \\[)\\(?\\s*["'](?:${[...new Set(ids)].join('|')})["']`), bad = [];
  for (const f of ['build_site.py', 'share.py', 'covers.py', 'site/app.js', 'site/say.js', 'site/cards.js', 'site/share.js']) { const p = path.join(root, f); if (!fs.existsSync(p)) continue; fs.readFileSync(p, 'utf8').split('\n').forEach((l, i) => { const m = l.match(move); if (m) bad.push(`${f}:${i + 1} ${m[0]}`); }); }
  expect(bad).toEqual([]);
});
