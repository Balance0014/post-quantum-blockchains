#!/usr/bin/env python3
"""Refresh the market-cap rank list used to pick "the largest blockchains".

Writes data/market_cap.json: CoinGecko's top TOP_N coins by market cap (top_n in data/rules.json is the one place the site's
"largest blockchains" cut-off is set: the home page, the share image, llms.txt and validate.py all read it), keeping only rank, id, symbol
and name (no prices). Then checks that every coin in that list is either tracked in data/chains.json
(by coingecko_id) or listed in chains.json "not_listed" with the reason it is left out.

Every chain's mcap_rank in data/chains.json is copied from market_cap.json (None outside the top N), so chains.json,
chains.csv and the API always give the same rank; --check fails when they drift apart.

Usage:
  python3 scripts/rank.py            fetch, write data/market_cap.json, copy the ranks into chains.json, report unclassified coins
  python3 scripts/rank.py --sync     copy the ranks of the current market_cap.json into chains.json (no network)
  python3 scripts/rank.py --check    only check the current data/market_cap.json and the ranks in chains.json (no network)
Exit code 1 when a top-N coin is neither tracked nor listed as left out, so a person decides, except that a coin new to the
top N may wait up to PENDING_DAYS for that: --daily records the day it first appeared in market_cap.json "pending", keeps
copying the ranks of the tracked chains every day, and lists it in the daily issue (0.7.4).
"""
import argparse
import json
import os
import ssl
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PENDING_DAYS = 7  # how long a coin new to the top N may wait for a person to classify it before the data checks fail
TOP_N = json.loads((Path(__file__).resolve().parents[1] / 'data/rules.json').read_text(encoding='utf-8'))['numbers']['top_n']  # how many of the largest coins by market cap are checked (CoinGecko returns up to 250 in one page)
URL = 'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page={n}&page=1&sparkline=false'
CTX = ssl.create_default_context(cafile='/etc/ssl/cert.pem') if os.path.exists('/etc/ssl/cert.pem') else ssl.create_default_context()


def fetch(n):
    req = urllib.request.Request(URL.format(n=n), headers={'User-Agent': 'post-quantum-blockchains rank check', 'Accept': 'application/json'})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30, context=CTX) as r:
                return json.load(r)
        except Exception:
            if attempt == 2:
                raise
            time.sleep(10 * (attempt + 1))


def unclassified(market, chains):
    tracked = {c.get('coingecko_id') for c in chains['chains']}
    left_out = {x['coingecko_id'] for x in chains.get('not_listed', [])}
    return [c for c in market['coins'] if c['id'] not in tracked and c['id'] not in left_out]


def pending_since(old, loose, today):
    """{coin id: first day it was seen unclassified}: the day carried over from the old list, today for a new one."""
    was = {x['id']: x['since'] for x in old.get('pending', [])}
    return [{'id': c['id'], 'since': was.get(c['id'], today)} for c in loose]


def overdue(market, loose, today):
    """Unclassified coins that have waited longer than PENDING_DAYS (or were never recorded as pending)."""
    since = {x['id']: x['since'] for x in market.get('pending', [])}
    d = datetime.strptime(today, '%Y-%m-%d').date()
    return [c for c in loose if c['id'] not in since
            or (d - datetime.strptime(since[c['id']], '%Y-%m-%d').date()).days > PENDING_DAYS]


def rank_drift(market, chains):
    """Chains whose mcap_rank differs from market_cap.json: [(id, in chains.json, in market_cap.json)]."""
    by = {c['id']: c['rank'] for c in market['coins']}
    return [(c['id'], c.get('mcap_rank'), by.get(c.get('coingecko_id'))) for c in chains['chains']
            if c.get('mcap_rank') != by.get(c.get('coingecko_id'))]


def sync_ranks(market):
    path = ROOT / 'data/chains.json'
    chains = json.loads(path.read_text(encoding='utf-8'))
    by = {c['id']: c['rank'] for c in market['coins']}
    n = 0
    for c in chains['chains']:
        want = by.get(c.get('coingecko_id'))
        if c.get('mcap_rank') != want:
            if 'mcap_rank' not in c:  # keep the field next to coingecko_id, where the other chains have it
                items = list(c.items())
                at = next((i + 1 for i, (k, _) in enumerate(items) if k == 'coingecko_id'), len(items))
                c.clear()
                c.update(items[:at] + [('mcap_rank', want)] + items[at:])
            c['mcap_rank'] = want
            n += 1
    # the header says when these ranks were read: copy it with them, or chains.json shows an old date (12-10)
    chains['market_cap'] = {**chains.get('market_cap', {}), **{k: market[k] for k in ('source', 'url', 'queried_at_utc')}}
    path.write_text(json.dumps(chains, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f'chains.json: {n} rank(s) copied from market_cap.json')


def daily_report(old, market, chains, loose):
    """Markdown for the daily issue: tracked chains that entered or left the top N, and new coins nobody has classified."""
    names = {c.get('coingecko_id'): c['name'] for c in chains['chains']}
    before = {c['id'] for c in old.get('coins', [])}
    now = {c['id']: c['rank'] for c in market['coins']}
    came = sorted((now[i], names[i]) for i in names if i in now and old.get('coins') and i not in before)
    went = sorted(names[i] for i in names if i in before and i not in now)
    lines = []
    if came or went or loose:
        lines += ['', f"## Market-cap top {market['top']}", '']
        lines += [f'- {name} entered the top {market["top"]} at #{r}.' for r, name in came]
        lines += [f'- {name} left the top {market["top"]}.' for name in went]
        since = {x['id']: x['since'] for x in market.get('pending', [])}
        lines += [f"- New coin to classify (add it to chains.json, or to not_listed with a reason): #{c['rank']} {c['name']} "
                  f"({c['symbol']}, {c['id']}), unclassified since {since.get(c['id'], '?')}. The ranks of the tracked chains "
                  f"still update; after {PENDING_DAYS} days the offline audit reports it until it is classified." for c in loose]
    return '\n'.join(lines) + '\n' if lines else ''


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--sync', action='store_true')
    ap.add_argument('--daily', metavar='REPORT',
                    help='daily patrol: fetch and write the ranks; record coins new to the top N as pending (they may wait '
                         f'{PENDING_DAYS} days), and write the coins that entered or left the top N to REPORT for a person to check')
    args = ap.parse_args()
    out = ROOT / 'data/market_cap.json'
    old = json.loads(out.read_text(encoding='utf-8')) if out.exists() else {}
    if args.check or args.sync:
        market = old
    else:
        n = TOP_N
        rows = fetch(n)
        if len(rows) < n:
            sys.exit(f'CoinGecko returned {len(rows)} coins, expected {n}')
        market = {
            'source': f'CoinGecko /coins/markets, top {n} by market cap (rank, id, symbol and name only)',
            'top': n,
            'url': URL.format(n=n),
            'queried_at_utc': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
            'coins': [{'rank': c['market_cap_rank'], 'id': c['id'], 'symbol': c['symbol'].upper(), 'name': c['name']}
                      for c in sorted(rows, key=lambda c: c['market_cap_rank'] or 999)],
        }
        chains = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))
        new_loose = unclassified(market, chains)
        if new_loose:
            market['pending'] = pending_since(old, new_loose, market['queried_at_utc'][:10])
        if args.daily:
            Path(args.daily).write_text(daily_report(old, market, chains, new_loose), encoding='utf-8')
            if new_loose:
                print(f'{len(new_loose)} new top-{n} coin(s) to classify within {PENDING_DAYS} days; the tracked ranks still update')
        out.write_text(json.dumps(market, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    if not args.check:
        sync_ranks(market)
    chains = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))
    missing = unclassified(market, chains)
    top = market.get('top') or len(market['coins'])
    if top != TOP_N:
        print(f'market_cap.json lists the top {top}, but TOP_N is {TOP_N}. Run: python3 scripts/rank.py')
        return 1
    print(f"market_cap.json: {len(market['coins'])} coins, queried {market['queried_at_utc']}")
    drift = rank_drift(market, chains)
    if drift:
        print(f'{len(drift)} chain(s) in chains.json have a different mcap_rank from market_cap.json. Run: python3 scripts/rank.py --sync')
        for i, have, want in drift[:20]:
            print(f'  {i}: {have} in chains.json, {want} in market_cap.json')
        return 1
    late = overdue(market, missing, datetime.now(timezone.utc).strftime('%Y-%m-%d'))
    if missing and not late:
        print(f'{len(missing)} top-{top} coin(s) new to the list wait to be classified (under {PENDING_DAYS} days): '
              + ', '.join(c['id'] for c in missing))
        return 0
    if missing:
        print(f'{len(late)} top-{top} coin(s) are neither tracked in chains.json nor listed in not_listed, past {PENDING_DAYS} days:')
        for c in late:
            print(f"  #{c['rank']} {c['name']} ({c['symbol']}, {c['id']})")
        return 0 if args.daily else 1
    print(f'every top-{top} coin is tracked or listed as left out with a reason')
    return 0


if __name__ == '__main__':
    sys.exit(main())
