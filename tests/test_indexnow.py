#!/usr/bin/env python3
"""0.7.31 (P180): a deploy reports to IndexNow only the pages that are new, say something else than the version before, or are gone, at most
500 in one request; nothing is sent when nothing changed. Nothing here reaches the network."""
import json
import re
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import indexnow as N  # noqa: E402

NOW = json.loads((ROOT / 'data/page-dates.json').read_text(encoding='utf-8'))['pages']


class IndexNow(unittest.TestCase):
    def run_both(self, served):
        """One deploy: `served` maps an address of the live site to its text before the deploy. Returns the requests sent after it."""
        sent = []
        with tempfile.TemporaryDirectory() as d:
            f = str(Path(d) / 'prev.json')
            self.assertEqual(N.main(['--before', f], fetch=lambda u: served.get(u[len(N.SITE):])), 0)
            self.assertEqual(N.main(['--after', f], send=lambda urls: sent.append(urls) or 200), 0)
        return sent

    def test_only_changed_new_and_removed_pages(self):
        prev = dict(NOW)
        a, b, c = sorted(NOW)[1:4]
        prev[a] = [NOW[a][0], 'other words']  # other words, recorded on the same day
        del prev[b]  # new in this version
        prev['chains/gone/'] = ['2026-12-01', 'x']  # gone from this version
        prev[c] = ['2026-01-01', NOW[c][1]]  # the same words, whatever the day says
        self.assertEqual(self.run_both({'data/page-dates.json': json.dumps({'pages': prev})}), [sorted(N.SITE + p for p in (a, b, 'chains/gone/'))])

    def test_nothing_changed_sends_nothing(self):
        self.assertEqual(self.run_both({'data/page-dates.json': json.dumps({'pages': NOW})}), [])

    def test_a_site_without_a_ledger_is_read_from_its_sitemap(self):
        a = sorted(NOW)[1]
        xml = ''.join(f'<url><loc>{N.SITE}{p}</loc><lastmod>{"2026-01-01" if p == a else d}</lastmod></url>' for p, (d, _) in NOW.items())
        self.assertEqual(self.run_both({'sitemap.xml': xml}), [[N.SITE + a]])

    def test_a_deploy_of_the_same_pages_twice_a_day_still_tells_them_apart(self):
        prev = {p: [d, 'before'] if i % 2 else [d, s] for i, (p, (d, s)) in enumerate(sorted(NOW.items()))}
        sent = self.run_both({'data/page-dates.json': json.dumps({'pages': prev}), 'sitemap.xml': ''})
        self.assertEqual(sum(map(len, sent)), len(NOW) // 2)

    def test_no_word_from_the_site_is_no_report(self):
        with self.assertRaises(SystemExit):
            N.live(lambda u: None)

    def test_at_most_500_in_one_request(self):
        pages = [f'p{i:04d}/' for i in range(1203)]
        got = N.batches(pages)
        self.assertEqual([len(x) for x in got], [500, 500, 203])
        self.assertEqual([u for x in got for u in x], [N.SITE + p for p in pages])

    def test_the_deploy_keeps_the_version_before_and_reports_after(self):
        y = (ROOT / '.github/workflows/pages.yml').read_text(encoding='utf-8')
        at = [y.index('indexnow.py --before'), y.index('actions/deploy-pages@'), y.index('indexnow.py --after')]
        self.assertEqual(at, sorted(at), 'the live ledger is read before the deploy replaces it')
        self.assertEqual(set(re.findall(r'indexnow\.py --(?:before|after) (\S+)', y)), {'"$RUNNER_TEMP/live-pages.json"'})
        b = (ROOT / 'scripts/build_site.py').read_text(encoding='utf-8')
        self.assertRegex(b, r"copyfile\(PD\.LEDGER, out / 'data' / 'page-dates\.json'\)", 'the site serves the ledger the next deploy compares with')


if __name__ == '__main__':
    unittest.main(verbosity=1)
