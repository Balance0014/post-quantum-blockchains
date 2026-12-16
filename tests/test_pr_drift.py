"""scripts/pr_drift.py: how it reads the state a milestone's status text gives, and when that differs from GitHub (offline).
12-16: "Open pull requests; none merged" (Hedera) was read as merged, and a quoted title "(DRAFT)" (Polkadot RFC #165) as a
GitHub draft; both made false reports in the daily pull request status issue."""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import pr_drift as P  # noqa: E402


def m(status, name='A pull request.'):
    return {'name': name, 'status': {'en': status}}


class Read(unittest.TestCase):
    def test_none_merged_is_not_merged(self):
        for t in ('Open pull requests; none merged', 'Open; none of them is merged', 'Open, not yet merged',
                  'Open pull request, not merged', 'Unmerged draft', 'Open; no pull request merged'):
            self.assertEqual(P.stored_state(m(t))[0], 'open', t)

    def test_merged_and_closed(self):
        self.assertEqual(P.stored_state(m('Merged on 2026-12-14; adds a measurement'))[0], 'merged')
        self.assertEqual(P.stored_state(m('Opened; merged on 2026-12-16'))[0], 'merged')
        self.assertEqual(P.stored_state(m('Closed without merging'))[0], 'closed')
        self.assertIsNone(P.stored_state(m('Statement; no proposal yet'))[0])

    def test_a_quoted_title_is_not_a_draft_flag(self):
        t = m('Open draft', 'RFC #165 retitled "Hash-based and hybrid post-quantum accounts (DRAFT)": still an open pull request.')
        self.assertEqual(P.stored_state(t), ('open', False))
        self.assertEqual(P.stored_state(m('Open pull request, "DRAFT" in its title; not merged')), ('open', False))
        self.assertEqual(P.stored_state(m('Open draft; not merged', 'bsc pull request #3917 (draft): precompiles')), ('open', True))
        self.assertEqual(P.stored_state(m('Open (draft)'))[1], True)

    def test_drift(self):
        ready = P.github_state({'state': 'open', 'merged_at': None, 'draft': False})
        self.assertIsNone(P.drift(P.stored_state(m('Open pull requests; none merged')), ready))
        self.assertIsNone(P.drift(P.stored_state(m('Open draft', 'RFC retitled "X (DRAFT)"')), ready))
        self.assertEqual(P.drift(('open', True), ready), 'site says draft, GitHub says ready for review')
        merged = P.github_state({'state': 'closed', 'merged_at': '2026-12-14T10:55:32Z', 'draft': False})
        self.assertEqual(P.drift(P.stored_state(m('Open pull request; not merged')), merged), 'site says open, GitHub says merged')
        self.assertIsNone(P.drift(P.stored_state(m('Merged on 2026-12-14')), merged))

    def test_the_real_hedera_and_polkadot_rows_read_as_open(self):
        chains = json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains']
        rows = {(c['id'], u): mm for c in chains for mm in c['milestones'] for u in [mm.get('source_url')]}
        hedera = rows[('hedera', 'https://github.com/hiero-ledger/hiero-improvement-proposals/pull/1594')]
        self.assertEqual(P.stored_state(hedera), ('open', False))
        for mm in (x for c in chains if c['id'] == 'polkadot' for x in c['milestones'] if 'pull/165' in x['source_url']):
            self.assertEqual(P.stored_state(mm), ('open', False), mm['date'])


if __name__ == '__main__':
    unittest.main(verbosity=2)
