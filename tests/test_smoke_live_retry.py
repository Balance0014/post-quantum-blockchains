#!/usr/bin/env python3
"""scripts/smoke_live.py asks again after a 5xx or no answer: one blip passes and is listed, two failures fail, a 404 is final."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'scripts'))
import smoke_live as S  # noqa: E402


class Retry(unittest.TestCase):
    def setUp(self):
        self.wait, S.RETRY_WAIT = S.RETRY_WAIT, 0
        S.BLIPS.clear()

    def tearDown(self):
        S.RETRY_WAIT = self.wait
        S.BLIPS.clear()

    def ask(self, *codes):
        left = list(codes)
        code = S.once_more(lambda url: (left.pop(0), ''))('https://example.org/')[0]
        return code, len(codes) - len(left), len(S.BLIPS)

    def test_blip_recovers_and_is_listed(self):
        self.assertEqual(self.ask(503, 200), (200, 2, 1))
        self.assertEqual(self.ask(0, 200), (200, 2, 2))

    def test_two_failures_fail(self):
        self.assertEqual(self.ask(503, 503), (503, 2, 0))
        self.assertEqual(self.ask(503, 404), (404, 2, 0))

    def test_other_answers_are_final(self):
        self.assertEqual(self.ask(404, 200), (404, 1, 0))
        self.assertEqual(self.ask(429, 200), (429, 1, 0))
        self.assertEqual(self.ask(200, 503), (200, 1, 0))


if __name__ == '__main__':
    unittest.main()
