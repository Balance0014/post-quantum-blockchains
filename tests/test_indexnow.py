#!/usr/bin/env python3
"""0.7.31 (P180): a deploy reports to IndexNow only the pages that are new, say something else than the version before, or are gone, at most
500 of them; nothing is sent when nothing changed. Nothing here reaches the network."""
import io
import json
import re
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import indexnow as N  # noqa: E402

NOW = json.loads((ROOT / 'data/page-dates.json').read_text(encoding='utf-8'))['pages']


class Answer(io.BytesIO):
    status = 200


class IndexNow(unittest.TestCase):
    def deploy(self, live):
        """One deploy: `live` is the ledger the site served before it (None: it had none). Returns the addresses sent after it."""
        sent = []

        def urlopen(req, timeout):
            if isinstance(req, str):
                self.assertEqual(req, N.SITE + 'page-dates.json')
                if live is None:
                    raise urllib.error.HTTPError(req, 404, 'Not Found', {}, None)
                return Answer(json.dumps({'pages': live}).encode())
            sent.append(json.loads(req.data)['urlList'])
            return Answer()
        with tempfile.TemporaryDirectory() as d, mock.patch.object(N.urllib.request, 'urlopen', urlopen), mock.patch('builtins.print'):
            N.save(f'{d}/before.json')
            N.send(f'{d}/before.json')
        self.assertLessEqual(len(sent), 1, 'one request a deploy')
        return sent[0] if sent else []

    def test_only_changed_new_and_removed_pages(self):
        prev = dict(NOW)
        a, b, c = sorted(NOW)[1:4]
        prev[a] = [NOW[a][0], 'other words']  # other words, recorded on the same day
        del prev[b]  # new in this version
        prev['chains/gone/'] = ['2026-12-01', 'x']  # gone from this version
        prev[c] = ['2026-01-01', NOW[c][1]]  # the same words, whatever the day says
        self.assertEqual(sorted(self.deploy(prev)), sorted(N.SITE + p for p in (a, b, 'chains/gone/')))

    def test_nothing_changed_sends_nothing(self):
        self.assertEqual(self.deploy(NOW), [])

    def test_a_site_without_a_ledger_sends_nothing(self):
        self.assertEqual(self.deploy(None), [])

    def test_at_most_500_the_shortest_addresses_first(self):
        got = self.deploy({**{p: [d, 'before'] for p, (d, _) in NOW.items()}, **{f'gone/{i:04d}/{"x" * 60}/': ['2026-12-01', 'x'] for i in range(600)}})
        self.assertEqual(len(got), 500)
        self.assertEqual(got[0], N.SITE, 'the home page')
        self.assertLessEqual({N.SITE + p for p in NOW}, set(got), 'the pages with short addresses before the long ones')

    def test_the_deploy_keeps_the_version_before_and_reports_after(self):
        y = (ROOT / '.github/workflows/pages.yml').read_text(encoding='utf-8')
        at = [y.index('indexnow.py --save'), y.index('actions/deploy-pages@'), y.index('indexnow.py --before')]
        self.assertEqual(at, sorted(at), 'the live ledger is read before the deploy replaces it')
        self.assertEqual(set(re.findall(r'indexnow\.py --(?:save|before) (\S+)', y)), {'"$RUNNER_TEMP/before.json"'})
        b = (ROOT / 'scripts/build_site.py').read_text(encoding='utf-8')
        self.assertRegex(b, r"copyfile\(PD\.LEDGER, out / 'page-dates\.json'\)", 'the site serves the ledger the next deploy compares with')


if __name__ == '__main__':
    unittest.main(verbosity=1)
