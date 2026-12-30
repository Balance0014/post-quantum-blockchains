#!/usr/bin/env python3
"""Draws every page's link-preview card into a built site (0.7.5): scripts/build_site.py names each page's card in its
og:image (og/<lang>/<page>.png) and lists what to draw in og/jobs.json; this script draws them in headless
Chrome with the same code as the image maker (scripts/site/og_cards.js, cards.js), makes them smaller with pngquant when
it is installed, checks that every page's card is there and within X's and Telegram's limits, and reports time and size.
Then (12-10) it adds ?v=<hash of the drawn card> to each page's og:image and twitter:image, so the address changes only
when the card's own pixels do, and serves every card address published before (data/og-published.json, scripts/og_published.py).
The same run draws the news moment's ready images (flash/<lang>/<chain>-<date>-x.png and -tg.png, requirement §8) and the
post-quantum progress board (board/en.png and board/zh.png, 0.7.32), and the charts the share menus offer (charts/C01.png, ...)
when the current data version keeps no pictures in the repository (docs/archive.md), and every chart as readers have it on the screen, by night and
by day and in each range (shots/C03-m3-dark.png, ...), which the Share panels give.

Usage: python3 -B scripts/og_cards.py <built site folder>
Needs Node 22 or newer and Chrome (CHROME=path, else the usual install). The cards are never committed."""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import og_published as OGP

ROOT = Path(__file__).resolve().parent.parent
MAX_BYTES = 5 * 1024 * 1024  # X: a summary_large_image card under 5 MB (Telegram takes the same image)


# link-preview cards (og) and the news moment's ready images (x: X landscape 16:9, tg: Telegram square) and the progress board (3:4), as scripts/site/cards.js draws them
SIZES = {'og': (1200, 630), 'x': (1200, 675), 'tg': (1080, 1080), 'board': (1080, 1440)}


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
    doc = json.loads(spec.read_text(encoding='utf-8'))
    jobs = doc['jobs']
    t0 = time.time()
    subprocess.run(['node', str(ROOT / 'scripts/site/og_cards.js'), str(site)], check=True)
    drawn = time.time() - t0
    if doc.get('charts'):
        import archive
        archive.draw_charts(site, doc['charts']['version'], doc['charts']['files'])
    if doc.get('seen'):
        import archive
        archive.draw_seen(site, doc['seen'])
    files = [site / j['file'] for j in jobs]
    raw = sum(f.stat().st_size for f in files)
    if shutil.which('pngquant'):  # 256-colour PNG: the cards are flat colour and text, so they look the same at a third of the size
        # one process per core, 40 cards each (0.7.35: one after another they took 230 of this step's 277 seconds on GitHub's machine)
        with ThreadPoolExecutor(os.cpu_count() or 2) as pool:
            list(pool.map(lambda part: subprocess.run(['pngquant', '--quality=80-98', '--speed=3', '--strip', '--skip-if-larger', '--force', '--ext', '.png',
                                                       *map(str, part)], check=False), [files[i:i + 40] for i in range(0, len(files), 40)]))
    errs = []
    for j, f in zip(jobs, files):
        if not f.is_file():
            errs.append(f'{j["file"]}: not drawn')
        elif png_size(f) != SIZES[j['job']['size']]:
            errs.append(f'{j["file"]}: {png_size(f)}, not {" x ".join(map(str, SIZES[j["job"]["size"]]))}')
        elif f.stat().st_size > MAX_BYTES:
            errs.append(f'{j["file"]}: {f.stat().st_size} bytes, over 5 MB')
    if errs:
        sys.exit(f'{len(errs)} link-preview card problem(s):\n  ' + '\n  '.join(errs[:20]))
    # each page's og:image and twitter:image get ?v=<the first 10 hex of the drawn card's SHA-256>: the address X and
    # Telegram cache changes only when this card's pixels do, and every older ?v still answers (Pages ignores the query)
    ver = {j['file']: hashlib.sha256((site / j['file']).read_bytes()).hexdigest()[:10] for j in jobs if j['job']['size'] == 'og'}
    pat = re.compile(r'(<meta (?:property="og:image"|name="twitter:image") content="[^"]*?/(og/(?:en|zh)/[^"?]+\.png))"')
    for page in site.rglob('index.html'):
        h = page.read_text(encoding='utf-8')
        named = [m.group(2) for m in pat.finditer(h)]
        for a in named:
            if a not in ver:
                errs.append(f'{page.relative_to(site)}: its card {a} was not drawn')
        if named:
            page.write_text(pat.sub(lambda m: f'{m.group(1)}?v={ver.get(m.group(2), "")}"', h), encoding='utf-8')
    # every card address published before keeps answering: a gone page's address and the 12-10 og/<fingerprint>/
    # addresses get a copy of a drawn card (build_site.py listed them; a copy, as the Pages upload stores files, not links)
    for dst, src in json.loads(spec.read_text(encoding='utf-8')).get('copies', []):
        (site / dst).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(site / src, site / dst)
    spec.unlink()
    bad, _ = OGP.check(site)
    errs += bad
    if errs:
        sys.exit(f'{len(errs)} link-preview card problem(s):\n  ' + '\n  '.join(errs[:20]))
    total = sum(f.stat().st_size for f in files)
    print(f'{len(files)} images ({sum(j["job"]["size"] == "og" for j in jobs)} link-preview cards, {len(OGP.addresses(OGP.load()))} published card addresses served) in {time.time() - t0:.0f} s (drawing {drawn:.0f} s): '
          f'{total / 1e6:.1f} MB (largest {max(f.stat().st_size for f in files) / 1e3:.0f} KB'
          + (f', {raw / 1e6:.1f} MB before pngquant)' if total != raw else ', pngquant not installed)'))


if __name__ == '__main__':
    main()
