"""The search over the updates and the posts on X (0.7.60): scripts/site/news.js in Node over the built assets/news.json.

What a reader types and what must come first. A case names what each of the first three entries has to hold (a chain, or words in the entry's own text,
in either language), so new entries do not break it; two words for one thing must give the same entries; words that only look alike must not.

  python3 -B tests/test_news_search.py
"""
import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

import built

ROOT = Path(__file__).resolve().parent.parent
RUN = r"""
const S = require(process.argv[1]); globalThis.PQSearch = S; const N = require(process.argv[2]);
const {n, chains, qs, now} = JSON.parse(require("fs").readFileSync(0, "utf8"));
n.forEach((e) => { e.c = [].concat(e.i); e.s = N.fold([e.en, e.zh, e.w, e.s].filter(Boolean).join(" | ")); });
N.find(n, "warm", {lang: "en", chains});
console.log(JSON.stringify(qs.map((q) => { const t = process.hrtime.bigint(), r = N.find(n, q, {lang: /[\u3400-\u9fff]/.test(q) ? "zh" : "en", chains, now: now || undefined});
  const k = (e) => [e.c, e.s, e.d]; return {q, ms: Number(process.hrtime.bigint() - t) / 1e6, lit: r.lit.map(k), near: r.near.map(k), also: (r.also || []).map(k), wh: r.wh ? r.wh.k : null, drop: r.drop || [], via: r.via, fix: r.fix, coins: r.coins.map((c) => c.id), none: r.none}; })));
"""
AUDIT, TEST, FALCON, MLDSA, SLH = r'审计|审核|audit', r'测试网|testnet|devnet|test network', r'falcon|fn-?dsa|猎鹰', r'ml-?dsa|dilithium|fips.?204', r'slh-?dsa|sphincs|fips.?205'
WALLET, FORK, UP, VOTE, HALT = r'钱包|wallet', r'分叉|fork', r'升级|upgrade', r'投票|表决|vot(?:e|ing)', r'停|halt|outage|paus|宕'
BUG, BROKE, PROP, ROAD, L2 = r'漏洞|\bbug|vulnerab|exploit|flaw', r'攻破|破解|broke|crack|forg|伪造', r'提案|提议|草案|proposal|draft|\bbip|\beip', r'路线图|road ?map', r'二层|layer.?2|\bl2\b|rollup'
QC, PRIV, HW = r'量子计算机|量子电脑|quantum computer', r'隐私|匿名|privacy', r'硬件钱包|冷钱包|(?:hardware|cold) wallet'
CASES = [  # typed, the coin it is about, what an entry holds
    ('审计', None, AUDIT), ('audit', None, AUDIT), ('审核', None, AUDIT), ('审计报告', None, AUDIT), ('code audit', None, AUDIT), ('which chains have audits', None, AUDIT),
    ('测试网', None, TEST), ('testnet', None, TEST), ('falcon', None, FALCON), ('猎鹰', None, FALCON), ('mldsa', None, MLDSA), ('dilithium', None, MLDSA), ('sphincs', None, SLH),
    ('V神', None, r'vitalik|v神'), ('vitalik', None, r'vitalik|v神'), ('比特币', 'bitcoin', ''), ('btc', 'bitcoin', ''), ('bitcoin', 'bitcoin', ''), ('bitcion', 'bitcoin', ''),
    ('以太坊', 'ethereum', ''), ('ethereum', 'ethereum', ''), ('etherium', 'ethereum', ''), ('solna', 'solana', ''), ('solana', 'solana', ''), ('zcahs', 'zcash', ''), ('波卡', 'polkadot', ''), ('polkadot', 'polkadot', ''), ('monero', 'monero', ''), ('门罗币', 'monero', ''),
    ('钱包', None, WALLET), ('wallet', None, WALLET), ('哪些链有钱包', None, WALLET), ('which chains have wallets', None, WALLET), ('硬件钱包', None, HW), ('hardware wallet', None, HW),
    ('硬分叉', None, FORK), ('hard fork', None, FORK), ('升级', None, UP), ('upgrade', None, UP), ('投票', None, VOTE), ('vote', None, VOTE), 
    ('停链', None, HALT), ('停机', None, HALT), ('chain halt', None, HALT), ('漏洞', None, BUG), ('bug', None, BUG), ('被攻破', None, BROKE), ('broken', None, BROKE),
    ('BIP-360', None, r'bip.?360'), ('bip360', None, r'bip.?360'), ('EIP-8141', None, r'eip.?8141'), ('隐私币', None, PRIV), ('privacy coin', None, PRIV), ('路线图', None, ROAD), ('roadmap', None, ROAD),
    ('二层', None, L2), ('layer 2', None, L2), ('naoris', 'naoris', ''), ('量子计算机', None, QC), ('quantum computer', None, QC),
    ('以太坊 钱包', 'ethereum', WALLET), ('ethereum wallet', 'ethereum', WALLET), ('solana testnet', 'solana', TEST), ('sol 测试网', 'solana', TEST), ('比特币 提案', 'bitcoin', PROP), ('bitcoin proposal', 'bitcoin', PROP),
    ('比特币什么时候升级', 'bitcoin', UP), ('when will bitcoin upgrade', 'bitcoin', UP), ('以太坊最近怎么样', 'ethereum', ''), ('what is new with ethereum', 'ethereum', ''),
]
SAME = [('索拉纳', 'solana'), ('姨太', 'ethereum'), ('哈希图', 'hedera'), ('审计', 'audit'), ('测试网', 'testnet'), ('falcon', '猎鹰'), ('ML-DSA', 'dilithium'), ('投票', 'vote'), ('路线图', 'roadmap'), ('二层', 'layer 2'), ('以太坊 钱包', 'ethereum wallet'), ('比特币什么时候升级', 'when will bitcoin upgrade'), ('停链', 'halt'), ('bip360', 'BIP-360')]
APART = [('ledger', '硬件钱包'), ('coinbase', '币安'), ('路线图', '计划')]  # not one thing: neither may bring the other's entries as a similar wording


def ask(n, chains, qs, now=None):
    out = subprocess.run(['node', '-e', RUN, str(ROOT / 'scripts/site/search.js'), str(ROOT / 'scripts/site/news.js')],
                         input=json.dumps({'n': n, 'chains': chains, 'qs': qs, 'now': now}), capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


@unittest.skipUnless(shutil.which('node'), 'node is not installed')
class NewsSearch(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        site = built.site()
        chains = json.loads((site / 'assets/find.json').read_text(encoding='utf-8'))
        n = json.loads((site / 'assets/news.json').read_text(encoding='utf-8'))['n']
        cls.n, qs = n, sorted({c[0] for c in CASES} | {x for p in SAME + APART for x in p} | {'qwxzvkj', '停机', ''})
        cls.chains, cls.r = chains, {x['q']: x for x in ask(n, chains, qs)}

    def test_the_first_three_are_about_what_was_typed(self):
        for q, coin, rx in CASES:
            r = self.r[q]; top = (r['lit'] + r['near'] + r['also'])[:3]
            with self.subTest(q=q):
                self.assertTrue(top, 'something is found')
                for c, s, d in top:
                    self.assertTrue(coin is None or coin in c, f'{d} {c}')
                    self.assertRegex(s, rx or '.', d)

    def test_two_words_for_one_thing_give_the_same_entries(self):
        for a, b in SAME:
            got = [{(e[2], e[1]) for e in self.r[x]['lit'] + self.r[x]['near']} for x in (a, b)]
            self.assertTrue(got[0], a)
            self.assertEqual(got[0], got[1], f'{a} / {b}')

    def test_words_that_only_look_alike_stay_apart(self):
        for a, b in APART:
            self.assertNotIn(b, self.r[a]['via']); self.assertNotIn(a, self.r[b]['via'])

    def test_newest_first_and_the_words_as_typed_before_the_similar_ones(self):
        for q, r in self.r.items():
            for k in ('lit', 'near'):
                days = [e[2] for e in r[k]]
                self.assertEqual(days, sorted(days, reverse=True), f'{q} {k}')
        self.assertTrue(self.r['audit']['via'] == [] or 'audit' not in self.r['audit']['via'])

    def test_the_similar_word_named_can_be_read_on_the_page(self):
        for q, r in self.r.items():
            if not re.search(r'[㐀-鿿]', q):
                self.assertEqual([x for x in r['via'] if re.search(r'[㐀-鿿]', x)], [], q)

    def test_dots_a_year_alone_and_what_stands_in_the_way(self):
        """0.7.64: "strk 2026.1" said "nothing found" in small print. A date with dots is a date; when nothing fits, the search says what each condition keeps out."""
        day = max(e['d'] for e in self.n if len(e['d']) == 10); y, m, d = day.split('-')
        r = {x['q']: x for x in ask(self.n, self.chains, [day, f'{y}.{m}.{d}', f'{int(m)}.{d}', f'{y}-{m}', f'{y}.{int(m)}', y, 'strk 2026.1', 'aptos 8.1', 'strk 账户 2025', 'qwxzvkj', 'qwxzvkj 2026.1'])}
        got = lambda q: [(e[2], e[1]) for e in r[q]['lit']]
        self.assertTrue(got(day)); self.assertEqual(got(day), got(f'{y}.{m}.{d}')); self.assertEqual(got(f'{y}-{m}'), got(f'{y}.{int(m)}'))
        self.assertTrue(set(got(day)) <= set(got(f'{int(m)}.{d}'))); self.assertTrue(got(y)); self.assertTrue(all(e[0].startswith(y) for e in got(y)))
        s = r['strk 2026.1']; self.assertTrue(s['none']); self.assertEqual(s['wh'], {'y': 2026, 'm': 1}); self.assertEqual([x['what'] for x in s['drop']], ['when'])
        mine = [e['d'] for e in self.n if 'starknet' in ([e['i']] if isinstance(e['i'], str) else e['i'])]
        self.assertEqual((s['drop'][0]['first'], s['drop'][0]['last']), (min(mine), max(mine)))
        self.assertIsNone(r['aptos 8.1']['wh'], 'a version number is no day')
        self.assertEqual((r['qwxzvkj']['none'], r['qwxzvkj']['drop']), (True, [])); self.assertTrue(all(x['n'] for q in r for x in r[q]['drop']))

    def test_a_time_as_people_write_it_keeps_that_time_s_entries(self):
        """0.7.63: "12-29" found nothing. Every way to write a day gives the entries of that day; with a word or a coin beside it, those of them that have it."""
        days = [e['d'] for e in self.n if len(e['d']) == 10]
        top = max(set(days), key=days.count)
        y, m, d = top.split('-')
        en = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][int(m) - 1]
        same = [top, f'{int(m)}月{int(d)}日', f'{int(m)} 月 {int(d)} 日', f'{y}年{int(m)}月{int(d)}日', f'{m}-{d}', f'{int(m)}/{int(d)}', f'{en} {int(d)}', f'{int(d)} {en}', f'{en[:3]} {int(d)}, {y}']
        month = [f'{y}-{m}', f'{y}年{int(m)}月', f'{en} {y}']
        r = {x['q']: x for x in ask(self.n, self.chains, same + month + ['昨天', 'yesterday', '这周', f'{y}-{m} falcon', f'{int(m)}月 审计', 'bip-360', 'eip-8141', 'fips 204'], now=top + 'T12:00:00')}
        for q in same:
            self.assertEqual({x[2] for x in r[q]['lit']}, {e['d'] for e in self.n if e['d'][4:] == top[4:] and (y not in q or e['d'] == top)}, q)
            self.assertFalse(r[q]['none'], q)
        for q in month:
            self.assertEqual(len(r[q]['lit']), sum(e['d'][:7] == f'{y}-{m}' for e in self.n), q)
        self.assertEqual(len(r['yesterday']['lit']), len(r['昨天']['lit']))
        self.assertGreaterEqual(len(r['这周']['lit']), len(r[top]['lit']))
        import datetime
        noon = datetime.date.fromisoformat(top)
        monday, week = noon - datetime.timedelta(noon.weekday()), noon - datetime.timedelta(6)  # "this week" starts on Monday, "the past week" is seven days
        for q, first in (('本周', monday), ('this week', monday), ('最近一周', week), ('past week', week)):
            got = ask(self.n, self.chains, [q], now=top + 'T12:00:00')[0]['lit']
            self.assertEqual({x[2] for x in got}, {e['d'] for e in self.n if e['d'] >= first.isoformat() and len(e['d']) == 10}, q)
        for q in (f'{y}-{m} falcon', f'{int(m)}月 审计'):
            self.assertTrue(r[q]['lit'], q)
            self.assertTrue(all(x[2][5:7] == m for x in r[q]['lit']), q)
        for q in ('bip-360', 'eip-8141', 'fips 204'):  # numbers that are no days
            self.assertGreater(len({x[2] for x in r[q]['lit']}), 1, q)

    def test_a_word_nothing_has_says_so(self):
        self.assertTrue(self.r['qwxzvkj']['none'])
        self.assertEqual(self.r['bitcion']['fix'][0][0], 'bitcion')

    def test_it_answers_between_two_letters(self):
        self.assertLess(max(r['ms'] for r in self.r.values()), 60)

    def test_every_entry_has_both_languages_a_day_and_a_source(self):
        self.assertGreater(len(self.n), 700)
        for e in self.n:
            self.assertTrue(e['en'] and e['zh'] and re.match(r'\d{4}', e['d']) and e['u'].startswith('http'), e)


if __name__ == '__main__':
    unittest.main()
