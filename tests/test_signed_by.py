"""0.7.52: how many signatures one payment carries, the same answer on the chain page, in the comparison, the home filter, the CSV file and the API."""
import copy
import csv
import io
import json
import re
import sys
import unittest
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'scripts'), str(ROOT / 'tests')]
import signed_by as SB  # noqa: E402
import sigline as SGL  # noqa: E402
import built  # noqa: E402

CHAINS = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
HOLD = json.loads((ROOT / 'data/holders.json').read_text(encoding='utf-8'))
BY = {c['id']: c for c in CHAINS}
groups = lambda c: SB.groups(c, bool((HOLD.get(c['id']) or {}).get('classic')))


class SignedBy(unittest.TestCase):
    def test_the_field_is_checked(self):
        row = {'scheme': 'Ed25519 + ML-DSA-44', 'family': 'lattice', 'role': 'default', 'signed_by': {'kind': 'classical_pq', 'with': ['Ed25519', 'ML-DSA-44'], 'source': 'https://example.org/verify'}}
        self.assertEqual(SB.errors(row, 'x'), [])
        for change in ({'kind': 'one'}, {'kind': 'pq_pq', 'same_math': True}, {'with': ['Ed25519']}, {'source': ''}, {'kind': 'three'}, {'kind': 'unknown'}, {'same_math': True}, {'optional': 'yes'}):
            bad = copy.deepcopy(row)
            bad['signed_by'].update(change)
            self.assertTrue(SB.errors(bad, 'x'), change)
        self.assertTrue(SB.errors({k: v for k, v in row.items() if k != 'signed_by'}, 'x'), 'a row holders sign with needs the field')
        self.assertTrue(SB.errors({**row, 'signed_by': None}, 'x'), 'null is not for mainnet')
        self.assertEqual(SB.errors({**row, 'role': 'testnet', 'signed_by': None, 'note': {'en': 'For contracts only'}}, 'x'), [])
        self.assertTrue(SB.errors({**row, 'role': 'proposed'}, 'x'), 'a proposal has none')

    def test_every_chain_has_an_answer(self):
        for c in CHAINS:
            gs = groups(c)
            self.assertTrue(SB.options(gs), c['id'])
            for lang in ('zh', 'en'):
                self.assertTrue(SB.say(gs, lang), c['id'])
            if all(r['role'] in ('proposed', 'experimental', 'scheduled', 'validators', 'verify') for r in c.get('sig_sets') or []) and (HOLD[c['id']] or {}).get('classic'):
                self.assertEqual(SB.options(gs), ['classical'], f"{c['id']}: a plan is not a signature in use")

    def test_a_proof_is_never_called_a_single_signature(self):
        proofs = [c for c in CHAINS if c.get('sig_sets') and all(r['family'] == 'notsig' for r in c['sig_sets'])]
        self.assertGreaterEqual(len(proofs), 4)
        for c in proofs:
            self.assertEqual(SB.options(groups(c)), ['proof'], c['id'])
            self.assertEqual((SB.say(groups(c), 'zh'), SB.say(groups(c), 'en')), ('不用签名，用证明', 'A proof, no signature'))

    def test_a_rule_the_holder_can_change_counts_under_both(self):
        r = {'role': 'selectable', 'family': 'hash', 'signed_by': {'kind': 'classical_pq', 'optional': True}}
        self.assertEqual(SB.options(SB.groups({'sig_sets': [r]}, True)), ['one', 'both'])

    def test_three_signatures_count_under_both_kinds(self):
        self.assertEqual(SB.options([['default', ['classical_pq_pq']]]), ['both', 'pqs'])

    def test_a_title_calls_two_signatures_a_choice_only_where_they_are(self):
        # 0.7.54: Nostra asks for two in every payment; the list's title (sgn_t in app.js) said "can opt for" them
        titles = [t for t in re.findall(r'sgn_t: \{.*?pqs: "([^"]*)"', (ROOT / 'scripts/site/app.js').read_text(encoding='utf-8'))]
        self.assertEqual(len(titles), 2)
        if not any(re.search(r'opt|可选|自选', t) for t in titles):
            return
        for c in json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']:
            for r in c.get('sig_sets') or []:
                if (r.get('signed_by') or {}).get('kind') in ('pq_pq', 'classical_pq_pq'):
                    self.assertNotEqual(r['role'], 'default', c['id'])

    def test_two_post_quantum_signatures_say_whether_they_share_their_math(self):
        for same, zh, en in ((True, '数学基础相同', 'same math'), (False, '数学基础不同', 'different math')):
            for kind in ('pq_pq', 'classical_pq_pq'):
                gs = SB.groups({'sig_sets': [{'role': 'default', 'family': 'hash', 'signed_by': {'kind': kind, 'same_math': same}}]}, False)
                self.assertIn(f'（{zh}）', SB.say(gs, 'zh'))
                self.assertIn(f'({en})', SB.say(gs, 'en'))
                self.assertEqual((SB.csv_of(gs), SB.maths(gs)), (f'default: {kind}', ['same' if same else 'different']))
        self.assertEqual({c['id']: SB.maths(groups(c)) for c in CHAINS if SB.maths(groups(c))}.keys(), {c['id'] for c in CHAINS if 'pqs' in SB.options(groups(c))}, 'every chain under this option says it')

    def test_every_chain_on_the_two_lists_says_how_binding_it_is(self):
        by = {c['id']: SB.needs(c) for c in CHAINS}
        for c in CHAINS:
            self.assertEqual(SB.rule_errors(c, bool((HOLD.get(c['id']) or {}).get('classic'))), [], c['id'])
        # the word goes with the combination: one chain, two words; a lane of its own is named; a choice is never called required
        self.assertEqual({k: v['h'] for k, v in by['quantumcoin'].items()}, {'both': 'every', 'pqs': 'choice'})
        self.assertEqual(by['quantumcoin']['pqs']['c'], 1, 'its full mode asks for a classical signature as well')
        self.assertEqual((by['raqcoin']['pqs']['h'], by['nostra']['pqs']['h']), ('choice', 'every'))
        self.assertIn('Cosmos', by['qorechain']['both']['on']['en'])
        self.assertEqual(by['iceroot'], {}, 'its second key is of the same kind: no pair of a classical and a post-quantum one')
        bad = dict(next(c for c in CHAINS if c['id'] == 'nostra'), pair_rule=[])
        self.assertTrue(SB.rule_errors(bad, False))
        site = built.site()
        for v in ('both', 'pqs'):
            for i, d in enumerate(('zh/', '')):
                h = (site / d / f'view/sgn-{v}/index.html').read_text(encoding='utf-8')
                rows = dict(re.findall(r'<tr class="row[^"]*" data-id="([^"]+)">(.*?)</tr>', h, re.S))
                for cid, row in rows.items():
                    self.assertIn(SB.NEEDS[by[cid][v]['h']][i], unescape(row), f'{d}{v} {cid}')

    def test_one_answer_everywhere(self):
        site = built.site()
        rows = {r['id']: r for r in csv.DictReader(io.StringIO((site / 'data/chains.csv').read_text(encoding='utf-8')))}
        text = lambda h: re.sub(r'\s', '', unescape(re.sub(r'<[^>]+>', '', h)))
        for c in CHAINS:
            gs = groups(c)
            self.assertEqual(rows[c['id']]['signatures_per_payment'], SB.csv_of(gs), c['id'])
            api = site / f"data/chains/{c['id']}.json"
            if api.exists():
                got = json.loads(api.read_text(encoding='utf-8'))['signatures_per_payment']
                self.assertEqual([[x['where'] or '', x['kinds']] for x in got], SB.bare(gs), c['id'])
            for lang, d in (('zh', 'zh/'), ('en', '')):
                page = site / d / 'chains' / c['id'] / 'index.html'
                if not page.exists():
                    continue
                h = page.read_text(encoding='utf-8')
                card = text(re.search(r'<section class="hs" id="ha-sig">(.*?)</section>', h, re.S)[1])
                want = text(SB.LABEL[0 if lang == 'zh' else 1] + SB.say(gs, lang))
                self.assertEqual(card.count(want), 1, f"{lang} {c['id']}: {want}")
                self.assertNotRegex(card, r'[两\d]个一起签|asapair', c['id'])

    def test_the_card_grew_no_longer(self):
        """The line takes the place of words the card had: over all chains the card is no longer than the rows it is made of were."""
        for lang, i in (('zh', 0), ('en', 1)):
            size = lambda xs: sum(len(k + t) for k, t in xs)
            for c in CHAINS:
                card = SGL.card(c, HOLD[c['id']], lang)
                self.assertEqual([k for k, _ in card].count(SB.LABEL[i]), 1)
                self.assertLess(size(card) - size(SGL.items(c, HOLD[c['id']], lang)), 110 if lang == 'en' else 45, c['id'])


if __name__ == '__main__':
    unittest.main()
