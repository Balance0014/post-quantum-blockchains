#!/usr/bin/env python3
"""scripts/golden.py --online: a source that does not answer says nothing about the fact, a source that is gone or changed fails (0.7.55, P376).
Run: python3 -B tests/test_golden_online.py"""
import contextlib
import io
import sys
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import golden


def run(answer):
    out = io.StringIO()
    with mock.patch.object(golden, 'source_text', side_effect=answer), mock.patch.object(sys, 'argv', ['golden.py', '--online']), contextlib.redirect_stdout(out):
        return golden.main(), out.getvalue()


def http(code):
    return urllib.error.HTTPError('https://example.org', code, 'x', {}, None)


class Online(unittest.TestCase):
    def test_no_answer_is_not_judged(self):
        for e in (urllib.error.URLError('timed out'), TimeoutError('read'), http(502), golden.RateLimited('403')):
            code, out = run(e)
            self.assertEqual(code, 0, repr(e))
            self.assertIn('not judged', out)

    def test_gone_or_changed_fails(self):
        self.assertEqual(run(http(404))[0], 1)
        code, out = run(lambda src: 'something else')
        self.assertEqual(code, 1)
        self.assertIn('no longer shows', out)


if __name__ == '__main__':
    unittest.main()
