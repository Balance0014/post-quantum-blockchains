#!/usr/bin/env python3
"""0.7.67: beside every number that changes stands how often it is read and the day it is of, in one of a few fixed forms; no page explains it in a sentence.
Which numbers those are, and how often each is read: PLACES (the owner's list, 12-31)."""
import html
import os
import re
import unittest
from pathlib import Path

SITE = Path(os.environ.get('PQ_SITE', '_site/post-quantum-blockchains'))
FORM = {'zh': r'(?:\d\d-\d\d 之后没读到新数|(?:每小时更新|每天更新|每两天更新|每周更新|每周更新两次|每月更新|每天核对) · (?:\d\d-\d\d|\d{1,2} 月|\d{4}-\d\d-\d\d))',
        'en': r'(?:No new number since \d{1,2} [A-Z][a-z]{2}|(?:Updated hourly|Updated daily|Updated every two days|Updated weekly|Updated twice a week|Updated monthly|Checked daily) · (?:\d{1,2} [A-Z][a-z]{2}(?: \d{4})?|[A-Z][a-z]{2}))'}
OLD = {'zh': ['区块链浏览器上写的数。', '两个来源对得上。</p>', '更早的没有数', '更早的月份没有这项统计', '本站还没有核实。</p>', '最近核对 '], 'en': ['Earlier posts were not counted', 'the first month of this count', 'Two sources agree.</p>', '>Last checked ']}
# (pages, the block that holds the number, how often it is read)
PLACES = (('chains/*/', r'<section class="hs" id="ha-use">.*?</section>', ('day', 'week'), 'us-n0'),
          ('chains/*/', r'<section class="dsec xcb" id="d-x".*?</section>', ('twice',), None),
          ('', r'<div class="card kpi xk attk talk">.*?</div>', ('two',), None),
          ('', r'<figure class="fig[^"]*" id="fig-(?:stages|years|algo)".*?(?=<figure class="fig[ "]|</main>)', ('day',), None),
          ('attention/', r'<section class="issue">.*?</section>', ('two',), None),
          ('attention/', r'<section class="card att-fig att-wiki".*?</section>', ('month',), None),
          ('x/', r'<div class="xks xfact">.*?</p>', ('day',), None),
          ('quantum-resistant-blockchains/', r'<h3 class="us-h3">.*?</ol>', ('day',), None))


def lacks(block, kinds):
    return not any(f'data-up="{k}"' in block for k in kinds)


def inside(h, m):
    """The words of the element opened at m."""
    n = 1
    for x in re.finditer(r'<(/?)' + m[1] + r'\b[^>]*>', h[m.end():]):
        n += -1 if x[1] else 1
        if not n:
            return re.sub(r'<[^>]*>', '', h[m.end():m.end() + x.start()])
    return ''


class Updated(unittest.TestCase):
    def pages(self, pat):
        for lang in ('en', 'zh'):
            base = SITE / ('zh' if lang == 'zh' else '')
            for p in ([base / 'index.html'] if not pat else sorted(base.glob(pat + 'index.html'))):
                yield lang, p, p.read_text(encoding='utf-8')

    def test_every_changing_number_says_how_often(self):
        for pat, block, kinds, no in PLACES:
            n, bad = 0, []
            for lang, p, h in self.pages(pat):
                for b in re.findall(block, h, re.S):
                    if no and no in b:
                        continue
                    n += 1
                    if lacks(b, kinds):
                        bad.append(str(p.relative_to(SITE)))
            self.assertTrue(n, f'{pat} {block}: found nowhere, so this checks nothing')
            self.assertEqual(bad, [], f'{block}: a number without how often it is read')

    def test_one_way_to_say_it(self):
        bad = []
        for lang in ('en', 'zh'):
            base = SITE / ('zh' if lang == 'zh' else '')
            for p in sorted(base.rglob('index.html')):
                if lang == 'en' and p.relative_to(SITE).parts[0] == 'zh':
                    continue
                h = p.read_text(encoding='utf-8'); h = h[h.find('<main'):h.find('window.PQ=')]
                h = re.sub(r' data-def="[^"]*"', '', h)  # what a "?" opens may say how it is counted
                for m in re.finditer(r'<(\w+)[^>]* data-up="\w+">', h):
                    t = inside(h, m)
                    if not re.fullmatch(FORM[lang], html.unescape(t).replace('\u2060', '').replace('\xa0', ' ')):
                        bad.append(f'{p.relative_to(SITE)}: {t}')
                bad += [f'{p.relative_to(SITE)}: {w}' for w in OLD[lang] if w in h]
        self.assertEqual(bad[:20], [])

    def test_the_check_itself(self):
        self.assertTrue(lacks('<p class="us-n"><b>137,042</b></p>', ('day',)))
        self.assertFalse(lacks('<p data-up="day">x</p>', ('day',)))


if __name__ == '__main__':
    unittest.main()
