#!/usr/bin/env python3
"""/changes/ holds what happened to the chains; what a release corrected in our own data is no page of the site (0.7.45). Built with fixture
records: their text is nowhere on the site, their old addresses lead to /changes/ and stand in no sitemap, and the feed carries the stream.
Runs without network:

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
DAYS = ('2099-01-01-patrol', '2099-01-01')


class ChangesPage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        tmp = Path(cls.tmp.name)
        (tmp / 'changes').mkdir()
        repo = 'https://github.com/Balance0014/post-quantum-blockchains'
        docs = {'2099-01-01-patrol': {'date': '2099-01-01', 'range': {'from': '2098-12-30', 'to': '2099-01-01'}, 'source': 'test', 'items': [
                    {'date': '2098-12-30', 'chain': 'bitcoin', 'type': 'code', 'stage': None, 'en': 'Fixture change.', 'zh': '测试用的变化。', 'url': repo}]},
                '2099-01-01': {'date': '2099-01-01', 'kind': 'corrections', 'title': {'en': 'Fixture corrections', 'zh': '测试用的更正'}, 'chains': [
                    {'chain': 'bitcoin', 'short': {'en': 'one fixture fix', 'zh': '一处测试更正'},
                     'items': [{'field': 'timeline', 'en': 'Fixture correction row.', 'zh': '测试用的更正行。'}]}]}}
        for k, d in docs.items():
            (tmp / f'changes/{k}.json').write_text(json.dumps(d, ensure_ascii=False), encoding='utf-8')
        subprocess.run([sys.executable, '-B', str(ROOT / 'scripts/build_site.py'), '--out', str(tmp / 'site'),
                        '--changes', str(tmp / 'changes')], check=True, cwd=ROOT, stdout=subprocess.DEVNULL)
        cls.site = tmp / 'site'

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def read(self, rel):
        return (self.site / rel).read_text(encoding='utf-8')

    def test_no_record_is_on_the_site(self):
        for rel in ('changes/index.html', 'zh/changes/index.html', 'chains/bitcoin/index.html', 'zh/chains/bitcoin/index.html', 'changes/feed.xml', 'zh/changes/feed.xml'):
            h = self.read(rel)
            for words in ('ixture', '测试用的', '测试更正'):
                self.assertNotIn(words, h, rel)
            self.assertNotRegex(h, r'(?<!data/)changes/\d{4}-\d\d-\d\d', rel)

    def test_old_addresses_lead_to_updates(self):
        for z in ('', 'zh/'):
            for d in DAYS:
                h = self.read(f'{z}changes/{d}/index.html')
                self.assertIn('noindex', h)
                self.assertIn(f'/{z}changes/"', h)
        self.assertNotRegex(self.read('sitemap.xml'), r'changes/\d{4}-\d\d-\d\d')

    def test_the_feed_is_the_stream(self):
        for z in ('', 'zh/'):
            items = re.findall(r'<item>.*?</item>', self.read(f'{z}changes/feed.xml'), re.S)
            self.assertEqual(len(items), 50, z)
            days = [re.search(r'<link>[^<]*/changes/(\d{4}-\d\d)/#u-([^<]+)</link>', i).groups() for i in items]
            self.assertEqual([m for m, _ in days], sorted((m for m, _ in days), reverse=True))
            for m, k in days[:5] + days[-5:]:
                self.assertIn(f'id="u-{k}"', self.read(f'{z}changes/{m}/index.html'), 'the link opens at that entry')


if __name__ == '__main__':
    unittest.main(verbosity=2)
