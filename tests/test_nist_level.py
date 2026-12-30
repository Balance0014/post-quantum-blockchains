"""0.7.60: a signature set stands at the category its standard gives it (Zano's and Hyperliquid's 128s read "NIST category 3" on the live page)."""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from validate import nist_level


class Level(unittest.TestCase):
    def test_the_names_of_the_standards(self):
        for p, n in (('ML-DSA-44', 2), ('ML-DSA-65', 3), ('ML-DSA-87', 5), ('Falcon-512', 1), ('FN-DSA-1024', 5), ('SLH-DSA-SHAKE-128s', 1), ('SLH-DSA-SHA2-192f', 3), ('SLH-DSA-SHAKE-256s', 5), ('SHA2-128s', 1), ('ML-DSA-65 (1952 B)', 3)):
            self.assertEqual(nist_level(p), n, p)
        for p in ('XMSS-SHA2_10_256', 'ML-DSA-44 or ML-DSA-65', 'Rainbow(16,72,8,48)', 'Dilithium3 (round 3)'):
            self.assertIsNone(nist_level(p), p)

    def test_the_size_table_and_the_chains_agree_with_it(self):
        n = 0
        for p in json.loads((ROOT / 'data/signature-sizes.json').read_text(encoding='utf-8'))['parameters']:
            if nist_level(p['name']) and p['nist_category'] is not None:  # a cut-down set of a project's own has no category
                n += 1
                self.assertEqual(p['nist_category'], nist_level(p['name']), p['name'])
        for c in json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']:
            for r in c.get('sig_sets') or []:
                if r.get('level_by') == 'standard' and nist_level(r['params']):
                    n += 1
                    self.assertEqual(r['level'], nist_level(r['params']), f"{c['id']}: {r['params']}")
        self.assertGreater(n, 60)


if __name__ == '__main__':
    unittest.main()
