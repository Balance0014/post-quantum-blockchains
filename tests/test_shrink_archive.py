#!/usr/bin/env python3
"""The deployed site stays small and its checksums true (docs/archive.md): the archived pictures are made smaller in the
built site only, at the same pixel size and with their credit; SHA256SUMS fits the served files and SHA256SUMS.original the
files as first published; a site of 800 MB or more fails; a version with no daily X counts still passes the release check.
The tests that shrink need Pillow and are skipped where it is missing.

  python3 -B tests/test_shrink_archive.py
"""
import hashlib
import io
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import archive as A  # noqa: E402
import shrink_archive as SA  # noqa: E402
import site_size as SS  # noqa: E402

try:
    from PIL import Image, ImageChops
except ImportError:
    Image = None

VERSION = ROOT / 'archive' / 'v' / '0.7.29'  # the last one stored in full colour (0.7.30 was redrawn with a palette)
PICTURES = ('C01.png', 'C04-zh.png', 'cards/bitcoin.png', 'cards/ethereum-zh.png')


def sha(b):
    return hashlib.sha256(b).hexdigest()


def text_chunks(data):
    return [c for kind, c in SA.chunks(data) if kind in (b'iTXt', b'tEXt')]


@unittest.skipIf(Image is None, 'Pillow is not installed')
class Shrink(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.site = Path(cls.tmp.name) / 'site'
        cls.folder = cls.site / 'v' / '0.7.30'
        (cls.folder / 'cards').mkdir(parents=True)
        cls.names = [*PICTURES, 'C01.svg']
        for n in cls.names:
            shutil.copyfile(VERSION / n, cls.folder / n)
        (cls.folder / 'SHA256SUMS').write_text(SA.sums(cls.folder, cls.names), encoding='utf-8')
        cls.first = (cls.folder / 'SHA256SUMS').read_bytes()
        cls.cache = Path(cls.tmp.name) / 'cache'
        cls.done = SA.shrink_site(cls.site, cls.cache, jobs=2)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_same_size_same_credit_much_smaller(self):
        self.assertEqual(self.done, (len(PICTURES), 0))
        for n in PICTURES:
            old, new = (VERSION / n).read_bytes(), (self.folder / n).read_bytes()
            self.assertLess(len(new), 0.6 * len(old), n)
            self.assertEqual(text_chunks(new), text_chunks(old), n)
            self.assertTrue(text_chunks(new), n)
            a, b = Image.open(io.BytesIO(old)), Image.open(io.BytesIO(new))
            self.assertEqual(a.size, b.size, n)
            diff = ImageChops.difference(a.convert('RGB'), b.convert('RGB'))
            self.assertLessEqual(max(hi for _, hi in diff.getextrema()), 32, n)

    def test_the_other_files_and_the_repository_are_untouched(self):
        self.assertEqual((self.folder / 'C01.svg').read_bytes(), (VERSION / 'C01.svg').read_bytes())
        self.assertTrue(SA.truecolour((VERSION / 'C01.png').read_bytes()))

    def test_both_lists_of_checksums_are_true(self):
        served = SA.listed(self.folder / 'SHA256SUMS')
        self.assertEqual([n for _, n in served], self.names)
        for h, n in served:
            self.assertEqual(h, sha((self.folder / n).read_bytes()), n)
        self.assertEqual((self.folder / 'SHA256SUMS.original').read_bytes(), self.first)
        for h, n in SA.listed(self.folder / 'SHA256SUMS.original'):
            self.assertEqual(h, sha((VERSION / n).read_bytes()), n)  # a picture downloaded earlier is recognised

    def test_the_published_checksums_match_the_repository(self):
        """SHA256SUMS.original is made from these: every line of every version's list fits its file."""
        for f in sorted((ROOT / 'archive' / 'v').glob('*/SHA256SUMS')):
            for h, n in SA.listed(f):
                self.assertEqual(h, sha((f.parent / n).read_bytes()), f'{f.parent.name}/{n}')

    def test_a_second_run_changes_nothing_and_the_cache_gives_the_same_bytes(self):
        before = {n: (self.folder / n).read_bytes() for n in [*self.names, 'SHA256SUMS', 'SHA256SUMS.original']}
        self.assertEqual(SA.shrink_site(self.site, self.cache, jobs=2), (0, 0))
        self.assertEqual(before, {n: (self.folder / n).read_bytes() for n in before})
        again = Path(self.tmp.name) / 'again'
        d = again / 'v' / '0.7.30'
        (d / 'cards').mkdir(parents=True)
        for n in self.names:
            shutil.copyfile(VERSION / n, d / n)
        (d / 'SHA256SUMS').write_bytes(self.first)
        self.assertEqual(SA.shrink_site(again, self.cache, jobs=2), (len(PICTURES), len(PICTURES)))
        self.assertEqual(before, {n: (d / n).read_bytes() for n in before})

    def test_what_the_site_serves_today_stays_and_later_versions_are_left_alone(self):
        """The cards of 0.7.22 to 0.7.32 stay on the site however many versions follow; those of 0.6 to 0.7.21 are in the
        repository; a later version comes from build_site.copy_archive as it should be and is not touched here."""
        top = Path(self.tmp.name) / 'many'
        names = ['C01.svg', 'cards/bitcoin.png']
        cards = {'0.7.9': False, '0.7.21': False, SA.CARDS_FROM: True, '0.7.30': True, SA.LAST_ON_SITE: True, '0.7.33': True, '0.10.1': True}
        for v in cards:
            (top / 'v' / v / 'cards').mkdir(parents=True)
            for n in names:
                (top / 'v' / v / n).write_bytes((self.folder / n).read_bytes())
            (top / 'v' / v / 'SHA256SUMS').write_text(SA.sums(top / 'v' / v, names), encoding='utf-8')
        first = (top / 'v' / '0.7.33' / 'SHA256SUMS').read_bytes()
        SA.shrink_site(top, jobs=1)
        for v, kept in cards.items():
            d = top / 'v' / v
            self.assertEqual((d / 'cards/bitcoin.png').exists(), kept, v)
            self.assertEqual([n for _, n in SA.listed(d / 'SHA256SUMS')], names if kept else names[:1], v)
            self.assertEqual((d / 'SHA256SUMS.original').exists(), not kept, v)
        self.assertEqual((top / 'v' / '0.7.33' / 'SHA256SUMS').read_bytes(), first)
        self.assertEqual(SA.without_cards(cards), {'0.7.9', '0.7.21', '0.7.33', '0.10.1'})  # their pages link to the repository

    def test_a_file_that_is_not_the_published_one_stops_the_build(self):
        bad = Path(self.tmp.name) / 'bad' / 'v' / '0.7.30'
        bad.mkdir(parents=True)
        (bad / 'a.svg').write_text('one', encoding='utf-8')
        (bad / 'SHA256SUMS').write_text(SA.sums(bad, ['a.svg']), encoding='utf-8')
        (bad / 'a.svg').write_text('two', encoding='utf-8')
        with self.assertRaises(SystemExit):
            SA.shrink_site(bad.parent.parent)


class Size(unittest.TestCase):
    def plant(self, mb):
        """A site with one file of this many MB (sparse: nothing is written to the disk)."""
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        with open(Path(tmp.name) / 'planted.bin', 'wb') as f:
            f.truncate(mb * SS.MB)
        return tmp.name

    def run_it(self, folder):
        return subprocess.run([sys.executable, '-B', str(ROOT / 'scripts' / 'site_size.py'), folder], capture_output=True, text=True)

    def test_under_the_limit_passes(self):
        r = self.run_it(self.plant(799))
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_800_mb_fails_and_says_why(self):
        r = self.run_it(self.plant(800))
        self.assertEqual(r.returncode, 1)
        self.assertIn('at or over the 800 MB limit', r.stdout)

    def test_nothing_built_is_not_a_pass(self):
        self.assertEqual(self.run_it('/nonexistent-site').returncode, 1)

    def test_the_preview_and_the_deploy_run_it_on_the_finished_site(self):
        for name in ('preview.yml', 'pages.yml'):
            y = (ROOT / '.github' / 'workflows' / name).read_text(encoding='utf-8')
            cards, small, size = (y.find(f'scripts/{s}.py _') for s in ('og_cards', 'shrink_archive', 'site_size'))
            self.assertTrue(0 < cards < small < size, name)
            self.assertIn(f'Pillow=={SA.PILLOW}', y, name)


class DailyXCounts(unittest.TestCase):
    def test_optional_up_to_0730(self):
        self.assertIn('x-posts-daily.csv', A.DATA_FILES)
        cases = (('0.7.30', False, False, []), ('0.7.30', True, False, []), ('0.7.31', False, False, []),
                 ('0.7.31', True, True, []), ('0.7.31', True, False, ['x-posts-daily.csv: not archived']),
                 ('0.7.31', False, True, ['x-posts-daily.csv: not in the built site']))
        for version, in_site, in_archive, drift in cases:
            with tempfile.TemporaryDirectory() as tmp:
                site, arc = Path(tmp) / 'site', Path(tmp) / version
                for d, there in ((site, in_site), (arc, in_archive)):
                    (d / 'data').mkdir(parents=True)
                    for f in A.DATA_FILES:
                        if there or f not in A.OPTIONAL_DATA:
                            (d / 'data' / f).write_text(f, encoding='utf-8')
                self.assertEqual(A.data_drift(arc, site), drift, (version, in_site, in_archive))


if __name__ == '__main__':
    unittest.main()
