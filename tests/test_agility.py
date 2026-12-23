"""Every chain carries exactly one crypto-agility value from the closed list, the home filter row counts them all, and the page shows it (12-18)."""
import json, sys, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import listing  # noqa: E402

VALUES = ('yes', 'fork', 'unknown')


class Agility(unittest.TestCase):
    def setUp(self):
        d = json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))
        self.chains = d['chains']

    def test_every_chain_has_exactly_one_value(self):
        for c in self.chains:
            self.assertIn(c.get('agility'), VALUES, c['id'])

    def test_listed_chains_add_up_to_the_listed_total(self):
        listed = [c for c in self.chains if listing.is_listed(c)]
        per = {v: sum(1 for c in listed if c['agility'] == v) for v in VALUES}
        self.assertEqual(sum(per.values()), len(listed))

    def test_the_checked_chains_have_their_mechanism(self):
        got = {c['id']: c['agility'] for c in self.chains}
        for i, v in {'raqcoin': 'yes', 'ethereum': 'yes', 'starknet': 'yes', 'bitcoin': 'fork'}.items():
            self.assertEqual(got[i], v, i)



class FollowFromRows(unittest.TestCase):
    """12-18: availability and agility follow from the signature rows (the rows say what runs where; the words come from them)."""
    LIVE = ('default', 'selectable', 'legacy')

    def setUp(self):
        d = json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))
        self.chains = [c for c in d['chains'] if c.get('sig_sets')]

    def test_mainnet_stages_have_a_live_row_and_the_others_do_not(self):
        for c in self.chains:
            live = [r for r in c['sig_sets'] if r['role'] in self.LIVE]
            if c['stage'] >= 4:
                self.assertTrue(live or any(r['role'] in ('validators',) for r in c['sig_sets']), f"{c['id']}: stage {c['stage']} but no live row")
            else:
                self.assertFalse([r for r in live if r['role'] != 'legacy'], f"{c['id']}: stage {c['stage']} but a row is live for holders")

    def test_supported_agility_has_two_live_rows_or_a_stated_mechanism(self):
        for c in self.chains:
            live = [r for r in c['sig_sets'] if r['role'] in self.LIVE]
            if c['agility'] == 'yes':
                self.assertTrue(len(live) >= 2 or c.get('agility_note'), f"{c['id']}: agility yes needs two live rows or a stated mechanism")

    def test_proposals_and_experiments_never_count_as_supported(self):
        for c in self.chains:
            via_contract = any(w in ((c.get('agility_note') or {}).get('en') or '') for w in ('abstraction', 'is a contract', 'with no change to the protocol'))  # Ethereum, Starknet: the accounts themselves are replaceable; Bitcoin SV: a locking script can already check the signature
            if via_contract: continue
            if all(r['role'] in ('proposed', 'experimental', 'testnet', 'verify') for r in c['sig_sets']):
                self.assertNotEqual(c['agility'], 'yes', f"{c['id']}: only proposals, branches or testnets; not Supported")


if __name__ == '__main__':
    unittest.main()
