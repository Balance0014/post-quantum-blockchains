"""A page gives one answer to one question (scripts/validate.py same_fact_errors): the maximum supply in the text and in
Basics, and the first day on mainnet in the timeline and in the stage card."""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import validate as V  # noqa: E402


class SameFact(unittest.TestCase):
    def one(self, cap, intro='', stage=1, ms=(), since=None):
        c = {'id': 'x', 'stage': stage, 'intro': {'en': intro}, 'milestones': list(ms)}
        if since:
            c['pq_mainnet_since'] = {'date': since}
        return V.same_fact_errors([c], {'chains': {'x': {'supply_cap': cap}}})

    def test_a_ceiling_the_chain_does_not_have_is_refused(self):
        c = lambda t: {'id': 'x', 'stage': 1, 'milestones': [], 'note': {'en': t, 'zh': ''}}
        for t in ('5% of the 21 million ceiling was set aside.', 'It set aside 5% of the maximum supply.'):
            self.assertEqual(len(V.same_fact_errors([c(t)], {'chains': {'x': {'supply_cap': None}}})), 1, t)

    def test_a_sentence_standing_twice_is_refused(self):
        c = {'id': 'x', 'stage': 1, 'milestones': [], 'note': {'en': '', 'zh': '第一个区块给国库预留了一百万枚。第一个区块给国库预留了一百万枚。'}}
        self.assertEqual(len(V.same_fact_errors([c], {'chains': {'x': {'supply_cap': None}}})), 1)

    def test_the_data_holds(self):
        read = lambda n: json.loads((ROOT / 'data' / n).read_text(encoding='utf-8'))
        self.assertEqual(V.same_fact_errors(read('chains.json')['chains'], read('token-economics.json')), [])

    def test_a_cap_in_the_text_and_none_in_basics(self):
        for cap in ('unverified', None):
            self.assertEqual(len(self.one(cap, 'Mined with SHA-256 and capped at 210 million.')), 1)
        self.assertEqual(self.one(210000000, 'Mined with SHA-256 and capped at 210 million.'), [])
        self.assertEqual(self.one('unverified', 'The stage is capped at two of five steps.'), [])

    def test_a_dated_launch_and_no_first_day(self):
        m = {'type': 'mainnet', 'pq': 'usability', 'date': '2023-03'}
        self.assertEqual(len(self.one(1, stage=5, ms=[m])), 1)
        self.assertEqual(self.one(1, stage=5, ms=[m], since='2023-01-13'), [])
        self.assertEqual(self.one(1, stage=3, ms=[m]), [])

    def test_a_genesis_block_in_the_timeline_and_no_first_day(self):
        """0.7.38: Quantaureum's genesis block was in its timeline, and the page said its date had no source."""
        m = {'type': 'mainnet', 'pq': 'core', 'date': '2026-09-07', 'name': 'Mainnet genesis block (chain ID 1668), read from the project\'s RPC.'}
        self.assertEqual(len(self.one(1, stage=5, ms=[m])), 1)
        self.assertEqual(self.one(1, stage=5, ms=[m], since='2026-09-07'), [])
        self.assertEqual(self.one(1, stage=3, ms=[m]), [])
        self.assertEqual(self.one(1, stage=5, ms=[{**m, 'type': 'testnet'}]), [])


if __name__ == '__main__':
    unittest.main()
