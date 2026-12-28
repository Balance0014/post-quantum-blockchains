"""Test which PR changes may skip the three-browser matrix, without writing Git objects."""
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import browser_scope as S  # noqa: E402


class BrowserScope(unittest.TestCase):
    BASE, HEAD, MERGE = 'a' * 40, 'b' * 40, 'c' * 40

    def small(self, file, before, after, status='M', parents=None, mode='100644'):
        header = f':100644 {mode} {"1" * 40} {"2" * 40} {status}\0{file}\0'
        replies = [f'{self.MERGE} {parents or self.BASE + " " + self.HEAD}\n'.encode(),
                   header.encode(), json.dumps(before).encode(), json.dumps(after).encode()]
        with patch.object(S, 'git', side_effect=replies):
            return S.small(self.BASE, self.HEAD)

    def test_existing_prose_and_numbers_are_small(self):
        before = {'bitcoin': {'today': {'en': 'There are 2 entries.', 'zh': '有 2 条。'}}}
        after = {'bitcoin': {'today': {'en': 'There are 3 records.', 'zh': '有 3 条。'}}}
        self.assertTrue(self.small('data/holders.json', before, after))

    def test_a_release_of_corrected_sentences_is_small_and_its_bookkeeping_alone_is_not(self):
        prose = ('data/chains.json', ':100644', '100644', 'M', {'chains': [{'id': 'bitcoin', 'note': {'en': 'A note.'}}]}, {'chains': [{'id': 'bitcoin', 'note': {'en': 'A new note.'}}]})
        days = ('data/page-dates.json', ':100644', '100644', 'M', {'pages': {'zh/chains/bitcoin/': ['2026-12-25', 'a' * 16], '': ['2026-12-25', 'a' * 16]}}, {'pages': {'zh/chains/bitcoin/': ['2026-12-26', 'b' * 16], '': ['2026-12-26', 'b' * 16]}})
        version = ('data/release.json', ':100644', '100644', 'M', {'version': '0.7.49', 'x_url': 'a'}, {'version': '0.7.50', 'x_url': 'a'})
        books = [(f, ':100644', '100644', 'M', None, None) for f in ('CHANGELOG.md', 'README.zh-CN.md')] + [('archive/v/0.7.50/data/chains.json', ':000000', '100644', 'A', None, None)]

        def run(*rows):
            raw = ''.join(f'{a} {b} {"1" * 40} {"2" * 40} {st}\0{file}\0' for file, a, b, st, _, _ in rows)
            blobs = [json.dumps(x).encode() for r in rows if r[4] is not None for x in r[4:]]
            with patch.object(S, 'git', side_effect=[f'{self.MERGE} {self.BASE} {self.HEAD}\n'.encode(), raw.encode(), *blobs]):
                return S.small(self.BASE, self.HEAD)
        self.assertTrue(run(prose, days, version, *books))
        self.assertFalse(run(days, version, *books))
        self.assertFalse(run(prose, ('archive/v/0.7.49/data/chains.json', ':100644', '100644', 'M', {}, {})))
        self.assertFalse(run(prose, (*version[:4], {'version': '1', 'x_url': 'a'}, {'version': '1', 'x_url': 'b'})))

    def test_scripts_styles_and_unknown_files_run_the_matrix(self):
        for file in ('scripts/site/app.js', 'scripts/site/style.css', 'data/network.json'):
            with self.subTest(file=file):
                self.assertFalse(self.small(file, {}, {}))

    def test_structure_markup_modes_and_unverified_merges_run_the_matrix(self):
        file = 'data/chains.json'
        before = {'chains': [{'id': 'bitcoin', 'stage': 2, 'note': {'en': 'A note.'}}]}
        for after in ({'chains': [{'id': 'bitcoin', 'stage': 3, 'note': {'en': 'A note.'}}]},
                      {'chains': [{'id': 'bitcoin', 'stage': 2, 'note': {'en': '<p>A note.</p>'}}]},
                      {'chains': []}):
            self.assertFalse(self.small(file, before, after))
        after = {'chains': [{'id': 'bitcoin', 'stage': 2, 'note': {'en': 'A new note.'}}]}
        self.assertTrue(self.small(file, before, after))
        self.assertFalse(self.small(file, before, after, status='A'))
        self.assertFalse(self.small(file, before, after, mode='100755'))
        self.assertFalse(self.small(file, before, after, parents=self.HEAD + ' ' + self.BASE))


if __name__ == '__main__':
    unittest.main()
