#!/usr/bin/env python3
"""Every hour: does each chain that takes post-quantum signatures on mainnet (stage 4 and 5) still add blocks?

30 December 2026: Bittensor had stood still for over three hours before anyone here knew; the patrol reads each chain once a day.
A chain is called halted here when its newest block is over an hour old and over ten block times old. That is far past the page's own
limit, so an ordinary gap between two blocks does not wake anyone. This script only finds what changed since the page's last reading:
halt_watch.yml then has patrol.py read those chains again, which writes data/network.json, and rebuilds the site.

    python3 scripts/halt_watch.py --out changed.json      exit 1 when over a third of the chains could not be read
    python3 scripts/halt_watch.py --issues changed.json   one issue per halted chain: opened, and renamed when blocks are back
"""
import argparse
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import patrol

ROOT = Path(__file__).resolve().parent.parent
MIN_MINUTES, TIMES = 60, 10
UNREAD = 1 / 3
TITLE = 'No new blocks: '
BACK = 'Blocks again, page to check: '


def limit(chain):
    return max(MIN_MINUTES, TIMES * (chain['network'].get('block_interval_s') or 0) / 60)


def watched(chains):
    return [c for c in chains if c['stage'] >= 4 and c['network'].get('probe')]


def says_old(entry):
    """What the page says now: the newest block it has was already past the limit when it was read."""
    b = entry.get('block') or {}
    return bool(b.get('ok')) and patrol.old_block(b, entry['threshold_min'])


def read_all(chains, read=patrol.read_probe):
    def one(c):
        try:
            p = patrol.identified_probe(c['id'], c['network']['probe'])
            if p.get('height_only'):  # no block times there: wait ten block times for the count to rise. Two minutes missed one block in eight reads (Midstate)
                p = {**p, 'wait_s': max(p.get('wait_s') or 0, min(600, TIMES * (c['network'].get('block_interval_s') or 60)))}
            return read(p)
        except Exception as e:  # one dead endpoint is named, the others are still read
            return {'ok': False, 'error': str(e)[:160]}
    with ThreadPoolExecutor(8) as ex:
        return dict(zip([c['id'] for c in chains], ex.map(one, chains)))


def compare(chains, got, stored):
    """(halted now and the page does not say so, halted and the page says so, blocks are back, not read)"""
    new, still, back, unread = [], [], [], []
    for c in chains:
        b, entry = got[c['id']], stored.get(c['id']) or {}
        if not b.get('ok'):
            unread.append(c['id'])
        elif b['age_minutes'] > limit(c):
            (still if says_old(entry) else new).append(c['id'])
        elif says_old(entry) and b['age_minutes'] <= patrol.threshold_minutes(c):
            back.append(c['id'])
    return new, still, back, unread


def gh(*a):
    r = subprocess.run(['gh', *a], capture_output=True, text=True, encoding='utf-8')
    if r.returncode:
        sys.exit(f'gh {" ".join(a[:3])}: {r.stderr.strip()[:300]}')
    return r.stdout


def issues(doc, run, call=gh):
    """The open issues are the memory: a halted chain without one gets it. Once its chain adds blocks again the issue gets a new title and stays
    open: a person had written on the page that the chain stands still (Bittensor, 30 December 2026), and only a person can take that back."""
    rows = json.loads(call('issue', 'list', '--state', 'open', '--label', 'ops', '--limit', '100', '--json', 'number,title'))
    have = {i['title']: str(i['number']) for i in rows}
    for h in doc['halted']:
        if TITLE + h['name'] not in have:
            call('issue', 'create', '--title', TITLE + h['name'], '--label', 'ops', '--body',
                 f"The newest block at {h['source']} is #{h['height']} from {h['time_utc']}, {h['age_minutes']:.0f} minutes old when read ({h['queried_at_utc']}).\n\n"
                 'The chain page now says since when no new block was read. A person looks for the reason: the team\'s channels, a new release, another node. '
                 f'When blocks are back this issue says so in its title; whoever has put the page right closes it.\n\nRun: {run}')
    for name in doc['running']:
        if TITLE + name in have:
            call('issue', 'edit', have[TITLE + name], '--title', BACK + name)
            call('issue', 'comment', have[TITLE + name], '--body', f'New blocks again. Read the chain page: does any sentence still say it stands still? Put it right, then close this. Run: {run}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out')
    ap.add_argument('--issues')
    ap.add_argument('--run', default='')
    a = ap.parse_args()
    if a.issues:
        return issues(json.loads(Path(a.issues).read_text(encoding='utf-8')), a.run)
    chains = watched(json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains'])
    got = read_all(chains)
    new, still, back, unread = compare(chains, got, json.loads((ROOT / 'data/network.json').read_text(encoding='utf-8'))['chains'])
    name = {c['id']: c['name']['en'] if isinstance(c['name'], dict) else c['name'] for c in chains}
    print(f'{len(chains)} chains: {len(new)} newly halted {new}, {len(still)} still halted {still}, {len(back)} back {back}, {len(unread)} not read')
    for i in unread:
        print(f"  not read: {i}: {got[i]['error']}")
    if a.out:
        Path(a.out).write_text(json.dumps({
            'write': new + back,
            'halted': [{'name': name[i], **{k: got[i][k] for k in ('source', 'height', 'time_utc', 'age_minutes', 'queried_at_utc')}} for i in new + still],
            'running': [name[c['id']] for c in chains if got[c['id']].get('ok') and got[c['id']]['age_minutes'] <= patrol.threshold_minutes(c)],
        }, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    if len(unread) > UNREAD * len(chains):
        sys.exit(f'{len(unread)} of {len(chains)} chains could not be read: this hour says nothing about them')


if __name__ == '__main__':
    main()
