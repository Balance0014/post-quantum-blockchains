#!/usr/bin/env python3
"""Signature-size scatter: one point per parameter set, chains from data/chains.json.

Byte sizes live only in data/signature-sizes.json. A chain is attached to a point by matching
its sig_sets rows (scheme + params) to a size id. Standard-library only, Python 3.9+.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
import sys
if str(ROOT / 'scripts') not in sys.path:
    sys.path.insert(0, str(ROOT / 'scripts'))

# Roles that mean the parameter set is in use on mainnet today.
MAINNET_ROLES = frozenset({'default', 'selectable', 'validators', 'verify', 'legacy'})
PROPOSAL_ROLES = frozenset({'proposed', 'experimental'})
TESTNET_ROLES = frozenset({'testnet'})

# Signature rows that name more than one parameter set expand to one point each.
MULTI = (
    (re.compile(r'ML-DSA-44,\s*-65,\s*-87'), ('mldsa44', 'mldsa65', 'mldsa87')),
    (re.compile(r'SHA2-128s,\s*192s,\s*256s'), ('slh128s', 'slh192s', 'slh256s')),
    # SHAKE sets share the SHA2 encodings' byte sizes, so the 12 FIPS 205 sets are six points.
    (re.compile(r'SHA2-128s, SHA2-128f, SHA2-192s, SHA2-192f, SHA2-256s, SHA2-256f, SHAKE-128s, SHAKE-128f, SHAKE-192s, SHAKE-192f, SHAKE-256s, SHAKE-256f'),
     ('slh128s', 'slh128f', 'slh192s', 'slh192f', 'slh256s', 'slh256f')),
)

# (scheme regex or None, params regex) -> size id. First match wins; order is specific first.
RULES = (
    (r'^ML-DSA', r'ML-DSA-44', 'mldsa44'),
    (r'^ML-DSA', r'ML-DSA-65', 'mldsa65'),
    (r'^ML-DSA', r'ML-DSA-87', 'mldsa87'),
    (r'^FN-DSA', r'FN-DSA-512', 'fndsa512'),
    (r'^Falcon', r'Falcon-1024', 'falcon1024'),
    (r'^Falcon', r'Falcon-512 \(809', 'falcon512c'),
    (r'^Falcon', r'Falcon-512 \(896', 'falcon512n'),
    (r'^Falcon', r'Falcon-512', 'falcon512'),
    (r'ETHFALCON', r'Falcon-512', 'falcon512'),
    (r'S2morrow', r'Falcon-512', 'falcon512'),
    (r'^SLH-DSA', r'SHAKE-128s|SHA2-128s|SHA2-128s|128s', 'slh128s'),
    (r'^SLH-DSA', r'SHAKE-128f|SHA2-128f', 'slh128f'),
    (r'^SLH-DSA', r'SHAKE-192s|SHA2-192s', 'slh192s'),
    (r'^SLH-DSA', r'SHAKE-192f|SHA2-192f', 'slh192f'),
    (r'^SLH-DSA', r'SHAKE-256s|SHA2-256s', 'slh256s'),
    (r'^SLH-DSA', r'SHAKE-256f|SHA2-256f', 'slh256f'),
    (r'^SPHINCS\+', r'128f', 'sphincs128f'),
    (r'^Dilithium', r'Dilithium3', 'dilithium3'),
    (r'^Dilithium', r'Dilithium5', 'dilithium5'),
    (r'^UOV', r'OV-Ip', 'uovip'),
    (r'^UOV$', r'UOV-Is-pkc', 'uovc'),
    (r'^Rainbow$', r'Rainbow\(16,72,8,48\)', 'raq-rb-16-72-8-48'),
    (r'^Rainbow$', r'Rainbow\(256,104,8,64\)', 'raq-rb-256-104-8-64'),
    (r'^Rainbow$', r'Rainbow\(256,148,8,96\)', 'raq-rb-256-148-8-96'),
    (r'^Rainbow$', r'Rainbow\(16,32,32,32\)', 'raq-rb-16-32-32-32'),
    (r'^UOV$', r'UOV\(256,112,44\)', 'raq-uov-256-112-44'),
    (r'^UOV$', r'UOV\(256,184,72\)', 'raq-uov-256-184-72'),
    (r'^UOV$', r'UOV\(256,244,96\)', 'raq-uov-256-244-96'),
    (r'^Rainbow \+ UOV$', r'Rainbow\(256,148,8,96\) \+ UOV\(256,244,96\)', 'raq-mix-513'),
    (r'^WOTS\+', r'2144', 'wots-sha256-w16'),
    (r'^LM-OTS', r'2144', 'lmots-sha256-w4'),
    (r'^Raccoon-G', r'Raccoon-G-44', 'raccoon-g-44'),
)

# Rows that are not a single signature encoding, so they are not plotted.
SKIP_FAMILIES = frozenset({'notsig'})
SKIP_SCHEMES = frozenset({
    'Triton VM', 'FROST-GKR', 'zk-STARK', 'TreeKey', 'PQRingCTX', 'Bonsai',
    'leanSPHINCS', 'leanXMSS', 'SHRINCS', 'Winternitz',
})


def read(name):
    return json.loads((ROOT / 'data' / name).read_text(encoding='utf-8'))


def bucket(role):
    if role in MAINNET_ROLES:
        return 'mainnet'
    if role in TESTNET_ROLES:
        return 'testnet'
    if role in PROPOSAL_ROLES:
        return 'proposal'
    return 'proposal'


def size_ids_of(row):
    """Size ids this sig_sets row belongs to. Empty when the row is not plotted."""
    if row.get('family') in SKIP_FAMILIES or row.get('scheme') in SKIP_SCHEMES:
        return []
    params = row.get('params') or ''
    scheme = row.get('scheme') or ''
    for rx, ids in MULTI:
        if rx.search(params):
            return list(ids)
    # A hybrid row names the post-quantum components; each component is its own point.
    if scheme.startswith('Ed25519 +'):
        ids = []
        if 'ML-DSA-44' in params:
            ids.append('mldsa44')
        if 'ML-DSA-87' in params:
            ids.append('mldsa87')
        if 'SHAKE-256f' in params:
            ids.append('slh256f')
        if 'SHAKE-256s' in params:
            ids.append('slh256s')
        return ids
    # SHA2-128s without a family prefix still names SLH-DSA-SHA2-128s
    if scheme == 'SLH-DSA' and re.fullmatch(r'(SHA2-)?128s( \(7856 B\))?', params):
        return ['slh128s']
    for sch, par, sid in RULES:
        if sch and not re.search(sch, scheme):
            continue
        if re.search(par, params):
            return [sid]
    return []


def skip_reason(row):
    if row.get('family') in SKIP_FAMILIES:
        return 'not a signature scheme'
    if row.get('params') == 'parameter set not stated':
        return 'the project has not stated a parameter set'
    if row.get('scheme') in SKIP_SCHEMES:
        return 'no single published encoding size'
    if row.get('scheme') in ('XMSS', 'LMS') or (row.get('params') or '').startswith('h='):
        return 'parameter range, not one encoding'
    if row.get('scheme') == 'Dilithium' and '(5,4,5,275,96)' in (row.get('params') or ''):
        return 'pre-standard Dilithium round 2; sizes not in the round 3 table'
    if row.get('scheme') == 'SLH-DSA-SHA2-128s-bounded30':
        return 'bounded variant; not a FIPS 205 parameter set'
    if row.get('scheme') == 'SQIsign':
        return 'no size record for this candidate yet'
    if row.get('track') == 'custom' and (row.get('params') or '').startswith('BLAKE3'):
        return "hash-based with the project's own parameters"
    return 'no matching size record'


def listed_chains(chains):
    import listing
    return [c for c in chains if not listing.is_watch(c)]


def payload(chains=None, sizes=None, sources=None):
    """Scatter data for the designers page and the README chart."""
    chains = chains if chains is not None else read('chains.json')['chains']
    sizes = sizes if sizes is not None else read('signature-sizes.json')
    sources = sources if sources is not None else {s['id']: s for s in read('sources.json')['sources']}
    params = {p['id']: p for p in sizes['parameters']}
    listed = listed_chains(chains)
    points = {}
    skipped = []
    for c in listed:
        for row in c.get('sig_sets') or []:
            ids = size_ids_of(row)
            if not ids:
                skipped.append({'chain': c['id'], 'scheme': row.get('scheme'), 'params': row.get('params'),
                                'role': row.get('role'), 'why': skip_reason(row)})
                continue
            b = bucket(row.get('role'))
            for sid in ids:
                p = params.get(sid)
                if not p:
                    skipped.append({'chain': c['id'], 'scheme': row.get('scheme'), 'params': row.get('params'),
                                    'role': row.get('role'), 'why': f'missing size id {sid}'})
                    continue
                pt = points.setdefault(sid, {
                    'id': sid, 'name': p['name'], 'family': p['family'],
                    'pk': p['public_key_bytes'], 'sig': p['signature_bytes'],
                    'cat': p['nist_category'], 'kind': p.get('category_kind') or (
                        'target' if p['family'] == 'multivariate' and p['nist_category'] else
                        'nist' if p['nist_category'] else 'none'),
                    'note': p.get('status_note') or '', 'encoding': p.get('encoding') or '',
                    'src': sources[p['sources'][0]]['url'] if p.get('sources') else '',
                    'ref': bool(p.get('reference')),
                    'chains': {'mainnet': [], 'proposal': [], 'testnet': []},
                })
                bag = pt['chains'][b]
                if c['id'] not in bag:
                    bag.append(c['id'])
    # Classical and unused standard references stay on the chart with a chain count of 0.
    for p in sizes['parameters']:
        if p['id'] in points:
            continue
        if p.get('reference') or p['family'] == 'classical' or p.get('shown_in_published_chart'):
            points[p['id']] = {
                'id': p['id'], 'name': p['name'], 'family': p['family'],
                'pk': p['public_key_bytes'], 'sig': p['signature_bytes'],
                'cat': p['nist_category'], 'kind': p.get('category_kind') or (
                    'target' if p['family'] == 'multivariate' and p['nist_category'] else
                    'nist' if p['nist_category'] else 'none'),
                'note': p.get('status_note') or '', 'encoding': p.get('encoding') or '',
                'src': sources[p['sources'][0]]['url'] if p.get('sources') else '',
                'ref': True,
                'chains': {'mainnet': [], 'proposal': [], 'testnet': []},
            }
    out_pts = []
    for pt in points.values():
        for k in pt['chains']:
            pt['chains'][k] = sorted(pt['chains'][k])
        pt['n_all'] = len({i for bag in pt['chains'].values() for i in bag})
        pt['n_main'] = len(pt['chains']['mainnet'])
        out_pts.append(pt)
    out_pts.sort(key=lambda p: (p['pk'], p['sig'], p['name']))
    chain_mini = [{'id': c['id'], 'name': c['name'], 'zh_name': c.get('zh_name'),
                   'icon': (ROOT / 'scripts' / 'site' / 'icons' / f"{c['id']}.png").exists()}
                  for c in listed]
    return {
        'n': len(listed),
        'n_plotted': len({cid for pt in out_pts for bag in pt['chains'].values() for cid in bag}),
        'asof': sizes.get('snapshot_date'),
        'points': out_pts,
        'skipped': skipped,
        'chains': chain_mini,
    }


def unmapped_listed():
    """Listed-chain signature rows that neither map nor have a skip reason we accept."""
    data = payload()
    bad = [s for s in data['skipped'] if s['why'] == 'no matching size record']
    return bad
