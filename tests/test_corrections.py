"""A corrections issue's "Now <date>" row must match the chain's latest milestone (0.7.3 J2)."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import validate as V  # noqa: E402


def issue(zh):
    return {'date': '2026-12-03', 'kind': 'corrections', 'chains': [
        {'chain': 't', 'short': {'en': 'x', 'zh': 'x'}, 'items': [{'field': 'latest', 'en': 'Now.', 'zh': zh}]}]}


class Corrections(unittest.TestCase):
    def run_on(self, zh, latest):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / 'data' / 'changes').mkdir(parents=True)
            (Path(d) / 'data' / 'changes' / '2026-12-03.json').write_text(json.dumps(issue(zh), ensure_ascii=False))
            return V.corrections_errors([{'id': 't', 'latest_step': {'date': latest}}], root=Path(d))

    def test_matching_date_passes(self):
        self.assertEqual(self.run_on('现为 2026-09-09。', '2026-09-09'), [])

    def test_stale_date_fails(self):
        errs = self.run_on('现为 2026-09-07。', '2026-09-09')
        self.assertTrue(errs and '2026-09-07' in errs[0], errs)

    def test_same_day_files_are_read_date_first_then_plain_then_b_c(self):
        # '2026-12-16.json' sorts after '2026-12-16-b.json' by name; the newest issue of the day must still win
        def f(d, name, zh):
            (Path(d) / 'data' / 'changes' / name).write_text(json.dumps(dict(issue(zh), date='2026-12-16'), ensure_ascii=False))
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / 'data' / 'changes').mkdir(parents=True)
            f(d, '2026-12-16.json', '现为 2026-12-01。')
            f(d, '2026-12-16-b.json', '现为 2026-12-02。')
            f(d, '2026-12-16-c.json', '现为 2026-12-05。')
            chains = [{'id': 't', 'latest_step': {'date': '2026-12-05'}}]
            self.assertEqual(V.corrections_errors(chains, root=Path(d)), [])
            self.assertTrue(V.corrections_errors([{'id': 't', 'latest_step': {'date': '2026-12-01'}}], root=Path(d)))

    def test_the_real_issues_pass(self):
        self.assertEqual(V.corrections_errors(V.read('chains.json')['chains']), [])


if __name__ == '__main__':
    unittest.main()
