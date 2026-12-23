#!/usr/bin/env python3
"""0.7.31 (P207): the three tests a chain pending listing shows on the home page are worked out by scripts/listing.py from the same fields that
keep it off the table, never written by hand: each of the four answers follows its field, a pending chain always has a test it does not pass,
and the day its 90 days are complete is 90 days after its mainnet started, as the chain's own page dates it."""
import datetime
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import listing as LST  # noqa: E402

CHAINS = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']


def gates(c):
    return LST.gates(LST.effective(c.get('listing')), c['network_status'] == 'mainnet')


class PendingGates(unittest.TestCase):
    def test_the_answers_follow_the_fields(self):
        g = LST.gates
        self.assertEqual(g({'missing': ['code']}, True), {'code': False, 'main': 'yes', 'days': 'met'})
        self.assertEqual(g({'missing': ['mainnet_90d'], 'eligible_on': '2027-01-01'}, True), {'code': True, 'main': 'yes', 'days': 'count'})
        self.assertEqual(g({'missing': ['mainnet_90d']}, True), {'code': True, 'main': 'yes', 'days': 'check'})
        self.assertEqual(g({'missing': ['mainnet_90d']}, False), {'code': True, 'main': 'no', 'days': 'no'})
        self.assertEqual(g({'missing': ['mainnet_90d']}, True, quiet=True)['main'], 'quiet')

    def test_a_pending_chain_misses_a_test_it_shows(self):
        for c in LST.watching(CHAINS):
            with self.subTest(chain=c['id']):
                self.assertNotEqual(gates(c), {'code': True, 'main': 'yes', 'days': 'met'}, 'every test met, yet pending: list it or say what is missing')

    def test_the_ninety_days_run_from_the_start_the_page_gives(self):
        for c in LST.watching(CHAINS):
            s, on = c.get('pq_mainnet_since') or {}, c['listing'].get('eligible_on')
            if on and s.get('basis') in ('genesis', 'relaunch'):
                with self.subTest(chain=c['id']):
                    self.assertEqual(str(datetime.date.fromisoformat(s['date']) + datetime.timedelta(days=90)), on)
            if on:
                self.assertEqual(c['network_status'], 'mainnet', f"{c['id']}: a day to count to without a mainnet")

    def test_the_page_uses_these_answers(self):
        b = (ROOT / 'scripts/build_site.py').read_text(encoding='utf-8')
        self.assertIn("LST.gates(v['listing'], v['netw'] == 'mainnet', v['net']['status'] == 'stalled')", b)


if __name__ == '__main__':
    unittest.main(verbosity=1)
