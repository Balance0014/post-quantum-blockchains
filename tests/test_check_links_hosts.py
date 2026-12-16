"""scripts/check_links.py asks one host at a time, except GitHub's API and raw-file hosts, which carry about half of all the links
and took up to 29 minutes one at a time (12-16). Offline.

  python3 -B tests/test_check_links_hosts.py
"""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import check_links as C  # noqa: E402


def slots(host):
    s, n = C.host_slot(host), 0
    while s.acquire(blocking=False):
        n += 1
    for _ in range(n):
        s.release()
    return n


class Hosts(unittest.TestCase):
    def test_github_hosts_take_eight_at_once(self):
        self.assertEqual(slots('api.github.com'), 8)
        self.assertEqual(slots('raw.githubusercontent.com'), 8)

    def test_every_other_host_stays_at_one(self):
        for h in ('github.com', 'web.archive.org', 'explorer.nervos.org', 'gitlab.com', 'neptune.cash'):
            self.assertEqual(slots(h), 1, h)


if __name__ == '__main__':
    unittest.main(verbosity=2)
