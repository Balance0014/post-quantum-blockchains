"""check_links asks a link that timed out once more at the end of the run, and only then judges it (12-10: two PRs went red
on one-off timeouts at web.archive.org and xmrchain.net). Other failures are judged at once; two timeouts are still broken."""
import os
import sys
import unittest
from pathlib import Path

ROOT = Path(os.environ.get('PQ_ROOT') or Path(__file__).resolve().parents[1])
sys.path.insert(0, str(ROOT / 'scripts'))
import check_links as C  # noqa: E402

TIMEOUT = (0, 'URLError: <urlopen error _ssl.c:999: The handshake operation timed out>')


class RecheckTimeouts(unittest.TestCase):
    def run_with(self, first, second):
        asked = []
        def fetch(u):
            asked.append(u)
            return second[u]
        results = dict(first)
        again = C.recheck_timeouts(results, fetch_one=fetch, wait=0)
        return results, again, asked

    def test_a_timeout_that_answers_the_second_time_is_open(self):
        results, again, _ = self.run_with({'https://a.example/': TIMEOUT}, {'https://a.example/': (200, '')})
        self.assertEqual(again, ['https://a.example/'])
        self.assertEqual(results['https://a.example/'][0], 200)

    def test_two_timeouts_stay_a_failure(self):
        results, _, _ = self.run_with({'https://a.example/': TIMEOUT}, {'https://a.example/': TIMEOUT})
        self.assertEqual(results['https://a.example/'][0], 0)

    def test_a_404_or_a_certificate_error_is_not_asked_again(self):
        first = {'https://gone.example/': (404, 'Not Found'),
                 'https://cert.example/': (0, 'URLError: <urlopen error [SSL: CERTIFICATE_VERIFY_FAILED] certificate verify failed>'),
                 'https://dns.example/': (0, 'URLError: <urlopen error [Errno 8] nodename nor servname provided, or not known>')}
        results, again, asked = self.run_with(first, {})
        self.assertEqual((again, asked), ([], []))
        self.assertEqual(results, first)

    def test_main_runs_the_second_round(self):
        src = (ROOT / 'scripts/check_links.py').read_text(encoding='utf-8')
        body = src[src.index('def main():'):]
        self.assertIn('recheck_timeouts(results)', body)


if __name__ == '__main__':
    sys.exit(unittest.main(verbosity=2))
