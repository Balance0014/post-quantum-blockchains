#!/usr/bin/env python3
"""The share text of every chain, in both languages, and of the other page types (0.7.16, 分享配文标准).

Built site, real facts: for each chain page, the comparison page, the overview, the attention page and the government page, the text
the share button posts (scripts/site/say.js, run in Node on the page's own facts) must
 - fit X: weighted length 280 with the link (a link counts 23, Chinese characters 2);
 - be in its own language (no Chinese in English, Chinese in Chinese) and carry none of the words the site bans or our own stage words;
 - say only numbers the data has (the counts that end a chain's text are recomputed here from the chain views);
 - take every sentence of value from the page itself, or from the few fixed lines of the standard;
 - have no gap ("undefined", "NaN", an empty line) and end with the finger and the link;
 - point at a page that exists;
 - not read like a template: the chains' texts are all different and use several different value lines.
"""
import json
import re
import subprocess
import sys
import tempfile
import unittest
from html import unescape
from pathlib import Path

import built  # tests/built.py: the one built site

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402

SAY = (ROOT / 'scripts/site/say.js').read_text(encoding='utf-8')
FIXED = {  # the lines the standard writes itself, with nothing from the data in them
    'en': ['Every account does; nothing to switch on.', 'New accounts have nothing to switch on.', "Real coins can't use them yet.",
           'An upgrade is proposed but not live.', 'Its developers are working on it; nothing is live on mainnet yet.', 'There is no public plan yet.'],
    'zh': ['每个账户都是，不用自己开启。', '新账户不用自己开启。', '真币现在还用不上。', '有升级提案，还没上线。', '团队还在研究，主网还用不上。', '还没有公开的计划。'],
}
STAGE_WORDS = re.compile(r'\bstages?\b|阶段|\bopt[- ]?in\b|\bmainnet default\b|阶段\s*\d|主网可选|主网默认(?!就用)|原生抗量子', re.I)
PRAISE = re.compile(r'\b(safe|secure|safest|best|first-ever|guaranteed)\b|安全|最强|第一名|稳赚', re.I)
CJK = re.compile(r'[㐀-鿿]')


def xlen(t):
    return sum(1 if ord(c) <= 4351 or 8192 <= ord(c) <= 8205 or 8208 <= ord(c) <= 8223 or 8242 <= ord(c) <= 8247 else 2 for c in t)


def text_of(h):
    return re.sub(r'\s+', ' ', unescape(re.sub(r'<[^>]+>', ' ', h))).strip()


class ShareText(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.site = built.site()
        cls.views = B.site_views()[4]
        ups = [v for v in cls.views if v['category'] == 'needs_upgrade']
        cls.up = (len(ups), sum(1 for v in ups if v['stage'] == 5 or (v['stage'] == 4 and v.get('tool'))))
        cls.texts = {}
        for lang in ('en', 'zh'):
            pages = {f'chains/{v["id"]}': None for v in cls.views}
            pages.update({'compare/bitcoin-vs-ethereum': None, '': None, 'attention': None, 'official': None})
            facts = {}
            for rel in pages:
                html = (cls.site / ('zh' if lang == 'zh' else '') / rel / 'index.html').read_text(encoding='utf-8')
                m = re.search(r'window\.PQ\s*=\s*', html)
                facts[rel] = (json.JSONDecoder().raw_decode(html[m.end():])[0]['sf'], text_of(html))
            src = f'const lang = {json.dumps(lang)};\n{SAY}\nconst fs = require("fs");\nprocess.stdout.write(JSON.stringify(JSON.parse(fs.readFileSync(process.argv[2], "utf8")).map((f) => {{ const o = PQSay.of(f); return {{ post: o.post, faults: PQSay.faults(o) }}; }})));'
            with tempfile.TemporaryDirectory() as t:
                Path(t, 's.js').write_text(src, encoding='utf-8')
                Path(t, 'f.json').write_text(json.dumps([f for f, _ in facts.values()], ensure_ascii=False), encoding='utf-8')
                run = subprocess.run(['node', str(Path(t, 's.js')), str(Path(t, 'f.json'))], capture_output=True, text=True)
                if run.returncode:
                    raise RuntimeError(run.stderr)
                out = json.loads(run.stdout)
            cls.texts[lang] = {rel: dict(o, page=pg) for (rel, (_, pg)), o in zip(facts.items(), out)}
        # every item of the news style (/make/), with the facts its image is drawn from
        by = {v['id']: v for v in cls.views}
        cls.news = []
        for lang in ('en', 'zh'):
            html = (cls.site / ('zh' if lang == 'zh' else '') / 'make/index.html').read_text(encoding='utf-8')
            D = json.JSONDecoder().raw_decode(html[re.search(r'window\.PQ\s*=\s*', html).end():])[0]
            fs = [B.S.news_facts(f, by[f['id']], lang, D.get('up')) for f in D['flash'] if f['id'] in by]
            src = f'const lang = {json.dumps(lang)};\n{SAY}\nprocess.stdout.write(JSON.stringify({json.dumps(fs, ensure_ascii=False)}.map((f) => PQSay.of(f).post)));'
            with tempfile.TemporaryDirectory() as t:
                Path(t, 's.js').write_text(src, encoding='utf-8')
                run = subprocess.run(['node', str(Path(t, 's.js'))], capture_output=True, text=True, check=True)
            cls.news += [(lang, f, p) for f, p in zip(fs, json.loads(run.stdout))]

    def each(self):
        for lang, d in self.texts.items():
            for rel, o in d.items():
                yield lang, rel, o

    def test_fits_x_and_the_checks_of_say_js_pass(self):
        for lang, rel, o in self.each():
            with self.subTest(lang=lang, page=rel):
                self.assertLessEqual(xlen(o['post']) + 1 + 23, 280, o['post'])
                self.assertEqual(o['faults'], [], o['post'])

    def test_every_news_text_fits_x_and_keeps_its_news(self):
        """12-23: two news texts stood at exactly 280. One word more and say.js leaves the news out of its own post, which no length
        count of the finished text shows; so the sentence must be there, and the text must fit."""
        self.assertGreater(len(self.news), 20)
        for lang, f, p in self.news:
            with self.subTest(lang=lang, chain=f['c']['id'], day=f['d']):
                self.assertLessEqual(xlen(p) + 1 + 23, 280, p)
                if f.get('k') == 'stage' and f['to'] >= 4:  # 0.7.39: the change itself is the news, with its day, and it is the first line
                    self.assertRegex(p.split('\n')[0], r' became usable on \d+ [A-Z][a-z]+' if lang == 'en' else r'\d+ 月 \d+ 日能用了')
                elif f.get('nw'):
                    # 0.7.38: a common word after "On 24 December, " is written small ("Experimental releases" stood there with a capital)
                    self.assertNotRegex(p, r'\bOn \d+ [A-Z][a-z]+, (?:A|An|The|One|Two|Ten|After|All|New|Developers|Experimental) ')
                    says = f['nw'][lang][1:] if lang == 'zh' else re.sub(r' now(?= )', '', f['nw'][lang], count=1)[1:]  # 0.7.60: the date stands before it, so its own "now" is left out
                    self.assertIn(says, p, f'its news sentence is too long for one post ({xlen(f["nw"][lang])} as X counts): shorten it in data/chains.json')

    def test_a_text_says_once_that_mainnet_does_not_have_it(self):
        """0.7.60: Zano's text said it three times: in its first line, in the news and in the chain's own line."""
        once = re.compile(r'真币(?:现在)?还用不上|主网(?:上)?还(?:没有|不能|不行|用不上)|主网没变|(?:只|而且只)在(?:测试网|开发网络)上|'
                          r'not yet for real coins|\bmainnet (?:cannot|does not|doesn.t|do not|has no|is unchanged|is not)|\bnot mainnet|on the testnet only|nothing is live', re.I)
        texts = [(lang, rel, o['post']) for lang, rel, o in self.each()] + [(lang, f"news of {f['c']['id']} {f['d']}", p) for lang, f, p in self.news]
        said = [t for t in texts if once.search(t[2])]
        self.assertGreater(len(said), 40)
        for lang, rel, p in said:
            with self.subTest(lang=lang, page=rel):
                self.assertEqual(len(once.findall(p)), 1, p)

    def test_a_line_on_who_had_them_first_names_what_they_had(self):
        """12-23, Quantaureum: "Only 16 of the chains we track have had them from the start" after a news line, with nothing "them" could mean."""
        for lang, rel, o in self.each():
            if lang == 'en' and 'have had them from the start' in o['post']:
                with self.subTest(page=rel):
                    self.assertRegex(o['post'].split('have had them')[0], r'quantum-resistant keys since')

    def test_each_text_is_in_its_own_language_without_banned_or_stage_words(self):
        for lang, rel, o in self.each():
            with self.subTest(lang=lang, page=rel):
                p = o['post']
                self.assertEqual(bool(CJK.search(p)), lang == 'zh', p)
                if lang == 'zh':
                    self.assertGreaterEqual(len(CJK.findall(p.split('\n')[0])), 6, 'the hook is Chinese: ' + p)
                self.assertEqual(B.banned_words(p), [], p)
                self.assertIsNone(STAGE_WORDS.search(p), p)
                self.assertIsNone(PRAISE.search(p), p)
                bare = re.sub(r'\$[A-Z]{1,6}\b', '', p)
                self.assertIsNone(re.search(r'[「」『』【】→#…]|——|\$|https?:', bare), 'punctuation, a hashtag, a stray $ or a link in the text: ' + p)

    def test_no_gap_and_it_ends_with_the_finger_for_the_link(self):
        for lang, rel, o in self.each():
            with self.subTest(lang=lang, page=rel):
                p = o['post']
                self.assertIsNone(re.search(r'undefined|NaN|null|\[object|\{|\}|\[|\]|\*\*', p), p)
                self.assertTrue(p.endswith('\n👉'), p)
                self.assertNotIn('\n\n\n', p)
                self.assertNotRegex(p, r'  |\n \S|\s[,.;:!?。，；：！？]')

    def test_the_numbers_are_the_homes_pair_and_the_chains_own(self):
        """The generic line and the native line use the home sentence's pair (major chains that need an upgrade: k of n) and the number
        of live native chains, recomputed here from the views; the other numbers in a post are the chain's own line's (from the data)."""
        import share as S
        n = sum(1 for v in self.views if v['rank'] is not None and v['category'] == 'needs_upgrade')
        k = sum(1 for v in self.views if v['rank'] is not None and v['category'] == 'needs_upgrade' and v['stage'] >= 4)
        nat = sum(1 for v in self.views if v['category'] == 'native' and v['stage'] >= 4)
        for lang, rel, o in self.each():
            if not rel.startswith('chains/'):
                continue
            v = next(x for x in self.views if rel == f'chains/{x["id"]}')
            with self.subTest(lang=lang, page=rel):
                own = set(re.findall(r'\d+', ' '.join([S.line_of(v, lang) or '', v['name'], v.get('zh_name') or '', v.get('ticker') or ''])))
                # 0.7.17: a fresh post names the day of the chain's own latest change, a date from its data
                days = {str(int(x)) for d in [h.get('date') for h in v.get('history') or []] + [t.get('date') for t in v.get('timeline') or []] if d and len(d) == 10 for x in (d[5:7], d[8:10])}
                # ... and the numbers of its news sentence (the milestone's `news` in data/chains.json, in the chain's own words)
                nws = set(re.findall(r'\d+', ' '.join(f"{t['news']['en']} {t['news']['zh']}" for t in v.get('timeline') or [] if t.get('news'))))
                allowed = own | days | nws | {str(n), str(k), str(nat)}
                self.assertEqual(set(re.findall(r'\d+', o['post'])) - allowed, set(), 'a number the data does not give: ' + o['post'])
                if 'major chains that need' in o['post'] or '需要升级的' in o['post']:
                    self.assertIn(f'{k} of the {n} major chains' if lang == 'en' else f'需要升级的 {n} 条主流链里，{k} 条已经能用了', o['post'])

    def test_the_value_is_the_chains_plain_line_or_the_generic_one_never_the_entry_s_own_words(self):
        import share as S
        for lang, rel, o in self.each():
            if not rel.startswith('chains/'):
                continue
            v = next(x for x in self.views if rel == f'chains/{x["id"]}')
            with self.subTest(lang=lang, page=rel):
                ln = S.line_of(v, lang)
                # 0.7.39: with news on top, a chain whose contracts check signatures keeps the line on what holders still cannot do
                if ln and not (v.get('cchk') and re.search(r"还不能用它转账|can't use them for transfers yet", o['post'])):
                    self.assertIn(ln, o['post'].replace('现在', '今天') if ln not in o['post'] else o['post'])
                for src in ((v.get('hold') or {}).get('today'), (v.get('four') or {}).get('today'), v.get('holder')):
                    if isinstance(src, dict):
                        src = src.get(lang)
                    if src and len(src) > 40:
                        self.assertNotIn(src[:40], o['post'], 'a sentence of the entry went into the post')

    def test_texts_do_not_read_like_a_template(self):
        for lang in ('en', 'zh'):
            posts = [o['post'] for rel, o in self.texts[lang].items() if rel.startswith('chains/')]
            self.assertEqual(len(set(posts)), len(posts), 'two chains have the same text')
            mids = {p.split('\n\n')[1] for p in posts if p.count('\n\n') >= 2}
            self.assertGreaterEqual(len(mids), 30, f'{lang}: only {len(mids)} different lines of value across the chains')

    def test_the_link_goes_to_a_page_that_exists(self):
        for lang in ('en', 'zh'):
            for rel in self.texts[lang]:
                self.assertTrue((self.site / ('zh' if lang == 'zh' else '') / rel / 'index.html').is_file(), rel)

    def test_a_chain_that_cannot_be_used_yet_is_never_said_to_offer_it(self):
        for lang, rel, o in self.each():
            if not rel.startswith('chains/'):
                continue
            v = next(x for x in self.views if rel == f'chains/{x["id"]}')
            if v['stage'] <= 3:
                with self.subTest(lang=lang, page=rel):
                    self.assertNotRegex(o['post'].split('\n')[0], r'(?i)\bnow (?:uses|lets)|already lets|已经默认用|已经能用', o['post'])


if __name__ == '__main__':
    unittest.main()
