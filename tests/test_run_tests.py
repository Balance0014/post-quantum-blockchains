#!/usr/bin/env python3
"""The runner that runs the test files side by side (scripts/run_tests.py) must not lose a failure: one failing file among
passing ones gives exit 1, names it and prints its output; an empty folder is a failure too; both workflows use it.

  python3 -B tests/test_run_tests.py
"""
import contextlib
import io
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import run_tests  # noqa: E402


def go(files, *args):
    with tempfile.TemporaryDirectory() as t:
        for name, text in files.items():
            (Path(t) / name).write_text(text, encoding='utf-8')
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = run_tests.main(['--jobs', '3', *args], Path(t))
        return code, out.getvalue()


class RunTests(unittest.TestCase):
    def test_all_pass(self):
        code, out = go({'test_a.py': 'pass', 'test_b.py': 'pass', 'other.py': 'raise SystemExit(1)'})
        self.assertEqual(code, 0)
        self.assertIn('2 test files, 0 failed', out)

    def test_one_failure_is_not_lost(self):
        code, out = go({'test_a.py': 'pass', 'test_b.py': 'print("the reason")\nraise SystemExit(1)', 'test_c.py': 'pass'})
        self.assertEqual(code, 1)
        self.assertIn('the reason', out)
        self.assertIn('3 test files, 1 failed: test_b.py', out)

    def test_no_files_is_a_failure(self):
        self.assertEqual(go({})[0], 1)

    def test_the_parts_are_every_file_once(self):
        files, seen = {f'test_{c}.py': 'pass' for c in 'abcdefghi'}, []
        for part in ('1/4', '2/4', '3/4', '4/4'):
            code, out = go(files, '--part', part)
            self.assertEqual(code, 0)
            seen += [line.split()[-1] for line in out.splitlines() if line.startswith('ok')]
        self.assertEqual(sorted(seen), sorted(files))
        wf = (ROOT / '.github/workflows/data-checks.yml').read_text(encoding='utf-8')
        self.assertIn('part: [1/4, 2/4, 3/4, 4/4]\n', wf)
        self.assertEqual(wf.count('checks.py tests --part ${{ matrix.part }}'), 1)

    def test_the_slow_files_named_are_there(self):
        self.assertEqual([f for f in run_tests.SLOW if not (ROOT / 'tests' / f).is_file()], [])

    def test_pull_requests_and_the_patrol_use_it(self):
        import checks
        self.assertEqual([c[2:] for _, c in checks.groups()['tests']], [['scripts/run_tests.py']])
        self.assertIn('checks.py data site tests', (ROOT / 'scripts/main_checks.sh').read_text(encoding='utf-8'))


if __name__ == '__main__':
    unittest.main()
