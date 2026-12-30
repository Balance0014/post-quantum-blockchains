"""The daily count of addresses in use keeps the last number when a source fails, and holds back a number that cannot be right.

  python3 -B tests/test_usage.py
"""
import contextlib
import datetime
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent / 'scripts'), str(HERE)]
import usage as U  # noqa: E402

TODAY = U.NOW().strftime('%Y-%m-%d')
AGO = lambda n: (U.NOW().date() - datetime.timedelta(days=n)).isoformat()
W = {'en': 'x', 'zh': 'x'}


def run(reader, before=None):
    """One chain, one run: (its entry, the report for a person)."""
    with tempfile.TemporaryDirectory() as d:
        out, rep = Path(d) / 'usage.json', Path(d) / 'report.md'
        if before:
            out.write_text(json.dumps({'chains': {'a': before}}))
        with mock.patch.object(U, 'C', {'a': ('native', reader, 'https://example.org/', W, W, 'one')}), \
                mock.patch.object(sys, 'argv', ['usage.py', '--out', str(out), '--report', str(rep)]), contextlib.redirect_stdout(io.StringIO()):
            U.main()
        c = json.loads(out.read_text())['chains']['a'] if out.exists() else None
        return c, rep.read_text() if rep.exists() else ''


def old(n=1000, days=1):
    return {'kind': 'native', 'count': n, 'as_of': AGO(days), 'history': [[AGO(days), n]]}


def fail():
    raise OSError('timed out')


class Daily(unittest.TestCase):
    def test_a_new_day_is_added_and_the_old_one_stays(self):
        c, r = run(lambda: {'n': 1010, 'height': 5}, old())
        self.assertEqual((c['count'], c['as_of'], c['history'], r), (1010, TODAY, [[AGO(1), 1000], [TODAY, 1010]], ''))

    def test_a_second_run_on_the_same_day_replaces_that_day_only(self):
        c, _ = run(lambda: {'n': 1010, 'height': 5}, {**old(), 'as_of': TODAY, 'history': [[AGO(1), 990], [TODAY, 1000]]})
        self.assertEqual(c['history'], [[AGO(1), 990], [TODAY, 1010]])

    def test_a_failed_source_keeps_the_number_and_its_day(self):
        c, r = run(fail, old())
        self.assertEqual((c['count'], c['as_of'], r), (1000, AGO(1), ''))

    def test_two_silent_days_ask_for_a_person(self):
        c, r = run(fail, old(days=2))
        self.assertEqual(c['count'], 1000)
        self.assertIn('a: OSError', r)

    def test_zero_is_never_published(self):
        for n in (0, None, -1, '12'):
            c, r = run(lambda n=n: {'n': n, 'height': 5}, old())
            self.assertEqual((c['count'], bool(r)), (1000, True))

    def test_a_jump_by_more_than_half_waits_for_a_person(self):
        for n in (400, 1600):
            c, r = run(lambda n=n: {'n': n, 'height': 5}, old())
            self.assertEqual((c['count'], bool(r)), (1000, True))
        self.assertEqual(run(lambda: {'n': 14, 'height': 5}, old(9))[0]['count'], 14)  # a handful of addresses may well double

    def test_two_sources_that_disagree_are_not_published(self):
        c, r = run(lambda: {'n': 1010, 'height': 5, 'second': ('https://example.net/', 1100)}, old())
        self.assertEqual(c['count'], 1000)
        self.assertIn('example.net', r)
        c, _ = run(lambda: {'n': 1010, 'height': 5, 'second': ('https://example.net/', 1012)}, old())
        self.assertEqual(c['second'], {'source': 'https://example.net/', 'count': 1012})

    def test_a_first_run_that_fails_shows_no_number(self):
        c, _ = run(fail)
        self.assertIsNone(c['count'])


class Published(unittest.TestCase):
    def test_every_published_number_can_be_followed_back(self):
        f = HERE.parent / 'data' / 'usage.json'
        if not f.exists():
            f = HERE / 'usage.json'
        for i, c in json.loads(f.read_text(encoding='utf-8'))['chains'].items():
            if c['count'] is None:
                continue
            self.assertIn(c['kind'], ('native', 'optin'), i)
            self.assertTrue(c['source'].startswith('https://') and c['what']['en'] and c['what']['zh'] and c['how']['en'] and c['how']['zh'], i)
            self.assertIn(c['check'], U.CHECK, i)
            self.assertEqual(c['check'] == 'two', 'second' in c or i == 'algorand', i)
            self.assertEqual(c['history'][-1], [c['as_of'], c['count']], i)
            days = [h[0] for h in c['history']]
            self.assertEqual(days, sorted(set(days)), i)


if __name__ == '__main__':
    unittest.main()
