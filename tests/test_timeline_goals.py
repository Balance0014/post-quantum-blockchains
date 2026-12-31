#!/usr/bin/env python3
"""The first chart of /milestones/ goes on past today (0.7.31, scripts/steps.py ahead): every date a chain that is not usable yet has published, with
who set it and where. Read from the built page in both languages: all listed chains are accounted for, once; each date of data/steps.json is one
ring in the chart and one row under it; a date that has passed says so; the page says it is not our forecast.

Run: python3 -B tests/test_timeline_goals.py   (PQ_SITE=<built site folder> reuses a build)"""
import re
import unittest
from html import unescape

from test_chain_slots import Built, LANGS
import build_site as B
import listing as LST
import steps as S


def plain(h):
    return re.sub(r'\s+', ' ', unescape(re.sub(r'<[^>]+>', '', h))).replace('\xa0', ' ').strip()


class Goals(Built):
    def test_the_page(self):
        self.chains = [c for c in self.chains if LST.is_listed(c)]
        recs = {c['id']: S.load()['chains'].get(c['id'], {}) for c in self.chains}
        ways = {c['id']: S.way(c, recs[c['id']]) for c in self.chains}
        ids = lambda k: sorted(i for i, w in ways.items() if w == k)
        want = sorted((c['id'], t['url']) for c in self.chains if ways[c['id']] == 'target' for t in recs[c['id']]['targets'])
        for lang, pre in LANGS.items():
            h = self.html(f'{pre}milestones/index.html')
            fig = h[h.index('id="fig-since"'):h.index('id="fig-months"')]
            box = fig[fig.index('id="goals"'):]
            rows = re.findall(r'<li(?: class="x")?><b class="goal-w">(.*?)</b><a [^>]*href="[^"]*/chains/([a-z0-9-]+)/"[^>]*>.*?</a><span class="goal-k">(.*?)<a class="wy-by" href="([^"]+)"[^>]*>(.*?)</a>', box, re.S)
            with self.subTest(lang=lang):
                self.assertEqual(sorted((i, unescape(u)) for _, i, _, u, _ in rows), want, 'one row per date, with its source')
                self.assertTrue(all(plain(w) and plain(k) and plain(by) for w, _, k, _, by in rows), 'when, what and who')
                marks = re.findall(r'<a class="goal-d(?: pre)?" href="[^"]*/chains/([a-z0-9-]+)/" aria-label="([^"]+)"', fig)
                self.assertEqual(sorted(i for i, _ in marks), sorted(i for i, _ in want), 'one linked ring per date')
                self.assertTrue(all(' · ' in unescape(label) for _, label in marks), 'the chain and its date label every ring')
                n = [int(x) for x in re.findall(r'<td>(\d+)</td>', re.search(r'<table class="cum-t">.*?</table>', fig, re.S)[0])]  # 0.7.61: the four counts are a table above the chart
                rest = [int(x) for x in re.findall(r'\d+', plain(re.search(r'<p class="goal-sum">(.*?)</p>', box, re.S)[1]))]
                folds = re.findall(r'<details class="dsc goal-f"><summary>(.*?)</summary>(.*?)</details>', box, re.S)
                named = [sorted(set(re.findall(r'/chains/([a-z0-9-]+)/', b))) for _, b in folds]
                at0 = {c['id'] for c in self.chains if c['stage'] == 0}
                # 0.7.39: "no date" was one group; a chain with a proposal or a testnet and one with nothing public are told apart
                self.assertEqual(named, [ids('plan'), [i for i in ids('none') if i not in at0], [i for i in ids('none') if i in at0]])
                m = [int(re.search(r'\d+', plain(s))[0]) for s, _ in folds]
                self.assertEqual(m, [len(x) for x in named])
                main = {c['id'] for c in self.chains if ways[c['id']] == 'target' and any(t['due'] in ('mainnet', 'default') for t in recs[c['id']]['targets'])}
                self.assertEqual(n, [len(ids('usable')), len(main), len(ids('target')) - len(main), sum(m)])
                self.assertEqual(rest, [sum(m)], 'below the dates only what is left')
                self.assertEqual(len(self.chains), sum(n), 'every listed chain, once')
                self.assertIn('not a forecast' if lang == 'en' else '不是本站的预测', plain(box))
                self.assertIn(str(B.NIST_CURVES_END), plain(re.search(r'<span class="goal-n".*?</span>', fig, re.S)[0]))
                self.assertIn('id="fig-run"', box, 'the old address of the chart this replaced still leads here')

    def test_a_date_that_passes_is_marked(self):
        views = B.site_views()[4]
        g = S.ahead(views, '2027-04-01')['goals']
        self.assertTrue([x for x in g if x['past']] and [x for x in g if not x['past']])
        self.assertTrue(all(x['past'] == (x['to'] < '2027-04-01') for x in g))
        self.assertEqual([x.get('ord') or x['to'] for x in g], sorted(x.get('ord') or x['to'] for x in g), 'by the day it ends; "early 2027" by the end of its first quarter')


if __name__ == '__main__':
    unittest.main(verbosity=1)
