"""scripts/new_proposals.py (patrol, 12-16): the search it sends, which pull requests count as new, the pause that keeps it
under GitHub's 30 searches a minute, and that a failed search is reported and fails the run. Offline: the search is replaced.
The new-EIP case is ethereum/EIPs#12902 "Add EIP: ML-DSA-44 Protocol Verifier" (opened 2026-12-10), which the data lacked."""
import json
import re
import sys
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import new_proposals as N  # noqa: E402
import patrol  # noqa: E402

EIP = {'number': 12902, 'title': 'Add EIP: ML-DSA-44 Protocol Verifier', 'created_at': '2026-12-10T23:32:43Z',
       'html_url': 'https://github.com/ethereum/EIPs/pull/12902', 'user': {'login': 'Marchhill'}, 'pull_request': {'url': 'x'},
       'body': 'Adds `MLDSA44_VERIFIER`, an EIP-8141 protocol verifier for FIPS 204 ML-DSA-44 (pure, empty context).'}
BIP = {'number': 2407, 'title': 'BIP 363: SHRINCS: a hash-based semi-stateful signature scheme', 'created_at': '2026-12-10T18:16:33Z',
       'html_url': 'https://github.com/bitcoin/bips/pull/2407', 'user': {'login': 'remix7531'}, 'pull_request': {'url': 'x'},
       'body': 'SHRINCS combines a stateful and a stateless SLH-DSA-like scheme; post-quantum.'}


def chain(*milestones):
    return {'id': 'x', 'milestones': list(milestones)}


class Query(unittest.TestCase):
    def test_the_queries_name_every_term_within_githubs_operator_limit(self):
        qs = [N.query('ethereum/EIPs', '2026-12-13', g) for g in range(len(N.TERM_GROUPS))]
        for q in qs:
            self.assertIn('repo:ethereum/EIPs', q)
            self.assertIn('is:pr', q)
            self.assertIn('created:>=2026-12-13', q)
            self.assertLessEqual(q.count(' OR '), 5)  # GitHub allows five AND/OR/NOT operators in one query
        text = ' '.join(qs)
        for t in ('quantum', 'ML-DSA', 'Falcon', 'SLH-DSA', 'SPHINCS', 'Dilithium', 'XMSS', 'LMS', '"hash-based"', 'lattice', 'UOV',
                  'MAYO', 'SHRINCS', '"post-quantum"', 'PQC'):
            self.assertIn(t, text)

    def test_an_organization_scope_and_a_merged_search(self):
        self.assertIn('org:leanEthereum', N.SCOPES[len(N.PROPOSAL_REPOS):] and N.query('org:leanEthereum', '2026-12-13'))
        self.assertIn('org:leanEthereum', N.SCOPES)
        q = N.query('Quantus-Network/chain', '2026-12-15', 1, 'merged', 'is:pr is:merged')
        self.assertIn('is:merged merged:>=2026-12-15', q)
        self.assertIn('XMSS', q)

    def test_dogecoin_proposals_and_the_bramble_wallet_are_watched(self):
        for repo in ('dogecoin/dips', 'starknet-innovation/bramble'):
            self.assertIn(repo, N.SCOPES)

    def test_search_runs_every_group_pauses_between_requests_and_drops_duplicates(self):
        real, calls, pauses = patrol.gh, [], []
        try:
            patrol.gh = lambda path: (calls.append(path) or {'incomplete_results': False, 'total_count': 1, 'items': [EIP]}, {})
            self.assertEqual(N.search('ethereum/EIPs', '2026-12-13', sleep=pauses.append), [EIP])
        finally:
            patrol.gh = real
        self.assertEqual(len(calls), len(N.TERM_GROUPS))
        self.assertEqual(pauses, [N.PAUSE] * (len(N.TERM_GROUPS) - 1))
        self.assertLessEqual(len(N.SCOPES) * len(N.TERM_GROUPS) * N.PAUSE, 400)  # one daily run stays under about seven minutes

    def test_an_item_found_through_an_organization_is_judged_by_its_own_repository(self):
        lean = {'number': 77, 'title': 'leanSPHINCS: hash-based signature', 'created_at': '2026-12-16T01:00:00Z',
                'html_url': 'https://github.com/leanEthereum/leanSig/pull/77', 'user': {'login': 'a'}, 'pull_request': {'url': 'x'}, 'body': 'XMSS'}
        found, _ = N.find_new(['org:leanEthereum', 'org:ethereum'], '2026-12-13', set(), lambda s, d: [lean], lambda _: None)
        self.assertEqual([(r, it['number']) for r, it, _ in found], [('leanEthereum/leanSig', 77)])  # listed once
        self.assertIn('XMSS', found[0][2])
        found, _ = N.find_new(['org:leanEthereum'], '2026-12-13', {('leanethereum/leansig', 77)}, lambda s, d: [lean], lambda _: None)
        self.assertEqual(found, [])

    def test_an_organization_is_searched_in_titles_only_and_noise_repositories_are_dropped(self):
        self.assertIn('in:title (', N.query('org:leanEthereum', '2026-12-13'))
        self.assertIn('in:title,body', N.query('ethereum/EIPs', '2026-12-13'))
        spam = {'number': 5, 'title': 'PQC update', 'created_at': '2026-12-16T01:00:00Z', 'html_url': 'https://github.com/bnb-chain/pqc-tracker/pull/5',
                'user': {'login': 'a'}, 'pull_request': {'url': 'x'}, 'body': ''}
        found, _ = N.find_new(['org:bnb-chain'], '2026-12-13', set(), lambda s, d: [spam], lambda _: None)
        self.assertEqual(found, [])

    def test_the_repositories_are_distinct_and_look_like_repositories(self):
        self.assertEqual(len(set(N.PROPOSAL_REPOS)), len(N.PROPOSAL_REPOS))
        for r in N.PROPOSAL_REPOS:
            self.assertRegex(r, r'^[\w.-]+/[\w.-]+$')
        for r in ('bitcoin/bips', 'ethereum/EIPs', 'cardano-foundation/CIPs', 'hiero-ledger/hiero-improvement-proposals'):
            self.assertIn(r, N.PROPOSAL_REPOS)
        # one search per repository, a pause before each but the first: at most 30 a minute
        self.assertGreaterEqual(60 / N.PAUSE, 25)
        self.assertLessEqual(60 / N.PAUSE, 30)


class Known(unittest.TestCase):
    def test_addresses_and_numbers_written_in_a_milestones_text(self):
        k = N.known([chain({'name': 'EIP-8558, accepted (pull request #12904).', 'zh': '', 'source_url': 'https://eips.ethereum.org/EIPS/eip-8558'},
                           {'name': 'x', 'zh': '', 'source_url': 'https://github.com/bitcoin/bips/pull/2407#issuecomment-1',
                            'extra_sources': ['https://github.com/hiero-ledger/hiero-improvement-proposals/pull/1595']})], {})
        self.assertIn(('ethereum/eips', 12904), k)
        self.assertIn(('bitcoin/bips', 2407), k)
        self.assertIn(('hiero-ledger/hiero-improvement-proposals', 1595), k)
        self.assertNotIn(('ethereum/eips', 12902), k)

    def test_reviewed_addresses_are_known(self):
        k = N.known([], {'https://github.com/ethereum/EIPs/pull/12937': 'a hash-function change'})
        self.assertIn(('ethereum/eips', 12937), k)

    def test_the_real_data_knows_the_eip_this_was_written_for(self):
        chains = json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains']
        reviewed = json.loads((ROOT / 'data' / 'proposals-reviewed.json').read_text(encoding='utf-8'))['reviewed']
        k = N.known(chains, reviewed)
        self.assertIn(('ethereum/eips', 12902), k)
        self.assertIn(('bitcoin/bips', 2407), k)
        self.assertIn(('bitcoin/bips', 2409), k)  # closed without merge, recorded in closed_unmerged
        for u, why in reviewed.items():
            self.assertRegex(u, r'^https://github\.com/[\w.-]+/[\w.-]+/pull/\d+$')
            self.assertGreater(len(why), 30, u)


class Find(unittest.TestCase):
    def run_find(self, per_repo, known_set=frozenset(), repos=None):
        sleeps = []
        repos = repos or list(per_repo)

        def fake(repo, since):
            r = per_repo[repo]
            if isinstance(r, Exception):
                raise r
            return r
        found, failed = N.find_new(repos, '2026-12-13', known_set, fake, sleeps.append)
        return found, failed, sleeps

    def test_a_new_eip_is_found_with_the_terms_it_names(self):
        found, failed, _ = self.run_find({'ethereum/EIPs': [EIP]})
        self.assertEqual(failed, [])
        self.assertEqual([(r, it['number']) for r, it, _ in found], [('ethereum/EIPs', 12902)])
        self.assertIn('ML-DSA-44', found[0][2])

    def test_a_pull_request_already_in_the_data_is_left_out(self):
        # BIP 363: the data holds pull request #2407; the same pull request is not reported again after its title changed
        found, _, _ = self.run_find({'bitcoin/bips': [BIP], 'ethereum/EIPs': [EIP]}, {('bitcoin/bips', 2407)})
        self.assertEqual([it['number'] for _, it, _ in found], [12902])
        found, _, _ = self.run_find({'ethereum/EIPs': [EIP]}, {('ethereum/eips', 12902)})
        self.assertEqual(found, [])

    def test_issues_are_not_pull_requests(self):
        found, _, _ = self.run_find({'ethereum/EIPs': [dict(EIP, pull_request=None)]})
        self.assertEqual(found, [])

    def test_one_pause_between_searches_and_none_before_the_first(self):
        _, _, sleeps = self.run_find({'a/a': [], 'b/b': [], 'c/c': []})
        self.assertEqual(sleeps, [N.PAUSE, N.PAUSE])

    def test_a_failed_search_is_named_and_the_others_still_run(self):
        found, failed, _ = self.run_find({'bitcoin/bips': RuntimeError('HTTP Error 403: rate limit exceeded'), 'ethereum/EIPs': [EIP]})
        self.assertEqual([it['number'] for _, it, _ in found], [12902])
        self.assertEqual(len(failed), 1)
        self.assertEqual(failed[0][0], 'bitcoin/bips')
        self.assertIn('403', failed[0][1])

    def test_search_stops_on_an_incomplete_result(self):
        real = patrol.gh
        try:
            patrol.gh = lambda path: ({'incomplete_results': True, 'total_count': 1, 'items': [EIP]}, {})
            with self.assertRaises(RuntimeError):
                N.search('ethereum/EIPs', '2026-12-13')
            patrol.gh = lambda path: ({'incomplete_results': False, 'total_count': 1, 'items': [EIP]}, {})
            self.assertEqual(N.search('ethereum/EIPs', '2026-12-13'), [EIP])
        finally:
            patrol.gh = real

    def test_report_lists_new_ones_and_failed_repositories(self):
        found, failed, _ = self.run_find({'bitcoin/bips': RuntimeError('timed out'), 'ethereum/EIPs': [EIP]})
        text = N.report_text(found, failed, '2026-12-13')
        self.assertIn('[#12902](https://github.com/ethereum/EIPs/pull/12902)', text)
        self.assertIn('Add EIP: ML-DSA-44 Protocol Verifier', text)
        self.assertIn('NOT checked: bitcoin/bips (timed out)', text)
        self.assertIn('data/proposals-reviewed.json', text)


class Merged(unittest.TestCase):
    """12-24: SIMD-0772 and EIP-8530 were opened weeks before they were merged, and nobody was told the day they became official drafts."""
    PR = {**EIP, 'number': 12801, 'html_url': 'https://github.com/ethereum/EIPs/pull/12801', 'title': 'Add EIP: Post-Quantum Consensus Signatures', 'pull_request': {'merged_at': '2026-12-15T10:00:00Z'}}

    def find(self, item, known=(), reviewed=None):
        found, failed = N.find_merged(['ethereum/EIPs'], '2026-12-13', set(known), reviewed or {}, lambda repo: [item])
        self.assertEqual(failed, [])
        return [it['number'] for _, it, _ in found]

    def test_a_merge_in_the_window_is_reported_until_the_data_has_it(self):
        self.assertEqual(self.find(self.PR), [12801])
        self.assertEqual(self.find(self.PR, known=[('ethereum/eips', 12801)]), [])
        self.assertEqual(self.find({**self.PR, 'pull_request': {'merged_at': '2026-12-12T10:00:00Z'}}), [])  # before the window
        self.assertEqual(self.find({**self.PR, 'pull_request': {'merged_at': None}}), [])  # open

    def test_a_note_written_while_it_was_open_does_not_hide_the_merge(self):
        u = self.PR['html_url']
        self.assertEqual(self.find(self.PR, reviewed={u: '2026-12-14: open, not listed yet'}), [12801])
        self.assertEqual(self.find(self.PR, reviewed={u: '2026-12-15: merged; changes a hash function only'}), [])

    def test_a_repository_that_fails_is_named(self):
        def boom(repo):
            raise RuntimeError('timed out')
        self.assertEqual(N.find_merged(['zcash/zips'], '2026-12-13', set(), {}, boom), ([], [('zcash/zips', 'timed out')]))

    def test_the_report_has_its_own_table(self):
        text = N.report_text([], [], '2026-12-13', [('ethereum/EIPs', self.PR, ['XMSS'])])
        self.assertIn('Post-quantum proposals merged since 2026-12-13 that the data does not have', text)
        self.assertIn('[#12801](https://github.com/ethereum/EIPs/pull/12801)', text)
        self.assertIn('| 2026-12-15 |', text)


class Run(unittest.TestCase):
    def main(self, per_repo, data, reviewed=None):
        with tempfile.TemporaryDirectory() as t:
            t = Path(t)
            (t / 'chains.json').write_text(json.dumps({'chains': data}))
            args = ['--data', str(t / 'chains.json'), '--reviewed', str(t / 'none.json'), '--report', str(t / 'r.md')]
            if reviewed:
                (t / 'rv.json').write_text(json.dumps({'reviewed': reviewed}))
                args[3] = str(t / 'rv.json')
            real_gh_token = patrol.gh_token
            patrol.gh_token = lambda: None

            def fake(repo, since):
                r = per_repo.get(repo, [])
                if isinstance(r, Exception):
                    raise r
                return r
            try:
                code = N.main(args, today=datetime(2026, 12, 16, tzinfo=timezone.utc), search_fn=fake, sleep=lambda s: None)
            finally:
                patrol.gh_token = real_gh_token
            return code, (t / 'r.md').read_text() if (t / 'r.md').exists() else None

    def test_exit_codes(self):
        code, report = self.main({}, [chain()])
        self.assertEqual((code, report), (0, None))
        code, report = self.main({'ethereum/EIPs': [EIP]}, [chain()])
        self.assertEqual(code, 1)
        self.assertIn('12902', report)
        self.assertIn('since 2026-12-13', report)  # three days before the run
        code, report = self.main({'ethereum/EIPs': [EIP]}, [chain({'name': 'x', 'zh': '', 'source_url': 'https://github.com/ethereum/EIPs/pull/12902'})])
        self.assertEqual((code, report), (0, None))
        code, report = self.main({'ethereum/EIPs': [EIP]}, [chain()], {'https://github.com/ethereum/EIPs/pull/12902': 'looked at, not added'})
        self.assertEqual((code, report), (0, None))

    def test_a_failed_search_exits_2_even_when_something_is_new(self):
        code, report = self.main({'bitcoin/bips': RuntimeError('boom'), 'ethereum/EIPs': [EIP]}, [chain()])
        self.assertEqual(code, 2)
        self.assertIn('12902', report)
        self.assertIn('bitcoin/bips (boom)', report)


class Workflow(unittest.TestCase):
    def test_the_patrol_runs_it_and_puts_its_report_in_the_issue_for_a_person(self):
        wf = (ROOT / '.github' / 'workflows' / 'patrol.yml').read_text(encoding='utf-8')
        self.assertIn('scripts/new_proposals.py --report "$RUNNER_TEMP/proposals.md"', wf)
        self.assertRegex(wf, r'(?:\[ -s "\$r/proposals\.md" \] && \{[^}]*proposals\.md|for x in [a-z ]*\bproposals\b[a-z ]*; do\s+\[ -s "\$r/\$x\.md" \] && \{[^}]*\$x\.md)')  # one line each, or the loop over the report names (12-22)
        self.assertIsNotNone(re.search(r'scripts/new_proposals\.py', (ROOT / 'scripts' / 'patrol_prepare.sh').read_text() + wf))


if __name__ == '__main__':
    unittest.main(verbosity=2)
