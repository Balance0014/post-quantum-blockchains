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
        self.assertEqual(SGL.names(rs, 'zh'), ['Rainbow（NIST 第 3、5 类）'])
        self.assertEqual(SGL.names(rs, 'en'), ['Rainbow NIST categories 3 and 5'])
        self.assertEqual(SGL.names([{'scheme': 'Rainbow', 'params': 'Rainbow(16,72,8,48)', 'level': 1}], 'zh'), ['Rainbow NIST 第 1 类（16,72,8,48）'])
        for r in rs:
            r['level_by'] = 'project'  # its own level for its own parameters: never called a NIST category
        self.assertEqual(SGL.names(rs, 'zh'), ['Rainbow(68,32,48)', 'Rainbow(96,36,64)'])
        for lang in ('zh', 'en'):
            self.assertNotIn('NIST', SGL.line(BY['raqcoin'], HOLD['raqcoin'], lang, DAY))
        old = [{'scheme': x, 'params': x, 'role': 'legacy', **k} for x, k in (('BLISS', {'attack': {'state': 'unchecked'}}), ('Picnic', {'attack': {'state': 'weakened', 'date': '2020-01-01'}}))]
        c = {'id': 'x', 'stage': 5, 'kind': 'native', 'network_status': 'mainnet', 'sig_sets': [{'scheme': 'Falcon', 'params': 'Falcon-512', 'role': 'default'}, *old]}
        self.assertEqual(SGL.items(c, {}, 'zh')[1:], [('旧密钥', 'BLISS 和 Picnic，链上仍接受')])  # neither is "publicly broken"
        c['sig_sets'][1]['accepted_in'] = c['sig_sets'][2]['accepted_in'] = 'code'  # Cellframe: only the code was read
        self.assertEqual([SGL.items(c, {}, x)[1:] for x in ('zh', 'en')], [[('旧密钥', 'BLISS 和 Picnic，节点代码仍接受')], [('Old keys', 'BLISS and Picnic, still accepted by the node code')]])
        self.assertNotIn('级', SGL.names([rs[0], {**rs[1], 'level': None}], 'zh')[0], 'a level nobody recorded is not guessed')

    def test_contracts_on_a_testnet_are_not_an_account_and_not_mainnet(self):
        # 0.7.53: BNB Chain's two signatures can be checked by contracts on Chapel alone; "Testnet: ML-DSA" read as accounts, "Contracts can check" as mainnet
        r = {'scheme': 'ML-DSA', 'params': 'ML-DSA-65', 'role': 'testnet', 'since': {'en': 'Chapel testnet, 2026-12-21'}, 'contracts_on': 'Chapel'}
        c = {'id': 'x', 'stage': 2, 'kind': 'upgrading', 'network_status': 'mainnet', 'sig_sets': [r]}
        h = {'classic': {'default': {'en': 'ECDSA', 'zh': 'ECDSA'}}}
        self.assertIn(('合约能验证', 'ML-DSA-65，在 Chapel 测试网'), SGL.items(c, h, 'zh'))
        self.assertIn(('Contracts can check', 'ML-DSA-65 on the Chapel testnet'), SGL.items(c, h, 'en'))
        self.assertFalse([k for k, _ in SGL.items(c, h, 'zh') if k == '测试网'])
        self.assertEqual(SGL.errors(c, h, DAY), [])

    def test_a_numbered_testnet_is_a_name(self):
        rs = [{'scheme': 'SLH-DSA', 'params': 'SLH-DSA', 'role': 'dedicated_testnet', 'since': {'en': 'TN14, 2026-12-24'}}]
        self.assertEqual(SGL.on_nets(rs, 'zh'), 'TN14 上的 SLH-DSA')
        self.assertEqual(SGL.on_nets(rs, 'en'), 'SLH-DSA on TN14')

    def test_the_default_is_classical_below_stage_5_and_post_quantum_at_it(self):
        # 0.7.45: Q-BitX (stage 4) said "Default: Dilithium3 in the desktop and Android wallets"
        c = {'id': 'x', 'stage': 4, 'kind': 'upgrading', 'network_status': 'mainnet', 'sig_sets': [{'scheme': 'ML-DSA', 'params': 'ML-DSA-65', 'role': 'selectable'}]}
        h = {'classic': {'default': {'en': "ECDSA (the node's own wallet)", 'zh': 'ECDSA（节点自带钱包）'}}, 'optional_for': {'en': 'the default in the desktop wallet', 'zh': '桌面钱包默认用它'}}
        self.assertEqual(SGL.items(c, h, 'zh'), [('默认', 'ECDSA（节点自带钱包）'), ('可选', 'ML-DSA-65，桌面钱包默认用它')])
        self.assertEqual(SGL.swapped(c, h), [])
        # nothing is guessed from the free sentence any more: a missing field is said and red
        no = {'signs': {'en': "Dilithium3 in the desktop wallet; ECDSA by default in the node's own wallet", 'zh': '桌面钱包用 Dilithium3；节点自带钱包默认 ECDSA'}}
        self.assertEqual(SGL.items(c, no, 'zh')[0], ('默认', '没填'))
        self.assertTrue(any('has no `classic`' in e for e in SGL.errors(c, no, None)))
        bad = {'classic': {'default': {'en': 'ML-DSA-65', 'zh': 'ML-DSA-65'}}}
        self.assertEqual(len(SGL.swapped(c, bad)), 2)
        five = {**c, 'stage': 5, 'sig_sets': [{'scheme': 'Ed25519', 'params': '', 'role': 'default'}]}
        self.assertEqual(len(SGL.swapped(five, {})), 2)
        pair = {**c, 'stage': 5, 'sig_sets': [{'scheme': 'Ed25519 + ML-DSA-44', 'params': '', 'role': 'default'}]}
        self.assertEqual(SGL.swapped(pair, {}), [])
        # no mainnet: the line says nothing of one (Retium, 0.7.45: "Mainnet: ML-DSA-44 in the SDK")
        none = {'classic': None, 'signs': {'en': 'ML-DSA-44 in the SDK; no mainnet', 'zh': 'SDK 用 ML-DSA-44；没有主网'}}
        two = {**c, 'stage': 2, 'kind': 'native', 'network_status': 'testnet', 'sig_sets': [{'scheme': 'ML-DSA', 'params': 'ML-DSA-44', 'role': 'testnet'}]}
        self.assertEqual(SGL.items(two, none, 'zh'), [('抗量子账户签名', '主网还没有'), ('测试网，还没核实', 'ML-DSA-44')])
        self.assertEqual(SGL.items({**two, 'stage': 3}, none, 'zh')[1:], [('测试网', 'ML-DSA-44')])  # one we checked is stage 3
        self.assertEqual(SGL.errors(two, none, None), [])

    def test_a_scheme_missing_from_the_sentence_is_red(self):
        c, real = BY['raqcoin'], SGL.line
        try:
            SGL.line = lambda *a: 'Signatures use something.'
            self.assertTrue(SGL.errors(c, HOLD['raqcoin'], DAY))
            SGL.line = lambda *a: real(*a) + ' 每笔 every'
            self.assertTrue(SGL.errors(c, HOLD['raqcoin'], DAY))
        finally:
            SGL.line = real

    def test_display_roles_keep_the_recorded_name_and_date(self):
        c = {'id': 'sample', 'stage': 2, 'kind': 'upgrading',
             'sig_sets': [{'scheme': 'leanXMSS', 'role': 'dedicated_testnet',
                           'since': {'en': 'orb-devnet-0, 2026-12-17', 'zh': 'orb-devnet-0，2026-12-17'}},
                          {'scheme': 'ML-DSA', 'role': 'scheduled',
                           'since': {'en': 'Scheduled for T15', 'zh': '排在 T15'}},
                          {'scheme': 'XMSS', 'role': 'scheduled',
                           'since': {'en': 'Scheduled for block 131,000, about 2027-01-13', 'zh': '约 2027-01-13'}}]}
        h = {'classic': {'default': {'en': 'Ed25519', 'zh': 'Ed25519'}}}
        self.assertIn(('专用测试网', 'orb-devnet-0 上的 leanXMSS'), SGL.items(c, h, 'zh'))
        c['sig_sets'].insert(0, {'scheme': 'leanSPHINCS', 'role': 'dedicated_testnet', 'since': {'en': 'hegota-devnet-0, 2026-12-14', 'zh': 'hegota-devnet-0，2026-12-14'}})
        c['sig_sets'][1]['note'] = {'en': 'Validator keys only', 'zh': '只管验证者密钥'}
        self.assertIn(('Dedicated test network', 'leanSPHINCS on hegota-devnet-0, leanXMSS for validators on orb-devnet-0'), SGL.items(c, h, 'en'))  # Ethereum: which runs where
        self.assertIn(('Scheduled, not active yet', 'ML-DSA'), SGL.items(c, h, 'en'))
        self.assertIn(('Scheduled, not active yet', 'XMSS, about 13 January 2027'), SGL.items(c, h, 'en'))
        self.assertIn('抗量子', SGL.line(c, h, 'zh'))
        self.assertEqual(SGL.errors(c, h, DAY), [])

    def test_an_official_call_needs_its_day_its_author_and_its_source(self):
        c = BY['zcash']
        self.assertEqual(V.holder_facts_errors([c], HOLD), [])
        for change in (lambda x: x.pop('by'), lambda x: x.update(date='2026-12'), lambda x: x.update(url='http://example.org'), lambda x: x.update(zh=''), lambda x: x.update(note='x')):
            h = copy.deepcopy(HOLD['zcash'])
            change(h['calls'][0])
            self.assertTrue(V.holder_facts_errors([c], {'zcash': h}))


if __name__ == '__main__':
    unittest.main()
