#!/usr/bin/env python3
"""Render and keep the images of one data version: every home chart and every chain's share card, in English and Chinese,
as PNG and SVG with our credit lines, chart ID and logo printed on them, plus the data files of that version and a
SHA256SUMS of all of them.
They go to archive/v/<version>/ and are never changed afterwards (for versions up to 0.7.30 the deploy serves smaller
PNGs: scripts/shrink_archive.py, docs/archive.md): the site serves them at /v/<version>/, uses the
current version's chain cards as link previews (og:image), and /verify/ opens an ID such as v0.5-C03.

Usage:
  python3 scripts/archive.py           render archive/v/<data version>/ (needs Chrome, Node 22+ and Pillow; refuses if it exists)
  python3 scripts/archive.py --check   exit 1 if the current data version has no archive, its images no longer match
                                       the data, or an archived file was changed (no Chrome needed)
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
LAST_TRUECOLOUR = (0, 7, 30)  # up to here the archived PNGs may be full colour (0.7.30 was redrawn with a palette) and lack OPTIONAL_DATA; later ones have both


def number(version):
    """'0.7.30' as (0, 7, 30), to compare versions."""
    return tuple(int(x) for x in version.split('.'))


def current():
    data, mc, mcap_date, checked, views = B.site_views()
    release = json.loads((ROOT / 'data' / 'release.json').read_text(encoding='utf-8'))
    return {'version': B.data_version(release['version']), 'release': release['version'],
            'fingerprint': B.shot_fingerprint(views, B.milestone_months(views, checked)), 'cards_fingerprint': B.card_fingerprint(views),
            'stable_fingerprint': B.shot_fingerprint(views, B.milestone_months(views, checked), with_top=False),
            'date': B.data_as_of(views, checked)}


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def check():
    cur, errors = current(), []
    for m in sorted(B.ARCHIVE.glob('*/manifest.json')) if B.ARCHIVE.exists() else []:
        man = json.loads(m.read_text(encoding='utf-8'))
        for rel, h in man['sha256'].items():
            p = m.parent / rel
            if not p.exists() or sha(p) != h:
                errors.append(f'archive/v/{man["version"]}/{rel} was changed or removed; archived files never change')
        if number(man['version']) > LAST_TRUECOLOUR:
            big = [p for p in sorted(m.parent.rglob('*.png')) if SA.truecolour(p.read_bytes()[:26])]
            if big:
                errors.append(f'archive/v/{man["version"]}/ has {len(big)} full-colour PNGs (e.g. {big[0].name}), more than twice '
                              'the size they should be: delete the folder and run scripts/archive.py with Pillow installed')
    m = B.ARCHIVE / cur['version'] / 'manifest.json'
    if not m.exists():
        errors.append(f'data version {cur["version"]} has no archived images. Run: python3 scripts/archive.py')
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


def render():
    cur = current()
    dest = B.ARCHIVE / cur['version']
    if dest.exists():
        sys.exit(f'archive/v/{cur["version"]}/ exists, and archived images never change. If the chart data changed, raise the '
                 'version in data/release.json and CITATION.cff first.')
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        site, out = tmp / 'site', tmp / 'out'
        out.mkdir()
        subprocess.run([sys.executable, '-B', str(ROOT / 'scripts' / 'build_site.py'), '--out', str(site)], check=True)
        subprocess.run(['node', str(B.SITE_SRC / 'shots.js'), str(site), str(out)], check=True)
        shots = json.loads((out / 'shots.json').read_text(encoding='utf-8'))
        (out / 'shots.json').unlink()
        gone = sorted(set(B.CHART_IDS.values()) - set(shots['files']))
        if gone:  # a chart moved to another page and the capture did not follow it
            sys.exit(f'no image was captured for chart {", ".join(gone)}: scripts/site/shots.js visits the pages that hold the charts')
        # a definition button flattened into a caption leaves "…sentence.?" in the image
        stray = sorted(f.name for f in out.rglob('*.svg') if re.search(r'[.。]\?</text>', f.read_text(encoding='utf-8')))
        if stray:
            sys.exit(f'a "?" button was printed into {", ".join(stray[:5])}: remove .term.i before rewriting caption text')
        shrink(out)
        stamp(out, cur['version'])
        (out / 'data').mkdir()
        for f in DATA_FILES:
            if f not in OPTIONAL_DATA or (site / 'data' / f).exists():
                shutil.copyfile(site / 'data' / f, out / 'data' / f)
        # SHA256SUMS: every image and data file of this version, for `sha256sum -c SHA256SUMS` in a downloaded copy
        files = sorted(p.relative_to(out).as_posix() for p in out.rglob('*') if p.is_file())
        (out / 'SHA256SUMS').write_text(''.join(f'{sha(out / f)}  {f}\n' for f in files), encoding='utf-8')
        files = sorted(files + ['SHA256SUMS'])
        manifest = {'version': cur['version'], 'release': cur['release'], 'date': cur['date'], 'fingerprint': cur['fingerprint'],
                    'cards_fingerprint': cur['cards_fingerprint'], 'stable_fingerprint': cur['stable_fingerprint'], 'files': sorted(shots['files'], key=lambda n: (n.startswith('cards/'), n)), 'dims': shots['dims'],
                    'data': [f for f in DATA_FILES if (out / 'data' / f).exists()], 'sha256': {f: sha(out / f) for f in files}}
        (out / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
        B.ARCHIVE.mkdir(parents=True, exist_ok=True)
        shutil.copytree(out, dest)
    size = sum(p.stat().st_size for p in dest.rglob('*') if p.is_file())
    print(f'archive/v/{cur["version"]}/: {len(manifest["files"])} images x 2 languages x PNG and SVG, {size // 1024} KB')


if __name__ == '__main__':
    if '--release-check' in sys.argv:
        sys.exit(release_check(sys.argv[sys.argv.index('--release-check') + 1]))
    sys.exit(check() if '--check' in sys.argv else render())
