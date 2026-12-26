#!/usr/bin/env python3
"""A chain page answers four questions with facts (0.7.45, docs/stages.md "What a chain page says"), checked on a site built from the real data, both languages:

1. under its H1 stand, in this order, where it has got to, which signatures it uses, what comes next (only where there is something) and what
   happened recently; the signature sentence is the one put together from the table; the facts the page showed before are all there;
2. every title has one pattern, "X (TICKER) quantum resistance: stage 2, proposal", and fits a search result; the description says the same
   stage and never leaves out old keys on broken parameters that are still accepted;
3. no page gives a verdict (can, partly, not yet, withstand) or advice, and none shows a number of our own releases or records;
7. a link to a chain page from a list says what is behind it, never "chain page"; tables keep the name alone.

  python3 -B tests/test_chain_answer.py [built site]   (builds one when none is given)
"""
import collections
import json
import os
import re
import sys
import unittest
from html import unescape
from pathlib import Path

import built  # tests/built.py: the one built site

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import answer as ANS  # noqa: E402
import build_site as B  # noqa: E402
import listing as LST  # noqa: E402
import sigline as SGL  # noqa: E402

LANGS = (('en', ''), ('zh', 'zh/'))


def text_of(html):
    html = re.sub(r'<(script|style|svg|template)\b.*?</\1>', '', html, flags=re.S)
    return re.sub(r'\s+', ' ', unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'<span class="nb-w">([^<]*)</span>', r'\1', html)))).strip()


# what the site never says about a chain: a verdict or advice
VERDICT = re.compile(r'(?i)\b(?:can|cannot|can.t) withstand\b|quantum[- ](?:proof|safe)\b(?! \?)|\bPartly\b|\bwhat (?:you|holders) (?:should|need to) do\b|还不能抗|部分能|扛得住|能抗量子|你(?:可以|需要|应该)做什么|持币人要做什么|需要注意')


class Pages(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.site = built.site()
        cls.all = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
        cls.chains = LST.listed(cls.all)
        cls.pages = {(c['id'], lang): (cls.site / pre / 'chains' / c['id'] / 'index.html').read_text(encoding='utf-8') for c in cls.all for lang, pre in LANGS}

    def each(self, chains=None):
        """Every (chain, language, page); a failure names the page through longMessage."""
        for c in chains or self.chains:
            for lang, _ in LANGS:
                yield c, lang, self.pages[c['id'], lang]

    def test_1_the_four_questions_in_order(self):
        H = json.loads((ROOT / 'data/holders.json').read_text(encoding='utf-8'))
        for c, lang, h in self.each():
            with self.subTest(chain=c['id'], lang=lang):
                body = h[h.index('<main'):]
                self.assertEqual(len(re.findall(r'<h1\b', body)), 1)
                self.assertEqual(text_of(re.search(r'<h1[^>]*>(.*?)</h1>', body, re.S).group(1)), ANS.heading(c, lang))
                at = [body.find(f'id="{x}"') for x in ('ha-plan', 'ha-sig', 'ha-next', 'd-prog')]
                self.assertTrue(at[0] > 0 and at[1] > 0 and at[3] > 0, at)
                there = [x for x in at if x > 0]
                self.assertEqual(there, sorted(there), 'where it stands, signatures, next, recently')
                if H[c['id']].get('calls'):
                    self.assertGreater(at[2], 0, 'an official call is always shown')
                sig = text_of(re.search(r'<section class="hs" id="ha-sig">(.*?)</section>', body, re.S).group(1))
                flat = lambda x: re.sub(r'\s', '', x)
                for k, x in SGL.items(c, H[c['id']], lang):
                    self.assertIn(flat(k + x), flat(sig))

    def test_1_the_facts_shown_before_all_remain(self):
        for c, lang, h in self.each():
            t = text_of(h[h.index('<main'):])
            for x in (B.STAGE_NAMES[lang][c['stage']], c.get('ticker') or c['name']):
                self.assertIn(x.lower(), t.lower(), c['id'])
            for sel in ('id="d-algo"', 'id="d-prog"', 'id="d-ev"', 'id="d-bg"', 'class="pg-share"'):
                self.assertIn(sel, h, c['id'])
            for r in c.get('sig_sets') or []:  # a broken parameter set and old keys may not be hidden
                if r['role'] == 'legacy' or r.get('break'):
                    self.assertIn(SGL.name(r).split('(')[0], t, c['id'])

    def test_2_titles_and_descriptions(self):
        seen = collections.Counter()
        for c, lang, h in self.each(self.all):
            t = unescape(re.search(r'<title>(.*?)</title>', h).group(1))
            seen[t] += 1
            self.assertEqual(t, ANS.title(c, lang))
            self.assertLess(ANS.pixels(t), ANS.TITLE_PX + 5, f'fits a search result: {t}')
            d = unescape(re.search(r'<meta name="description" content="([^"]*)"', h).group(1))
            self.assertIn(c['last_reviewed'], d)
            if not LST.is_watch(c):
                self.assertIn(f"stage {c['stage']} (0–5)" if lang == 'en' else f"第 {c['stage']} 阶段", d)
                if any((r.get('break') or {}).get('date') and r['role'] == 'legacy' for r in c.get('sig_sets') or []):
                    self.assertRegex(d, r'publicly broken in \d{4}, are still accepted' if lang == 'en' else r'链上仍接受.*已被公开攻破')
            self.assertEqual(B.banned_words(d), [], d)
        self.assertEqual([t for t, n in seen.items() if n > 1], [])

    def test_3_no_verdict_no_advice_no_internal_numbers(self):
        for c, lang, h in self.each(self.all):
            # what a team says on X stands under its name, as its own claim
            body = re.sub(r'<details class="[^"]*prog-x".*?</details>', '', h[h.index('<main'):h.index('</main>')], flags=re.S)
            t = text_of(re.sub(r'“[^”]*”|「[^」]*」|&quot;(?:(?!&quot;)[^<])*&quot;|"[^"]*"', '', body))
            for rx in (VERDICT, re.compile(r'\bv?0\.7\.\d+\b(?=.{0,20}(?:release|version|版))|\bP\d{3}\b')):
                m = rx.search(t)
                self.assertIsNone(m, m and f"{c['id']} {lang}: …{t[max(0, m.start() - 40):m.end() + 40]}…")

    def first_sentence(self, h, lang):
        body = h[h.index('<main'):]
        m = re.search(r'<h1\b[^>]*>.*?</h1>.*?<(?:p class="lede"|dl class="hs-f")[^>]*>(.*?)</(?:p|dl)>', body, re.S)
        self.assertIsNotNone(m, 'the page says something after its title')
        return re.split(r'(?<=[.!?]) (?=[A-Z])|(?<=。)', text_of(m.group(1)))

    def test_the_12_questions(self):
        """The 12 questions we follow in search and AI answers: the page each one lands on opens with the facts asked for."""
        by = {c['id']: c for c in self.chains}
        yes = [c for c in self.chains if c['stage'] == 5]
        five, four = [c for c in self.chains if c['stage'] == 5], [c for c in self.chains if c['stage'] == 4]
        n = len(self.chains)
        page = lambda rel: (self.site / rel / 'index.html').read_text(encoding='utf-8')
        H = json.loads((ROOT / 'data/holders.json').read_text(encoding='utf-8'))
        chain = lambda cid: lambda s, lang: [self.assertIn(re.sub(r'\s', '', k + x), re.sub(r'\s', '', ' '.join(s))) for k, x in SGL.items(by[cid], H[cid], lang)]

        def the_list(s, lang):
            name = lambda c: c.get('zh_name') or c['name'] if lang == 'zh' else c['name']
            first = sorted(yes, key=lambda c: (c['name'].lower(), c['id']))[0]
            self.assertTrue(s[0].startswith(name(first) if lang == 'en' else f'主网默认用抗量子签名的有 {name(first)}'), s[0])
            for c in five:
                self.assertIn(name(c), s[0], 'the first sentence names every chain that signs post-quantum by default')
            self.assertRegex(s[0], rf'\b{len(five)} of the {n} blockchains' if lang == 'en' else rf'{n} 条区块链里共 {len(five)} 条')
            t = ' '.join(s)
            for c in four:
                (self.assertIn if ANS.has_tool(c.get('pq_tool')) else self.assertNotIn)(name(c), t)
            self.assertIn(f'That makes {len(five) + len(four)} ' if lang == 'en' else f'合计 {len(five) + len(four)} 条', t)
            # 0.7.30 (P217): one plain list, every coin written the same; what a coin's page says stands on that page
            five_names = sorted((name(c) for c in five), key=str.lower)
            got = re.match(r'(.+?) use ' if lang == 'en' else r'主网默认用抗量子签名的有 (.+?)，在本站', s[0]).group(1)
            self.assertEqual(sorted(re.split(r', | and ' if lang == 'en' else r'、', got), key=str.lower), five_names)

        def threat(s, lang):
            self.assertTrue(s[0].startswith('Quantum computers cannot break Bitcoin\'s signatures today' if lang == 'en' else '今天的量子计算机还破解不了比特币的签名'), s[0])
            self.assertRegex(s[0], r'NIST, October 2026.*large enough future one could.*BIP-360' if lang == 'en' else r'NIST，2026 年 10 月.*将来足够大的量子计算机，可以.*BIP-360')
            no = n - len(five) - len(four)
            self.assertGreater(2 * no, n, '"most" is true')
            self.assertRegex(s[1], rf'^On most of the {n} chains we list, holders cannot use post-quantum signatures today: {no} do not accept them on mainnet' if lang == 'en' else rf'^本站收录的 {n} 条链里，大多数链的持币人今天还用不上抗量子签名：{no} 条主网不接受')
            self.assertNotRegex(' '.join(s), r'(?i)\b(?:safe|secure)\b|安全')
            h = page(('zh/' if lang == 'zh' else '') + 'quantum-threat')
            for src in (B.IR8547_URL, B.BIP360_URL):  # both halves of the first sentence have their source on the page
                self.assertIn(f'href="{src}"', h)

        for q, rel, check in (('is bitcoin quantum resistant', 'chains/bitcoin', chain('bitcoin')), ('which cryptocurrencies are quantum resistant', 'quantum-resistant-blockchains', the_list),
                              ('quantum resistant blockchain list', 'quantum-resistant-blockchains', the_list), ('is ethereum quantum resistant', 'chains/ethereum', chain('ethereum')),
                              ('is solana quantum resistant', 'chains/solana', chain('solana')), ('is xrp quantum resistant', 'chains/xrp-ledger', chain('xrp-ledger')),
                              ('is cardano quantum resistant', 'chains/cardano', chain('cardano')), ('will quantum computing break bitcoin', 'quantum-threat', threat), ('is crypto quantum safe', 'quantum-threat', threat),
                              ('比特币 抗量子', 'zh/chains/bitcoin', chain('bitcoin')), ('抗量子 区块链 有哪些', 'zh/quantum-resistant-blockchains', the_list), ('量子计算能破解比特币吗', 'zh/quantum-threat', threat)):
            for r in {rel, rel[3:] if rel.startswith('zh/') else 'zh/' + rel}:  # each question's page in both languages
                with self.subTest(question=q, page=r):
                    lang = 'zh' if r.startswith('zh/') else 'en'
                    check(self.first_sentence(page(r), lang), lang)

    def test_share_never_comes_before_the_answer(self):
        """On every page that has the Share widget, something that answers the title stands before it in the HTML."""
        n = 0
        for f in self.site.rglob('index.html'):
            rel = f.parent.relative_to(self.site).as_posix()
            h = f.read_text(encoding='utf-8')
            i = h.find('<main')
            m = re.search(r'<div class="[^"]*\b(?:pg-share|share)\b', h[i:]) if i >= 0 else None
            if not m or rel.startswith('v/'):
                continue
            n += 1
            head = h[i:i + m.start()]
            self.assertIn('</h1>', head, rel)
            self.assertGreaterEqual(len(text_of(head.split('</h1>', 1)[1])), 4, f'{rel}: Share comes before anything that answers the title')
        self.assertGreater(n, 1000)

    def test_7_links_say_what_is_behind_them(self):
        for lang, pre in LANGS:
            for rel in ('quantum-resistant-blockchains', 'ml-dsa', 'quantum-threat', 'chains/dogecoin', 'chains/qrl', 'chains/bitcoin'):
                h = (self.site / pre / rel / 'index.html').read_text(encoding='utf-8')
                links = re.findall(r'<a [^>]*href="[^"]*/chains/([a-z0-9-]+)/"[^>]*>(.*?)</a>', h[h.index('<main'):h.index('</main>')], re.S)
                self.assertTrue(links, rel)
                asks = 0
                for cid, inner in links:
                    t = text_of(inner)
                    self.assertNotRegex(t, r'(?i)^(?:chain page|bitcoin page|details?|more|here|链页面|比特币页面|详情)$', f'{rel}: {cid}')
                    asks += bool(re.search(r'quantum resistance|抗量子进度', t))
                if rel == 'quantum-resistant-blockchains':  # its table of the largest coins links each by name; the row under it that repeated four of them is gone (0.7.45)
                    self.assertLessEqual({'bitcoin', 'ethereum', 'bnb-chain', 'xrp-ledger'}, {c for c, _ in links}, f'{pre}{rel}')
                elif not rel.startswith('chains/'):
                    self.assertGreaterEqual(asks, 3, f'{pre}{rel}: links in the text carry the heading of the page')
            # tables stay as they were: the name alone, no longer row on a phone
            home = (self.site / pre / 'index.html').read_text(encoding='utf-8')
            for t in re.findall(r'<table\b.*?</table>', home, re.S):
                self.assertNotRegex(text_of(t), r'quantum resistance|抗量子进度')


if __name__ == '__main__':
    if len(sys.argv) > 1 and not sys.argv[1].startswith('-'):
        os.environ['PQ_SITE'] = sys.argv.pop(1)
    unittest.main(verbosity=1)
