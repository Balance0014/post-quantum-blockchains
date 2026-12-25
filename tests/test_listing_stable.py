"""Nothing leaves the main table by itself, and a change in the count is explained (listing rule, 12-18).

The listed set at build time equals the baseline (data/listed-baseline.json: the previous release's listed chains), plus chains that
newly pass the rule, minus only chains named in data/removed.json. Any other disappearance fails with the chain's name. Every chain
added to the set needs a row on the changes page saying why (data/changes/*.json), so a change in the total is never silent.
When a release ships, the baseline is replaced by the then listed ids.

  python3 -B tests/test_listing_stable.py
"""
import json
import sys
import tempfile
import unittest
from unittest import mock
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402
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

    def test_a_pending_chain_that_is_listed_is_a_new_chain(self):
        """12-25: xCoin went from pending to listed and /changes/ said "no new chains", next to a total that had gone from 114 to 115: the
        version before already held it, as pending. Added chains, less those moved out, are what the total grew by."""
        pend = {'status': 'watch', 'since': '2026-01-01', 'missing': ['mainnet_90d']}
        was = [{'id': 'old', 'stage': 1}, {'id': 'up', 'stage': 1}, {'id': 'came-in', 'stage': 2, 'listing': pend}, {'id': 'waits', 'stage': 5, 'listing': pend}]
        now = [{'id': 'old', 'stage': 1}, {'id': 'up', 'stage': 3}, {'id': 'came-in', 'stage': 5}, {'id': 'first-seen', 'stage': 0}]  # the site hands over the listed ones only
        with tempfile.TemporaryDirectory() as t:
            (Path(t) / '1.0.0/data').mkdir(parents=True)
            (Path(t) / '1.0.0/data/chains.json').write_text(json.dumps({'chains': was}), encoding='utf-8')
            with mock.patch.object(B, 'ARCHIVE', Path(t)):
                d = B.release_diff(now, {'data_version': '1.0.1', 'date': '2026-01-02'}, {'changes': {}})
        self.assertEqual(d['added'], ['came-in', 'first-seen'])
        self.assertEqual([(s['id'], s['from'], s['to']) for s in d['stage']], [('up', 1, 3)], 'a chain just listed did not change its stage for a reader of the table')
        # and on the release where it happened, from the archive kept in the repository
        kept = {v: listing.listed(json.loads((ROOT / f'archive/v/{v}/data/chains.json').read_text(encoding='utf-8'))['chains']) for v in ('0.7.35', '0.7.36')}
        d = B.release_diff(kept['0.7.36'], {'data_version': '0.7.36', 'date': '2026-12-25'}, {'changes': {}})
        self.assertEqual((d['prev'], d['added']), ('0.7.35', ['xcoin']))
        self.assertEqual(len(kept['0.7.36']) - len(kept['0.7.35']), len(d['added']))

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
