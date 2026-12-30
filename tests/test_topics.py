"""/topics/ (0.7.56): the pages that answer one question stand on one page, as cards with a cover (0.7.60), not in the menu.

The menu keeps the same number of entries whatever pages are added; a page with `topic` has a card on /topics/ and a link back to it, and is
never an entry of its own. The words of every menu entry and footer link share a word with the heading of the page they open."""
import json
import re
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))

import built  # tests/built.py: the one built site
from test_menu_titles import ROOT_PATH, menu, text

import build_site as B
import covers

ENTRIES = 13  # of the menu, on every page and in both languages; one more needs a reason, and usually a row on /topics/ instead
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

    def test_a_share_on_a_cover_says_of_what(self):
        for pre, says in (('', 'of bitcoin:'), ('zh/', '的比特币')):
            for page in ('topics', 'quantum-threat'):
                svg = next(s for s in re.findall(r'<svg class="tp-cv".*?</svg>', self.read(pre + page), re.S) if re.search(r'>[\d.]+%<', s))
                self.assertIn(says, svg, pre + page)

    def test_a_topic_takes_about_the_same_time_in_both_languages(self):
        # 0.7.60: Chinese pages counted only Chinese characters, and one article took 4 minutes in English and 1 in Chinese
        far = []
        for slug in sorted(self.pages):
            en, zh = (int(re.search(r'class="art-m">[^<\d]*(\d+)', self.read(pre + slug))[1]) for pre in ('', 'zh/'))
            if abs(en - zh) > 1:
                far.append(f'{slug}: {en} in English, {zh} in Chinese')
        self.assertTrue(self.pages)
        self.assertFalse(far, '\n'.join(far))

    def test_every_answer_page_is_a_row_and_not_an_entry(self):
        self.assertEqual(self.pages, set(B.ANSWER_SLUGS))
        for pre in ('', 'zh/'):
            entries, h = {p.strip('/') for p, _ in menu(self.read(pre))}, self.read(pre + 'topics')
            rows = re.findall(r'<a class="tpc-a" href="' + ROOT_PATH + re.escape(pre) + r'([a-z0-9-]+)/">', h)
            self.assertEqual(rows, list(covers.COVERS), pre)
            self.assertEqual(set(rows), self.pages, pre)
            self.assertFalse(self.pages & entries)
            foot = h[h.index('id="foot"'):]
            for slug in self.pages:
                self.assertIn(f'{pre}{slug}/"', foot, f'the footer keeps /{slug}/')
                self.assertIn(f'<div class="crumb"><a href="{ROOT_PATH}{pre}topics/">', self.read(pre + slug))

    def test_every_topic_has_a_cover(self):
        """The same drawing on its card and at the head of its page; in the site's own colours, so it follows day and night; a topic without one stops the build."""
        cv = lambda h: re.findall(r'<svg class="tp-cv".*?</svg>', h, re.S)
        for pre in ('', 'zh/'):
            cards = cv(self.read(pre + 'topics'))
            self.assertEqual(len(cards), len(self.pages))
            for slug, card in zip(covers.COVERS, cards):
                self.assertEqual(cv(self.read(pre + slug)), [card], f'{pre}{slug}')
                self.assertFalse(re.findall(r'(?:fill|stroke|stop-color)="#(?!fff")[0-9a-f]+"', card), f'{pre}{slug}: a colour that stays the same at night')
                self.assertNotIn('%BASE%', card)
        with self.assertRaises(SystemExit):
            covers.cover({'slug': 'a-new-topic'}, [])

    def test_the_numbers_on_the_covers_are_the_data_s(self):
        load = lambda f: json.loads((B.ROOT / 'data' / f).read_text(encoding='utf-8'))
        h = self.read('topics')
        cards = dict(zip(covers.COVERS, re.findall(r'<svg class="tp-cv".*?</svg>', h, re.S)))
        chains = load('chains.json')
        chains = chains['chains'] if isinstance(chains, dict) else chains
        self.assertEqual(cards['quantum-resistant-blockchains'].count('fill="#fff" stroke'), sum(1 for c in chains if c['stage'] >= 4 and not B.LST.is_watch(c)), 'the chains on the list, as on the page: those pending listing are not')
        share = re.search(r'\(([\d.]+)%', next(c for c in chains if c['id'] == 'bitcoin')['exposure']['figure'])[1]
        self.assertIn(f'>{share}%<', cards['quantum-threat'])
        self.assertEqual(re.search(r'<g fill="var\(--accent\)">(.*?)</g>', cards['quantum-threat'])[1].count('<circle'), round(float(share) * 2))
        size = {p['name']: p['public_key_bytes'] + p['signature_bytes'] for p in load('signature-sizes.json')['parameters']}
        for n in ('Ed25519', 'ML-DSA-44'):
            self.assertRegex(cards['ml-dsa'], re.escape(n) + r'</text><text[^>]*>' + f'{size[n]:,} bytes<')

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
