#!/usr/bin/env python3
"""A chain page answers the question it was found for at once (0.7.30), checked on a site built from the real data, both languages:

1. its H1 is the question people type, the first text after it is the answer (Yes, Partly or Not yet) with the day and the reason,
   and no share button, card text or badge comes before that answer in the HTML; the facts the page showed before are all there;
2. every title has one pattern, "Is X (TICKER) quantum resistant? <answer> (Mon YYYY)", with no stage name and no day, fits a search
   result, and gives the same answer as the page (XRP Ledger's asks for XRP, the name people type: ANS.ASKED_AS);
3. three short answers under their own headings: which signature it uses now, the plan and its timing, what a holder can do now.
   What the page says there is the chain's own; where the data has nothing, one short line says so;
4. (tests/test_search_answers.py, test_one_page_owns_each_question)
7. a link to a chain page from another chain page or a list says what is behind it, never "chain page"; tables keep the name alone.

The answers come from one rule, scripts/answer.py, checked here case by case and against the data.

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

LANGS = (('en', ''), ('zh', 'zh/'))


def text_of(html):
    html = re.sub(r'<(script|style|svg|template)\b.*?</\1>', '', html, flags=re.S)
    return re.sub(r'\s+', ' ', unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'<span class="nb-w">([^<]*)</span>', r'\1', html)))).strip()


class Rule(unittest.TestCase):
    """The written rule, case by case: a wrong or overstated answer is the worst failure of this page."""

    def test_the_rule(self):
        for want, args in (('yes', (5,)), ('partly', (5, True)), ('partly', (4,)), ('partly', (4, True)), ('no', (3,)), ('no', (2,)), ('no', (1,)), ('no', (0,)),
                           ('pending', (5, False, True)), ('pending', (4, False, True))):
            self.assertEqual(ANS.verdict(*args), want, args)
        self.assertEqual([ANS.has_tool(t) for t in ({'use': 'wallet'}, {'use': 'command'}, {'use': 'sdk'}, {}, None)], [True, True, False, False, False])

    def test_a_partly_reason_names_the_limit(self):
        """"Partly" alone, or with a vague reason, would oversell: at stage 4 the reason names the wallet, the command line, developer
        tools only or that none is confirmed, and it fits what is recorded (pq_tool)."""
        H = json.loads((ROOT / 'data/holders.json').read_text(encoding='utf-8'))
        for c, k in ANS.rows():
            a = H[c['id']]['answer']
            if c['stage'] != 4:
                continue
            with self.subTest(chain=c['id']):
                self.assertEqual(k, 'partly')
                self.assertTrue(ANS.limited(a), a)
                self.assertNotRegex(H[c['id']]['today']['en'], r'^Yes\b', 'under "Partly" no line says Yes')
                self.assertNotRegex(H[c['id']]['today']['zh'], r'^(?:能|可以)[，：。]')
                use = (c.get('pq_tool') or {}).get('use')
                if use == 'command':
                    self.assertRegex(a['en'], r'(?i)command'); self.assertIn('命令', a['zh'])
                elif use == 'sdk':
                    self.assertRegex(a['en'], r'(?i)only a developer|SDK'); self.assertRegex(a['zh'], r'只核实到.*(?:SDK|开发)')
                elif not use:
                    self.assertRegex(a['en'], r'(?i)\bno (?:official )?wallet|does not|unaudited.*not for mainnet'); self.assertRegex(a['zh'], r'没核实到|没有官方钱包|不支持|不要用于主网')
        self.assertFalse(ANS.limited({'en': 'Accounts can opt in; the old key stays the default.', 'zh': '账户可以自选；默认仍是旧密钥。'}))

    def test_each_answer_agrees_with_the_data(self):
        for c, k in ANS.rows():
            with self.subTest(chain=c['id']):
                if k == 'yes':
                    self.assertEqual(c['stage'], 5)
                    self.assertNotIn('broken', c.get('algo_chips') or [])
                if k == 'partly' and c['stage'] == 4:
                    self.assertTrue(c['pq_mainnet_since'], 'live on mainnet since a recorded day')
                if c['stage'] < 4:
                    self.assertEqual(k, 'no')
        self.assertTrue(any(k == 'partly' for _, k in ANS.rows()) and any(k == 'yes' for _, k in ANS.rows()))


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

    def test_1_question_then_answer_then_the_rest(self):
        for c, lang, h in self.each(self.all):
            k = ANS.of_chain(c)
            body = h[h.index('<main'):]
            self.assertEqual(len(re.findall(r'<h1\b', body)), 1)
            m = re.search(r'<h1[^>]*>(.*?)</h1>\s*<p class="ans a-(\w+)">(.*?)</p>', body, re.S)
            self.assertIsNotNone(m, 'the answer is the element right after the H1')
            self.assertEqual(text_of(m.group(1)), ANS.question(c, lang))
            self.assertEqual(m.group(2), k)
            ans = text_of(m.group(3))
            day = c['last_reviewed'] if lang == 'zh' else B.say_date(c['last_reviewed'], 'en')
            word = ANS.WORDS[k][lang]
            self.assertTrue(ans.startswith(f'{word} , checked {day} : ' if lang == 'en' else word), ans)
            self.assertIn(day, ans)
            head = h[h.index('<h1'):h.index('class="card answer')]
            self.assertEqual(text_of(re.sub(r'<div class="pg-share">.*', '', head, flags=re.S)).count(day), 1, 'the day it was checked is said once at the top')
            # nothing about sharing before the answer, in the page or in its text
            before = body[:m.end()]
            self.assertNotRegex(before, r'class="[^"]*\b(?:share|share-pop|pg-share|embx|cite)\b')
            self.assertNotRegex(text_of(before), r'(?i)\bshare\b|ready-made|copy|badge|分享|复制|徽章')
            self.assertLess(len(text_of(before)), 330 if lang == 'en' else 170, 'the answer is among the first words of the page')
            self.assertEqual(B.banned_words(ans), [], ans)
            self.assertNotRegex(ans, r'(?i)\b(?:safe|secure|price|invest\w*|buy|sell)\b|安全|后量子|价格|投资')

    def test_1_the_facts_shown_before_all_remain(self):
        views = {v['id']: v['steps'] for v in B.site_views()[4]}
        for c, lang, h in self.each():
            t = text_of(h[h.index('<main'):])
            facts = [B.STAGE_NAMES[lang][c['stage']], c.get('ticker') or c['name']]
            self.assertTrue(all(f.lower() in t.lower() for f in facts), facts)
            for sel in ('class="card answer', 'id="d-algo"', 'id="d-prog"', 'id="d-ev"', 'id="d-bg"', 'id="holders"', 'class="pg-share"', 'data-ref="cat.'):
                self.assertIn(sel, h)
            flat = lambda x: re.sub(r'\d{4}-\d\d-\d\d|\d{1,2} [A-Z][a-z]{2} \d{4}|[\s↗]+', '', x)  # the page writes its dates its own way
            # 0.7.31: the present step's sentence (scripts/steps.py: the stage sentence, without the day that stands in front of it)
            now = next(r for r in views[c['id']] if r['k'] == 'now')
            for p in now['parts']:
                self.assertIn(flat(p[lang]), flat(t), 'why it is at this stage')

    def test_2_titles(self):
        seen = collections.Counter()
        for c, lang, h in self.each():
            t = unescape(re.search(r'<title>(.*?)</title>', h).group(1))
            seen[t] += 1
            d, k = c['last_reviewed'], ANS.of_chain(c)
            if lang == 'en' and c['id'] in ANS.ASKED_AS:  # 0.7.44: the question as people search for it, the chain's name with the answer
                self.assertEqual(t, f"Is {ANS.ASKED_AS[c['id']]} quantum resistant? {c['name']}: {ANS.WORDS[k]['en'][0].lower()}{ANS.WORDS[k]['en'][1:]} ({ANS.month(d, 'en')})")
                self.assertLess(ANS.pixels(t), ANS.TITLE_PX + 5, 'it fits a search result')
                continue
            pat = (r'^Is (.+?) quantum resistant\? (Yes|Partly|Not yet) \(([A-Z][a-z]{2} \d{4})\)$' if lang == 'en' else r'^(.+?) ?能抗量子吗？(能|部分能|还不能)（(\d{4} 年 \d{1,2} 月)）$')
            m = re.match(pat, t)
            self.assertIsNotNone(m, t)
            self.assertIn(m.group(1), (ANS.full_name(c, lang), ANS.full_name(dict(c, ticker=''), lang)))
            self.assertEqual(m.group(2), ANS.WORDS[k][lang], 'the title gives the page\'s answer')
            self.assertIn(f'a-{k}">', h)
            self.assertEqual(m.group(3), ANS.month(d, lang))
            self.assertLess(ANS.pixels(t), ANS.TITLE_PX + 5, 'it fits a search result')
            self.assertNotRegex(t, r'(?i)\bstage\b|阶段|\b\d{1,2} [A-Z][a-z]{2} \d{4}|\d{4}-\d{2}-\d{2}')
            for name in B.STAGE_NAMES[lang].values() if isinstance(B.STAGE_NAMES[lang], dict) else B.STAGE_NAMES[lang]:
                self.assertNotIn(f' {name}'.lower(), t.lower())
        self.assertEqual([t for t, n in seen.items() if n > 1], [])

    def test_3_three_short_answers_from_the_chains_own_data(self):
        holders = json.loads((ROOT / 'data/holders.json').read_text(encoding='utf-8'))
        lines = {'en': collections.Counter(), 'zh': collections.Counter()}
        for c, lang, h in self.each():
            # 0.7.31: the plan is the steps (tests/test_chain_steps.py); under them the signature and what a holder does
            secs = dict(re.findall(r'<section class="hs" id="(ha-\w+)">(.*?)</section>', h, re.S))
            self.assertEqual(list(secs), ['ha-sig', 'ha-act'] + ['ha-sq'] * (lang == 'en'))
            self.assertNotRegex(' '.join(re.findall(r'<h[1-3]\b.*?</h[1-3]>|"name": ?"[^"]*"', h, re.S)), r'量子安全吗')  # Chinese pages do not ask it
            self.assertNotRegex(h, r'What can an? ')
            for k, s in secs.items():
                self.assertRegex(s, r'^<h2>.+?</h2><div class="hs-b">', k)
                self.assertGreater(len(text_of(s.split('</h2>')[1])), 4, f'{k}: an answer or a line saying there is none')
            sig = text_of(secs['ha-sig'])
            if re.search(r'\breports\b', holders[c['id']]['answer']['en']):  # the project says it is live and we have not read it: no box may say it is not deployed
                box = text_of(h[h.index('class="card answer'):h.index('id="holders"')])
                self.assertNotRegex(box, r'not deployed|None yet|未部署|尚无')
                self.assertRegex(box, r'no reading of the network|no open interface|没有读到|没有公开接口')
            if [x for x in c.get('extra_sources', []) if isinstance(x, dict) and "Ethereum's signing code" in x.get('label', '')]:  # inferred, not the project's own statement
                self.assertRegex(sig, r"EVM-compatible; Ethereum's client|兼容 EVM；以太坊客户端", 'the page says the signature is inferred')
            self.assertIn(holders[c['id']]['signs'][lang].split(' ')[0], sig, 'the signature in use is named')
            self.assertNotRegex(sig, r'not in our sources|not named in our sources|出处里没有', 'every chain names its scheme')
            for k in ('ha-sig', 'ha-act'):
                for p in re.findall(r'<(?:p|li)\b[^>]*>(.*?)</(?:p|li)>', secs[k].split('</h2>')[1], re.S):
                    t = text_of(p)
                    if len(t) > (45 if lang == 'en' else 20):
                        lines[lang][t] += 1
        # a long line that many chain pages share word for word is filler, not an answer about this chain (up to four chains may have the
        # same plain fact, "the documentation describes no post-quantum signature option")
        for lang in lines:
            self.assertEqual([(t, n) for t, n in lines[lang].items() if n > 4 and not re.match(r'(?:Source|Where we looked|出处|查过的地方)', t)], [], lang)

    def test_3b_the_questions_a_holder_asks(self):
        """0.7.31: under "What can X holders do now?", each recorded question with its answer in whole sentences and its source."""
        holders = json.loads((ROOT / 'data/holders.json').read_text(encoding='utf-8'))
        n = 0
        for c, lang, h in self.each():
            act = re.search(r'<section class="hs" id="ha-act">(.*?)</section>', h, re.S).group(1)
            blocks = re.findall(r'<div class="ask"><h3>(.*?)</h3><div class="ask-a">(.*?)</div></div>', act, re.S)
            asks = holders[c['id']].get('asks') or []
            self.assertEqual(len(blocks), len(asks), c['id'])
            for (q, body), a in zip(blocks, asks):
                n += 1
                self.assertTrue(text_of(q).endswith('？' if lang == 'zh' else '?'), q)
                shown = re.sub(r'\s', '', text_of(re.sub(r'<span class="ask-src">.*?</span>', '', body)))
                self.assertEqual(shown, re.sub(r'\s', '', a[lang]))
                self.assertEqual(re.findall(r'<a class="bp-src" href="([^"]+)"', body), [s['url'] for s in a['src']])
        self.assertGreaterEqual(n, 2 * 9 * 2, 'nine chains, two languages')

    def first_sentence(self, h, lang):
        body = h[h.index('<main'):]
        m = re.search(r'<h1\b[^>]*>.*?</h1>\s*(?:<p class="qls-lead">.*?</nav><div class="qls-r"><details class="dsc qls-txt"><summary>.*?</summary>)?<p class="(?:ans [^"]*|lede)"[^>]*>(.*?)</p>', body, re.S)  # 0.7.31: on the list page the picture of the three groups comes first, then the sentence it shows
        self.assertIsNotNone(m, 'the answer is the first thing after the title')
        before = body[:m.end()]
        self.assertNotRegex(before, r'class="[^"]*\b(?:share|share-b|share-pop|pg-share|embx|cite)\b')
        return re.split(r'(?<=[.!?]) (?=[A-Z])|(?<=。)', text_of(m.group(1)))

    def test_the_12_questions(self):
        """The 12 questions we follow in search and AI answers: the first sentence of the page each one lands on answers it."""
        by = {c['id']: c for c in self.chains}
        yes = [c for c in self.chains if ANS.of_chain(c) == 'yes']
        five, four = [c for c in self.chains if c['stage'] == 5], [c for c in self.chains if c['stage'] == 4]
        n = len(self.chains)
        page = lambda rel: (self.site / rel / 'index.html').read_text(encoding='utf-8')
        chain = lambda cid: lambda s, lang: self.assertTrue(s[0].startswith(ANS.WORDS[ANS.of_chain(by[cid])][lang]), s[0])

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
                    asks += bool(re.search(r'quantum resistant\?|能抗量子吗', t))
                self.assertGreaterEqual(asks, 3, f'{pre}{rel}: links in the text ask the question the page answers')
            # tables stay as they were: the name alone, no longer row on a phone
            home = (self.site / pre / 'index.html').read_text(encoding='utf-8')
            for t in re.findall(r'<table\b.*?</table>', home, re.S):
                self.assertNotRegex(text_of(t), r'quantum resistant\?|能抗量子吗')


if __name__ == '__main__':
    if len(sys.argv) > 1 and not sys.argv[1].startswith('-'):
        os.environ['PQ_SITE'] = sys.argv.pop(1)
    unittest.main(verbosity=1)
