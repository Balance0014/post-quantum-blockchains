#!/usr/bin/env python3
"""Measure a built site as it would be deployed, unpacked, and fail at 800 MB or more (GitHub Pages stops at 1 GB).

Run it on the finished folder: after scripts/og_cards.py (the preview cards) and scripts/shrink_archive.py.
1 MB here is 1,048,576 bytes, as `du -h` counts.

Usage: python3 -B scripts/site_size.py <built site folder>"""
import collections
import os
import sys
from pathlib import Path

LIMIT_MB = 800
MB = 1 << 20


def measure(folder):
    """{top-level part: bytes}; the archived versions are listed one by one."""
    parts = collections.Counter()
    for root, _, files in os.walk(folder):
        rel = Path(root).relative_to(folder).parts
        for name in files:
            part = '/'.join(rel[:2]) if rel[:1] == ('v',) else rel[0] if rel else '(files at the top)'
            parts[part] += os.lstat(os.path.join(root, name)).st_size
    return parts


def check(folder, limit_mb=LIMIT_MB):
    """(exit status, what to print)."""
    parts = measure(folder)
    total = sum(parts.values())
    if not total:
        return 1, f'{folder}: there is no built site to measure'
    old = {k: v for k, v in parts.items() if k.startswith('v/')}
    top = collections.Counter({k: v for k, v in parts.items() if k not in old})
    top[f'v/ ({len(old)} archived versions)'] = sum(old.values())
    lines = [f'{v / MB:8.1f} MB  {k}' for k, v in top.most_common(8)]
    lines.append(f'{total / MB:8.1f} MB  the whole site, unpacked (limit {limit_mb} MB)')
    if total >= limit_mb * MB:
        lines.append(f'::error::The built site is {total / MB:.0f} MB, at or over the {limit_mb} MB limit (GitHub Pages stops at 1 GB). '
                     'Make it smaller before releasing: docs/archive.md says where the bytes are.')
        return 1, '\n'.join(lines)
    return 0, '\n'.join(lines)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    status, text = check(sys.argv[1])
    print(text)
    sys.exit(status)
