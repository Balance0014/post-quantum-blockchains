#!/usr/bin/env python3
"""Make the archived pictures smaller in a built site, so the site stays well under the GitHub Pages limit of 1 GB.

archive/v/<version>/ in the repository is never touched. Versions up to 0.7.30 were stored as full-colour PNGs; this
saves each of them in <site>/v/<version>/ with a palette of 256 colours: same address, same pixel size, the same credit
chunks, about 0.4 of the bytes. Pictures already stored with a palette (0.7.30 and later) are left alone.
docs/archive.md says how checksums stay true: SHA256SUMS lists the files as served, SHA256SUMS.original the files as
first published.

Which files the site itself serves (docs/archive.md): every file of the versions up to LAST_ON_SITE, but their chain cards
only from CARDS_FROM on. The files of later versions are in the repository, and the site links to them there; this script
does not touch those versions. An older version's page links to its cards in the repository, where all of them stay.

Usage: python3 -B scripts/shrink_archive.py <built site folder> [--cache DIR]
Needs Pillow, in the version below: the same version on the same kind of machine gives the same bytes, so the checksums
do not move from one deploy to the next. --cache keeps the smaller files for the next run."""
import hashlib
import io
import os
import shutil
import struct
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

PILLOW = '12.3.0'  # the workflows install this one; a change moves the checksum of every shrunk picture (docs/archive.md)
SETTINGS = 'maxcoverage-kmeans2-256'
LAST_ON_SITE = '0.7.32'  # the last version whose files the site itself serves; the files of later ones are read in the repository
CARDS_FROM = '0.7.22'  # the first of them whose chain cards (four fifths of a version) are on the site too
SIG = b'\x89PNG\r\n\x1a\n'


def number(version):
    """'0.7.30' as (0, 7, 30), to compare versions."""
    return tuple(int(x) for x in version.split('.'))


def on_site(version):
    """Whether the site itself serves this version's files (a later one's are read in the repository)."""
    return number(version) <= number(LAST_ON_SITE)


def chunks(data):
    """(kind, the whole chunk with its length and CRC) for each chunk of a PNG."""
    i = len(SIG)
    while i < len(data):
        end = i + 12 + struct.unpack('>I', data[i:i + 4])[0]
        yield data[i + 4:i + 8], data[i:end]
        i = end


def truecolour(data):
    """An 8-bit RGB PNG without a palette (colour type 2), read from its header."""
    return data[:8] == SIG and data[24:26] == b'\x08\x02'


def smaller(data):
    """The PNG with a 256-colour palette and the same text and colour chunks, or the PNG as it was when that is no smaller."""
    from PIL import Image
    if not truecolour(data):
        return data
    with Image.open(io.BytesIO(data)) as im:
        # MAXCOVERAGE keeps rare colours (thin lines, small coloured text) far better than MEDIANCUT; no dithering
        q = im.quantize(colors=256, method=Image.Quantize.MAXCOVERAGE, kmeans=2, dither=Image.Dither.NONE)
    buf = io.BytesIO()
    q.save(buf, 'PNG', optimize=True)
    new = [c for _, c in chunks(buf.getvalue())]
    keep = [c for kind, c in chunks(data) if kind not in (b'IHDR', b'PLTE', b'tRNS', b'IDAT', b'IEND')]
    out = SIG + b''.join(new[:1] + keep + new[1:])
    return out if len(out) < len(data) else data


def one(job):
    """Shrink one file in place; True when it came from the cache."""
    path, cache = Path(job[0]), job[1]
    data = path.read_bytes()
    kept = Path(cache) / f'{hashlib.sha256(data).hexdigest()}-{PILLOW}-{SETTINGS}.png' if cache else None
    if kept and kept.is_file():
        path.write_bytes(kept.read_bytes())
        return True
    out = smaller(data)
    path.write_bytes(out)
    if kept:
        tmp = kept.with_suffix(f'.{os.getpid()}.tmp')
        tmp.write_bytes(out)
        tmp.replace(kept)
    return False


def sums(folder, names):
    return ''.join(f'{hashlib.sha256((folder / n).read_bytes()).hexdigest()}  {n}\n' for n in names)


def listed(sums_file):
    """[(hash, file name)] of a file in the format `sha256sum -c` reads."""
    return [tuple(line.split('  ', 1)) for line in sums_file.read_text(encoding='utf-8').splitlines()]


def without_cards(versions):
    """The versions, of those given, whose page links to the chain cards in the repository."""
    return {v for v in versions if not on_site(v) or number(v) < number(CARDS_FROM)}


def shrink_site(site, cache=None, jobs=None):
    """Shrink every version up to LAST_ON_SITE under site/v/ and write its checksums. Returns (pictures made smaller, taken from the cache)."""
    if cache:
        Path(cache).mkdir(parents=True, exist_ok=True)
    work, changed = [], []
    folders = sorted(p.parent for p in Path(site).glob('v/*/SHA256SUMS') if on_site(p.parent.name))
    old = without_cards([d.name for d in folders])
    for d in folders:
        if (d / 'SHA256SUMS.original').exists():
            continue  # this site has been through here already
        rows = listed(d / 'SHA256SUMS')
        # what is about to be changed must be what was published
        bad = [n for h, n in rows if hashlib.sha256((d / n).read_bytes()).hexdigest() != h]
        if bad:
            sys.exit(f'{d}: {len(bad)} file(s) differ from SHA256SUMS before shrinking, e.g. {bad[0]}')
        if d.name in old and (d / 'cards').is_dir():
            shutil.rmtree(d / 'cards')
            rows = [(h, n) for h, n in rows if not n.startswith('cards/')]
            changed.append(d)
        pngs = [str(d / n) for _, n in rows if n.endswith('.png') and truecolour((d / n).read_bytes()[:26])]
        if pngs:
            work += [(p, str(cache) if cache else None) for p in pngs]
            changed += [] if d in changed else [d]
    hits = []
    if work:
        with ProcessPoolExecutor(jobs or os.cpu_count()) as pool:
            hits = list(pool.map(one, work, chunksize=16))
    for d in changed:
        first = (d / 'SHA256SUMS').read_bytes()
        served = sums(d, [n for _, n in listed(d / 'SHA256SUMS') if (d / n).exists()]).encode('utf-8')
        if served != first:
            (d / 'SHA256SUMS.original').write_bytes(first)
            (d / 'SHA256SUMS').write_bytes(served)
    return len(work), sum(hits)


def main():
    args = sys.argv[1:]
    cache = args[args.index('--cache') + 1] if '--cache' in args else None
    if not args or args[0].startswith('--') or not (Path(args[0]) / 'v').is_dir():
        sys.exit(__doc__)
    try:
        import PIL
    except ImportError:
        sys.exit(f'Pillow is missing: pip install Pillow=={PILLOW}')
    if PIL.__version__ != PILLOW:
        sys.exit(f'Pillow {PIL.__version__} is installed; this needs {PILLOW}, or the published checksums would move')
    t0 = time.time()
    n, hits = shrink_site(args[0], cache)
    print(f'{n} archived pictures made smaller ({hits} from the cache) in {time.time() - t0:.0f} s')


if __name__ == '__main__':
    main()
