"""The home page stays small (0.7.6, 专页 12-10: it was 445 KB raw for 106 chains, 402 KB after the token-economics
sources moved to the chain pages only). The limit grows with the number of chains, so a new chain never trips it, but a
page that carries more per chain than it needs does: 3,600 bytes per chain, en and zh.

0.7.17 (listing bar, coordinator decision): n is the number of chains drawn on the page, the listed chains plus the watchlist rows
(PQ.chains + PQ.watch), because both are on the home page. The limit went DOWN from 3,900 to 3,600 per chain: the 21 projects moved to the
watchlist carry less on the page than a listed chain, so a flat 3,900 over the listed chains alone would have let the page grow. Do not raise it.

Reads a built site: python3 -B tests/test_page_size.py [site dir] (default _site; built into a temporary folder if absent)."""
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PER_CHAIN = 3600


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
        pq = json.loads(data[data.index('{'):data.rindex('}') + 1])
        n = len(pq['chains']) + len(pq.get('watch', []))
        size, limit = len(html.encode('utf-8')), PER_CHAIN * n
        print(f'{rel}: {size:,} bytes for {n} chains and watchlist rows (limit {limit:,})')
        if size > limit:
            bad.append(f'{rel}: {size:,} bytes, over {limit:,} ({PER_CHAIN:,} per chain x {n})')
    if bad:
        sys.exit('Home page too big:\n' + '\n'.join(bad))


if __name__ == '__main__':
    main()
