"""scripts/build_site.py: the banned-word check reads text, not the script hashes of the content-security-policy (offline).

    python3 -B tests/test_banned_words.py
"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import build_site as B  # noqa: E402


class BannedWords(unittest.TestCase):
    def test_a_script_hash_is_not_text(self):
        # the hash that stopped the deploy of 2026-12-17
        csp = "script-src 'self' 'sha256-Jy5Ig5L7rq4bqU0yTJRjhUxLR4goBT5HBrhfzsD/buY=' 'sha256-a/sell+safe/x='"
        self.assertEqual(B.banned_words(csp), [])

    def test_the_word_in_text_is_still_found(self):
        self.assertEqual(B.banned_words("'sha256-abc/buY=' a good time to buy"), ['buy'])
        self.assertEqual(B.banned_words('现在买入'), ['买入'])


if __name__ == '__main__':
    unittest.main()
