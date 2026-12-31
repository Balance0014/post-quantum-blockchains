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

    def test_a_new_copy_is_read_from_the_address_the_answer_leads_to(self):  # 12-29
        for at, h in (('https://web.archive.org/web/20261229081500/https://a.org/x', {}), ('https://web.archive.org/save/x', {'Content-Location': '/web/20261229081500/https://a.org/x'})):
            with mock.patch.object(S, 'get', lambda url, timeout=40: (at, h, b'')):
                self.assertEqual(S.save('https://a.org/x'), {'snapshot': 'https://web.archive.org/web/20261229081500/https://a.org/x', 'date': '2026-12-29'})
        with mock.patch.object(S, 'get', lambda url, timeout=40: ('https://web.archive.org/save/x', {}, b'')):
            self.assertIsNone(S.save('https://a.org/x'))

    def test_the_other_files_count_too_and_keep_their_copies(self):  # 12-29: main() dropped every copy whose source was not in chains.json
        doc = json.dumps({'a': [{'url': 'https://gov.example/a'}, 'https://x.com/a/status/1', {'q': 'text https://not.a/link', 'g': 'https://github.com/a/b'}]})
        self.assertEqual(S.more_urls(lambda n: doc), ['https://gov.example/a'])
        self.assertGreater(len(S.more_urls()), 100)
        kept = {'https://gov.example/a': {'snapshot': 'https://web.archive.org/web/20261229081500/https://gov.example/a', 'date': '2026-12-29'}}
        with tempfile.TemporaryDirectory() as d, mock.patch.object(S, 'OUT', Path(d) / 'a.json'), mock.patch.object(S, 'more_urls', return_value=list(kept)), \
                mock.patch.object(sys, 'argv', ['x', '--lookups', '0']):
            S.OUT.write_text(json.dumps({'snapshots': kept, 'tried': {}}))
            S.main()
            self.assertEqual(json.loads(S.OUT.read_text())['snapshots'], kept)

    def test_a_copy_stays_while_any_data_file_names_its_source(self):
        """12-31: 387 copies of 1,099 went in one patrol: their sources stand in fields the list to look up does not read. The second time (12-29)."""
        with tempfile.TemporaryDirectory() as t:
            (Path(t) / 'data/pages').mkdir(parents=True)
            (Path(t) / 'data/chains.json').write_text('{"chains": [{"any_new_field": {"deep": ["https://a.org/1"]}}]}', encoding='utf-8')
            (Path(t) / 'data/pages/q.json').write_text('{"src": "https://b.org/2"}', encoding='utf-8')
            (Path(t) / 'data/source-archive.json').write_text('{"snapshots": {"https://gone.org/": 1}}', encoding='utf-8')
            kept = S.still_used(dict.fromkeys(['https://a.org/1', 'https://b.org/2', 'https://gone.org/', 'https://x.com/a/1'], 1), [], S.linked(Path(t)))
        self.assertEqual(sorted(kept), ['https://a.org/1', 'https://b.org/2'])
        snaps = json.loads(S.OUT.read_text(encoding='utf-8'))['snapshots']
        chains = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
        kept = S.still_used(snaps, {*S.source_urls(chains), *S.more_urls()}, S.linked())
        self.assertLess(len(snaps) - len(kept), 20, 'the next patrol would drop this many copies')

    def test_capped_and_a_failure_is_skipped(self):
        urls = [f'https://example.org/{i}' for i in range(10)]
        calls = []
        def fake_get(url, timeout=40):
            calls.append(url)
            raise OSError('network down')
        with tempfile.TemporaryDirectory() as d, mock.patch.object(S, 'OUT', Path(d) / 'a.json'), \
                mock.patch.object(S, 'source_urls', return_value=urls), mock.patch.object(S, 'more_urls', return_value=[]), mock.patch.object(S, 'get', fake_get), \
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
