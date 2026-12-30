#!/usr/bin/env python3
"""One chain, one story on every page (0.7.39). Three readers who had not built the site found Cronos "at stage 1, without a testnet" on the edge cases,
while its own page said stage 3; and "no date on record" beside chains whose own page gives the day.

1. Wherever a page names a chain and a stage together, the stage is the chain's.
2. No page says that a chain has no testnet, or nothing on mainnet, when it is past that step.
3. Where a page says that a day was not found, the chain's own record has none.

Pages that report the past (/changes/, the frozen copies) are left out: a stage of last week is right there.
Run: python3 -B tests/test_one_story.py   (PQ_SITE=<built site folder> reuses a build)"""
import json
import re
import unittest
from datetime import datetime
from html import unescape
from pathlib import Path

from test_chain_slots import Built
import steps as STEPS

ROOT = Path(__file__).resolve().parent.parent
PAST = re.compile(r'^(?:zh/)?(?:changes|v|archive|compare/[^/]+-vs-|notes)(?:/|$)')
JOIN = r'(?:、|，|, | ?和 ?| ?与 ?| and |, and )'
SAYS = r'\s*(?:也|都|仍|还)?\s*(?:（|\(|：|:|处于|停在|留在|记为?|在|到了|到|is |are |stays |stay |remains |remain |now )?\s*(?:now |still |both )?(?:at )?\s*(?:阶段 ?(\d)|第 ?(\d) ?阶段|[Ss]tage (\d))(?!\d| ?[–到至/、]| or | to | 或| 和 \d| and \d)'
NO_NET = re.compile(r'(?:没有|还没有|尚无)(?:公开)?测试网|\b(?:no|without a) (?:public )?testnet')
NO_DAY = re.compile(r'出处没写日期|没有查到日期|日期没找到|日期暂无出处|没查到日期|未画进图|the source gives no date|no date found|[Nn]o date on record|not drawn', re.I)


def chunks(h):
    """The text of a page in the pieces a reader takes in one go: a line, a cell, a sentence."""
    h = re.sub(r'<(script|style|svg|template)\b.*?</\1>', '', h, flags=re.S)
    m = re.search(r'<main\b.*?</main>', h, re.S)
    h = re.sub(r'</?(?:b|i|em|strong|span|a|code|small|wbr|sup|time)\b[^>]*>', '', m.group(0) if m else h)
    for x in re.split(r'<[^>]+>', h):
        x = re.sub(r'\s+', ' ', unescape(x)).strip()
        if x:
            yield x


def names_of(chains, lang):
    out = {}
    for c in chains:
        out[c['name']] = c
        if lang == 'zh' and c.get('zh_name'):
            out[c['zh_name']] = c
        short = re.sub(r' (?:Network|Chain|Mainnet)$', '', c['name'])
        if len(short) > 2 and short not in out:
            out[short] = c
    return out


def stage_claims(text, names, rx):
    """(chain, stage) pairs a piece of text states: "A and B are at stage 3", "A (stage 4)", "A: ... → stage 2", "A: ... Stage 1, Research"."""
    got = []
    for m in rx['said'].finditer(text):
        if not re.search(r'\bleft $', text[:m.start()]):  # "the two statements left Cardano at stage 1" tells the past
            got += [(names[n], int(next(g for g in m.groups()[1:] if g))) for n in rx['one'].findall(m.group(1))]
    head = rx['lead'].match(text)
    if head:
        tail = re.search(r'→ ?(?:.*[，,] ?|capped at )?(?:阶段 ?|stage )(\d)', text) or re.search(r'(?:阶段 (\d)，[^\s，。]+。?$)|(?:Stage (\d), [A-Z][\w -]+\.?$)', text) or re.search(r'现在是第 (\d) 阶段|Now at stage (\d)', text)
        if tail:
            got += [(names[n], int(next(g for g in tail.groups() if g))) for n in rx['one'].findall(head.group(1))]
    return got


def patterns(names):
    one = '(?<![A-Za-z])(?:' + '|'.join(re.escape(n) for n in sorted(names, key=len, reverse=True)) + ')(?![A-Za-z])'
    run = f'((?:{one})(?:{JOIN}(?:{one}))*)'
    return {'one': re.compile(one), 'said': re.compile(run + SAYS), 'lead': re.compile(run + r'(?: Network)?(?:[：:]| ·)')}


class OneStory(Built):
    def pages_said(self):
        for f in sorted(self.site.rglob('index.html')):
            rel = str(f.relative_to(self.site)).replace('index.html', '').strip('/')
            if not PAST.match(rel):
                yield rel, 'zh' if rel == 'zh' or rel.startswith('zh/') else 'en', f.read_text(encoding='utf-8')

    def test_a_stage_beside_a_name_is_the_chains_own(self):
        by = {l: names_of(self.chains, l) for l in ('en', 'zh')}
        rx = {l: patterns(by[l]) for l in by}
        n, wrong = 0, []
        for rel, lang, h in self.pages_said():
            for x in chunks(h):
                for c, s in stage_claims(x, by[lang], rx[lang]):
                    n += 1
                    if s != c['stage']:
                        wrong.append(f'/{rel}/: {c["name"]} is at stage {c["stage"]}: {x[:160]}')
        self.assertGreater(n, 60, 'the test reads nothing')
        self.assertEqual(sorted(set(wrong)), [])

    def test_no_page_denies_a_testnet_that_runs(self):
        by = {l: names_of(self.chains, l) for l in ('en', 'zh')}
        rx = {l: patterns(by[l])['one'] for l in by}
        wrong = []
        for rel, lang, h in self.pages_said():
            if re.search(r'(?:^|/)chains/', rel + '/'):
                continue
            for x in chunks(h):
                if NO_NET.search(x):
                    wrong += [f'/{rel}/: {n} (stage {by[lang][n]["stage"]}): {x[:160]}' for s in re.split(r'[。；]|\. ', x) if NO_NET.search(s) for n in set(rx[lang].findall(s)) if by[lang][n]['stage'] == 3]
        self.assertEqual(wrong, [])

    def test_a_day_said_to_be_missing_is_missing_in_the_record(self):
        """The two places that say so: the rows of /ml-dsa/ and the note under the launch charts."""
        by = {l: names_of(self.chains, l) for l in ('en', 'zh')}
        wrong, live = [], {'testnet', 'mainnet'}
        for rel, lang, h in self.pages_said():
            if re.search(r'(?:^|/)chains/', rel + '/'):
                continue
            rx = patterns(by[lang])
            for x in chunks(h):
                if not NO_DAY.search(x):
                    continue
                for n in set(rx['one'].findall(x)):
                    c = by[lang][n]
                    mine = [m for m in c['milestones'] if m.get('date') and m['type'] in (live if c['stage'] >= 3 else live | {'proposal', 'code'}) and re.search(r'ML-DSA|Dilithium|genesis|创世', str(m.get('en')) + str(m.get('zh')))]
                    if mine:
                        wrong.append(f'/{rel}/: {n}: {x[:140]} — its own page: {mine[0]["date"]} {mine[0]["zh"][:60]}')
        self.assertEqual(wrong, [])

    def test_the_table_of_stage_changes_gives_every_day_on_record(self):
        """/changes/ said "no date given" of Zcash's upgrade and of four other steps whose day stood on the chain's own page."""
        path, by, wrong, rows = STEPS.load()['chains'], {c['id']: c for c in self.chains}, [], 0
        for pre, none in (('', 'No date given'), ('zh/', '出处没写日期')):
            for li in re.findall(r'<li><span class="rel-d.*?</li>', self.html(f'{pre}changes/index.html'), re.S):
                rows += 1
                if none not in li:
                    continue
                c, text = by[re.search(r'/chains/([^/"]+)/', li)[1]], ' '.join(chunks(li))
                to, rated = int(re.search(r'→\s*(\d)', text)[1]), re.search(r'\d{4}-\d{2}-\d{2}|\d{1,2} [A-Z][a-z]{2} \d{4}', text)[0]
                rated = rated if rated[4] == '-' else datetime.strptime(rated, '%d %b %Y').date().isoformat()
                days = [path.get(c['id'], {}).get('path', {}).get(str(to), {}).get('date'), (c.get('pq_mainnet_since') or {}).get('date') if to >= 4 else None] + [m.get('date') for m in c['milestones'] if to < 3]
                known = [d for d in days if d and d[:7] >= rated[:7] and d <= rated]
                if known:
                    wrong.append(f'{pre}{c["id"]} to stage {to}, rated {rated}: on record {known}')
        self.assertGreater(rows, 40, 'the test reads nothing')
        self.assertEqual(wrong, [])

    def test_the_reader_of_this_test_finds_a_planted_fault(self):
        c = {'name': 'Cronos', 'zh_name': None, 'stage': 3}
        d = {'name': 'Solana', 'zh_name': None, 'stage': 3}
        names = names_of([c, d], 'en')
        rx = patterns(names)
        for text, want in (('Cronos (stage 1) and Solana', [('Cronos', 1)]), ('Cronos and Solana are at stage 2.', [('Cronos', 2), ('Solana', 2)]),
                           ("Cronos: only validator signatures change → holders' keys unchanged, stage 1", [('Cronos', 1)]), ('Solana: Not yet. Accounts sign with Ed25519. Stage 1, Research.', [('Solana', 1)]),
                           ('To reach stage 3 Cronos needs a testnet', []), ('Cronos：ML-DSA-44 · 打算用。现在是第 2 阶段「提案」', [('Cronos', 2)])):
            self.assertEqual([(a['name'], s) for a, s in stage_claims(text, names, rx)], want, text)

    # 0.7.40: a reader took each of these for more than its source says
    def page(self, rel):
        return re.sub(r'<(script|style|svg|template)\b.*?</\1>', '', (self.site / rel / 'index.html').read_text(encoding='utf-8'), flags=re.S)

    def test_a_set_never_shown_to_be_a_standard_is_not_called_one(self):
        """A chain whose only sets are marked `conformance` (sizes of a standard, never shown to be it). Q-BitX was one until its code was compared with the
        FIPS 204 reference code file by file on 29 December 2026: its page now has to say the standard, and not the old doubt."""
        only = [c for c in self.chains if c.get('sig_sets') and all(s.get('conformance') for s in c['sig_sets'])]
        for p, good, old in (('', 'NIST standard', 'unverified FIPS 204 conformance|not shown to be FIPS 204'), ('zh/', 'NIST 标准', '没有证据表明就是 FIPS 204|没做一致性测试')):
            text = ' '.join(chunks(self.page(p + 'chains/q-bitx')))
            self.assertIn(good, text)
            self.assertNotRegex(text, old)
        for c in only:
            for p, bad in (('', r'NIST standard|(?<!Not shown to be )FIPS 204 Final|[Ss]tandard parameters|FIPS 204 is final'), ('zh/', r'NIST (?:正式)?标准|是标准参数|(?<!同)标准参数|已经定稿')):
                text = ' '.join(chunks(self.page(f"{p}chains/{c['id']}")))
                self.assertNotRegex(text, bad, c['id'])
                self.assertRegex(text, 'unverified FIPS 204 conformance' if not p else '没有证据表明就是 FIPS 204')

    def test_an_official_date_for_some_systems_names_them_in_the_label(self):
        """The EU's 2030 (critical infrastructure only) and the UK's 2031 read "Transition complete by", as if for everything."""
        doc = json.loads((ROOT / 'data/authority-deadlines.json').read_text(encoding='utf-8'))
        done = [m for j in doc['jurisdictions'] for m in j['milestones'] if m['kind'] == 'complete']
        self.assertGreater(len(done), 5)
        for p, k in (('', 'part_en'), ('zh/', 'part_zh')):
            text = re.sub(r'\s+', ' ', unescape(re.sub(r'<[^>]+>', '', self.page(p + 'official'))))
            for m in done:
                self.assertRegex(text, re.escape(f'{m[k]} · ') + (r'done by [^·]{0,14}' if not p else '') + str(m['year']), m['url'])

    def test_the_day_of_a_step_is_the_day_it_happened(self):
        """THORChain: "16 December" alone read as the day of the event, which was the 3rd."""
        for p, a, b in (('', '3 Dec 2026', '16 Dec 2026'), ('zh/', '2026-12-03', '2026-12-16')):  # 0.7.60: the stage history went; the step itself carries the day
            h = self.page(p + 'chains/thorchain')
            text = re.sub(r'\s+', ' ', unescape(re.sub(r'<[^>]+>', ' ', h[h.index('id="ha-plan"'):h.index('id="ha-sig"')])))
            self.assertIn(a, text)
            self.assertNotIn(b, text)

    def test_a_card_of_a_chain_whose_contracts_check_signatures_says_who_cannot(self):
        """X Layer: "mainnet can verify ML-DSA" beside "Now: Proposal". The half sentence was written in 0.7.39 and never drawn: these two pages did not carry the field."""
        recs = STEPS.load()['chains']
        for p in ('changes', 'zh/changes', 'x', 'zh/x'):
            cards, n = re.findall(r'<li class="upd .*?</li>', self.page(p), re.S), 0
            for c in self.chains:
                if c['stage'] == 2 and STEPS.contract_checks(2, recs.get(c['id'], {}), (c.get('algo_label') or {}).get('en')):
                    mine = [x for x in cards if f'chains/{c["id"]}/"' in x and 'class="upd-now"' in x]
                    n += len(mine)
                    self.assertEqual([x for x in mine if 'class="upd-con"' not in x], [], f'{p}: {c["id"]}')
            self.assertGreater(n, 0, p)

    def test_a_table_with_a_column_of_stages_gives_each_chain_its_own(self):
        """12-30: the hard cases said in a sentence that Hyperliquid is at stage 3, and in the table above it "2": a number in a cell of its
        own stands beside no chain's name, so the reading of sentences above never saw it."""
        names, seen = names_of(json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains'], 'en'), 0

        def tables(o):
            if isinstance(o, dict):
                if 'table' in o:
                    yield o['table']
                for v in o.values():
                    yield from tables(v)
            elif isinstance(o, list):
                for v in o:
                    yield from tables(v)
        for f in sorted((ROOT / 'data/pages').glob('*.json')):
            for t in tables(json.loads(f.read_text(encoding='utf-8'))):
                at = [i for i, h in enumerate(t.get('head') or t.get('cols') or []) if h.get('en') == 'Stage']
                for r in t['rows'] if at else []:
                    said = r[at[0]]
                    for n in re.split(r', | and ', (r[0].get('t') or r[0])['en']):
                        if n in names and said['en'].isdigit():
                            seen += 1
                            self.assertEqual((said['en'], said['zh']), (str(names[n]['stage']),) * 2, f'{f.name}: {n}')
        self.assertGreater(seen, 7)


if __name__ == '__main__':
    unittest.main()
