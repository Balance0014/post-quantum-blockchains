"""scripts/code_merged.py (patrol, 12-18): post-quantum pull requests MERGED in a listed chain's code repository. The cases it
was written for: Aptos merged ML-DSA-44 to main behind a flag (12-15..17) and quantus merged SLH-DSA-SHA2-256s (12-16).
Offline: the search is replaced."""
import json
import sys
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import code_merged as M  # noqa: E402
import new_proposals as N  # noqa: E402
import patrol  # noqa: E402

TODAY = datetime(2026, 12, 18)


def pr(repo, n, title, merged='2026-12-16T10:00:00Z', body=''):
    return {'number': n, 'title': title, 'body': body, 'html_url': f'https://github.com/{repo}/pull/{n}', 'user': {'login': 'a'},
            'pull_request': {'url': 'x', 'merged_at': merged}, 'closed_at': merged}


APTOS = pr('aptos-labs/aptos-core', 18123, '[crypto] Add ML-DSA-44 behind a feature flag')
QUANTUS = pr('Quantus-Network/chain', 77, 'feat: SLH-DSA-SHA2-256s verification')
CHAINS = [{'id': 'aptos', 'name': 'Aptos', 'code': {'repo': 'aptos-labs/aptos-core'}},
          {'id': 'quantus', 'name': 'Quantus', 'code': {'repo': 'Quantus-Network/chain', 'also': ['Quantus-Network/zk']}},
          {'id': 'none', 'name': 'None'}]


class Plan(unittest.TestCase):
    def test_repositories_come_from_code_repo_and_also(self):
        self.assertEqual(M.repo_chains(CHAINS), {'aptos-labs/aptos-core': ['Aptos'], 'Quantus-Network/chain': ['Quantus'], 'Quantus-Network/zk': ['Quantus']})

    def test_a_code_host_other_than_github_is_not_searched(self):
        elsewhere = {'id': 'aere', 'name': 'Aere', 'code': {'repo': 'aere-network/aere-node', 'host': 'git.aere.network',
                                                            'host_name': 'Gitea', 'also': ['aere-network/aere-client2']}}
        self.assertEqual(M.repo_chains(CHAINS + [elsewhere]), M.repo_chains(CHAINS))

    def test_never_checked_first_then_oldest_and_the_rest_waits(self):
        repos = ['a/a', 'b/b', 'c/c', 'd/d']
        todo, waiting = M.plan(repos, {'a/a': '2026-12-17', 'b/b': '2026-12-15', 'c/c': '2026-12-16'}, TODAY, 6)  # 2 repositories
        self.assertEqual([r for r, _ in todo], ['d/d', 'b/b'])
        self.assertEqual(waiting, 2)

    def test_the_window_reaches_back_to_the_last_check_but_never_less_than_three_days_or_more_than_fourteen(self):
        todo, _ = M.plan(['a/a', 'b/b', 'c/c', 'd/d'], {'a/a': '2026-12-17', 'b/b': '2026-12-10', 'c/c': '2026-11-01'}, TODAY, 600)
        since = dict(todo)
        self.assertEqual(since['d/d'], '2026-12-15')  # never checked: 3 days
        self.assertEqual(since['a/a'], '2026-12-15')  # checked yesterday: still 3 days
        self.assertEqual(since['b/b'], '2026-12-09')  # a day before its last check
        self.assertEqual(since['c/c'], '2026-12-04')  # 14 days at most

    def test_one_run_stays_within_the_search_budget_and_the_rate(self):
        todo, _ = M.plan([f'o/r{i}' for i in range(200)], {}, TODAY, M.MAX_SEARCHES)
        self.assertLessEqual(len(todo) * len(N.TERM_GROUPS), M.MAX_SEARCHES)
        self.assertLessEqual(M.MAX_SEARCHES * N.PAUSE, 400)


class Find(unittest.TestCase):
    def find(self, per_repo, known=frozenset(), seen=()):
        def fake(repo, since):
            r = per_repo[repo]
            if isinstance(r, Exception):
                raise r
            return r
        sleeps = []
        out = M.find_merged([(r, '2026-12-15') for r in per_repo], known, set(seen), fake, sleeps.append)
        return out, sleeps

    def test_merged_code_is_found_with_the_terms_it_names(self):
        (found, searched, failed), _ = self.find({'aptos-labs/aptos-core': [APTOS], 'Quantus-Network/chain': [QUANTUS]})
        self.assertEqual([(r, it['number']) for r, it, _ in found], [('aptos-labs/aptos-core', 18123), ('Quantus-Network/chain', 77)])
        self.assertIn('ML-DSA-44', found[0][2])
        self.assertIn('SLH-DSA-SHA2-256s', found[1][2])
        self.assertEqual((len(searched), failed), (2, []))

    def test_known_and_already_listed_ones_are_left_out(self):
        (found, _, _), _ = self.find({'aptos-labs/aptos-core': [APTOS], 'Quantus-Network/chain': [QUANTUS]}, {('aptos-labs/aptos-core', 18123)})
        self.assertEqual([it['number'] for _, it, _ in found], [77])
        (found, _, _), _ = self.find({'Quantus-Network/chain': [QUANTUS]}, seen=[QUANTUS['html_url']])
        self.assertEqual(found, [])

    def test_a_failed_search_is_named_not_counted_as_searched_and_the_others_run(self):
        (found, searched, failed), sleeps = self.find({'aptos-labs/aptos-core': RuntimeError('HTTP Error 403: rate limit'), 'Quantus-Network/chain': [QUANTUS]})
        self.assertEqual(searched, ['Quantus-Network/chain'])
        self.assertEqual(failed, [('aptos-labs/aptos-core', 'HTTP Error 403: rate limit')])
        self.assertEqual(len(found), 1)
        self.assertEqual(sleeps, [N.PAUSE])

    def test_the_search_asks_for_merged_pull_requests(self):
        qs = []
        real = patrol.gh
        patrol.gh = lambda path: (qs.append(path) or {'incomplete_results': False, 'total_count': 0, 'items': []}, {})
        try:
            M.merged_search('aptos-labs/aptos-core', '2026-12-15')
        finally:
            patrol.gh = real
        self.assertEqual(len(qs), len(N.TERM_GROUPS))
        self.assertTrue(all('is%3Amerged%20merged%3A%3E%3D2026-12-15' in q for q in qs), qs)

    def test_report_names_chain_title_and_what_waits(self):
        (found, searched, failed), _ = self.find({'aptos-labs/aptos-core': [APTOS], 'Quantus-Network/chain': RuntimeError('timed out')})
        text = M.report_text(found, failed, M.repo_chains(CHAINS), searched, 40)
        self.assertIn('| Aptos | aptos-labs/aptos-core | [#18123](https://github.com/aptos-labs/aptos-core/pull/18123)', text)
        self.assertIn('2026-12-16', text)
        self.assertIn('40 more wait for the next runs', text)
        self.assertIn('Quantus-Network/chain (timed out)', text)


class Run(unittest.TestCase):
    def run_main(self, per_repo, state=None, extra=()):
        with tempfile.TemporaryDirectory() as t:
            t = Path(t)
            (t / 'chains.json').write_text(json.dumps({'chains': CHAINS}))
            if state is not None:
                (t / 'state.json').write_text(json.dumps(state))
            real = patrol.gh_token
            patrol.gh_token = lambda: None

            def fake(repo, since):
                r = per_repo.get(repo, [])
                if isinstance(r, Exception):
                    raise r
                return r
            try:
                code = M.main(['--data', str(t / 'chains.json'), '--reviewed', str(t / 'none.json'), '--state', str(t / 'state.json'),
                               '--write', '--report', str(t / 'r.md'), *extra], today=TODAY, search_fn=fake, sleep=lambda s: None)
            finally:
                patrol.gh_token = real
            rep = (t / 'r.md').read_text() if (t / 'r.md').exists() else None
            return code, rep, json.loads((t / 'state.json').read_text())

    def test_exit_codes_and_state(self):
        code, rep, st = self.run_main({})
        self.assertEqual((code, rep), (0, None))
        self.assertEqual(set(st['code']['checked']), {'aptos-labs/aptos-core', 'quantus-network/chain', 'quantus-network/zk'})
        code, rep, st = self.run_main({'aptos-labs/aptos-core': [APTOS]})
        self.assertEqual(code, 1)
        self.assertIn('18123', rep)
        self.assertEqual(st['code']['seen'], {APTOS['html_url']: '2026-12-18'})

    def test_a_listed_one_is_not_listed_again_the_next_day(self):
        code, rep, _ = self.run_main({'aptos-labs/aptos-core': [APTOS]}, {'code': {'seen': {APTOS['html_url']: '2026-12-17'}}})
        self.assertEqual((code, rep), (0, None))

    def test_a_failed_search_exits_2_and_the_repository_is_not_marked_checked(self):
        code, rep, st = self.run_main({'aptos-labs/aptos-core': RuntimeError('boom'), 'Quantus-Network/chain': [QUANTUS]})
        self.assertEqual(code, 2)
        self.assertIn('aptos-labs/aptos-core (boom)', rep)
        self.assertNotIn('aptos-labs/aptos-core', st['code']['checked'])

    def test_the_content_watch_block_of_the_state_is_kept(self):
        _, _, st = self.run_main({}, {'content': {'k': 'v'}})
        self.assertEqual(st['content'], {'k': 'v'})

    def test_only_and_max_searches_limit_the_run(self):
        _, _, st = self.run_main({}, extra=['--only', 'aptos-labs/aptos-core'])
        self.assertEqual(list(st['code']['checked']), ['aptos-labs/aptos-core'])
        _, _, st = self.run_main({}, extra=['--max-searches', '3'])
        self.assertEqual(len(st['code']['checked']), 1)


class Workflow(unittest.TestCase):
    def test_the_patrol_runs_it_and_puts_its_report_in_the_issue_for_a_person(self):
        wf = (ROOT / '.github' / 'workflows' / 'patrol.yml').read_text(encoding='utf-8')
        self.assertIn('scripts/code_merged.py --write --report "$RUNNER_TEMP/codemerged.md"', wf)
        self.assertRegex(wf, r'(?:\[ -s "\$r/codemerged\.md" \] && \{[^}]*codemerged\.md|for x in [a-z ]*\bcodemerged\b[a-z ]*; do\s+\[ -s "\$r/\$x\.md" \] && \{[^}]*\$x\.md)')  # one line each, or the loop over the report names (12-22)


if __name__ == '__main__':
    unittest.main(verbosity=2)
