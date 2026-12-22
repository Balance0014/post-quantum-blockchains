#!/usr/bin/env python3
"""A chain page answers the question it was found for at once (0.7.30), checked on a site built from the real data, both languages:

1. its H1 is the question people type, the first text after it is the answer (Yes, Partly or Not yet) with the day and the reason,
   and no share button, card text or badge comes before that answer in the HTML; the facts the page showed before are all there;
2. every title has one pattern, "Is X (TICKER) quantum resistant? <answer> (Mon YYYY)", with no stage name and no day, fits a search
   result, and gives the same answer as the page;
3. three short answers under their own headings: which signature it uses now, the plan and its timing, what a holder can do now.
   What the page says there is the chain's own; where the data has nothing, one short line says so;
4. (tests/test_search_answers.py, test_one_page_owns_each_question)
7. a link to a chain page from another chain page or a list says what is behind it, never "chain page"; tables keep the name alone.

The answers come from one rule, scripts/answer.py, checked here case by case and against the data.

  python3 -B tests/test_chain_answer.py [built site]   (builds one when none is given)
"""
import collections
import json
import re
import subprocess
import sys
import tempfile
import unittest
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import answer as ANS  # noqa: E402
import build_site as B  # noqa: E402
import listing as LST  # noqa: E402

LANGS = (('en', ''), ('zh', 'zh/'))
SITE = None


def text_of(html):
    html = re.sub(r'<(script|style|svg|template)\b.*?</\1>', '', html, flags=re.S)
    return re.sub(r'\s+', ' ', unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'<span class="nb-w">([^<]*)</span>', r'\1', html)))).strip()


class Rule(unittest.TestCase):
    """The written rule, case by case: a wrong or overstated answer is the worst failure of this page."""

    def test_the_rule(self):
        w, c, s = ({'use': u} for u in ('wallet', 'command', 'sdk'))
        for want, args in (('yes', (5,)), ('partly', (5, True)), ('partly', (4, False, w)), ('partly', (4, False, c)), ('no', (4, False, s)), ('no', (4,)), ('no', (4, False, {})),
                           ('no', (3,)), ('no', (3, False, w)), ('no', (2,)), ('no', (1,)), ('no', (0,)), ('pending', (5, False, None, True)), ('pending', (4, False, w, True))):
            self.assertEqual(ANS.verdict(*args), want, args)

    def test_each_answer_agrees_with_the_data(self):
        for c, k in ANS.rows():
            with self.subTest(chain=c['id']):
                if k == 'yes':
                    self.assertEqual(c['stage'], 5)
                    self.assertNotIn('broken', c.get('algo_chips') or [])
                if k == 'partly' and c['stage'] == 4:
                    self.assertIn(c['pq_tool']['use'], ('wallet', 'command'))
                    self.assertTrue(c['pq_tool']['url'].startswith('https://'), 'the tool a holder can use has a source')
                    self.assertTrue(c['pq_mainnet_since'], 'live on mainnet since a recorded day')
                if c['stage'] < 4:
                    self.assertEqual(k, 'no')
        self.assertTrue(any(k == 'partly' for _, k in ANS.rows()) and any(k == 'yes' for _, k in ANS.rows()))


class Pages(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = None
        if SITE:
            cls.site = Path(SITE)
        else:
            cls.tmp = tempfile.TemporaryDirectory()
            cls.site = Path(cls.tmp.name) / 'post-quantum-blockchains'
            subprocess.run([sys.executable, '-B', str(ROOT / 'scripts/build_site.py'), '--out', str(cls.site)], check=True, cwd=ROOT, stdout=subprocess.DEVNULL)
        cls.all = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
        cls.chains = LST.listed(cls.all)
        cls.pages = {(c['id'], lang): (cls.site / pre / 'chains' / c['id'] / 'index.html').read_text(encoding='utf-8') for c in cls.all for lang, pre in LANGS}

    @classmethod
    def tearDownClass(cls):
        if cls.tmp:
            cls.tmp.cleanup()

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
            self.assertTrue(ans.startswith(f'{word} , checked {day}: ' if lang == 'en' else word), ans)
            self.assertIn(day, ans)
            # nothing about sharing before the answer, in the page or in its text
            before = body[:m.end()]
            self.assertNotRegex(before, r'class="[^"]*\b(?:share|share-pop|pg-share|embx|cite)\b')
            self.assertNotRegex(text_of(before), r'(?i)\bshare\b|ready-made|copy|badge|分享|复制|徽章')
            self.assertLess(len(text_of(before)), 330 if lang == 'en' else 170, 'the answer is among the first words of the page')
            self.assertEqual(B.banned_words(ans), [], ans)
            self.assertNotRegex(ans, r'(?i)\b(?:safe|secure|price|invest\w*|buy|sell)\b|安全|后量子|价格|投资')

    def test_1_the_facts_shown_before_all_remain(self):
        for c, lang, h in self.each():
            t = text_of(h[h.index('<main'):])
            facts = [B.STAGE_NAMES[lang][c['stage']], c.get('ticker') or c['name']]
            self.assertTrue(all(f.lower() in t.lower() for f in facts), facts)
            for sel in ('class="card answer', 'id="d-algo"', 'id="d-prog"', 'id="d-ev"', 'id="d-bg"', 'id="holders"', 'class="pg-share"', 'data-ref="cat.'):
                self.assertIn(sel, h)
            self.assertRegex(h, r'<dl class="facts"')
            flat = lambda x: re.sub(r'\d{4}-\d\d-\d\d|\d{1,2} [A-Z][a-z]{2} \d{4}|[\s↗]+', '', x)  # the page writes its dates its own way
            parts = [p[lang] for p in c.get('basis_parts') or []] or [c['stage_basis'][lang]]
            for p in parts:
                self.assertIn(flat(p), flat(t), 'why it is at this stage')

    def test_2_titles(self):
        seen = collections.Counter()
        for c, lang, h in self.each():
            t = unescape(re.search(r'<title>(.*?)</title>', h).group(1))
            seen[t] += 1
            d, k = c['last_reviewed'], ANS.of_chain(c)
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
            secs = dict(re.findall(r'<section class="hs" id="(ha-\w+)">(.*?)</section>', h, re.S))
            self.assertEqual(list(secs), ['ha-sig', 'ha-plan', 'ha-act', 'ha-sq'])
            for k, s in secs.items():
                self.assertRegex(s, r'^<h2>.+?</h2><div class="hs-b">', k)
                self.assertGreater(len(text_of(s.split('</h2>')[1])), 4, f'{k}: an answer or a line saying there is none')
            sig = text_of(secs['ha-sig'])
            self.assertTrue(('signs' in holders[c['id']]) != any(x in sig for x in ('not in our sources', 'our sources do not name', '出处里没有')), 'the scheme, or a line saying it is not in our sources')
            plan = text_of(secs['ha-plan'])
            if c['stage'] < 4:
                self.assertRegex(plan, r'Timing|时间')
            for k in ('ha-sig', 'ha-plan', 'ha-act'):
                for p in re.findall(r'<(?:p|li)\b[^>]*>(.*?)</(?:p|li)>', secs[k].split('</h2>')[1], re.S):
                    t = text_of(p)
                    if len(t) > (45 if lang == 'en' else 20):
                        lines[lang][t] += 1
        # a long line that many chain pages share word for word is filler, not an answer about this chain (up to four chains may have the
        # same plain fact, "the documentation describes no post-quantum signature option")
        for lang in lines:
            self.assertEqual([(t, n) for t, n in lines[lang].items() if n > 4 and not re.match(r'(?:Source|Where we looked|出处|查过的地方)', t)], [], lang)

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
        SITE = sys.argv.pop(1)
    unittest.main(verbosity=1)
