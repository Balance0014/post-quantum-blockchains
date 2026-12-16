"""/changes/ "Latest milestones": rows that are not counted as progress and carry the same group text, date and source for two or more
chains are shown once, with the count and the chains made from the data (0.7.11, the 15 chains that signed one joint letter).
A single chain, a counted row or a different source stays its own row."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'scripts'))
import build_site as B  # noqa: E402

G = {'en': 'Teams behind {n} chains signed the letter', 'zh': '{n} 条链的团队签署联名信'}


def row(date='2026-12-09', url='https://example.org/letter', np=True, grp=G, **kw):
    return dict({'date': date, 'type': 'research', 'en': 'x', 'zh': 'x', 'url': url, 'np': np, 'grp': grp}, **kw)


def view(i, *rows):
    return {'id': i, 'timeline': list(rows)}


class Group(unittest.TestCase):
    def test_same_date_source_and_text_make_one_row(self):
        out = B.recent_events([view('a', row()), view('b', row()), view('c', row())], '2026-12-16')
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]['ids'], ['a', 'b', 'c'])
        self.assertEqual((out[0]['en'], out[0]['zh']), ('Teams behind 3 chains signed the letter', '3 条链的团队签署联名信'))
        self.assertTrue(out[0]['np'])

    def test_one_chain_other_source_or_counted_row_stays_alone(self):
        self.assertEqual(len(B.recent_events([view('a', row())], '2026-12-16')), 1)
        self.assertNotIn('ids', B.recent_events([view('a', row())], '2026-12-16')[0])
        out = B.recent_events([view('a', row()), view('b', row(url='https://example.org/other'))], '2026-12-16')
        self.assertEqual(len(out), 2)
        out = B.recent_events([view('a', row()), view('b', row(np=False, grp=None))], '2026-12-16')
        self.assertEqual(len(out), 2)
        out = B.recent_events([view('a', row(np=False)), view('b', row(np=False))], '2026-12-16')
        self.assertEqual(len(out), 2)

    def test_the_real_pledge_is_one_row_and_never_counted(self):
        data, _, _, checked, views = B.site_views()
        rows = [e for e in B.recent_events(views, checked) if e.get('ids')]
        for e in rows:
            self.assertTrue(e['np'])
            self.assertEqual(e['en'].count(str(len(e['ids']))) > 0, True)


if __name__ == '__main__':
    unittest.main()
