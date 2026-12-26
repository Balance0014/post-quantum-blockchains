#!/usr/bin/env python3
"""The groups of stage 1 and 2 on /view/ and their own pages (0.7.31, P215): one row per chain, with its proposal, how far its code is and the date
it set, each from data/steps.json with its source; nothing on record is said, code for nodes or contracts only is marked, and a merged library is
never plainly "merged".

Run: python3 -B tests/test_early_rows.py   (PQ_SITE=<built site folder> reuses a build)"""
import copy
import json
import re
import unittest
from html import unescape

from test_chain_slots import Built, LANGS
import build_site as B
import listing as LST
import steps as S


def plain(h):
    return re.sub(r'\s+', ' ', unescape(re.sub(r'<[^>]+>', '', h))).replace('\xa0', ' ').strip()


class Early(Built):
    def setUp(self):
        self.early = {c['id']: c for c in self.chains if LST.is_listed(c) and c['stage'] in (1, 2)}
        self.today = B.site_views()[4][0]['reviewed']

    def rows(self, h):
        return {re.search(r'/chains/([a-z0-9-]+)/', tr)[1]: re.findall(r'<td.*?</td>', tr, re.S) for tr in re.findall(r'<tr><th scope="row">.*?</tr>', h, re.S)}

    def test_every_chain_has_its_row(self):
        recs = S.load()['chains']
        for lang, pre in LANGS.items():
            all_ = self.rows(self.html(f'{pre}view/index.html'))
            self.assertEqual(set(all_), set(self.early), lang)
            for s in (1, 2):
                own = self.rows(self.html(f'{pre}view/stage-{s}/index.html'))
                self.assertEqual(own, {i: r for i, r in all_.items() if self.early[i]['stage'] == s}, 'the same rows on the page of its own')
            for i, tds in all_.items():
                r = recs[i]
                with self.subTest(lang=lang, chain=i):
                    self.assertEqual(len(tds), 3)
                    p, k, t = tds
                    # 0.7.39: "No record" stood in the row of chains whose own timeline has a draft or code: such a row now says what its page has
                    none, types = S.NO_RECORD[lang], {m['type'] for m in self.early[i]['milestones']}
                    self.assertEqual(any(x in plain(p) for x in (none, S.NO_PROPOSAL[lang])), 'proposal' not in r)
                    self.assertEqual(any(x in plain(k) for x in (none, S.OTHER_CODE[lang])), r['code']['state'] == 'no_record')
                    self.assertEqual(S.NO_DATE[lang] in plain(t), S.way(self.early[i], r) in ('none', 'plan'))  # 0.7.42: a plan without a date is said in the same words
                    self.assertFalse(none in plain(p) and 'proposal' in types, 'its page has a proposal')
                    self.assertFalse(none in plain(k) and 'code' in types, 'its page has code')
                    for td, u in ((p, (r.get('proposal') or {}).get('url')), (k, r['code'].get('url'))):
                        self.assertEqual([unescape(x) for x in re.findall(r'href="([^"]+)"', td)], [u] if u else [])
                    if r.get('targets'):
                        self.assertIn(unescape(re.search(r'href="([^"]+)"', t)[1]), [x['url'] for x in r['targets']])
                    if r['code'].get('covers') in S.COVERS and r['code']['state'] != 'no_record':
                        self.assertIn(S.COVERS[r['code']['covers']][lang], plain(k))
                    self.assertNotRegex(plain(k), r'(?:Merged|已合并)$')

    def test_the_data_is_complete(self):
        doc = S.load()
        chains = json.loads((B.ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
        self.assertEqual(S.errors(doc, chains), [])
        x = next(i for i in self.early if doc['chains'][i]['code']['state'] == 'merged')
        for change in (lambda r: r.pop('code'), lambda r: r['code'].update(state='done'), lambda r: r['code'].update(state='merged_library_only', en=None), lambda r: r.update(proposal={'kind': 'x', 'url': 'https://a.b'})):
            bad = copy.deepcopy(doc)
            change(bad['chains'][x])
            self.assertTrue(S.errors(bad, chains), 'validate.py refuses it')


if __name__ == '__main__':
    unittest.main(verbosity=1)
