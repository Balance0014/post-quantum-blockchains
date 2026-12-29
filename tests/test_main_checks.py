"""The offline audit covers the pull-request checks and runs after the deployment request."""
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def pr_commands():
    """Each command the "validate" and "tests" jobs run, one per line (git lines left out: the script checks the same with git status)."""
    y = (ROOT / '.github' / 'workflows' / 'data-checks.yml').read_text(encoding='utf-8')
    job = y.split('\n  validate:\n', 1)[1].split('\n  links:\n', 1)[0]
    out = []
    for line in job.splitlines():
        s = re.sub(r'^\s*(- )?(run: )?', '', line).strip()
        if s.startswith(('python3 ', 'for t in ')):
            out.append(re.sub(r' --part \d/\d$', '', s))  # 0.7.44: the pull request runs the unit tests in two halves, the patrol all of them
    return out


class SameChecks(unittest.TestCase):
    def test_every_pr_check_is_in_main_checks(self):
        script = (ROOT / 'scripts' / 'main_checks.sh').read_text(encoding='utf-8')
        cmds = pr_commands()
        self.assertGreater(len(cmds), 10)
        missing = [c for c in cmds if c not in script and not c.startswith('python3 -B scripts/export.py')]
        self.assertEqual(missing, [], 'in data-checks.yml but not in scripts/main_checks.sh: ' + '; '.join(missing))
        # the generated files: export.py is run again and must change none of them
        self.assertIn("'scripts/export.py'], check=True", script)

    def test_patrol_regenerates_its_ledgers_before_publication(self):
        prep = (ROOT / 'scripts' / 'patrol_prepare.sh').read_text(encoding='utf-8')
        self.assertLess(prep.index('scripts/build_site.py'), prep.index('scripts/page_dates.py --record'))
        self.assertIn('scripts/og_published.py --record', prep)

    def test_data_gate_precedes_push_and_audit_follows_dispatch(self):
        y = (ROOT / '.github' / 'workflows' / 'patrol.yml').read_text(encoding='utf-8')
        gate = y.index('bash scripts/patrol_prepare.sh')
        push = y.index('git push -q origin HEAD:main')
        deploy = y.index('gh workflow run pages.yml')
        audit = y.index('bash scripts/main_checks.sh --report')
        self.assertEqual([gate, push, deploy, audit], sorted((gate, push, deploy, audit)))
        step = y[y.index('      - name: Audit the site'):audit]
        self.assertIn('continue-on-error: true', step)
        self.assertIn("steps.audit.outcome == 'failure'", y[audit:])


if __name__ == '__main__':
    unittest.main()
