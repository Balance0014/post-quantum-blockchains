#!/usr/bin/env python3
"""No link, form or picture in the built pages names an empty address. The W3C's checker says so too, in the cloud, after the browser tests
(31 December 2026: action="" on the two search boxes cost a whole round); this reads the same pages in seconds.

    python3 -B scripts/empty_attrs.py <site folder>"""
import re
import sys
from pathlib import Path

EMPTY = re.compile(r"""<[a-zA-Z][^<>]*?\s(action|formaction|href|src|srcset|poster)\s*=\s*(""|'')""")


def faults(html):
    return [m[0][-90:] for m in EMPTY.finditer(re.sub(r'<script\b.*?</script[^>]*>', '', html, flags=re.S | re.I))]


def main(argv):
    pages = sorted(Path(argv[0]).rglob('*.html'))
    bad = [f'{p.relative_to(argv[0])}: {x}' for p in pages for x in faults(p.read_text(encoding='utf-8'))]
    print('\n'.join(bad[:20] + [f'empty_attrs: {len(pages)} pages, {len(bad)} empty addresses']))
    return 1 if bad or not pages else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
