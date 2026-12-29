"""check_links on a pull request (--base-rev) asks only for the links the pull request adds or changes, and they must open; a run without
a base (main, the daily patrol) asks for all of them. A link that opened on an earlier run of the pull request and was taken down since only warns, and so does every one on main. Offline: answers are given, no request is made; the base commit is a throwaway git repository.

  python3 -B tests/test_check_links_base.py
"""
import contextlib
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(os.environ.get('PQ_ROOT') or Path(__file__).resolve().parents[1])
sys.path.insert(0, str(ROOT / 'scripts'))
import check_links as C  # noqa: E402

OLD_404 = 'https://github.com/Mercatura-Core/Mercatura-Core/releases/tag/v1'
OLD_TLS = 'https://129-221-199-191.sslip.io/'
GOOD = 'https://good.example/a'
NEW_BAD = 'https://new.example/dead'
NOT_FOUND, TIMEOUT, OK = (404, 'Not Found'), (0, 'URLError: <urlopen error _ssl.c:999: The handshake operation timed out>'), (200, '')


def where(urls):
    return {u: f'sources.json.{i}' for i, u in enumerate(urls)}


class Classify(unittest.TestCase):
    def sort(self, results, allowed=None):
        return C.classify(results, where(results), allowed or {})

    def test_every_broken_link_fails(self):
        broken, _, _ = self.sort({OLD_404: NOT_FOUND, OLD_TLS: TIMEOUT, GOOD: OK})
        self.assertEqual(sorted(r[0] for r in broken), sorted([OLD_404, OLD_TLS]))

    def test_the_allowlist_and_rate_limits(self):
        broken, excused, limited = self.sort({'https://blocked.example/x': (403, 'Forbidden'), 'https://slow.example/': (429, ''), NEW_BAD: NOT_FOUND},
                                             {'blocked.example': 'refuses robots'})
        self.assertEqual([r[0] for r in excused], ['https://blocked.example/x'])
        self.assertEqual([u for u, _ in limited], ['https://slow.example/'])
        self.assertEqual([r[0] for r in broken], [NEW_BAD])

    def test_open_links_are_never_listed(self):
        self.assertEqual(self.sort({GOOD: OK, 'https://p.example/': (405, ''), 'https://r.example/': (301, '')}), ([], [], []))


class BaseLinks(unittest.TestCase):
    """base_links reads the data files of a commit; a commit that is not there gives None (strict)."""
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.repo = Path(self.tmp.name)
        (self.repo / 'data').mkdir()
        (self.repo / 'data' / 'sources.json').write_text(json.dumps({'a': [{'url': OLD_404}, {'url': GOOD}]}), encoding='utf-8')
        git = lambda *a: subprocess.run(['git', '-c', 'user.name=t', '-c', 'user.email=t@example.com', *a], cwd=self.repo, check=True, capture_output=True, text=True)
        git('init', '-q')
        git('add', '.')
        git('commit', '-q', '-m', 'base')
        self.rev = git('rev-parse', 'HEAD').stdout.strip()
        # the working tree moves on: the old broken link stays, a broken new one is added
        (self.repo / 'data' / 'sources.json').write_text(json.dumps({'a': [{'url': OLD_404}, {'url': GOOD}, {'url': NEW_BAD}]}), encoding='utf-8')
        self._root, C.ROOT = C.ROOT, self.repo
        self.addCleanup(setattr, C, 'ROOT', self._root)

    def test_reads_the_links_of_the_commit_not_of_the_checkout(self):
        self.assertEqual(C.base_links(self.rev), {OLD_404, GOOD})

    def run_main(self, *args):
        """main() over this repository's data: (exit status, the links it asked for)."""
        asked = []
        with mock.patch.object(C, 'DATA', self.repo / 'data'), mock.patch.object(C, 'allowlist', dict), mock.patch.object(C, 'view_only', set), \
                mock.patch.object(C, 'recheck_timeouts', lambda r: []), mock.patch.object(sys, 'argv', ['check_links.py', *args]), \
                mock.patch.object(C, 'fetch', lambda u: (asked.append(u), OK if u == GOOD else NOT_FOUND)[1]), contextlib.redirect_stdout(io.StringIO()), \
                self.assertRaises(SystemExit) as end:
            C.main()
        return end.exception.code, sorted(asked)

    def test_a_pull_request_is_asked_only_for_the_links_it_adds(self):
        self.assertEqual(self.run_main('--base-rev', self.rev), (1, [NEW_BAD]))

    def test_a_pull_request_that_adds_no_link_asks_for_none(self):
        (self.repo / 'data' / 'sources.json').write_text(json.dumps({'a': [{'url': OLD_404}, {'url': GOOD}]}), encoding='utf-8')
        self.assertEqual(self.run_main('--base-rev', self.rev), (0, []))

    def test_without_a_base_or_with_one_that_cannot_be_read_all_are_asked(self):  # main and the weekly patrol
        self.assertEqual(self.run_main(), (1, sorted([OLD_404, GOOD, NEW_BAD])))
        self.assertEqual(self.run_main('--base-rev', '0' * 40), (1, sorted([OLD_404, GOOD, NEW_BAD])))

    def test_a_link_taken_down_since_an_earlier_run_only_warns(self):
        import time
        f, day = self.repo / 'seen.json', lambda n: time.strftime('%Y-%m-%d', time.gmtime(time.time() - n * 86400))
        self.assertEqual(self.run_main('--base-rev', self.rev, '--seen', str(f))[0], 1, 'it has never opened')
        self.assertEqual(json.loads(f.read_text()), {}, 'a link that did not open is not kept')
        f.write_text(json.dumps({NEW_BAD: day(1)}))
        self.assertEqual(self.run_main('--base-rev', self.rev, '--seen', str(f))[0], 0)
        self.assertEqual(json.loads(f.read_text()), {NEW_BAD: day(1)}, 'the day it last opened stays')
        f.write_text(json.dumps({NEW_BAD: day(C.SEEN_DAYS + 1)}))
        self.assertEqual(self.run_main('--base-rev', self.rev, '--seen', str(f))[0], 1, 'and it is no excuse for ever')

    def answers(self, given, *args):
        """main() with these answers for every link: (exit status, what it printed)."""
        out = io.StringIO()
        with mock.patch.object(C, 'DATA', self.repo / 'data'), mock.patch.object(C, 'allowlist', dict), mock.patch.object(C, 'view_only', set), \
                mock.patch.object(C, 'recheck_timeouts', lambda r: []), mock.patch.object(sys, 'argv', ['check_links.py', *args]), \
                mock.patch.object(C, 'fetch', given), contextlib.redirect_stdout(out), self.assertRaises(SystemExit) as end:
            C.main()
        return end.exception.code, out.getvalue()

    def test_nothing_outside_can_be_read_and_the_release_goes_on(self):  # P376
        for a in (TIMEOUT, (0, 'URLError: <urlopen error [Errno 111] Connection refused>'), (503, ''), (403, 'Forbidden')):
            for args in ((), ('--base-rev', self.rev)):
                code, said = self.answers(lambda u: a, *args)
                self.assertEqual((code, 'BROKEN' in said, f'NOT JUDGED, source (warning, never fails the run)' in said), (0, False, True), (a, args))
        self.assertEqual(self.answers(lambda u: (429, ''))[0], 0)

    def test_what_is_sure_still_fails_and_is_told_apart(self):  # P376
        for a in ((404, ''), (410, ''), (400, ''), (0, 'URLError: <urlopen error [SSL: CERTIFICATE_VERIFY_FAILED] certificate verify failed>'),
                  (0, 'URLError: <urlopen error [Errno -2] Name or service not known>')):  # new.example is a host the base does not have: a slip in the name
            code, said = self.answers(lambda u: a, '--base-rev', self.rev)
            self.assertEqual((code, 'BROKEN' in said, 'NOT JUDGED' in said), (1, True, False), a)
        dns = (0, 'URLError: <urlopen error [Errno -2] Name or service not known>')
        self.assertEqual(self.answers(lambda u: dns)[0], 0, 'a host the data has long linked to: the network, not the link')

    def test_a_source_silent_for_two_days_enters_the_patrol_issue(self):  # P376: not judged is not forgotten
        import time
        f, r = self.repo / 'state.json', self.repo / 'r.md'
        given = lambda u: OK if u != NEW_BAD else TIMEOUT
        self.assertEqual(self.answers(given, '--state', str(f), '--report', str(r))[0], 0)
        doc = json.loads(f.read_text())
        self.assertEqual(list(doc['view_soft']), [NEW_BAD])
        doc['view_soft'][NEW_BAD] = time.strftime('%Y-%m-%d', time.gmtime(time.time() - 86400))
        f.write_text(json.dumps(doc))
        self.assertEqual(self.answers(given, '--state', str(f), '--report', str(r))[0], 1)
        self.assertIn(f'| {NEW_BAD} |', r.read_text())

    def test_main_warns(self):
        self.assertEqual(self.run_main('--warn')[0], 0)

    def test_an_unknown_commit_is_not_guessed(self):
        self.assertIsNone(C.base_links('0' * 40))

    def test_a_data_file_the_base_does_not_have_has_no_links(self):
        self.assertEqual(C.collect(lambda name: None), {})


class Wiring(unittest.TestCase):
    def test_main_passes_the_base_and_the_workflow_gives_it_only_on_pull_requests(self):
        src = (ROOT / 'scripts/check_links.py').read_text(encoding='utf-8')
        self.assertIn('base_links(args.base_rev)', src)
        wf = (ROOT / '.github/workflows/data-checks.yml').read_text(encoding='utf-8')
        self.assertIn('--base-rev "$BASE_SHA"', wf)
        self.assertIn("github.event_name == 'pull_request'", wf)
        self.assertIn('check_links.py --warn', wf)
        self.assertNotIn('--warn', (ROOT / '.github/workflows/patrol.yml').read_text(encoding='utf-8'), 'the patrol fails, and so opens the issue')
        self.assertNotIn('--base-rev', (ROOT / '.github/workflows/patrol.yml').read_text(encoding='utf-8'))


if __name__ == '__main__':
    sys.exit(unittest.main(verbosity=2))
