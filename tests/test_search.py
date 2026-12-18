"""The chain search (0.7.4, 12-09): every search box on the site calls PQSearch.find in scripts/site/search.js. This runs
the acceptance list in tests/fixtures/search-cases.json on it, with the chains as the pages show them, on English and
Chinese pages. tests/e2e/search.spec.js runs the same list in the boxes themselves.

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
const {chains, cases} = JSON.parse(require("fs").readFileSync(0, "utf8"));
const out = [];
for (const k of cases) for (const lang of k.lang ? [k.lang] : ["en", "zh"]) {
  const r = S.find(chains, k.q, {lang, hay: (c) => c.hay});
  out.push({q: k.q, lang, go: r.go ? r.go.id : null, ids: r.hits.map((h) => h.c.id), cats: r.hits.map((h) => h.c.category)});
}
/* every chain's own name, ticker, Chinese name and aliases open that chain, unless another chain has the same one */
const own = {};
for (const c of chains) for (const k of [c.name, c.ticker, c.zh_name, c.id, ...c.aliases].filter(Boolean)) (own[S.norm(k)] = own[S.norm(k)] || new Set()).add(c.id);
const self = [];
for (const c of chains) for (const k of [c.name, c.ticker, c.zh_name, ...c.aliases].filter(Boolean)) {
  if (own[S.norm(k)].size > 1) continue;
  for (const lang of ["en", "zh"]) { const r = S.find(chains, k, {lang, hay: (x) => x.hay}); if (!r.go || r.go.id !== c.id) self.push(`${k} (${lang}) opens ${r.go && r.go.id}, not ${c.id}`); }
}
process.stdout.write(JSON.stringify({out, self}));
"""


def chains():
    *_, views, watch = B.site_all()
    views = views + watch  # the search boxes search the listed chains and the ones pending listing (the home page sends both)
    return [{'id': v['id'], 'name': v['name'], 'zh_name': v['zh_name'], 'ticker': v['ticker'], 'aliases': v['aliases'],
             'pinyin': v['pinyin'], 'rank': v['rank'], 'stage': v['stage'], 'category': v['category'],
             'hay': ' '.join([v['algo'].get('en', ''), v['algo'].get('zh', ''), *[B.FAM_WORDS.get(f, '') for f in v['fam']], *[B.SIG_FAM_WORDS.get(f, '') for f in v['sfam']], *[n['scheme'] for n in v['nist'] if n['scheme']]])}
            for v in views]


@unittest.skipUnless(shutil.which('node'), 'needs node')
class Search(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cases = json.loads((ROOT / 'tests/fixtures/search-cases.json').read_text(encoding='utf-8'))['cases']
        p = subprocess.run(['node', '-e', RUN, str(ROOT / 'scripts/site/search.js')], input=json.dumps({'chains': chains(), 'cases': cls.cases}),
                           capture_output=True, text=True, check=True)
        r = json.loads(p.stdout)
        cls.res, cls.self = r['out'], r['self']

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
