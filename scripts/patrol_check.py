#!/usr/bin/env python3
"""Validate only the data and permitted changes in an automatic patrol."""
import json
import math
import subprocess
import sys
from datetime import date, datetime
from pathlib import Path

import patrol
import rank
from embeds import DATA_LICENSE
from patrol_rebase import MADE, READ

CHAINS = 'data/chains.json'
NET = 'data/network.json'
MARKET = 'data/market_cap.json'
STATE_FIELDS = {
    'data/authority-candidates.json': {'sources': dict, 'candidates': list, 'dismissed': list},
    'data/usage.json': {'chains': dict, 'checks': dict, 'none': dict, 'private': list},
    'data/usage-state.json': {},
    'data/source-state.json': {'sources': dict},
    'data/content-state.json': {'code': dict, 'content': dict, 'eprint': dict},
    'data/attention/wiki_monthly.json': {'through': str, 'articles': list},
    'data/source-archive.json': {'snapshots': dict, 'tried': dict},
}


def require(ok, where, detail):
    if not ok:
        raise ValueError(f'{where}: {detail}')


def decode(raw):
    def object_fields(pairs):
        obj = dict(pairs)
        require(len(obj) == len(pairs), 'JSON', 'duplicate object key')
        return obj

    def invalid_constant(value):
        raise ValueError(f'JSON: invalid number {value}')

    return json.loads(raw, object_pairs_hook=object_fields, parse_constant=invalid_constant)


def git(*args):
    return subprocess.check_output(['git', *args])


def stamp(value):
    require(isinstance(value, str) and value.endswith('Z'), value, 'expected a UTC timestamp')
    return datetime.fromisoformat(value[:-1] + '+00:00')


def natural(x):
    return type(x) is int and x >= 0


def editorial(doc):
    """Compare everything in chains.json except the fields computed by rank.py."""
    return json.dumps({
        **{k: v for k, v in doc.items() if k not in ('chains', 'market_cap')},
        'market_cap': {k: v for k, v in doc.get('market_cap', {}).items()
                       if k not in ('source', 'url', 'queried_at_utc')},
        'chains': [{k: v for k, v in c.items() if k != 'mcap_rank'} for c in doc['chains']],
    }, sort_keys=True)


def check_market(market, old, chains):
    rows = market['coins']
    require(market['top'] == len(rows) == rank.TOP_N, MARKET, 'wrong size of the CoinGecko snapshot')
    require(all(type(c['rank']) is int for c in rows) and
            [c['rank'] for c in rows] == list(range(1, rank.TOP_N + 1)), MARKET, 'ranks are missing, duplicated or out of order')
    require(len({c['id'] for c in rows}) == len(rows) and
            all(isinstance(c[k], str) and c[k] for c in rows for k in ('id', 'symbol', 'name')),
            MARKET, 'invalid or duplicate coin identity')
    require(market['url'] == rank.URL.format(n=rank.TOP_N), MARKET, 'wrong CoinGecko query')
    require(stamp(market['queried_at_utc']) >= stamp(old['queried_at_utc']), MARKET, 'snapshot time went back')
    for k in ('source', 'url', 'queried_at_utc'):
        require(chains['market_cap'][k] == market[k], CHAINS, f'market_cap.{k} disagrees with the snapshot')
    require(all(c.get('mcap_rank') is None or type(c['mcap_rank']) is int for c in chains['chains']) and
            not rank.rank_drift(market, chains), CHAINS, 'ranks disagree with the snapshot')
    pending = market.get('pending', [])
    ids = {row['id'] for row in rows}
    queried = stamp(market['queried_at_utc']).date()
    require(len({c['id'] for c in pending}) == len(pending) and
            all(c['id'] in ids and date.fromisoformat(c['since']) <= queried for c in pending),
            MARKET, 'invalid pending coin or first-seen date')


def check_block(where, reading, probe, previous, started):
    source = probe['url'] if probe else None
    require(reading['source'] == source, where, f'wrong source: expected {source!r}, got {reading["source"]!r}')
    require(type(reading['ok']) is bool, where, 'invalid ok flag')
    if probe:
        queried = stamp(reading['queried_at_utc'])
        require(queried >= started, where, 'reading predates its patrol')
    if not reading['ok']:
        require(isinstance(reading['error'], str) or
                (isinstance(reading['error'], dict) and
                 all(isinstance(reading['error'].get(lang), str) for lang in ('en', 'zh'))), where, 'failed reading has no error text')
        return
    require(probe is not None, where, 'successful block without a configured probe')
    height, age, seen = reading['height'], reading['age_minutes'], reading['heights_seen']
    require(natural(height) and bool(seen) and all(natural(h) for h in seen) and
            height == max(seen) and natural(reading['reads']) and reading['reads'] >= len(seen),
            where, 'height does not match the observed samples')
    elapsed = max(0.0, (queried - stamp(reading['time_utc'])).total_seconds() / 60)
    require(type(age) in (int, float) and math.isfinite(age) and abs(elapsed - age) <= 0.07,
            where, 'block age disagrees with timestamps')
    rose = reading.get('rose_from')
    if rose is not None:
        require(set(rose) == {'height', 'queried_at_utc'} and natural(rose['height']) and rose['height'] < height and
                started <= stamp(rose['queried_at_utc']) < queried, where, 'the earlier read does not show that the height rose')
    if previous.get('ok') and previous['source'] == source:
        require(height >= previous['height'], where, f'block height went back from {previous["height"]} to {height}')


def check_network(net, old, chains):
    entries = net['chains']
    require(net['license'] == DATA_LICENSE and net['rule'] == old['rule'], NET, 'license or patrol rule changed')
    require(set(entries) == {c['id'] for c in chains}, NET, 'chain IDs differ from the configured roster')
    started = stamp(net['checked_at_utc'])
    require(started >= stamp(old['checked_at_utc']), NET, 'full patrol time went back')
    date.fromisoformat(net['window_start'])
    for c in chains:
        cid = c['id']
        entry, was = entries[cid], old['chains'].get(cid, {})
        for slot, probe in (('block', c['network'].get('probe')), ('check', c['network'].get('check'))):
            if slot == 'block' or slot in entry:
                check_block(f'{NET}/{cid}/{slot}', entry[slot], probe, was.get(slot) or {}, started)
        require(entry['threshold_min'] == patrol.threshold_minutes(c), cid, 'wrong patrol threshold')
        require(entry['status'] == patrol.status(entry), cid, 'status disagrees with the readings')
        code = c.get('code') or {}
        if entry.get('code'):
            require(entry['code']['repo'] == code.get('repo'), cid, 'wrong primary code repository')
        for activity in entry.get('code_also', []):
            require(activity['repo'] in code.get('also', []), cid, 'wrong additional code repository')
        for activity in [entry.get('code') or {}, *entry.get('code_also', [])]:
            for key in ('commits_90d', 'bot_commits_90d'):
                if key in activity:
                    require(natural(activity[key]), cid, f'invalid {key}')


def check(base='HEAD'):
    changed = set(git('diff', '--name-only', '-z', base, '--').decode().split('\0')) - {''}
    outside = changed - set(READ + MADE)
    require(not outside, 'patrol', 'changed protected files: ' + ', '.join(sorted(outside)))

    def before(path):
        return decode(git('show', f'{base}:{path}'))

    def after(path):
        try:
            return decode(Path(path).read_bytes())
        except (OSError, ValueError) as error:
            raise ValueError(f'{path}: {error}') from error

    chains = after(CHAINS)
    require(editorial(chains) == editorial(before(CHAINS)), CHAINS, 'changed protected chain data (including the stage)')
    check_network(after(NET), before(NET), chains['chains'])
    check_market(after(MARKET), before(MARKET), chains)
    for path, fields in STATE_FIELDS.items():
        if path in changed:
            doc = after(path)
            for name, kind in fields.items():
                require(isinstance(doc.get(name), kind), path, f'invalid {name}')


if __name__ == '__main__':
    try:
        check()
    except (ValueError, TypeError, KeyError, AttributeError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(f'Patrol data check failed: {error}')
    print('Patrol data passed: scope, network readings and market-cap snapshot')
