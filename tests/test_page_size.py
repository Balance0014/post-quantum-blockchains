"""The home page stays small (0.7.6, 专页 12-10: it was 445 KB raw for 106 chains, 402 KB after the token-economics
sources moved to the chain pages only). The limit grows with the number of chains, so a new chain never trips it, but a
page that carries more per chain than it needs does: 3,600 bytes per chain, en and zh.

0.7.17 (listing bar, coordinator decision): n is the number of chains drawn on the page, the listed chains plus the watchlist rows
(PQ.chains + PQ.watch), because both are on the home page. The limit went DOWN from 3,900 to 3,600 per chain: the 21 projects moved to the
watchlist carry less on the page than a listed chain, so a flat 3,900 over the listed chains alone would have let the page grow. Do not raise it.

0.7.19 (listing rule of three tests): 8 chains moved from the pending-listing list to the main table, so the page carries more per
chain without any chain being added. The limit is the same rule split by the kind of row, not a higher number: a listed chain is
3,900 bytes (the 0.7.6 figure) and a pending-listing row is 2,343, which at the 0.7.17 mix (88 listed, 21 pending) is the old
392,400 bytes exactly (to the byte, rounded) and follows the mix when it changes. Do not raise either figure.

0.7.20 (12-18, coordinator): the single "bytes per chain" limit is replaced by three budgets, one per part of the page, so a change
in one part (the inline style, the data rows, the prerendered table) cannot hide in the room of another, and no figure is raised to
fit a new field: the data rows (window.PQ) are budgeted per listed chain and per pending-listing row, the prerendered markup per row
drawn, and the inline style as one flat figure. The client script is a separate file (app.js), not part of the page. Each figure is
the measured size at 0.7.20 plus about 5%.

Reads a built site: python3 -B tests/test_page_size.py [site dir] (default PQ_SITE or _site; built into a temporary folder if absent)."""
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_PER_LISTED = 1700   # window.PQ rows of a listed chain: measured 1,560 (en) when the budgets were set, 1,628 after the exact scheme wording and the agility notes of the 66 checked chains (+68, owner-requested precision); limit = measured + 4%
DATA_PER_PENDING = 690   # window.PQ rows of a pending-listing row (measured 647 en, 635 zh)
MARKUP_PER_ROW = 2100    # everything else on the page (prerendered table rows, header, footer), per row drawn (measured 1,969 en, 1,988 zh)
STYLE_FLAT = 91000       # the inline style (measured 40,715 en, 41,595 zh; 0.7.29: 43,913 en, 43,794 zh after the first-screen style was
                         # extended through the chain table's first 8 rows, which removed the layout shift: CLS 0.163 -> 0.002 en, 0.197 -> 0.005 zh,
                         # Lighthouse mobile home 92 -> 100. Raised for that measured gain only; limit = measured + about 4%;
                         # 0.7.33: 51,637 en, 51,805 zh: the first screen now holds the stage strip and the first rows of the list, whose looks must be
                         # there before the full style sheet or they jump; limit = measured + about 3%;
                         # 0.7.44: 87,806 en, 88,232 zh: the looks of the whole page, not of its first screen alone. Until the style sheet came the rest stood
                         # there bare, and the home page lost 1,600 px of height on a phone when it did. 2 to 5 KB more a page over the wire; measured + about 3%)


def parts(html):
    scripts = re.findall(r'<script\b[^>]*>(.*?)</script>', html, re.S)
    styles = re.findall(r'<style\b[^>]*>(.*?)</style>', html, re.S)
    data = next(x for x in scripts if x.lstrip().startswith('window.PQ='))
    pq = json.loads(data[data.index('{'):data.rindex('}') + 1])
    size = lambda t: len(t.encode('utf-8'))
    d, st = size(data), sum(size(x) for x in styles)
    return pq, d, st, size(html) - d - st


def main():
    site = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(os.environ.get('PQ_SITE') or ROOT / '_site')
    tmp = None
    if not (site / 'index.html').exists():
        tmp = tempfile.TemporaryDirectory()
        site = Path(tmp.name)
        subprocess.run([sys.executable, '-B', str(ROOT / 'scripts' / 'build_site.py'), '--out', str(site)], check=True, stdout=subprocess.DEVNULL)
    bad = []
    for rel in ('index.html', 'zh/index.html'):
        pq, data, style, markup = parts((site / rel).read_text(encoding='utf-8'))
        nl, nw = len(pq['chains']), len(pq.get('watch', []))
        for name, size, limit in (('data rows', data, DATA_PER_LISTED * nl + DATA_PER_PENDING * nw), ('markup', markup, MARKUP_PER_ROW * (nl + nw)), ('inline style', style, STYLE_FLAT)):
            print(f'{rel}: {name} {size:,} bytes (limit {limit:,}; {nl} listed chains, {nw} pending-listing rows)')
            if size > limit:
                bad.append(f'{rel}: {name} {size:,} bytes, over {limit:,}')
    if bad:
        sys.exit('Home page too big:\n' + '\n'.join(bad))


if __name__ == '__main__':
    main()
