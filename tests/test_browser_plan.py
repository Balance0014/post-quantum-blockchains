"""Which browsers a change runs (scripts/browser_plan.py). The cases named by version are what those pull requests changed."""
import contextlib
import io
import json
import os
import re
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import browser_plan as B  # noqa: E402

RELEASE = ['CHANGELOG.md', 'CITATION.cff', 'data/chains.json', 'data/holders.json', 'data/openapi.json', 'data/page-dates.json', 'data/release.json', 'data/steps.json',
           'data/changes/2026-12-31.json', 'charts/algorithm-map.svg', 'tests/density_baseline.json', 'archive/v/0.7.61/data/chains.json']
PROJECTS = [p for _, ps, _ in B.GROUPS.values() for p in ps]


def projects(rows):
    return {p for r in rows for p in re.findall(r'--project=(\S+)', r['args'])}


def ids(rows):
    return [r['id'] for r in rows]


class BrowserPlan(unittest.TestCase):
    def test_a_release_of_data_runs_every_test_in_chromium_and_the_tests_about_room_in_all_three_engines(self):
        tier, rows, _ = B.plan(RELEASE)  # 0.7.61
        self.assertEqual(tier, 'text')
        self.assertEqual(projects(rows), set(PROJECTS) - {'webkit-en-iphone', 'firefox-zh-desktop'})
        self.assertEqual({r['engine'] for r in rows}, {'chromium', 'webkit', 'firefox'})
        self.assertLess(len(rows), len(B.FULL))

    def test_a_script_no_page_is_made_by_changes_nothing_of_that(self):
        self.assertEqual(B.plan([*RELEASE, 'scripts/usage.py', 'tests/test_usage.py'])[0], 'text')  # 0.7.65

    def test_code_of_a_page_and_anything_unclear_run_the_whole_matrix(self):
        for f in ('scripts/site/app.js', 'scripts/site/style.css', 'scripts/build_site.py', 'scripts/sigline.py', 'scripts/og_cards.py', 'scripts/address_live.js', 'scripts/gone.py',
                  'tests/e2e/helpers.js', 'tests/e2e/playwright.config.js', 'tests/e2e/package.json', '.github/workflows/e2e.yml', 'scripts/browser_plan.py', 'new-folder/x', 'pages.txt'):
            with self.subTest(file=f):
                tier, rows, why = B.plan([*RELEASE, f])
                self.assertEqual((tier, ids(rows)), ('full', B.FULL))
                self.assertIn(f, why)
        self.assertEqual(B.plan([])[0], 'full')

    def test_what_the_build_imports_is_found_by_itself(self):
        made = B.makers()
        self.assertLessEqual({'scripts/build_site.py', 'scripts/og_cards.py', 'scripts/listing.py', 'scripts/steps.py'}, made)
        self.assertFalse(made & {'scripts/patrol.py', 'scripts/usage.py', 'scripts/check_links.py'})
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / 'scripts').mkdir()
            for name, text in {'build_site': 'import a', 'a': 'def f():\n    from b import x', 'b': 'import os', 'c': ''}.items():
                (Path(d) / 'scripts' / f'{name}.py').write_text(text)
            self.assertEqual(B.makers(d), {f'scripts/{n}.py' for n in ('build_site', 'a', 'b')})

    def test_no_page_changed_runs_one_phone(self):
        for tier, rows, _ in (B.plan(['scripts/density.py', 'tests/test_density.py', '.github/workflows/patrol.yml']), B.plan(RELEASE, small=True)):
            self.assertEqual((tier, projects(rows)), ('small', {'zh-phone'}))
            self.assertEqual(sum(bool(r.get('html')) for r in rows), 1)

    def test_a_changed_test_file_runs_in_every_browser_it_is_written_for(self):
        tier, rows, _ = B.plan([*RELEASE, 'tests/e2e/updates.spec.js'])  # 0.7.58
        self.assertEqual((tier, projects(rows)), ('text', set(PROJECTS)))
        extra = [r for r in rows if 'changed test files' in r['id']]
        self.assertEqual([r['engine'] for r in extra], ['webkit', 'firefox'])
        for r in extra:
            self.assertTrue(r['args'].endswith('--pass-with-no-tests updates.spec.js'))

    def test_after_a_whole_matrix_only_what_was_red_and_what_changed_since(self):
        page = [*RELEASE, 'scripts/site/app.js']
        red = ['chromium en-desktop 1/3']
        tier, rows, why = B.plan(page, since=(['tests/e2e/a11y.spec.js', 'tests/test_intake.py'], red, 7))  # 0.7.57's second push
        self.assertEqual(tier, 'again')
        self.assertEqual({B.group_of(i) for i in ids(rows) if 'changed' not in i}, {'chromium en-desktop'})
        self.assertEqual(projects(rows), set(PROJECTS))
        self.assertIn('run 7', why)
        self.assertIn(red[0], why)
        self.assertEqual(projects(B.plan(page, since=(['data/holders.json'], [], 7))[1]), set(PROJECTS) - {'webkit-en-iphone', 'firefox-zh-desktop'})  # 0.7.50's third
        both = B.plan(page, since=(['data/holders.json'], ['webkit 7/7', 'firefox zh-desktop 1/3'], 7))[1]
        self.assertEqual(projects(both), set(PROJECTS))
        self.assertEqual(len(ids(both)), len(set(ids(both))))
        self.assertNotIn('webkit zh-iphone 1/3', ids(both))  # the whole group holds it
        self.assertEqual(ids(B.plan(page, since=([], B.FULL, 7))[1]), B.FULL)  # 0.7.46: everything was red
        tier, rows, _ = B.plan(page, since=(['tests/test_intake.py'], [], 7))
        self.assertEqual((tier, projects(rows)), ('again', {'zh-phone'}))
        self.assertEqual(B.plan(page, since=(['scripts/site/app.js'], red, 7))[0], 'full')

    def test_shards_are_whole(self):
        for rows in (B.jobs(B.GROUPS, True), B.jobs(B.TEXT)):
            by = {}
            for r in rows:
                k, n = map(int, (re.search(r'--shard=(\d+)/(\d+)', r['args']) or re.match('(1)(?:)', '1')).groups(default='1')) if '--shard' in r['args'] else (1, 1)
                by.setdefault(B.group_of(r['id']), []).append((k, n))
            for g, ks in by.items():
                self.assertEqual(ks, [(i + 1, len(ks)) for i in range(len(ks))], g)
            self.assertEqual([sum(bool(r.get(k)) for r in rows) for k in ('speed', 'html')], [1, 1])
        self.assertEqual(sorted(projects(B.jobs(B.GROUPS, True))), sorted(PROJECTS))

    def test_the_projects_are_those_of_the_browser_tests(self):
        cfg = (ROOT / 'tests/e2e/playwright.config.js').read_text(encoding='utf-8')
        self.assertEqual(sorted(re.findall(r"\{ name: '([\w-]+)'", cfg)), sorted(PROJECTS))
        room = set(re.findall(r"\{ name: '([\w-]+)', grepInvert", cfg))
        self.assertLessEqual({'webkit-zh-iphone', 'firefox-en-desktop'}, room)  # the two that stand for their engine on a change of texts

    def test_the_earlier_run_that_counts_finished_its_whole_matrix(self):
        def run(i, repo='o/r'):
            return {'id': i, 'head_repository': {'full_name': repo}}

        def done(**red):
            return {'jobs': [{'name': 'build', 'conclusion': 'success'}] + [{'name': f'e2e ({i})', 'conclusion': red.get('c', 'success') if n == 0 else 'success'} for n, i in enumerate(B.FULL)]}
        jobs = {2: done(c='cancelled'), 3: {'jobs': [{'name': 'e2e (webkit 1/7)', 'conclusion': 'success'}]}, 4: done(c='failure'), 5: done()}

        def gh(*a):
            return {'workflow_runs': [run(1), run(2), run(9, 'fork/r'), run(3), run(4), run(5)]} if 'branch=b' in a else jobs[int(re.search(r'runs/(\d+)', a[0])[1])]

        def download(cmd, **_):
            Path(cmd[-1], 'tree.json').write_text(json.dumps({'a': '1', 'b': '1', 'gone': '1'}))
            return mock.Mock(returncode=0)
        with mock.patch.object(B, 'gh', gh), mock.patch.object(B.subprocess, 'run', download):
            self.assertEqual(B.last_whole('o/r', 'b', 1, {'a': '1', 'b': '2', 'new': '1'}), (['b', 'gone', 'new'], [B.FULL[0]], 4))
        with mock.patch.object(B, 'gh', gh), mock.patch.object(B.subprocess, 'run', return_value=mock.Mock(returncode=1)):
            self.assertIsNone(B.last_whole('o/r', 'b', 1, {}))

    def test_what_was_left_out_is_said_and_a_failure_to_read_runs_everything(self):
        _, line = B.report(*B.plan(RELEASE))
        self.assertIn('Not run: webkit en-iphone; firefox zh-desktop.', line)
        with tempfile.TemporaryDirectory() as d:
            out, page = Path(d, 'o'), Path(d, 's')
            env = {'GITHUB_OUTPUT': str(out), 'GITHUB_STEP_SUMMARY': str(page)}
            shown = io.StringIO()
            with mock.patch.dict(os.environ, env), contextlib.redirect_stdout(shown):
                B.main(['--base', 'x', '--head', 'y'])
            got = dict(x.split('=', 1) for x in out.read_text().splitlines())
            self.assertEqual((got['tier'], ids(json.loads(got['matrix'])['include'])), ('full', B.FULL))
            self.assertIn('could not be read', page.read_text())
            self.assertTrue(shown.getvalue().startswith('::notice title='))


if __name__ == '__main__':
    unittest.main()
