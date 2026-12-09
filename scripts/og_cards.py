#!/usr/bin/env python3
"""Draws every page's link-preview card into a built site (0.7.5): scripts/build_site.py names each page's card in its
og:image (og/<fingerprint>/<lang>/<page>.png) and lists what to draw in og/jobs.json; this script draws them in headless
Chrome with the same code as the image maker (scripts/site/og_cards.js, cards.js), makes them smaller with pngquant when
it is installed, checks that every page's card is there and within X's and Telegram's limits, and reports time and size.
The same run draws the news moment's ready images (flash/<lang>/<chain>-<date>-x.png and -tg.png, requirement §8).

Usage: python3 -B scripts/og_cards.py <built site folder>
Needs Node 22 or newer and Chrome (CHROME=path, else the usual install). The cards are never committed."""
import json
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAX_BYTES = 5 * 1024 * 1024  # X: a summary_large_image card under 5 MB (Telegram takes the same image)


# link-preview cards (og) and the news moment's ready images (x: X landscape 16:9, tg: Telegram square), as scripts/site/cards.js draws them
SIZES = {'og': (1200, 630), 'x': (1200, 675), 'tg': (1080, 1080)}


def png_size(p):
    b = p.read_bytes()[:24]
    return int.from_bytes(b[16:20], 'big'), int.from_bytes(b[20:24], 'big')


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    site = Path(sys.argv[1]).resolve()
    spec = site / 'og' / 'jobs.json'
    if not spec.is_file():
        sys.exit(f'{spec} is missing: build the site first (scripts/build_site.py)')
    jobs = json.loads(spec.read_text(encoding='utf-8'))['jobs']
    t0 = time.time()
    subprocess.run(['node', str(ROOT / 'scripts/site/og_cards.js'), str(site)], check=True)
    drawn = time.time() - t0
    files = [site / j['file'] for j in jobs]
    raw = sum(f.stat().st_size for f in files)
    if shutil.which('pngquant'):  # 256-colour PNG: the cards are flat colour and text, so they look the same at a third of the size
        for i in range(0, len(files), 200):
            subprocess.run(['pngquant', '--quality=80-98', '--speed=3', '--strip', '--skip-if-larger', '--force', '--ext', '.png',
                            *map(str, files[i:i + 200])], check=False)
    errs = []
    for j, f in zip(jobs, files):
        if not f.is_file():
            errs.append(f'{j["file"]}: not drawn')
        elif png_size(f) != SIZES[j['job']['size']]:
            errs.append(f'{j["file"]}: {png_size(f)}, not {" x ".join(map(str, SIZES[j["job"]["size"]]))}')
        elif f.stat().st_size > MAX_BYTES:
            errs.append(f'{j["file"]}: {f.stat().st_size} bytes, over 5 MB')
    # every page names a card that is now in the site (build_site.py checked the names; this checks the files)
    pat = re.compile(r'<meta property="og:image" content="[^"]*?/(og/[^"]+\.png)"')
    for page in site.rglob('index.html'):
        m = pat.search(page.read_text(encoding='utf-8'))
        if m and not (site / m.group(1)).is_file():
            errs.append(f'{page.relative_to(site)}: its card {m.group(1)} is missing')
    if errs:
        sys.exit(f'{len(errs)} link-preview card problem(s):\n  ' + '\n  '.join(errs[:20]))
    spec.unlink()
    total = sum(f.stat().st_size for f in files)
    print(f'{len(files)} images ({sum(j["job"]["size"] == "og" for j in jobs)} link-preview cards) in {time.time() - t0:.0f} s (drawing {drawn:.0f} s): '
          f'{total / 1e6:.1f} MB (largest {max(f.stat().st_size for f in files) / 1e3:.0f} KB'
          + (f', {raw / 1e6:.1f} MB before pngquant)' if total != raw else ', pngquant not installed)'))


if __name__ == '__main__':
    main()
