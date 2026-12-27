"""Every page of the sitemap, and every kept version, can be reached by links from the home page.

0.7.45: a redesign took away the last link to /verify/ and the list of kept versions there; the pages stood, no reader could
get to them, and no check said so.

  python3 -B tests/test_reachable.py
"""
import re
import unittest

import built

HERE = '/post-quantum-blockchains/'


def reached(site, start=('', 'zh/')):
    seen, todo = set(), list(start)
    while todo:
        p = todo.pop()
        f = site / p / 'index.html'
        if p in seen or not f.is_file():
            continue
        seen.add(p)
        todo += [re.split('[?#]', x)[0] for x in re.findall(r'href="' + HERE + '([^"]*)"', f.read_text(encoding='utf-8'))]
    return seen


class Reachable(unittest.TestCase):
    def test_no_page_without_a_way_in(self):
        site = built.site()
        pages = set(re.findall(r'<loc>https?://[^/]+' + HERE + '([^<]*)</loc>', (site / 'sitemap.xml').read_text(encoding='utf-8')))
        self.assertGreater(len(pages), 200)
        seen = reached(site)
        self.assertEqual(sorted(pages - seen), [])
        # a version that keeps its pictures has a page of its own to open; a later one is a short page that leads to /verify/
        kept = {'v/' + v + '/' for v in re.findall(r'href="' + HERE + r'v/([0-9.]+)/"', (site / 'verify/index.html').read_text(encoding='utf-8'))}
        self.assertGreater(len(kept), 30)
        self.assertEqual(sorted(kept - seen), [])


if __name__ == '__main__':
    unittest.main()
