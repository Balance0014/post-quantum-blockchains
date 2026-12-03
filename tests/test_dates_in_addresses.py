#!/usr/bin/env python3
"""The English pages write a day as "15 May 2025"; that must never happen inside a web address or a path shown as a link
label (example.org/2025-05-15-upgrade). scripts/lang_purity.py fails the build on such a date in any built page; this
checks its rule on fixtures, offline.

  python3 -B tests/test_dates_in_addresses.py
"""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import lang_purity as LP  # noqa: E402


class DatesInAddresses(unittest.TestCase):
    def test_a_rewritten_address_fails(self):
        for page in ('<a href="x">upgradespecs.bitcoincashnode.org/15 May 2025-upgrade</a>',
                     '<li>example.org/15 May 2025</li>', '<code>v1.15 May 2025</code>', '<a>15 May 2025-upgrade</a>'):
            self.assertTrue(LP.glued_dates('p.html', page), page)

    def test_a_date_in_running_text_passes(self):
        for page in ('<p>Released on 15 May 2025.</p>', '<p>(15 May 2025)</p>', '<p>15 May 2025–1 Jun 2025</p>',
                     '<li><b>15 May 2025</b><a>example.org/2025-05-15-upgrade</a></li>', '<p>on 2025-05-15, a fork</p>'):
            self.assertEqual(LP.glued_dates('p.html', page), [], page)


if __name__ == '__main__':
    unittest.main()
