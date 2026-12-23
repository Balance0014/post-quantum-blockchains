"""scripts/smoke_live.py og_image_problems: a page or preview image that answers 429 is "not checked", not a broken preview
(12-22: a run failed on three change pages whose images answered 429); a real 404 still fails, and too many 429s fail the run.

  python3 -B tests/test_smoke_live_og429.py
"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import smoke_live as S  # noqa: E402

BASE = 'https://site.test/b/'
PAGE = '<meta property="og:image" content="{0}"><meta name="twitter:image" content="{0}">'


def site(n, image_code):
    locs = [f'{BASE}p{i}/' for i in range(n)]
    xml = ''.join(f'<loc>{u}</loc>' for u in locs)

    def get(url, ua=None):
        kind = next((k for k in ('zh/designers/', 'zh/compare/', 'designers/', 'compare/') if url == BASE + k), '')  # an index page links its pages
        return (200, xml) if url.endswith('sitemap.xml') else (200, PAGE.format(url + 'card.png') + (f'<a href="/b/{kind}one/">' if kind else ''))

    def head(url, ua=None):
        return (image_code(url), 'image/png')
    return get, head


class OgImage429(unittest.TestCase):
    def setUp(self):
        self.saved = S.get, S.head, S.OGP.live, S.OGP.judge
        self.pace, S.PAGE_INTERVAL = S.PAGE_INTERVAL, 0
        S.OGP.live = lambda base, seed=None: {'limited': []}
        S.OGP.judge = lambda res: ('cards ok', [])

    def tearDown(self):
        S.get, S.head, S.OGP.live, S.OGP.judge = self.saved
        S.PAGE_INTERVAL = self.pace

    def test_a_few_429s_are_not_problems(self):
        S.get, S.head = site(100, lambda u: 429 if u.startswith(BASE + 'p1/') else 200)
        self.assertEqual(S.og_image_problems(BASE), [])

    def test_a_404_still_fails(self):
        S.get, S.head = site(100, lambda u: 404 if u.startswith(BASE + 'p1/') else 200)
        self.assertEqual(len(S.og_image_problems(BASE)), 2)

    def test_pages_out_of_the_sitemap_are_sampled(self):
        """0.7.30: designer and pair pages, and /view/, left the sitemap and are still shared."""
        for rel in ('designers/one/', 'zh/compare/one/', 'zh/view/'):
            S.get, S.head = site(5, lambda u: 404 if u.startswith(BASE + rel) else 200)
            self.assertEqual(len(S.og_image_problems(BASE)), 2, rel)

    def test_mostly_429_fails_as_unchecked(self):
        S.get, S.head = site(20, lambda u: 429)
        bad = S.og_image_problems(BASE)
        self.assertEqual(len(bad), 1)
        self.assertIn('too few', bad[0])


if __name__ == '__main__':
    unittest.main()
