#!/usr/bin/env python3
"""Community talk on X, per chain (0.7.29): posts naming the coin (`days`) and those that also talk about quantum (`quantum_days`), one count a
day, kept for ever in data/attention/x_community.json (only appended). The windows are the same for every chain: "this week" is the 7 days
ending at the newest date in the file, "last week" the 7 days before, "a month ago" the 7 days ending 28 days before the newest date.
A window counts only when all 7 of its days are on file; otherwise nothing is shown for it (never a 0)."""
import datetime as dt
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MIN_DAYS = 5  # a run shorter than this is not shown
MIN_BASE = 5  # last week needs at least this many posts before a percentage is shown


def path():
    return Path(os.environ.get('PQB_X_COMMUNITY') or ROOT / 'data/attention/x_community.json')


def load():
    p = path()
    return json.loads(p.read_text(encoding='utf-8')) if p.exists() else {'chains': {}}


def newest(doc):
    """The newest date of any chain in the file, or None."""
    ds = [x['date'] for c in doc.get('chains', {}).values() for k in ('days', 'quantum_days') for x in c.get(k, [])]
    return max(ds) if ds else None


def window_sum(days, end, back=0):
    """Posts in the 7 days ending `back` days before `end` (ISO date), or None unless every one of the 7 days is on file."""
    e = dt.date.fromisoformat(end) - dt.timedelta(days=back)
    m = {x['date']: x['count'] for x in days}
    want = [(e - dt.timedelta(days=i)).isoformat() for i in range(7)]
    return sum(m[d] for d in want) if all(d in m for d in want) else None


def change(n, prev):
    """{'n','prev','pct','dir'}: pct and dir only when last week had at least MIN_BASE posts and the count changed."""
    out = {'n': n, 'prev': prev, 'pct': None, 'dir': None}
    if n is not None and prev is not None and prev >= MIN_BASE and n != prev:
        out['pct'] = round(abs(n - prev) / prev * 100)
        out['dir'] = 'up' if n > prev else 'down'
    return out


def run_of(days, end):
    """The latest run of up to 7 complete days ending at `end`: (count, number of days, first day), or None when fewer than MIN_DAYS are on file."""
    m = {x['date']: x['count'] for x in days}
    e = dt.date.fromisoformat(end)
    got = []
    for i in range(7):
        d = (e - dt.timedelta(days=i)).isoformat()
        if d not in m:
            break
        got.append(d)
    if len(got) < MIN_DAYS:
        return None
    return sum(m[d] for d in got), len(got), got[-1]


def series(days, end):
    """This week (a run of 5 to 7 complete days; the span is stated) and, only when it is a full 7 days, the comparison with last week and with 4 weeks earlier."""
    r = run_of(days, end)
    if r is None:
        return None
    n, k, first = r
    out = {'n': n, 'days': k, 'from': first, 'prev': None, 'pct': None, 'dir': None, 'month': None}
    if k == 7:
        out.update(change(n, window_sum(days, end, 7)))
        out['month'] = window_sum(days, end, 28)
    return out


def of_chain(doc, cid, end=None):
    """The numbers of one chain for the page and the exports, or None when this week is not complete."""
    end = end or newest(doc)
    c = doc.get('chains', {}).get(cid)
    if not c or not end:
        return None
    s = series(c.get('days', []), end)
    if s is None:
        return None
    return dict(s, end=end, q=series(c.get('quantum_days', []), end))
