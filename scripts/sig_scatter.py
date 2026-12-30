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
from sigline import early

# The signature families a chain has chosen (0.7.31): the family table, the "Signature family" filter and the list under the size chart
# all read families_of, so "not chosen yet" is one number everywhere. A chain has chosen what its sig_sets name: the project's own code,
# proposal or roadmap says so (a trial, an evaluation or "we will follow Bitcoin" has no row). 'notsig' is a proof in place of a signature.
FAMILIES = ('lattice', 'hash', 'multivariate', 'code', 'isogeny', 'mpcith', 'symmetric', 'notsig')
USE_ROLES = frozenset({'default', 'selectable', 'validators'})
ROLE_NEAR = ('testnet', 'dedicated_testnet', 'verify', 'proposed', 'scheduled', 'experimental')  # what is not in use, the nearest to use first


def current_sets(chain):
    """The chain's signature sets as every page, list, chart and image reads them (0.7.31, P217): what it uses now, checks, tests or proposes.
    A 'legacy' row (Raqcoin's keys from before its 2023 upgrade) is history: it stays in the data, the downloads, and the signature table and
    dated progress of the chain's own page."""
    rows = chain.get('sig_sets')
    return rows if rows is None else [r for r in rows if r['role'] != 'legacy']


def is_mldsa(row):
    """Whether a signature set counts as ML-DSA (0.7.39: one test for the designers page and the size chart, the same as /ml-dsa/'s): named
    ML-DSA, on the FIPS 204 track, and its source shows that it is FIPS 204. `conformance` in the data says why a set is not shown to be."""
    return bool(re.search(r'ml-dsa', row['scheme'], re.I)) and row.get('track') == 'std' and not row.get('conformance')


# 0.7.31 (P215): a signature in a tag or under a name. Its set when a set has a name people know (ML-DSA-65, Falcon-512), else the scheme; a proof,
# a project's own cut of a standard and a combination are said in words
SHORT = {'Triton VM': ('STARK proof', 'STARK 证明'), 'FROST-GKR': ('Hash-based proof', '哈希证明'), 'TreeKey': ('Winternitz', 'Winternitz'), 'S2morrow': ('Falcon-512', 'Falcon-512'),
         'ETHFALCON': ('Falcon-512 variant', 'Falcon-512 变体'), 'SLH-DSA (BLAKE2s)': ('SLH-DSA variant', 'SLH-DSA 变体'), 'SLH-DSA-SHA2-128s-bounded30': ('SLH-DSA variant', 'SLH-DSA 变体'),
         'ML-DSA (Dilithium2)': ('ML-DSA-44', 'ML-DSA-44'), 'Ed25519 + ML-DSA-44 + SLH-DSA': ('ML-DSA + SLH-DSA hybrid', 'ML-DSA + SLH-DSA 混合'), 'Ed25519 + ML-DSA-87 + SLH-DSA': ('ML-DSA + SLH-DSA hybrid', 'ML-DSA + SLH-DSA 混合')}


def short_names(rows):
    """The names of these signature sets, each once, in the data's order: [{'en', 'zh'}]. Two sets of one scheme (ML-DSA-44 and -65) are the scheme."""
    named = []
    for r in rows:
        if r['scheme'] in SHORT:
            en, zh = SHORT[r['scheme']]
            named.append((r['scheme'], en, zh))
            continue
        sets = set(re.findall(r'\b(?:ML-DSA|Falcon|FN-DSA)-\d+|\bDilithium\d', r.get('params') or ''))
        if re.search(r'ML-DSA-\d+, -\d', r.get('params') or ''):
            sets.add('more')
        n = sets.pop() if len(sets) == 1 else r['scheme']
        named.append((r['scheme'], n, n))
    out = []
    for scheme, en, zh in named:
        if scheme not in SHORT and len({e for s, e, _ in named if s == scheme}) > 1:
            en = zh = scheme
        if {'en': en, 'zh': zh} not in out:
            out.append({'en': en, 'zh': zh})
    return out


ROLE_ORDER = ('default', 'selectable', 'validators', 'testnet', 'dedicated_testnet', 'verify', 'experimental', 'proposed', 'scheduled')


def sig_tags(chain, planned=None):
    """The signature column of the tables (0.7.31, P215): at most two names, the furthest along first, each with how far it is (the role of its
    set), and how many more there are. A name is given once, where it is furthest. With no set on record, what the project says it plans
    (steps.json `planned`); with neither, no names: "none yet"."""
    rows, tags = current_sets(chain) or [], []
    for role in ROLE_ORDER:
        of = [r for r in rows if r['role'] == role]
        for part, word in (([r for r in of if not r.get('contracts_on')], early(chain, role)), ([r for r in of if r.get('contracts_on')], 'contracts')):  # 0.7.63: contracts on a testnet can check it, no account can sign with it (BNB Chain)
            for n in short_names(part):
                if n not in [t['n'] for t in tags]:
                    tags.append({'n': n, 'r': word})
    one = {t['n']['en'] for t in tags}
    tags = [t for t in tags if not (' + ' in t['n']['en'] and set(t['n']['en'].split(' + ')) <= one)]  # Rainbow, UOV and "Rainbow + UOV" are two names
    if not rows and planned:
        tags = [{'n': {'en': s, 'zh': s}, 'r': planned['status']} for s in planned['schemes']] or [{'n': None, 'r': planned['status']}]
    return {'t': tags[:2], 'm': max(0, len(tags) - 2)}


def families_of(chain):
    """The families a chain has chosen, in the table's order; [] when it has not chosen one. A design of the project's own ('own': Minima's key
    tree) is not a family: it stands beside the family it is built on, which counts (validate.py refuses it alone)."""
    got = {r['family'] for r in current_sets(chain) or []}
    return [f for f in FAMILIES if f in got]


def proof_only(chain):
    """Whether coins of the chain are protected by a proof in place of a signature (Neptune Cash, Parano1d): every set in use is 'notsig'. Such a
    chain's pages never say that it signs, or that a signature is its default (0.7.41)."""
    return families_of(chain) == ['notsig']


def family_roles(chain):
    """{family: role} for the families a chain at stage 3 or higher has chosen but not reached with: Aptos is at stage 4 with a hash-based
    signature, its lattice one is only proposed. The table's lists say so beside the name."""
    out = {}
    if chain['stage'] < 3:
        return out
    for f in families_of(chain):
        roles = {r['role'] for r in current_sets(chain) if r['family'] == f}
        if not roles & USE_ROLES and not (chain['stage'] == 3 and TESTNET_ROLES & roles):
            out[f] = next(r for r in ROLE_NEAR if r in roles)
    return out


def family_schemes(chains, most=3):
    """{family: [the scheme names most chains chose, 'more' when there are others]}: the small line under each family. Ties go to the scheme
    that more chains run on mainnet; a combination or a variant in brackets is not a name of its own."""
    seen = {}
    for c in chains:
        for r in current_sets(c) or []:
            if r['family'] in FAMILIES and ' + ' not in r['scheme'] and '(' not in r['scheme']:
                a = seen.setdefault(r['family'], {}).setdefault(r['scheme'], [set(), set()])
                a[0].add(c['id'])
                if r['role'] in USE_ROLES:
                    a[1].add(c['id'])
    out = {}
    for f, d in seen.items():
        names = sorted(d, key=lambda k: (-len(d[k][0]), -len(d[k][1]), k))
        out[f] = names[:most] + (['more'] if len(names) > most else [])
    return out


# USE_ROLES above are the ones in use on mainnet: holders or validators sign with the set. A chain whose contracts can only check such a
# signature (Stellar, Cosmos: 'verify') is not among them.
TESTNET_ROLES = frozenset({'testnet', 'dedicated_testnet'})

# Signature rows that name more than one parameter set expand to one point each.
MULTI = (
    (re.compile(r'ML-DSA-44,\s*-65,\s*-87'), ('mldsa44', 'mldsa65', 'mldsa87')),
    (re.compile(r'SHA2-128s,\s*192s,\s*256s'), ('slh128s', 'slh192s', 'slh256s')),
    (re.compile(r'SHAKE-192s,\s*256s'), ('slh192s', 'slh256s')),
    # SHAKE sets share the SHA2 encodings' byte sizes, so the 12 FIPS 205 sets are six points.
    (re.compile(r'SHA2-128s, SHA2-128f, SHA2-192s, SHA2-192f, SHA2-256s, SHA2-256f, SHAKE-128s, SHAKE-128f, SHAKE-192s, SHAKE-192f, SHAKE-256s, SHAKE-256f'),
     ('slh128s', 'slh128f', 'slh192s', 'slh192f', 'slh256s', 'slh256f')),
)

# (scheme regex or None, params regex) -> size id. First match wins; order is specific first.
RULES = (
    (r'^SLH-DSA-SHA2-128s-bounded30$', r'^h=30, d=5, k=8, a=16, w=256$', 'qbit-slh-bounded30'),
    (r'^Bonsai$', r'^n=20, k=18, a=10, d=3,', 'zcash-bonsai'),
    (r'^XMSS$', r'^XMSS-SHAKE256_5_256 ', 'pearl-xmss-5-256'),
    (r'^XMSS$', r'^n=32, w=16, (h=4-30, SHAKE-128|SHA2-256/SHAKE-256)$', 'qrl-xmss-h12'),  # QRL: the height sets the size, not the hash; the wallet default is 12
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
    (r'^Dilithium$', r'^\(4,3,6,4,325,80\)$', 'cellframe-dilithium-m1'),
    (r'^UOV', r'OV-Ip', 'uovip'),
    (r'^UOV$', r'UOV-Is-pkc', 'uovc'),
    (r'^Rainbow$', r'Rainbow\(16,72,8,48\)', 'raq-rb-16-72-8-48'),
    (r'^Rainbow$', r'Rainbow\(256,104,8,64\)', 'raq-rb-256-104-8-64'),
    (r'^Rainbow$', r'Rainbow\(256,148,8,96\)', 'raq-rb-256-148-8-96'),
    (r'^Rainbow$', r'Rainbow\(16,32,32,32\)', 'raq-rb-16-32-32-32'),
    (r'^UOV$', r'UOV\(q=256, v=112, o=44\)', 'raq-uov-256-112-44'),
    (r'^UOV$', r'UOV\(q=256, v=184, o=72\)', 'raq-uov-256-184-72'),
    (r'^UOV$', r'UOV\(q=256, v=244, o=96\)', 'raq-uov-256-244-96'),
    (r'^Rainbow \+ UOV$', r'Rainbow\(256,148,8,96\) \+ UOV\(q=256, v=244, o=96\)', 'raq-mix-513'),
    (r'^WOTS\+', r'2144', 'wots-sha256-w16'),
    (r'^LM-OTS', r'2144', 'lmots-sha256-w4'),
    (r'^Raccoon-G', r'Raccoon-G-44', 'raccoon-g-44'),
)

# Rows that are not a single signature encoding, so they are not plotted.
SKIP_FAMILIES = frozenset({'notsig'})
SKIP_SCHEMES = frozenset({
    'Triton VM', 'FROST-GKR', 'zk-STARK', 'TreeKey', 'PQRingCTX',
    'leanSPHINCS', 'leanXMSS', 'SHRINCS', 'Winternitz',
})


def read(name):
    return json.loads((ROOT / 'data' / name).read_text(encoding='utf-8'))


def bucket(role):
    if role in USE_ROLES:
        return 'mainnet'
    if role == 'verify':
        return 'verify'
    if role in TESTNET_ROLES:
        return 'testnet'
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


# the parameter sets whose words no rule below turns into Chinese
PARAMS_ZH = {'parameter set not stated': '未写明参数集', 'as defined in EIP-8141': '按 EIP-8141 的定义', 'BLAKE3, w=16 bits, 18 chains, 576 B': 'BLAKE3、w=16 位、18 条哈希链、576 B',
             'BLAKE3, tree height 10 by default, 20 at most': 'BLAKE3、树高默认 10、最多 20', 'SHA-256, n=32, w=16, height 20 (65 B, 2820 B)': 'SHA-256、n=32、w=16、树高 20（65 B、2820 B）'}


def params_zh(p):
    """A parameter set as a Chinese page writes it: the exact technical name as it is, the few English words around it in Chinese.
    One home for it: the signature table, its share image and the ML-DSA page read this."""
    if p in PARAMS_ZH:
        return PARAMS_ZH[p]
    z = re.sub(r'\bheight (\d+)', r'树高 \1', re.sub(r'(\S+) signatures\b', r'\1 次签名', p).replace('padded', '填充格式'))
    return p if z == p else z.replace(', ', '、').replace(' (', '（').replace(')', '）')


def skip_reason(row):
    if row.get('conformance'):
        return 'not shown to be FIPS 204'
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
    if row.get('scheme') == 'SQIsign':
        return 'no size record for this candidate yet'
    if row.get('track') == 'custom' and (row.get('params') or '').startswith('BLAKE3'):
        return "hash-based with the project's own parameters"
    return 'no matching size record'


# why a chain is not in the chart, as the list under it groups them (each chain once, by its first row that counts)
OUT_GROUPS = ('proof', 'varies', 'unstated', 'apart', 'none')
OUT_OF = {'not shown to be FIPS 204': 'apart', 'not a signature scheme': 'proof', 'the project has not stated a parameter set': 'unstated'}


def chart_groups(listed, points, rank=None):
    """{'main'|'all': {n, drawn, out: [[reason, [chain ids]], ...]}}: the chains of each button of the chart, in the chart or named under it by
    reason, so drawn + those named is always the whole group. 'main': chains whose holders or validators sign with a post-quantum scheme on
    mainnet; 'none' is a chain that has not chosen a scheme (families_of), the same chains as the family table's last row."""
    rank = rank or {}
    in_chart = {'main': {i for p in points for i in p['chains']['mainnet']}, 'all': {i for p in points for bag in p['chains'].values() for i in bag}}
    out = {}
    for mode in ('main', 'all'):
        rows_of = {c['id']: [r for r in current_sets(c) or [] if mode == 'all' or r['role'] in USE_ROLES] for c in listed}
        group = [c for c in listed if mode == 'all' or rows_of[c['id']]]
        by = {k: [] for k in OUT_GROUPS}
        for c in sorted(group, key=lambda c: (rank.get(c['id']) or 9999, c['name'])):
            if c['id'] not in in_chart[mode]:
                by[OUT_OF.get(skip_reason(rows_of[c['id']][0]), 'varies') if families_of(c) else 'none'].append(c['id'])
        out[mode] = {'n': len(group), 'drawn': len(in_chart[mode]), 'out': [[k, by[k]] for k in OUT_GROUPS if by[k]]}
    return out


def listed_chains(chains):
    import listing
    return [c for c in chains if not listing.is_watch(c)]


def payload(chains=None, sizes=None, sources=None, rank=None):
    """Scatter data for the designers page and the README chart."""
    chains = chains if chains is not None else read('chains.json')['chains']
    sizes = sizes if sizes is not None else read('signature-sizes.json')
    sources = sources if sources is not None else {s['id']: s for s in read('sources.json')['sources']}
    params = {p['id']: p for p in sizes['parameters']}
    listed = listed_chains(chains)
    points = {}
    skipped = []
    for c in listed:
        for row in current_sets(c) or []:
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
                    'ref': bool(p.get('reference')), 'own': bool(p.get('own_parameters')),
                    'chains': {'mainnet': [], 'verify': [], 'proposal': [], 'testnet': []},
                })
                # 0.7.39: a set not shown to be FIPS 204 has the size, not the standard: named apart on the point's card, never in its number
                bag = pt.setdefault('apart', {k: [] for k in pt['chains']})[b] if row.get('conformance') else pt['chains'][b]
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
                'ref': True, 'own': False,
                'chains': {'mainnet': [], 'verify': [], 'proposal': [], 'testnet': []},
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
        'groups': chart_groups(listed, out_pts, rank),
        'unused': [f for f in FAMILIES if not any(f in families_of(c) for c in listed)],
        'skipped': skipped,
        'chains': chain_mini,
    }


def unmapped_listed():
    """Listed-chain signature rows that neither map nor have a skip reason we accept."""
    data = payload()
    bad = [s for s in data['skipped'] if s['why'] == 'no matching size record']
    return bad
