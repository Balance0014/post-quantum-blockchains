#!/usr/bin/env python3
"""How many signatures one payment carries, on mainnet by default, as an option and on a testnet (0.7.52). Read from `signed_by` of each row of
data/chains.json sig_sets and nowhere else: {"kind", "with": [every signature that must verify], "source"}. A chain whose mainnet still signs with a
classical signature by default says so. The chain page, the comparison, the home filter, the CSV file and the API all take their words from here.
`python3 -B scripts/signed_by.py` prints every chain."""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
KINDS = ('one', 'classical_pq', 'pq_pq', 'classical_pq_pq', 'unknown')  # what the data may say; a new one gets its words, its filter option and its numbers below
CLASSICAL = re.compile(r'^(?:ECDSA|EdDSA|Ed25519|Ed448|sr25519|Schnorr|RedDSA|BLS|RSA|secp256\w+|P-256)\b', re.I)
COUNT = {'one': (0, 1), 'classical_pq': (1, 1), 'pq_pq': (0, 2), 'classical_pq_pq': (1, 2)}  # classical and post-quantum signatures of each kind
MATH = {True: ('数学基础相同', 'same math'), False: ('数学基础不同', 'different math')}  # two post-quantum signatures: said beside the kind, as kind:same or kind:different
ROLE = {'default': 'default', 'selectable': 'selectable', 'testnet': 'testnet', 'dedicated_testnet': 'testnet'}  # the roles a holder can sign with
NEED = (*ROLE, 'legacy')  # the rows that must have the field; validators, verify, scheduled, experimental and proposed rows have none
plain = lambda k: k.split(':')[0]  # the kind as the data names it
LABEL = ('一笔转账要几种签名', 'Signatures per payment')
WORDS = {'one': ('一种抗量子签名', '1 post-quantum signature'), 'classical_pq': ('传统和抗量子两种都要', 'classical + post-quantum'),
         'pq_pq': ('两种抗量子都要', '2 post-quantum signatures'), 'classical_pq_pq': ('传统的和两种抗量子的都要', 'classical + 2 post-quantum'),
         'proof': ('不用签名，用证明', 'a proof, no signature'), 'classical': ('只用传统签名', 'classical only'),
         'unknown': ('没查到', 'not confirmed'), 'none': ('还没有能用的签名', 'nothing to sign with yet')}
WHERE = {'default': ('默认', 'default'), 'mainnet': ('主网', 'mainnet'), 'selectable': ('可选', 'optional'), 'testnet': ('测试网', 'testnet')}
# the options of the home filter and the kinds each holds; a chain is in every one it fits
FILTER = {'one': ('one',), 'both': ('classical_pq', 'classical_pq_pq'), 'pqs': ('pq_pq', 'classical_pq_pq'), 'proof': ('proof',), 'classical': ('classical',), 'unknown': ('unknown', 'none')}


def kinds(r):
    """The kinds of one row: its own, and a single signature beside it where the holder may change the rule (optional)."""
    s = r.get('signed_by') or {'kind': 'unknown'}
    if r.get('family') == 'notsig':
        return ['proof']
    k = s['kind'] + ({True: ':same', False: ':different'}[s['same_math']] if type(s.get('same_math')) is bool else '')
    return [k] + ([('classical_pq' if s['kind'] == 'one' else 'one')] if s.get('optional') else [])


def combo(r):
    """The older field of a row that combines schemes ("and": every part must verify), kept for its readers. Worked out here, written by scripts/export.py."""
    return 'and' if ' + ' in r['scheme'] and len((r.get('signed_by') or {}).get('with') or []) > 1 else None


def with_combo(doc):
    """data/chains.json with that field on the rows that have it and on no other."""
    for c in doc['chains']:
        for r in c.get('sig_sets') or []:
            k = combo(r)
            if k:
                r['combo'] = k
            else:
                r.pop('combo', None)
    return doc


def groups(c, classic):
    """[[where, [kinds]]] in the order a reader asks. classic: mainnet's default is a classical signature (data/holders.json)."""
    by = {}
    for r in c.get('sig_sets') or []:
        if r['role'] in ROLE and r.get('signed_by') is not None:  # null: a test row that is no payment (a contract's check, validators' keys)
            by.setdefault(ROLE[r['role']], []).extend(kinds(r))
    out = [[k, list(dict.fromkeys(by[k]))] for k in ('default', 'selectable', 'testnet') if k in by]
    if classic and 'default' not in by:
        out.insert(0, ['default' if 'selectable' in by else 'mainnet', ['classical']])
    return out or [['', ['none']]]


def options(gs):
    """The filter options a chain is in. "Classical only" is the chain whose mainnet offers nothing else."""
    on = {plain(k) for w, ks in gs for k in ks if k != 'classical' or w == 'mainnet'}
    return [f for f, ks in FILTER.items() if on & set(ks)]


def say(gs, lang):
    """默认：一种抗量子签名；可选：传统和抗量子两种都要. One word for all where every place has the same."""
    i = 0 if lang == 'zh' else 1
    live = {k for w, ks in gs if w in ('default', 'selectable') for k in ks} - {'classical'}
    if live:  # 0.7.53: a testnet that signs in no other way than mainnet already does adds nothing here (Aptos); the table and the CSV keep it
        gs = [[w, ks] for w, ks in gs if w != 'testnet' or not set(ks) <= live]
    word = lambda k: WORDS[plain(k)][i] + (('（%s）', ' (%s)')[i] % MATH[k.endswith(':same')][i] if ':' in k else '')
    one = lambda ks: ('、', ' or ')[i].join(map(word, ks)).replace('1 post-quantum signature or 2 post', '1 or 2 post')
    if [w for w, _ in gs] == ['mainnet']:
        t = ('主网只用传统签名', 'classical only on mainnet')[i]
    elif len({tuple(ks) for _, ks in gs}) == 1:
        t = (f"{WHERE['testnet'][i]}{('：', ': ')[i]}" if [w for w, _ in gs] == ['testnet'] else '') + one(gs[0][1])  # no mainnet yet: said
    else:  # places that say the same stand together: "optional and testnet: ..."
        by = {}
        for w, ks in gs:
            by.setdefault(tuple(ks), []).append(WHERE[w][i])
        t = ('；', '; ')[i].join(f"{('和', ' and ')[i].join(ws)}{('：', ': ')[i]}{one(ks)}" for ks, ws in by.items())
    return t if lang == 'zh' else t[:1].upper() + t[1:]


def maths(gs):
    """['same'], ['different'], both or none: what stands beside two post-quantum signatures of a chain, for the filter's explanation."""
    return sorted({k.split(':')[1] for _, ks in gs for k in ks if ':' in k})


def bare(gs):
    """For the CSV file and the API: the kinds alone (same_math stands on the signature set itself)."""
    return [[w, list(dict.fromkeys(map(plain, ks)))] for w, ks in gs]


def csv_of(gs):
    return '; '.join((f'{w}: ' if w else '') + ', '.join(ks) for w, ks in bare(gs))


NEEDS = {'every': ('每笔必须', 'Required for every payment'), 'wallet': ('钱包默认', 'Wallet default'), 'choice': ('可以选', 'Optional')}
LISTS = {'both': ('classical_pq', 'classical_pq_pq'), 'pqs': ('pq_pq', 'classical_pq_pq')}  # the two lists of chains where more than one signature must verify


def needs(c):
    """{list: {'h': every | wallet | choice, 'on': {en, zh} where one lane alone has the rule, 'c': 1 where a classical signature is needed as well}}, from
    pair_rule of the chain. The word goes with the combination, not with the chain: QuantumCoin asks for a classical signature every time and for two
    post-quantum ones only where the holder chose so (0.7.56)."""
    ks = {(r.get('signed_by') or {}).get('kind') for r in c.get('sig_sets') or [] if r['role'] in ROLE}
    return {x['list']: {'h': x['how'], **({'on': x['on']} if x.get('on') else {}), **({'c': 1} if x['list'] == 'pqs' and 'pq_pq' not in ks else {})}
            for x in c.get('pair_rule') or []}


def rule_errors(c, classic):
    """What is wrong with pair_rule: every chain on one of the two lists says how binding the pair is, with the line of code, and no other chain does."""
    rs, out = c.get('pair_rule') or [], []
    want, got = [f for f in options(groups(c, classic)) if f in LISTS], [x.get('list') for x in rs]
    if sorted(want) != sorted(map(str, got)):
        out.append(f"{c['id']}: pair_rule is for the lists {want}, it has {got}")
    for x in rs:
        if set(x) - {'list', 'how', 'on', 'source'} or x.get('how') not in NEEDS or not re.match(r'https://\S+$', str(x.get('source') or '')):
            out.append(f"{c['id']}: pair_rule has list, how ({', '.join(NEEDS)}), source, and on where one lane alone has the rule: {x}")
        if 'on' in x and not (x['on'].get('en') and x['on'].get('zh')):
            out.append(f"{c['id']}: pair_rule on needs en and zh")
    return out


def errors(r, w):
    """What is wrong with the field on one row of sig_sets."""
    s, out = r.get('signed_by'), []
    if s is None and 'signed_by' in r:  # said outright, and only of a test row whose note tells what it is for
        return [] if ROLE.get(r['role']) == 'testnet' and r.get('note') else [f'{w}: signed_by null is for a test row that is no payment, with a note']
    if s is None:
        return [f'{w}: signed_by is missing (how many signatures one payment needs)'] if r['role'] in NEED else []
    if r['role'] not in NEED:
        return [f"{w}: signed_by stands on a {r['role']} row, which no holder signs with"]
    if set(s) - {'kind', 'with', 'source', 'same_math', 'optional', 'optional_with', 'looked'} or s.get('kind') not in KINDS:
        return [f'{w}: signed_by has an unknown kind or key']
    k, names = s['kind'], s.get('with') or []
    if k == 'unknown':
        looked = s.get('looked') or {}
        return [] if looked.get('en') and looked.get('zh') else [f'{w}: signed_by unknown says where we looked (looked: en, zh)']
    if not str(s.get('source') or '').startswith('https://'):
        out.append(f'{w}: signed_by needs the line that checks the signatures (source)')
    old = sum(bool(CLASSICAL.search(n)) for n in names)
    if (old, len(names) - old) != COUNT[k]:
        out.append(f'{w}: signed_by is {k}, but `with` names {old} classical and {len(names) - old} post-quantum: {names}')
    if (type(s.get('same_math')) is bool) != (k in ('pq_pq', 'classical_pq_pq')):
        out.append(f'{w}: same_math (true or false) goes with two post-quantum signatures, and with nothing else')
    if s.get('optional') not in (None, True) or s.get('looked'):
        out.append(f'{w}: optional is true or absent; looked goes with unknown')
    # 0.7.56: a second key may be of the same kind (Iceroot: two ML-DSA-65 keys), so the other way to sign is named, not guessed
    alt = s.get('optional_with') or []
    if bool(alt) != bool(s.get('optional') and k == 'one') or alt and sum(bool(CLASSICAL.search(n)) for n in alt) != 1 or alt and len(alt) != 2:
        out.append(f'{w}: optional on a single signature names the pair the holder may ask for (optional_with: one classical, one post-quantum)')
    if ' + ' in r['scheme'] and k == 'one':
        out.append(f"{w}: {r['scheme']} is one signature by signed_by")
    return out


if __name__ == '__main__':
    H = json.loads((ROOT / 'data/holders.json').read_text(encoding='utf-8'))
    for c in json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']:
        g = groups(c, bool((H.get(c['id']) or {}).get('classic')))
        print(c['id'], c['stage'], say(g, 'zh'), say(g, 'en'), ','.join(options(g)), sep='\t')
    sys.exit(0)
