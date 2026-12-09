"""scripts/source_archive.py (§6.6, 12-09): x.com links are never looked up or submitted, runs are capped, and a
failure never stops the run or the build."""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import source_archive as S  # noqa: E402


class SourceArchive(unittest.TestCase):
    def test_never_touches_x_or_archive_links(self):
        for u in ('https://x.com/a/status/1', 'https://mobile.x.com/a', 'https://twitter.com/a', 'https://t.co/abc',
                  'https://web.archive.org/web/2024/https://a.org', 'https://archive.ph/abc'):
            self.assertTrue(S.NEVER.match(u), u)
        for u in ('https://web3.okx.com/xlayer', 'https://github.com/x/y', 'https://example.com/x.com'):
            self.assertFalse(S.NEVER.match(u), u)
        chains = [{'milestones': [{'source_url': 'https://x.com/a/status/1'}, {'source_url': 'https://github.com/a/b/pull/1'},
                                  {'source_url': 'https://api.blockchair.com/x'}], 'sources': [{'url': 'https://twitter.com/a'}]}]
        self.assertEqual(S.source_urls(chains), ['https://github.com/a/b/pull/1'])
        live = S.source_urls(json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains'])
        self.assertFalse([u for u in live if S.NEVER.match(u)])

    def test_capped_and_a_failure_is_skipped(self):
        urls = [f'https://example.org/{i}' for i in range(10)]
        calls = []
        def fake_get(url, timeout=40):
            calls.append(url)
            raise OSError('network down')
        with tempfile.TemporaryDirectory() as d, mock.patch.object(S, 'OUT', Path(d) / 'a.json'), \
                mock.patch.object(S, 'source_urls', return_value=urls), mock.patch.object(S, 'get', fake_get), \
                mock.patch.object(S.time, 'sleep'), mock.patch.object(sys, 'argv', ['x', '--lookups', '3']):
            S.main()
            doc = json.loads((Path(d) / 'a.json').read_text(encoding='utf-8'))
        self.assertEqual(len(calls), 3)
        self.assertEqual(doc['snapshots'], {})
        self.assertEqual(sorted(doc['tried']), urls[:3])

    def test_the_script_always_exits_0(self):
        r = subprocess.run([sys.executable, '-B', str(ROOT / 'scripts' / 'source_archive.py'), '--lookups', 'not-a-number'],
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)


if __name__ == '__main__':
    unittest.main(verbosity=2)
