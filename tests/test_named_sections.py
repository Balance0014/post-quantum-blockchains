"""A chain page that sends the reader to one of its sections names a section that is on the page (0.7.50: five Chinese and four English
pages sent readers to "Progress", a heading that had been gone for weeks)."""
import html
import os
import re
import unittest
from pathlib import Path

ZH = re.compile(r'(?<!常)见(?:下面|上面)?(?:的)?「([^」]{2,16})」|见(?:下面|上面)?(?:的)?(时间线|进展|依据|限制|来源)')
EN = re.compile(r'\b(?:[Ss]ee|under|in) (?:the )?[“"]([A-Z][^”"]{3,40})[”"]|\b(?:[Ss]ee|under) (?:the )?(Progress|Timeline|Evidence|Limits)\b'
                r'|\d (?:January|February|March|April|May|June|July|August|September|October|November|December) on the (timeline)\b|\bday is on the (timeline)\b')
TAG = re.compile(r'<[^>]+>')


def missing(page, lang):
    heads = [html.unescape(TAG.sub('', h)).strip().lower() for h in re.findall(r'<(?:h[1-6]|summary)\b[^>]*>(.*?)</(?:h[1-6]|summary)>', page, re.S)]
    text = html.unescape(TAG.sub('', re.sub(r'<(script|style|h[1-6])\b.*?</\1>', '', page, flags=re.S)))
    names = {next(g for g in m.groups() if g) for m in (ZH if lang == 'zh' else EN).finditer(text)}
    return sorted(n for n in names if not any(n.lower() in h for h in heads))


class NamedSections(unittest.TestCase):
    @unittest.skipUnless(os.environ.get('PQ_SITE'), 'needs a built site (PQ_SITE)')
    def test_every_section_a_chain_page_names_is_on_it(self):
        site, bad = Path(os.environ['PQ_SITE']), []
        for lang, d in (('en', ''), ('zh', 'zh')):
            for f in sorted((site / d / 'chains').glob('*/index.html')):
                bad += [f'{lang} {f.parent.name}: {n}' for n in missing(f.read_text(encoding='utf-8'), lang)]
        self.assertEqual(bad, [])

    def test_the_check_itself(self):
        self.assertEqual(missing('<h2>最近发生了什么</h2><p>激活日见时间线。见「最近发生了什么」。</p>', 'zh'), ['时间线'])
        self.assertEqual(missing('<h2>What happened recently</h2><p>See Progress. Listed under “What happened recently”.</p>', 'en'), ['Progress'])


if __name__ == '__main__':
    unittest.main()
