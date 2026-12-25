#!/usr/bin/env python3
"""What people search for and AI assistants quote (12-16), on a site built from the real data, in both languages:

- the home page answers "How many major chains can use post-quantum signatures today?" in one visible block (0.7.30: which ones is the
  list page's question, /quantum-resistant-blockchains/; three pages competed for it), one sentence and the names (0.7.28; the
  full answer with the all-chains count, Bitcoin, Ethereum and the date is in llms.txt), and its FAQPage says exactly what that
  block says; every number equals the count of the data;
- every chain page answers the question a searcher types ("Is Bitcoin quantum safe?") in its English FAQ with facts,
  word for word as the page shows it, and never calls the chain safe or secure;
- /view/ is the status list, canonical to the list page and out of the sitemap: its intro opens with the date, every chain once in the group of what a holder can do, no ranking;
- llms.txt and zh/llms.txt open with short answers whose numbers equal the data, and keep the licence and the citation lines;
- the sitemap lists only pages the build has, that are indexable, whose canonical is the listed address; each with a unique title
  and description, a lastmod day and its language alternates; no page about one designer or one pair of chains is in it; /compare/ itself carries a static summary.

  python3 -B tests/test_search_answers.py
"""
import itertools
import json
import re
import subprocess
import sys
import unittest
import xml.etree.ElementTree as ET
from html import unescape
from pathlib import Path

import built  # tests/built.py: the one built site

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
sys.path.insert(0, str(ROOT / 'tests'))
import build_site as B  # noqa: E402
import embeds as E  # noqa: E402
from test_seo_head import blocks, meta, shown  # noqa: E402

O = B.ORIGIN + B.PUBLIC_BASE
LANGS = (('en', ''), ('zh', 'zh/'))


def read(site, rel):
    return (site / rel / 'index.html').read_text(encoding='utf-8')


def shown_lines(fragment, lang, tight=False):
    """The lines of an answer block as a reader sees them: each <p> is a line, each <ul> a row of names (joined without a
    space in Chinese), lines joined by one space: the text the page's FAQPage must equal."""
    out = []
    for m in re.finditer(r'<ul[^>]*>(.*?)</ul>|<p[^>]*>(.*?)</p>', fragment, re.S):
        if m.group(1) is not None:
            out.append(('' if lang == 'zh' else ' ').join(re.sub(r'<[^>]+>', '', x).strip() for x in re.findall(r'<li>(.*?)</li>', m.group(1), re.S)))
        else:
            out.append(text_of(m.group(2)))
    return ('' if tight and lang == 'zh' else ' ').join(out)


def text_of(html_fragment):
    html_fragment = re.sub(r'<span class="nb-w">([^<]*)</span>', r'\1', html_fragment)  # a hyphenated name kept on one line (zhKeep) is part of its sentence
    return re.sub(r'\s+', ' ', unescape(re.sub(r'<[^>]+>', ' ', html_fragment))).strip()


class SearchAnswers(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.site = built.site()
        sys.path.insert(0, str(ROOT / 'scripts'))
        import listing as LST
        # the chains the site counts and lists: those on the watchlist (scripts/listing.py) are in no total, table or sitemap
        cls.chains = LST.listed(json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains'])
        sm = (cls.site / 'sitemap.xml').read_text(encoding='utf-8')
        cls.sm_text = sm
        # 0.7.25: one sitemap.xml with every indexable page, the designers pages included (no second file)
        cls.urls_main = re.findall(r'<loc>([^<]+)</loc>', sm)
        cls.urls = cls.urls_main
        cls.asof = re.search(r'Data as of (\d{4}-\d{2}-\d{2});', (cls.site / 'llms.txt').read_text(encoding='utf-8')).group(1)
        n = {st: sum(1 for c in cls.chains if c['stage'] == st) for st in range(6)}
        cls.n = n
        cls.use = n[4] + n[5]

    # --- the home page ---
    def test_home_answer_is_visible_and_the_faq_says_the_same(self):
        for lang, pre in LANGS:
            with self.subTest(lang=lang):
                page = read(self.site, pre.rstrip('/'))
                faqs = [b for b in blocks(page) if b['@type'] == 'FAQPage']
                self.assertEqual(len(faqs), 1)
                (q,) = faqs[0]['mainEntity']
                block = re.search(r'<div class="fig hq-ans">.*?</section>', page, re.S).group(0)
                self.assertEqual(text_of(re.search(r'<h2[^>]*>(.*?)</h2>', block, re.S).group(1)), q['name'])
                self.assertEqual(shown_lines(block.split('</h2>')[1].split('<p class="hq-go">')[0], lang, tight=True), q['acceptedAnswer']['text'])
                self.assertEqual(faqs[0]['dateModified'], self.asof)
                self.assertEqual(q['name'], 'How many major chains can use post-quantum signatures today?' if lang == 'en' else '主流链里，今天有几条能用抗量子签名？')
                self.assertLessEqual(len(re.findall(r'class="fig hq-ans"', page)), 1, 'one compact block, no more')

    def test_home_answer_numbers_equal_the_data(self):
        """0.7.28 (老板 12-21 "做减法"): the home card, and so its FAQ, is the one sentence and the names; the all-chains count, where
        Bitcoin and Ethereum stand and the date are in the full answer, which llms.txt keeps (checked here) and the answer page gives."""
        views = B.site_views()[4]
        major = sorted((v for v in views if v['rank'] is not None and v['category'] == 'needs_upgrade'), key=lambda v: v['rank'])
        usable = [v for v in major if v['stage'] >= 4]
        llms = (self.site / 'llms.txt').read_text(encoding='utf-8')
        for lang, pre in LANGS:
            card = next(b for b in blocks(read(self.site, pre.rstrip('/'))) if b['@type'] == 'FAQPage')['mainEntity'][0]['acceptedAnswer']['text']
            nm = lambda v: v['zh_name'] if lang == 'zh' and v['zh_name'] else v['name']
            with self.subTest(lang=lang):
                for v in usable:
                    self.assertIn(nm(v), card)
                self.assertNotIn('Counting all' if lang == 'en' else '全部', card, 'the home card is one sentence and the names')
                if lang == 'en':
                    self.assertTrue(card.startswith(f'Of the {len(major)} major chains that need upgrading, {len(usable)} offer post-quantum signatures on mainnet:'), card)
                else:
                    self.assertTrue(card.startswith(f'需要升级的 {len(major)} 条主流链里，{len(usable)} 条的主网能用抗量子签名：'), card)
                    continue  # llms.txt is English
                a = next(x for x in llms.split('\n') if x.startswith('- How many major chains can use post-quantum signatures today? '))
                self.assertIn(f'Of the {len(major)} major chains that need upgrading, {len(usable)} offer post-quantum signatures on mainnet:', a)
                self.assertIn(f'Counting all {len(self.chains)} chains, {self.use} do: {self.n[5]} by default, {self.n[4]} opt-in.', a)
                self.assertIn(f'Data as of {B.say_date(self.asof, "en")}.', a)
                for v in usable:
                    self.assertIn(nm(v), a)
                for v in major[:2]:
                    self.assertIn(f'stage {v["stage"]}', a)
                    self.assertIn(nm(v), a)

    def test_home_answer_stays_inside_the_size_limit(self):
        subprocess.run([sys.executable, '-B', str(ROOT / 'tests/test_page_size.py'), str(self.site)], check=True, stdout=subprocess.DEVNULL)

    # --- the chain pages ---
    def test_chain_faq_answers_the_searchers_question_with_facts(self):
        for c in self.chains:
            for lang, pre in LANGS:
                with self.subTest(chain=c['id'], lang=lang):
                    page = read(self.site, f"{pre}chains/{c['id']}")
                    qs = next(b for b in blocks(page) if b['@type'] == 'FAQPage')['mainEntity']
                    if lang == 'zh':  # 0.7.30: not asked in Chinese; the page does not use the word 安全 for it
                        self.assertFalse([q for q in qs if '安全' in q['name'] + q['acceptedAnswer']['text']])
                        continue
                    q, = [q for q in qs if 'quantum safe?' in q['name']]
                    nm = c['name']
                    # a long name is put first ("X: is it quantum safe?") so the question and the page heading do not share 30 characters
                    self.assertIn(q['name'], (f'Is {nm} quantum safe?', f'{nm}: is it quantum safe?'))
                    a = q['acceptedAnswer']['text']
                    self.assertIn(a, shown_lines(re.search(r'<h2>' + re.escape(q['name']) + r'</h2>\s*<div class="hs-b">(.*?)</div>', re.sub(r'<span class="nb-w">([^<]*)</span>', r'\1', page.replace('\xa0', ' ')), re.S).group(1), lang, tight=True))
                    if c['stage']:  # stage 0 says that no public plan has been found instead
                        self.assertRegex(a, rf"stage (?:stays at )?{c['stage']} ?\(|stage {c['stage']}\b")
                    else:
                        self.assertIn('no public plan found', a)
                    # facts, never a verdict: the word is in the question only (and in the denial "not a security rating")
                    self.assertEqual(B.banned_words(a), [], a)
                    self.assertNotRegex(a.replace("not a security rating", '').replace('不是安全评级', ''), r'(?i)\b(safe|secure|insecure|unsafe)\b|安全|不安全')

    def test_a_chain_whose_contracts_check_such_signatures_speaks_of_ordinary_transfers(self):
        # Stellar, 12-22: a contract account's transfer on mainnet already carries an ML-DSA-87 signature
        page = shown(read(self.site, 'chains/stellar'))
        self.assertIn("Ordinary transfers on Stellar's mainnet have no post-quantum signature yet", page)
        self.assertNotIn("No post-quantum signature on Stellar's mainnet", page)

    def test_a_chain_that_says_it_is_live_and_could_not_be_confirmed_gets_neither_yes_nor_no(self):
        # Canton, 12-26: the first sentence said "reports it live", this answer said its mainnet has none
        page = shown(read(self.site, 'chains/canton-network'))
        self.assertIn('Canton reports post-quantum signatures live on mainnet since 19 Dec 2026.', page)
        self.assertIn('We could not confirm it, so the stage stays at 1 (Research).', page)
        self.assertNotIn("Ordinary transfers on Canton Network's mainnet have no", page)

    def test_bitcoin_says_what_is_and_is_not_there(self):
        en = shown(read(self.site, 'chains/bitcoin'))
        self.assertIn("No post-quantum signature on Bitcoin's mainnet yet (stage 2, Proposal). A record of what is live, not a security rating.", shown_lines(re.search(r'<h2>Is Bitcoin quantum safe\?</h2>\s*<div class="hs-b">(.*?)</div>', read(self.site, 'chains/bitcoin'), re.S).group(1), 'en'))
        self.assertIn('Coins with exposed public keys', en)
        self.assertIn('6.04 million BTC (30.2% of issued supply)', en)
        zh = shown(read(self.site, 'zh/chains/bitcoin'))
        self.assertIn('还不能', zh)
        self.assertNotIn('量子安全吗', zh)

    def test_a_chain_page_still_has_one_description_and_title(self):
        for lang, pre in LANGS:
            page = read(self.site, f'{pre}chains/bitcoin')
            self.assertEqual(len(re.findall(r'<title>', page)), 1)
            self.assertEqual(len(re.findall(r'name="description"', page)), 1)

    def test_chain_snippets_answer_the_query_with_the_fact_and_its_date(self):
        """0.7.30: the title is the question people type, in one pattern for every chain, with the answer and the month
        (tests/test_chain_answer.py); the description opens with the page's own answer and the day it was checked."""
        for cid in ('solana', 'bnb-chain', 'xrp-ledger', 'zcash'):
            for lang, pre in LANGS:
                page = read(self.site, f'{pre}chains/{cid}')
                title = unescape(re.search(r'<title>(.*?)</title>', page).group(1))
                desc = meta(page, 'description')
                text = shown(page)
                claim = re.split(r'(?<=\d) ?: |核对 ?：', text_of(re.search(r'<p class="ans [^"]*">(.*?)</p>', page, re.S).group(1)), maxsplit=1)[1].strip()
                self.assertIn(claim, desc, f'{cid} {lang}: the description gives the page\'s first sentence: {desc}')
                self.assertRegex(desc, r'last checked \d{4}-\d{2}-\d{2}' if lang == 'en' else r'最近核对 \d{4}-\d{2}-\d{2}')
                self.assertNotRegex(title + desc, r'\b(safe|secure)\b|安全')
                self.assertIn(claim, text)
                if lang == 'zh':
                    self.assertFalse(re.search(r'[A-Za-z]{4,} (?:is|of) ', desc.replace('BNB Chain', '').replace('XRP Ledger', '')), desc)

    # --- the status list ---
    def test_view_is_the_status_list(self):
        groups_of = {}
        for lang, pre in LANGS:
            with self.subTest(lang=lang):
                page = read(self.site, f'{pre}view')
                self.assertNotIn('noindex', page)  # its canonical says where the question is answered
                self.assertNotIn(O + pre + 'view/', self.urls)
                self.assertEqual(re.search(r'<link rel="canonical" href="([^"]+)"', page).group(1), f'{O}{pre}quantum-resistant-blockchains/')
                self.assertEqual(meta(page, 'og:url'), f'{O}{pre}view/', 'shared, it is still its own page')
                h1 = text_of(re.search(r'<h1[^>]*>(.*?)</h1>', page, re.S).group(1))
                self.assertNotRegex(h1, r'20\d\d', 'the heading is the plain question; the date opens the intro')
                intro = text_of(re.search(r'<p class="vw-d" data-desc>(.*?)</p>', page, re.S).group(1)) if 'vw-d' in page else ''
                self.assertTrue(intro.startswith(f'As of {B.say_date(self.asof, "en")}, {self.use} of {len(self.chains)} chains' if lang == 'en' else f'截至 {self.asof}，收录的 {len(self.chains)} 条链里'), intro)
                self.assertRegex(intro, r'not a ranking' if lang == 'en' else r'不是排行')
                secs = re.findall(r'<section class="vw-g".*?</section>', page, re.S)
                seen = []
                for sec in secs:
                    s = int(re.search(r'aria-labelledby="vw-g(\d)"', sec).group(1))
                    names = [text_of(x) for x in re.findall(r'(?:<li>|<th scope="row">)<a [^>]*>(.*?)</a>', sec)]  # stages 1 and 2 are rows (0.7.31)
                    self.assertEqual(len(names), self.n[s], f'stage {s}')
                    self.assertEqual(int(text_of(re.search(r'<span class="vw-n">(.*?)</span>', sec).group(1))), self.n[s])
                    seen += re.findall(r'href="[^"]*chains/([a-z0-9-]+)/"', sec)
                    groups_of[s] = names
                self.assertEqual(sorted(seen), sorted(c['id'] for c in self.chains), 'every chain once')
                self.assertEqual([int(re.search(r'vw-g(\d)', x).group(1)) for x in secs], sorted({c['stage'] for c in self.chains}, reverse=True))
                ld = next(b for b in blocks(page) if b['@type'] == 'CollectionPage')
                self.assertEqual(ld['mainEntity']['itemListOrder'], 'https://schema.org/ItemListUnordered')
                self.assertEqual(sorted(x['url'] for x in ld['mainEntity']['itemListElement']),
                                 sorted(f"{O}{pre}chains/{c['id']}/" for c in self.chains))
                self.assertEqual(ld['description'], meta(page, 'description'))
        # no ranking, no score
        for lang, pre in LANGS:
            page = shown(read(self.site, f'{pre}view'))
            self.assertNotRegex(page, r'(?i)\b(top \d+|score|best|worst)\b|评分[:：]|排名第')

    def test_filtered_views_stay_out_of_search(self):
        self.assertIn('noindex', read(self.site, 'view/stage-4'))
        self.assertNotIn(O + 'view/stage-4/', self.urls)

    # --- llms.txt ---
    def test_llms_files_open_with_short_answers_and_keep_the_licence(self):
        for lang, pre in LANGS:
            with self.subTest(lang=lang):
                f = self.site / pre / 'llms.txt'
                self.assertTrue(f.exists())
                text = f.read_text(encoding='utf-8')
                # 0.7.14: a literal command for Bitcoin's stage comes first (Quick start), then the short answers
                head = text.split('\n## ')[1:4]
                self.assertTrue(head[0].startswith('Quick start' if lang == 'en' else '快速开始'), head[0][:40])
                self.assertIn('data/chains/bitcoin.json', head[0])
                head = head[1:]
                self.assertTrue(head[0].startswith('Short answers' if lang == 'en' else '简答'), head[0][:40])
                answers = [x for x in head[0].split('\n') if x.startswith('- ')]
                self.assertGreaterEqual(len(answers), 5)
                for a in answers:
                    self.assertIn(O + pre, a, f'each answer links its page: {a[:60]}')
                use, n = self.use, len(self.chains)
                if lang == 'en':
                    self.assertIn(f'Counting all {n} chains, {use} do', head[0])
                    self.assertIn(f"({self.n[5]} by default, {self.n[4]} as an opt-in); {self.n[3]} are on a public test network only, {self.n[2]} have a proposal, "
                                  f"{self.n[1]} are at research and {self.n[0]} have nothing public", head[0])
                else:
                    self.assertIn(f'全部 {n} 条里是 {use} 条', head[0])
                    self.assertIn(f"{use} 条主网上持币人今天就能用（{self.n[5]} 条默认使用，{self.n[4]} 条需要自己选用）；{self.n[3]} 条只在测试网上，{self.n[2]} 条只有提案，"
                                  f"{self.n[1]} 条只有研究，{self.n[0]} 条暂无公开进展", head[0])
                self.assertIn(self.asof, head[0])
                self.assertIn('CC BY 4.0', text)
                self.assertIn(E.CREDIT_EN if lang == 'en' else E.CREDIT_ZH, text)
                self.assertIn(E.REPO_URL, text)
                self.assertIn('## How to cite' if lang == 'en' else '## 如何引用', text)
                self.assertEqual(len(re.findall(r'chains/[a-z0-9-]+/\)', text.split('\n## ')[-1])), len(self.chains), 'every chain listed')
        en = (self.site / 'llms.txt').read_text(encoding='utf-8')
        self.assertIn(f'{O}zh/llms.txt', en)
        self.assertIn(f'{O}llms.txt', (self.site / 'zh/llms.txt').read_text(encoding='utf-8'))
        for c in ('bitcoin', 'ethereum'):  # the answer on a chain's page is the one in llms.txt, with the date it was checked
            reviewed = next(x['last_reviewed'] for x in self.chains if x['id'] == c)
            self.assertIn(f'{O}chains/{c}/), checked {reviewed}', en)

    # --- the sitemap ---
    def test_every_sitemap_address_is_a_page_of_the_build(self):
        self.assertEqual(len(self.urls), len(set(self.urls)))
        titles, descs = {}, {}
        for u in self.urls:
            self.assertTrue(u.startswith(O) and u.endswith('/'), u)
            rel = u[len(O):]
            f = self.site / rel / 'index.html'
            self.assertTrue(f.exists(), f'{u} is not in the build')
            page = f.read_text(encoding='utf-8')
            self.assertNotIn('noindex', page, f'{u} is noindex but in the sitemap')
            self.assertNotIn('http-equiv="refresh"', page[:600], f'{u} is a redirect')
            self.assertEqual(re.search(r'<link rel="canonical" href="([^"]+)"', page).group(1), u)
            title = unescape(re.search(r'<title>(.*?)</title>', page).group(1))
            desc = unescape(re.search(r'name="description" content="([^"]*)"', page).group(1))
            self.assertNotIn(title, titles, f'{u} and {titles.get(title)} share a title')
            self.assertNotIn(desc, descs, f'{u} and {descs.get(desc)} share a description')
            titles[title], descs[desc] = u, u
            self.assertFalse(title.endswith(('…', ',', ':', ' ·')), title)
            self.assertRegex(desc, r'[.。!！?？)）”」]$', f'{u}: the description ends in the middle of a sentence: {desc}')
            self.assertFalse(desc.endswith('…'), u)  # an ellipsis inside a quoted address (pqc1p…) is data; one at the end is a cut

    def test_sitemap_format(self):
      for text in (self.sm_text,):
        self.assertTrue(text.startswith('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'))
        ET.fromstring(text)  # valid XML
        self.assertNotIn('<sitemapindex', text)  # a plain urlset: the index at balance0014.github.io points to sitemap.xml
        entries = re.findall(r'<url>(.*?)</url>', text, re.S)
        self.assertLess(len(entries), 50000)
        self.assertLess(len(text.encode('utf-8')), 50 * 1024 * 1024)
        for e in entries:
            loc = re.search(r'<loc>([^<]+)</loc>', e).group(1)
            self.assertRegex(e, r'<lastmod>\d{4}-\d{2}-\d{2}</lastmod>', loc)
            alts = dict(re.findall(r'hreflang="([^"]+)" href="([^"]+)"', e))
            self.assertEqual(set(alts), {'en', 'zh-Hans', 'x-default'})
            self.assertEqual(alts['x-default'], alts['en'])
            self.assertTrue(all(a in self.urls for a in alts.values()), f'{loc}: an alternate is not in the sitemap')
            self.assertIn(loc, alts.values())
        robots = (self.site / 'robots.txt').read_text(encoding='utf-8')
        self.assertIn(f'Sitemap: {O}sitemap.xml', robots)
        self.assertFalse((self.site / 'sitemap-designers.xml').exists())
        self.assertNotRegex(robots, r'(?im)^disallow:\s*/')

    def test_the_sitemap_holds_every_indexable_page_once(self):
        first = set(self.urls_main)
        self.assertEqual(len(first), len(self.urls_main))
        self.assertTrue([u for u in first if u.endswith('/designers/')], 'designers/ not in sitemap.xml')
        self.assertTrue([u for u in first if '/zh/designers/' in u], 'zh/designers/ not in sitemap.xml')
        indexable = set()
        for f in self.site.rglob('index.html'):
            rel = f.relative_to(self.site).parent.as_posix()
            page = f.read_text(encoding='utf-8')
            if rel.split('/')[0] == '_' or 'http-equiv="refresh"' in page[:600]:
                continue
            noindex = re.search(r'<meta name="robots" content="[^"]*noindex', page)
            u = O + ('' if rel == '.' else rel + '/')
            self.assertTrue(not noindex or u not in first, f'{u} is noindex but in a sitemap')
            if not noindex and re.search(r'<link rel="canonical" href="([^"]+)"', page).group(1) == u:  # /view/ points to the list page
                indexable.add(u)
        self.assertEqual(indexable, first)

    def test_search_descriptions_have_a_useful_length(self):
        # English 110 to 160 characters, Chinese 50 to 90 (B.META_RANGE), for every indexable page; og: and twitter: say the same (validate.py --site)
        # Exceptions: one sentence that carries two dates; cut shorter it would lose one of them, so it stays whole
        keep = {O + 'official/': 'one sentence with the 2030 and 2035 dates', O + 'zh/official/': 'one sentence with the 2030 and 2035 dates'}
        seen = {}
        for u in self.urls:
            page = read(self.site, u[len(O):])
            desc = unescape(re.search(r'name="description" content="([^"]*)"', page).group(1))
            lang = 'zh' if u.startswith(O + 'zh/') or u == O + 'zh/' else 'en'
            lo, hi = B.META_RANGE[lang]
            if u not in keep:
                self.assertTrue(lo <= len(desc) <= hi, f'{u}: {len(desc)} characters: {desc}')
            self.assertNotIn(desc, seen, f'{u} and {seen.get(desc)} share a description')
            seen[desc] = u
        self.assertTrue(set(keep) <= set(self.urls), 'an exception for a page that is not in the sitemap')

    def test_designer_and_pair_pages_are_out_of_search_and_still_there(self):
        """0.7.30: 726 pages about one designer and 30 about one pair of chains took the crawl from the chain pages. Told by what a
        page is, not by a count: every folder under /designers/ and /compare/ with a page in it, in both languages."""
        for lang, pre in LANGS:
            for kind in ('designers', 'compare'):
                self.assertIn(f'{O}{pre}{kind}/', self.urls, 'the index page stays in search')
                index = read(self.site, pre + kind)
                self.assertNotIn('noindex', index)
                subs = [f.parent for f in sorted((self.site / pre / kind).glob('*/index.html'))]
                self.assertGreater(len(subs), 10, kind)
                for d in subs:
                    page = (d / 'index.html').read_text(encoding='utf-8')
                    if 'http-equiv="refresh"' in page[:600]:
                        continue
                    u = f'{O}{pre}{kind}/{d.name}/'
                    self.assertNotIn(u, self.urls)
                    self.assertRegex(page, r'<meta name="robots" content="[^"]*noindex', u)
                    self.assertEqual(re.search(r'<link rel="canonical" href="([^"]+)"', page).group(1), u)
                    self.assertRegex(page, r'<h1', u)
                linked = set(re.findall(rf'href="{B.PUBLIC_BASE}{pre}{kind}/([a-z0-9-]+)/"', index))
                self.assertGreater(len(linked), 10, f'{kind}: the index page still links its pages')
                self.assertLessEqual(linked, {d.name for d in subs})
        # a pair page is a table of both chains
        for rel in (f'{pre}compare/bitcoin-vs-ethereum' for _, pre in LANGS):
            page = read(self.site, rel)
            self.assertEqual(len(re.findall(r'<th scope="col"><a href="[^"]*chains/', page)), 2, rel)
            self.assertGreaterEqual(len(re.findall(r'<tr><th scope="row">', page)), 5, f'{rel}: a table of rows')

    def test_compare_has_a_static_summary(self):
        views = B.site_views()[4]
        ids = [v['id'] for v in B.S.top20(views)][:B.COMPARE_TOP]
        for lang, pre in LANGS:
            page = read(self.site, pre + 'compare')
            sec = re.search(r'<section class="cmp-sum".*?</section>', page, re.S).group(0)
            for i in ids:
                self.assertIn(f'chains/{i}/', sec)
            for a, b in itertools.combinations(ids, 2):
                self.assertIn(f'href="{B.PUBLIC_BASE}{pre}compare/{a}-vs-{b}/"', sec)

    def test_one_page_owns_each_question(self):
        """0.7.30: the home page, the list page and /view/ had the same question as their title and none ranked. The list page owns
        "which cryptocurrencies are quantum resistant"; no other page in the sitemap has it as its title or heading."""
        own = {'en': re.compile(r'(?i)^which (?:crypto\w*|coins?|blockchains?|chains?)\b.*\b(?:quantum|post-quantum)'), 'zh': re.compile(r'^(?:今天)?(?:哪些|有哪些)[^：]*抗量子|^抗量子(?:币|链|区块链)[^：]*(?:哪些|有哪些)')}
        for lang, pre in LANGS:
            owners = []
            for u in [*self.urls, f'{O}{pre}view/']:
                if (u.startswith(O + 'zh/')) != (lang == 'zh'):
                    continue
                page = read(self.site, u[len(O):])
                title = unescape(re.search(r'<title>(.*?)</title>', page).group(1))
                h1 = text_of(re.search(r'<h1[^>]*>(.*?)</h1>', page, re.S).group(1))
                if own[lang].search(title) or own[lang].search(h1):
                    owners.append(u[len(O + pre):])
            self.assertEqual(owners, ['quantum-resistant-blockchains/'], lang)
        self.assertRegex(unescape(re.search(r'<title>(.*?)</title>', read(self.site, 'compare/bitcoin-vs-ethereum')).group(1)), r'^Bitcoin vs Ethereum')


if __name__ == '__main__':
    unittest.main(verbosity=2)
