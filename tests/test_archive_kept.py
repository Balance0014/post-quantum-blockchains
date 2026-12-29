#!/usr/bin/env python3
"""Which files of a data version are kept, and where (docs/archive.md): every version keeps its data files, the first version of
each month its pictures too; a half-made version is caught; the site serves little of a new version, so that a version every
day for two years fits; a version without pictures still has its address and its place on /verify/.

  python3 -B tests/test_archive_kept.py
"""
import datetime
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import archive as A  # noqa: E402
import build_site as B  # noqa: E402
import shrink_archive as SA  # noqa: E402
import site_size as SS  # noqa: E402

LAST = ROOT / 'archive' / 'v' / SA.LAST_ON_SITE  # a whole version, with pictures as small as a new one's
SITE_MB = 424  # the deployed site with 0.7.42, 26 December 2026: 569 MB, less the 145 MB of 12-10 card folders that go on 9 January 2027 (docs/archive.md)
PAGES_MB = 0.4  # the two pages of a version with pictures and their two link-preview cards, 0.7.32's rounded up
REPO_STEP_MB = 0.12  # what git adds for the data files of one version: 0.7.32's, the largest since 0.7.29


def mb(folder):
    return sum(p.stat().st_size for p in Path(folder).rglob('*') if p.is_file()) / SS.MB


class Folder(unittest.TestCase):
    """An archive of its own on disk, made from a real version."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.top = Path(tmp.name)
        self.arc, was = self.top / 'archive', B.ARCHIVE
        B.ARCHIVE = self.arc
        self.addCleanup(lambda: setattr(B, 'ARCHIVE', was))

    def version(self, v, date, pictures):
        """archive/v/<v>/ as scripts/archive.py leaves it."""
        d, man = self.arc / v, json.loads((LAST / 'manifest.json').read_text(encoding='utf-8'))
        d.mkdir(parents=True)
        shutil.copytree(LAST / 'data', d / 'data')
        if pictures:
            shutil.copytree(LAST / 'cards', d / 'cards')
            for p in LAST.glob('C*'):
                shutil.copyfile(p, d / p.name)
        names = sorted(p.relative_to(d).as_posix() for p in d.rglob('*') if p.is_file())
        (d / 'SHA256SUMS').write_text(SA.sums(d, names), encoding='utf-8')
        man.update(version=v, date=date, pictures=pictures, sha256={n: A.sha(d / n) for n in [*names, 'SHA256SUMS']})
        (d / 'manifest.json').write_text(json.dumps(man), encoding='utf-8')
        return d


class TheRule(unittest.TestCase):
    def test_the_first_version_of_each_month_keeps_its_pictures(self):
        archs = [{'version': '0.7.32', 'date': '2026-12-24'}]  # an older manifest says nothing: it has them
        for v, date, want in (('0.7.33', '2026-12-25', False), ('0.7.34', '2026-12-31', False), ('0.7.35', '2027-01-02', True),
                              ('0.7.36', '2027-01-03', False), ('0.8', '2027-02-01', True)):
            self.assertEqual(A.first_of_month(date, archs), want, v)
            archs.append({'version': v, 'date': date, 'pictures': want})
        self.assertEqual(A.month_errors(archs), [])

    def test_a_month_that_starts_without_pictures_is_caught(self):
        archs = [{'version': '0.7.32', 'date': '2026-12-24'}, {'version': '0.7.33', 'date': '2027-01-01', 'pictures': False},
                 {'version': '0.7.34', 'date': '2027-01-02', 'pictures': True}]
        errors = A.month_errors(archs)
        self.assertEqual(len(errors), 1)
        self.assertIn('archive/v/0.7.33/ is the first version of 2027-01 and has no pictures', errors[0])

    def test_the_names_are_those_of_a_version_with_pictures(self):
        man = json.loads((LAST / 'manifest.json').read_text(encoding='utf-8'))
        ids = [c['id'] for c in json.loads((LAST / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains']]
        self.assertTrue(set(A.picture_names(ids)) >= set(man['files']))
        self.assertEqual(A.picture_names(i[6:] for i in man['files'] if i.startswith('cards/')), man['files'])

    def test_anything_but_a_known_flag_only_prints_the_help(self):
        import subprocess
        for args in (['--help'], ['--picture'], ['--check', 'x']):
            r = subprocess.run([sys.executable, '-B', str(ROOT / 'scripts' / 'archive.py'), *args], capture_output=True, text=True)
            self.assertEqual(r.returncode, 1, args)
            self.assertIn('--pictures', r.stderr, args)


class HalfMade(Folder):
    def test_whole_versions_pass(self):
        for v, pictures in (('0.7.33', False), ('0.7.35', True)):
            self.assertEqual(A.folder_errors(self.version(v, '2027-01-02', pictures)), [])

    def test_no_manifest(self):
        d = self.version('0.7.33', '2026-12-25', False)
        (d / 'manifest.json').unlink()
        self.assertIn('has no manifest.json: it is half made', A.folder_errors(d)[0])

    def test_a_data_file_changed_gone_or_never_made(self):
        d = self.version('0.7.33', '2026-12-25', False)
        with open(d / 'data' / 'chains.csv', 'a', encoding='utf-8') as f:
            f.write('x\n')
        self.assertIn('data/chains.csv was changed or removed', A.folder_errors(d)[0])
        man = json.loads((d / 'manifest.json').read_text(encoding='utf-8'))
        del man['sha256']['data/chains.csv']
        (d / 'data' / 'chains.csv').unlink()
        (d / 'manifest.json').write_text(json.dumps(man), encoding='utf-8')
        self.assertIn('was made without 1 files it should have (e.g. data/chains.csv)', A.folder_errors(d)[0])

    def test_pictures_that_do_not_fit_the_manifest(self):
        d = self.version('0.7.33', '2026-12-25', False)
        shutil.copyfile(LAST / 'C01.png', d / 'C01.png')
        self.assertIn('holds 1 files that are not on its list (e.g. C01.png)', A.folder_errors(d)[0])
        (d / 'C01.png').unlink()
        man = json.loads((d / 'manifest.json').read_text(encoding='utf-8'))
        (d / 'manifest.json').write_text(json.dumps(dict(man, pictures=True)), encoding='utf-8')
        self.assertIn('was made without', A.folder_errors(d)[0])


class OnTheSite(Folder):
    def test_a_new_version_leaves_its_files_in_the_repository(self):
        self.version('0.7.33', '2026-12-25', False)
        self.version('0.7.35', '2027-01-02', True)
        out = self.top / 'out'
        B.copy_archive(out, B.archives())
        got = {v: sorted(p.relative_to(out / 'v' / v).as_posix() for p in (out / 'v' / v).rglob('*') if p.is_file()) for v in ('0.7.33', '0.7.35')}
        self.assertEqual(got['0.7.33'], ['SHA256SUMS'])
        self.assertEqual(got['0.7.35'], sorted([f'{c}{s}.png' for c in B.CHART_IDS.values() for s in ('', '-zh')] + ['SHA256SUMS']))

    def test_every_version_has_its_place_on_verify(self):
        self.version('0.7.33', '2026-12-25', False)
        self.version('0.7.35', '2027-01-02', True)
        d = B.verify_rows(B.archives())
        a, b = d['archs']
        self.assertEqual((a['v'], a['d'], b['v'], 'f' in b), ('0.7.33', B.release_days()['0.7.33'], '0.7.35', False))  # the day it went out (CHANGELOG.md), not the day the data was frozen
        self.assertIn('C03', d['lists'][a['p']])
        self.assertIn('cards/bitcoin', d['lists'][a['p']])
        self.assertIn('chains.json', d['lists'][a['f']])
        self.assertEqual(len(d['lists']), 2)  # the same names are sent once

    def test_the_address_of_a_version_without_pictures_leads_to_verify(self):
        for lang, to in (('en', 'verify/?id=v0.7.33'), ('zh', 'zh/verify/?id=v0.7.33')):
            h = B.version_stub(lang, '0.7.33', B.PUBLIC_BASE + to.split('?')[0])
            self.assertIn(f'content="0; url={B.PUBLIC_BASE}{to}"', h)
            self.assertIn('noindex', h)
            self.assertLess(len(h.encode('utf-8')), 1100)  # 0.7.50: 1,024 before four more words a reader can come by

    def test_the_newest_charts_have_one_address(self):
        self.assertEqual(B.chart_files(['C01', 'cards/bitcoin']), ['charts/C01.png', 'charts/C01.svg', 'charts/C01-zh.png', 'charts/C01-zh.svg'])

    def test_a_version_every_day_fits(self):
        """The site after one and two years of daily versions, by the rule and the code that decide it, stays under the limits;
        so does what a year adds to the repository."""
        self.version('0.7.33', '2026-12-25', False)
        self.version('0.7.35', '2027-01-02', True)
        each = {}
        for a in B.archives():
            out = self.top / a['version']
            B.copy_archive(out, [a])
            for lang in ('en', 'zh') if not B.has_pictures(a) else ():
                (out / f'{lang}.html').write_text(B.version_stub(lang, a['version'], B.PUBLIC_BASE + 'zh/verify/'), encoding='utf-8')
            each[B.has_pictures(a)] = mb(out) + (PAGES_MB if B.has_pictures(a) else 0)
        archs, day = [{'version': SA.LAST_ON_SITE, 'date': '2026-12-24'}], datetime.date(2026, 12, 25)
        size, sizes = SITE_MB + mb(LAST) / 4, []  # with the charts of the newest version
        for n in range(1, 731):
            date = day.isoformat()
            keep = A.first_of_month(date, archs)
            archs.append({'version': f'0.8.{n}', 'date': date, 'pictures': keep})
            size += each[keep]
            sizes.append(size)
            day += datetime.timedelta(days=1)
        print(f'one version on the site: {each[False] * 1024:.1f} KB, with pictures {each[True]:.2f} MB; after a year {sizes[364]:.0f} MB, after two {sizes[729]:.0f} MB')
        self.assertLess(sizes[364], SS.LIMIT_MB, 'a year of daily versions passes the limit')
        self.assertLess(sizes[729], 500, 'two years of daily versions pass 500 MB')
        full = sum(B.has_pictures(a) for a in archs[1:366])
        self.assertEqual(full, 12)
        png = sum(p.stat().st_size for p in LAST.rglob('*.png')) / SS.MB  # git cannot make these smaller; it stores the rest as changes
        self.assertLess(full * (png + 1) + 365 * REPO_STEP_MB, 150, 'a year of daily versions adds more than 150 MB to the repository')


if __name__ == '__main__':
    unittest.main()
