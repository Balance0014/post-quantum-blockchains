"""/topics/ (0.7.55): the pages that answer one question stand in one table, not in the menu.

The menu keeps the same number of entries whatever pages are added; a page with `topic` has a row on /topics/ and a link back to it, and is
never an entry of its own. The words of every menu entry and footer link share a word with the heading of the page they open."""
import re
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))

import built  # tests/built.py: the one built site
from test_menu_titles import ROOT_PATH, menu, text

import build_site as B

ENTRIES = 15  # of the menu, on every page and in both languages; one more needs a reason, and usually a row on /topics/ instead
# a link whose words share none with its heading on purpose
OTHER = {}


class Topics(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.site = built.site()
        cls.maxDiff = None
        cls.pages = {p.parent.name for p in cls.site.glob('*/index.html') if '<div class="crumb"><a href="' + ROOT_PATH + 'topics/"' in p.read_text(encoding='utf-8')}

    def read(self, rel):
        return (self.site / rel / 'index.html').read_text(encoding='utf-8')

    def test_the_menu_does_not_grow(self):
        for pre in ('', 'zh/'):
            got = list(menu(self.read(pre)))
            self.assertEqual(len(got), ENTRIES, f'{pre or "en"}: {got}')

    def test_every_answer_page_is_a_row_and_not_an_entry(self):
        self.assertEqual(self.pages, set(B.ANSWER_SLUGS))
        for pre in ('', 'zh/'):
            entries, h = {p.strip('/') for p, _ in menu(self.read(pre))}, self.read(pre + 'topics')
            rows = re.findall(r'<th role="rowheader" scope="row"><a href="' + ROOT_PATH + re.escape(pre) + r'([a-z0-9-]+)/"', h)
            self.assertEqual(sorted(rows), sorted(self.pages), pre)
            self.assertFalse(self.pages & entries)
            foot = h[h.index('id="foot"'):]
            for slug in self.pages:
                self.assertIn(f'{pre}{slug}/"', foot, f'the footer keeps /{slug}/')
                self.assertIn(f'<div class="crumb"><a href="{ROOT_PATH}{pre}topics/">', self.read(pre + slug))

    def test_a_link_and_its_page_share_a_word(self):
        """What the footer calls a page is what the page calls itself: at least one content word (two Chinese characters) in common."""
        stop = set('the a an of and to in on is what who how for with this that are by which'.split())
        en = lambda t: {re.sub(r'(?:s|es)$', '', w) for w in re.findall(r'[a-z0-9-]{2,}', t.lower().replace('’', "'"))} - stop
        zh = lambda t: {t[i:i + 2] for i in range(len(t) - 1) if re.fullmatch(r'[\u4e00-\u9fff]{2}', t[i:i + 2])} | {w.lower() for w in re.findall(r'[A-Za-z0-9-]{2,}', t)}
        bad = []
        for pre, words in (('', en), ('zh/', zh)):
            h = self.read(pre)
            links = re.findall(r'<a [^>]*?href="' + ROOT_PATH + re.escape(pre) + r'([a-z0-9/-]*/)(?:\?[^"#]*)?"[^>]*>(.*?)</a>', h[h.index('id="foot"'):], re.S)
            for page, says in {*[(p, text(t)) for p, t in links], *menu(h)}:
                f = self.site / pre / page / 'index.html'
                if not page or (pre + page) in OTHER or not f.is_file():
                    continue
                h1 = text(re.search(r'<h1[^>]*>(.*?)</h1>', f.read_text(encoding='utf-8'), re.S)[1])
                if not words(says) & words(h1):
                    bad.append(f'{pre}{page}: "{says}" opens "{h1}"')
        self.assertFalse(bad, '\n'.join(sorted(bad)))


if __name__ == '__main__':
    unittest.main()
