#!/usr/bin/env python3
"""scripts/validate.py keeps each chain's "Why stage N" sentence (stage_basis.en) plain for holders (0.7.3 rule D): at
most 30 words, with no hex hashes or source file paths. This runs the check on small fixtures, offline, and on the real data.

  python3 -B tests/test_stage_basis.py
"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import validate as V  # noqa: E402


def chain(en):
    return {'id': 't', 'stage_basis': {'en': en, 'zh': '依据。'}}


class StageBasis(unittest.TestCase):
    def test_plain_sentence_passes(self):
        self.assertEqual(V.basis_errors(chain('Since block 230,000, holders can opt in to Dilithium addresses on mainnet.')), [])

    def test_thirty_words_pass_and_thirty_one_fail(self):
        self.assertEqual(V.basis_errors(chain(' '.join(['word'] * 30))), [])
        errs = V.basis_errors(chain(' '.join(['word'] * 31)))
        self.assertEqual(len(errs), 1)
        self.assertIn('31 words', errs[0])

    def test_hash_fails(self):
        self.assertTrue(V.basis_errors(chain('The class hash 0x014660ce is declared on mainnet.')))
        # a short type number such as 0x50 is not a hash
        self.assertEqual(V.basis_errors(chain('Type 0x50 transactions are signed with ML-DSA.')), [])

    def test_file_paths_fail(self):
        for text in ('Consensus checks it in src/validation.cpp.', 'The check is in sigverify.go on mainnet.',
                     'Keys come from key.rs in the SDK.', 'The script is build.py.', 'See interpreter.cpp for details.'):
            self.assertTrue(V.basis_errors(chain(text)), text)
        # a version number or a name that merely contains the letters is fine
        self.assertEqual(V.basis_errors(chain('Cosmos SDK v0.55.0 ships ML-DSA-65 keys; Go and Rust clients exist.')), [])

    def test_real_data_passes(self):
        chains = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
        errs = [e for c in chains for e in V.basis_errors(c)]
        self.assertEqual(errs, [])


if __name__ == '__main__':
    unittest.main()
