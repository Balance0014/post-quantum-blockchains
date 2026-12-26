"""0.7.45: the signature sentence of a chain page is put together from the chain's signature table (scripts/sigline.py).
Red when the table has a scheme the sentence lacks, or the sentence speaks of every payment; and an official call needs its day, author and source."""
import copy
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import sigline as SGL  # noqa: E402
import validate as V  # noqa: E402

CHAINS = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
HOLD = json.loads((ROOT / 'data/holders.json').read_text(encoding='utf-8'))
BY = {c['id']: c for c in CHAINS}
DAY = lambda d, lang: d


class Sentence(unittest.TestCase):
    def test_every_chain_has_a_sentence_without_errors(self):
        for c in CHAINS:
            self.assertEqual(SGL.errors(c, HOLD[c['id']], DAY), [], c['id'])
            for lang in ('zh', 'en'):
                self.assertTrue(SGL.line(c, HOLD[c['id']], lang, DAY), f"{c['id']} {lang}")

    def test_raqcoin_names_its_default_its_options_and_its_broken_old_keys(self):
        """The case the boss found: the page spoke of one signature for every payment while the table had more."""
        c = BY['raqcoin']
        for lang, words in (('zh', ('默认：', '可选：', '旧密钥：', '已被公开攻破', '链上仍接受')), ('en', ('Default:', 'Optional:', 'Old keys:', 'publicly broken', 'still accepted'))):
            t = SGL.line(c, HOLD['raqcoin'], lang, DAY)
            for w in words:
                self.assertIn(w, t)

    def test_levels_stand_in_the_names_once_all_sets_of_a_scheme_have_one(self):
        rs = [{'scheme': 'Rainbow', 'params': 'Rainbow(68,32,48)', 'level': 3}, {'scheme': 'Rainbow', 'params': 'Rainbow(96,36,64)', 'level': 5}]
        self.assertEqual(SGL.names(rs, 'zh'), ['Rainbow 3、5 级'])
        self.assertEqual(SGL.names(rs, 'en'), ['Rainbow levels 3 and 5'])
        self.assertEqual(SGL.names([{'scheme': 'Rainbow', 'params': 'Rainbow(16,72,8,48)', 'level': 1}], 'zh'), ['Rainbow 1 级 (16,72,8,48)'])
        self.assertNotIn('级', SGL.names([rs[0], {**rs[1], 'level': None}], 'zh')[0], 'a level nobody recorded is not guessed')

    def test_a_scheme_missing_from_the_sentence_is_red(self):
        c, real = BY['raqcoin'], SGL.line
        try:
            SGL.line = lambda *a: 'Signatures use something.'
            self.assertTrue(SGL.errors(c, HOLD['raqcoin'], DAY))
            SGL.line = lambda *a: real(*a) + ' 每笔 every'
            self.assertTrue(SGL.errors(c, HOLD['raqcoin'], DAY))
        finally:
            SGL.line = real

    def test_an_official_call_needs_its_day_its_author_and_its_source(self):
        c = BY['zcash']
        self.assertEqual(V.holder_facts_errors([c], HOLD), [])
        for change in (lambda x: x.pop('by'), lambda x: x.update(date='2026-12'), lambda x: x.update(url='http://example.org'), lambda x: x.update(zh=''), lambda x: x.update(note='x')):
            h = copy.deepcopy(HOLD['zcash'])
            change(h['calls'][0])
            self.assertTrue(V.holder_facts_errors([c], {'zcash': h}))


if __name__ == '__main__':
    unittest.main()
