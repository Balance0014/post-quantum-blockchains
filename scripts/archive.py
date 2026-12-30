#!/usr/bin/env python3
"""Keep one data version in archive/v/<version>/: its data files, and a SHA256SUMS of every file. The first version of each
month also keeps its pictures: every home chart and every chain's share card, in English and Chinese, as PNG and SVG with
our credit lines, chart ID and logo printed on them. The script sees by itself which it is (docs/archive.md says why).
What is kept is never changed afterwards. /verify/ opens an ID such as v0.5-C03: the picture where it is kept, else the
data files of its version.

Usage:
  python3 scripts/archive.py             make archive/v/<data version>/ (needs Node 22+; for the first version of a month also
                                         Chrome and Pillow; refuses if it exists)
  python3 scripts/archive.py --pictures  the same, and keep the pictures whatever the day (about 6 MB more in the repository
                                         for good: for a new design, or a version that will be quoted)
  python3 scripts/archive.py --check     exit 1 if the current data version has no archive or no longer matches the data, or if
                                         an archived version is incomplete or was changed (no Chrome needed)
  python3 scripts/archive.py --release-check SITE
                                       at release time (on the branch release-<version> of data/release.json, or with
                                       RELEASE_CHECK=1): exit 1 if a data file archived for this version differs from the one
                                       the build in SITE serves, so the freeze comes after the last data change

When the chart data changes (a stage, a new chain, a milestone, the market-cap order), raise the version in
data/release.json and CITATION.cff first: a version's images stay as they were published.
"""
import hashlib
import json
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import zlib
from html import escape
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_site as B  # noqa: E402
import embeds as E  # noqa: E402
import shrink_archive as SA  # noqa: E402

ROOT = B.ROOT
DATA_FILES = ('chains.csv', 'chains.json', 'chart-top-stages.csv', 'chart-mainnet-since.csv', 'chart-milestones-month.csv', 'chart-algorithm-map.csv', 'stage-history.csv', 'x-posts-daily.csv')
# data files a version may lack: archived when the build serves them. No version up to 0.7.30 has the daily X counts
OPTIONAL_DATA = ('x-posts-daily.csv',)
number = SA.number
LAST_TRUECOLOUR = (0, 7, 30)  # up to here the archived PNGs may be full colour (0.7.30 was redrawn with a palette) and lack OPTIONAL_DATA; later ones have both


def current():
    data, mc, mcap_date, checked, views = B.site_views()
    release = json.loads((ROOT / 'data' / 'release.json').read_text(encoding='utf-8'))
    return {'version': B.data_version(release['version']), 'release': release['version'],
            'fingerprint': B.shot_fingerprint(views, B.milestone_months(views, checked)), 'cards_fingerprint': B.card_fingerprint(views),
            'stable_fingerprint': B.shot_fingerprint(views, B.milestone_months(views, checked), with_top=False),
            'date': B.data_as_of(views, checked), 'names': picture_names(v['id'] for v in views)}


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def picture_names(ids):
    """The names a version's pictures have, and so the IDs it prints: each chart, then each chain's card."""
    return sorted(B.CHART_IDS.values()) + sorted(f'cards/{i}' for i in ids)


def first_of_month(date, archs):
    """Whether a version of this date is its month's first, which keeps its pictures: no archived version of the month has them."""
    return not any(a['date'][:7] == date[:7] and B.has_pictures(a) for a in archs)


def folder_errors(folder):
    """What is wrong with one archived version: a file changed, missing or not on its list, or a version only half made."""
    v, m = folder.name, folder / 'manifest.json'
    if not m.exists():
        return [f'archive/v/{v}/ has no manifest.json: it is half made. Delete the folder and run: python3 scripts/archive.py']
    man, errors = json.loads(m.read_text(encoding='utf-8')), []
    for rel, h in man['sha256'].items():
        p = folder / rel
        if not p.exists() or sha(p) != h:
            errors.append(f'archive/v/{v}/{rel} was changed or removed; archived files never change')
    more = sorted({p.relative_to(folder).as_posix() for p in folder.rglob('*') if p.is_file()} - set(man['sha256']) - {'manifest.json', '.DS_Store'})
    if more:
        errors.append(f'archive/v/{v}/ holds {len(more)} files that are not on its list (e.g. {more[0]}); nothing is added to an archived version')
    pics = [f'{n}{s}.{x}' for n in man['files'] for s in ('', '-zh') for x in ('png', 'svg')] if B.has_pictures(man) else []
    data = [f'data/{f}' for f in DATA_FILES if f not in OPTIONAL_DATA] if number(v) > LAST_TRUECOLOUR else []
    lost = [f for f in [*pics, *data] if f not in man['sha256']]
    if lost:
        errors.append(f'archive/v/{v}/ was made without {len(lost)} files it should have (e.g. {lost[0]}). Delete the folder and run: python3 scripts/archive.py')
    if number(v) > LAST_TRUECOLOUR:
        big = [p for p in sorted(folder.rglob('*.png')) if SA.truecolour(p.read_bytes()[:26])]
        if big:
            errors.append(f'archive/v/{v}/ has {len(big)} full-colour PNGs (e.g. {big[0].name}), more than twice '
                          'the size they should be: delete the folder and run scripts/archive.py with Pillow installed')
    return errors


def month_errors(archs):
    """The first version of each month has its pictures (archs: the manifests, oldest version first)."""
    return [f'archive/v/{a["version"]}/ is the first version of {a["date"][:7]} and has no pictures. Delete the folder and run: python3 scripts/archive.py'
            for i, a in enumerate(archs) if not B.has_pictures(a) and first_of_month(a['date'], archs[:i])]


def check():
    cur, errors = current(), []
    for d in sorted(p for p in B.ARCHIVE.iterdir() if p.is_dir()) if B.ARCHIVE.exists() else []:
        errors += folder_errors(d)
    errors += month_errors(B.archives())
    m = B.ARCHIVE / cur['version'] / 'manifest.json'
    if not m.exists():
        errors.append(f'data version {cur["version"]} has no archive. Run: python3 scripts/archive.py')
    elif (gone := sorted(set(B.CHART_IDS.values()) - set(json.loads(m.read_text(encoding='utf-8'))['files']))):
        errors.append(f'archive/v/{cur["version"]}/ has no image for chart {", ".join(gone)}; every chart ID needs one. '
                      'Delete the folder and run: python3 scripts/archive.py')
    else:
        # 0.7.4 (12-09): what a person changes (stages, dates, categories, the cards) fails the check; a patrol run that only
        # moved a coin into or out of the top leaves the archive in place: a note, and the build drops the C01 download
        man = json.loads(m.read_text(encoding='utf-8'))
        cards_moved = 'cards_fingerprint' in man and man['cards_fingerprint'] != cur['cards_fingerprint']
        charts_moved = man['fingerprint'] != cur['fingerprint']
        only_top = charts_moved and man.get('stable_fingerprint') == cur['stable_fingerprint']
        if cards_moved or (charts_moved and not only_top):
            errors.append(f'the {"chain cards" if cards_moved else "chart data"} changed since data version {cur["version"]} was archived. '
                          'Raise the version in data/release.json and CITATION.cff, then run: python3 scripts/archive.py')
        elif only_top:
            print(f'note: the daily ranks moved a coin into or out of the top since {cur["version"]} was archived; the C01 '
                  'download is left out until the next version')
    cff = (ROOT / 'CITATION.cff').read_text(encoding='utf-8')
    if f'version: "v{cur["version"]}"' not in cff or f'version: {cur["release"]}' not in cff:
        errors.append(f'CITATION.cff should say version: {cur["release"]} and, under preferred-citation, version: "v{cur["version"]}"')
    for e in errors:
        print(e)
    if not errors:
        print(f'archive for data version {cur["version"]} is current')
    return 1 if errors else 0


def release_branch():
    """The branch being checked: the pull request's head branch on GitHub Actions, else the local checkout's."""
    import os
    if os.environ.get('GITHUB_HEAD_REF'):
        return os.environ['GITHUB_HEAD_REF']
    r = subprocess.run(['git', '-C', str(ROOT), 'rev-parse', '--abbrev-ref', 'HEAD'], capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else ''


def release_time(release, branch=None, env=None):
    """A release is being made: the branch is release-<version of data/release.json>, or RELEASE_CHECK=1 says so."""
    import os
    env = os.environ if env is None else env
    if env.get('RELEASE_CHECK') == '1':
        return True
    return (release_branch() if branch is None else branch) == f'release-{release}'


def data_drift(folder, site):
    """The archived data files of one version (folder/data/) that differ from the ones a built site serves (site/data/),
    each with what differs: for chains.json, the chains whose entries are not the same."""
    out = []
    for f in DATA_FILES:
        a, b = folder / 'data' / f, Path(site) / 'data' / f
        old = re.fullmatch(r'[\d.]+', folder.name) and number(folder.name) <= LAST_TRUECOLOUR
        if f in OPTIONAL_DATA and not a.exists() and (old or not b.exists()):
            continue
        if not a.exists() or not b.exists():
            out.append(f'{f}: {"not archived" if not a.exists() else "not in the built site"}')
            continue
        if a.read_bytes() == b.read_bytes():
            continue
        if f == 'chains.json':
            A, Bj = (json.loads(x.read_text(encoding='utf-8')) for x in (a, b))
            ca, cb = ({c['id']: c for c in d.get('chains', [])} for d in (A, Bj))
            ids = sorted(i for i in ca.keys() | cb.keys() if ca.get(i) != cb.get(i))
            rest = sorted(k for k in A.keys() | Bj.keys() if k != 'chains' and A.get(k) != Bj.get(k))
            out.append(f'{f}: {len(ids)} chains differ ({", ".join(ids[:8])}{" ..." if len(ids) > 8 else ""})'
                       + (f'; also {", ".join(rest)}' if rest else ''))
        else:
            out.append(f'{f}: differs')
    return out


def release_check(site):
    """At release time, the archive of the version being released holds the data being released."""
    cur = current()
    if not release_time(cur['release']):
        print(f'not a release (branch {release_branch() or "unknown"} is not release-{cur["release"]}); the archived data is checked on that branch')
        return 0
    folder = B.ARCHIVE / cur['version']
    if not (folder / 'manifest.json').exists():
        print(f'data version {cur["version"]} has no archive. Run: python3 scripts/archive.py')
        return 1
    drift = data_drift(folder, site)
    for d in drift:
        print(f'archive/v/{cur["version"]}/data/{d}')
    if drift:
        print(f'The data changed after archive/v/{cur["version"]}/ was frozen, and this version is not released yet: freeze it again '
              f'after the last data change. Delete archive/v/{cur["version"]}/ and run: python3 scripts/archive.py')
        return 1
    print(f'archive/v/{cur["version"]}/ holds the data being released')
    return 0


def shrink(folder):
    """Every PNG with a 256-colour palette, so a version takes less than half the room (scripts/shrink_archive.py)."""
    try:
        import PIL  # noqa: F401
    except ImportError:
        sys.exit('Pillow is missing, and without it the archive is more than twice the size it should be: '
                 'run this with a Python that has Pillow')
    for p in folder.rglob('*.png'):
        p.write_bytes(SA.smaller(p.read_bytes()))


def credit_fields(version, rel):
    """What every archived image says about itself, readable without looking at it: author, source, copyright, license, chart ID."""
    stem = re.sub(r'-zh$', '', Path(rel).stem)
    return {'Title': f'v{version}-{stem}', 'Author': f'{E.AUTHOR} ({E.HANDLE}, {E.X_SHORT})', 'Source': E.REPO_URL,
            'Copyright': E.CREDIT_EN, 'License': f"{E.DATA_LICENSE['name']} ({E.DATA_LICENSE['url']}); terms {E.LICENSE_URL}"}


def png_with_text(data, fields):
    """The PNG with one iTXt chunk (UTF-8) per field, right after IHDR."""
    def chunk(kind, body):
        return struct.pack('>I', len(body)) + kind + body + struct.pack('>I', zlib.crc32(kind + body) & 0xffffffff)
    end_ihdr = 8 + 4 + 4 + 13 + 4
    extra = b''.join(chunk(b'iTXt', k.encode('latin-1') + b'\0\0\0' + b'\0' + b'\0' + v.encode('utf-8')) for k, v in fields.items())
    return data[:end_ihdr] + extra + data[end_ihdr:]


def svg_with_metadata(text, fields):
    """The SVG with a Dublin Core <metadata> block right after its opening tag."""
    dc = {'Title': 'title', 'Author': 'creator', 'Source': 'source', 'Copyright': 'rights'}
    meta = ('<metadata><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:dc="http://purl.org/dc/elements/1.1/" '
            'xmlns:cc="http://creativecommons.org/ns#"><rdf:Description rdf:about="">'
            + ''.join(f'<dc:{dc[k]}>{escape(v)}</dc:{dc[k]}>' for k, v in fields.items() if k in dc)
            + f'<cc:license rdf:resource="{E.DATA_LICENSE["url"]}"/></rdf:Description></rdf:RDF></metadata>')
    i = text.index('>', text.index('<svg')) + 1
    return text[:i] + meta + text[i:]


def stamp(folder, version):
    """Write the credit into every image file of an archive (after shrinking, which would drop PNG text chunks)."""
    for p in sorted(folder.rglob('*')):
        rel = p.relative_to(folder).as_posix()
        if p.suffix == '.png':
            p.write_bytes(png_with_text(p.read_bytes(), credit_fields(version, rel)))
        elif p.suffix == '.svg':
            p.write_text(svg_with_metadata(p.read_text(encoding='utf-8'), credit_fields(version, rel)), encoding='utf-8')


def draw(site, out, charts_only=False):
    """The pictures of a built site as PNG and SVG in `out`: every chart and, unless charts_only, every chain's card. Returns
    what scripts/site/shots.js says of them ({files, dims})."""
    subprocess.run(['node', str(B.SITE_SRC / 'shots.js'), str(site), str(out), B.PUBLIC_BASE, *(['charts'] if charts_only else [])], check=True)
    shots = json.loads((out / 'shots.json').read_text(encoding='utf-8'))
    (out / 'shots.json').unlink()
    gone = sorted(set(B.CHART_IDS.values()) - set(shots['files']))
    if gone:  # a chart moved to another page and the capture did not follow it
        sys.exit(f'no image was captured for chart {", ".join(gone)}: scripts/site/shots.js visits the pages that hold the charts')
    # a definition button flattened into a caption leaves "…sentence.?" in the image
    stray = sorted(f.name for f in out.rglob('*.svg') if re.search(r'[.。]\?</text>', f.read_text(encoding='utf-8')))
    if stray:
        sys.exit(f'a "?" button was printed into {", ".join(stray[:5])}: remove .term.i before rewriting caption text')
    return shots


def draw_charts(site, version, files):
    """At deploy (scripts/og_cards.py): the chart files the share menus of a built site offer (charts/C01.png, ...), drawn from
    the site itself, for a version whose pictures are not in the repository."""
    with tempfile.TemporaryDirectory() as tmp:
        draw(site, Path(tmp), charts_only=True)
        stamp(Path(tmp), version)
        for f in files:
            (Path(site) / f).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(Path(tmp) / Path(f).name, Path(site) / f)


def draw_seen(site, files):
    """At every deploy (scripts/og_cards.py): the pictures the Share panel of a chart gives (shots/C03-m3-dark.png, ...): the chart as the reader has it
    on the screen, by night or by day and in the range picked (0.7.58: they were always the light archived original, at its first range). `files`
    is what the pages ask for (build_site.py seen_files): one that was not drawn stops the deploy."""
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        subprocess.run(['node', str(B.SITE_SRC / 'shots.js'), str(site), str(tmp), B.PUBLIC_BASE, 'seen'], check=True)
        (tmp / 'shots.json').unlink()
        gone = [f for f in files if not (tmp / Path(f).name).is_file()]
        if gone:
            sys.exit(f'{len(gone)} pictures of charts as they are on the screen were not drawn: {", ".join(gone[:5])}')
        if shutil.which('pngquant'):
            subprocess.run(['pngquant', '--quality=80-98', '--speed=3', '--strip', '--skip-if-larger', '--force', '--ext', '.png', *map(str, sorted(tmp.glob('*.png')))], check=False)
        stamp(tmp, B.data_version(B.load('data/release.json')['version']))
        (Path(site) / 'shots').mkdir(exist_ok=True)
        for f in files:
            shutil.copyfile(tmp / Path(f).name, Path(site) / f)


def render(pictures=False):
    """Make the folder of the current data version; pictures=True keeps its pictures whatever the day."""
    cur = current()
    dest = B.ARCHIVE / cur['version']
    if dest.exists():
        sys.exit(f'archive/v/{cur["version"]}/ exists, and archived images never change. If the chart data changed, raise the '
                 'version in data/release.json and CITATION.cff first.')
    keep = pictures or first_of_month(cur['date'], B.archives())
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        site, out = tmp / 'site', tmp / 'out'
        out.mkdir()
        subprocess.run([sys.executable, '-B', str(ROOT / 'scripts' / 'build_site.py'), '--out', str(site)], check=True)
        dims = {}
        if keep:
            shots = draw(site, out)
            shrink(out)
            stamp(out, cur['version'])
            if sorted(shots['files']) != sorted(cur['names']):
                sys.exit('the pictures drawn are not one for each chart and each listed chain')
            dims = {'dims': shots['dims']}
        (out / 'data').mkdir()
        for f in DATA_FILES:
            if f not in OPTIONAL_DATA or (site / 'data' / f).exists():
                shutil.copyfile(site / 'data' / f, out / 'data' / f)
        # SHA256SUMS: every picture and data file of this version, for `sha256sum -c SHA256SUMS` in a downloaded copy
        files = sorted(p.relative_to(out).as_posix() for p in out.rglob('*') if p.is_file())
        (out / 'SHA256SUMS').write_text(''.join(f'{sha(out / f)}  {f}\n' for f in files), encoding='utf-8')
        files = sorted(files + ['SHA256SUMS'])
        manifest = {'version': cur['version'], 'release': cur['release'], 'date': cur['date'], 'fingerprint': cur['fingerprint'],
                    'cards_fingerprint': cur['cards_fingerprint'], 'stable_fingerprint': cur['stable_fingerprint'], 'pictures': keep, 'files': cur['names'], **dims,
                    'data': [f for f in DATA_FILES if (out / 'data' / f).exists()], 'sha256': {f: sha(out / f) for f in files}}
        (out / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
        B.ARCHIVE.mkdir(parents=True, exist_ok=True)
        shutil.copytree(out, dest)
    size = sum(p.stat().st_size for p in dest.rglob('*') if p.is_file())
    print(f'archive/v/{cur["version"]}/: ' + (f'{len(cur["names"])} pictures x 2 languages x PNG and SVG, and the data files' if keep else
          f'the data files only ({cur["date"][:7]} already has a version with its pictures)') + f', {size // 1024} KB')


if __name__ == '__main__':
    args = sys.argv[1:]
    if args[:1] == ['--release-check'] and len(args) == 2:
        sys.exit(release_check(args[1]))
    if args == ['--check']:
        sys.exit(check())
    if args not in ([], ['--pictures']):
        sys.exit(__doc__)
    render(pictures=bool(args))
