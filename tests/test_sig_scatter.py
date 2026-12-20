"""P108: signature-size scatter data. Byte sizes live only in data/signature-sizes.json;
chains attach through sig_sets. Raqcoin's default Rainbow set must be on the chart.

  python3 -B tests/test_sig_scatter.py
"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import listing
import sig_scatter


class ScatterData(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sizes = json.loads((ROOT / 'data' / 'signature-sizes.json').read_text(encoding='utf-8'))
        cls.chains = json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains']
        cls.payload = sig_scatter.payload()

    def test_share_count_only_includes_chains_with_a_point(self):
        chart = self.payload
        shown = {cid for point in chart['points'] for bag in point['chains'].values() for cid in bag}
        self.assertEqual(chart['n_plotted'], len(shown))
        self.assertLessEqual(chart['n_plotted'], chart['n'])

    def test_sizes_are_positive_and_unique(self):
        ids = [p['id'] for p in self.sizes['parameters']]
        self.assertEqual(len(ids), len(set(ids)))
        for p in self.sizes['parameters']:
            self.assertGreater(p['public_key_bytes'], 0)
            self.assertGreater(p['signature_bytes'], 0)

    def test_nist_reference_sizes(self):
        by = {p['id']: p for p in self.sizes['parameters']}
        self.assertEqual((by['mldsa44']['public_key_bytes'], by['mldsa44']['signature_bytes']), (1312, 2420))
        self.assertEqual((by['mldsa65']['public_key_bytes'], by['mldsa65']['signature_bytes']), (1952, 3309))
        self.assertEqual((by['mldsa87']['public_key_bytes'], by['mldsa87']['signature_bytes']), (2592, 4627))
        self.assertEqual((by['slh128s']['public_key_bytes'], by['slh128s']['signature_bytes']), (32, 7856))
        self.assertEqual((by['falcon512']['public_key_bytes'], by['falcon512']['signature_bytes']), (897, 666))
        self.assertEqual((by['ed25519']['public_key_bytes'], by['ed25519']['signature_bytes']), (32, 64))
        self.assertEqual((by['uovc']['public_key_bytes'], by['uovc']['signature_bytes']), (66576, 96))
        self.assertEqual((by['uovip']['public_key_bytes'], by['uovip']['signature_bytes']), (46591, 135))

    def test_raqcoin_default_is_plotted(self):
        by = {p['id']: p for p in self.payload['points']}
        raq = by['raq-rb-16-72-8-48']
        self.assertEqual((raq['pk'], raq['sig']), (48470, 80))
        self.assertIn('raqcoin', raq['chains']['mainnet'])

    def test_listed_count_matches_the_data(self):
        listed = [c for c in self.chains if not listing.is_watch(c)]
        self.assertEqual(self.payload['n'], len(listed))
        self.assertGreater(len(listed), 0)

    def test_mldsa44_has_listed_chains(self):
        by = {p['id']: p for p in self.payload['points']}
        self.assertGreater(by['mldsa44']['n_all'], 0)

    def test_every_mapped_row_has_a_size(self):
        ids = {p['id'] for p in self.sizes['parameters']}
        listed = [c for c in self.chains if not listing.is_watch(c)]
        for c in listed:
            for row in c.get('sig_sets') or []:
                for sid in sig_scatter.size_ids_of(row):
                    self.assertIn(sid, ids, f"{c['id']} {row['params']} -> {sid}")

    def test_no_unmapped_without_reason(self):
        bad = [s for s in self.payload['skipped'] if s['why'] == 'no matching size record']
        self.assertEqual(bad, [])


if __name__ == '__main__':
    unittest.main()
