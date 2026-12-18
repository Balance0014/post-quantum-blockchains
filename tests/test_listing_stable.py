"""Nothing leaves the main table by itself, and a change in the count is explained (listing rule, 12-18).

The listed set at build time equals the baseline (data/listed-baseline.json: the previous release's listed chains), plus chains that
newly pass the rule, minus only chains named in data/removed.json. Any other disappearance fails with the chain's name. Every chain
added to the set needs a row on the changes page saying why (data/changes/*.json), so a change in the total is never silent.
When a release ships, the baseline is replaced by the then listed ids.

  python3 -B tests/test_listing_stable.py
"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import listing  # noqa: E402


def now_listed():
    return {c['id'] for c in listing.listed(json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains'])}


class Stable(unittest.TestCase):
    def test_nobody_disappears_without_a_removal(self):
        base = set(json.loads((ROOT / 'data/listed-baseline.json').read_text(encoding='utf-8')))
        removed = {r['id'] for r in listing.removed()}
        gone = sorted(base - now_listed() - removed)
        self.assertEqual(gone, [], f'left the listed set without an entry in data/removed.json: {gone}')

    def test_each_new_chain_is_on_the_changes_page(self):
        base = set(json.loads((ROOT / 'data/listed-baseline.json').read_text(encoding='utf-8')))
        said = set()
        for f in (ROOT / 'data/changes').glob('*.json'):
            for row in json.loads(f.read_text(encoding='utf-8')).get('chains', []):
                said.add(row['chain'])
        added = sorted(now_listed() - base)
        self.assertEqual([x for x in added if x not in said], [], 'a chain joined the listed set with no row on the changes page')

    def test_blocking_tests_decide(self):
        for missing, ok in ((['independent'], True), (['disclosure', 'independent', 'represents'], True), (['code'], False), (['mainnet_90d', 'independent'], False)):
            c = {'id': 'x', 'listing': {'status': 'watch', 'since': '2026-01-01', 'missing': missing}}
            self.assertEqual(listing.is_listed(c), ok, missing)
        self.assertEqual(listing.BLOCKING, ('code', 'mainnet_90d'))

    def test_expected_new_chains(self):
        base = set(json.loads((ROOT / 'data/listed-baseline.json').read_text(encoding='utf-8')))
        self.assertTrue({'raqcoin', 'qbit', 'discrete', 'dilithion', 'aere-network', 'quantaureum', 'neptune-privacy', 'q-bitx'} <= now_listed())


if __name__ == '__main__':
    unittest.main()
