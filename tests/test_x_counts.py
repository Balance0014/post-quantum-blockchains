#!/usr/bin/env python3
"""0.7.29: community talk on X, per chain: the window and arrow maths, the import (never overwrites a published day) and the page block."""
import csv
import datetime as dt
import hashlib
import html
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
sys.path.insert(0, str(ROOT / 'tests'))
import built  # noqa: E402
import embeds  # noqa: E402
import import_x_counts as IMP  # noqa: E402
import xcount as X  # noqa: E402


def days(end, counts):
    """counts[i] is the count i days before `end` (newest first)."""
    e = dt.date.fromisoformat(end)
    return [{'date': (e - dt.timedelta(days=i)).isoformat(), 'count': n} for i, n in sorted(enumerate(counts), reverse=True)]


class Maths(unittest.TestCase):
    def test_windows_and_arrows(self):
        end = '2026-12-21'
        doc = {'chains': {'a': {'days': days(end, [10] * 7 + [5] * 7 + [0] * 14 + [8] * 7), 'quantum_days': days(end, [1] * 7 + [1] * 7)}}}
        r = X.of_chain(doc, 'a')
        self.assertEqual((r['n'], r['prev'], r['pct'], r['dir'], r['month'], r['end']), (70, 35, 100, 'up', 56, end))
        self.assertEqual((r['q']['n'], r['q']['prev'], r['q']['pct'], r['q']['dir']), (7, 7, None, None))  # equal: no arrow, no percentage

    def test_down_and_small_base(self):
        self.assertEqual(X.change(60, 100)['dir'], 'down')
        self.assertEqual(X.change(60, 100)['pct'], 40)
        c = X.change(9, 4)  # last week under 5 posts: no percentage, the number stays
        self.assertEqual((c['pct'], c['dir'], c['prev']), (None, None, 4))
        self.assertEqual(X.change(5, 5)['dir'], None)

    def test_partial_windows_show_nothing(self):
        end = '2026-12-21'
        part = {'chains': {'a': {'days': days(end, [3] * 6)}, 'b': {'days': days(end, [3] * 7)}}}
        r6 = X.of_chain(part, 'a')  # six complete days: shown with its span, but no comparison
        self.assertEqual((r6['n'], r6['days'], r6['from'], r6['prev'], r6['month'], r6['pct']), (18, 6, '2026-12-16', None, None, None))
        self.assertIsNone(X.of_chain({'chains': {'c': {'days': days(end, [3] * 4)}}}, 'c'))  # four days: not enough
        r = X.of_chain(part, 'b')
        self.assertEqual((r['n'], r['days'], r['prev'], r['month'], r['q']), (21, 7, None, None, None))  # nothing before it: no comparison, never 0
        self.assertIsNone(X.of_chain(part, 'zzz'))

    def test_every_day_on_file_can_be_shown_and_a_missing_one_is_a_gap(self):
        """0.7.64: the chart stopped at four weeks, and older days were on file only. A day that was not counted is None, never 0."""
        end = '2026-12-21'; q = days(end, [3] * 60); gone = q.pop(20)
        r = X.of_chain({'chains': {'a': {'days': days(end, [9] * 60), 'quantum_days': q}}}, 'a')['q']
        self.assertEqual((len(r['bars']), r['first'], r['bars'].count(None)), (60, q[0]['date'], 1))
        self.assertIsNone(r['bars'][(dt.date.fromisoformat(gone['date']) - dt.date.fromisoformat(r['first'])).days])

    def test_a_chain_pending_listing_is_counted_but_not_shown(self):
        import listing as LS
        wait = {c['id'] for c in json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains'] if LS.is_watch(c)}
        self.assertTrue(wait); self.assertEqual(wait & set(X.load()['chains']), set())

    def test_a_few_chains_with_a_later_day_do_not_empty_the_others(self):
        """0.7.36 live, 25 Dec 2026: 8 new chains had a count for the 24th, 97 only to the 23rd, and those 97 pages lost the block."""
        old = {f'o{i}': {'days': days('2026-12-23', [2] * 8)} for i in range(97)}
        new = {f'n{i}': {'days': days('2026-12-24', [3] * 6)} for i in range(8)}
        doc = {'chains': {**old, **new}}
        self.assertEqual(X.newest(doc), '2026-12-23')
        self.assertTrue(all(X.of_chain(doc, c) for c in doc['chains']))
        self.assertEqual((X.of_chain(doc, 'o1')['n'], X.of_chain(doc, 'n1')['n'], X.of_chain(doc, 'n1')['days']), (14, 15, 5))
        full = {'chains': {c: {'days': days('2026-12-24', [1] * 7)} for c in 'abcde'}}
        self.assertEqual(X.newest(full), '2026-12-24')  # every chain has the newer day: the week moves on
        self.assertIsNone(X.newest({'chains': {}}))

    def test_the_file_as_published_shows_every_chain_counted_long_enough(self):
        """A chain first counted MIN_DAYS days or more before the week ends is shown; a newer one is not, and nowhere as a 0. Ten chains counted from
        20 December were on file on the 26th, when the week still ended on the 23rd: four days each. Both days are worked out here, not asked of xcount.py."""
        doc = X.load()
        have = {c: {x['date'] for x in v['days']} for c, v in doc['chains'].items() if v['days']}
        end = max(d for d in set().union(*have.values()) if sum(d in h for h in have.values()) >= .8 * len(have))
        by = lambda n: {c for c in have if all((dt.date.fromisoformat(end) - dt.timedelta(days=i)).isoformat() in have[c] for i in range(n))}  # counted on each of the n days to the week's end: a day missing in between is no full week
        due = by(5)
        self.assertGreaterEqual(len(due), .8 * len(have))
        self.assertEqual({c for c in doc['chains'] if X.of_chain(doc, c)}, due)
        pages = {c: (built.site() / f'chains/{c}/index.html') for c in have}
        self.assertEqual({c for c, p in pages.items() if p.exists() and 'id="d-x"' in p.read_text(encoding='utf-8')}, {c for c in due if pages[c].exists()})
        with open(built.site() / 'data/chains.csv', encoding='utf-8') as f:
            cells = {r['id']: r['x_posts_7d'] for r in csv.DictReader(f)}
        self.assertEqual({c for c in have if cells.get(c)}, {c for c in by(7) if c in cells}, 'the column of 7 days holds full weeks only')


class Colours(unittest.TestCase):
    def test_the_shared_attention_picture_has_the_page_s_colours(self):
        """0.7.60: English was blue on the page and violet in the picture made from it."""
        root = Path(__file__).resolve().parent.parent / 'scripts/site'
        css, js = (root / 'style.css').read_text(encoding='utf-8'), (root / 'cards.js').read_text(encoding='utf-8')
        sets = re.findall(r'--att-en:([^;]+); ?--att-zh:([^;]+); ?--att-o:([^;]+);', css)
        val = lambda v, n: v if v.startswith('#') else re.findall(re.escape(v[4:-1]) + r':(#\w+)', css)[n]
        want = [val(v, -1) for v in sets[-1]] + list(sets[0])
        m = re.search(r'COL = C !== LIGHT \? \[([^]]+)\] : \[([^]]+)\]', js)
        self.assertEqual(re.findall(r'#\w+', m.group(1) + m.group(2)), want)


class Import(unittest.TestCase):
    def test_never_overwrites_and_ignores_unknown_ids(self):
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            data = d / 'x.json'
            data.write_text(json.dumps({'chains': {'bitcoin': {'query': 'BTC q', 'quantum_query': 'BTC quantum q', 'days': [{'date': '2026-12-20', 'count': 5}], 'quantum_days': []}}}))
            grok = d / 'g.json'
            grok.write_text(json.dumps({'chain_counts': {'run_at': 'now', 'source': 'src', 'chains': {
                'bitcoin': {'all': [{'date': '2026-12-20', 'count': 99}, {'date': '2026-12-21', 'count': 7}], 'quantum': [{'date': '2026-12-21', 'count': 1}]},
                'nope': {'all': [{'date': '2026-12-21', 'count': 1}]}}, 'failed': {'ethereum': 'timeout'}}}))
            tsv = d / 'q.tsv'
            tsv.write_text('id\tname\tticker\tmcap_rank\tall_query\tquantum_query\nbitcoin\tBitcoin\tBTC\t1\tBTC q\tBTC quantum q\n')
            out = []

            class Sink:
                def write(self, s): out.append(s)
            r = IMP.run(grok, tsv, data, {'bitcoin', 'ethereum'}, out=Sink())
            doc = json.loads(data.read_text())
            b = doc['chains']['bitcoin']
            self.assertEqual(b['days'], [{'date': '2026-12-20', 'count': 5}, {'date': '2026-12-21', 'count': 7}])  # old day kept, new day added
            self.assertEqual((b['query'], b['quantum_query']), ('BTC q', 'BTC quantum q'))
            self.assertNotIn('nope', doc['chains'])
            self.assertEqual((r['updated'], r['added'], r['failed']), (1, 2, 1))
            self.assertEqual(len(r['warnings']), 1)
            self.assertEqual(doc['source'], 'src')


    def test_partial_days_are_dropped_and_requery_keeps_the_old_series(self):
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            data = d / 'x.json'
            data.write_text(json.dumps({'chains': {'bitcoin': {'query': 'old', 'quantum_query': 'oq', 'days': [{'date': '2026-12-20', 'count': 5}], 'quantum_days': []}}}))
            grok = d / 'g.json'
            grok.write_text(json.dumps({'chain_counts': {'run_at': '2026-12-22T11:00:00Z', 'source': 's', 'chains': {'bitcoin': {'query': 'new', 'quantum_query': 'nq', 'all': [
                {'date': '2026-12-19', 'count': 40, 'partial': True}, {'date': '2026-12-20', 'count': 50}, {'date': '2026-12-21', 'count': 60}], 'quantum': []}}, 'failed': {}}}))
            tsv = d / 'q.tsv'
            tsv.write_text('id\tname\tticker\tmcap_rank\tall_query\tquantum_query\nbitcoin\tBitcoin\tBTC\t1\ttsvq\ttsvqq\n')
            out = []

            class Sink:
                def write(self, s): out.append(s)
            r = IMP.run(grok, tsv, data, {'bitcoin'}, out=Sink())
            b = json.loads(data.read_text())['chains']['bitcoin']
            self.assertEqual([x['date'] for x in b['days']], ['2026-12-20', '2026-12-21'])  # the partial day is not stored
            self.assertEqual(b['days'][0]['count'], 50)  # the series was replaced, the old 5 is not kept as current
            self.assertEqual((b['query'], b['quantum_query']), ('new', 'nq'))
            self.assertEqual(b['superseded'][0]['query'], 'old')
            self.assertEqual(b['superseded'][0]['days'], [{'date': '2026-12-20', 'count': 5}])
            self.assertEqual(b['superseded'][0]['replaced_on'], '2026-12-22')
            self.assertEqual(r['requeried'], ['bitcoin'])
            self.assertIn('requeried: 1 (bitcoin)', ''.join(out))


class Page(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        end = '2026-12-21'
        q = {'query': 'q', 'quantum_query': 'qq'}
        day = lambda d, n: {'date': d, 'count': n}
        # The sparse series exercise the download without changing Raqcoin's window or giving Bitcoin data.
        fx = {'chains': {
            'raqcoin': dict(q, days=days(end, [20] * 7 + [10] * 7 + [10] * 14 + [10] * 7),
                            quantum_days=days(end, [2] * 7 + [4] * 7)),
            'ethereum': dict(q, days=[day('2026-12-18', 17), day('2026-12-20', 0), day(end, 23)],
                             quantum_days=[day('2026-12-18', 11)]),
            'tron': dict(q, days=[day(end, 900)], quantum_days=[day(end, 40)]),
        }}
        tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(tmp.cleanup)
        f = Path(tmp.name) / 'x.json'
        f.write_text(json.dumps(fx))
        cls.site = Path(tmp.name) / 'post-quantum-blockchains'
        subprocess.run([sys.executable, '-B', str(ROOT / 'scripts/build_site.py'), '--out', str(cls.site)],
                       check=True, capture_output=True, env=dict(os.environ, PQB_X_COMMUNITY=str(f)))

    def test_block_for_a_chain_with_data_and_nothing_without(self):
        def text(rel):
            return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', (self.site / rel).read_text(encoding='utf-8'))).replace('\xa0', ' ')).replace(' 2026-12-21 。', ' 2026-12-21。')
        en, zh = text('chains/raqcoin/index.html'), text('zh/chains/raqcoin/index.html')
        # 0.7.60: the block counts the posts about the chain and quantum, one bar a day; all posts that name it are one sentence under it
        self.assertIn('Talk on X about it and quantum', en)
        self.assertRegex(en, r'14\s+posts, 15 Dec to 21 Dec · ↓ 50% vs last week')
        self.assertRegex(en, r'10%\s+of its posts are about quantum')
        self.assertIn('140 posts mention it, last 7 days · Updated twice a week · 21 Dec', en)
        self.assertIn('1412-15至12-21的帖数·↓50%比上周', re.sub(r'\s+', '', zh))
        self.assertIn('近 7 天提到它 140 条 · 每周更新两次 · 12-21', zh.replace(' ，', '，'))  # the date stands in a tag of its own
        raw = (self.site / 'chains/raqcoin/index.html').read_text(encoding='utf-8')
        bars = re.findall(r'<rect class="xcbar[^"]*"[^>]* height="([\d.]+)"', raw)
        self.assertEqual(len(bars), 14)  # one a day, the week before at twice the height
        self.assertAlmostEqual(float(bars[0]), 2 * float(bars[-1]), delta=.2)
        self.assertNotIn('id="d-x"', (self.site / 'chains/bitcoin/index.html').read_text(encoding='utf-8'))
        with open(self.site / 'data/chains.csv', encoding='utf-8') as f:
            row = next(r for r in csv.DictReader(f) if r['id'] == 'raqcoin')  # by name: a new column goes to the end (0.7.52)
        self.assertEqual([row[k] for k in ('x_posts_7d', 'x_posts_prev_7d', 'x_quantum_7d', 'x_quantum_prev_7d', 'x_window_end')], ['140', '70', '14', '28', '2026-12-21'])

    def test_the_counts_are_a_download(self):
        """0.7.31: one row per chain and day in data/x-posts-daily.csv; a day without a count is an empty cell, a counted 0 stays 0."""
        raw = (self.site / 'data/x-posts-daily.csv').read_bytes()
        rows = list(csv.DictReader(raw.decode('utf-8').splitlines()))
        self.assertEqual(list(rows[0]), ['chain_id', 'chain', 'date', 'posts', 'posts_quantum', 'credit'])
        of = lambda cid: [(r['date'], r['posts'], r['posts_quantum']) for r in rows if r['chain_id'] == cid]
        earlier = [(d['date'], '', '') for d in days('2026-12-21', [0] * 35)[:-4]]
        self.assertEqual(of('ethereum'), earlier + [('2026-12-18', '17', '11'), ('2026-12-19', '', ''), ('2026-12-20', '0', ''), ('2026-12-21', '23', '')])
        self.assertEqual(of('tron'), earlier + [('2026-12-18', '', ''), ('2026-12-19', '', ''), ('2026-12-20', '', ''), ('2026-12-21', '900', '40')])
        self.assertEqual({r['credit'] for r in rows}, {embeds.CREDIT_EN})
        with open(self.site / 'data/chains.csv', encoding='utf-8') as c:
            listed = {r['id']: r['name'] for r in csv.DictReader(c) if r['listing'] == 'listed'}
        self.assertEqual({r['chain_id']: r['chain'] for r in rows}, listed, 'every listed chain, under the name of chains.csv')
        sums = dict(reversed(x.split('  ', 1)) for x in (self.site / 'data/SHA256SUMS').read_text(encoding='utf-8').splitlines())
        self.assertEqual(sums['x-posts-daily.csv'], hashlib.sha256(raw).hexdigest())
        for page, words in (('data/index.html', 'counts only'), ('zh/data/index.html', '只有计数')):
            t = (self.site / page).read_text(encoding='utf-8')
            files = re.findall(r'<a class="file" href="[^"]*/data/([^"]+)">.*?<span class="fs">([^<]*)</span>', t)
            self.assertIn(words, dict(files)['x-posts-daily.csv'], page)
            self.assertEqual([n for n, _ in files if n not in sums], [], f'{page}: every file on the list exists and has its checksum')


if __name__ == '__main__':
    unittest.main()
