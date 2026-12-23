#!/usr/bin/env python3
"""Every outlet carries the repository and the X handle (from data version 0.6.0).

The repository's own files (LICENSE, both READMEs, CITATION.cff, the license block of each data file) and everything
the website serves for reuse (every page's footer, llms.txt, chains.csv row by row, each API file, every badge and
card, the attention CSVs row by row and its chart images, the archived images of the current data version) must
contain both github.com/Balance0014/post-quantum-blockchains and @balance0014. Exit 1 lists each outlet that lacks one, so the build's checks go red.

Usage: python3 scripts/credit_check.py [--site _site]
"""
import argparse
import csv
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import embeds as E  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
NEEDS = (E.REPO_SHORT, E.HANDLE)


def lacks(text):
    return [n for n in NEEDS if n not in text]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--site', default='_site')
    site = ROOT / ap.parse_args().site
    bad, seen = [], 0

    def need(where, text):
        nonlocal seen
        seen += 1
        miss = lacks(text)
        if miss:
            bad.append(f'{where}: no {" and no ".join(miss)}')

    for f in ('LICENSE', 'README.md', 'README.zh-CN.md', 'CITATION.cff'):
        need(f, (ROOT / f).read_text(encoding='utf-8'))
    for f in ('chains.json', 'sources.json', 'network.json'):
        need(f'data/{f} license', json.loads((ROOT / 'data' / f).read_text(encoding='utf-8'))['license']['attribution'])

    if not site.is_dir():
        sys.exit(f'{site} not found: build the site first (python3 scripts/build_site.py --out {site.name})')
    for p in sorted(site.rglob('index.html')):
        html = p.read_text(encoding='utf-8')
        if 'http-equiv="refresh"' in html:
            continue  # a redirect stub (/badges/ leads to the embed section)
        if p.relative_to(site).parts[0] == '_':
            continue  # a counting marker (_/made/ …): an empty page under the analytics beacon, never shown or linked
        foot = re.search(r'<footer class="site">(.*?)</footer>', html, re.S)
        need(f'{p.relative_to(site)} footer', foot.group(1) if foot else '')
    need('llms.txt', (site / 'llms.txt').read_text(encoding='utf-8'))
    with open(site / 'data' / 'chains.csv', encoding='utf-8') as f:
        for row in csv.DictReader(f):
            need(f"data/chains.csv row {row['id']}", row.get('credit') or '')
    with open(site / 'data' / 'x-posts-daily.csv', encoding='utf-8') as f:
        for k, row in enumerate(csv.DictReader(f), 2):
            need(f'data/x-posts-daily.csv line {k}', row.get('credit') or '')
    for p in sorted((site / 'data' / 'chains').glob('*.json')):
        d = json.loads(p.read_text(encoding='utf-8'))
        a = d['attribution']
        need(f'data/chains/{p.name} attribution', a if isinstance(a, str) else a['text'] + ' ' + a.get('text_zh', ''))
    att = site / 'data' / 'attention'  # quantum attention: each CSV row and the chart images to embed
    for name in ('x_weekly.csv', 'x_daily.csv'):
        if (att / name).exists():
            with open(att / name, encoding='utf-8') as f:
                for k, row in enumerate(csv.DictReader(f), 2):
                    need(f'data/attention/{name} line {k}', row.get('credit') or '')
    for p in sorted(att.glob('*.svg')) if att.is_dir() else []:
        need(f'data/attention/{p.name}', p.read_text(encoding='utf-8'))
    for p in sorted((site / 'badges').rglob('*.svg')):
        need(str(p.relative_to(site)), p.read_text(encoding='utf-8'))
    # the archived images of the current data version (earlier versions keep the credit they were published with)
    release = json.loads((ROOT / 'data' / 'release.json').read_text(encoding='utf-8'))['version']
    ver = '.'.join(release.split('.')[:2]) if release.endswith('.0') else release
    arch = ROOT / 'archive' / 'v' / ver
    if arch.is_dir():
        for p in sorted(arch.rglob('*')):
            if p.suffix in ('.png', '.svg'):
                need(f'archive/v/{ver}/{p.relative_to(arch)}', p.read_bytes().decode('utf-8', 'replace'))
    for b in bad[:60]:
        print(b)
    if bad:
        print(f'{len(bad)} of {seen} outlets lack the repository or the X handle')
        return 1
    print(f'{seen} outlets carry {E.REPO_SHORT} and {E.HANDLE}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
