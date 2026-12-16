"""Text the page draws after it has loaded goes through setHTML (scripts/site/app.js), never straight to innerHTML (12-16).

put() runs the page's markup through zhKeep (Chinese line breaks: no line ends on "第" with its number on the next, no line starts with
closing punctuation) and oneDateStyle (one date style per page). A script that wrote innerHTML itself skipped both, and the faults came
back one place at a time (/official/, the table, the search messages). This fails on any innerHTML / outerHTML / insertAdjacentHTML write
in app.js that is not marked html-ok on the same line (an icon, a chart that is an svg, put() and setHTML themselves).

  python3 -B tests/test_html_writes.py
"""
import re
import sys
import unittest
from pathlib import Path

APP = Path(__file__).resolve().parent.parent / 'scripts' / 'site' / 'app.js'


class HtmlWrites(unittest.TestCase):
    def test_every_write_goes_through_setHTML(self):
        bad = []
        for n, line in enumerate(APP.read_text(encoding='utf-8').split('\n'), 1):
            if re.search(r'\.(?:innerHTML|outerHTML)\b\s*(?:/\*.*?\*/\s*)?\+?=(?!=)|insertAdjacentHTML\s*\(', line) and 'html-ok' not in line:
                bad.append(f'app.js:{n}: {line.strip()[:110]}')
        self.assertEqual(bad, [], 'write page text with setHTML(el, html), or mark the line html-ok when it is no page text:\n' + '\n'.join(bad))


if __name__ == '__main__':
    unittest.main(verbosity=2)
