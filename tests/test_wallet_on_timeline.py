"""A stage 4 chain whose timeline shows a wallet must also record it as a tool holders can use (pq_tool). On 2026-12-23
Aere's timeline said its wallet had opened on mainnet while the page's first sentence still said no wallet was found."""
import copy
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import validate as V  # noqa: E402

CHAINS = {c['id']: c for c in json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains']}


def told(c):
    return [e for e in V.timeline_errors(c) if 'a wallet is on the timeline' in e]


class WalletOnTimeline(unittest.TestCase):
    def test_a_wallet_without_a_tool_fails(self):
        c = copy.deepcopy(CHAINS['aere-network'])
        self.assertEqual(told(c), [])
        del c['pq_tool']
        self.assertEqual(len(told(c)), 1)

    def test_other_stages_are_left_alone(self):
        c = copy.deepcopy(CHAINS['aere-network'])
        del c['pq_tool']
        c['stage'] = 5
        self.assertEqual(told(c), [])

    def test_every_chain_today(self):
        self.assertEqual([e for c in CHAINS.values() for e in told(c)], [])


if __name__ == '__main__':
    unittest.main()
