#!/usr/bin/env python3
"""A chain at stage 4 or 5 is grouped by the signature families it has in use on mainnet, never by one it only proposed or tries on a
testnet (Aptos at stage 4: SLH-DSA is selectable on mainnet, ML-DSA is only proposed, so it is a hash-based chain, not a lattice one)."""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B

SETS = [{'scheme': 'SLH-DSA', 'family': 'hash', 'role': 'selectable'}, {'scheme': 'ML-DSA', 'family': 'lattice', 'role': 'proposed'}]


def chain(stage, sets):
    c = next(c for c in json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains'] if c['id'] == 'aptos')
    c = json.loads(json.dumps(c))
    c['stage'], c['sig_sets'] = stage, sets
    return c


class FamilyInUse(unittest.TestCase):
    def test_aptos_stage_4_is_hash_not_lattice(self):
        c = chain(4, SETS)
        self.assertEqual(B.live_families(c), {'hash'})
        self.assertNotIn('lattice', {n['fam'] for n in B.nist_map(c)})
        self.assertNotIn('lattice', B.sig_families(c))

    def test_aptos_chips_say_ml_dsa_is_only_proposed(self):
        self.assertEqual(B.scheme_roles(chain(4, SETS)), {'mldsa': 'proposed'})
        self.assertEqual(B.scheme_roles(chain(3, SETS)), {})
        src = (ROOT / 'scripts' / 'site' / 'app.js').read_text(encoding='utf-8')
        self.assertIn('(sr[a[0]] ? 1 : 0) - (sr[b[0]] ? 1 : 0)', src)  # the chips put what is in use first
        self.assertEqual(src.count('role_not_live: {'), 2)

    def test_below_stage_4_nothing_is_filtered(self):
        self.assertIsNone(B.live_families(chain(3, SETS)))

    def test_a_testnet_set_does_not_count_at_stage_4(self):
        c = chain(4, [{'scheme': 'SLH-DSA', 'family': 'hash', 'role': 'default'}, {'scheme': 'ML-DSA', 'family': 'lattice', 'role': 'testnet'}])
        self.assertEqual(B.live_families(c), {'hash'})

    def test_no_chain_is_grouped_under_a_family_it_only_proposes(self):
        data = json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains']
        for c in data:
            live = B.live_families(c)
            if live is None:
                continue
            self.assertFalse({n['fam'] for n in B.nist_map(c)} - live - {'other'}, c['id'])


if __name__ == '__main__':
    unittest.main()
