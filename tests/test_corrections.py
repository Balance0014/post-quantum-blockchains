"""A corrections issue's "Now <date>" row must match the chain's latest milestone (0.7.3 J2)."""
import datetime as dt
import json
import re
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import built  # noqa: E402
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

    def test_an_issue_names_a_version_that_was_not_out_before_it(self):
        """0.7.40: the issue of 21 December named 0.7.24, released the day before; what it lists went out with 0.7.26"""
        root = Path(__file__).resolve().parents[1]
        out = {v: dt.datetime.strptime(d, '%B %d, %Y').date().isoformat()
               for v, d in re.findall(r'(?m)^## (\d+\.\d+(?:\.\d+)?) — (\w+ \d+, \d{4})$', (root / 'CHANGELOG.md').read_text(encoding='utf-8'))}
        named = {p.name: json.loads(p.read_text(encoding='utf-8')) for p in (root / 'data/changes').glob('*.json')}
        named = {k: (d['version'].lstrip('v'), d['date']) for k, d in named.items() if isinstance(d, dict) and d.get('version') and d.get('date')}
        self.assertGreater(len(named), 5)
        self.assertEqual({k: (v, day) for k, (v, day) in named.items() if v in out and out[v] < day}, {})
        self.assertEqual({k: v for k, (v, _) in named.items() if v not in out and not (root / 'archive/v' / v).is_dir()}, {})

    def test_the_counts_on_the_pages_are_the_counts_of_the_records(self):
        """0.7.41: 0.7.40 went out with two records (18 chains, 20 changes; 48 chains, 67) and the updates page said 67; the issue of 24 December said
        "Eight chain pages" over nine. The updates page counts all records of its version, each record names the others, a title counts by {n}."""
        root = Path(__file__).resolve().parents[1]
        docs = {p.stem: json.loads(p.read_text(encoding='utf-8')) for p in (root / 'data/changes').glob('*.json')}
        docs = {k: d for k, d in docs.items() if d.get('kind') == 'corrections'}
        for k, d in docs.items():
            for t in d['title'].values():
                self.assertNotRegex(t, r'(?i)(?:\d+|[a-z]+) chain(?:s| pages) (?:corrected|completed)|\d+ 条链(?:有更正|的页面)', f'{k}: a title counts its own chains with {{n}}')
        n = lambda ks: sum(len(g['items']) for k in ks for g in docs[k]['chains'])
        by = {}
        for k, d in docs.items():
            by.setdefault(d['version'], []).append(k)
        for pre in ('', 'zh/'):
            page = lambda rel: re.sub(r'<[^>]+>', '', re.search(r'<main.*?</main>', (built.site() / pre / rel / 'index.html').read_text(encoding='utf-8'), re.S)[0])
            top = re.search(r'(?:本站改动（|records \()(\d+)', page('changes'))
            newest = max(docs, key=lambda k: (tuple(int(x) for x in docs[k]['version'].split('.'))))
            self.assertEqual(int(top[1]), n(by[docs[newest]['version']]), f'{pre}changes/')
            for v, ks in by.items():
                for k in ks if len(ks) > 1 else []:
                    raw = (built.site() / pre / 'changes' / k / 'index.html').read_text(encoding='utf-8')
                    for o in ks:
                        self.assertTrue(o == k or f'changes/{o}/"' in raw[raw.find('cr-same'):][:900], f'{k} names {o}')
                    self.assertIn(str(n(ks)), page(f'changes/{k}'))


if __name__ == '__main__':
    unittest.main()
