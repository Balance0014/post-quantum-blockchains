"""The daily patrol publishes to main after scripts/main_checks.sh passes, so that script must hold every offline check a
pull request runs (.github/workflows/data-checks.yml, job "validate"). Before 0.7.4 the patrol ran validate.py only, and the
density, share-image and archive checks turned main red the next day (12-09). This fails when the two lists differ.

  python3 -B tests/test_main_checks.py
"""
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def pr_commands():
    """Each command the "validate" job runs, one per line (git lines left out: the script checks the same with git status)."""
    y = (ROOT / '.github' / 'workflows' / 'data-checks.yml').read_text(encoding='utf-8')
    job = y.split('\n  validate:\n', 1)[1].split('\n  links:\n', 1)[0]
    out = []
    for line in job.splitlines():
        s = re.sub(r'^\s*(- )?(run: )?', '', line).strip()
        if s.startswith(('python3 ', 'for t in ')):
            out.append(re.sub(r' --share \S.*$', '', s))  # a pull request runs the unit tests in shares, on machines side by side; the patrol runs them all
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

    def test_patrol_records_and_commits_the_page_dates(self):
        """0.7.30: a patrol that changes a page's words records the day; if it did not, the checks would stop every patrol after it."""
        script = (ROOT / 'scripts' / 'main_checks.sh').read_text(encoding='utf-8')
        rec, test = script.find('scripts/page_dates.py --record _site'), script.find('scripts/run_tests.py')
        self.assertTrue(0 < rec < test, 'recorded before the tests read it')
        y = (ROOT / '.github' / 'workflows' / 'patrol.yml').read_text(encoding='utf-8')
        self.assertIn("OG_RECORD: '1'", y)
        self.assertRegex(y, r'git add [^\n]*data/page-dates\.json')
        # 0.7.31: the text limit does not hold back data; the patrol records the new counts instead
        self.assertRegex(script, r'OG_RECORD:-\}" \]; then\n  python3 -B scripts/density\.py [^\n]*--raise-baseline')
        self.assertRegex(y, r'git add [^\n]*tests/density_baseline\.json')

    def test_patrol_publishes_only_after_main_checks(self):
        y = (ROOT / '.github' / 'workflows' / 'patrol.yml').read_text(encoding='utf-8')
        checks, publish = y.find('bash scripts/main_checks.sh'), y.find('git push -q origin HEAD:main')
        self.assertGreater(checks, 0, 'patrol.yml does not run scripts/main_checks.sh')
        self.assertLess(checks, publish, 'patrol.yml must run scripts/main_checks.sh before it pushes to main')
        self.assertIn("if: steps.valid.outputs.ok == 'true'", y[y.rfind('- name:', 0, publish):publish])


if __name__ == '__main__':
    unittest.main()
