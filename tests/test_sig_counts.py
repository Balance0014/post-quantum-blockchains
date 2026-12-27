"""The signature line of a chain page and its share text count parameter sets, not table rows (0.7.32): a set used for accounts and
for blocks has two rows and is one set; a row that names ML-DSA-44, -65 and -87 is three. The page (app.js) and the generated
share pages (share.py) must count the same for every chain. Also: "Nothing to switch to yet" never stands on a chain where
post-quantum is already the default.

  python3 -B tests/test_sig_counts.py
"""
import json
import re
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402
import share as S  # noqa: E402

APP = (ROOT / 'scripts/site/app.js').read_text(encoding='utf-8')
CHAINS = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))
CHAINS = CHAINS.get('chains', CHAINS)


def row(scheme, params, role='selectable', **k):
    return dict({'scheme': scheme, 'params': params, 'role': role, 'track': 'std', 'param_std': True}, **k)


def page(chains, lang):
    """[facts, sentence] per chain, from the functions of app.js run in node."""
    cut = lambda a, b: APP[APP.index(a):APP.index(b, APP.index(a))]
    js = ('const lang = %s, name = (c) => c.name, tnSay = (c, t) => t, L = () => (n) => `${n} pre-standard`;\n' % json.dumps(lang)
          + cut('const isStd =', '/* the table\'s order') + cut('const sigIds =', 'const sigTable =')
          + 'const C = JSON.parse(require("fs").readFileSync(0, "utf8")); console.log(JSON.stringify(C.map((c) => [{ n: sigUniq(c.sig_sets).length }, c.sig_sets.length ? sigSummary(c) : ""])));')
    r = subprocess.run(['node', '-e', js], input=json.dumps(chains), capture_output=True, text=True)
    assert r.returncode == 0, r.stderr[-800:]
    return json.loads(r.stdout)


class Counts(unittest.TestCase):
    def test_a_set_in_two_rows_is_one_and_a_row_of_three_is_three(self):
        a = {'id': 'a', 'name': 'A', 'sig_sets': [row('ML-DSA', 'ML-DSA-65 (1952 B, 3309 B)', 'default'), row('ML-DSA', 'ML-DSA-65 (1952 B)', 'validators')]}
        b = {'id': 'b', 'name': 'B', 'sig_sets': [row('ML-DSA', 'ML-DSA-44, -65, -87', 'proposed'), row('SLH-DSA', 'SHA2-128s, 192s, 256s (7856 / 16224 / 29792 B)', 'proposed'), row('ML-DSA', 'ML-DSA-65 (1952 B)', 'proposed')]}
        self.assertEqual([f['n'] for f, _ in page([a, b], 'en')], [1, 6])
        self.assertEqual([t for _, t in page([a, b], 'en')], ['One parameter set: standard, no published attack found.', 'Not enabled on mainnet. Parameter sets: 6 proposed.'])
        self.assertEqual([t for _, t in page([a, b], 'zh')], ['只有 1 个参数集：标准参数，没查到公开的攻击。', '主网尚未启用。参数集：6 个已提出。'])
        # sets told apart by their numbers stay apart; the hash function is part of an SLH-DSA set
        c = {'id': 'c', 'name': 'C', 'sig_sets': [row('Rainbow', 'Rainbow(256,104,8,64)'), row('Rainbow', 'Rainbow(256,148,8,96)'), row('SLH-DSA', 'SLH-DSA-SHA2-128s (7856 B)'), row('SLH-DSA', 'SLH-DSA-SHAKE-128s (7856 B)')]}
        self.assertEqual(page([c], 'en')[0][0]['n'], 4)

    def test_page_and_share_pages_count_the_same(self):
        now = lambda c: [r for r in c['sig_sets'] if r['role'] != 'legacy'] or c['sig_sets']
        cs = [c for c in CHAINS if c.get('sig_sets')]
        old, S.chain_mini = S.chain_mini, lambda v, lang: {}
        try:
            for c, (f, _) in zip(cs, page([{**c, 'sig_sets': now(c)} for c in cs], 'en')):
                self.assertEqual(f['n'], S.sigs_facts({**c, 'category': 'l1', 'zh_name': c.get('zh_name')}, 'en')['n'], c['id'])
        finally:
            S.chain_mini = old

    def test_one_set_is_never_called_none(self):
        for c, (_, t) in zip([c for c in CHAINS if c.get('sig_sets')], page([c for c in CHAINS if c.get('sig_sets')], 'en')):
            self.assertIsNone(re.search(r'One parameter set.*\bnone\b|The one parameter set.*\bnone\b', t), c['id'])


class NothingToSwitchTo(unittest.TestCase):
    def test_not_where_it_is_the_default(self):
        h = {k: {'en': 'x', 'zh': 'x'} for k in B.HOLDER_KEYS} | {'answer': {'en': 'x', 'zh': 'x'}, 'where': {'en': 'x', 'zh': 'x', 'src': [{'n': '', 'url': 'https://example.org/'}]}}
        for stage, want in ((1, True), (4, True), (5, None)):
            self.assertEqual(B.holder_lines({'id': 'a', 'stage': stage}, {'a': h, 'b': h}).get('noact'), want, stage)


class CategoryLine(unittest.TestCase):
    """The NIST category and the reference sizes of a chain page come from its signature table. Four pages said "parameter set not
    stated" over a table that stated it, and one key size differed by a byte (second reading, 24 December)."""
    SIZES = {p['id']: p for p in json.loads((ROOT / 'data/signature-sizes.json').read_text(encoding='utf-8'))['parameters']}

    def test_the_line_repeats_the_table(self):
        for c in (c for c in CHAINS if c.get('sig_sets')):
            ap = B.algo_params(c, self.SIZES)
            if ap['level'] in (None, 'unassessed'):
                continue
            named = [r for r in c['sig_sets'] if r['params'] != 'parameter set not stated']
            self.assertFalse(named and ap['level'] == 'not_stated', c['id'])
            for r in c['sig_sets']:  # bytes the table gives are not given again beside it
                m = re.match(r'((?:ML-DSA|Falcon|SLH-DSA)-[\w-]+) \(\d+ B, [\d-]+ B', r['params'])
                if m:
                    self.assertNotIn(m.group(1), [p['name'] for p in ap['params']], c['id'])

    def test_only_what_accounts_can_use_counts(self):
        row = lambda role, params: {'scheme': 'ML-DSA', 'family': 'lattice', 'params': params, 'role': role, 'track': 'std'}
        c = {'id': 'x', 'algo': {'en': 'ML-DSA'}, 'algo_chips': ['fips204'], 'stage': 4}
        for rows, want in (([row('selectable', 'ML-DSA-44'), row('testnet', 'ML-DSA-87')], [2]), ([row('testnet', 'ML-DSA-87'), row('proposed', 'ML-DSA-65')], [5]),
                           ([row('proposed', 'ML-DSA-65')], 'no_category'), ([row('validators', 'ML-DSA-44'), row('default', 'ML-DSA-65')], [3])):
            self.assertEqual(B.algo_params({**c, 'sig_sets': rows}, self.SIZES)['level'], want)


if __name__ == '__main__':
    unittest.main()
