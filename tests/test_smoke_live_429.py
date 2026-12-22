"""The live card check (scripts/og_published.py live(), run by scripts/smoke_live.py): a 429 from GitHub Pages is never "address stopped
answering" (12-13..15: 629 of 6,290 addresses answered 429 and issues #57 and #62 were opened for it). Offline: the server is a fake,
and no real time passes (sleep is recorded, not slept).

  python3 -B tests/test_smoke_live_429.py
"""
import email.message
import io
import os
import sys
import unittest
import urllib.error
from pathlib import Path

ROOT = Path(os.environ.get('PQ_ROOT') or Path(__file__).resolve().parents[1])
sys.path.insert(0, str(ROOT / 'scripts'))
import og_published as OGP  # noqa: E402

BASE = 'https://site.test/b/'


class Resp:
    def __init__(self, status=200, ctype='image/png'):
        self.status, self.headers = status, {'Content-Type': ctype}

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def http_error(code, retry_after=None):
    h = email.message.Message()
    if retry_after is not None:
        h['Retry-After'] = str(retry_after)
    return urllib.error.HTTPError('https://site.test/x', code, 'x', h, io.BytesIO(b''))


class Server:
    """answers[address] is a list of answers given in turn (the last one repeats): a Resp, or an exception to raise."""
    def __init__(self, answers=None, default=None):
        self.answers, self.default, self.asked = answers or {}, default or Resp(), []

    def __call__(self, req, timeout=None):
        a = req.full_url[len(BASE):]
        self.asked.append(a)
        seq = self.answers.get(a)
        if not seq:
            r = self.default
        else:
            r = seq.pop(0) if len(seq) > 1 else seq[0]
        if isinstance(r, Exception):
            raise r
        return r


class FakePacer:
    def __init__(self):
        self.held = []

    def wait(self):
        pass

    def hold(self, s):
        self.held.append(s)


LEDGER = {'about': '', 'legacy': {'a7ad5ce441': {'run': 1, 'until': '2027-01-09'}}, 'legacy_cards': [f'en/p{i}.png' for i in range(40)],
          'cards': {f'en/p{i}.png': '2026-12-10' for i in range(40)}}
DAY = '2026-12-15'


def run(server, **kw):
    kw.setdefault('pacer', FakePacer())
    kw.setdefault('sleep', lambda s: None)
    kw.setdefault('sample', 10)
    return OGP.live(BASE, ledger=LEDGER, day=DAY, seed=7, opener=server, workers=1, **kw)


class Probe(unittest.TestCase):
    def go(self, *seq, **kw):
        a = 'og/en/p1.png'
        srv = Server({a: list(seq)})
        pacer = FakePacer()
        return OGP.probe(BASE + a, srv, pacer, lambda s: None), srv, pacer

    def test_429_then_200_is_ok_after_waiting_for_retry_after(self):
        r, srv, pacer = self.go(http_error(429, 7), Resp())
        self.assertEqual(r, ('ok', ''))
        self.assertEqual(len(srv.asked), 2)
        self.assertEqual(pacer.held, [7])  # every request waits for what the server asked

    def test_persistent_429_is_not_checked_not_broken(self):
        r, srv, pacer = self.go(http_error(429, 2))
        self.assertEqual(r[0], 'limited')
        self.assertEqual(len(srv.asked), 1 + OGP.TRIES_429)  # a bounded number of asks
        self.assertEqual(len(pacer.held), OGP.TRIES_429)

    def test_retry_after_is_bounded_and_defaults_when_missing(self):
        r, srv, pacer = self.go(http_error(429, 100000), http_error(429), Resp())
        self.assertEqual(r, ('ok', ''))
        self.assertEqual(pacer.held, [OGP.RETRY_AFTER_MAX, 10])

    def test_404_is_broken(self):
        r, srv, _ = self.go(http_error(404))
        self.assertEqual(r, ('bad', '404'))
        self.assertEqual(len(srv.asked), 1)

    def test_an_answer_that_is_not_an_image_is_broken(self):
        r, _, _ = self.go(Resp(200, 'text/html; charset=utf-8'))
        self.assertEqual(r[0], 'bad')

    def test_a_server_error_is_broken_and_a_dead_connection_is_asked_twice(self):
        self.assertEqual(self.go(http_error(500))[0], ('bad', '500'))
        r, srv, _ = self.go(OSError('timed out'))
        self.assertEqual((r[0], len(srv.asked)), ('bad', 2))


class Live(unittest.TestCase):
    def test_what_is_asked_is_the_current_version_plus_a_seeded_sample_of_the_older(self):
        res = run(Server())
        cur = {'og/' + p for p in LEDGER['cards']}
        self.assertEqual(set(res['need']) & cur, cur)
        self.assertEqual(len(res['need']), len(cur) + 10)
        self.assertEqual(res['older'], 40)
        self.assertEqual(res['seed'], 7)
        self.assertEqual(res['need'], run(Server())['need'])  # the same seed picks the same
        self.assertNotEqual(res['need'], OGP.live(BASE, ledger=LEDGER, day=DAY, seed=8, opener=Server(), workers=1, pacer=FakePacer(), sample=10)['need'])

    def test_a_429_that_goes_away_passes(self):
        a = 'og/en/p3.png'
        res = run(Server({a: [http_error(429, 1), Resp()]}))
        line, problems = OGP.judge(res)
        self.assertEqual((res['bad'], res['limited'], problems), ([], [], []))

    def test_a_429_that_stays_is_listed_as_not_checked_and_is_not_a_failure(self):
        a = 'og/en/p3.png'
        res = run(Server({a: [http_error(429, 1)]}))
        line, problems = OGP.judge(res)
        self.assertEqual(res['bad'], [])
        self.assertEqual(len(res['limited']), 1)
        self.assertEqual(problems, [])
        self.assertIn('1 not checked', line)
        self.assertIn('seed 7', line)

    def test_a_404_fails_the_run(self):
        a = 'og/en/p3.png'
        line, problems = OGP.judge(run(Server({a: [http_error(404)]})))
        self.assertEqual(len(problems), 1)
        self.assertIn(f'stopped answering: {a}: 404', problems[0])

    def test_a_non_image_fails_the_run(self):
        line, problems = OGP.judge(run(Server({'og/en/p3.png': [Resp(200, 'text/html')]})))
        self.assertEqual(len(problems), 1)

    def test_too_few_checked_fails_and_says_so(self):  # the host answers 429 to everything: nothing was learned
        res = run(Server(default=http_error(429, 1)))
        line, problems = OGP.judge(res)
        self.assertEqual(res['bad'], [])
        self.assertEqual(res['checked'], 0)
        self.assertEqual(len(problems), 1)
        self.assertIn('too few', problems[0])
        self.assertNotIn('stopped answering', problems[0])

    def test_the_time_budget_leaves_the_rest_not_checked(self):
        t = iter(range(0, 10 ** 6, 100))
        res = run(Server(), budget=250, clock=lambda: next(t))
        self.assertGreater(len(res['limited']), 0)
        self.assertEqual(res['bad'], [])
        self.assertTrue(OGP.judge(res)[1])  # most were not reached: the run fails as too few


class PacerTest(unittest.TestCase):
    def test_requests_are_spaced_and_a_hold_delays_the_next(self):
        now, slept = [100.0], []
        def sleep(s):
            slept.append(round(s, 3))
            now[0] += s
        p = OGP.Pacer(0.5, clock=lambda: now[0], sleep=sleep)
        p.wait(); p.wait(); p.wait()
        self.assertEqual(slept, [0.5, 0.5])
        p.hold(20)
        p.wait()
        self.assertEqual(slept[-1], 20.0)


class Passing5xx(unittest.TestCase):
    """12-22: a passing 503 from GitHub Pages is asked again; one that never clears, and a 404, still fail."""
    def test_a_503_that_clears_is_ok(self):
        sv = Server({'og/en/p1.png': [http_error(503), http_error(502), Resp()]})
        slept = []
        self.assertEqual(OGP.probe(BASE + 'og/en/p1.png', sv, None, slept.append), ('ok', ''))
        self.assertEqual(slept, [5, 30])

    def test_a_503_that_never_clears_is_bad(self):
        sv = Server({'og/en/p1.png': [http_error(503)]})
        self.assertEqual(OGP.probe(BASE + 'og/en/p1.png', sv, None, lambda s: None), ('bad', '503'))
        self.assertEqual(len(sv.asked), 1 + len(OGP.WAIT_5XX))

    def test_a_404_is_not_asked_again(self):
        sv = Server({'og/en/p1.png': [http_error(404)]})
        self.assertEqual(OGP.probe(BASE + 'og/en/p1.png', sv, None, lambda s: None), ('bad', '404'))
        self.assertEqual(len(sv.asked), 1)


class Wiring(unittest.TestCase):
    def test_smoke_live_uses_the_sample_and_prints_what_was_not_checked(self):
        src = (ROOT / 'scripts/smoke_live.py').read_text(encoding='utf-8')
        self.assertIn('OGP.live(base, seed=seed)', src)
        self.assertIn('OGP.judge(res)', src)
        self.assertIn('--seed', src)


if __name__ == '__main__':
    sys.exit(unittest.main(verbosity=2))
