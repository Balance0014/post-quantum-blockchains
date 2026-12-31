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
                  'Open pull request, not merged', 'Unmerged draft', 'Open; no pull request merged',
                  'Open pull request; no post-quantum code merged'):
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
        self.assertEqual(P.stored_state(m('Open pull request; not merged', 'Coins go only to a registered destination (draft DIP, dogecoin/dips).')), ('open', False))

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


class SignatureTableRows(unittest.TestCase):
    """12-22, second review: THORChain's table still listed merge request !5445 as a proposal, a day after it was closed."""
    OLD = json.loads((ROOT / 'tests/fixtures/code-claims-rows.json').read_text(encoding='utf-8'))['chains']
    CLOSED, MERGED, OPEN = ('closed', False), ('merged', False), ('open', False)

    def test_the_rows_are_read_and_gitlab_too(self):
        rows = [(repo, n) for _, mm, repo, n in P.linked_prs(self.OLD) if mm.get('row')]
        self.assertIn(('gitlab.com/thorchain/thornode', 5445), rows)
        self.assertIn(('dashpay/platform', 6354), rows)

    def test_a_closed_request_listed_as_proposed_is_drift(self):
        row = next(mm for _, mm, _, n in P.linked_prs(self.OLD) if n == 5445)
        self.assertIn('closed without merging', P.row_drift(row, self.CLOSED))
        self.assertIn('was merged', P.row_drift(row, self.MERGED))
        self.assertIsNone(P.row_drift(row, self.OPEN))

    def test_a_row_that_says_merged_is_right_about_a_merge(self):
        row = {'row': 'proposed', 'name': '', 'status': {'en': 'Merged into v5.2-dev, 2026-12-02 In the development branch, not in a release.'}}
        self.assertIsNone(P.row_drift(row, self.MERGED))
        self.assertIsNone(P.row_drift({**row, 'row': 'default'}, self.CLOSED))

    def test_a_gitlab_merge_request_is_looked_up_in_githubs_shape(self):
        real, asked = P.patrol.http, []
        P.patrol.http = lambda url, *a, **k: (asked.append(url) or json.dumps({'state': 'closed', 'merged_at': None, 'draft': False}), {})
        try:
            self.assertEqual(P.github_state(P.look_up('gitlab.com/thorchain/thornode', 5445)), self.CLOSED)
        finally:
            P.patrol.http = real
        self.assertEqual(asked, ['https://gitlab.com/api/v4/projects/thorchain%2Fthornode/merge_requests/5445'])


class PageSentences(unittest.TestCase):
    """12-26: Neo's algorithm note still said #4950 was open, on a page whose timeline said it was merged."""
    NEO = ('Neo\'s own notes say a key is too large; the pull request that widens those limits (#4950) is open and the one that let witnesses '
           'carry post-quantum keys (#4944) was closed unmerged.')

    def said(self, text):
        return [n for n, _ in P.said_open(text)]

    def test_each_number_gets_its_own_state(self):
        self.assertEqual(self.said(self.NEO), [4950])
        self.assertEqual(self.said('Other code is in open pull requests (solana-sdk #1137, firedancer #13202).'), [1137, 13202])
        self.assertEqual(self.said('The DIPs that define the outputs (#202, #204) are still open.'), [202, 204])
        self.assertEqual(self.said('The fix is in PR #569, not merged yet.'), [569])

    def test_what_is_settled_dated_or_a_condition_is_not_a_claim(self):
        for t in ('Pull request #4950 widens both. It was merged on 25 December 2026.', 'RFC #165 being merged into the repository.',
                  'Pull requests #200, #202 and #204 are open on 25 December 2026.', 'A post-quantum DIP merged (#200 or #202).',
                  'IoTeX closed its own account code unmerged (#5123 to #5125).', 'MIP-27 moved from Draft to Review (pull request #138).'):
            self.assertEqual(self.said(t), [], t)

    def test_the_repository_comes_from_the_chain_and_the_log_is_left_out(self):
        link = 'https://github.com/neo-project/neo/pull/4950'
        c = {'id': 'neo', 'algo_note': {'en': self.NEO, 'zh': '#4950'}, 'milestones': [{'source_url': link}], 'searched': ['2026-12-20: #4950 is open']}
        self.assertEqual([(path, repo, n, sure) for _, path, _, repo, n, sure in P.open_claims([c])], [('.algo_note.en', 'neo-project/neo', 4950, True)])
        c = {'id': 'x', 'note': {'en': 'Code is in open pull requests (sdk #7, #8).'}, 'milestones': [{'source_url': 'https://github.com/a/sdk/pull/1'}]}
        self.assertEqual([x[3:] for x in P.open_claims([c])], [('a/sdk', 7, True), (None, 8, False)])
        c = {'id': 'x', 'note': {'en': 'Follow-ups #7 and #8 are open.'}, 'milestones': [{'source_url': 'https://github.com/a/sdk/pull/7'}]}
        self.assertEqual([x[3:] for x in P.open_claims([c])], [('a/sdk', 7, True), ('a/sdk', 8, False)])
        c = {'id': 'x', 'note': {'en': 'It closed #5125; the change to the proposal (#98) is open.'}, 'milestones': [{'source_url': 'https://github.com/a/sdk/pull/5125'}]}
        self.assertEqual([x[3:] for x in P.open_claims([c])], [(None, 98, False)])


if __name__ == '__main__':
    unittest.main(verbosity=2)
