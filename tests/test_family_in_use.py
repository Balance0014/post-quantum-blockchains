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
        self.assertEqual([k for k, _ in B.schemes(chain(4, SETS))], ['slhdsa', 'mldsa'])
        src = (ROOT / 'scripts' / 'site' / 'app.js').read_text(encoding='utf-8')
        self.assertEqual(src.count('ssTag(c, '), 0)  # 0.7.60: the chain page says a scheme's role at the head of its group of rows; the tags come from sig_scatter.sig_tags (test_sig_tags.py)
        self.assertIn('role = (r) => r.accepted_in === "code" ? L("sigs_code") : L("sigs_role")[r.role === "proposed" ? early(c) : r.role]', src)  # 0.7.63: below stage 2 a scheme is a candidate
        self.assertNotIn('ssText(c, k, st, true)', src)  # no place names a scheme without its role
        self.assertEqual(src.count('role_not_live: {'), 2)

    def test_below_stage_3_all_proposals_share_one_tag(self):
        both = [dict(s, role='proposed') for s in SETS]
        self.assertEqual(B.scheme_roles(chain(2, both)), {})  # the page's one "Proposed" tag says it
        self.assertEqual(B.scheme_roles(chain(2, [both[0], dict(both[1], role='testnet')])), {'slhdsa': 'proposed', 'mldsa': 'testnet'})

    def test_first_scheme_is_one_the_chain_uses(self):
        """0.7.30: the home table led Aptos, QRL, Tidecoin and TRON with ML-DSA, which none of them uses. Stage 4 and 5: on mainnet; stage 3: on its
        public testnet. A scheme that is not in use on mainnet carries its role, so its tag says so."""
        data = json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains']
        key = lambda s: next((k for w, k in B.SET_KEY if w in s['scheme'].lower()), None)
        seen = 0
        for c in data:
            if c['stage'] < 3:
                continue
            use = B.LIVE_ROLES if c['stage'] >= 4 else ('testnet', 'dedicated_testnet')
            sets = c.get('sig_sets') or []
            live, first, roles = {key(s) for s in sets if s['role'] in use}, B.schemes(c)[0][0], B.scheme_roles(c)
            self.assertTrue(live, f"{c['id']}: stage {c['stage']} but no signature set is in use")
            self.assertTrue(first in live or None in live, f"{c['id']}: its first tag is {first}, in use are {live}")
            for k, _ in B.schemes(c):
                on_mainnet = any(key(s) == k and s['role'] in B.LIVE_ROLES for s in sets) or not any(key(s) == k for s in sets)
                self.assertEqual(k in roles, not on_mainnet or c['stage'] == 3, f"{c['id']}: the tag of {k} says {roles.get(k)}")
            seen += 1
        self.assertGreater(seen, 40)

    def test_the_home_table_gets_the_same_roles_as_the_chain_page(self):
        src = (ROOT / 'scripts' / 'build_site.py').read_text(encoding='utf-8')
        body = src[src.index('def home_view(v, lang):'):]
        self.assertIn("h['srole'] = v['srole']", body[:body.index('\ndef ')])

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
