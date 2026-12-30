#!/usr/bin/env python3
"""What the daily patrol has not been able to read for two days in a row: one issue, kept up to date, closed when all of it reads again.

A read that fails once usually works the next day. One that fails on a second day needs a person the same day: find another source.
patrol.py writes the first day of the failures in a row into data/network.json (chains.<id>.unread). A chain that a person has looked at and
that nothing open to everyone can show carries network.unread in data/chains.json: a reason in both languages, and `until`, the day to look
again. After that day it is listed like the others, so a reason never becomes permanent by being forgotten.

  python3 scripts/unread.py                  list them (exit 1 when there are any)
  python3 scripts/unread.py --report FILE    also write the text of the issue; an empty file means nothing to do
"""
import argparse
import datetime as dt
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DAYS = 2  # failing on this many days in a row


def overdue(net, chains):
    """[(chain id, what, first day, days in a row, source, error)], the longest first. Days are counted to the patrol's own day."""
    today, by, out = dt.date.fromisoformat(net['checked_at_utc'][:10]), {c['id']: c for c in chains}, []
    for cid, e in net['chains'].items():
        for what, since in (e.get('unread') or {}).items():
            n = (today - dt.date.fromisoformat(since)).days + 1
            known = ((by.get(cid) or {}).get('network') or {}).get('unread') or {}
            if n < DAYS or (what == 'block' and known.get('until', '') >= today.isoformat()):
                continue
            b = e.get('block') or {}
            err = b.get('error') or (f"newest block {b.get('height')} is from {b.get('time_utc')}" if what == 'block' else '')
            out.append((cid, what, since, n, b.get('source') if what == 'block' else None, err.get('en') if isinstance(err, dict) else err if what == 'block' else ''))
    return sorted(out, key=lambda r: (-r[3], r[0], r[1]))


def text(rows):
    if not rows:
        return ''
    return '\n'.join(['These could not be read on two or more days in a row. Find another source today and try it from GitHub Actions; '
                      'if there is none, give the chain `network.unread` in data/chains.json (the reason in both languages, and the day to look again).', '']
                     + [f"- **{c}**, {w}: {n} days, since {s}" + (f"; source {u}" if u else '') + (f"; {e[:200]}" if e else '') for c, w, s, n, u, e in rows]) + '\n'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--report')
    a = ap.parse_args()
    load = lambda p: json.loads((ROOT / p).read_text(encoding='utf-8'))
    rows = overdue(load('data/network.json'), load('data/chains.json')['chains'])
    if a.report:
        Path(a.report).write_text(text(rows), encoding='utf-8')
    print(text(rows) or 'Nothing has failed two days in a row.')
    return 1 if rows else 0


if __name__ == '__main__':
    sys.exit(main())
