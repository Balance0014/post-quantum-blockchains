"""The offline audit covers the pull-request checks and runs after the deployment request."""
import contextlib
import io
import re
import sys
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import checks


# what the four places that check run, by group; each group is one list in scripts/checks.py
PLACES = {'.github/workflows/lint.yml': ['code'], '.github/workflows/data-checks.yml': ['data', 'site', 'tests'], 'scripts/main_checks.sh': ['data', 'site', 'tests']}


class SameChecks(unittest.TestCase):
    def test_every_place_runs_the_one_list(self):
        for p, want in PLACES.items():
            text = (ROOT / p).read_text(encoding='utf-8')
            got = {g for m in re.findall(r'scripts/checks\.py ([a-z ]+)', text) for g in m.split() if g in checks.groups()}
            self.assertEqual(sorted(got), sorted(want), p)
        self.assertEqual({g for w in PLACES.values() for g in w}, set(checks.groups()), 'a group nobody runs')

    def test_no_place_keeps_a_check_of_its_own(self):
        """A script of the list called by hand in a workflow would be the second list again."""
        listed = {c[2] for g in checks.groups().values() for _, c in g if c[:2] == checks.PY and c[2].startswith('scripts/')} - {'scripts/golden.py', 'scripts/checks.py'}
        for p in PLACES:
            text = '\n'.join(x for x in (ROOT / p).read_text(encoding='utf-8').splitlines() if 'python3' in x and not x.lstrip().startswith('#'))
            self.assertEqual([s for s in sorted(listed) if s in text], [], p)

    def test_the_list_is_whole(self):
        said = ' '.join(' '.join(c) for g in checks.groups('_site').values() for _, c in g)
        for want in ('validate.py --site _site', 'density.py --site _site --all', 'lang_purity.py', 'credit_check.py', 'archive.py --check', 'archive.py --release-check', 'rank.py --check',
                     'attention.py --check', 'og_image.py --check', 'golden.py', 'checks.py --generated', 'compileall', 'run_tests.py', 'workflow_check.py', 'oxlint', 'ruff'):
            self.assertIn(want, said)

    def test_all_run_and_each_failure_is_named(self):
        fake = {'data': [('first', [sys.executable, '-c', 'print("why"); raise SystemExit(3)']), ('second', [sys.executable, '-c', 'pass']), ('third', ['no-such-program'])]}
        out = io.StringIO()
        with mock.patch.object(checks, 'groups', lambda *a: fake), contextlib.redirect_stdout(out):
            self.assertEqual(checks.main(['data']), 1)
        for want in ('FAILED (3): first', 'why', 'FAILED (127): third', '2 failed', '- first', '- third'):
            self.assertIn(want, out.getvalue())
        self.assertRegex(out.getvalue(), r'ok .*second')
        with self.assertRaises(SystemExit):
            checks.main(['dta'])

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
