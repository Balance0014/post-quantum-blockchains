#!/usr/bin/env python3
"""The first card of a chain page is the way from stage to stage (0.7.31, scripts/steps.py, data/steps.json). Read from the built site, in
English and Chinese: every page has the same grid; each level stands in exactly one row; a check mark only on a step with a day and a
source; the present step is the chain's stage; the next one says what is missing and the date somebody gave for it; one fact is said once.
And data/steps.json itself: what the check refuses, what a date means, when a target is past.

Run: python3 -B tests/test_chain_steps.py   (PQ_SITE=<built site folder> reuses a build)"""
import copy
import json
import re
import sys
import unittest
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / 'scripts'), str(ROOT / 'tests')]
import again as AGAIN  # noqa: E402
import build_site as B  # noqa: E402
import listing as LST  # noqa: E402
import steps as S  # noqa: E402
from test_chain_slots import Built, LANGS  # noqa: E402

DOC = json.loads((ROOT / 'data/steps.json').read_text(encoding='utf-8'))
CH = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']


def plain(h):
    return re.sub(r'\s+', ' ', unescape(re.sub(r'<[^>]+>', '', h))).replace('\xa0', ' ').strip()


class Steps(Built):
    at = ''

    def _formatMessage(self, msg, standard):
        return f'{self.at}: {super()._formatMessage(msg, standard)}'

    def pages(self):
        views = {v['id']: v for v in [*B.site_all()[4], *B.site_all()[5]]}
        for c in self.chains:
            c = {**c, 'steps': views[c['id']]['steps']}
            for lang, pre in LANGS.items():
                h = self.html(f"{pre}chains/{c['id']}/index.html")
                m = re.findall(r'<section class="steps" id="ha-plan"[^>]*><span id="d-hist"></span><h2>(.*?)</h2><ol class="wys">(.*?)</ol>(?=<p class="note-small">|</section>)', h, re.S)
                self.at = f"/{pre}chains/{c['id']}/"
                self.assertEqual(len(m), 1, 'one card of steps')
                # the steps still ahead stand in the third section, what comes next
                ahead = re.search(r'<section class="hs" id="ha-next">.*?<ol class="wys">(.*?)</ol></section>', h, re.S)
                rows = [(cl.split(), no, nm, body) for cl, no, nm, body in re.findall(r'<li class="wy-s ([^"]*)"><span class="no" aria-hidden="true">(.*?)</span><b class="nm">(.*?)</b><div class="wy-b">(.*?)</div></li>', m[0][1] + (ahead[1] if ahead else ''), re.S)]
                yield c, lang, h, plain(m[0][0]), rows

    def test_a_step_only_the_project_vouches_for_says_so(self):
        """0.7.45: the dagger left the list; the words that tell a project's claim from what we checked stay on the page of every chain that had it.
        0.7.61: a sentence that names who says it ("QRL says ...") is such words already, and has no second note at its end."""
        seen = named = 0
        for c in CH:
            ms = [m for m in c.get('milestones') or [] if m.get('date')]
            last = max(ms, key=lambda m: m['date']) if ms else {}
            for lang in LANGS:
                f = self.site / ('zh' if lang == 'zh' else '') / 'chains' / c['id'] / 'index.html'
                if last.get('grade') != 'official' or not f.exists():
                    continue
                seen += 1
                h = f.read_text(encoding='utf-8')
                who = ('发布方自己说的', "Its maker's statement") if last.get('type') == 'thirdparty' else ('项目自己说的', 'Project statement')  # a third party's work is its maker's word, not the project's
                page, note = plain(h[:h.find('window.PQ=')]), f'（{who[0]}）' if lang == 'zh' else f'({who[1]})'
                if lang in AGAIN.said_by(last.get('news')):
                    named += 1
                    self.assertNotIn(f"{last['news'][lang]}{note}".replace(' ', ''), page.replace(' ', ''), f'{c["id"]} {lang}')
                else:
                    self.assertIn(note, page, f'{c["id"]} {lang}')
        self.assertGreater(seen, 40)
        self.assertGreater(named, 20)

    def test_the_same_grid_on_every_page(self):
        for c, lang, h, head, rows in self.pages():
            s, name = c['stage'], B.STAGE_NAMES[lang]
            lv = []
            for cl, no, nm, body in rows:
                a = re.match(r'(\d)(?:–(\d))? ', plain(nm))
                lv += range(int(a[1]), int(a[2] or a[1]) + 1)
                self.assertTrue(plain(body), 'no empty row')
            on = [x for r, x in ((r, x) for r in c['steps'] if not (r['k'] == 'none' and r.get('native')) and (r['k'] != 'later' or r.get('targets')) for x in range(r['lv'][0], r['lv'][-1] + 1))]
            self.assertEqual(lv, on, 'each level in one row, in order; a level with nothing on it is not shown')
            kinds = [cl[0] for cl, *_ in rows]
            self.assertEqual(kinds.count('now'), 1)
            self.assertEqual(kinds.count('next'), int(s < 5))
            self.assertNotIn(('none', 'none'), list(zip(kinds, kinds[1:])), 'levels without a record share one row')
            cl, no, nm, body = rows[kinds.index('now')]
            self.assertTrue(plain(nm).startswith(f'{s} {name[s]}'), nm)
            self.assertIn('class="wy-here"', body)
            self.assertIn('class="wy-a"', body, 'the present step names its source')

    def test_a_check_mark_needs_a_day_and_a_source(self):
        by = {c['id']: c for c in CH}
        for c, lang, h, head, rows in self.pages():
            path = DOC['chains'].get(c['id'], {}).get('path') or {}
            # 0.7.39: a step data/steps.json does not date takes the first entry of its own kind on the timeline
            path = {**path, **{str(r['lv'][0]): r for r in c['steps'] if r['k'] == 'done' and str(r['lv'][0]) not in path}}
            skipped = {str(r['lv'][0]) for r in c['steps'] if r.get('say')}
            for cl, no, nm, body in rows:
                if plain(nm)[0] in skipped:
                    self.assertTrue('done' not in cl and no != '✓', 'a step the chain skipped (its own sentence says so) has no tick')
                # 0.7.56: a step passed without a record of its own has the tick too, and says so in words
                self.assertEqual(no == '✓', cl[0] == 'done' and 'open' not in cl or cl[:2] == ['none', 'done'])
                if cl[:2] == ['none', 'done']:
                    self.assertRegex(plain(body), '没单独记日期' if lang == 'zh' else 'no separate date')
                if cl[0] == 'done':
                    p = path[re.match(r'\d', plain(nm))[0]]
                    self.assertIn(p[lang], plain(body))
                    self.assertIn(p['date'] if lang == 'zh' else B.say_date(p['date'], 'en'), plain(body))
                    self.assertIn(f'href="{p["url"]}"'.replace('&', '&amp;'), body)
                    self.assertTrue(any(m.get('date') == p['date'] and m['source_url'] == p['url'] for m in by[c['id']]['milestones']))
            self.assertEqual(sum(cl[0] == 'done' for cl, *_ in rows), len(path), 'every recorded step is shown')

    def test_no_step_says_there_is_no_date_when_the_page_has_one(self):
        """0.7.39: "no separate record" stood over a timeline that dates the step. Read from the page alone: a step without a day may stand only
        where no entry of its kind on the same page is as old as the next dated step; entries that came later are pointed to."""
        by = {c['id']: c for c in CH}
        for c, lang, h, head, rows in self.pages():
            if c['stage'] < 1:
                continue
            days = {int(plain(nm)[0]): r['date'] for (cl, no, nm, body), r in zip(rows, c['steps']) if r.get('date')}
            for (cl, no, nm, body), r in zip(rows, c['steps']):
                if cl[0] != 'none' or r.get('native'):
                    continue
                self.assertNotRegex(plain(body), r'没有记录|没有单独的记录|[Nn]o (?:separate )?record' + ('' if r.get('say') else '|没查到|没找到'))  # 0.7.59: a sentence of its own may say "we found no separate proposal"
                for lv in r['lv']:
                    after = next((days[x] for x in sorted(days) if x > lv), None)
                    mine = [m for m in by[c['id']]['milestones'] if m['type'] == S.OF_STEP[lv] and m.get('date')]
                    early = [m['date'] for m in mine if after and m['date'] <= after and not (lv == 2 and re.search(r'not merged|open', (m.get('status') or {}).get('en') or '', re.I))]
                    self.assertEqual(early, [], f'step {lv} has a day on this page')
                    if r.get('say'):  # why it has no day, in a sentence of its own (data/steps.json undated)
                        self.assertIn(r['say'][lang], plain(body))
                    elif mine and not r.get('ours'):
                        self.assertIn('href="#d-prog"', body)
                if len(r['lv']) == 1:
                    rated = [x['date'] for x in S.load(ROOT / 'data/stage-history.json')['changes'].get(c['id'], []) if x['to'] == r['lv'][0]]
                    if rated:
                        self.assertIn(rated[0] if lang == 'zh' else B.say_date(rated[0], 'en'), plain(body), 'the day we rated it')

    def test_a_step_reached_before_the_one_above_it_is_said(self):
        """0.7.51: NEAR's testnet (1 July) stood under its proposal (21 July) and read like a slip; the comparison said so, the chain's page did not."""
        said = set()
        for c, lang, h, _, _ in self.pages():
            days = [(lv, r['date']) for r in c['steps'] if r['k'] in ('done', 'now') and r.get('date') and not r.get('native') for lv in r['lv']]
            turned = any(d < e for i, (_, d) in enumerate(sorted(days)) for _, e in sorted(days)[:i])
            card = h[h.index('id="ha-plan"'):]
            card = plain(card[:card.index('</section>')])  # (the Chinese page wraps a day so that it does not break)
            self.assertEqual('先做到' in card if lang == 'zh' else 'Reached out of order: ' in card, turned)
            said |= {c['id']} if turned else set()
        self.assertIn('near', said)

    def test_the_next_step_says_what_is_missing_and_whose_date(self):
        for c, lang, h, head, rows in self.pages():
            if c['stage'] == 5:
                continue
            r = DOC['chains'].get(c['id'], {})
            t = plain(next(b for cl, no, nm, b in rows if cl[0] == 'next'))
            self.assertIn((r.get('need') or S.NEED[c['stage']])[lang], t)
            if not r.get('targets'):
                self.assertRegex(t, r'No published date found|没查到公布的日期')

    def test_a_date_stands_on_the_step_it_is_for(self):
        """0.7.41: BNB Chain's "contracts on mainnet in January" stood under step 3, Testnet, and 31 other chains' mainnet dates under a step before
        mainnet. The step of a date is its `due`, never the row that happens to come next; one for a step already reached stands on the next one."""
        at = {'roadmap': 1, 'proposal': 2, 'contracts': 2, 'testnet': 3, 'mainnet': 4, 'default': 5}  # 0.7.67: contracts alone are no step to an account's signature
        for c, lang, h, head, rows in self.pages():
            for x in DOC['chains'].get(c['id'], {}).get('targets') or []:
                want = f"{(x.get('say') or {lang: S.say_target(x['date'], lang)})[lang]}{'：' if lang == 'zh' else ': '}{x[lang]}"
                on = [int(plain(nm)[0]) for cl, no, nm, body in rows if want in plain(body)]
                self.assertEqual(on, [max(at[x['due']], c['stage'] + 1)], want)
                body = next(b for cl, no, nm, b in rows if want in plain(b))
                same = '（出处同上一步）' if lang == 'zh' else '(same source as the step above)'  # a later date of the same record names the step above, not its author again
                self.assertTrue((x.get('by') or S.SET_BY[x['set_by']])[lang] in plain(body) or same in plain(body), 'who set the date: ' + plain(body))

    def test_a_chain_without_signatures_claims_none(self):
        """0.7.41: Neptune Cash, Neptune Privacy and Parano1d guard coins with a proof and say "no signature" in their own table, and the same pages said
        "Post-quantum signatures are the default". Which chains: the data's own words (hold.signs), never a list of names."""
        claim = {'en': r'(?i)(?:post-quantum|quantum-resistant) signatures (?:since launch|are the default|by default|from the start)|used? (?:post-quantum|quantum-resistant) signatures|signe?[sd]? with (?:post-quantum|quantum)',
                 'zh': r'[就是]用?抗量子签名|默认.{0,8}抗量子签名'}
        only = [v['id'] for v in B.site_all()[4] if 'no signature' in ((v.get('hold') or {}).get('signs') or {}).get('en', '')]
        self.assertGreater(len(only), 1)
        for i in only:
            for lang, pre in LANGS.items():
                h = self.html(f'{pre}chains/{i}/index.html')
                self.at = f'/{pre}chains/{i}/'
                self.assertNotRegex(plain(re.sub(r'<(script|style)\b.*?</\1>', '', h, flags=re.S)), claim[lang])

    def test_one_fact_is_said_once(self):
        clauses = lambda x: {re.sub(r'^(?:但|目前|but |and )', '', y).strip().lower() for y in re.split(r'[；。，：;,:]|\.(?=\s|$)', x)}
        for c, lang, h, head, rows in self.pages():
            # the lines of the card; since 0.7.60 the table of the sets stands open under them, its rows with their own day and source
            slot = lambda i: plain(re.sub(r'<span id="d-algo"></span>.*', '', (re.search(rf'<section class="hs" id="{i}".*?</section>', h, re.S) or [''])[0], flags=re.S))
            said = {'now': plain(next(b for cl, no, nm, b in rows if cl[0] == 'now')), 'signs': slot('ha-sig'), 'next': slot('ha-next')}
            ks = list(said)
            for i, a in enumerate(ks):
                for b in ks[i + 1:]:
                    self.assertEqual({x for x in clauses(said[a]) & clauses(said[b]) if len(x) >= (12 if lang == 'zh' else 36)}, set(), f'{a} and {b}')

    def test_what_the_card_replaced_is_gone(self):
        for c, lang, h, head, rows in self.pages():
            card = h[h.index('class="card answer'):h.index('class="dmain"')]
            self.assertNotRegex(card, r'scale6|class="facts"|class="basis|What to watch next|接下来看什么')


class Data(unittest.TestCase):
    def test_every_listed_chain_is_accounted_for_once(self):
        ways = [S.way(c, DOC['chains'].get(c['id'], {})) for c in CH if LST.is_listed(c)]
        self.assertEqual(len(ways), sum(LST.is_listed(c) for c in CH))
        self.assertEqual(ways.count('usable'), sum(c['stage'] >= 4 for c in CH if LST.is_listed(c)))
        self.assertEqual({'usable', 'target', 'plan', 'none'}, set(ways))

    def test_the_check_refuses_what_the_page_may_not_show(self):
        self.assertEqual(S.errors(DOC, CH), [])
        stage = lambda n: next(c['id'] for c in CH if c['stage'] == n and LST.is_listed(c))
        some = next(k for k, r in DOC['chains'].items() if r.get('path'))

        def bad(cid, **put):
            d = copy.deepcopy(DOC)
            d['chains'].setdefault(cid, {}).update(put)
            return S.errors(d, CH)
        t = {'date': '2027-Q1', 'due': 'mainnet', 'en': 'x', 'zh': 'x', 'set_by': 'team', 'url': 'https://x.org', 'checked': True}
        self.assertEqual(bad(stage(0), targets=[t]), [])
        for cid, put in ((stage(4), {'targets': [t]}), (stage(5), {'targets': [dict(t, due='default')]}), (stage(0), {'targets': [dict(t, due='default')]}), (stage(0), {'targets': [dict(t, set_by='us')]}),
                         (stage(0), {'targets': [dict(t, date='soon')]}), (stage(0), {'targets': [t], 'plan': {}}), (stage(0), {'path': {'1': {'date': '2026-01-01', 'url': 'https://x.org', 'en': 'x', 'zh': 'x'}}}),
                         (some, {'path': {'1': {'date': '1999-01-01', 'url': 'https://x.org', 'en': 'x', 'zh': 'x'}}}), (stage(0), {'need': {'en': 'x', 'zh': '长' * 41}}), ('no-such-chain', {})):
            self.assertTrue(bad(cid, **put), (cid, put))

    def test_a_date_told_in_the_present_step_has_its_source_beside_it(self):
        """0.7.60: Kaspa's sentence gave the roadmap's date and cited only the release of its testnet."""
        for cid in ('bnb-chain', 'kaspa', 'cronos'):
            d = copy.deepcopy(DOC)
            del d['chains'][cid]['now']['src']
            with self.subTest(chain=cid):
                self.assertIn('whose source is not beside it', ' '.join(S.errors(d, CH)))

    def test_the_source_beside_a_day_is_the_record_of_that_day(self):
        """0.7.41: the present step of Kaspa said October and its source opened a roadmap of December. Drawn from made-up rows, so it holds
        whatever the data says today; the check of the data refuses a day whose source shown is not a record of it."""
        ms = [{'date': '2026-10-19', 'type': 'proposal', 'name': 'KIP', 'source_url': 'https://a.example/kip'}, {'date': '2026-12-13', 'type': 'research', 'name': 'Roadmap', 'source_url': 'https://b.example/road'}]
        c = {'id': 'x', 'stage': 1, 'stage_basis': {'en': 'A roadmap.', 'zh': '路线图。'}, 'basis_cite': {'url': 'https://b.example/road'}, 'milestones': ms}
        said = {'en': 'A draft.', 'zh': '草案。'}
        now = lambda n: next(r for r in S.rows_of(c, {'now': n}, False, 'https://b.example/road', '2026-12-25') if r['k'] == 'now')
        day = {'date': '2026-10-19', 'url': 'https://a.example/kip'}
        self.assertEqual([p['url'] for p in now({**day, **said})['parts']], ['https://a.example/kip'], 'its own sentence cites the record of the day')
        r = now(day)
        self.assertEqual(([p['url'] for p in r['parts']], r.get('day_url')), (['https://b.example/road'], 'https://a.example/kip'), 'the stage sentence keeps its source, the day has one beside it')
        two = [{'url': 'https://b.example/road', 'en': 'Roadmap', 'zh': '路线图'}]
        r = now({**day, **said, 'src': two})  # 0.7.60: a sentence that tells two things cites both: the day's record first, then the others by name
        self.assertEqual([(p['url'], p['en']) for p in r['parts']], [('https://a.example/kip', 'A draft.'), ('https://b.example/road', '')])
        self.assertEqual(S.day_errors(c, day), [])
        self.assertEqual(S.day_errors(c, {'date': '2026-12-13'}), [], 'the source shown is a record of that day')
        for n, why in (({'date': '2026-10-19'}, 'not a record of 2026-10-19'), ({'date': '2026-10-19', **said}, 'not a record'), ({'date': '2026-12-13', 'url': 'https://a.example/kip'}, 'same date'), ({'url': 'https://a.example/kip'}, 'with a date')):
            self.assertIn(why, ' '.join(S.day_errors(c, n)))

    def test_a_target_date_and_the_day_it_is_past(self):
        for d, en, zh, last in (('2027', '2027', '2027 年', '2027-12-31'), ('2027-H1', 'First half of 2027', '2027 年上半年', '2027-06-30'), ('2027-Q1', 'Q1 2027', '2027 年第一季度', '2027-03-31'),
                                ('2027-02', 'Feb 2027', '2027 年 2 月', '2027-02-28'), ('2028-05-15', '15 May 2028', '2028-05-15', '2028-05-15')):
            self.assertEqual((S.say_target(d, 'en'), S.say_target(d, 'zh'), S.span(d)[1].isoformat()), (en, zh, last))
            rec = {'targets': [{'date': d, 'due': 'mainnet', 'en': 'x', 'zh': 'x', 'set_by': 'team', 'url': 'https://x.org'}]}
            self.assertFalse(S.targets_of(rec, last)[0]['past'], 'on its last day it is not past')
            self.assertTrue(S.targets_of(rec, f'{last[:4]}-12-31' if last[5:] != '12-31' else '2028-01-01')[0]['past'])


if __name__ == '__main__':
    unittest.main(verbosity=1)
