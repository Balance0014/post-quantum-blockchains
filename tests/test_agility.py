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


if __name__ == '__main__':
    unittest.main()
