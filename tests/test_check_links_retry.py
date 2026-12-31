"""check_links asks a link that timed out, or whose connection was refused or reset, once more at the end of the run, and only then judges it (12-10: two PRs went red
on one-off timeouts at web.archive.org and xmrchain.net). Other failures are judged at once; two timeouts are still broken."""
import os
import re
import sys
import threading
import time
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

    def test_a_refused_or_reset_connection_is_asked_again(self):
        first = {'https://web.archive.org/web/1/https://a.example/': (0, 'URLError: <urlopen error [Errno 111] Connection refused>'),
                 'https://b.example/': (0, 'ConnectionResetError: [Errno 104] Connection reset by peer')}
        results, again, _ = self.run_with(first, {u: (200, '') for u in first})
        self.assertEqual(sorted(again), sorted(first))
        self.assertTrue(all(s == 200 for s, _ in results.values()))

    def test_two_refusals_stay_a_failure(self):
        u = 'https://b.example/'
        results, _, _ = self.run_with({u: (0, 'URLError: <urlopen error [Errno 111] Connection refused>')},
                                      {u: (0, 'URLError: <urlopen error [Errno 111] Connection refused>')})
        self.assertEqual(results[u][0], 0)

    def test_two_timeouts_then_an_answer_is_open(self):
        u = 'https://pqch.example/'
        answers = iter([TIMEOUT, (200, '')])
        results = {u: TIMEOUT}
        again = C.recheck_timeouts(results, fetch_one=lambda _: next(answers), wait=0)
        self.assertEqual(again, [u])
        self.assertEqual(results[u][0], 200)

    def test_three_timeouts_stay_a_failure(self):
        u = 'https://a.example/'
        asked = []
        results = {u: TIMEOUT}
        C.recheck_timeouts(results, fetch_one=lambda x: asked.append(x) or TIMEOUT, wait=0)
        self.assertEqual(len(asked), 2)
        self.assertEqual(results[u][0], 0)

    def test_a_timeout_on_an_allowlisted_host_is_excused_and_a_404_is_not(self):
        links = {'https://medium.com/a': 'x', 'https://gone.example/': 'x'}
        results = {'https://medium.com/a': TIMEOUT, 'https://gone.example/': (404, 'Not Found')}
        broken, excused, _ = C.classify(results, links, {'medium.com': 'bot protection'})
        self.assertEqual([r[0] for r in excused], ['https://medium.com/a'])
        self.assertEqual([r[0] for r in broken], ['https://gone.example/'])
        src = (ROOT / 'scripts/check_links.py').read_text(encoding='utf-8')
        self.assertIn('::warning::allowlisted host timed out', src)

    def test_a_404_or_a_certificate_error_is_not_asked_again(self):
        first = {'https://gone.example/': (404, 'Not Found'),
                 'https://cert.example/': (0, 'URLError: <urlopen error [SSL: CERTIFICATE_VERIFY_FAILED] certificate verify failed>'),
                 'https://dns.example/': (0, 'URLError: <urlopen error [Errno 8] nodename nor servname provided, or not known>')}
        results, again, asked = self.run_with(first, {})
        self.assertEqual((again, asked), ([], []))
        self.assertEqual(results, first)

    def test_a_site_that_never_ends_holds_no_round(self):
        # 12-31: the patrol's step ran into its 40 minutes in the second round, and not one link was reported
        go = threading.Event()
        def fetch(u):
            if 'drip' in u:
                go.wait(30)
            return (200, '')
        drip, good = 'https://drip.example/', 'https://good.example/'
        try:
            t = time.monotonic()
            results = {drip: TIMEOUT, good: TIMEOUT}
            C.recheck_timeouts(results, fetch_one=fetch, wait=0, limit=0.3)
            self.assertEqual(results, {drip: TIMEOUT, good: (200, '')})
            got = C.fetch_all([drip, good], fetch_one=fetch, limit=0.3)
            self.assertEqual((got[good][0], got[drip][0]), (200, 0))
            self.assertLess(time.monotonic() - t, 10)
        finally:
            go.set()

    def test_all_rounds_fit_in_the_step_of_the_patrol(self):
        yml = (ROOT / '.github/workflows/patrol.yml').read_text(encoding='utf-8')
        step = int(re.search(r'timeout-minutes: (\d+)\n(?:(?! *- name).*\n)*?.*check_links\.py', yml)[1])
        self.assertLess(C.LIMIT + C.RECHECK_ROUNDS * (C.RECHECK_WAIT + C.RECHECK_LIMIT), (step - 3) * 60)

    def test_main_runs_the_second_round(self):
        src = (ROOT / 'scripts/check_links.py').read_text(encoding='utf-8')
        body = src[src.index('def main():'):]
        self.assertIn('recheck_timeouts(results)', body)


class BotBlocked403(unittest.TestCase):
    """12-22: a 403 from a dated bot-blocking host is excused; a 404 or a 5xx from it, and a 403 from any other host, still fail."""
    def test_only_a_403_from_the_listed_host_is_excused(self):
        h = 'https://etc.blockscout.com/api/v2/stats'
        o = 'https://other.example/x'
        links = {h: ['p'], o: ['p']}
        broken, excused, _ = C.classify({h: (403, ''), o: (403, '')}, links, {})
        self.assertEqual([r[0] for r in excused], [h])
        self.assertEqual([r[0] for r in broken], [o])
        broken, excused, _ = C.classify({h: (404, '')}, links, {})
        self.assertEqual([r[0] for r in broken], [h])
        broken, excused, _ = C.classify({h: (503, '')}, links, {})
        self.assertEqual([r[0] for r in broken], [h])

    def test_the_printed_list_names_a_bot_wall_host_without_crashing(self):
        # 12-22: classify() excused the host, then the printed list looked it up in the allowlist only and raised
        # KeyError: 'etc.blockscout.com', so the run died before it named the one broken link
        h = 'https://etc.blockscout.com/api/v2/stats'
        a = 'https://medium.com/a'
        links = {h: ['p'], a: ['p']}
        allowed = {'medium.com': 'bot protection'}
        _, excused, _ = C.classify({h: (403, ''), a: TIMEOUT}, links, allowed)
        lines = C.excused_lines(excused, allowed)
        self.assertTrue(any(h in ln and 'bot wall' in ln and 'found 2026-12-22' in ln for ln in lines), lines)
        self.assertTrue(any(a in ln and 'bot protection' in ln for ln in lines), lines)

    def test_every_bot_wall_entry_is_dated(self):
        for host, why in C.BOT_BLOCKS_403.items():
            self.assertRegex(why, r'found \d{4}-\d{2}-\d{2}', host)

    def test_main_prints_the_excused_through_the_shared_reason(self):
        src = (ROOT / 'scripts/check_links.py').read_text(encoding='utf-8')
        body = src[src.index('def main():'):]
        self.assertIn('excused_lines(excused, allowed)', body)
        self.assertNotIn('allowed[urlparse', body)


class CiTimeouts(unittest.TestCase):
    """12-22: pqch.org times out from every CI runner on all three tries and answers from elsewhere. Only a timeout (or a refused or
    reset connection) from a dated CI-timeout host is excused; a 404, a 5xx, a dead host name or a certificate error from it still
    fails, and a timeout from any other host still fails."""
    def test_only_a_timeout_from_the_listed_host_is_excused(self):
        p, q, o = 'https://pqch.org', 'https://pqch.org/', 'https://other.example/'
        links = {p: ['a'], q: ['b'], o: ['c']}
        broken, excused, _ = C.classify({p: TIMEOUT, q: (0, 'ConnectionRefusedError: [Errno 111] Connection refused'), o: TIMEOUT}, links, {})
        self.assertEqual(sorted(r[0] for r in excused), [p, q])
        self.assertEqual([r[0] for r in broken], [o])
        for bad in ((404, 'Not Found'), (503, ''), (0, 'URLError: <urlopen error [Errno -2] Name or service not known>'),
                    (0, 'URLError: <urlopen error [SSL: CERTIFICATE_VERIFY_FAILED] certificate verify failed>')):
            broken, excused, _ = C.classify({p: bad}, {p: ['a']}, {})
            self.assertEqual(([r[0] for r in broken], excused), ([p], []), bad)

    def test_the_printed_list_names_the_reason_and_warns(self):
        p = 'https://pqch.org'
        _, excused, _ = C.classify({p: TIMEOUT}, {p: ['a']}, {})
        lines = C.excused_lines(excused, {})
        self.assertTrue(any(ln.startswith('::warning::') and p in ln for ln in lines), lines)
        self.assertTrue(any(p in ln and 'times out from CI' in ln and 'found 2026-12-22' in ln for ln in lines), lines)

    def test_every_entry_is_dated(self):
        for host, why in C.CI_TIMEOUTS.items():
            self.assertRegex(why, r'found \d{4}-\d{2}-\d{2}', host)


class ASiteThatNeverEnds(unittest.TestCase):
    """12-30: one connection that never ended held the daily patrol for over two hours."""
    def test_the_run_ends_and_only_the_hanging_link_has_no_answer(self):
        import subprocess
        code = """
import sys, time
sys.path.insert(0, %r)
import check_links as C
C.collect = lambda read=None: {'https://ok.example/a': ['a'], 'https://slow.example/b': ['b']}
C.fetch = lambda u: time.sleep(60) if 'slow' in u else (200, '')
C.LIMIT = 1
C.view_only = lambda read=None: {}
sys.argv = ['check_links.py']
exec(compile(open(C.__file__, encoding='utf-8').read().split("if __name__ == '__main__':")[1].join(["if True:", ""]), 'end', 'exec'), C.__dict__)
""" % str(ROOT / 'scripts')
        r = subprocess.run([sys.executable, '-B', '-c', code], capture_output=True, text=True, timeout=20)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn('NOT JUDGED, source (warning, never fails the run) no answer when the run\'s time was up: https://slow.example/b', r.stdout)
        self.assertIn('2 links: 1 open', r.stdout)


if __name__ == '__main__':
    sys.exit(unittest.main(verbosity=2))
