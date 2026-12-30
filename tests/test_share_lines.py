#!/usr/bin/env python3
"""data/share-lines.json: the plain sentence that each chain's share text carries (0.7.16).

Each line says in plain words what the entry means for someone who holds the coin. The file is checked for: a real chain and stage,
English and Chinese, one or two sentences, none of the terms a holder cannot read (pool names, proposal numbers, scheme names),
numbers only from {placeholders} the entry fills, each "src" a field the entry has, and a stage that is used only while it equals
the entry's stage (otherwise the generic line is used and the build warns).
"""
import copy
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402
import share as S  # noqa: E402

BANNED = re.compile(r'\b(?:pool|ZIPs?|BIPs?|EIPs?|BEPs?|SIMD|TIPs?|CIPs?|NEPs?|HIPs?|ACPs?|LIPs?|XLS|TEP|CHIP|RFC|specification|drafts?|hash-based|ML-DSA|SLH-DSA|Falcon|Dilithium|SPHINCS|Rainbow|UOV|LM-OTS|Winternitz|Ed25519|secp256k1|ECDSA|Sr25519|precompiles?|EVM|OP_RETURN|protocol level|opt-in|mainnet default)\b|stage \d|池|规范|草案|协议层|哈希|预编译|阶段|配置 ?\d', re.I)
SRC = {'hold.today', 'hold.action', 'hold.signal', 'four.today', 'four.next', 'four.watch', 'holder', 'expo.figure', 'hold.when', 'basis'}


def has(v, field):
    d = v
    for k in field.split('.'):
        d = d.get(k) if isinstance(d, dict) else None
        if d is None:
            return False
    return bool(d)


class ShareLines(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.views = {v['id']: v for v in B.site_views()[4]}
        cls.lines = S._lines()

    def test_every_line_is_for_a_real_chain_and_its_stage(self):
        for i, e in self.lines.items():
            with self.subTest(chain=i):
                self.assertIn(i, self.views)
                self.assertIn(e['stage'], range(6))
                self.assertEqual(set(e) - {'hook', 'news', 'stopped'}, {'stage', 'en', 'zh', 'src'})
                if e.get('stopped'):  # 0.7.60 (Bittensor): the pages say it too, and when they no longer do, this comes off with it
                    today = json.loads((ROOT / 'data/holders.json').read_text(encoding='utf-8'))[i]['today']
                    self.assertRegex(today['en'], r'[Mm]ainnet (?:has )?stopped')
                    self.assertRegex(today['zh'], r'停')
                self.assertIs(e.get('news', False), False, 'news is only ever false: leave this chain\'s news out of its share text')
                for lang in ('en', 'zh'):  # hook: where the stage's own first line would mislead (scripts/share.py hook_of); it names the limit: not confirmed by us, testnet only, or switched off
                    h = (e.get('hook') or {}).get(lang)
                    self.assertTrue('hook' not in e or h and re.search(r'not confirmed|testnet only|switched off|cannot sign with one|\'s new keys |does not\.|没有核实|只限测试网|没打开|不能用它签名|的新密钥|上的 [A-Z]+ 不是', h) and not BANNED.search(h), h)

    def test_a_chain_that_works_only_in_part_says_so_first(self):
        """0.7.60: Raqcoin's text spoke of every key, and only its new keys are of the present sets (that the old set is broken is said on its own page only,
        P217); a holder of CELL on Ethereum took Cellframe's text for theirs. Such a chain opens with a line of its own (hook)."""
        holders = json.loads((ROOT / 'data/holders.json').read_text(encoding='utf-8'))
        part = {i for i, v in self.views.items() if v['stage'] >= 4 and (any(r.get('break') and r.get('role') == 'legacy' for r in v.get('sig_sets') or []) or (holders.get(i) or {}).get('which'))}
        self.assertTrue(part)
        self.assertEqual([i for i in sorted(part) if not S.hook_of(self.views[i], 'en')], [], 'write "hook" for them in data/share-lines.json')

    def test_plain_words_one_or_two_sentences_in_each_language(self):
        for i, e in self.lines.items():
            for lang in ('en', 'zh'):
                with self.subTest(chain=i, lang=lang):
                    t = e[lang]
                    if not t:  # the generic line is used; then in both languages
                        self.assertFalse(e['en'] or e['zh'])
                        continue
                    self.assertIsNone(BANNED.search(t), t)
                    self.assertEqual(B.banned_words(t), [], t)
                    n = len(re.findall(r'[.。](?:\s|$)', t))
                    self.assertTrue(1 <= n <= 2, f'{n} sentences: {t}')
                    self.assertLessEqual(len(t), 200 if lang == 'en' else 100, t)
                    self.assertEqual(bool(re.search(r'[㐀-鿿]', t)), lang == 'zh', t)

    def test_numbers_come_from_the_data(self):
        for i, e in self.lines.items():
            v = self.views[i]
            for lang in ('en', 'zh'):
                with self.subTest(chain=i, lang=lang):
                    self.assertTrue(set(re.findall(r'\{(\w+)\}', e[lang])) <= {'xb', 'xa', 'xp', 'xtop'})
                    if '{x' in e[lang]:
                        self.assertTrue(has(v, 'expo.figure'), 'the entry has no exposure figure')
                    if e['stage'] == v['stage'] and e[lang]:
                        out = S.line_of(v, lang)
                        self.assertTrue(out and '{' not in out, f'{i} {lang}: {out}')

    def test_each_src_is_a_field_the_entry_has(self):
        for i, e in self.lines.items():
            v = self.views[i]
            for f in [x.strip() for x in e['src'].split(',')]:
                with self.subTest(chain=i, src=f):
                    self.assertIn(f, SRC)
                    self.assertTrue(has(v, f), f'{i} has no {f}')

    def test_a_line_is_used_only_while_the_stage_matches_otherwise_the_generic_line_and_a_warning(self):
        v = copy.deepcopy(self.views['solana'])
        self.assertIsNotNone(S.line_of(v, 'en'))
        v['stage'] = v['stage'] + 1  # any stage the line was not written for
        S.STALE.clear()
        self.assertIsNone(S.line_of(v, 'en'))
        self.assertIn('solana', S.STALE)
        S.STALE.clear()

    def test_every_listed_chain_at_stage_3_or_4_and_the_30_largest_have_a_line(self):
        top = {v['id'] for v in sorted((v for v in self.views.values() if v['rank'] is not None), key=lambda v: v['rank'])[:30]}
        miss = [i for i, v in self.views.items() if (v['stage'] in (3, 4) or i in top) and v['category'] != 'native' and S.is_listed(v) and i not in self.lines]
        self.assertEqual(miss, [], 'write a line in data/share-lines.json (the build warns about these too)')


if __name__ == '__main__':
    unittest.main()
