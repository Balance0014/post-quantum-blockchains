#!/usr/bin/env python3
"""The changes pages, built from fixture issues: a corrections issue and a patrol issue written the same day, and an older
patrol issue. /changes/ stays "Updates" whatever the newest issue is (12-03) and lists every issue; each issue
has its own page, the same-day patrol one at /changes/YYYY-MM-DD-patrol/ so it never takes the corrections issue's
address. A patrol issue's page lists its changes and, under "New on X", every checked X post dated inside its range and
none older; the feed, the sitemap and the lists link each issue page. Runs without network:

  python3 -B tests/test_changes_page.py
"""
import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def shown(h):
    """The page as drawn (from #app to the next script), without its data."""
    a = h.find('id="app"')
    return h[a:h.find('<script', a)]


class ChangesPage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        chains = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
        sys.path.insert(0, str(ROOT / 'scripts'))
        import listing as _l
        chains = [c for c in chains if _l.is_listed(c)]  # a chain on the watchlist is in no list or count
        posts = sorted(((c['id'], t) for c in chains for t in c.get('x_talk') or []), key=lambda p: p[1]['date'])
        assert len(posts) >= 3, 'needs at least three X posts in the data'
        # the range starts at the third-newest post's date, so some posts fall inside it and the rest outside
        since = posts[-3][1]['date']
        cls.inside = [t['url'] for _, t in posts if t['date'] >= since]
        cls.date = {t['url']: t['date'] for _, t in posts}
        cls.outside = [t['url'] for _, t in posts if t['date'] < since]
        cid = posts[-1][0]
        cls.tmp = tempfile.TemporaryDirectory()
        tmp = Path(cls.tmp.name)
        (tmp / 'changes').mkdir()
        issue = {'date': '2099-01-01', 'range': {'from': since, 'to': '2099-01-01'}, 'source': 'test', 'items': [
            {'date': since, 'chain': cid, 'type': 'code', 'stage': None, 'en': 'Fixture change for the test.',
             'zh': '测试用的变化。', 'url': 'https://github.com/Balance0014/post-quantum-blockchains'}]}
        (tmp / 'changes/2099-01-01-patrol.json').write_text(json.dumps(issue, ensure_ascii=False), encoding='utf-8')
        corr = {'date': '2099-01-01', 'kind': 'corrections', 'title': {'en': 'Fixture corrections', 'zh': '测试用的更正'},
                'chains': [{'chain': cid, 'short': {'en': 'one fixture fix', 'zh': '一处测试更正'},
                            'items': [{'field': 'timeline', 'en': 'Fixture correction row.', 'zh': '测试用的更正行。'}]}]}
        (tmp / 'changes/2099-01-01.json').write_text(json.dumps(corr, ensure_ascii=False), encoding='utf-8')
        old = {'date': '2000-01-08', 'range': {'from': '2000-01-01', 'to': '2000-01-07'}, 'source': 'test', 'items': [
            {'date': '2000-01-03', 'chain': cid, 'type': 'code', 'stage': None, 'en': 'Older fixture change.',
             'zh': '更早的测试变化。', 'url': 'https://github.com/Balance0014/post-quantum-blockchains'}]}
        (tmp / 'changes/2000-01-08.json').write_text(json.dumps(old, ensure_ascii=False), encoding='utf-8')
        subprocess.run([sys.executable, '-B', str(ROOT / 'scripts/build_site.py'), '--out', str(tmp / 'site'),
                        '--changes', str(tmp / 'changes')], check=True, cwd=ROOT, stdout=subprocess.DEVNULL)
        site = tmp / 'site'
        cls.html = {l: (site / p / 'changes/index.html').read_text(encoding='utf-8') for l, p in (('en', ''), ('zh', 'zh'))}
        cls.issue = {(l, d): (site / p / 'changes' / d / 'index.html').read_text(encoding='utf-8')
                     for l, p in (('en', ''), ('zh', 'zh')) for d in ('2099-01-01-patrol', '2099-01-01', '2000-01-08')}
        cls.feed = {l: (site / p / 'changes/feed.xml').read_text(encoding='utf-8') for l, p in (('en', ''), ('zh', 'zh'))}
        cls.sitemap = (site / 'sitemap.xml').read_text(encoding='utf-8')

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def x_section(self, lang):
        m = re.search(r'<section class="xtalk xnew".*?</section>', self.issue[lang, '2099-01-01-patrol'], re.S)
        self.assertIsNotNone(m, f'{lang}: the changes page has a "New on X" section')
        return m.group(0)

    def test_index_stays_latest_milestones_and_lists_every_issue(self):
        for lang, h1 in (('en', 'Updates'), ('zh', '动态')):
            self.assertRegex(self.html[lang], rf'<h1>{h1}</h1>', f'{lang}: /changes/ is still the milestones page after a patrol issue')
            self.assertIn('id="stream"', self.html[lang])
            self.assertNotIn('Fixture change for the test.', shown(self.html[lang]), f'{lang}: the patrol issue is not shown in place of the milestones')
            for d in ('2099-01-01-patrol', '2099-01-01', '2000-01-08'):
                self.assertRegex(self.html[lang], rf'href="[^"]*changes/{d}/"', f'{lang}: the list links {d}')

    def test_lists_the_change(self):
        self.assertIn('Fixture change for the test.', self.issue['en', '2099-01-01-patrol'])
        self.assertIn('测试用的变化。', self.issue['zh', '2099-01-01-patrol'])

    def test_same_day_issues_keep_their_own_pages(self):
        self.assertIn('Fixture correction row.', self.issue['en', '2099-01-01'])
        self.assertIn('测试用的更正行。', self.issue['zh', '2099-01-01'])
        self.assertNotIn('Fixture change for the test.', shown(self.issue['en', '2099-01-01']))
        self.assertNotIn('Fixture correction row.', shown(self.issue['en', '2099-01-01-patrol']))

    def test_x_posts_in_range_and_only_those(self):
        for lang in ('en', 'zh'):
            sec = self.x_section(lang)
            for u in self.inside:
                self.assertIn(u, sec, f'{lang}: post inside the range is listed')
            for u in self.outside:
                self.assertNotIn(u, sec, f'{lang}: post older than the range is left out')

    def test_x_posts_newest_first_and_linked_to_their_chain(self):
        sec = self.x_section('en')
        order = sorted(self.inside, key=sec.find)
        self.assertEqual([self.date[u] for u in order], sorted((self.date[u] for u in order), reverse=True))
        self.assertGreaterEqual(sec.count('/chains/'), len(self.inside))


    def test_each_issue_has_its_own_page(self):
        self.assertIn('Older fixture change.', self.issue['en', '2000-01-08'])
        self.assertIn('更早的测试变化。', self.issue['zh', '2000-01-08'])
        self.assertNotIn('Fixture change for the test.', shown(self.issue['en', '2000-01-08']), 'an older issue does not show newer changes')
        for lang in ('en', 'zh'):
            self.assertRegex(self.issue[lang, '2099-01-01'], r'href="[^"]*changes/2000-01-08/"', f'{lang}: "Earlier issues" links to the issue page')
        for d in ('2099-01-01-patrol', '2099-01-01', '2000-01-08'):
            self.assertIn(f'changes/{d}/</loc>', self.sitemap)

    def test_an_issue_page_carries_no_other_issue(self):
        """0.7.41: each issue's page held every earlier issue in full, so a release added the whole history to the site again."""
        texts = {'2099-01-01-patrol': ('Fixture change for the test.', '测试用的变化。'), '2099-01-01': ('Fixture correction row.', '测试用的更正行。'),
                 '2000-01-08': ('Older fixture change.', '更早的测试变化。')}
        for (lang, day), h in self.issue.items():
            for d, words in texts.items():
                for w in words if d != day else ():
                    self.assertNotIn(w, h, f'{lang}: the page of {day} carries the text of {d}')
        for lang, rows in (('en', ('Fixture corrections · 1 change', '· 1 change logged, no stage changes.')),
                           ('zh', ('测试用的更正 · 改动 1 处', '· 本期记录 1 条变化，没有链调整阶段。'))):  # the rows of the earlier issues still say what each holds
            table = re.search(r'<table class="cr-t iss-t">.*?</table>', self.issue[lang, '2099-01-01-patrol'], re.S).group(0)
            words = re.sub(r'<[^>]+>', '', table).replace('\xa0', ' ')
            for row in rows:
                self.assertIn(row, words)

    def test_feed_links_each_issue_page(self):
        for lang in ('en', 'zh'):
            links = re.findall(r'<item>.*?<link>([^<]+)</link>', self.feed[lang])
            self.assertEqual([l.split('changes/')[1] for l in links], ['2099-01-01-patrol/', '2099-01-01/', '2000-01-08/'])


if __name__ == '__main__':
    unittest.main(verbosity=2)
