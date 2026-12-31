#!/usr/bin/env python3
"""Change one chain's listing status and check every place that counts, draws, lists or offers chains (requirement 2026-12-17, section 6).

The site is built three times in this process, each from the real data with one change made in memory (nothing on disk is touched):

  1. a chain that the data has pending listing, and that is counted on X already, is made listed;
  2. Solana, a top-20 chain, is made watch (this reaches the comparison pages, the picker and the charts, which a small chain does not);
  3. Solana is moved out for good (data/removed.json).

For each build it reads the home page's data, the sitemap, llms.txt in both languages, llms-full.txt, the API, chains.csv, the badges,
the share-image jobs, the README figures and the chain page, and fails when one of them disagrees with the others. A run takes about
three minutes.

  python3 -B tests/test_listing_flip.py
"""
import copy
import csv
import json
import re
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402
import export  # noqa: E402
import listing as LST  # noqa: E402

BASE = '/post-quantum-blockchains/'
REAL = json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains']
LISTED_NOW = len(LST.listed(REAL))
WATCH_NOW = {c['id'] for c in REAL if LST.is_watch(c)}  # the projects already pending listing in the data
COUNTED = json.loads((ROOT / 'data/attention/x_community.json').read_text(encoding='utf-8'))['chains']
NEW = min(WATCH_NOW & set(COUNTED), default='zetaphy')  # one pending listing that is counted on X already, where there is one
WATCH = {'status': 'watch', 'since': '2026-12-17', 'missing': ['mainnet_90d'],
         'note': {'en': 'Test note: nothing outside the project yet.', 'zh': '测试说明：还没有项目方以外的证明。'}}


def build(change=None, removed=()):
    """Build the whole site into a temp folder with `change(chains)` applied to data/chains.json in memory; returns (folder, README text)."""
    orig_load, orig_removed = B.load, LST.removed

    def load(rel, default=None):
        d = orig_load(rel, default)
        if rel == 'data/chains.json' and change:
            d = copy.deepcopy(d)
            change(d['chains'])
        if removed and d:
            rid = removed[0]['id']
            d = copy.deepcopy(d)
            for key in ('chains', 'first', 'icons', 'note', 'notes'):
                if isinstance(d.get(key), dict):
                    d[key].pop(rid, None)
            if isinstance(d.get(rid), dict):
                d.pop(rid)
        return d
    B.load, LST.removed = load, (lambda path=None: list(removed))
    out = Path(tempfile.mkdtemp(prefix='pq-flip-'))
    argv = sys.argv
    sys.argv = ['build_site.py', '--out', str(out / 'site'), '--base', BASE]
    try:
        B.main()
        readme = export.site_summary_en()
    finally:
        sys.argv, B.load, LST.removed = argv, orig_load, orig_removed
    return out / 'site', readme


def page(site, rel):
    return (site / rel / 'index.html').read_text(encoding='utf-8')


def pq(site, rel):
    """window.PQ of a built page."""
    m = re.search(r'window\.PQ=(.*?);</script>', page(site, rel), re.S)
    return json.loads(m.group(1))


def ids(rows):
    return [c['id'] for c in rows]


class Flip(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dirs = []

    @classmethod
    def tearDownClass(cls):
        for d in cls.dirs:
            shutil.rmtree(d, ignore_errors=True)

    def built(self, change=None, removed=()):
        site, readme = build(change, removed)
        self.dirs.append(site.parent)
        return site, readme

    # ---- what every place must agree on ----
    def agree(self, site, readme, x, n, state, others=()):
        """x: the chain id; n: how many chains are listed in this state; state: listed, watch or removed."""
        home = pq(site, '')
        self.assertEqual(len(home['chains']), n, 'the home table')
        self.assertEqual(home['chain_count'], n, 'chain_count in the home data')
        self.assertEqual(x in ids(home['chains']), state == 'listed', 'the home table')
        self.assertEqual(x in ids(home.get('watch') or []), state == 'watch', 'the watchlist block')
        if state == 'watch':
            self.assertTrue(re.search(r'id="watchlist"', page(site, '')), 'the watchlist block is drawn')
        # the same number in the text files, the API and the sheet, at the same time
        for f in ('llms.txt', 'zh/llms.txt'):
            txt = (site / f).read_text(encoding='utf-8')
            self.assertIn(f'{n} chains' if f == 'llms.txt' else f'{n} 条链', txt, f)
            body = txt.split('## Chains' if f == 'llms.txt' else '## 收录的链')[1].split('\n## ')[0]
            self.assertEqual(f'chains/{x}/' in body, state == 'listed', f + ' list of chains')
            self.assertEqual(f'chains/{x}/' in txt, state == 'watch' or state == 'listed', f + ' mentions the chain')
        full = (site / 'llms-full.txt').read_text(encoding='utf-8')
        self.assertIn(f'All {n} chains', full)
        self.assertEqual('## ' in full and (f'chains/{x}/' in full.split('\n# Pending listing')[0]), state == 'listed')
        idx = json.loads((site / 'data/chains/index.json').read_text(encoding='utf-8'))['chains']
        self.assertEqual(sum(1 for c in idx if c['listing'] == 'listed'), n, 'API index')
        self.assertEqual({c['id'] for c in idx if c['listing'] == 'watch'}, ({x} if state == 'watch' else set()) | (WATCH_NOW - {x}), 'API watch entries')
        if state != 'removed':
            api = json.loads((site / f'data/chains/{x}.json').read_text(encoding='utf-8'))
            self.assertEqual(api['listing']['status'], 'watch' if state == 'watch' else 'listed')
        with open(site / 'data/chains.csv', encoding='utf-8') as f:
            rows = list(csv.DictReader(f))
        self.assertEqual(sum(1 for r in rows if r['listing'] == 'listed'), n, 'chains.csv')
        self.assertEqual(any(r['id'] == x and r['listing'] == 'watch' for r in rows), state == 'watch')
        self.assertEqual(any(r['id'] == x for r in rows), state != 'removed')
        self.assertIn(f'**{n}** chains listed', readme, 'README figures')
        # sitemap: only a listed chain (and the pairs it is in) is there
        sm = (site / 'sitemap.xml').read_text(encoding='utf-8')
        self.assertEqual(f'chains/{x}/' in sm, state == 'listed', 'sitemap')
        self.assertEqual(f'compare/{x}-vs-' in sm or f'-vs-{x}/' in sm, state == 'listed' and x in COMPARED, 'sitemap comparisons')
        # badges: stage badge when listed, neutral grey otherwise; the old addresses always answer
        for sub in ('badges', 'badges/zh', 'badges/short', 'badges/short/zh', 'badges/card', 'badges/card/zh'):
            svg = (site / sub / f'{x}.svg').read_text(encoding='utf-8')
            if state == 'listed':
                self.assertNotIn('#6b6880', svg)
            else:
                self.assertIn('#6b6880', svg, sub)
                self.assertTrue('Pending listing' in svg or 'Removed' in svg or '待收录' in svg or '已移出' in svg, sub)
                self.assertNotRegex(svg, r'stage \d|阶段 \d', sub)
        # share-image jobs: no stage card for the chain's page, no maker or comparison card with it
        jobs = json.loads((site / 'og/jobs.json').read_text(encoding='utf-8'))['jobs']
        files = {j['file'] for j in jobs}
        self.assertEqual(f'og/en/chains/{x}.png' in files, state == 'listed', 'share image of the page')
        self.assertEqual(any(f'compare/{x}-vs-' in f or f'-vs-{x}.' in f for f in files), state == 'listed' and x in COMPARED, 'comparison cards')
        # the picker, the comparison page, the maker and the charts draw the listed chains only
        for rel in ('make/', 'compare/'):
            self.assertEqual(x in ids(pq(site, rel)['chains']), state == 'listed', rel)
        self.assertEqual(len(pq(site, 'compare/')['chains']), n)
        self.assertEqual(x in ids(pq(site, 'milestones/')['chains']), state == 'listed', 'milestones')
        self.assertEqual(x in (site / 'data/chart-mainnet-since.csv').read_text(encoding='utf-8').replace(',', ' ').split(), state == 'listed' and x in SINCE, 'chart file')
        # 0.7.64: how many people talk about it on X: counted from the day it is pending, shown from the day it is listed, and then the whole run, in every place at once
        with open(site / 'data/x-posts-daily.csv', encoding='utf-8') as f:
            run = [r for r in csv.DictReader(f) if r['chain_id'] == x]
        shown = state == 'listed' and x in COUNTED
        self.assertEqual({r['date']: r['posts'] for r in run if r['posts']}, {d['date']: str(d['count']) for d in COUNTED[x]['days']} if shown else {}, 'the daily X counts')
        self.assertEqual(x in json.loads((site / 'assets/news.json').read_text(encoding='utf-8'))['x'], shown and any(d['count'] for d in COUNTED[x].get('quantum_days', [])), 'the counts in the search on Attention')
        if state != 'removed':
            self.assertEqual('id="d-x"' in page(site, f'chains/{x}'), shown, 'the block on the chain page')
        # the chain's own page
        if state == 'removed':
            html = page(site, f'chains/{x}')
            self.assertIn('noindex', html)
            self.assertIn('removed', html.lower())
            self.assertIn('已移出', page(site, f'zh/chains/{x}'))
            return
        for lang, rel in (('en', f'chains/{x}'), ('zh', f'zh/chains/{x}')):
            html = page(site, rel)
            self.assertEqual('noindex' in html, state == 'watch', rel)
            if state == 'watch':
                self.assertIn('assets/og' + ('-zh' if lang == 'zh' else '') + '.png', html, 'the page is shared with the site card')
                d = pq(site, rel)
                self.assertTrue(d.get('wpage') and not d.get('embed'), 'no badge code on a page pending listing')
                self.assertIn('watch-note', html)
                self.assertIn('待收录' if lang == 'zh' else 'Pending listing', html)
            else:
                self.assertNotIn('watch-note', html)

    def test_1_watch_chain_made_listed(self):
        def change(chains):
            for c in chains:
                if c['id'] == NEW:
                    c.pop('listing')
        site, readme = self.built(change)
        self.agree(site, readme, NEW, LISTED_NOW + 1, 'listed')

    def test_2_listed_chain_made_watch(self):
        def change(chains):
            for c in chains:
                if c['id'] == 'solana':
                    c['listing'] = WATCH
        site, readme = self.built(change)
        self.agree(site, readme, 'solana', LISTED_NOW - 1, 'watch', others={'zetaphy'})
        # the other watch chain is still there, and the home page lists both
        self.assertEqual(sorted(ids(pq(site, '')['watch'])), sorted(WATCH_NOW | {'solana'}))

    def test_3_chain_removed(self):
        def change(chains):
            chains[:] = [c for c in chains if c['id'] != 'solana']
        rem = [{'id': 'solana', 'name': 'Solana', 'date': '2026-12-17', 'reason': {'en': 'Test reason.', 'zh': '测试原因。'}, 'source': 'https://example.org/source'}]
        site, readme = self.built(change, rem)
        self.agree(site, readme, 'solana', LISTED_NOW - 1, 'removed', others={'zetaphy'})

    def test_4_empty_states(self):
        """Nothing pending listing and nothing removed: no empty box, no heading, no notice (spec section 8, item 5)."""
        def change(chains):
            for c in chains:
                c.pop('listing', None)
        site, readme = self.built(change)
        for rel in ('', 'zh'):
            html = page(site, rel)
            self.assertNotIn('id="watchlist"', html, rel)
            self.assertNotIn('watch-t', html, rel)
            self.assertNotIn('Pending listing', html.split('<script')[0], rel)
            self.assertNotIn('待收录名单', html.split('<script')[0], rel)
            self.assertEqual(pq(site, rel).get('watch') or [], [])
        txt = (site / 'llms.txt').read_text(encoding='utf-8')
        self.assertNotIn('## Pending listing', txt)
        self.assertNotIn('# Pending listing', (site / 'llms-full.txt').read_text(encoding='utf-8'))
        self.assertNotIn('## 待收录名单', (site / 'zh/llms.txt').read_text(encoding='utf-8'))  # the block; the intro may still say what the watchlist is
        self.assertFalse((site / 'chains/zetaphy/index.html').read_text(encoding='utf-8').count('watch-note'))


COMPARED = {c['id'] for c in sorted((c for c in REAL if c.get('mcap_rank')), key=lambda c: c['mcap_rank'])[:20]}
SINCE = {c['id'] for c in REAL if c.get('pq_mainnet_since') and c['stage'] >= 4}

if __name__ == '__main__':
    unittest.main()
