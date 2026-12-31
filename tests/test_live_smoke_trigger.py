"""The check of the published site starts after each deployment, and a failed run of it or of the deployment raises an alert (12-22: GitHub had
dropped scheduled runs; 12-26: nothing had started after a deployment that a release or the patrol started, because GitHub sends no
`workflow_run` for a run started with a workflow's own token)."""
import re
import unittest
from pathlib import Path

WF = Path(__file__).resolve().parent.parent / '.github' / 'workflows'
READ = {p.name: p.read_text(encoding='utf-8') for p in WF.glob('*.yml')}
NAME = {f: re.search(r'^name: (.+)$', s, re.M)[1].strip("'\"") for f, s in READ.items()}


def started_by_a_workflow():
    return {f for s in READ.values() for f in re.findall(r'gh workflow run ([\w-]+\.yml)', s)}


class Trigger(unittest.TestCase):
    def test_nothing_waits_for_a_run_that_a_workflow_started(self):
        # `workflow_run` never comes for these: whoever needs their end has to be started by name
        silent = {NAME[f] for f in started_by_a_workflow()}
        self.assertIn('Website', silent)
        for f, s in READ.items():
            for names in re.findall(r"workflow_run:\n    workflows: \[(.+)\]", s):
                self.assertEqual(silent & set(re.findall(r"'([^']+)'", names)), set(), f)

    def test_the_deployment_starts_the_check_and_both_report_their_end(self):
        for f in ('pages.yml', 'live-smoke.yml'):
            jobs = re.split(r'^  (?=[\w-]+:\n)', READ[f].split('\njobs:\n', 1)[1], flags=re.M)[1:]
            last, others = jobs[-1], [j.split(':', 1)[0] for j in jobs[:-1]]
            self.assertTrue(last.startswith('after:\n'), f)
            self.assertEqual(re.search(r'needs: \[(.+)\]', last)[1].split(', '), others, f'{f}: it waits for every other job')
            # 0.7.61: a job that hangs until its time limit ends as "cancelled", and nobody was told
            self.assertRegex(last, r'\n    if: always\(\)')
            self.assertIn("contains(needs.*.result, 'cancelled') && 'cancelled' || 'success'", last)
            self.assertIn('actions: write', last)
            self.assertIn(f"gh workflow run ops-alert.yml --ref main -f name='{NAME[f]}' -f conclusion=\"$RESULT\"", last)
        self.assertRegex(READ['pages.yml'], r"if: \$\{\{ needs\.deploy\.result == 'success' \}\}\n        run: gh workflow run live-smoke\.yml --ref main")

    def test_the_alert_takes_what_it_is_sent(self):
        inputs = READ['ops-alert.yml'].split('workflow_dispatch:', 1)[1].split('permissions:', 1)[0]
        for k in ('name', 'conclusion', 'run_url', 'event'):
            self.assertIn(f'      {k}: {{', inputs)
            self.assertIn(f'${{{{ inputs.{k} || github.event.workflow_run.', READ['ops-alert.yml'])

    def test_a_cancelled_run_is_an_alert_and_so_is_an_unanswered_reader(self):
        s = READ['ops-alert.yml']
        self.assertNotIn("!= 'cancelled'", s)
        self.assertIn("'Triage submissions'", re.search(r'workflow_run:\n    workflows: \[(.+)\]', s)[1])

    def test_no_job_can_hang_for_hours(self):
        # without a limit GitHub waits six hours; every job says how long it may take, or each of its steps does
        for f, s in READ.items():
            for j in re.split(r'^  (?=[\w-]+:\n)', s.split('\njobs:\n', 1)[1], flags=re.M)[1:]:
                steps = j.split('\n      - ')[1:]
                self.assertTrue(re.search(r'^    timeout-minutes: \d+', j, re.M) or all('timeout-minutes:' in x for x in steps), f'{f}: {j.split(chr(10), 1)[0]} has no time limit')

    def test_the_schedule_and_the_manual_start_stay(self):
        self.assertEqual(READ['live-smoke.yml'].count('- cron:'), 2)
        self.assertIn('workflow_dispatch:', READ['live-smoke.yml'])

    def test_a_test_reads_the_site_it_is_pointed_at(self):
        # 0.7.63: twelve tests were red against the published site only because they read the built copy or the local server by themselves.
        # helpers.js knows both (SITE, builtDir) and proxy.js skips there; a test names neither itself
        e2e = WF.parent.parent / 'tests' / 'e2e'
        own = [p.name for p in sorted(e2e.glob('*.spec.js')) if re.search(r'_serve|SERVE_DIR|E2E_PORT', p.read_text(encoding='utf-8')) and "require('./proxy')" not in p.read_text(encoding='utf-8')]
        self.assertEqual(own, [], 'use SITE or builtDir() of helpers.js')
        self.assertIn('skip(!!process.env.BASE_URL', (e2e / 'proxy.js').read_text(encoding='utf-8'))


if __name__ == '__main__':
    unittest.main(verbosity=2)
