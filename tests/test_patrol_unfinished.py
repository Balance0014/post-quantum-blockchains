"""12-30: the check of the source links hung for over two hours and nothing said so. A step of the patrol that fails, runs out of time or
never starts is named in the day's issue and turns the run red; one that ran to its end and found something is not."""
import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import patrol_unfinished as P  # noqa: E402

WF = P.FLOW.read_text(encoding='utf-8')
KNOWN = P.names(WF)
FINE = {k: {'outcome': 'success'} for k in KNOWN}


class Unfinished(unittest.TestCase):
    def look(self, steps, files=()):
        with tempfile.TemporaryDirectory() as t:
            for f in files:
                (Path(t) / f).write_text('x', encoding='utf-8')
            r = subprocess.run([sys.executable, '-B', str(ROOT / 'scripts/patrol_unfinished.py'), t], env={'STEPS': json.dumps(steps), 'PATH': '/usr/bin:/bin'}, capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr)
            return r.stdout

    def test_nothing_is_said_when_every_step_ran_to_its_end(self):
        self.assertEqual(self.look(FINE), '')
        self.assertEqual(self.look({**FINE, 'links': {'outcome': 'failure'}}, ['links.md']), '')  # broken links: a finding
        self.assertEqual(self.look({**FINE, 'audit': {'outcome': 'failure'}}), '')  # has its own issue

    def test_each_step_is_named_when_it_fails_or_never_starts(self):
        for k, name in KNOWN.items():
            if k in P.OWN:
                continue
            self.assertIn(f'- {name} (failure)', self.look({**FINE, k: {'outcome': 'failure'}}), k)
            self.assertIn(f'- {name} (did not start)', self.look({x: v for x, v in FINE.items() if x != k}), k)

    def test_every_step_that_may_fail_quietly_has_an_id(self):
        job = WF.split('\n  patrol:\n')[1].split('\n  pr-status:\n')[0]
        quiet = [b.split('\n')[0] for b in job.split('      - name: ')[1:] if 'continue-on-error: true' in b and not re.search(r'^        id: ', b, re.M)]
        self.assertEqual(quiet, [])
        self.assertGreater(len(KNOWN), 14)

    def test_the_list_opens_the_days_issue_and_the_last_step_reads_it(self):
        self.assertIn('STEPS: ${{ toJSON(steps) }}', WF)
        self.assertRegex(WF, r'\[ -s "\$r/unfinished\.md" \] && \{ cat "\$r/unfinished\.md"; echo ""; \} >> "\$stage"')
        self.assertLess(WF.index('patrol_unfinished.py "$RUNNER_TEMP"'), WF.index('- name: Open one issue with what a person must check today'))


if __name__ == '__main__':
    unittest.main(verbosity=2)
