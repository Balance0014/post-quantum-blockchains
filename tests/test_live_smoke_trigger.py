""".github/workflows/live-smoke.yml starts by itself after each completed Website deployment (12-22: GitHub had dropped scheduled runs)."""
import re
import unittest
from pathlib import Path

WF = Path(__file__).resolve().parent.parent / '.github' / 'workflows'


class Trigger(unittest.TestCase):
    smoke = (WF / 'live-smoke.yml').read_text(encoding='utf-8')

    def test_it_follows_the_website_workflow_by_its_real_name(self):
        name = re.search(r'^name: (.+)$', (WF / 'pages.yml').read_text(encoding='utf-8'), re.M).group(1)
        self.assertRegex(self.smoke, r"workflow_run:\n    workflows: \['" + re.escape(name) + r"'\]\n    types: \[completed\]")

    def test_the_schedule_and_the_manual_start_stay(self):
        self.assertEqual(self.smoke.count('- cron:'), 2)
        self.assertIn('workflow_dispatch:', self.smoke)

    def test_every_job_is_skipped_after_a_failed_deployment_and_runs_otherwise(self):
        jobs = re.findall(r'^  ([\w-]+):\n    (if: .+)?', self.smoke.split('\njobs:\n', 1)[1], re.M)
        self.assertEqual([j for j, _ in jobs], ['live', 'address', 'share-full'])
        for _, cond in jobs:
            self.assertEqual(cond, "if: github.event_name != 'workflow_run' || github.event.workflow_run.conclusion == 'success'")


if __name__ == '__main__':
    unittest.main(verbosity=2)
