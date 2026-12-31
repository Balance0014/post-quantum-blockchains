#!/usr/bin/env python3
"""The answer pages (0.7.27, GEO): the questions holders type into search engines and AI assistants (stats/seo_questions.txt),
each answered by one page in its title and first paragraph, on a site built from the real data, in both languages:

- /quantum-resistant-blockchains/ (which cryptocurrencies are quantum-resistant; the list), /ml-dsa/ (blockchains using ML-DSA
  signatures) and /quantum-threat/ (the quantum computer threat to crypto holders) exist in English and Chinese, are indexable,
  in the sitemap with their language alternates, with a canonical address, a description and a link-preview image;
- the first paragraph opens with the data date and its numbers equal counts made here from data/chains.json; the lists hold
  exactly the chains counted, each linking its chain page and a source; a "Last checked" line follows the answer;
- /quantum-resistant-privacy-coins/ (0.7.31): two separate answers per coin, theft and past payments; coins not tracked named as not checked;
- their structured data parses: a FAQPage whose answer is the first paragraph word for word, and an ItemList of the chains listed;
- the home page, the questions page and the chain pages link them; llms.txt lists them;
- the chain pages link them (how a chain page answers its own question: tests/test_chain_answer.py);
- /changes/ holds every stage change of the last 90 days in its own HTML (0.7.26 acceptance #2: it showed one only after the script ran).

  python3 -B tests/test_answer_pages.py
"""
import json
import re
import sys
import unittest
from datetime import date, datetime, timedelta
from html import unescape
from pathlib import Path

import built  # tests/built.py: the one built site

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import answer as ANS  # noqa: E402
import build_site as B  # noqa: E402
import listing as LST  # noqa: E402
import sig_scatter as SIG  # noqa: E402
import steps as STEPS  # noqa: E402

O = B.ORIGIN + B.PUBLIC_BASE
LANGS = (('en', ''), ('zh', 'zh/'))
SLUGS = ('quantum-resistant-blockchains', 'ml-dsa', 'quantum-threat', 'quantum-resistant-privacy-coins')
PC = json.loads((ROOT / 'data/privacy-coins.json').read_text(encoding='utf-8'))  # /quantum-resistant-privacy-coins/ (0.7.31), dated by the day its own sources were read


def text_of(fragment):
    return re.sub(r'\s+', ' ', unescape(re.sub(r'<[^>]+>', '', fragment))).strip()


def say(d, lang):
    return B.say_date(d, lang)


class AnswerPages(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.site = built.site()
        cls.chains = LST.listed(json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains'])
        cls.asof = re.search(r'Data as of (\d{4}-\d{2}-\d{2});', (cls.site / 'llms.txt').read_text(encoding='utf-8')).group(1)
        cls.sitemap = (cls.site / 'sitemap.xml').read_text(encoding='utf-8')
        cls.n = {st: sum(1 for c in cls.chains if c['stage'] == st) for st in range(6)}

    def page(self, pre, rel):
        return (self.site / pre / rel / 'index.html').read_text(encoding='utf-8')

    def checked(self, slug, h):
        """The days the line under the answer may say. 0.7.56: the newest review among what the page lists, not the day of the site's data; the two were
        the same until 30 December, when the data moved on and none of the listed chains was read again."""
        if slug == 'quantum-resistant-privacy-coins':
            return {PC['reviewed']}
        if slug == 'quantum-resistant-blockchains':
            return {max(c['last_reviewed'] for c in self.chains if c['stage'] >= 4)}
        ids = set(re.findall(r'href="[^"]*/chains/([a-z0-9-]+)/"', h[h.index('<main'):h.index('</main>')]))
        days = [c['last_reviewed'] for c in self.chains if c['id'] in ids]
        if slug == 'quantum-threat':  # it lists NIST's dates too, read again on their own day
            days.append(next(j for j in json.loads((ROOT / 'data/authority-deadlines.json').read_text(encoding='utf-8'))['jurisdictions'] if j['id'] == 'us-nist')['checked_at'])
        return {max(days)}

    def day(self, slug):
        return PC['reviewed'] if slug == 'quantum-resistant-privacy-coins' else self.asof

    def lede(self, h):
        m = re.search(r'<p class="lede" data-desc>(.*?)</p>', h, re.S)
        self.assertIsNotNone(m, 'the answer is the first paragraph under the heading (lede, data-desc)')
        return text_of(m.group(1))

    def lds(self, h):
        return [json.loads(x) for x in re.findall(r'<script type="application/ld\+json">(.*?)</script>', h, re.S)]

    def section_items(self, h, sec):
        m = re.search(rf'<h2 id="{sec}">.*?</h2>(.*?)(?=<h2 |<p class="note-small"><a)', h, re.S)
        self.assertIsNotNone(m, f'section {sec}')
        return re.findall(r'<li>(.*?)</li>', m.group(1), re.S)

    def section_rows(self, h, sec):
        """The rows of the tables under a heading, without their column heads (0.7.56)."""
        m = re.search(rf'<h2 id="{sec}">.*?</h2>(.*?)(?=<h2 |<p class="note-small"><a)', h, re.S)
        self.assertIsNotNone(m, f'section {sec}')
        return [r for b in re.findall(r'<tbody\b[^>]*>(.*?)</tbody>', m.group(1), re.S) for r in re.findall(r'<tr\b[^>]*>(.*?)</tr>', b, re.S)]

    def test_the_plain_list_is_the_sitemap(self):
        raw = (self.site / 'pages.txt').read_bytes()
        self.assertFalse(raw.startswith(b'\xef\xbb\xbf'), 'plain UTF-8, nothing before the first address')
        got = raw.decode('utf-8').splitlines()
        self.assertEqual(got, re.findall(r'<loc>([^<]+)</loc>', self.sitemap), 'the same pages, one address a line')
        self.assertEqual(len(got), len(set(got)))
        self.assertGreater(len(got), 200)
        self.assertNotRegex('\n'.join(got), r'-vs-|/designers/[^/\s]+/|/view/', 'no page about one person or one pair')
        self.assertNotIn('pages.txt', (self.site / 'robots.txt').read_text(encoding='utf-8'))

    def test_head_sitemap_and_links(self):
        home = {lang: self.page(pre, '') for lang, pre in LANGS}
        for slug in SLUGS:
            for lang, pre in LANGS:
                with self.subTest(slug=slug, lang=lang):
                    h = self.page(pre, slug)
                    url = O + pre + slug + '/'
                    self.assertIn(f'<link rel="canonical" href="{url}">', h)
                    for hl, p in (('en', ''), ('zh-Hans', 'zh/'), ('x-default', '')):
                        self.assertIn(f'hreflang="{hl}" href="{O + p + slug}/"', h)
                    self.assertNotIn('noindex', h[:h.index('</head>')])
                    self.assertIn(f'<loc>{url}</loc>', self.sitemap)
                    desc = re.search(r'<meta name="description" content="([^"]+)"', h).group(1)
                    self.assertGreater(len(desc), 40)
                    og = re.search(r'<meta property="og:image" content="([^"]+)"', h).group(1)
                    self.assertIn(f'og/{lang}/{slug}.png', og)
                    self.assertIn(f'href="{B.PUBLIC_BASE}{pre}{slug}/"', home[lang], 'linked from the home page')
                    self.assertIn(f'{O}{pre}{slug}/', (self.site / pre / 'llms.txt').read_text(encoding='utf-8'))
                    # a dated "checked" line under the title, before the first section (0.7.60: with the minutes and Share, above the cover)
                    rest = h[h.index('<h1'):]
                    rest = rest[:rest.index('<h2')]
                    pd = re.search(r'<p class="pg-date">(.*?)</p>', rest, re.S)
                    self.assertIsNotNone(pd, 'a dated checked line under the answer')
                    says = tuple('Checked ' + say(d, 'en') if lang == 'en' else '核对于 ' + d for d in self.checked(slug, h))
                    self.assertTrue(text_of(pd.group(1)).startswith(says), f'{says}: {pd.group(1)}')
                    self.assertNotRegex(self.lede(h), r'(?i)\b(safe|secure)\b|安全', 'the answer states facts, never a safety verdict')

    def test_structured_data(self):
        for slug in SLUGS:
            for lang, pre in LANGS:
                with self.subTest(slug=slug, lang=lang):
                    h = self.page(pre, slug)
                    lds = {x['@type']: x for x in self.lds(h)}
                    faq = lds['FAQPage']
                    self.assertEqual(faq['url'], O + pre + slug + '/')
                    self.assertEqual(faq['dateModified'], self.day(slug))
                    self.assertEqual(faq['mainEntity'][0]['acceptedAnswer']['text'], self.lede(h), 'the FAQ answer is the first paragraph, word for word')
                    if slug != 'quantum-threat':
                        il = lds['ItemList']
                        self.assertEqual(il['numberOfItems'], len(il['itemListElement']))
                        for it in il['itemListElement']:
                            rel = it['url'][len(B.ORIGIN + B.PUBLIC_BASE):]
                            self.assertTrue((self.site / rel / 'index.html').is_file(), it['url'])

    def test_list_page_numbers(self):
        use, d5, total = self.n[4] + self.n[5], self.n[5], len(self.chains)
        for lang, pre in LANGS:
            with self.subTest(lang=lang):
                h = self.page(pre, 'quantum-resistant-blockchains')
                lede = self.lede(h)
                # the names in it: tests/test_chain_answer.py, test_the_12_questions
                for part in ((f': {d5} of the {total} blockchains we track, as of {say(self.asof, "en")}.', f'That makes {use} with post-quantum signatures on mainnet.') if lang == 'en' else
                             (f'，在本站跟踪的 {total} 条区块链里共 {d5} 条（截至 {self.asof}）。', f'主网能用抗量子签名的合计 {use} 条。')):
                    self.assertIn(part, lede)
                title = text_of(re.search(r'<h1>(.*?)</h1>', h, re.S).group(1))
                # 0.7.30: the question this page owns; no count in it ("29 blockchains" read as 29 plain Yes answers, and seven are Partly)
                self.assertTrue(title.startswith('Which cryptocurrencies are quantum resistant?' if lang == 'en' else '抗量子币和区块链有哪些？'), title)
                tab = text_of(re.search(r'<title>(.*?)</title>', h).group(1))  # 0.7.44: in English the words people search for
                self.assertEqual(tab, title) if lang == 'zh' else self.assertTrue(tab.startswith('Quantum resistant crypto list'), tab)
                self.assertEqual(text_of(re.search(r'<meta property="og:title" content="(.*?)"', h).group(1)), title, 'a shared link asks what the page asks')
                for sec, want in (('default', lambda c: c['stage'] == 5), ('opt-in', lambda c: c['stage'] == 4 and ANS.has_tool(c.get('pq_tool'))),
                                  ('no-wallet', lambda c: c['stage'] == 4 and not ANS.has_tool(c.get('pq_tool')))):
                    items = self.section_items(h, sec)
                    ids = sorted(c['id'] for c in self.chains if want(c))
                    self.assertEqual(len(items), len(ids), sec)
                    linked = sorted({m for li in items for m in re.findall(r'/chains/([a-z0-9-]+)/', li)})
                    self.assertEqual(linked, ids, f'{sec}: each chain once, with its page')
                    # 0.7.31: a card is the coin (logo, name, signature: its dates and sources are on its page); one to turn on says with what, with the
                    # source, and what becomes of the coins already held
                    for c in (c for c in self.chains if want(c)):
                        li = next(x for x in items if f'/chains/{c["id"]}/' in x)
                        self.assertEqual(li.count('<a '), 1 if sec == 'default' else 2, c['id'])
                        role = 'default' if c['stage'] == 5 else 'selectable'
                        for nm in SIG.short_names([r for r in c['sig_sets'] if r['role'] == role]):
                            self.assertIn(nm[lang], text_of(li))
                        if sec != 'default':
                            r = STEPS.load()['chains'][c['id']]
                            self.assertIn(r['tool'][lang], text_of(li))
                            self.assertIn(f'href="{r["tool"]["url"]}"', li)
                            old = {'in_place': ('Change the key, keep the address', '地址不变，只换密钥'), 'new_address': ('Move to a new address', '转到新地址')}
                            for k, w in old.items():
                                self.assertEqual(w[lang == 'zh'] in text_of(li), r['old_coins']['value'] in (k, 'both'), c['id'])
                # 0.7.32: the coins most readers hold open the page, by market cap, each with the stage its own page has
                top = sorted((c for c in self.chains if c.get('mcap_rank')), key=lambda c: c['mcap_rank'])[:B.LARGEST]
                items = self.section_items(h, 'largest')
                self.assertEqual([re.search(r'/chains/([a-z0-9-]+)/', li)[1] for li in items], [c['id'] for c in top])
                for c, li in zip(top, items):
                    self.assertIn(str(c['stage']), text_of(li), c['id'])
                self.assertLess(h.index('id="largest"'), h.index('id="default"'))
                # the bar: the same three groups, one number each, together the chains with these signatures on mainnet
                parts = re.findall(r'<a href="#([a-z-]+)" class="p\d" style="flex-grow:(\d+)"><b>(\d+)</b>', h)
                self.assertEqual([p[0] for p in parts], ['default', 'opt-in', 'no-wallet'])
                self.assertEqual(sum(int(p[2]) for p in parts), use)
                self.assertEqual(int(parts[0][2]), d5)
                for sec, wide, k in parts:
                    self.assertEqual((wide, int(k)), (k, len(self.section_items(h, sec))), sec)
                    self.assertRegex(text_of(re.search(rf'<h2 id="{sec}">(.*?)</h2>', h)[1]), rf'\b{k}(?: 条)?$')
                self.assertNotRegex(text_of(h[h.index('id="default"'):h.index('id="how"')]), r'\d+ B\b|n=\d', 'no parameter text in the lists')

    def test_ml_dsa_numbers(self):
        """0.7.27 acceptance: grouped by where ML-DSA itself stands on each chain, read here from its signature sets (sig_sets), not
        from the chain's stage: QRL (XMSS), Tidecoin (Falcon) and Cellframe (round-2 Dilithium) sign with something else on mainnet."""
        # a set counts as ML-DSA only when its source shows FIPS 204 ML-DSA itself; `conformance` marks one that is not shown to be (XRP Ledger's test network)
        ml = lambda r: 'ml-dsa' in r['scheme'].lower() and r.get('track') == 'std' and not r.get('conformance')
        dil = lambda r: ('dilithium' in r['scheme'].lower() or 'ml-dsa' in r['scheme'].lower()) and not ml(r)
        live_roles = ('default', 'selectable', 'validators')
        # 0.7.41: the groups agree with the chains' own pages. Canton (stage 1) stood under "on a testnet only"; Aptos stood under "planned" though its
        # page has ML-DSA-44 on its developer network since 24 December
        own_testnet = lambda c: c['stage'] >= 3 or STEPS.contract_checks(c['stage'], way.get(c['id'], {})) == 'testnet'
        named_on_testnet = lambda c: any(re.search(r'\b(?:has|on|with) ML-DSA', x) and not re.search(r'\b(?:no|not)\b', x, re.I) for m in c['milestones'] if m['type'] == 'testnet' and m.get('pq') != 'none' for x in re.split(r'(?<=[.;:])\s', m['name']))
        way = STEPS.load()['chains']
        want = {'mainnet': set(), 'testnet': set(), 'proposals': set(), 'dilithium-family': set()}
        for c in self.chains:
            rs = c.get('sig_sets') or []
            if c['stage'] >= 4 and any(ml(r) and r['role'] in live_roles for r in rs):
                want['mainnet'].add(c['id'])
            # 0.7.56: Waves is at stage 1, and its own network's record says the set has been on there since 25 December
            elif any(ml(r) and r['role'] in ('testnet', 'dedicated_testnet') and (own_testnet(c) or r['role'] == 'dedicated_testnet' and r.get('since_date')) for r in rs) or c['stage'] >= 3 and any(ml(r) for r in rs) and named_on_testnet(c):
                want['testnet'].add(c['id'])
            elif any(ml(r) for r in rs):
                want['proposals'].add(c['id'])
            elif c['stage'] >= 4 and any(dil(r) and r['role'] in live_roles for r in rs):
                want['dilithium-family'].add(c['id'])
        self.assertIn('q-bitx', want['mainnet'], '29 December: its signing code is the FIPS 204 reference code, compared file by file')
        for cid in ('qrl', 'tidecoin', 'cellframe'):
            self.assertNotIn(cid, want['mainnet'], f'{cid} does not sign with ML-DSA on mainnet')
        n = sum(len(want[k]) for k in ('mainnet', 'testnet', 'proposals'))
        L, T, P, D = (len(want[k]) for k in ('mainnet', 'testnet', 'proposals', 'dilithium-family'))
        for lang, pre in LANGS:
            with self.subTest(lang=lang):
                # 0.7.32 acceptance: this page said 44 chains and the ML-DSA card of the designers page 40, from two sources; one list now
                card = self.page(pre, 'designers').split('id="a-crystals-dilithium"')[1].split('<details class="dsc dz-who"')[0]
                # 0.7.39: the card counts them, and names what is not shown to be FIPS 204 on a line of its own (Q-BitX was in the count, marked, until its code was compared on 29 December)
                card, _, odd = card.partition('class="dz-apart"')
                chains = lambda t: set(re.findall(r'/chains/([a-z0-9-]+)/" translate="no">', t))
                self.assertEqual(chains(card), want['mainnet'] | want['testnet'] | want['proposals'])
                # 0.7.56: the card counts the same three groups as the page (BNB Chain stood under "proposed" here and on a test network there)
                groups = [chains(x) for x in re.split(r'class="dz-use(?: dz-fo)?"', card)[1:]]
                self.assertEqual(groups, [want['mainnet'], want['testnet'], want['proposals']])
                self.assertNotIn('q-bitx', chains(odd))
                self.assertLessEqual(chains(odd), want['dilithium-family'])
                h = self.page(pre, 'ml-dsa')
                lede = self.lede(h)
                self.assertIn(f'work on mainnet on {L} of the {len(self.chains)} blockchains we track; on {T} they run only on a test network, and on {P} they are proposed, in research or verification only (as of {say(self.asof, "en")})' if lang == 'en' else
                              f'主网能用 ML-DSA 签名的有 {L} 条；只在测试网的有 {T} 条；还在提案、研究，或只能验证的有 {P} 条（本站跟踪 {len(self.chains)} 条，截至 {self.asof}）', lede)
                self.assertIn(f'{L} ', text_of(re.search(r'<title>(.*?)</title>', h).group(1)), 'the number in the title is the one on mainnet')
                for sec, ids in want.items():
                    if not ids:
                        continue
                    items = self.section_rows(h, sec)
                    got = {m for li in items for m in re.findall(r'/chains/([a-z0-9-]+)/', li)}
                    self.assertEqual(got, ids, f'{sec}: exactly the chains whose ML-DSA status puts them there')
                    for li in items:
                        self.assertNotRegex(text_of(li), r'[(（][^()（）]*[(（]阶段|\(stage', 'no nested brackets around the stage')
                for c in self.chains:
                    why = next((r['conformance'][lang] for r in c.get('sig_sets') or [] if r.get('conformance') and r['role'] in live_roles), None)
                    if why and c['id'] in want['dilithium-family']:
                        li = next(x for x in self.section_rows(h, 'dilithium-family') if f"/chains/{c['id']}/" in x)
                        self.assertIn(why.lower(), text_of(li).lower(), 'the reason, from its data')
                for cid, other in (('qrl', 'XMSS'), ('tidecoin', 'Falcon')):
                    li = next(x for x in self.section_rows(h, 'testnet') if f'/chains/{cid}/' in x)
                    self.assertIn(other, text_of(li), f'{cid}: the note names the scheme its mainnet uses')
                il = next(x for x in self.lds(h) if x['@type'] == 'ItemList')
                self.assertEqual(il['numberOfItems'], n)
                self.assertIn(B.FIPS204_URL, h, 'the standard itself is linked')

    def test_no_bracket_inside_a_bracket(self):
        """0.7.27 acceptance: no line on an answer page puts a bracket inside a bracket (以太坊（阶段 2（提案））, a publisher's own
        brackets inside ours): every heading, paragraph and list item of the main content, both languages."""
        def depth(x):
            d = top = 0
            for ch in x:
                if ch in '(（':
                    d += 1
                    top = max(top, d)
                elif ch in ')）':
                    d = max(0, d - 1)
            return top
        for slug in SLUGS:
            for lang, pre in LANGS:
                h = self.page(pre, slug)
                main = h[h.index('<h1'):h.index('<footer')]
                for blk in re.findall(r'<(?:p|li|h1|h2)\b[^>]*>(.*?)</(?:p|li|h1|h2)>', main, re.S):
                    self.assertLess(depth(text_of(blk)), 2, f'{pre}{slug}: {text_of(blk)[:200]}')

    def test_threat_numbers(self):
        use, total = self.n[4] + self.n[5], len(self.chains)
        btc = next(c for c in self.chains if c['id'] == 'bitcoin')
        for lang, pre in LANGS:
            with self.subTest(lang=lang):
                h = self.page(pre, 'quantum-threat')
                lede = self.lede(h)
                nums = text_of(re.search(r'<ul class="nums">(.*?)</ul>', h, re.S).group(1))  # 0.7.56: the numbers stand on three cards under the answer
                self.assertIn(f'{total - use} of {total}' if lang == 'en' else f'{total - use} 条', nums)
                self.assertIn(f"Updated daily · {say(self.asof, 'en')[:-5]}" if lang == 'en' else f'每天更新 · {self.asof[5:]}', nums)
                fig = btc['exposure']['figure' if lang == 'en' else 'figure_zh']
                self.assertIn(re.search(r'[\d.,]+', fig).group(0), nums)
                self.assertIn(fig, h)
                self.assertIn('NIST', lede)
                self.assertIn(btc['exposure']['source_url'], h)
                self.assertIn('nvlpubs.nist.gov/nistpubs/ir/2026/NIST.IR.8547.pdf', h)

    def test_privacy_coins(self):
        slug, stage = 'quantum-resistant-privacy-coins', {c['id']: c['stage'] for c in self.chains}
        ids = [c['id'] for c in PC['coins']]
        self.assertEqual({c['id']: c['stage'] for c in PC['coins']}, {i: stage.get(i) for i in ids}, 'the answers were written at the stage the chain has now')
        everything = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
        tracked = {c['name'].lower() for c in everything}
        for n in PC['not_checked']:
            self.assertNotIn(n.lower(), tracked, 'a coin we track is answered, not listed as not checked')
        for c in PC['coins']:
            for k in ('theft', 'past'):
                self.assertTrue(c[k].get('src') or 'Not checked' in c[k]['en'], f"{c['id']}.{k}: a source, or it says we have not checked")
                for a in c[k].get('src', []):
                    self.assertNotRegex(a['href'], r'^https://(?:[\w-]+\.)*(?:x|twitter)\.com(?:/|$)', 'no answer rests on an X post')
                self.assertNotRegex(c[k]['en'], r'(?i)\b(?:safe|secure|price|invest)\b')
                self.assertNotRegex(c[k]['zh'], r'安全|后量子|价格')
            # 0.7.53: which signature spends the coins, never our guess whether they would be stolen
            self.assertNotRegex(c['theft']['en'] + c['theft']['zh'], r'(?i)\bpossible\b|steal|stolen|有可能|偷')
        for lang, pre in LANGS:
            with self.subTest(lang=lang):
                h = self.page(pre, slug)
                title, list_title = (text_of(re.search(r'<h1>(.*?)</h1>', self.page(pre, s), re.S).group(1)) for s in (slug, 'quantum-resistant-blockchains'))
                self.assertIn('privacy coins' if lang == 'en' else '隐私币', title)
                self.assertNotIn(list_title.split('？' if lang == 'zh' else '?')[0], title, 'it does not repeat the question of the list page')
                items = self.section_items(h, 'larger') + self.section_items(h, 'built-in')
                self.assertEqual(len(items), 2 * len(ids))
                t, p = ('Payments: ', 'Past payments: ') if lang == 'en' else ('付款签名：', '过去的付款：')
                for i in range(0, len(items), 2):
                    self.assertTrue(text_of(items[i]).startswith(t) and text_of(items[i + 1]).startswith(p), items[i])
                # each coin's card starts with its mark and name, linked to its own page (0.7.31: the link was a third bracket after the first answer)
                self.assertEqual(re.findall(r'<div class="qa-coin"><a class="qls-c" href="[^"]*/chains/([a-z0-9-]+)/">', h), ids)
                sec = text_of(' '.join(self.section_items(h, 'not-checked')))
                for n in PC['not_checked']:
                    self.assertIn(n, sec)
                self.assertNotRegex(sec, r'(?i)stage 0|阶段 0')
                self.assertIn(f'href="{B.PUBLIC_BASE}{pre}{slug}/"', self.page(pre, 'quantum-resistant-blockchains'))
                for i in ids:
                    self.assertIn(f'href="{B.PUBLIC_BASE}{pre}{slug}/"', self.page(pre, f'chains/{i}').split('<footer')[0], f'{i} links it')

    def test_chain_pages(self):
        for c in self.chains:
            for lang, pre in LANGS:
                self.assertIn(f'href="{B.PUBLIC_BASE}{pre}quantum-resistant-blockchains/"', self.page(pre, f"chains/{c['id']}"), c['id'])
        def more(cid):
            h = self.page('', f'chains/{cid}')
            m = re.search(r'<nav class="row-btns" aria-label="Related answers">(.*?)</nav>', h, re.S)
            self.assertIsNotNone(m, f'{cid}: the related answers under the answer card')
            return m.group(1)
        btc = more('bitcoin')
        self.assertIn(f'href="{B.PUBLIC_BASE}quantum-threat/"', btc, 'a chain with an exposed-key figure links the threat page')
        self.assertIn(f'href="{B.PUBLIC_BASE}ml-dsa/"', more('ethereum'), 'an ML-DSA chain links the ML-DSA page')
        self.assertNotIn(f'href="{B.PUBLIC_BASE}ml-dsa/"', btc)
        q = self.page('', 'questions')
        self.assertIn(f'href="{B.PUBLIC_BASE}quantum-resistant-blockchains/"', q)
        self.assertIn(f'href="{B.PUBLIC_BASE}quantum-threat/"', q)

    def test_changes_static_stage_table(self):
        hist = json.loads((ROOT / 'data/stage-history.json').read_text(encoding='utf-8'))['changes']
        listed = {c['id'] for c in self.chains}
        rel = json.loads((ROOT / 'data/release.json').read_text(encoding='utf-8'))['published_on']
        newest = max([rel] + [x['date'] for k, xs in hist.items() if k in listed for x in xs])
        lo = (date.fromisoformat(rel) - timedelta(days=90)).isoformat()
        rated = {(k, x['from'], x['to']) for k, xs in hist.items() if k in listed for x in xs if x['date'] <= newest}
        h = self.page('', 'changes')
        table = h[h.index('class="rel-days"'):]
        table = table[:table.index('</section>')]
        rows = re.findall(r'chains/([a-z0-9-]+)/".*?<b class="mono">(\d)</b> <i aria-hidden="true">→</i> <b class="mono">(\d)</b>', table, re.S)
        got = {(k, int(a), int(b)) for k, a, b in rows}
        self.assertEqual(len(rows), len(got), 'a change stands once')
        self.assertLessEqual(got, rated, 'every row is in the stage history')
        # 0.7.56: only steps the chain took itself in these 90 days, each by the day it happened and no second date
        days = re.findall(r'class="rel-d mono">.*?</span>([^<]+)</span>', table, re.S)
        self.assertEqual(len(days), len(rows), 'one date a row')
        self.assertTrue(all(re.fullmatch(r'\d{1,2} [A-Z][a-z]{2} \d{4}', x) for x in days), days)
        when = [datetime.strptime(x, '%d %b %Y').date().isoformat() for x in days]
        self.assertTrue(all(lo < x <= newest for x in when), when)
        self.assertEqual(when, sorted(when, reverse=True), 'newest first')
        # our own corrections, rules that changed and a step of last spring stay in the chain's history, not here
        for k, a, b in (('quantaureum', 2, 5), ('ozone-chain', 1, 0), ('litecoin', 1, 0), ('q-bitx', 4, 5), ('litecoin', 0, 1), ('pearl', 1, 4)):
            self.assertNotIn((k, a, b), got)


if __name__ == '__main__':
    unittest.main()
