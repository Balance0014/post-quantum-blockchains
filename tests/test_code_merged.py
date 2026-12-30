"""scripts/code_merged.py (patrol, 12-18; rewritten 12-22): post-quantum pull requests MERGED in a listed chain's code
repository, each named once. The cases it was written for: Aptos merged ML-DSA-44 to main behind a flag (12-15..17), quantus
merged SLH-DSA-SHA2-256s (12-16), and Dash #8419 (12-18), which the search it used until 0.7.30 never showed.
Offline: the listing is replaced."""
import contextlib
import io
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import code_merged as M  # noqa: E402
import patrol  # noqa: E402

TODAY = datetime(2026, 12, 18)


def pr(repo, n, title, merged='2026-12-16T10:00:00Z', base='main', **more):
    return {'number': n, 'title': title, 'body': '', 'html_url': f'https://github.com/{repo}/pull/{n}', 'user': {'login': 'a'}, 'draft': False,
            'pull_request': {'merged_at': merged}, 'closed_at': merged, 'state': 'closed' if merged else 'open', 'created_at': '2026-12-15T10:00:00Z',
            'base': base, 'default_branch': 'main', 'author_association': 'MEMBER', **more}


APTOS = pr('aptos-labs/aptos-core', 18123, '[crypto] Add ML-DSA-44 behind a feature flag')
QUANTUS = pr('Quantus-Network/chain', 77, 'feat: SLH-DSA-SHA2-256s verification')
CHAINS = [{'id': 'aptos', 'name': 'Aptos', 'stage': 4, 'code': {'repo': 'aptos-labs/aptos-core'}},
          {'id': 'quantus', 'name': 'Quantus', 'stage': 5, 'code': {'repo': 'Quantus-Network/chain', 'also': ['Quantus-Network/zk']}},
          {'id': 'none', 'name': 'None', 'stage': 0}]
A, Q, Z = (None, 'aptos-labs/aptos-core'), (None, 'Quantus-Network/chain'), (None, 'Quantus-Network/zk')


class Plan(unittest.TestCase):
    def test_repositories_come_from_code_repo_and_also(self):
        self.assertEqual(M.repo_chains(CHAINS), {A: ['Aptos'], Q: ['Quantus'], Z: ['Quantus']})

    def test_a_code_host_other_than_github_is_read_there(self):
        elsewhere = {'id': 'thorchain', 'name': 'THORChain', 'stage': 1, 'code': {'repo': 'thorchain/thornode', 'host': 'gitlab.com'}}
        place = ('gitlab.com', 'thorchain/thornode')
        self.assertEqual(M.repo_chains([elsewhere]), {place: ['THORChain']})
        self.assertEqual(M.key(place), 'gitlab.com/thorchain/thornode')

    def test_a_proposal_repository_is_left_to_the_proposal_watch(self):
        c = {'id': 'ton', 'name': 'TON', 'stage': 2, 'code': {'repo': 'ton-blockchain/ton', 'also': ['ton-blockchain/TEPs']}}
        self.assertEqual(list(M.repo_chains([c])), [(None, 'ton-blockchain/ton')])

    def test_every_repository_every_day_the_oldest_check_first(self):
        places = [(None, r) for r in ('a/a', 'b/b', 'c/c', 'd/d')]
        todo = M.plan(places, {'a/a': '2026-12-17', 'b/b': '2026-12-15', 'c/c': '2026-12-16'}, TODAY)
        self.assertEqual([p[1] for p, _ in todo], ['d/d', 'b/b', 'c/c', 'a/a'])

    def test_the_window_reaches_back_to_the_last_check_but_never_less_than_three_days_or_more_than_fourteen(self):
        places = [(None, r) for r in ('a/a', 'b/b', 'c/c', 'd/d')]
        since = {p[1]: d for p, d in M.plan(places, {'a/a': '2026-12-17', 'b/b': '2026-12-10', 'c/c': '2026-11-01'}, TODAY)}
        self.assertEqual(since['d/d'], '2026-12-15')  # never checked: 3 days
        self.assertEqual(since['a/a'], '2026-12-15')  # checked yesterday: still 3 days
        self.assertEqual(since['b/b'], '2026-12-09')  # a day before its last check
        self.assertEqual(since['c/c'], '2026-12-04')  # 14 days at most


class Find(unittest.TestCase):
    def find(self, per_place, known=frozenset(), seen=()):
        def fake(place, since):
            r = per_place[place]
            if isinstance(r, Exception):
                raise r
            return r
        todo = [(p, '2026-12-15') for p in per_place]
        got, failed = M.read(todo, fake)
        return M.find_merged(got, todo, known, set(seen)), failed

    def test_merged_code_is_found_with_the_terms_it_names(self):
        found, failed = self.find({A: [APTOS], Q: [QUANTUS]})
        self.assertEqual([(p, it['number']) for p, it, _ in found], [(A, 18123), (Q, 77)])
        self.assertIn('ML-DSA-44', found[0][2])
        self.assertIn('SLH-DSA-SHA2-256s', found[1][2])
        self.assertEqual(failed, [])

    def test_open_ones_older_merges_and_other_work_are_left_out(self):
        found, _ = self.find({A: [pr(A[1], 1, 'Add ML-DSA-44', None), pr(A[1], 2, 'Add ML-DSA-44', '2026-12-10T00:00:00Z'),
                                  pr(A[1], 3, 'net: prefer X25519MLKEM768 in the TLS handshake'), pr(A[1], 4, 'Speed up the block builder'),
                                  pr(A[1], 5, 'chore(deps): bump ml-dsa from 0.1.1 to 0.1.2'), pr(A[1], 6, 'use a priority queue (pq) in the mempool')]})
        self.assertEqual(found, [])

    def test_known_and_already_listed_ones_are_left_out(self):
        found, _ = self.find({A: [APTOS], Q: [QUANTUS]}, {('aptos-labs/aptos-core', 18123)})
        self.assertEqual([it['number'] for _, it, _ in found], [77])
        found, _ = self.find({Q: [QUANTUS]}, seen=[QUANTUS['html_url']])
        self.assertEqual(found, [])

    def test_a_failed_read_is_named_and_the_others_run(self):
        found, failed = self.find({A: RuntimeError('HTTP Error 403: rate limit'), Q: [QUANTUS]})
        self.assertEqual(failed, [(A, 'HTTP Error 403: rate limit')])
        self.assertEqual(len(found), 1)

    def test_report_names_chain_title_and_what_was_not_read(self):
        found, failed = self.find({A: [APTOS], Q: RuntimeError('timed out')})
        text = M.report_text(found, failed, M.repo_chains(CHAINS))
        self.assertIn('| Aptos | aptos-labs/aptos-core | [#18123', text)
        self.assertIn('2026-12-16', text)
        self.assertIn('NOT checked', text)
        self.assertIn('Quantus-Network/chain (timed out)', text)


class Run(unittest.TestCase):
    def run_main(self, per_place, state=None, extra=(), chains=CHAINS):
        with tempfile.TemporaryDirectory() as t:
            t = Path(t)
            (t / 'chains.json').write_text(json.dumps({'chains': chains}))
            if state is not None:
                (t / 'state.json').write_text(json.dumps(state))
            real = patrol.gh_token
            patrol.gh_token = lambda: None

            def fake(place, since):
                r = per_place.get(place, [])
                if isinstance(r, Exception):
                    raise r
                return r
            try:
                code = M.main(['--data', str(t / 'chains.json'), '--holders', str(t / 'none.json'), '--reviewed', str(t / 'none.json'), '--state', str(t / 'state.json'),
                               '--write', '--report', str(t / 'r.md'), '--claims', str(t / 'c.md'), *extra], today=TODAY, list_fn=fake)
            finally:
                patrol.gh_token = real
            rep = (t / 'r.md').read_text() if (t / 'r.md').exists() else None
            return code, rep, json.loads((t / 'state.json').read_text()), (t / 'c.md').read_text()

    def test_exit_codes_and_state(self):
        code, rep, st, claims = self.run_main({})
        self.assertEqual((code, rep, claims), (0, None, ''))
        self.assertEqual(set(st['code']['checked']), {'aptos-labs/aptos-core', 'quantus-network/chain', 'quantus-network/zk'})
        code, rep, st, claims = self.run_main({A: [APTOS]})
        self.assertEqual(code, 1)
        self.assertIn('18123', rep)
        self.assertEqual(st['code']['seen'], {APTOS['html_url']: '2026-12-18'})
        self.assertEqual(claims, '')  # the page says stage 4: nothing on it denies the code

    def test_a_listed_one_is_not_listed_again_the_next_day(self):
        code, rep, _, _ = self.run_main({A: [APTOS]}, {'code': {'seen': {APTOS['html_url']: '2026-12-17'}}})
        self.assertEqual((code, rep), (0, None))

    def test_a_failed_read_exits_2_and_the_repository_is_not_marked_checked(self):
        code, rep, st, _ = self.run_main({A: RuntimeError('boom'), Q: [QUANTUS]})
        self.assertEqual(code, 2)
        self.assertIn('aptos-labs/aptos-core (boom)', rep)
        self.assertNotIn('aptos-labs/aptos-core', st['code']['checked'])

    def test_silence_from_every_repository_is_a_failure_not_a_clean_day(self):
        many = [{'id': f'c{i}', 'name': f'C{i}', 'stage': 1, 'code': {'repo': f'o/r{i}'}} for i in range(25)]
        code, rep, st, _ = self.run_main({}, chains=many)
        self.assertEqual(code, 2)
        self.assertIn('the listing is not working', rep)
        self.assertEqual(st['code']['checked'], {})

    def test_the_content_watch_block_of_the_state_is_kept(self):
        _, _, st, _ = self.run_main({}, {'content': {'k': 'v'}})
        self.assertEqual(st['content'], {'k': 'v'})

    def test_only_limits_the_run(self):
        _, _, st, _ = self.run_main({}, extra=['--only', 'aptos-labs/aptos-core'])
        self.assertEqual(list(st['code']['checked']), ['aptos-labs/aptos-core'])


class Workflow(unittest.TestCase):
    wf = (ROOT / '.github' / 'workflows' / 'patrol.yml').read_text(encoding='utf-8')

    def test_the_patrol_runs_it_and_puts_its_report_in_the_issue_for_a_person(self):
        self.assertIn('scripts/code_merged.py --write --report "$RUNNER_TEMP/codemerged.md"', self.wf)
        self.assertRegex(self.wf, r'(?:\[ -s "\$r/codemerged\.md" \] && \{[^}]*codemerged\.md|for x in [a-z ]*\bcodemerged\b[a-z ]*; do\s+\[ -s "\$r/\$x\.md" \] && \{[^}]*\$x\.md)')  # one line each, or the loop over the report names (12-22)

    def test_a_contradiction_gets_an_issue_of_its_own_that_stays_until_the_page_is_corrected(self):
        self.assertIn('--claims "$RUNNER_TEMP/claims.md"', self.wf)
        step = self.wf.split('- name: Keep one issue open while a chain page says there is no code', 1)[1].split('\n      - name:', 1)[0]
        for part in ('if: always()', 'claims.md', 'gh issue create', 'gh issue edit', 'gh issue close'):
            self.assertIn(part, step)
        # a run that did not finish writes no file at all: that is not "nothing to say", so it must not close the issue
        self.assertIn('[ -e "$f" ] || exit 0', step)


class DidNotFinish(unittest.TestCase):
    """12-23: a crash ended with exit status 1, which means "something new", so the step was green, the issue said nothing and the alert slept."""
    wf = Workflow.wf

    def step(self, name):
        return self.wf.split(f'- name: {name}', 1)[1].split('\n      - ', 1)[0].split('\n\n  ', 1)[0]

    def test_a_crash_is_neither_new_nor_clean_and_writes_no_claims_file(self):
        with tempfile.TemporaryDirectory() as t:
            claims = Path(t) / 'claims.md'
            (Path(t) / 'chains.json').write_text('{"chains": [', encoding='utf-8')
            err = io.StringIO()
            with contextlib.redirect_stderr(err):
                code = M.run(['--data', str(Path(t) / 'chains.json'), '--claims', str(claims)])
            self.assertEqual(code, 3)
            self.assertIn('JSONDecodeError', err.getvalue())
            self.assertFalse(claims.exists())
        self.assertIn('sys.exit(run())', (ROOT / 'scripts/code_merged.py').read_text(encoding='utf-8'))

    def shell(self, script, claims, unfinished=''):
        """Runs a piece of the workflow's shell the way the runner does; claims says whether the check wrote its file."""
        with tempfile.TemporaryDirectory() as t:
            if unfinished is not None:
                (Path(t) / 'unfinished.md').write_text(unfinished, encoding='utf-8')
            if claims:
                (Path(t) / 'claims.md').write_text('', encoding='utf-8')
            (Path(t) / 'stage.md').write_text('', encoding='utf-8')
            script = re.sub(r'\$\{\{[^}]*\}\}', 'failure', script)
            out = subprocess.run(['bash', '-e', '-c', f'r="$RUNNER_TEMP"; stage="$r/stage.md"\n{script}'], env={**os.environ, 'RUNNER_TEMP': t}, capture_output=True, text=True)
            return out.returncode, out.stdout, (Path(t) / 'stage.md').read_text(encoding='utf-8')

    def test_the_days_issue_says_that_it_did_not_finish(self):
        step = self.step('Open one issue with what a person must check today')
        part = re.search(r'^ *if \[ ! -e "\$r/claims\.md" \]; then\n.*?^ {10}fi$', step, re.M | re.S).group(0)
        self.assertLess(step.index(part), step.index('if [ -s "$stage" ]; then judge=1;'))  # so that it opens the issue by itself
        self.assertIn("The check of the chains' code did not finish", self.shell(part, False)[2])
        self.assertEqual(self.shell(part, True)[2], '')

    def test_the_run_ends_red_so_that_the_alert_sees_it(self):
        step = self.step('Finally, turn the run red when a step did not finish')
        self.assertIn('if: always()', step)
        run = step.split('run: |\n', 1)[1]
        self.assertEqual(self.shell(run, False)[0], 1)
        self.assertEqual(self.shell(run, True)[0], 0)
        self.assertEqual(self.shell(run, True, '- the source links (failure)')[0], 1)  # 12-30: any step, not only this one
        self.assertEqual(self.shell(run, True, None)[0], 1)  # nor may the list itself be missing
        alert = (ROOT / '.github/workflows/ops-alert.yml').read_text(encoding='utf-8')
        self.assertIn("'Daily patrol'", alert)
        self.assertIn('name: Daily patrol', self.wf)


if __name__ == '__main__':
    unittest.main(verbosity=2)
