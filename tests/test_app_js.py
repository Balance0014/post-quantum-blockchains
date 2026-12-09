"""scripts/site/app.js and search.js are plain scripts: a top-level function declared twice is not an error, the later
one silently replaces the earlier. That is how a count-up of the home numbers outlived the version that had removed it
(0.7.4, 12-09). No top-level function or const name may appear twice.

  python3 -B tests/test_app_js.py
"""
import re
import unittest
from collections import Counter
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / 'scripts' / 'site'


class OneDeclaration(unittest.TestCase):
    def test_no_name_declared_twice(self):
        for f in ('app.js', 'search.js'):
            s = (SITE / f).read_text(encoding='utf-8')
            names = re.findall(r'^(?:async )?function (\w+)\(', s, re.M) + re.findall(r'^(?:const|let) (\w+) =', s, re.M)
            twice = sorted(n for n, k in Counter(names).items() if k > 1)
            self.assertEqual(twice, [], f'{f}: declared more than once at the top level: {twice}')


if __name__ == '__main__':
    unittest.main()
