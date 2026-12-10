"""The home page stays small (0.7.6, 专页 12-10: it was 445 KB raw for 106 chains, 402 KB after the token-economics
sources moved to the chain pages only). The limit grows with the number of chains, so a new chain never trips it, but a
page that carries more per chain than it needs does: 3,900 bytes per chain, en and zh.

Reads a built site: python3 -B tests/test_page_size.py [site dir] (default _site; built into a temporary folder if absent)."""
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PER_CHAIN = 3900


def main():
    site = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / '_site'
    tmp = None
    if not (site / 'index.html').exists():
        tmp = tempfile.TemporaryDirectory()
        site = Path(tmp.name)
        subprocess.run([sys.executable, '-B', str(ROOT / 'scripts' / 'build_site.py'), '--out', str(site)], check=True, stdout=subprocess.DEVNULL)
    bad = []
    for rel in ('index.html', 'zh/index.html'):
        html = (site / rel).read_text(encoding='utf-8')
        data = next(s for s in re.findall(r'<script\b[^>]*>(.*?)</script>', html, re.S) if s.lstrip().startswith('window.PQ='))
        n = len(json.loads(data[data.index('{'):data.rindex('}') + 1])['chains'])
        size, limit = len(html.encode('utf-8')), PER_CHAIN * n
        print(f'{rel}: {size:,} bytes for {n} chains (limit {limit:,})')
        if size > limit:
            bad.append(f'{rel}: {size:,} bytes, over {limit:,} ({PER_CHAIN:,} per chain x {n})')
    if bad:
        sys.exit('Home page too big:\n' + '\n'.join(bad))


if __name__ == '__main__':
    main()
