#!/usr/bin/env python3
"""The sitemap's dates (0.7.30, scripts/page_dates.py): a page's lastmod is the day its own words last changed.

- data/page-dates.json holds every sitemap page with the signature its words have now, so each lastmod is the recorded day;
- a rebuild with no data change gives the same sitemap, and so does the next day's: the same data with new block heights, times,
  check dates, a new version and swapped market-cap ranks moves no date (the home page and the updates page may: their lists cover the last 90 days, so the oldest row leaves by itself);
- a change of one chain's words moves that chain's pages and leaves the other chains' dates as they were;
- a day in the future, or before the site existed, is an error.

When this fails after an edit, record the day of the pages you changed, and commit data/page-dates.json:

  python3 -B scripts/build_site.py --out <site> && python3 -B scripts/page_dates.py --record <site>

  python3 -B tests/test_page_dates.py
"""
import datetime
import json
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import built  # tests/built.py: the one built site
import page_dates as PD  # noqa: E402

NEEDED = ('scripts', 'data', 'archive', 'charts', 'docs', 'research')


def build(root, out):
    subprocess.run([sys.executable, '-B', str(root / 'scripts/build_site.py'), '--out', str(out)], check=True, cwd=root, stdout=subprocess.DEVNULL)
    return out


def dates(site):
    return dict(re.findall(r'<loc>https?://[^/]+/post-quantum-blockchains/([^<]*)</loc><lastmod>([^<]+)</lastmod>', (site / 'sitemap.xml').read_text(encoding='utf-8')))


class Signature(unittest.TestCase):
    PAGE = '<main><h1>Is X (X) quantum resistant?</h1><p class="ans">Not yet, checked 1 Dec 2026: {why}</p>{rest}</main>'

    def sig(self, why='no proposal.', rest=''):
        return PD.signature(self.PAGE.format(why=why, rest=rest))

    def test_a_line_break_rule_moves_no_date(self):
        """12-23: 0.7.29 began to keep a number and its word on one line; no word changed, but 89 Chinese pages were about to say so."""
        sig = lambda x: PD.signature('<main><p>' + x + '</p></main>')
        plain = sig('97 条链中，274，没有一条')
        self.assertEqual(plain, sig('97\u00a0条链中，<span class="nb-w">274，没</span>有一条'))
        self.assertEqual(plain, sig('<span class="nb-w">97 条</span>链中\u2060，<span class="nb-w">274，没</span>有一条'))
        self.assertNotEqual(plain, sig('97 条链中，<span class="nb-w">275，没</span>有一条'))
        self.assertEqual(sig('起〔<a href="/a">出处</a>〕'), sig('起<span class="nb-l">〔<a href="/a">出处</a>〕</span>'))  # 0.7.43: a bracketed link that goes to the next line whole

    def test_the_words_count(self):
        self.assertNotEqual(self.sig(), self.sig(why='a draft.'))
        self.assertNotEqual(self.sig(), self.sig(rest='<p>One more fact.</p>'))

    def test_what_moves_without_a_change_does_not(self):
        for rest in ('<div class="pg-share">v0.7.31</div>', '<pre class="cite">data checked 2 Dec 2026</pre>', '<span data-ref="bg_rank">#9</span>',
                     '<div data-live>#900,123 · 04:00 UTC</div>', '<nav class="cnav"><a>Is Y quantum resistant?</a></nav>', '<p class="pg-date">Last checked 2 Dec 2026</p>', '<script>1</script>'):
            self.assertEqual(self.sig(), self.sig(rest=rest), rest)
        self.assertEqual(self.sig(rest='<p>As of 1 Dec 2026, 3 chains.</p>'), self.sig(rest='<p>As of 2 Dec 2026, 3 chains.</p>'))
        self.assertEqual(self.sig(rest='<p>截至 <span class="nb-w">2026-12-01</span>，3 条</p>'), self.sig(rest='<p>截至 <span class="nb-w">2026-12-02</span>，3 条</p>'))
        self.assertEqual(self.sig(rest='<p>a</p><p>b</p>'), self.sig(rest='<p>b</p><p>a</p>'), 'a table sorted another way is the same table')

    def test_lastmod(self):
        h = self.PAGE.format(why='x.', rest='')
        self.assertEqual(PD.lastmod('p/', h, {'p/': ['2026-11-01', PD.signature(h)]}, '2026-12-22'), '2026-11-01')
        self.assertEqual(PD.lastmod('p/', h, {'p/': ['2026-11-01', 'other']}, '2026-12-22'), '2026-12-22')
        self.assertEqual(PD.lastmod('p/', h, {}, '2026-12-22'), '2026-12-22')


MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split()


LAST30 = re.compile(r'^(?:\d+ · )?(?:\d+ chains? moved up a stage in the last 30 days|近 30 天有 \d+ 条链升了阶段)$')

def calendar(w):
    """A piece of text with each day written one way, without its year, and without the month a title names."""
    w = re.sub(r'[(（](?:[A-Z][a-z]{2} \d{4}|\d{4} 年 \d{1,2} 月)[)）]', '', w)
    w = re.sub(r'\b(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?: \d{4})?\b', lambda m: f'{MON.index(m[2]) + 1:02}-{int(m[1]):02}', w)
    w = re.sub(r'(?:\d{4} 年 )?(\d{1,2}) 月 (\d{1,2}) 日', lambda m: f'{int(m[1]):02}-{int(m[2]):02}', w)
    return re.sub(r'\b\d{4}-(\d{2}-\d{2})\b', r'\1', w)


class Calendar(unittest.TestCase):
    def test_only_the_calendar_is_set_aside(self):
        same = [('24 December', '24 December 2026'), ('30 Dec', '30 Dec 2026'), ('12 月 24 日', '2026-12-24'), ('The list (Dec 2026)', 'The list (Jan 2027)'), ('名单（2026 年 12 月）', '名单（2027 年 1 月）')]
        self.assertEqual([x for x in same if calendar(x[0]) != calendar(x[1])], [])
        other = [('24 December', '25 December 2026'), ('12 月 24 日', '2026-11-24'), ('12 on mainnet (Dec 2026)', '13 on mainnet (Jan 2027)'), ('Testnet', 'Mainnet')]
        self.assertEqual([x for x in other if calendar(x[0]) == calendar(x[1])], [])


class Sitemap(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.t = Path(cls.tmp.name)
        cls.site = built.site()
        cls.ledger = PD.load()

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_every_page_has_its_day_recorded(self):
        now, changed = PD.compare(self.site, self.ledger)
        self.assertEqual(changed, [], 'their words changed and the day is not recorded: run python3 -B scripts/page_dates.py --record <built site> and commit data/page-dates.json')
        self.assertEqual(sorted(now), sorted(self.ledger), 'a page left the sitemap: record again')
        self.assertEqual(dates(self.site), {p: v[0] for p, v in self.ledger.items()})

    def test_the_days_are_real_days(self):
        latest = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=1)).date().isoformat()
        for p, (day, _) in self.ledger.items():
            datetime.date.fromisoformat(day)
            self.assertTrue('2026-10-23' <= day <= latest, f'{p}: {day}')
        self.assertGreater(len({v[0] for v in self.ledger.values()}), 1, 'one day for every page is what 0.7.30 replaced')

    def test_what_the_networks_do_today_moves_no_date(self):
        """12-28: two chains had no recent block, the home page counted 104 running instead of 105, and every check of main went red.
        Every state a machine can read, on every fourth chain: no page of the sitemap changes its words, the home page included."""
        root = self.t / 'states'
        root.mkdir()
        for d in NEEDED:
            if (ROOT / d).is_dir():
                shutil.copytree(ROOT / d, root / d, ignore=shutil.ignore_patterns('node_modules', '__pycache__'))
        for f in ROOT.iterdir():
            if f.is_file():
                shutil.copy2(f, root / f.name)
        net = root / 'data/network.json'
        doc = json.loads(net.read_text(encoding='utf-8'))
        for i, (_, e) in enumerate(sorted(doc['chains'].items())):
            e['status'] = ('stalled', 'unknown', 'ok', 'quiet')[i % 4]
            b = e.get('block') or {}
            if b.get('ok') and i % 4 < 2:
                b['age_minutes'] = e['threshold_min'] + 500.5
                if i % 4 == 0:
                    e['check'] = dict(b)
        net.write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding='utf-8')
        s = build(root, self.t / 's' / 'post-quantum-blockchains')
        self.assertIn('sdot stalled', (s / 'index.html').read_text(encoding='utf-8'), 'the simulated states changed nothing')
        was, now = (dict(PD.sitemap_pages(x)) for x in (self.site, s))
        self.assertEqual({p: sorted(set(PD.words(was[p])) ^ set(PD.words(now[p]))) for p in was
                          if PD.signature(was[p]) != PD.signature(now[p])}, {})

    def test_the_next_day_moves_no_date(self):
        root = self.t / 'repo'
        root.mkdir()
        for d in NEEDED:
            if (ROOT / d).is_dir():
                shutil.copytree(ROOT / d, root / d, ignore=shutil.ignore_patterns('node_modules', '__pycache__'))
        for f in ROOT.iterdir():
            if f.is_file():
                shutil.copy2(f, root / f.name)
        # the next patrol: every block 7,000 higher, read a day later; two coins next to each other swap ranks; a new version
        net = root / 'data/network.json'
        s = net.read_text(encoding='utf-8')
        doc = json.loads(s)
        day = max(re.findall(r'(\d{4}-\d{2}-\d{2})T', s))
        oldest = min(re.findall(r'"(?:queried_at|checked_at)_utc": "(\d{4}-\d{2}-\d{2})', s))  # the site goes by its oldest reading: after a partial patrol a target day between the two passes as well (0.7.52)
        recorded = max(v[0] for v in json.loads((root / 'data/page-dates.json').read_text(encoding='utf-8'))['pages'].values())
        # after both the last reading and the last recorded day: words recorded on a release day later than the last patrol moved no date on that same day
        nxt = (datetime.date.fromisoformat(max(day, recorded)) + datetime.timedelta(days=1)).isoformat()

        def higher(x):
            for k, v in (x.items() if isinstance(x, dict) else enumerate(x)):
                if isinstance(v, (dict, list)):
                    higher(v)
                elif isinstance(x, dict) and k in ('height', 'h') and isinstance(v, int):
                    x[k] = v + 7000
        higher(doc)
        # a full patrol reads every chain again and dates its run: a partial run (12-23) left readings of different days, and the site's date is their oldest
        read_again = re.sub(r'("(?:queried_at|checked_at)_utc": ")\d{4}-\d{2}-\d{2}', lambda m: m.group(1) + nxt, json.dumps(doc, ensure_ascii=False, indent=1))
        net.write_text(read_again.replace(day, nxt), encoding='utf-8')
        chains = root / 'data/chains.json'
        c = json.loads(chains.read_text(encoding='utf-8'))
        cap = root / 'data/market_cap.json'
        cap.write_text(cap.read_text(encoding='utf-8').replace(day, nxt), encoding='utf-8')
        rel = root / 'data/release.json'
        r = json.loads(rel.read_text(encoding='utf-8'))
        old = r['version']
        b = build(root, self.t / 'b' / 'post-quantum-blockchains')
        a, moved = dates(self.site), dates(b)
        self.assertNotEqual((self.site / 'chains/bitcoin/index.html').read_bytes(), (b / 'chains/bitcoin/index.html').read_bytes(), 'the simulated day changed nothing')
        # a chain whose own target day has just passed does change its page (0.7.48: Zano's testnet week ended on 28 December)
        steps = json.loads((root / 'data/steps.json').read_text(encoding='utf-8'))
        ends = {str(x['id'] if isinstance(x, dict) and 'id' in x else k) for box in steps.values() if isinstance(box, dict) for k, x in box.items() if isinstance(x, dict)
                for t in x.get('targets', []) if min(oldest, recorded) <= t.get('date', '') < nxt and len(t['date']) == 10}
        due = {f'{lang}chains/{c}/' for c in ends for lang in ('', 'zh/')}
        # 0.7.63: on the first of a month the titles that name the month change, on the first of January a day of last year gains its year; a "New" mark
        # ends on a day of its own. Those pages do say something else that day; any other difference is still an error
        def differs(p):
            was, now = ({calendar(w) for w in PD.words((x / p / 'index.html').read_text(encoding='utf-8'))} for x in (self.site, b))
            # the count of the last 30 days rolls with the day: it may be lower tomorrow with no new data
            return sorted(w for w in (was ^ now) - {'New', '新收录'} if not LAST30.search(w))
        turn = {x + p for x in ('', 'zh/') for p in ('milestones/', 'official/')} if nxt[:4] != min(oldest, recorded)[:4] else set()  # years as columns, "this year", years left; the site still says the day of its oldest reading (1 January 2027: read on 31 December, released on the 1st)
        self.assertEqual({p: differs(p)[:6] for p in a if moved.get(p) != a[p] and p not in {'', 'zh/', 'changes/', 'zh/changes/'} | due | turn and (p not in moved or differs(p))}, {})
        # one chain's sentence changes: only pages that show it move
        h = root / 'data/holders.json'
        d = json.loads(h.read_text(encoding='utf-8'))
        word = 'ECDSA (a test curve)'  # the page shows this field (0.7.45: `answer` stands on no page any more)
        d['dogecoin']['classic']['default']['en'] = word
        h.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding='utf-8')
        c2 = build(root, self.t / 'c' / 'post-quantum-blockchains')
        b2 = dates(c2)
        went = {p for p in b2 if b2[p] != moved[p]} - {'', 'zh/'}
        self.assertIn('chains/dogecoin/', went)
        self.assertEqual({p for p in went if word not in (c2 / p / 'index.html').read_text(encoding='utf-8')}, set(), 'a page moved that does not show the changed words')
        self.assertTrue(old and c)


if __name__ == '__main__':
    unittest.main(verbosity=1)
