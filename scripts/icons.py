#!/usr/bin/env python3
"""Add chain icons from data/icons.json: for each entry without a file in scripts/site/icons/, copy the project's own
file from its "src" (an https address in the project's GitHub organization or a logo file it publishes), make it a
64 x 64 PNG, and keep only that. The downloaded original goes to a temporary folder that is removed afterwards.

Usage:
  python3 scripts/icons.py            add the missing icons (Pillow, else headless Chrome; SVG always through Chrome)
  python3 scripts/icons.py --check    list entries without a file and files without an entry (no network)
A chain without a clear source from the project gets no entry, and the site shows its first letter instead.
"""
import json
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IDIR = ROOT / 'scripts' / 'site' / 'icons'
SIZE = 64
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' if sys.platform == 'darwin' else 'google-chrome'


def entries():
    doc = json.loads((ROOT / 'data' / 'icons.json').read_text(encoding='utf-8'))
    return {**doc['icons'], **doc.get('networks', {})}  # networks: named on a page here, without a page of their own


def to_png(src, dest, tmp):
    """Any raster or SVG file to a square 64 px PNG, centred on a transparent ground."""
    try:
        from PIL import Image
        if src.suffix.lower() == '.svg' or src.read_bytes()[:200].lstrip().startswith((b'<svg', b'<?xml')):
            raise ImportError  # Pillow cannot draw SVG; Chrome can
        with Image.open(src) as im:
            im = im.convert('RGBA')
            im.thumbnail((SIZE, SIZE), Image.LANCZOS)
            out = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
            out.paste(im, ((SIZE - im.width) // 2, (SIZE - im.height) // 2))
            out.save(dest, optimize=True)
        return
    except ImportError:
        pass
    page = tmp / 'icon.html'
    page.write_text(f'<!doctype html><style>html,body{{margin:0;background:transparent}}img{{width:{SIZE}px;height:{SIZE}px;object-fit:contain;display:block}}</style>'
                    f'<img src="{src.resolve().as_uri()}">', encoding='utf-8')
    subprocess.run([CHROME, '--headless=new', f'--user-data-dir={tmp / "prof"}', '--hide-scrollbars', '--default-background-color=00000000',
                    f'--window-size={SIZE},{SIZE}', '--force-device-scale-factor=1', f'--screenshot={dest}', page.as_uri()],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=60)


def main():
    icons = entries()
    have = {f.stem for f in IDIR.glob('*.png')}
    missing, orphans = sorted(set(icons) - have), sorted(have - set(icons))
    if '--check' in sys.argv:
        for cid in missing:
            print(f'no file for {cid}: run python3 scripts/icons.py')
        for cid in orphans:
            print(f'{cid}.png has no entry in data/icons.json')
        return 1 if missing or orphans else 0
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        for cid in missing:
            url = icons[cid]['src']
            if not url.startswith('https://'):
                sys.exit(f'{cid}: src must be an https address, got {url}')
            raw = tmp / (cid + Path(url.split('?')[0]).suffix.lower())
            req = urllib.request.Request(url, headers={'User-Agent': 'post-quantum-blockchains icons'})
            with urllib.request.urlopen(req, timeout=30) as r:
                raw.write_bytes(r.read())
            to_png(raw, IDIR / f'{cid}.png', tmp)
            print(f'{cid}: {url}')
    print(f'{len(missing)} icon(s) added; {len(orphans)} file(s) without an entry')
    return 0


if __name__ == '__main__':
    sys.exit(main())
