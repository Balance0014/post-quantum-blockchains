#!/usr/bin/env python3
"""0.7.31: which signature each chain has chosen is one number everywhere. The family table on the home page, the "Signature family" filter,
the chart's CSV and the chains named under the signature-size chart all come from sig_sets through sig_scatter.families_of, hold every listed
chain, and give the same count for "not chosen yet". Every expectation is worked out from the data; no count is written here."""
import csv
import io
import json
import re
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402
import listing  # noqa: E402
import sig_scatter as S  # noqa: E402

CHAINS = [c for c in json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains'] if not listing.is_watch(c)]
UNCHOSEN = {c['id'] for c in CHAINS if not c.get('sig_sets')}


class Families(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        *_, views, watch = B.site_all()
        cls.views, cls.watch = views, watch

    def test_every_listed_chain_is_in_the_table_once_per_family(self):
        self.assertEqual({v['id'] for v in self.views}, {c['id'] for c in CHAINS})
        rows = {c['id']: {r['family'] for r in c.get('sig_sets') or []} - {'own'} for c in CHAINS}
        for v in self.views:
            self.assertEqual(set(v['sfam']), rows[v['id']] or {'none'}, v['id'])
            self.assertEqual(len(v['sfam']), len(set(v['sfam'])), v['id'])
        self.assertEqual({v['id'] for v in self.views if v['sfam'] == ['none']}, UNCHOSEN)

    def test_the_csv_holds_the_table(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / 'data').mkdir()
            B.write_chart_files(Path(d), self.views, B.milestone_months(self.views, '2026-12-22'), '2026-12-22')
            rows = list(csv.DictReader(io.StringIO((Path(d) / 'data' / 'chart-algorithm-map.csv').read_text(encoding='utf-8-sig'))))
        ids = [i for r in rows for i in r['chain_ids'].split()]
        self.assertEqual(set(ids), {c['id'] for c in CHAINS})
        self.assertEqual(len(ids), sum(len(v['sfam']) for v in self.views))
        self.assertEqual({i for r in rows if r['family'] == 'not_chosen_yet' for i in r['chain_ids'].split()}, UNCHOSEN)
        for r in rows:
            self.assertEqual(int(r['chains']), len(r['chain_ids'].split()))

    def test_a_family_not_reached_says_so(self):
        """Aptos is at stage 4 with SLH-DSA; its ML-DSA is only proposed. The list behind the lattice number at stage 4 says that."""
        by = {v['id']: v for v in self.views}
        for c in CHAINS:
            for f in by[c['id']]['sfam']:
                roles = {r['role'] for r in c.get('sig_sets') or [] if r['family'] == f}
                has = bool(roles & S.USE_ROLES) if c['stage'] >= 4 else bool(roles & {'testnet', 'dedicated_testnet'}) or bool(roles & S.USE_ROLES) if c['stage'] == 3 else True
                self.assertEqual(f in by[c['id']]['sfro'], not has and f != 'none', f"{c['id']} {f}")

    def test_the_page_names_a_role_for_every_mark(self):
        app = (ROOT / 'scripts' / 'site' / 'app.js').read_text(encoding='utf-8')
        for m in re.findall(r'role_not_live: \{([^}]*)\}', app):
            for r in {x for v in self.views + self.watch for x in v['sfro'].values()}:
                self.assertIn(f'{r}:', m)


class SizeChart(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.d = S.payload()

    def test_drawn_and_named_add_up_to_the_button(self):
        use = {c['id'] for c in CHAINS if any(r['role'] in ('default', 'selectable', 'validators') for r in c.get('sig_sets') or [])}
        for mode, group in (('main', use), ('all', {c['id'] for c in CHAINS})):
            g = self.d['groups'][mode]
            drawn = {i for p in self.d['points'] for k, bag in p['chains'].items() if mode == 'all' or k == 'mainnet' for i in bag}
            named = [i for _, ids in g['out'] for i in ids]
            self.assertEqual(g['n'], len(group), mode)
            self.assertEqual(g['drawn'], len(drawn), mode)
            self.assertEqual(g['drawn'] + len(named), g['n'], mode)
            self.assertEqual(len(named), len(set(named)), mode)
            self.assertFalse(drawn & set(named), mode)
            self.assertEqual(drawn | set(named), group, mode)

    def test_not_chosen_is_the_same_list_as_in_the_family_table(self):
        self.assertEqual(set(dict(self.d['groups']['all']['out'])['none']), UNCHOSEN)
        self.assertNotIn('none', dict(self.d['groups']['main']['out']))

    def test_only_checking_a_signature_is_not_using_it(self):
        only = {c['id'] for c in CHAINS if c.get('sig_sets') and {r['role'] for r in c['sig_sets']} & {'verify'} and not {r['role'] for r in c['sig_sets']} & S.USE_ROLES}
        self.assertTrue({'stellar', 'cosmos'} <= only)
        for p in self.d['points']:
            self.assertFalse(only & set(p['chains']['mainnet']), p['id'])

    def test_the_mainnet_button_is_the_chains_at_stage_4_and_5(self):
        self.assertEqual(self.d['groups']['main']['n'], sum(1 for c in CHAINS if c['stage'] >= 4))

    def test_a_parameter_set_not_stated_has_a_group_of_its_own(self):
        out = dict(self.d['groups']['all']['out'])
        want = {c['id'] for c in CHAINS if c.get('sig_sets') and all(r['params'] == 'parameter set not stated' for r in c['sig_sets'])}
        self.assertEqual(set(out.get('unstated', [])), want)

    def test_the_projects_own_sizes(self):
        by = {p['id']: p for p in self.d['points']}
        for pid, chain, size in (('qbit-slh-bounded30', 'qbit', (32, 3680)), ('zcash-bonsai', 'zcash', (40, 7812)),
                                 ('pearl-xmss-5-256', 'pearl', (64, 2340)), ('qrl-xmss-h12', 'qrl', (67, 4 + 32 + 67 * 32 + 12 * 32))):
            self.assertEqual((by[pid]['pk'], by[pid]['sig']), size)
            self.assertTrue(by[pid]['own'], pid)
            self.assertEqual(by[pid]['chains']['mainnet'], [chain])
        for p in by.values():  # a white ring means the project's own parameters, so never on a standard set or a reference point
            if p['own']:
                self.assertFalse(p['ref'], p['id'])
                self.assertIsNone(p['cat'], p['id'])


if __name__ == '__main__':
    unittest.main()
