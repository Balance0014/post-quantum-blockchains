"""scripts/smoke_live.py, the walk of the sitemap's pages (12-23): it keeps a pace, asks for each image once, reads a page the way a browser
does (packed), and says what came back when a page lacks something. Offline: the site is a fake.

  python3 -B tests/test_smoke_live_walk.py
"""
import gzip
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import smoke_live as S  # noqa: E402

BASE = 'https://site.test/b/'
PAGE = '<html><meta property="og:image" content="{0}"><meta name="twitter:image" content="{0}"></html>'


class Answer:
    def __init__(self, raw, encoding=None):
        self.raw, self.headers, self.status = raw, {'Content-Encoding': encoding} if encoding else {}, 200

    def read(self):
        return self.raw

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


class Walk(unittest.TestCase):
    def setUp(self):
        self.saved = S.get, S.head, S.OGP.live, S.OGP.judge, S.OGP.Pacer, S.PAGE_INTERVAL
        S.OGP.live, S.OGP.judge = lambda base, seed=None: {'limited': []}, lambda res: ('cards ok', [])
        self.asked, self.pages = [], {f'{BASE}p{i}/': PAGE.format(f'{BASE}p{i}/card.png') for i in range(30)}
        S.PAGE_INTERVAL = 0
        # 0.7.30: the grouped list and two pages behind each index left the sitemap and are walked too: 30 + 2 + 8 pages, each with its image
        self.index = {}
        for pre in ('', 'zh/'):
            behind = [f'{pre}view/']
            for kind in ('designers', 'compare'):
                behind += [f'{pre}{kind}/one/', f'{pre}{kind}/two/']
                self.index[f'{BASE}{pre}{kind}/'] = ''.join(f'<a href="/b/{pre}{kind}/{s}/">' for s in ('one', 'two'))
            self.behind = {**getattr(self, 'behind', {}), **{BASE + u: PAGE.format(BASE + u + 'card.png') for u in behind}}

        def get(url, ua=None):
            if url.endswith('sitemap.xml'):
                return 200, ''.join(f'<loc>{u}</loc>' for u in self.pages)
            if url in self.index:
                return 200, self.index[url]
            self.asked.append(url)
            return 200, {**self.pages, **self.behind}[url]

        def head(url, ua=None):
            self.asked.append(url)
            return 200, 'image/png'
        S.get, S.head = get, head

    def tearDown(self):
        S.get, S.head, S.OGP.live, S.OGP.judge, S.OGP.Pacer, S.PAGE_INTERVAL = self.saved

    def test_each_page_and_each_image_is_asked_once(self):
        self.assertEqual(S.og_image_problems(BASE), [])
        self.assertEqual(len(self.asked), 80)
        self.assertEqual(len(set(self.asked)), 80)

    def test_every_request_waits_its_turn(self):
        made = []

        class Pacer:
            def __init__(self, interval):
                self.interval, self.waits = interval, 0
                made.append(self)

            def wait(self):
                self.waits += 1
        S.OGP.Pacer, S.PAGE_INTERVAL = Pacer, 0.1
        S.og_image_problems(BASE)
        self.assertEqual([(p.interval, p.waits) for p in made], [(0.1, 80)])

    def test_a_page_without_its_image_fails_and_says_what_came_back(self):
        self.pages[BASE + 'p3/'] = '<html><title>Unicorn!</title>'
        bad = S.og_image_problems(BASE)
        self.assertEqual(len(bad), 2)
        self.assertIn('names no og:image', bad[0])
        self.assertIn('held 29 characters, with no end of page', bad[0])
        self.assertIn('Unicorn!', bad[0])

    def test_a_packed_page_is_unpacked_and_a_cut_one_is_no_answer(self):
        page = PAGE.format('x').encode()
        self.assertEqual(S.text_of(Answer(page)), page.decode())
        self.assertEqual(S.text_of(Answer(gzip.compress(page), 'gzip')), page.decode())
        with self.assertRaises(EOFError):
            S.text_of(Answer(gzip.compress(page)[:-12], 'gzip'))


if __name__ == '__main__':
    unittest.main()
