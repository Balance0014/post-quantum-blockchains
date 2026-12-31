#!/usr/bin/env python3
"""Community talk on X, per chain (0.7.29): posts naming the coin (`days`) and those that also talk about quantum (`quantum_days`), one count a
day, kept for ever in data/attention/x_community.json (only appended). The windows are the same for every chain: "this week" is the 7 days
ending at the newest date most chains have a count for (a few new chains counted a day further do not move it), "last week" the 7 days before, "a month ago" the 7 days ending 28 days before the newest date.
A window counts only when all 7 of its days are on file; otherwise nothing is shown for it (never a 0)."""
import datetime as dt
import json
import os
import statistics
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import listing as LS  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
MOST = 0.8  # share of the chains on file that must have a count for a date before a window may end there
MIN_DAYS = 5  # a run shorter than this is not shown
KEEP = 366  # the days a chain page can show (0.7.64: the reader picks the range; until then the chart stopped at four weeks and older days were on file only)
MIN_BASE = 5  # last week needs at least this many posts before a percentage is shown


def path():
    return Path(os.environ.get('PQB_X_COMMUNITY') or ROOT / 'data/attention/x_community.json')


def load(wait=None):
    """The counts of the chains in the table. A chain pending listing is counted too (X gives the last 7 days only, so a count begun on the day it is
    listed would start with nothing); it is left out here until that day, and then comes with its whole run (0.7.64)."""
    p = path()
    doc = json.loads(p.read_text(encoding='utf-8')) if p.exists() else {'chains': {}}
    if wait is None:
        wait = {c['id'] for c in json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains'] if LS.is_watch(c)}
    return dict(doc, chains={k: v for k, v in doc.get('chains', {}).items() if k not in wait})


def newest(doc):
    """The newest date for which at least MOST of the chains on file have a count, or None. Chains are counted twice a week, a newly listed
    chain on its own day: when 8 chains had one day more (0.7.36), the window moved to that day and the other 97 chains lost their numbers."""
    have = [{x['date'] for x in c.get('days', [])} for c in doc.get('chains', {}).values()]
    have = [h for h in have if h]
    full = [d for d in set().union(*have) if sum(d in h for h in have) >= MOST * len(have)] if have else []
    return max(full) if full else None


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
    q = series(c.get('quantum_days', []), end)
    if q:
        m = {x['date']: x['count'] for x in c['quantum_days']}
        first = max(min(m), (dt.date.fromisoformat(end) - dt.timedelta(days=KEEP - 1)).isoformat())
        n = (dt.date.fromisoformat(end) - dt.date.fromisoformat(first)).days + 1
        q['bars'] = [m.get((dt.date.fromisoformat(first) + dt.timedelta(days=i)).isoformat()) for i in range(n)]  # a day that was not counted is None, never 0
        q['first'] = first
        if c.get('method_from'):  # days on which the way of counting changed, with the days before them still counted the old way: marked in the chart
            q['method_from'] = [d for d in c['method_from'] if d > first]
        q.update(standing(doc, end).get(cid) or {})
    return dict(s, end=end, q=q)


_ST = {}


def standing(doc, end):
    """{chain: {rank, of, share, mid}} among the chains with a full week of both counts (0.7.60): the place by posts about the coin and quantum (the same number,
    the same place), the share of the coin's posts that are about quantum, and the median share of these chains. A coin with fewer than MIN_BASE posts has no share."""
    k = (id(doc), end)
    if k not in _ST:
        got = {}
        for cid, c in doc.get('chains', {}).items():
            n, q = window_sum(c.get('days', []), end), window_sum(c.get('quantum_days', []), end)
            if n is not None and q is not None:
                got[cid] = (n, q)
        sh = {c: min(100, 100 * q / n) for c, (n, q) in got.items() if n >= MIN_BASE}
        mid = round(statistics.median(sh.values()), 1) if len(sh) >= 10 else None
        _ST[k] = {c: {'rank': 1 + sum(b > q for _, b in got.values()), 'of': len(got), 'share': round(sh[c], 1) if c in sh else None, 'mid': mid} for c, (n, q) in got.items()}
    return _ST[k]
