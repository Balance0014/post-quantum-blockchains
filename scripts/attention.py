#!/usr/bin/env python3
"""Quantum attention: how many posts on X discuss the quantum threat to crypto and the post-quantum upgrade, by day and week.

The counts come from X's official full-archive counts endpoint (tweets/counts/all, from 2018-01-01, reposts left out),
run with the query in data/attention/query.txt once for all languages, once with lang:en and once with lang:zh;
"other" is all minus English minus Chinese. After the backfill, X's recent counts (last 7 days) are merged in every
two days. This script never calls X: it only merges count files someone else fetched and rebuilds the weekly table.

  python3 scripts/attention.py                          rebuild data/attention/x_weekly.json and the computed part of
                                                        summary.json (last7, yearly, data_through) from x_daily.json
  python3 scripts/attention.py --merge all.json en.json zh.json
                                                        merge new day counts (X's counts response, one file per
                                                        language: all, en, zh in that order; a date already present
                                                        is replaced), then rebuild the weekly table
  python3 scripts/attention.py --check                  exit 1 if x_weekly.json or summary.json does not match x_daily.json

Weeks start on Monday. A week is complete when it has all 7 days. Weeks listed in data/attention/flags.json (spam
floods, or a jump with no matching news) keep their counts but carry a flag and are left out of everything that compares
weeks: base8 is the median of the 8 complete, unflagged weeks before (empty until there are 8); ratio is a complete
week's count over base8; rank orders the complete, unflagged weeks by count (1 is the busiest; equal counts keep date
order). A peak is a complete, unflagged week with ratio >= 2 and at least 1,500 posts; peaks no more than two weeks apart
are one episode (see episodes()). last7() gives the headline: the last 7 days in the data against the 7 before, the
average of the last 52 complete unflagged weeks and every such week since 2018.
"""
import argparse
import datetime as dt
import json
import statistics
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIR = ROOT / 'data' / 'attention'
DAILY, WEEKLY, FLAGS, SUMMARY = DIR / 'x_daily.json', DIR / 'x_weekly.json', DIR / 'flags.json', DIR / 'summary.json'
LAST7_KEYS = ('from', 'to', 'all', 'en', 'zh', 'other', 'vs_prev7_pct', 'vs_52w_avg_x', 'vs_base8_x', 'rank_among_weeks', 'weeks_ranked')
PEAK_RATIO, PEAK_MIN = 2, 1500


def monday(d):
    t = dt.date.fromisoformat(d)
    return (t - dt.timedelta(days=t.weekday())).isoformat()


def load_flags():
    """{monday: kind} for the flagged weeks (none if flags.json is missing)."""
    if not FLAGS.exists():
        return {}
    return {f['week']: f['kind'] for f in json.loads(FLAGS.read_text(encoding='utf-8'))['flags']}


def normal(w):
    return w['complete'] and not w['flag']


def weekly(days, flags=None):
    """The weekly table from the daily rows, oldest first."""
    flags = load_flags() if flags is None else flags
    weeks = {}
    for x in days:
        w = weeks.setdefault(monday(x['date']), {'week': monday(x['date']), 'all': 0, 'en': 0, 'zh': 0, 'days': 0})
        for k in ('all', 'en', 'zh'):
            w[k] += x[k]
        w['days'] += 1
    out, hist = [], []
    for w in sorted(weeks.values(), key=lambda w: w['week']):
        base = statistics.median(hist[-8:]) if len(hist) >= 8 else None
        row = {'week': w['week'], 'all': w['all'], 'en': w['en'], 'zh': w['zh'], 'other': w['all'] - w['en'] - w['zh'],
               'complete': w['days'] == 7, 'flag': flags.get(w['week']), 'base8': base,
               'ratio': round(w['all'] / base, 2) if base and w['days'] == 7 else None, 'rank': None}
        out.append(row)
        if normal(row):
            hist.append(row['all'])
    for k, w in enumerate(sorted((w for w in out if normal(w)), key=lambda w: -w['all']), 1):
        w['rank'] = k
    return out


def last7(days, weeks):
    """The headline numbers: the last 7 days in the data (not a calendar week) against the 7 days before, against the
    average and the median of the last 52 and 8 complete unflagged weeks, and their rank among every such week (1 + the
    number of weeks with more posts)."""
    cur, prev = days[-7:], days[-14:-7]
    s = {k: sum(x[k] for x in cur) for k in ('all', 'en', 'zh', 'other')}
    p = sum(x['all'] for x in prev)
    full = [w for w in weeks if normal(w)]
    avg52 = statistics.mean(w['all'] for w in full[-52:])
    return {'from': cur[0]['date'], 'to': cur[-1]['date'], **s, 'prev7': p, 'vs_prev7_pct': round((s['all'] / p - 1) * 100, 1),
            'avg52': round(avg52), 'vs_52w_avg_x': round(s['all'] / avg52, 2),
            'vs_base8_x': round(s['all'] / statistics.median(w['all'] for w in full[-8:]), 2),
            'rank_among_weeks': 1 + sum(1 for w in full if w['all'] > s['all']), 'weeks_ranked': len(full)}


def peaks(weeks):
    return [w for w in weeks if normal(w) and w['ratio'] and w['ratio'] >= PEAK_RATIO and w['all'] >= PEAK_MIN]


def episodes(weeks, days):
    """Peaks no more than two weeks apart form one episode, numbered from 1 (oldest). Each gives the week with the highest
    ratio, its busiest day, how many times the usual level it reached, and how many weeks it took to fall back: the first
    later complete, unflagged week below 1.5 times the usual level of the episode's first week (None while it has not yet)."""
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
                     if normal(weeks[j]) and weeks[j]['all'] < 1.5 * usual), None)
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


def summary_part(days, weeks):
    """The part of summary.json computed from the counts: what the page headline, the home card and the chart images show."""
    l7 = last7(days, weeks)
    return {'data_through': days[-1]['date'], 'first_day': days[0]['date'], 'last7': {k: l7[k] for k in LAST7_KEYS},
            'yearly': {y: sum(x['all'] for x in days if x['date'][:4] == y) for y in sorted({x['date'][:4] for x in days})}}


def summary_errors(days, weeks):
    """Where summary.json differs from the counts (an empty list when it matches)."""
    have = json.loads(SUMMARY.read_text(encoding='utf-8')) if SUMMARY.exists() else {}
    return [f'{k}: summary.json has {have.get(k)!r}, the counts give {v!r}' for k, v in summary_part(days, weeks).items() if have.get(k) != v]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--merge', nargs=3, metavar=('ALL', 'EN', 'ZH'))
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    if a.merge:
        merge(a.merge)
    days = load_daily()['days']
    want = weekly(days)
    if a.check:
        have = json.loads(WEEKLY.read_text(encoding='utf-8'))
        if have != want:
            sys.exit('data/attention/x_weekly.json does not match x_daily.json. Run: python3 scripts/attention.py')
        bad = summary_errors(days, want)
        if bad:
            sys.exit('data/attention/summary.json does not match x_daily.json. Run: python3 scripts/attention.py\n' + '\n'.join(bad))
        print(f'attention: {len(want)} weeks and the summary match the daily counts, {len(peaks(want))} peaks')
        return
    write(WEEKLY, want)
    doc = json.loads(SUMMARY.read_text(encoding='utf-8')) if SUMMARY.exists() else {}
    write(SUMMARY, {**doc, **summary_part(days, want)})
    print(f'{len(want)} weeks and summary.json written, {len(peaks(want))} peaks')


if __name__ == '__main__':
    main()
