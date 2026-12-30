#!/usr/bin/env python3
"""No page shows a reader the name of a value in place of the value (0.7.54: the method page said "the CoinGecko top {top_n}"). Every built page,
both languages: its words, its title, and what a search result, a screen reader or a tooltip says.

  python3 -B tests/test_no_open_places.py [built site]   (builds one when none is given)
"""
import re
import unittest
from html import unescape

import built  # tests/built.py: the one built site

CODE = re.compile(r'(?s)<(script|style)\b.*?</\1>|<!--.*?-->')
OPEN = re.compile(r'\{\{?[a-z][a-z0-9_.-]*\}')
# the address of a chain's data file is written with {id} on the data pages, and says so: "replace {id} with a chain id"
MEANT = {('data/index.html', '{id}'), ('zh/data/index.html', '{id}')}


def open_places(html):
    return OPEN.findall(unescape(CODE.sub('', html)))


class NoOpenPlaces(unittest.TestCase):
    def test_it_sees_one(self):
        self.assertEqual(open_places('<p>前 {top_n} 名</p><meta content="{{asof}}"><script>f({a})</script>'), ['{top_n}', '{{asof}'])

    def test_every_page(self):
        site, bad, n = built.site(), [], 0
        for p in sorted(site.rglob('*.html')):
            n, rel = n + 1, p.relative_to(site).as_posix()
            bad += [f'{rel}: {w}' for w in open_places(p.read_text(encoding='utf-8')) if (rel, w) not in MEANT]
        self.assertGreater(n, 300)
        self.assertEqual(bad, [], 'a value that was never put in')


if __name__ == '__main__':
    unittest.main()
