#!/usr/bin/env python3
"""0.7.31 (P218): each kind of content has one home. A row of the ML-DSA page says who, which parameter set, in what role and since when;
block heights, epochs, protocol and version numbers stay on the chain's own page. The home block of the native chains shows post-quantum
work only; upkeep stays on the chain's own page. The download card says in plain words what is in the file; field names are in the notes."""
import collections
import csv
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
sys.path.insert(0, str(ROOT / 'tests'))
import build_site as B  # noqa: E402
import built  # noqa: E402

# what belongs on the chain's page only
DETAIL = re.compile(r'block|height|epoch|protocol|runtime|\bv\d|\bversion \d|mainnet \d|\d{1,3}(?:,\d{3})+|\d{5,}|commit|github|区块|高度|纪元|协议|运行时|版本 ?\d|提交', re.I)


class SignatureRows(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        *_, cls.checked, cls.views = B.site_views()
        page = next(p for p in B.answer_pages(cls.views, B.headline(cls.views, cls.checked), cls.checked) if p['slug'] == 'ml-dsa')
        cls.rows = []

        def walk(o):
            if isinstance(o, dict):
                cls.rows.extend(o.get('list') or [])
                for x in o.values():
                    walk(x)
            elif isinstance(o, list):
                for x in o:
                    walk(x)
        walk(page)

    def test_rows_hold_no_detail_of_the_chain_page(self):
        self.assertGreater(len(self.rows), 20)
        for r in self.rows:
            for lang in ('en', 'zh'):
                self.assertNotRegex(re.split(': |：', r['text'][lang], maxsplit=1)[1], DETAIL)  # after the name (NEAR Protocol)

    def test_the_check_finds_the_detail(self):
        for t in ('since block 3,426,263', 'epoch 1112', 'protocol version 135', 'runtime 431', 'v35', '第 41,940 个区块', '协议 135 版'):
            self.assertRegex(t, DETAIL)

    def test_every_row_says_set_role_and_day_or_that_none_was_found(self):
        for r in self.rows:
            for part in r['text']['en'].split('. ')[0].split(': ', 1)[1].split('; '):
                bits = part.split(' · ')
                self.assertEqual(len(bits), 3, part)
                self.assertRegex(bits[2], r'^((?:in the (?:README|code) )?since )?(\d{1,2} )?[A-Z][a-z]{2} 20\d\d$|^since Q[1-4] 20\d\d$|^no date found\.?$', part)
            for part in r['text']['zh'].split('。')[0].split('：', 1)[1].split('；'):
                self.assertRegex(part, r'^[^·]+ · [^·]+ · (20\d\d-\d\d(-\d\d)?( 起(?:写入说明文档|在代码中)?)?|20\d\d 年第.季度起|日期没找到)$')

    def test_a_day_is_a_start_not_something_else(self):
        v = {'timeline': [{'date': '2026-02-03', 'en': 'New rules from block 3,426,263.'}], 'since': {'date': '2020-01-01'}}
        s = lambda text, role='selectable': B.since_day(dict(v, sig_sets=[{'role': role}]), {'role': role, 'since': {'en': text}})
        self.assertEqual(s('mainnet protocol 135 (2026-12-09)'), '2026-12-09')
        self.assertEqual(s('after block 3,426,263'), '2026-02-03', 'the day the timeline gives for that block')
        for t in ('seen live 2026-12-20', 'no date found', 'in the code since 2026-01-02', 'scheduled for 2027-01-01', 'block 9,999,999'):
            self.assertIsNone(s(t), t)
        self.assertEqual(s('', 'default'), '2020-01-01', "the only default set: the chain's first usable date")


class NativeBlock(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        *_, cls.checked, cls.views = B.site_views()

    def test_upkeep_is_not_post_quantum_work(self):
        for t in ('Cellframe node update fixes two startup crashes on 32-bit ARM devices.', 'Abelian switched to dual proof of work; transactions are still signed with its quantum-resistant PQRingCTX scheme.',
                  'Neptune Cash resumed its quantum-resistant network after a vulnerability halt, rolling back to block 23,400.', 'QRL released a node version that makes fork recovery more robust and keeps legacy XMSS compatibility.',
                  'Tidecoin released stable 1.0.0; its signatures, quantum-resistant Falcon-512 on mainnet, stay the same.', 'Wallets can now export their master seed for backup; two wallet bugs fixed.'):
            self.assertFalse(B.about_pq({'en': t}), t)
        for t in ('Quantus merged quantum-resistant SLH-DSA signature support into its main code; not yet in a release.', 'Tidecoin released a test version with more quantum-resistant schemes; mainnet still uses Falcon-512.',
                  'Dilithion launched its mainnet, signing with quantum-resistant Dilithium from the first block.'):
            self.assertTrue(B.about_pq({'en': t}), t)

    def test_every_line_shown_is_post_quantum_work(self):
        rows = B.native_activity(self.views, self.checked)
        self.assertGreaterEqual(len(rows), 8)
        by = {v['id']: v for v in self.views}
        for r in B.native_activity(self.views, self.checked, 99):
            v, en = by[r['id']], r['fact']['en']
            news = next((t for t in v['timeline'] if t['date'] == r['date'] and t.get('news') == r['fact']), None)
            if news:
                self.assertTrue(B.about_pq(r['fact']), en)
                self.assertFalse([t for t in v['timeline'] if len(t.get('date') or '') == 10 and r['date'] < t['date'] <= self.checked and t.get('news') and B.about_pq(t['news'])], f'{r["id"]}: its newest one')
            else:
                self.assertRegex(en, r'^Quantum-resistant (signatures|proofs) on mainnet by default$')
                self.assertEqual(r['date'], v['since']['date'])
            if v.get('recent'):
                self.assertNotEqual(en, v['recent']['en'], f'{r["id"]}: its recent work is on its own page')
        self.assertEqual([r['date'] for r in rows], sorted((r['date'] for r in rows), reverse=True))


class DownloadCard(unittest.TestCase):
    def test_plain_words_on_the_card_field_names_in_the_notes(self):
        js = (ROOT / 'scripts/site/app.js').read_text(encoding='utf-8')
        cards = re.findall(r'dp_dl_p: \(n, w\) => `(.*?)`, dp_dl_more', js)
        self.assertEqual(len(cards), 2)
        for t in cards:
            self.assertNotRegex(t, r'listing ?=|=|\bwatch\b|\.csv|\.json|\\`')
        self.assertRegex(js, r'csv_p:[^\n]*listing', 'the field notes say how the pending chains are marked')

    def test_the_card_counts_the_rows_of_the_file(self):
        """0.7.32: a reader who opens the file finds the number of rows the card names, and the two kinds they are made of"""
        site = built.site()
        with open(site / 'data/chains.csv', encoding='utf-8', newline='') as f:
            kinds = collections.Counter(r['listing'] for r in csv.DictReader(f))
        self.assertEqual(set(kinds), {'listed', 'watch'})
        n, w = kinds['listed'], kinds['watch']
        for lang, words in (('', f'The CSV has {n + w} rows, one per chain: {n} listed and {w} pending listing, marked as such.'), ('zh/', f'CSV 共 {n + w} 行：已收录 {n} 条链，待收录 {w} 条（有标注）。')):
            self.assertIn(words, B.shown_text(re.search(r'<main.*?</main>', (site / lang / 'data/index.html').read_text(encoding='utf-8'), re.S).group(0)))


class TheTable(unittest.TestCase):
    """0.7.38, the walk through 0.7.37: six columns of chains.csv had no word on the data page, and the date a reader took for "Latest
    milestone" was another one (35 of 115 chains): latest_pq_progress leaves out what is not a step forward."""
    @classmethod
    def setUpClass(cls):
        cls.site = built.site()
        with open(cls.site / 'data/chains.csv', encoding='utf-8', newline='') as f:
            r = csv.DictReader(f)
            cls.rows, cls.columns = {x['id']: x for x in r}, r.fieldnames

    def test_every_column_is_explained_on_the_data_page_and_nothing_else(self):
        for lang in ('', 'zh/'):
            s = (self.site / lang / 'data/index.html').read_text(encoding='utf-8')
            s = s[re.search(r'id="?csv"?[ >]', s).end():]
            cells = re.findall(r'<tr><td[^>]*><code class="?mono"?>(.*?)</code></td>', s[:s.index('</table>')])
            names = [n for c in cells for n in re.split(r'[,、] ?', c)]
            with self.subTest(page=lang + 'data/'):
                self.assertEqual(sorted(names), sorted(self.columns))

    def test_latest_milestone_is_the_date_in_the_sites_own_column(self):
        """The lists under /view/ show that column for every chain at stage 0 or 3 to 5; stages 1 and 2 have a table of their own there."""
        shown = {}
        for p in [self.site / 'zh/index.html', *(self.site / 'zh/view').glob('*/index.html')]:
            for k, d in re.findall(r'<tr class="row" data-id="([\w-]+)">(?:(?!</tr>).)*?<td class="c-latest"><div class="latest[^"]*">(?:<span class="dl">(?:[^<]|<span[^>]*>[^<]*</span>)*</span>)?<span class="d">([\d-]+)', p.read_text(encoding='utf-8'), re.S):
                shown.setdefault(k, set()).add(d)
        self.assertGreater(len(shown), 90)
        self.assertEqual({k: {self.rows[k]['latest_milestone']} for k in shown}, shown)


class TheDagger(unittest.TestCase):
    def test_the_line_on_the_dagger_says_whose_word_it_is(self):
        """0.7.32: the line said a project's statement is "not used to raise a stage", while rule 4 lets a roadmap on the project's own
        channel reach stage 1 (BSV, Mantle, Provenance) and never stages 3 to 5. 0.7.40: readers took "cannot reach stage 3" for a word
        about the chain beside it; the line says only whose word it is, and promises nothing about stages"""
        rule = re.search(r'(?m)^4\. .*$', (ROOT / 'docs/stages.md').read_text(encoding='utf-8')).group(0)
        self.assertIn('is enough for stage 1', rule)
        self.assertIn("A project's own statements can never establish stages 3 to 5", rule)
        lines = re.findall(r'dagger_key: "([^"]*)"', (ROOT / 'scripts/site/app.js').read_text(encoding='utf-8'))
        self.assertEqual(len(lines), 2)
        for line, words in zip(lines, ('we have not confirmed it', '本站还没有核实')):
            self.assertTrue(line.startswith('† '), line)
            self.assertIn(words, line)
            self.assertNotRegex(line, r'(?i)not used|不用于|stage \d|阶段 \d')


if __name__ == '__main__':
    unittest.main(verbosity=1)
