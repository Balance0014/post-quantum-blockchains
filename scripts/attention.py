#!/usr/bin/env python3
"""Quantum attention: how many posts on X discuss the quantum threat to crypto and the post-quantum upgrade, by day and week.

The counts come from X's official full-archive counts endpoint (tweets/counts/all, from 2018-01-01, reposts left out),
run with the query in data/attention/query.txt once for all languages, once with lang:en and once with lang:zh;
"other" is all minus English minus Chinese. After the backfill, X's recent counts (last 7 days) are merged in every
two days. This script never calls X: it only merges count files someone else fetched and rebuilds the weekly table.

  python3 scripts/attention.py                          rebuild data/attention/x_weekly.json from x_daily.json
  python3 scripts/attention.py --merge all.json en.json zh.json
                                                        merge new day counts (X's counts response, one file per
                                                        language: all, en, zh in that order; a date already present
                                                        is replaced), then rebuild the weekly table
  python3 scripts/attention.py --check                  exit 1 if x_weekly.json does not match x_daily.json

Weeks start on Monday. base8 is the median of the 8 weeks before (fewer at the very start, at least 4); ratio is the
week's count over base8. A week is complete when it has all 7 days. A peak is a complete week with ratio >= 2 and at
least 1,500 posts; peaks no more than two weeks apart are one episode (see episodes()).
"""
import argparse
import datetime as dt
import json
import statistics
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIR = ROOT / 'data' / 'attention'
DAILY, WEEKLY = DIR / 'x_daily.json', DIR / 'x_weekly.json'
PEAK_RATIO, PEAK_MIN = 2, 1500


def monday(d):
    t = dt.date.fromisoformat(d)
    return (t - dt.timedelta(days=t.weekday())).isoformat()


def weekly(days):
    """The weekly table from the daily rows, oldest first."""
    weeks = {}
    for x in days:
        w = weeks.setdefault(monday(x['date']), {'week': monday(x['date']), 'all': 0, 'en': 0, 'zh': 0, 'days': 0})
        for k in ('all', 'en', 'zh'):
            w[k] += x[k]
        w['days'] += 1
    out = []
    for i, w in enumerate(sorted(weeks.values(), key=lambda w: w['week'])):
        prev = [x['all'] for x in out[max(0, i - 8):i]]
        base = statistics.median(prev) if len(prev) >= 4 else None
        out.append({'week': w['week'], 'all': w['all'], 'en': w['en'], 'zh': w['zh'], 'other': w['all'] - w['en'] - w['zh'],
                    'base8': base, 'ratio': round(w['all'] / base, 2) if base else None, 'complete': w['days'] == 7})
    return out


def peaks(weeks):
    return [w for w in weeks if w['complete'] and w['ratio'] and w['ratio'] >= PEAK_RATIO and w['all'] >= PEAK_MIN]


def episodes(weeks, days):
    """Peaks no more than two weeks apart form one episode, numbered from 1 (oldest). Each gives the week with the highest
    ratio, its busiest day, how many times the usual level it reached, and how many weeks it took to fall back: the first
    later week below 1.5 times the usual level of the episode's first week (None while it has not yet)."""
    pk, out = peaks(weeks), []
    for w in pk:
        if out and (dt.date.fromisoformat(w['week']) - dt.date.fromisoformat(out[-1][-1]['week'])).days <= 14:
            out[-1].append(w)
        else:
            out.append([w])
    idx = {w['week']: i for i, w in enumerate(weeks)}
    by_day = {x['date']: x['all'] for x in days}
    res = []
    for n, grp in enumerate(out, 1):
        top = max(grp, key=lambda w: w['ratio'])
        usual = grp[0]['base8']
        back = next((j - idx[top['week']] for j in range(idx[grp[-1]['week']] + 1, len(weeks))
                     if weeks[j]['complete'] and weeks[j]['all'] < 1.5 * usual), None)
        span = [(dt.date.fromisoformat(top['week']) + dt.timedelta(days=k)).isoformat() for k in range(7)]
        day = max((d for d in span if d in by_day), key=lambda d: by_day[d])
        res.append({'n': n, 'week': top['week'], 'day': day, 'day_count': by_day[day], 'all': top['all'], 'ratio': top['ratio'],
                    'usual': usual, 'weeks': [w['week'] for w in grp], 'back_weeks': back})
    return res


def load_daily():
    return json.loads(DAILY.read_text(encoding='utf-8'))


def write(path, doc):
    path.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')


def merge(files):
    doc = load_daily()
    by = {x['date']: x for x in doc['days']}
    got = []
    for f in files:
        r = json.loads(Path(f).read_text(encoding='utf-8'))
        got.append({x['start'][:10]: x['tweet_count'] for x in r.get('days') or r.get('data') or []})
    a, e, z = got
    if not (set(a) == set(e) == set(z)):
        sys.exit('the three files must cover the same days')
    for d in sorted(a):
        if a[d] < e[d] + z[d]:
            sys.exit(f'{d}: all ({a[d]}) is less than English plus Chinese ({e[d] + z[d]})')
        by[d] = {'date': d, 'all': a[d], 'en': e[d], 'zh': z[d], 'other': a[d] - e[d] - z[d]}
    doc['days'] = [by[d] for d in sorted(by)]
    doc['end'] = doc['days'][-1]['date']
    write(DAILY, doc)
    print(f'{len(a)} days merged, {len(doc["days"])} in all, last {doc["end"]}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--merge', nargs=3, metavar=('ALL', 'EN', 'ZH'))
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    if a.merge:
        merge(a.merge)
    want = weekly(load_daily()['days'])
    if a.check:
        have = json.loads(WEEKLY.read_text(encoding='utf-8'))
        if have != want:
            sys.exit('data/attention/x_weekly.json does not match x_daily.json. Run: python3 scripts/attention.py')
        print(f'attention: {len(want)} weeks match the daily counts, {len(peaks(want))} peaks')
        return
    write(WEEKLY, want)
    print(f'{len(want)} weeks written, {len(peaks(want))} peaks')


if __name__ == '__main__':
    main()
