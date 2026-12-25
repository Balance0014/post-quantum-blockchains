#!/usr/bin/env python3
"""A chain whose first signature set has a published break is never called quantum-resistant "since its first block" in a share
text (0.7.29, 12-23: Raqcoin's share text said "Raqcoin has signed with quantum-resistant keys since its first block", but the
Rainbow set it used from genesis was broken by a classical attack in 2022 and is still accepted).

The chains are found from the data (a legacy signature set with a break and since_tag "genesis"), so a chain added later is covered.
Built site, the chain's page in English and Chinese: every ready-made share text. Also share.py: the chain's share facts carry a
neutral flag (ns: say what new accounts use, claim no start), as a chain without a sourced start date does. Since 0.7.30 (P217) no share
text names the break: every coin's text has the same form, and the parameter set's row on the page has the break with its sources.
Run: python3 -B tests/test_share_broken_genesis.py   (PQ_SITE=<built site folder> reuses a build)"""
import json
import re
import sys
import unittest
from html import unescape
from pathlib import Path

import built  # tests/built.py: the one built site

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402
import share as S  # noqa: E402

CLAIM = {'en': re.compile(r'quantum-resistant (?:keys|signatures) since its first block', re.I), 'zh': re.compile(r'从第一个区块起就用抗量子')}
BREAK = re.compile(r'(?i)\bbroken\b|\bbreaks?\b|old keys|genesis-era|攻破|公开攻击|旧密钥|旧参数')
POP = re.compile(r'<div class="share-pop" id="([^"]+)"[^>]*?data-u="([^"]*)"[^>]*?data-t="([^"]*)"')


def broken_genesis(c):
    return next((r for r in c.get('sig_sets') or [] if r.get('role') == 'legacy' and r.get('break') and r.get('since_tag') == 'genesis'), None)


class BrokenGenesis(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.site = built.site()
        chains = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
        cls.unread = [c['id'] for c in chains if 'from genesis could not be checked' in ((c.get('migration') or {}).get('en') or '')]
        cls.ids = [c['id'] for c in chains if broken_genesis(c)] + cls.unread + [
            c['id'] for c in chains if c['kind'] == 'native' and c['network_status'] == 'mainnet' and c['id'] not in cls.unread and (c.get('pq_mainnet_since') or {}).get('grade') == 'official']
        cls.broken = [c['id'] for c in chains if broken_genesis(c)]

    def pops(self, lang, cid):
        p = (self.site / 'chains' if lang == 'en' else self.site / 'zh' / 'chains') / cid / 'index.html'
        return [(i, unescape(t)) for i, _, t in POP.findall(p.read_text(encoding='utf-8'))]

    def test_the_data_has_such_a_chain(self):
        self.assertIn('raqcoin', self.ids, 'Raqcoin signed with Rainbow(16,32,32,32) from genesis; this test is about it')

    def test_no_share_text_calls_it_quantum_resistant_from_its_first_block_or_names_the_break(self):
        for cid in self.ids:
            for lang in ('en', 'zh'):
                with self.subTest(chain=cid, lang=lang):
                    pops = self.pops(lang, cid)
                    self.assertGreaterEqual(len(pops), 3, 'the page, its signature section and its progress section')
                    for pid, t in pops:
                        self.assertIsNone(CLAIM[lang].search(t), f'{pid}: {t}')
                        if cid in self.broken:
                            self.assertIsNone(BREAK.search(t), f'{pid}: {t}')

    def test_a_page_whose_genesis_could_not_be_read_claims_nothing_about_it(self):
        """0.7.40, Quantaureum: "from genesis could not be checked" stood on the page, "since its first block" in the text sent with its
        link and "since launch" in step 5"""
        self.assertIn('quantaureum', self.unread)
        for cid in self.unread:
            for lang, bad in (('en', r'since launch|since its first block|Never needed'), ('zh', r'上线起|从第一个区块起就|从第一个区块起一直')):
                html = ((self.site / 'chains' if lang == 'en' else self.site / 'zh' / 'chains') / cid / 'index.html').read_text(encoding='utf-8')
                main = re.sub(r'<script.*?</script>', '', html[html.index('<main'):html.index('</main>')], flags=re.S)
                self.assertEqual(re.findall(bad, main), [], f'{cid} {lang}')

    def test_share_facts_claim_no_start(self):
        views = {v['id']: v for v in B.site_views()[4]}
        for cid in self.ids:
            for lang in ('en', 'zh'):
                self.assertEqual(S.post_of(views[cid], lang, None).get('ns'), 2 if cid in self.unread else 1)
        other = next(v for v in views.values() if v['id'] not in self.ids and v['category'] == 'native' and v['since'])
        self.assertNotIn('ns', S.post_of(other, 'en', None))


if __name__ == '__main__':
    unittest.main(verbosity=2)
