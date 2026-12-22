#!/usr/bin/env python3
"""A chain whose first signature set has a published break is never called quantum-resistant "since its first block" in a share
text (0.7.29, 12-23: Raqcoin's share text said "Raqcoin has signed with quantum-resistant keys since its first block", but the
Rainbow set it used from genesis was broken by a classical attack in 2022 and is still accepted).

The chains are found from the data (a legacy signature set with a break and since_tag "genesis"), so a chain added later is covered.
Built site, the chain's page in English and Chinese: every ready-made share text. Also share.py: the chain's share facts carry the
year of the break (bk), which say.js uses.
Run: python3 -B tests/test_share_broken_genesis.py   (PQ_SITE=<built site folder> reuses a build)"""
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402
import share as S  # noqa: E402

CLAIM = {'en': re.compile(r'quantum-resistant (?:keys|signatures) since its first block', re.I), 'zh': re.compile(r'从第一个区块起就用抗量子')}
BREAK = {'en': re.compile(r'broken by an ordinary computer in (\d{4})'), 'zh': re.compile(r'(\d{4}) 年被普通计算机攻破')}
POP = re.compile(r'<div class="share-pop" id="([^"]+)"[^>]*?data-u="([^"]*)"[^>]*?data-t="([^"]*)"')


def broken_genesis(c):
    return next((r for r in c.get('sig_sets') or [] if r.get('role') == 'legacy' and r.get('break') and r.get('since_tag') == 'genesis'), None)


class BrokenGenesis(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = None
        if os.environ.get('PQ_SITE'):
            cls.site = Path(os.environ['PQ_SITE'])
        else:
            cls.tmp = tempfile.TemporaryDirectory()
            cls.site = Path(cls.tmp.name) / 'site'
            subprocess.run([sys.executable, '-B', str(ROOT / 'scripts/build_site.py'), '--out', str(cls.site)], check=True, cwd=ROOT, stdout=subprocess.DEVNULL)
        chains = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
        cls.bk = {c['id']: int(broken_genesis(c)['break']['date'][:4]) for c in chains if broken_genesis(c)}

    @classmethod
    def tearDownClass(cls):
        if cls.tmp:
            cls.tmp.cleanup()

    def pops(self, lang, cid):
        p = (self.site / 'chains' if lang == 'en' else self.site / 'zh' / 'chains') / cid / 'index.html'
        return [(i, unescape(t)) for i, _, t in POP.findall(p.read_text(encoding='utf-8'))]

    def test_the_data_has_such_a_chain(self):
        self.assertIn('raqcoin', self.bk, 'Raqcoin signed with Rainbow(16,32,32,32) from genesis; this test is about it')

    def test_no_share_text_calls_it_quantum_resistant_from_its_first_block_and_the_hook_names_the_break(self):
        for cid, year in self.bk.items():
            for lang in ('en', 'zh'):
                with self.subTest(chain=cid, lang=lang):
                    pops = self.pops(lang, cid)
                    self.assertTrue(pops)
                    for pid, t in pops:
                        self.assertIsNone(CLAIM[lang].search(t), f'{pid}: {t}')
                    years = [m.group(1) for _, t in pops for m in [BREAK[lang].search(t)] if m]
                    self.assertIn(str(year), years, 'the chain share text says when the first set was broken')

    def test_share_facts_carry_the_year_of_the_break(self):
        views = {v['id']: v for v in B.site_views()[4]}
        for cid, year in self.bk.items():
            for lang in ('en', 'zh'):
                self.assertEqual(S.post_of(views[cid], lang, None).get('bk'), year)
        other = next(v for v in views.values() if v['id'] not in self.bk and v['category'] == 'native')
        self.assertNotIn('bk', S.post_of(other, 'en', None))


if __name__ == '__main__':
    unittest.main(verbosity=2)
