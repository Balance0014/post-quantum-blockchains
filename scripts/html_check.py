#!/usr/bin/env python3
"""W3C's HTML checker (Nu, vnu.jar) over one page of each kind of the built site, in both languages.

    python3 -B scripts/html_check.py <site folder> <path to vnu.jar> [java]

Errors only. What we leave as it is stands in tests/check_ignore.tsv (lines that start with "w3c"), one with its reason each.
The jar is not in the repository: .github/workflows/data-checks.yml fetches the pinned version (npm vnu-jar)."""
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KINDS = ['', 'chains', 'chains/bitcoin', 'compare', 'compare/bitcoin-vs-ethereum', 'designers', 'milestones', 'official', 'questions',
         'attention', 'x', 'data', 'make', 'use', 'view/cov-testnet', 'method', 'about', 'changes', 'quantum-address-check', 'listing',
         'verify', 'fix', 'disclaimer', 'edge-cases', 'ethereum-layer-2', 'quantum-threat', 'ml-dsa', 'quantum-resistant-blockchains',
         'quantum-resistant-privacy-coins', 'did-ai-break-bitcoin', 'topics', 'notes']


def pages(site):
    """The pages looked at. A kind that is missing fails the run: a check that quietly looks at less would stay green."""
    out = [site / '404.html']
    for lang in (site, site / 'zh'):
        out += [lang / k / 'index.html' for k in KINDS]
        # one day's changes and one designer's page: their addresses move with the data
        out.append(sorted(lang.glob('changes/????-??-??*/index.html'))[-1])
        out.append(sorted(lang.glob('designers/*/index.html'))[0])
    missing = [str(p.relative_to(site)) for p in out if not p.is_file()]
    if missing:
        sys.exit(f'html_check: pages not in the site: {", ".join(missing)}')
    return out


def main():
    site, jar, java = Path(sys.argv[1]), sys.argv[2], (sys.argv[3] if len(sys.argv) > 3 else 'java')
    rows = [r.split('\t') for r in (ROOT / 'tests/check_ignore.tsv').read_text(encoding='utf-8').splitlines()]
    ignored = [re.compile(r[1]) for r in rows if r[0] == 'w3c']
    looked = pages(site)
    run = subprocess.run([java, '-jar', jar, '--errors-only', '--format', 'json', *map(str, looked)], capture_output=True, text=True)
    try:
        found = json.loads(run.stderr)['messages']
    except (ValueError, KeyError):
        sys.exit(f'html_check: the checker did not run:\n{run.stderr[-2000:]}')
    bad = [m for m in found if not any(x.fullmatch(m['message']) for x in ignored)]
    for m in bad[:60]:
        page = m.get('url', '').split(site.resolve().name + '/')[-1]
        print(f"{page}:{m.get('lastLine', '')}: {m['message']}\n    {m.get('extract', '')[:160]!r}")
    print(f'html_check: {len(looked)} pages, {len(bad)} errors ({len(found) - len(bad)} left as listed in tests/check_ignore.tsv)')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
