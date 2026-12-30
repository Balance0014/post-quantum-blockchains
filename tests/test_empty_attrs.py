#!/usr/bin/env python3
"""scripts/empty_attrs.py sees an empty address and nothing else.   python3 -B tests/test_empty_attrs.py"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'scripts'))
import empty_attrs as E  # noqa: E402


class Empty(unittest.TestCase):
    def test_it(self):
        for h in ('<form class="a" action="" onsubmit="return false">', "<a href=''>x</a>", '<img alt="" src="">'):
            self.assertEqual(len(E.faults(h)), 1, h)
        for h in ('<img alt="" src="a.png">', '<a href="#x" title="">x</a>', '<input value="">', '<script>x=\'<a href="">\'</script>', '<img data-src="" alt="">'):
            self.assertEqual(E.faults(h), [], h)


if __name__ == '__main__':
    unittest.main(verbosity=0)
