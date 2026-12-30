#!/usr/bin/env python3
"""A row of a chain's timeline says a thing once (0.7.61, scripts/again.py): what opens under it is what its sentence does not say, and
"(Project statement)" stands only where the sentence does not name who says it. The rules on fixed rows, then on every row of the data.

Run: python3 -B tests/test_again.py"""
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import again as A  # noqa: E402


def row(news, wording, status=None, kind='mainnet', grade='primary'):
    two = lambda x: x and {'en': x[0], 'zh': x[1]}
    return {'type': kind, 'en': wording[0], 'zh': wording[1], 'news': two(news), 'status': two(status), 'grade': grade}


class Again(unittest.TestCase):
    LAUNCH = ('Foo launched its mainnet, signing with quantum-resistant ML-DSA-65.', 'Foo 主网上线，用抗量子 ML-DSA-65 签名。')

    def test_the_same_announcement_is_not_told_twice(self):
        r = A.rest(row(self.LAUNCH, ('Mainnet launches, signing with ML-DSA-65.', '主网上线，用 ML-DSA-65 签名。'), ('Live', '运行中')))
        self.assertEqual(r, {'status': None, 'tech': False})

    def test_a_new_name_number_or_network_stays(self):
        for en, zh in (('Mainnet launches at block 1,200, signing with ML-DSA-65.', '主网在第 1,200 个区块上线，用 ML-DSA-65 签名。'),
                       ('Mainnet launches, signing with ML-DSA-65 from liboqs.', '主网上线，用 liboqs 的 ML-DSA-65 签名。')):
            self.assertIs(A.rest(row(self.LAUNCH, (en, zh)))['tech'], True, en)
        plan = ('Foo published a roadmap with a March 2027 target.', 'Foo 公布路线图，目标 2027 年 3 月。')
        self.assertIs(A.rest(row(plan, ('Foo publishes a roadmap targeting mainnet by March 2027.', 'Foo 公布路线图，目标 2027 年 3 月上主网。')))['tech'], True)

    def test_only_a_last_sentence_that_repeats_goes(self):
        r = A.rest(row(('Foo merged ML-DSA keys; not in use.', 'Foo 合并了 ML-DSA 密钥；还没用上。'), ('PR #12 adds ML-DSA keys to foo-core. Not in use.', 'PR #12 给 foo-core 加上 ML-DSA 密钥。还没用上。'),
                       ('Merged; not in use', '已合并；还没用上'), 'code'))
        self.assertEqual(r, {'status': None, 'tech': {'en': 'PR #12 adds ML-DSA keys to foo-core.', 'zh': 'PR #12 给 foo-core 加上 ML-DSA 密钥。'}})

    def test_a_state_keeps_the_part_the_row_lacks(self):
        r = A.rest(row(('Foo proposed ML-DSA keys (draft).', 'Foo 提出 ML-DSA 密钥（草案）。'), ('FIP-9: ML-DSA keys', 'FIP-9：ML-DSA 密钥'), ('Draft; no activation date', '草案；没有启用日期'), 'proposal'))
        self.assertEqual((r['status'], r['tech']), ({'en': 'No activation date', 'zh': '没有启用日期'}, True))
        self.assertIsNone(A.rest(row(self.LAUNCH, ('Block 9', '第 9 个区块'), ('Project statement', '项目自述'), grade='official'))['status'])

    def test_who_says_it(self):
        for en, zh, want in (('QRL says its keys moved to Falcon.', 'QRL 称密钥已改用 Falcon。', ['en', 'zh']), ('Dash published a plan: ML-DSA keys by January.', '达世币公布计划：1 月前用上 ML-DSA 密钥。', ['en', 'zh']),
                             ('BNB Chain says the signatures work on its testnet.', 'BNB Chain 测试网跑通了签名。', ['en']), ('Cellframe released node 5.8.', 'Cellframe 发布了节点 5.8 正式版。', []),
                             ('Nimiq moved to proof of stake; validator signatures are on its roadmap.', 'Nimiq 改为权益证明；验证者签名写在路线图里。', []), ('Naoris opened a wallet.', 'Naoris（现称 NaoX）推出钱包。', []),
                             ('QANplatform makes the testnet its docs call quantum-resistant read-only.', 'QANplatform 将把文\u6863称抗量子的测试网转为只读。', [])):
            self.assertEqual(A.said_by({'en': en, 'zh': zh}), want, en)

    def test_every_row_of_the_data(self):
        rows = [(c['id'], m) for c in json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains'] for m in c.get('milestones') or []]
        kept = 0
        for cid, m in rows:
            m = dict(m, en=m['name'])
            r = A.rest(m)
            for k in ('en', 'zh'):
                said = ' '.join([(m.get('news') or {}).get(k) or m[k], m[k] if r['tech'] is True else r['tech'][k] if r['tech'] else '', (r['status'] or {}).get(k, '')])
                lost = [n for n in A.NAME.findall(f"{m[k]} {(m.get('status') or {}).get(k, '')}") if any(ch.isdigit() for ch in n) and n.lower().rstrip('.,-') not in said.lower()]
                self.assertEqual(lost, [], f'{cid} {m.get("date")} {k}: a number or a scheme left the row')
            kept += bool(r['tech'] or r['status'])
        self.assertGreater(kept, len(rows) * 0.8)

    def test_a_post_does_not_name_its_author_again(self):
        """The author stood beside the post and at the front of its sentence: "Adam Back · CEO of Blockstream" / "Adam Back, CEO of Blockstream, says ..."."""
        post = lambda en, zh, who, rel: {'summary': {'en': en, 'zh': zh}, 'who': who, 'relation': {'en': rel[0], 'zh': rel[1]}}
        back = ('Adam Back', ('Co-founder and CEO of Blockstream', 'Blockstream 联合创始人兼 CEO'))
        self.assertEqual(A.bare(post('Adam Back, CEO of Blockstream, says keys come first.', 'Blockstream CEO Adam Back 称密钥先来。', *back), ('Bitcoin', '比特币')),
                         {'en': 'Says keys come first.', 'zh': '称密钥先来。'})
        near = ('NEAR Protocol', ('Official NEAR account', 'NEAR 官方号'))
        self.assertEqual(A.bare(post('NEAR says ML-DSA keys work.', 'NEAR 官方称，NEAR 账户能用 ML-DSA 密钥。', *near), ('NEAR Protocol', 'NEAR'), who=False), {'en': 'Says ML-DSA keys work.', 'zh': '称 NEAR 账户能用 ML-DSA 密钥。'})
        # a front that says more, a speaker the card does not name, and a sentence about the thing itself stay as they are
        for en, zh, who, rel, shown in (('Cosmos Hub weekly update lists a working group.', 'Cosmos Hub 官方周报列出：已成立工作组。', 'Cosmos Hub', ('Official Cosmos Hub account', 'Cosmos Hub 官方号'), False),
                                        ('StarkWare describes a planned Starknet L1.', 'StarkWare 介绍计划中的 Starknet L1。', 'StarkWare', ('Official StarkWare account', 'StarkWare 官方号'), False),
                                        ('4 million transactions on Algorand mainnet were signed so.', 'Algorand 主网上这样签的交易已达 400 万笔。', 'Algorand', ('Official Algorand account', 'Algorand 官方号'), True)):
            name = 'Starknet' if who == 'StarkWare' else who
            self.assertEqual(A.bare(post(en, zh, who, rel), (name, ''), who=shown), {'en': en, 'zh': zh})

    def test_no_card_of_the_data_starts_with_its_author(self):
        n = 0
        for c in json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']:
            for t in c.get('x_talk') or []:
                b, who = A.bare(t, (c['name'], c.get('zh_name') or '')), t['who'].split(' (')[0]
                for k in ('en', 'zh'):
                    self.assertNotRegex(b[k], '^' + re.escape(who) + r' ?(?:says|称|官方称|官方账号称)', f"{c['id']} {t['date']}")
                    self.assertTrue(t['summary'][k].lower().endswith(b[k][3:].lstrip().lower()), 'only the front goes')
                    n += b[k] != t['summary'][k]
        self.assertGreater(n, 100)


class PlacesSearched(unittest.TestCase):
    """0.7.61: a place we looked in is named as a reader would, never by its bare host ("docs.whitechain.io")."""

    def test_no_place_is_named_by_its_host(self):
        import re
        sys.path.insert(0, str(ROOT / 'scripts'))
        import proves
        checks = [{'date': '2026-12-26', 'source_url': u, 'name': '', 'zh': ''} for u in
                  ('https://docs.whitechain.io/llms.txt', 'https://blog.thetatoken.org/', 'https://docs.avax.network/explorer/mainnet/beam/details', 'https://github.com/bitwaylabs/bitway')]
        got = proves.searched({'name': 'Theta Network'}, checks)
        self.assertEqual([(x['en'], x['zh']) for x in got], [('Theta Network docs', 'Theta Network 文档'), ('Theta Network blog', 'Theta Network 博客'),
                                                             ('Avalanche docs', 'Avalanche 文档'), ('bitwaylabs/bitway', 'bitwaylabs/bitway')])
        self.assertFalse([x for x in got if re.fullmatch(r'[\w.-]+\.[a-z]+', x['en'])])


if __name__ == '__main__':
    unittest.main()
