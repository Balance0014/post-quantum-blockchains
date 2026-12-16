"""check_links on a pull request (--base-rev): a link the pull request adds or changes must open, a link that is already in the data of
the base commit and is broken there is only a warning, and a run without a base (main, the weekly patrol) fails on every broken link
(12-14: the daily X-count pull requests touched no link and went red for Mercatura-Core/Mercatura-Core (404) and a sslip.io server
(TLS timeout) that had broken on main). Offline: answers are given, no request is made; the base commit is a throwaway git repository.

  python3 -B tests/test_check_links_base.py
"""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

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
    def sort(self, results, on_base, allowed=None):
        return C.classify(results, where(results), allowed or {}, on_base)

    def test_a_link_already_broken_on_the_base_only_warns(self):
        broken, inherited, _, _ = self.sort({OLD_404: NOT_FOUND, OLD_TLS: TIMEOUT, GOOD: OK}, {OLD_404, OLD_TLS, GOOD})
        self.assertEqual(broken, [])
        self.assertEqual(sorted(r[0] for r in inherited), sorted([OLD_404, OLD_TLS]))

    def test_a_pull_request_that_adds_a_broken_link_still_fails(self):
        broken, inherited, _, _ = self.sort({OLD_404: NOT_FOUND, NEW_BAD: NOT_FOUND, GOOD: OK}, {OLD_404, GOOD})
        self.assertEqual([r[0] for r in broken], [NEW_BAD])
        self.assertEqual([r[0] for r in inherited], [OLD_404])

    def test_a_link_the_pull_request_changed_is_judged(self):  # the old address is gone from the data, the new one is not on the base
        broken, inherited, _, _ = self.sort({NEW_BAD: TIMEOUT}, {OLD_404})
        self.assertEqual([r[0] for r in broken], [NEW_BAD])
        self.assertEqual(inherited, [])

    def test_without_a_base_every_broken_link_fails(self):  # main and the weekly patrol
        broken, inherited, _, _ = self.sort({OLD_404: NOT_FOUND, OLD_TLS: TIMEOUT, GOOD: OK}, None)
        self.assertEqual(sorted(r[0] for r in broken), sorted([OLD_404, OLD_TLS]))
        self.assertEqual(inherited, [])

    def test_the_allowlist_and_rate_limits_work_as_before(self):
        broken, inherited, excused, limited = self.sort({'https://blocked.example/x': (403, 'Forbidden'), 'https://slow.example/': (429, ''), NEW_BAD: NOT_FOUND},
                                                        {'https://blocked.example/x'}, {'blocked.example': 'refuses robots'})
        self.assertEqual([r[0] for r in excused], ['https://blocked.example/x'])
        self.assertEqual([u for u, _ in limited], ['https://slow.example/'])
        self.assertEqual([r[0] for r in broken], [NEW_BAD])
        self.assertEqual(inherited, [])

    def test_open_links_are_never_listed(self):
        self.assertEqual(self.sort({GOOD: OK, 'https://p.example/': (405, ''), 'https://r.example/': (301, '')}, set()), ([], [], [], []))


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

    def test_end_to_end_a_new_broken_link_fails_and_an_old_one_warns(self):
        links = {OLD_404: 'sources.json.a[0]', GOOD: 'sources.json.a[1]', NEW_BAD: 'sources.json.a[2]'}
        broken, inherited, _, _ = C.classify({OLD_404: NOT_FOUND, GOOD: OK, NEW_BAD: NOT_FOUND}, links, {}, C.base_links(self.rev))
        self.assertEqual([r[0] for r in broken], [NEW_BAD])
        self.assertEqual([r[0] for r in inherited], [OLD_404])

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
        self.assertNotIn('--base-rev', (ROOT / '.github/workflows/patrol.yml').read_text(encoding='utf-8'))


if __name__ == '__main__':
    sys.exit(unittest.main(verbosity=2))
