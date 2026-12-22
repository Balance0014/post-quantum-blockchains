#!/usr/bin/env python3
"""Add Grok's daily community counts to data/attention/x_community.json.

    python3 scripts/import_x_counts.py <grok.json> <queries.tsv> [--data PATH]

grok.json: {"chain_counts": {"run_at", "source", "chains": {id: {"all": [{date, count}], "quantum": [...]}}, "failed": {id: reason}}}
queries.tsv: id, name, ticker, mcap_rank, all_query, quantum_query (a header line is skipped).
New dates are added; a date already on file is never overwritten (a different count prints a warning and the old one stays). Ids that are not
on the site are ignored. The queries and the source are stored."""
import argparse
import csv
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATE = re.compile(r'\d{4}-\d{2}-\d{2}')


def merge(days, new, cid, kind, warn):
    have = {x['date']: x['count'] for x in days}
    added = 0
    for x in new or []:
        d, n = x.get('date'), x.get('count')
        if not (isinstance(d, str) and DATE.fullmatch(d) and type(n) is int and n >= 0):
            warn(f'{cid} {kind}: skipped {x!r}')
            continue
        if d in have:
            if have[d] != n:
                warn(f'{cid} {kind} {d}: file has {have[d]}, Grok says {n}; kept {have[d]}')
            continue
        have[d] = n
        added += 1
    return [{'date': d, 'count': have[d]} for d in sorted(have)], added


def run(grok, tsv, data, site_ids, out=sys.stdout):
    warns = []
    warn = lambda m: (warns.append(m), print('warning: ' + m, file=sys.stderr))
    cc = json.loads(Path(grok).read_text(encoding='utf-8'))['chain_counts']
    queries = {}
    with open(tsv, encoding='utf-8', newline='') as f:
        for row in csv.reader(f, delimiter='\t'):
            if len(row) >= 6 and row[0] != 'id':
                queries[row[0]] = (row[4], row[5])
            elif len(row) == 5 and row[0] != 'id':  # the older sheet without the rank column
                queries[row[0]] = (row[3], row[4])
    p = Path(data)
    doc = json.loads(p.read_text(encoding='utf-8')) if p.exists() else {'about': '', 'chains': {}}
    updated = days_added = 0
    for cid, v in (cc.get('chains') or {}).items():
        if cid not in site_ids:
            continue
        c = doc['chains'].setdefault(cid, {'query': '', 'quantum_query': '', 'days': [], 'quantum_days': []})
        c['days'], a = merge(c.get('days', []), v.get('all'), cid, 'all', warn)
        c['quantum_days'], b = merge(c.get('quantum_days', []), v.get('quantum'), cid, 'quantum', warn)
        if cid in queries:
            c['query'], c['quantum_query'] = queries[cid]
        updated += 1
        days_added += a + b
    doc['source'] = cc.get('source') or doc.get('source')
    doc['run_at'] = cc.get('run_at') or doc.get('run_at')
    p.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    failed = cc.get('failed') or {}
    print(f'chains updated: {updated}; days added: {days_added}; failed: {len(failed)}' + (' (' + ', '.join(f'{k}: {v}' for k, v in failed.items()) + ')' if failed else ''), file=out)
    return {'updated': updated, 'added': days_added, 'failed': len(failed), 'warnings': warns}


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('grok'); ap.add_argument('tsv'); ap.add_argument('--data', default=str(ROOT / 'data/attention/x_community.json'))
    a = ap.parse_args()
    ids = {c['id'] for c in json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']}
    run(a.grok, a.tsv, a.data, ids)
