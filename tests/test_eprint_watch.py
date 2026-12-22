"""scripts/eprint_watch.py (patrol, 12-18): papers in the IACR ePrint feed that name a tracked scheme. Offline: the feed is a fixture."""
import json
import sys
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import eprint_watch as E  # noqa: E402


def item(n, title, desc, date):
    return (f'<item><title>{title}</title><link>https://eprint.iacr.org/2026/{n}</link><description><![CDATA[{desc}]]></description>'
            f'<guid isPermaLink="true">https://eprint.iacr.org/2026/{n}</guid><pubDate>{date}</pubDate></item>')


FEED = ('<?xml version="1.0"?><rss version="2.0"><channel>'
        + item(1, 'A key recovery attack on MAYO', 'We break the MAYO one parameter set.', 'Fri, 11 Dec 2026 10:00:00 +0000')
        + item(2, 'Faster ML-DSA signing', 'Dilithium on ARM.', 'Thu, 17 Dec 2026 10:00:00 +0000')
        + item(3, 'Group signatures', 'Non-frameability and forgery in auctions.', 'Thu, 17 Dec 2026 11:00:00 +0000')
        + item(4, 'An old SPHINCS+ paper', 'hash-based', 'Mon, 01 Jun 2026 11:00:00 +0000')
        + '</channel></rss>')
NOW = datetime(2026, 12, 18, 5, 0)


class Find(unittest.TestCase):
    def test_new_papers_naming_a_scheme_only(self):
        found = E.find(E.parse(FEED), datetime(2026, 12, 14), {})
        self.assertEqual([p['url'][-1] for p, _, _ in found], ['2'])  # 1 is older than the window, 3 names no scheme, 4 is old
        self.assertEqual(found[0][1], ['Dilithium', 'ML-DSA'])
        found = E.find(E.parse(FEED), datetime(2026, 12, 10), {})
        self.assertEqual([p['url'][-1] for p, _, _ in found], ['2', '1'])
        self.assertIn('key recovery', found[1][2])

    def test_a_listed_paper_is_not_listed_again(self):
        self.assertEqual(E.find(E.parse(FEED), datetime(2026, 12, 14), {'https://eprint.iacr.org/2026/2': '2026-12-17'}), [])


class Run(unittest.TestCase):
    def go(self, fetch, state=None):
        with tempfile.TemporaryDirectory() as t:
            t = Path(t)
            if state is not None:
                (t / 's.json').write_text(json.dumps(state))
            code = E.main(['--write', '--state', str(t / 's.json'), '--report', str(t / 'r.md')], today=NOW, fetch=fetch)
            rep = (t / 'r.md').read_text() if (t / 'r.md').exists() else None
            return code, rep, json.loads((t / 's.json').read_text()) if (t / 's.json').exists() else None

    def test_exit_codes_state_and_report(self):
        code, rep, st = self.go(lambda: FEED, {'content': {'k': 'v'}})
        self.assertEqual(code, 1)
        self.assertIn('[Faster ML-DSA signing](https://eprint.iacr.org/2026/2)', rep)
        self.assertEqual(st['eprint'], {'https://eprint.iacr.org/2026/2': '2026-12-18'})
        self.assertEqual(st['content'], {'k': 'v'})
        code, rep, _ = self.go(lambda: FEED, st)
        self.assertEqual((code, rep), (0, None))

    def test_an_unreadable_feed_exits_2_and_is_named(self):
        def boom():
            raise RuntimeError('timed out')
        code, rep, _ = self.go(boom)
        self.assertEqual(code, 2)
        self.assertIn('could not be read', rep)


class Workflow(unittest.TestCase):
    def test_the_patrol_runs_it_and_puts_its_report_in_the_issue(self):
        wf = (ROOT / '.github' / 'workflows' / 'patrol.yml').read_text(encoding='utf-8')
        self.assertIn('scripts/eprint_watch.py --write --report "$RUNNER_TEMP/eprint.md"', wf)
        self.assertRegex(wf, r'(?:\[ -s "\$r/eprint\.md" \] && \{[^}]*eprint\.md|for x in [a-z ]*\beprint\b[a-z ]*; do\s+\[ -s "\$r/\$x\.md" \] && \{[^}]*\$x\.md)')  # one line each, or the loop over the report names (12-22)


if __name__ == '__main__':
    unittest.main(verbosity=2)
