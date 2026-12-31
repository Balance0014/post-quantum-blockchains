#!/usr/bin/env python3
"""The "Scheme and standard" column of the tables (0.7.31, P215): at most two signature names, the furthest along first, each with how far it is,
"+N" for the rest, "none yet" when there is none; never the sentence, which stays on the chain's own page.

Run: python3 -B tests/test_sig_tags.py   (PQ_SITE=<built site folder> reuses a build)"""
import re
import unittest
from html import unescape

from test_chain_slots import Built, LANGS
import listing as LST
import sig_scatter as SIG
import sigline as SGL
import steps as STEPS


def plain(h):
    return re.sub(r'\s+', ' ', unescape(re.sub(r'<[^>]+>', '', h))).strip()


class SigTags(Built):
    def setUp(self):
        self.listed = [c for c in self.chains if LST.is_listed(c)]
        self.tags = {c['id']: SIG.sig_tags(c, STEPS.load()['chains'].get(c['id'], {}).get('planned')) for c in self.listed}

    def test_the_rule(self):
        for c in self.listed:
            g, sets = self.tags[c['id']], SIG.current_sets(c) or []
            with self.subTest(chain=c['id']):
                self.assertLessEqual(len(g['t']), 2)
                self.assertFalse(g['m'] and len(g['t']) < 2)
                names = [t['n']['en'] for t in g['t'] if t['n']]
                self.assertEqual(len(names), len(set(names)))
                if sets:
                    rank = lambda r: SIG.ROLE_ORDER.index({'candidate': 'proposed', 'contracts': 'testnet'}.get(r, r))
                    self.assertEqual(rank(g['t'][0]['r']), min(rank(r['role']) for r in sets), 'the furthest along comes first')
                if c['stage'] >= 4:
                    self.assertIn(g['t'][0]['r'], ('default', 'selectable'))

    def test_a_proposal_only_from_stage_2_on(self):
        """"Proposal" is the name of stage 2. Below it no page calls a scheme that (0.7.63: 23 chains, Flare and Dogecoin among them)."""
        word = {'': SGL.LABEL['proposed'][1], 'zh/': SGL.LABEL['proposed'][0]}
        low = [c for c in self.listed if c['stage'] < 2 and any(r['role'] == 'proposed' for r in SIG.current_sets(c) or [])]
        self.assertGreater(len(low), 10)
        for c in low:
            self.assertNotIn('proposed', [t['r'] for t in self.tags[c['id']]['t']], c['id'])
            for pre in word:
                h = self.html(f"{pre}chains/{c['id']}/index.html")
                sig = h[h.index('id="ha-sig"'):]
                heads = [plain(x) for x in re.findall(r'<dt[^>]*>(.*?)</dt>', sig[:sig.index('id="ha-', 20)], re.S)]
                self.assertTrue(heads, c['id'])
                self.assertNotRegex(h, r'已提出，未启用|Proposed, not enabled', (pre, c['id']))
                self.assertNotRegex(plain(sig[:sig.index('</section>')] if '</section>' in sig else sig), r'(?<![a-z] )Proposed: |(?<![\u4e00-\u9fff])提出：', (pre, c['id']))
                self.assertNotIn(word[pre], heads, (pre, c['id']))
        for c in self.listed:  # and from stage 2 on it keeps the name
            if c['stage'] == 2:
                self.assertNotIn('candidate', [t['r'] for t in self.tags[c['id']]['t']], c['id'])

    def test_a_testnet_only_where_an_account_signs_there(self):
        """0.7.63: BNB Chain's testnet lets contracts check the signature and TON's row was somebody else's wallet; both read "testnet" in the table."""
        some = [c for c in self.listed if any(r.get('contracts_on') for r in c.get('sig_sets') or [])]
        self.assertTrue(some)
        for c in some:
            names = SIG.short_names([r for r in c['sig_sets'] if r.get('contracts_on')])
            for t in self.tags[c['id']]['t']:
                if t['n'] in names:
                    self.assertEqual(t['r'], 'contracts', c['id'])
        for c in self.listed:
            for r in c.get('sig_sets') or []:
                if r['role'] == 'testnet':
                    self.assertNotRegex(r['since']['en'] + ' ' + ((r.get('note') or {}).get('en') or '').split('. ')[0], r'(?i)third[- ]party', (c['id'], 'a third party trying it is an experiment, not the chain\'s testnet'))

    def test_the_tables(self):
        for lang, pre in LANGS.items():
            h = self.html(f'{pre}index.html')
            cells = dict(re.findall(r'<tr class="row[^"]*" data-id="([a-z0-9-]+)">.*?<td class="c-algo">(.*?)</td>', h, re.S))
            # the home page carries its first rows; the group pages with a list carry all of theirs
            for v in sorted((self.site / pre / 'view').glob('*/index.html')):
                cells.update(re.findall(r'<tr class="row[^"]*" data-id="([a-z0-9-]+)">.*?<td class="c-algo">(.*?)</td>', v.read_text(encoding='utf-8'), re.S))
            self.assertEqual(set(cells), set(self.tags), lang)
            for i, cell in cells.items():
                g, text = self.tags[i], plain(cell)
                with self.subTest(lang=lang, chain=i):
                    if not g['t']:
                        self.assertEqual(text, '尚无' if lang == 'zh' else 'None yet')
                        continue
                    names = [t['n'][lang] if t['n'] else '' for t in g['t']]
                    # 0.7.50: two long names that are equally far wrap the tag; then the first stands alone and the second is counted in "+N", never lost
                    one = len(names) == 2 and names[1] not in text
                    self.assertIn(names[0], text)
                    if one:
                        self.assertEqual(g['t'][0]['r'], g['t'][1]['r'], 'two that are not equally far are both named')
                        self.assertGreater(len(''.join(names)), 10, 'two short names fit and are both named')
                    self.assertEqual(cell.count('class="chip '), len({t['r'] for t in g['t']}), 'two that are equally far say it once')
                    self.assertEqual(re.findall(r' \+(\d+)$', text), [str(g['m'] + one)] if g['m'] + one else [])
            for c in self.listed:  # nothing is lost: the sentence stands on the chain's page
                self.assertIn(plain(c['algo'][lang])[:60], plain(self.html(f"{pre}chains/{c['id']}/index.html")), (lang, c['id']))


if __name__ == '__main__':
    unittest.main(verbosity=1)
