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
  python3 scripts/attention.py --merge grok.json [--dry-run]
                                                        merge Grok's reply (one JSON with all, en, zh, ai_only and
                                                        ai_only_en as [{date, count}], see grok/约定/search.md): only
                                                        complete UTC days (before the run's UTC date, not marked
                                                        partial); the same day's ai_only is subtracted from all and
                                                        ai_only_en from en (posts the query's AI clause matched with no
                                                        quantum word); days already present are replaced and every one
                                                        that moves by more than 1% is listed; then the weekly table and
                                                        summary.json are rebuilt, zh text with full-width punctuation.
                                                        --dry-run prints the comparison and writes nothing
  python3 scripts/attention.py --check                  exit 1 if x_weekly.json or summary.json does not match x_daily.json

Weeks start on Monday. A week is complete when it has all 7 days. Weeks listed in data/attention/flags.json (spam
floods, or a jump with no matching news) keep their counts but carry a flag and are left out of everything that compares
weeks: base8 is the median of the 8 complete, unflagged weeks before (empty until there are 8); ratio is a complete
week's count over base8; rank orders the complete, unflagged weeks by count (1 is the busiest; equal counts keep date
order). A peak is a complete, unflagged week with ratio >= 2 and at least 1,500 posts; peaks no more than two weeks apart
are one episode (see episodes()). last7() gives the headline: the last 7 days in the data against the 7 before, the
average of the 52 complete unflagged weeks that end before those 7 days begin (no overlap), and every such week since 2018.
"""
import argparse
import datetime as dt
import json
import re
import math
import statistics
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIR = ROOT / 'data' / 'attention'
DAILY, WEEKLY, FLAGS, SUMMARY = DIR / 'x_daily.json', DIR / 'x_weekly.json', DIR / 'flags.json', DIR / 'summary.json'
LAST7_KEYS = ('from', 'to', 'all', 'en', 'zh', 'other', 'vs_prev7_pct', 'base_from', 'base_to', 'vs_52w_avg_x', 'vs_base8_x', 'rank_among_weeks', 'rank_week', 'weeks_ranked')
PEAK_RATIO, PEAK_MIN = 2, 1500
# 0.7.8 第 12 条 (专页 12-10): up to the day before this, X's full-archive counts; from this day, X's recent counts, fetched in
# batches by our search assistant; same query terms, reposts left out, replies counted. On the 4 days both cover, they differ
# by under 0.4%. The attention page's method note says so.
RECENT_FROM, OVERLAP_DAYS, OVERLAP_PCT = '2026-11-28', 4, 0.4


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


def pct_round(x):
    """A percentage change as a whole number, the way the site's pages round it (app.js N0 on the absolute value, then the
    sign): halves round away from zero. Python's round() takes halves to even, so -40.5 became -40 while the home page said -41."""
    return int(math.copysign(math.floor(abs(x) + 0.5), x))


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


def week_end(monday):
    """The Sunday of the Monday-Sunday week that starts on monday (ISO dates)."""
    return (dt.date.fromisoformat(monday) + dt.timedelta(days=6)).isoformat()


def last7(days, weeks):
    """The headline numbers: the last 7 days in the data (not a calendar week) against the 7 days before, against the
    average and the median of the last 52 and 8 complete unflagged weeks. The rank is that of the latest complete unflagged
    Monday-Sunday week (rank_week, its Monday) among every such week (1 + the number of weeks with more posts), the same
    figure the attention page shows; the last 7 days are not ranked, as they are not a calendar week."""
    cur, prev = days[-7:], days[-14:-7]
    s = {k: sum(x[k] for x in cur) for k in ('all', 'en', 'zh', 'other')}
    p = sum(x['all'] for x in prev)
    full = [w for w in weeks if normal(w)]
    # 0.7.8 第 12 条 (专页 12-10): the base is the complete weeks that end before the 7 days begin, so the two never overlap
    # (the 52-week average used to include the week the 7 days fall in)
    before = [w for w in full if week_end(w['week']) < cur[0]['date']]
    avg52 = statistics.mean(w['all'] for w in before[-52:])
    return {'from': cur[0]['date'], 'to': cur[-1]['date'], **s, 'prev7': p, 'vs_prev7_pct': round((s['all'] / p - 1) * 100, 1),
            'avg52': round(avg52), 'base_from': before[-52:][0]['week'], 'base_to': week_end(before[-1]['week']),
            'vs_52w_avg_x': round(s['all'] / avg52, 2),
            'vs_base8_x': round(s['all'] / statistics.median(w['all'] for w in before[-8:]), 2),
            'rank_among_weeks': 1 + sum(1 for w in full if w['all'] > full[-1]['all']), 'rank_week': full[-1]['week'],
            'weeks_ranked': len(full)}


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


def fix_zh(t):
    """Full-width punctuation in Chinese text; commas and colons inside numbers (1,500 and 12:30) stay as they are."""
    t = re.sub(r'(?<!\d),|,(?!\d)', '，', t)
    t = re.sub(r'(?<!\d):|:(?!\d)', '：', t)
    return t.replace(';', '；').replace('(', '（').replace(')', '）')


def zh_punct(o):
    """fix_zh on every string held under a 'zh' key, however deep."""
    if isinstance(o, dict):
        return {k: (fix_zh(v) if k == 'zh' and isinstance(v, str) else zh_punct(v)) for k, v in o.items()}
    if isinstance(o, list):
        return [zh_punct(x) for x in o]
    return o


def grok_days(r, now=None):
    """{date: {all, en, zh, ai_only, ai_only_en}} for the complete UTC days of a Grok reply, plus the dates left out and
    why. A day is complete when it is before the UTC date the run was made (run_at) and not marked partial (partial: true
    on the day's row, or its date in a top-level "partial" list)."""
    run = dt.datetime.fromisoformat(r['run_at'].replace('Z', '+00:00')) if r.get('run_at') else (now or dt.datetime.now(dt.timezone.utc))
    today = run.astimezone(dt.timezone.utc).date().isoformat()
    cols = {k: {x['date']: x['count'] for x in r.get(k) or []} for k in ('all', 'en', 'zh', 'ai_only', 'ai_only_en')}
    partial = {x['date'] for k in cols for x in r.get(k) or [] if x.get('partial')} | set(r.get('partial') or [])
    for k in ('all', 'en', 'zh'):
        if not cols[k]:
            sys.exit(f'the reply has no "{k}" counts')
    if not (set(cols['all']) == set(cols['en']) == set(cols['zh'])):
        sys.exit('all, en and zh must cover the same days')
    out, skipped = {}, {}
    for d in sorted(cols['all']):
        if d >= today:
            skipped[d] = 'not over yet (UTC)'
        elif d in partial:
            skipped[d] = 'marked partial'
        else:
            out[d] = {k: cols[k].get(d, 0) for k in cols}
    return out, skipped


def clean_day(d, x):
    """One day as the site counts it: the posts that matched only the AI clause are taken out of all (and, in English, out
    of en), en is never below zero and all is never below en plus zh."""
    e = max(x['en'] - x['ai_only_en'], 0)
    a = max(x['all'] - x['ai_only'], e + x['zh'])
    return {'date': d, 'all': a, 'en': e, 'zh': x['zh'], 'other': a - e - x['zh']}


def merge_grok(path, now=None, dry=False):
    """Merge one Grok reply into x_daily.json and fix the cleaning counts in summary.json; the caller rebuilds the rest."""
    doc = load_daily()
    by = {x['date']: x for x in doc['days']}
    got, skipped = grok_days(json.loads(Path(path).read_text(encoding='utf-8')), now)
    if not got:
        sys.exit('no complete day in the reply: ' + (', '.join(f'{d} ({w})' for d, w in skipped.items()) or 'it has no days'))
    first, last = min(got), max(got)
    if first > (dt.date.fromisoformat(doc['end']) + dt.timedelta(days=1)).isoformat():
        sys.exit(f'a gap: the data ends {doc["end"]} and the reply starts {first}')
    dates = [(dt.date.fromisoformat(first) + dt.timedelta(days=i)).isoformat() for i in range((dt.date.fromisoformat(last) - dt.date.fromisoformat(first)).days + 1)]
    if set(dates) != set(got):
        sys.exit('the complete days are not one run of consecutive days: ' + ', '.join(sorted(set(dates) - set(got))) + ' missing')
    diff, removed = [], 0
    for d in dates:
        new = clean_day(d, got[d])
        old = by.get(d)
        if old:
            diff.append((d, old['all'], new['all']))
        else:
            removed += got[d]['ai_only']  # the cleaning count only grows for days not counted before
        by[d] = new
    for d, w in skipped.items():
        print(f'left out {d}: {w}')
    print(f'{len(dates)} complete days ({first} to {last}): {len(dates) - len(diff)} new, {len(diff)} replaced')
    big = [(d, o, n) for d, o, n in diff if o and abs(n - o) / o > 0.01]
    for d, o, n in big:
        print(f'  {d}: now {o:,}, reply gives {n:,} ({(n - o) / o * 100:+.1f}%)')
    print(f'{len(big)} of {len(diff)} replaced days differ by more than 1%')
    if dry:
        return
    doc['days'] = [by[d] for d in sorted(by)]
    doc['end'] = doc['days'][-1]['date']
    write(DAILY, doc)
    if removed and SUMMARY.exists():
        sm = json.loads(SUMMARY.read_text(encoding='utf-8'))
        c = sm.get('cleaning') or {}
        if 'ai_only_removed' in c:
            was, now_n = c['ai_only_removed'], c['ai_only_removed'] + removed
            c['ai_only_removed'] = now_n
            c['en'] = c['en'].replace(f'Removed {was:,} posts that matched only the query', f'Removed {now_n:,} posts that matched only the query')
            c['zh'] = c['zh'].replace(f'全文没有任何量子词的 {was:,} 条', f'全文没有任何量子词的 {now_n:,} 条')
            write(SUMMARY, zh_punct(sm))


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
    ap.add_argument('--merge', nargs='+', metavar='FILE', help='one Grok reply, or X counts files for all, en, zh')
    ap.add_argument('--dry-run', action='store_true', help='with a Grok reply: only show the comparison')
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    if a.merge:
        if len(a.merge) == 1:
            merge_grok(a.merge[0], dry=a.dry_run)
            if a.dry_run:
                return
        elif len(a.merge) == 3:
            merge(a.merge)
        else:
            sys.exit('--merge takes one Grok reply, or three X counts files (all, en, zh)')
    days = load_daily()['days']
    want = weekly(days)
    if a.check:
        have = json.loads(WEEKLY.read_text(encoding='utf-8'))
        if have != want:
            sys.exit('data/attention/x_weekly.json does not match x_daily.json. Run: python3 scripts/attention.py')
        bad = summary_errors(days, want)
        if bad:
            sys.exit('data/attention/summary.json does not match x_daily.json. Run: python3 scripts/attention.py\n' + '\n'.join(bad))
        l7, lw = json.loads(SUMMARY.read_text(encoding='utf-8'))['last7'], [w for w in want if normal(w)][-1]
        if (l7['rank_among_weeks'], l7['rank_week']) != (lw['rank'], lw['week']):  # the page, llms.txt and summary.json give one rank
            sys.exit(f"summary.json ranks the week of {l7['rank_week']} #{l7['rank_among_weeks']}; x_weekly.json ranks the latest complete week ({lw['week']}) #{lw['rank']}")
        print(f'attention: {len(want)} weeks and the summary match the daily counts, {len(peaks(want))} peaks')
        return
    write(WEEKLY, want)
    doc = json.loads(SUMMARY.read_text(encoding='utf-8')) if SUMMARY.exists() else {}
    write(SUMMARY, zh_punct({**doc, **summary_part(days, want)}))
    print(f'{len(want)} weeks and summary.json written, {len(peaks(want))} peaks')


if __name__ == '__main__':
    main()
