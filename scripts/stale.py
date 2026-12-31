#!/usr/bin/env python3
"""0.7.67: a number that is read by itself and had no new reading for three days. The page keeps the last number, says since when there is none newer (upText in app.js, with LATE
below), and this check ends with 1, which turns the daily patrol red (scripts/patrol_unfinished.py), which opens the "ops" alert.
    python3 scripts/stale.py [--today 2026-12-31]      one line for each number that is late"""
import argparse
import datetime as dt
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# days between a reading and the day it is late: the days until the next one is due, and three more. "day" is the owner's rule as it stands: three days.
LATE = {'day': 3, 'two': 5, 'twice': 7, 'week': 10}
# address counts read once a week; every other one is read every day
WEEKLY = ('btx', 'quantumcoin', 'minima', 'sui', 'aptos', 'q-bitx')  # the rest are read every day


def days(a, b):
    return (dt.date.fromisoformat(b) - dt.date.fromisoformat(a[:10])).days


def late(kind, day, today):
    return bool(day) and days(day, today) >= LATE[kind]


def readings(root=ROOT):
    """(what, how often it is read, the day of the last reading) for every number the site shows and a program reads."""
    load = lambda p: json.loads((root / 'data' / p).read_text(encoding='utf-8'))
    for i, c in load('usage.json')['chains'].items():
        if c.get('count') is not None and c.get('as_of'):
            yield f'addresses, {i}', 'week' if i in WEEKLY else 'day', c['as_of']
    for i, c in load('network.json')['chains'].items():
        for k in ('block', 'code'):
            x = c.get(k) or {}
            if x.get('queried_at_utc') and x.get('ok', True):
                yield f'{k}, {i}', 'day', x['queried_at_utc'][:10]
    for i, c in load('attention/x_community.json')['chains'].items():
        if c.get('days'):
            yield f'posts on X, {i}', 'twice', max(d['date'] for d in c['days'])
    yield 'posts on X, all', 'two', load('attention/summary.json')['last7']['to']
    yield 'market-cap ranks', 'day', load('market_cap.json')['queried_at_utc'][:10]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--today', default=dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%d'))
    a = ap.parse_args()
    rows = list(readings())
    bad = [(w, k, d) for w, k, d in rows if late(k, d, a.today)]
    for w, k, d in bad:
        print(f'- {w}: the last reading is of {d}, {days(d, a.today)} days ago; the page says so')
    print(f'{len(rows)} numbers looked at, {len(bad)} late')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
