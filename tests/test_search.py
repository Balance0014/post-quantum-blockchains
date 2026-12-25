"""The chain search (0.7.4, 12-09): every search box on the site calls PQSearch.find in scripts/site/search.js. This runs
the acceptance list in tests/fixtures/search-cases.json on it, with the chains as the pages show them, on English and
Chinese pages. tests/e2e/search.spec.js runs the same list in the boxes themselves.

No wrong door (0.7.41: 泰达币, which is USDT, opened Cardano): every name of every token we know is answered as that token, and every
name, ticker, Chinese name and alias of every chain opens that chain, also in traditional characters and with $ in front.

  python3 -B tests/test_search.py
"""
import json
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402

RUN = r"""
const S = require(process.argv[1]);
const {chains, cases, tokens, trad} = JSON.parse(require("fs").readFileSync(0, "utf8"));
const find = (q, lang) => S.find(chains, q, {lang, hay: (c) => c.hay, tokens});
const out = [];
for (const k of cases) for (const lang of k.lang ? [k.lang] : ["en", "zh"]) {
  const r = find(k.q, lang);
  out.push({q: k.q, lang, token: r.token ? r.token[0] : null, go: r.go ? r.go.id : null, ids: r.hits.map((h) => h.c.id), cats: r.hits.map((h) => h.c.category)});
}
const old = (k) => [...k].map((x) => trad[x] || x).join("");
/* every chain's own name, ticker, Chinese name and aliases open that chain (also in traditional characters, and with $ in front), unless another
   chain has the same one, and list no chain whose algorithm text only mentions it */
const names = (c) => [c.name, c.ticker, c.zh_name, ...c.aliases].filter(Boolean), own = {};
for (const c of chains) for (const k of [c.id, ...names(c)]) (own[S.norm(k)] = own[S.norm(k)] || new Set()).add(c.id);
const self = [], door = [];
for (const c of chains) for (const k of names(c)) {
  if (own[S.norm(k)].size > 1) continue;
  for (const q of new Set([k, "$" + k, old(k)])) for (const lang of ["en", "zh"]) {
    const r = find(q, lang);
    if (!r.go || r.go.id !== c.id) self.push(`${q} (${lang}) opens ${r.go && r.go.id}, not ${c.id}`);
    const said = r.hits.filter((h) => h.tier === 6 && !S.norm(h.c.hay.split("|").slice(2).join("|")).includes(S.norm(k))).map((h) => h.c.id);
    if (said.length) self.push(`${q} (${lang}) lists ${said}, whose algorithm text only mentions it`);
  }
  /* one letter in front of a short ticker is another coin (WBTC, stETH, JSOL), one character changed in a short Chinese name too (泰达币, 艾达币) */
  const n = S.norm(k), near = /^[a-z0-9]{2,5}$/.test(n) ? ["w", "s", "b", "c"].map((x) => x + n) : /^[\u4e00-\u9fff]{2,3}$/.test(n) ? [...n].map((_, i) => n.slice(0, i) + "\u732b" + n.slice(i + 1)) : [];
  for (const q of near) { const r = find(q, "zh"); if (r.go && !r.exact) door.push(`${q}: opens ${r.go.id}, one letter from ${k}`); }
}
/* every name of every token is answered as that token and opens nothing, unless a chain has exactly that name */
const words = (tk) => [tk[0], tk[1], tk[2], ...(tk[5] || [])].filter(Boolean);
for (const tk of tokens) for (const k of words(tk)) {
  if (own[S.norm(k)]) continue;
  for (const q of new Set([k, "$" + k, k + " token", ...(k.length > 1 ? [k + "币"] : []), old(k)])) for (const lang of ["en", "zh"]) {
    const r = find(q, lang), same = r.token && words(r.token).some((x) => S.forms(x).some((y) => S.forms(k).includes(y)));
    if (r.go || !same) door.push(`${q} (${lang}), the token ${tk[0]}: opens ${r.go && r.go.id}, said to be ${r.token && r.token[0]}`);
  }
}
process.stdout.write(JSON.stringify({out, self, door, map: [S.TRAD, S.SIMP]}));
"""


def chains():
    *_, views, watch = B.site_all()
    views = views + watch  # the search boxes search the listed chains and the ones pending listing (the home page sends both)
    return [{'id': v['id'], 'name': v['name'], 'zh_name': v['zh_name'], 'ticker': v['ticker'], 'aliases': v['aliases'],
             'pinyin': v['pinyin'], 'rank': v['rank'], 'stage': v['stage'], 'category': v['category'],
             'hay': B.search_hay(v)}
            for v in views]


# one traditional form of each simplified character in the names, for the readers of Taiwan and Hong Kong (written by hand, apart from the map in search.js)
OLD = dict(zip('币饼链场门罗现莱达尔诺协议联网计机库区马树图顿欧经', '幣餅鏈場門羅現萊達爾諾協議聯網計機庫區馬樹圖頓歐經'))


@unittest.skipUnless(shutil.which('node'), 'needs node')
class Search(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cases = json.loads((ROOT / 'tests/fixtures/search-cases.json').read_text(encoding='utf-8'))['cases']
        cls.chains, (cls.tokens, _) = chains(), B.search_tokens(json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8')), {})
        p = subprocess.run(['node', '-e', RUN, str(ROOT / 'scripts/site/search.js')], input=json.dumps({'chains': cls.chains, 'cases': cls.cases, 'tokens': cls.tokens, 'trad': OLD}),
                           capture_output=True, text=True, check=True)
        r = json.loads(p.stdout)
        cls.res, cls.self, cls.door, cls.map = r['out'], r['self'], r['door'], r.get('map')

    def test_cases(self):
        bad = []
        by = {}
        for r in self.res:
            by.setdefault(r['q'], []).append(r)
        for k in self.cases:
            for r in by[k['q']]:
                if k['lang'] if 'lang' in k else False:
                    if r['lang'] != k['lang']:
                        continue
                tag = f"{k['q']!r} ({r['lang']})"
                if r['go'] != k['go']:
                    bad.append(f"{tag}: Enter opens {r['go']}, expected {k['go']}")
                if r['token'] != k.get('token'):
                    bad.append(f"{tag}: said to be the token {r['token']}, expected {k.get('token')}")
                if k.get('first') and (not r['ids'] or r['ids'][0] != k['first']):
                    bad.append(f"{tag}: first row {r['ids'][:1]}, expected {k['first']}")
                if k.get('first_two') and sorted(r['ids'][:2]) != sorted(k['first_two']):
                    bad.append(f"{tag}: first two {r['ids'][:2]}, expected {k['first_two']}")
                for i in k.get('has', []):
                    if i not in r['ids']:
                        bad.append(f"{tag}: {i} not listed ({r['ids'][:8]})")
                for i in k.get('absent', []):
                    if i in r['ids']:
                        bad.append(f"{tag}: {i} listed")
                if k.get('both_lines') and not {'native', 'needs_upgrade'} <= set(r['cats']):
                    bad.append(f"{tag}: only {set(r['cats'])}")
                if k.get('none') and r['ids']:
                    bad.append(f"{tag}: expected nothing, got {r['ids'][:5]}")
        self.assertEqual(bad, [], '\n' + '\n'.join(bad))

    def test_every_name_opens_its_chain(self):
        self.assertEqual(self.self, [], '\n' + '\n'.join(self.self))

    def test_no_wrong_door(self):
        """A token is answered as a token, whatever it is called, and a name one letter from a short ticker or name opens nothing."""
        self.assertEqual(self.door, [], f'{len(self.door)} wrong doors\n' + '\n'.join(self.door[:80]))

    def test_traditional_characters(self):
        """Every simplified character in a coin's name has its traditional form in the map: Big5 cannot write a character only simplified Chinese has."""
        old, new = self.map
        self.assertEqual(len(old), len(new))
        text = ''.join(str(x) for c in self.chains for x in [c['zh_name'] or '', *c['aliases']]) + ''.join(str(x) for t in self.tokens for x in [t[1], *(t[5] if len(t) > 5 else [])])

        def big5(ch):
            try:
                return bool(ch.encode('big5'))
            except UnicodeEncodeError:
                return False
        self.assertEqual(sorted({ch for ch in text if '\u4e00' <= ch <= '\u9fff' and not big5(ch) and ch not in new}), [])

    def test_an_address_of_any_chain_is_known(self):
        """The search says where an address can be checked: one of every chain the address check knows, and never the name of a scheme."""
        yes = [x['input'] for x in json.loads((ROOT / 'tests' / 'address_examples.json').read_text())['examples']] + ['0.0.1234']
        names = [n for v in self.chains for n in [v['name'], *v['aliases'], *v['hay'].split('|')]]
        no = ['SPHINCS+-SHAKE-128s-simple', 'falcon-512-padded-shake256', 'a' * 300, 'quantum resistant ledger 2', *names]
        self.assertGreater(len(yes), 20)
        js = 'const S=require(process.argv[1]),q=JSON.parse(require("fs").readFileSync(0,"utf8"));process.stdout.write(JSON.stringify(q.map(S.isAddr)))'
        p = subprocess.run(['node', '-e', js, str(ROOT / 'scripts/site/search.js')], input=json.dumps(yes + no), capture_output=True, text=True, check=True)
        got = json.loads(p.stdout)
        self.assertEqual([q for q, g in zip(yes, got) if not g], [])
        self.assertEqual([q for q, g in zip(no, got[len(yes):]) if g], [])

    def test_same_in_both_languages(self):
        """Without a language of its own, a case gives the same Enter and the same rows on English and Chinese pages."""
        bad = []
        for k in self.cases:
            if 'lang' in k:
                continue
            en, zh = [r for r in self.res if r['q'] == k['q'] and r['lang'] in ('en', 'zh')][:2]
            if (en['go'], en['ids']) != (zh['go'], zh['ids']):
                bad.append(f"{k['q']!r}: en {en['go']} {en['ids'][:4]} / zh {zh['go']} {zh['ids'][:4]}")
        self.assertEqual(bad, [], '\n' + '\n'.join(bad))


if __name__ == '__main__':
    unittest.main()
