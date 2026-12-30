#!/usr/bin/env python3
"""0.7.43: how the words of the pages read.

- A Chinese page quotes with 「」, never “ ”. Left alone: the titles of English documents, printed as published, and the ready-made texts of a Share
  panel, which leave the site and carry no corner brackets (12-23; tests/test_progress_board.py, tests/test_share_text.py).
- A post's summary on the home page's news card starts after "Says (that)"; what followed as ", and that it …" reads on as ", and it …".

  python3 -B tests/test_phone_words.py
"""
import html
import json
import re
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tests'))
sys.path.insert(0, str(ROOT / 'scripts'))
import built  # noqa: E402
import validate as V  # noqa: E402



def visible(page):
    page = page.split('window.PQ=')[0]
    page = re.sub(r'<span class="nb-w(?: dy)?">([^<]*)</span>', r'\1', page)
    page = re.sub(r'<(\w+)\b[^>]*\blang="en"[^>]*>[^<]*</\1>', '', page)  # 0.7.54: an English document's own title, marked as English
    page = re.sub(r'<div class="sp-l"><pre class="mono">.*?</pre>', '', page, flags=re.S)
    return html.unescape(re.sub(r'<[^>]+>', '\n', re.sub(r'<(script|style)\b.*?</\1>', '', page, flags=re.S)))


class ChineseQuotes(unittest.TestCase):
    def test_no_english_quotes_on_a_chinese_page(self):
        bad = []
        for f in sorted((built.site() / 'zh').rglob('*.html')):
            if '/v/' in f.as_posix():
                continue  # published versions stay as they were
            t = visible(f.read_text(encoding='utf-8'))
            bad += [f"{f.parent.name}: {m.group(0)}" for m in re.finditer(r'.{0,16}[“”].{0,16}', t)]
        self.assertEqual(bad[:20], [])

    def test_the_data_check_sees_one(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / 'data').mkdir()
            (Path(d) / 'data' / 'x.json').write_text(json.dumps({'a': [{'zh': '论文写明“没有直接威胁”', 'en': 'the paper says “no threat”'}]}, ensure_ascii=False), encoding='utf-8')
            self.assertEqual(len(V.zh_quote_errors(Path(d))), 1)
        self.assertEqual(V.zh_quote_errors(ROOT), [])


class NewsCard(unittest.TestCase):
    LEFT = re.compile(r'\band that (it|they|its|the|a|an)\b')

    def cut(self, texts):
        src = re.search(r'^const noSays = .*$', (ROOT / 'scripts/site/app.js').read_text(encoding='utf-8'), re.M).group(0)
        out = subprocess.run(['node', '-e', f'{src}\nconst t = JSON.parse(require("fs").readFileSync(0, "utf8")); process.stdout.write(JSON.stringify(t.map(noSays)))'],
                             input=json.dumps(texts), capture_output=True, text=True, check=True).stdout
        return json.loads(out)

    def test_every_summary_reads_on_without_its_lead(self):
        chains = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
        said = [t['summary']['en'] for c in chains for t in c.get('x_talk') or [] if t['summary']['en'].startswith('Says ')]
        self.assertGreater(len(said), 50)
        self.assertTrue(any(self.LEFT.search(s) for s in said), 'the data has the form this test is about')
        for before, after in zip(said, self.cut(said)):
            self.assertIsNone(self.LEFT.search(after), after)
            self.assertFalse(after.startswith(('Says', 'that ')), after)

    def test_on_the_page(self):
        lines = [html.unescape(re.sub(r'<[^>]+>', '', x)) for x in re.findall(r'<span class="news-t"[^>]*>(.*?)</span>', (built.site() / 'index.html').read_text(encoding='utf-8'))]
        self.assertTrue(lines)
        self.assertEqual([x for x in lines if not re.match(r'[A-Z][\w\s-]* says ', x) and self.LEFT.search(x)], [])

    def test_a_sentence_with_its_speaker_keeps_its_words(self):
        s = 'NEAR says keys are available today and that switching takes one click.'
        self.assertEqual(self.cut([s, 'Says that A works, and that it is cheap.']), [s, 'A works, and it is cheap.'])


if __name__ == '__main__':
    unittest.main()
