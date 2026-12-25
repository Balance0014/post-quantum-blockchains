#!/usr/bin/env python3
"""The runner that runs the test files side by side (scripts/run_tests.py) must not lose a failure: one failing file among
passing ones gives exit 1, names it and prints its output; an empty folder is a failure too; both workflows use it.

  python3 -B tests/test_run_tests.py
"""
import contextlib
import io
import re
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILES = sorted((ROOT / 'tests').glob('test_*.py'))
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
        self.assertIn('2 test runs, 0 failed', out)

    def test_one_failure_is_not_lost(self):
        code, out = go({'test_a.py': 'pass', 'test_b.py': 'print("the reason")\nraise SystemExit(1)', 'test_c.py': 'pass'})
        self.assertEqual(code, 1)
        self.assertIn('the reason', out)
        self.assertIn('3 test runs, 1 failed: test_b.py', out)

    def test_no_files_is_a_failure(self):
        self.assertEqual(go({})[0], 1)

    def test_the_shares_hold_every_run_once(self):
        todo = run_tests.runs(FILES)
        self.assertEqual({p for p, _ in todo}, set(FILES))
        for n in (1, 2, 3, 5):
            got = [r for i in range(1, n + 1) for r in run_tests.share(todo, i, n)]
            self.assertEqual(sorted(map(str, got)), sorted(map(str, todo)), n)
            self.assertEqual(len(got), len(set(got)), n)

    def test_a_file_run_in_parts_loses_none_of_its_tests(self):
        sys.path.insert(0, str(ROOT / 'tests'))
        for name in run_tests.PARTS:
            path = ROOT / 'tests' / name
            suites = unittest.defaultTestLoader.loadTestsFromName(path.stem)
            known = sorted('%s.%s' % (type(t).__name__, t._testMethodName) for s in suites for t in s)
            self.assertEqual(sorted(t for _, t in run_tests.runs([path])), known, name)
            self.assertGreater(len(known), 1, name)

    def test_a_failure_in_one_share_is_a_failure(self):
        files = {'test_%s.py' % c: 'raise SystemExit(%d)' % (c == 'c') for c in 'abcd'}
        codes = [go(files, '--share', '%d/2' % i)[0] for i in (1, 2)]
        self.assertEqual(sorted(codes), [0, 1])
        self.assertEqual(go(files, '--share', '3/2')[0], 1, 'a share that does not exist')

    def test_pull_requests_and_the_patrol_use_it(self):
        self.assertIn('python3 -B scripts/run_tests.py\n', (ROOT / 'scripts/main_checks.sh').read_text(encoding='utf-8'))
        y = (ROOT / '.github/workflows/data-checks.yml').read_text(encoding='utf-8')
        self.assertIn('run: python3 -B scripts/run_tests.py --share ${{ matrix.share }}\n', y)
        shares = re.findall(r"share: '(\d+)/(\d+)'", y)
        self.assertEqual(shares, [(str(i + 1), str(len(shares))) for i in range(len(shares))], 'every share has a machine')
        self.assertGreater(len(shares), 1)


if __name__ == '__main__':
    unittest.main()
