#!/usr/bin/env python3
"""P109: scenario-complete chain sampling.

Each release picks one representative chain for every combination of
(category × stage × role × standard_status) that data/chains.json currently holds, then checks that
representative's signature table, summary sentence, availability, crypto-agility, filters and EN/ZH
parity on the built pages. A combination that appears in the data with no chain to represent it fails
the test, so a new scenario cannot ship unchecked.

  python3 -B tests/test_scenario_sample.py
"""
import json
import re
import sys
import unittest
from collections import defaultdict
from html import unescape
from pathlib import Path

import built  # tests/built.py: the one built site

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402
import listing  # noqa: E402

# Handoff roles: 主网在用 / 提案 / 实验 / 测试网 / 仅验证 / 合约钱包. validators is kept as its own
# bucket because the data records it separately from verify-only.
ROLE_OF = {
    'default': 'mainnet', 'selectable': 'mainnet', 'legacy': 'mainnet',
    'proposed': 'proposal', 'experimental': 'experimental', 'testnet': 'testnet',
    'verify': 'verify', 'validators': 'validators',
}
COV_ROLE = {
    'default': 'mainnet', 'optin': 'mainnet', 'contract': 'contract',
    'validators': 'validators', 'testnet': 'testnet', 'none': 'none',
}
# 标准 / 标准前 / 非标准 / 自有构造, plus none when the chain names no scheme.
TRACK_OF = {
    'std': 'standard', 'sel': 'standard', 'hash': 'standard',
    'pre2': 'prestandard', 'pre3': 'prestandard', 'round3': 'prestandard',
    'var': 'nonstandard', 'dropped': 'nonstandard',
    'custom': 'custom', 'none': 'none',
}
COV_EN = {
    'default': 'Mainnet default', 'optin': 'Mainnet, opt-in', 'contract': 'Contract wallets only',
    'validators': 'Validators only', 'testnet': 'Testnet only', 'none': 'No post-quantum signing yet',
}
COV_ZH = {
    'default': '主网默认', 'optin': '主网可选', 'contract': '仅合约钱包',
    'validators': '仅验证节点', 'testnet': '仅测试网', 'none': '还不能用抗量子签名',
}
AG_EN = {'yes': 'Supported', 'fork': 'Requires a protocol upgrade', 'unknown': 'Not stated'}
AG_ZH = {'yes': '已具备', 'fork': '需协议升级', 'unknown': '未说明'}


def coverage_of(c):
    return c.get('avail') or B.COVERAGE.get(c['stage'], 'none')


def pairs_of(c):
    """Every (role, standard_status) pair this chain actually records."""
    pairs = set()
    rows = c.get('sig_sets')
    if rows:
        for r in rows:
            role = ROLE_OF.get(r.get('role'))
            track = TRACK_OF.get(r.get('track'))
            if role is None or track is None:
                raise AssertionError(f"{c['id']}: unmapped sig_sets role/track {r.get('role')!r}/{r.get('track')!r}")
            pairs.add((role, track))
        if c.get('avail') == 'contract':
            for _, track in list(pairs) or [('contract', 'none')]:
                pairs.add(('contract', track if track else 'none'))
    else:
        role = 'contract' if c.get('avail') == 'contract' else COV_ROLE.get(coverage_of(c), coverage_of(c))
        tracks = {TRACK_OF.get(st) for _, st in B.schemes(c)}
        if None in tracks:
            raise AssertionError(f"{c['id']}: unmapped scheme status in {B.schemes(c)}")
        if not tracks:
            tracks = {'none'}
        for track in tracks:
            pairs.add((role, track))
    return pairs


def combinations(chains):
    """{(category, stage, role, standard_status): [chain, ...]} for every chain."""
    out = defaultdict(list)
    for c in chains:
        cat, stage = B.category_of(c), c['stage']
        for role, track in pairs_of(c):
            out[(cat, stage, role, track)].append(c)
    return out


def pick(members):
    """One representative: listed first, then a chain with a signature table, then id order."""
    if not members:
        return None
    ranked = sorted(members, key=lambda c: (0 if listing.is_listed(c) else 1,
                                            0 if c.get('sig_sets') else 1,
                                            c['id']))
    return ranked[0]


def text_of(html):
    return unescape(re.sub(r'<[^>]+>', ' ', html))


def page(site, lang, cid):
    pre = 'zh/' if lang == 'zh' else ''
    return (site / f'{pre}chains/{cid}/index.html').read_text(encoding='utf-8')


class ScenarioSample(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.site = built.site()
        cls.chains = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
        cls.combos = combinations(cls.chains)
        cls.home = {lang: (cls.site / ('zh/index.html' if lang == 'zh' else 'index.html')).read_text(encoding='utf-8')
                    for lang in ('en', 'zh')}
        cls.index = json.loads((cls.site / 'data/chains/index.json').read_text(encoding='utf-8'))

    def test_every_combination_has_a_representative(self):
        missing = [k for k, members in self.combos.items() if pick(members) is None]
        self.assertEqual(missing, [], 'scenario combinations with no representative chain: ' + repr(missing))
        self.assertGreaterEqual(len(self.combos), 12, 'the acceptance matrix is meant to cover the live scenarios')

    def test_a_new_combination_without_a_chain_fails(self):
        empty = dict(self.combos)
        empty[('needs_upgrade', 9, 'mainnet', 'standard')] = []
        missing = [k for k, members in empty.items() if pick(members) is None]
        self.assertEqual(missing, [('needs_upgrade', 9, 'mainnet', 'standard')])

    def test_representatives_show_table_summary_availability_agility_filters_and_language_parity(self):
        ids_in_index = {c['id'] for c in self.index['chains']}
        faults = []
        seen = set()
        for key, members in sorted(self.combos.items()):
            rep = pick(members)
            if rep is None:
                faults.append(f'{key}: no representative')
                continue
            cid = rep['id']
            if cid in seen:
                # one chain may stand for several combinations; still check it once per combination's fields
                pass
            seen.add(cid)
            pages = {lang: page(self.site, lang, cid) for lang in ('en', 'zh')}
            for lang, html in pages.items():
                shown = text_of(html)
                # signature table and summary
                rows = rep.get('sig_sets')
                if rows is None:
                    if 'class="sigtab"' in html or "class='sigtab'" in html:
                        faults.append(f'{cid} {lang}: signature table without sig_sets')
                elif len(rows) == 0:
                    if 'sigs-sum' not in html:
                        faults.append(f'{cid} {lang}: empty sig_sets but no summary line')
                else:
                    n = len(re.findall(r'<tr class="sig-r', html))
                    if n != len(rows):
                        faults.append(f'{cid} {lang}: signature table has {n} rows, data has {len(rows)}')
                    if 'sigs-sum' not in html:
                        faults.append(f'{cid} {lang}: no summary sentence')
                    sum_m = re.search(r'<p class="sigs-sum"[^>]*>(.*?)</p>', html, re.S)
                    if sum_m and not text_of(sum_m.group(1)).strip():
                        faults.append(f'{cid} {lang}: empty summary sentence')
                # availability
                cov = coverage_of(rep)
                word = (COV_ZH if lang == 'zh' else COV_EN)[cov]
                own = rep.get('test_network')  # its own experiment, not the public testnet holders know: the page says "test network" (tnSay in app.js)
                if cov == 'testnet' and own and 'public testnet' not in own['kind']['en']:
                    word = '仅独立测试网' if lang == 'zh' else 'Test network only'
                if cov == 'none' and rep.get('status_note'):
                    word = rep['status_note'][lang]  # the project reports it live and we could not confirm it: the same words as everywhere (Canton, 0.7.41)
                if word not in shown:
                    faults.append(f'{cid} {lang}: availability {word!r} not on the page')
                # agility
                ag = (AG_ZH if lang == 'zh' else AG_EN)[rep['agility']]
                if ag not in shown:
                    faults.append(f'{cid} {lang}: agility {ag!r} not on the page')
                # dates and stage agree across languages (checked below)
                if str(rep['stage']) not in shown:
                    faults.append(f'{cid} {lang}: stage {rep["stage"]} not on the page')
                if rep['last_reviewed'] not in html and B.say_date(rep['last_reviewed'], lang) not in shown:
                    faults.append(f'{cid} {lang}: check date {rep["last_reviewed"]} missing')
            # EN/ZH parity of the facts
            en, zh = pages['en'], pages['zh']
            if f'stage {rep["stage"]}' not in text_of(en).lower() and f'Stage {rep["stage"]}' not in en:
                # the badge always carries the digit
                if not re.search(rf'>{rep["stage"]}<', en):
                    faults.append(f'{cid}: English page does not show stage {rep["stage"]}')
            if not re.search(rf'>{rep["stage"]}<', zh) and str(rep['stage']) not in text_of(zh):
                faults.append(f'{cid}: Chinese page does not show stage {rep["stage"]}')
            if (rep['last_reviewed'] not in en and B.say_date(rep['last_reviewed'], 'en') not in text_of(en)) or \
               (rep['last_reviewed'] not in zh and B.say_date(rep['last_reviewed'], 'zh') not in text_of(zh)):
                faults.append(f'{cid}: check date differs or is missing across languages')
            en_rows = len(re.findall(r'<tr class="sig-r', en))
            zh_rows = len(re.findall(r'<tr class="sig-r', zh))
            if en_rows != zh_rows:
                faults.append(f'{cid}: signature table rows EN {en_rows} ZH {zh_rows}')
            # filters / search can find the chain: it is in the API index the home table reads, and the
            # home page (both languages) names it
            if cid not in ids_in_index:
                faults.append(f'{cid}: not in data/chains/index.json, so filters cannot find it')
            # listed chains are on the home table; pending-listing chains keep a page and an index entry
            if listing.is_listed(rep):
                name = rep['name']
                zh_name = rep.get('zh_name') or name
                if name not in self.home['en'] and cid not in self.home['en']:
                    faults.append(f'{cid}: English home page does not name the chain')
                if zh_name not in self.home['zh'] and name not in self.home['zh'] and cid not in self.home['zh']:
                    faults.append(f'{cid}: Chinese home page does not name the chain')
        self.assertEqual(faults, [], '\n'.join(faults))

    def test_sitemap_holds_the_designers_pages(self):
        main = (self.site / 'sitemap.xml').read_text(encoding='utf-8')
        self.assertNotIn('<sitemapindex', main)
        self.assertIn('/designers/', main)
        self.assertFalse((self.site / 'sitemap-designers.xml').exists())
        robots = (self.site / 'robots.txt').read_text(encoding='utf-8')
        self.assertIn('Sitemap:', robots)
        n_main = len(re.findall(r'<loc>', main))
        self.assertGreater(n_main, 200)
        self.assertLess(n_main, 1500)  # 0.7.25: ~1,020 with the designers pages (about 360 people, each in two languages)


if __name__ == '__main__':
    unittest.main()
