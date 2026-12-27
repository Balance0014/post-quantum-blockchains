#!/usr/bin/env python3
"""What a chain signs with, one line per role, put together from its signature table (data/chains.json sig_sets) and the names of the
classical signatures its mainnet uses (data/holders.json classic, or signs until a chain has it). Nobody writes this sentence by hand:
every scheme mainnet accepts is in it, with its role (default, opt-in, old, validators only). errors() lists the chains whose
sentence leaves one out, or speaks of "every", "each" or "all" payments. `python3 -B scripts/sigline.py` prints all of them.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FULL = re.compile(r'^(?:(?:ML-DSA|Falcon|FN-DSA)-\d+|SLH-DSA(?:-\w+)*-\d+\w*|Dilithium\d)')
PQ = re.compile(r'ML-DSA|Dilithium|Falcon|FN-DSA|SLH-DSA|SPHINCS|XMSS|WOTS|Winternitz|Rainbow|UOV|SQIsign|LM-OTS|LMS|SHRIN|Raccoon|HAWK|MAYO', re.I)
CLASSICAL = re.compile(r'ECDSA|EdDSA|Ed25519|sr25519|secp256\w+|Schnorr|RedDSA|BLS|RSA|P-256')
ABSOLUTE = {'zh': re.compile(r'每笔|所有转账|只能|都用'), 'en': re.compile(r'\b(?:every|each|all|only)\b', re.I)}


def name(r):
    """One signature set by the name a reader can look up: ML-DSA-44, Rainbow(16,72,8,48), Rainbow + UOV."""
    s, p = r['scheme'].replace(' (BLAKE2s)', ''), r.get('params') or ''
    if ' + ' in s:
        return s
    m = FULL.match(p)
    if m and m[0].split('-')[0] == s.split('-')[0]:
        return m[0]
    return p if re.fullmatch(re.escape(s) + r'\([^)]*\)', p) else s


def join(xs, lang):
    if lang == 'zh':
        return '、'.join(xs[:-1]) + ' 和 ' + xs[-1] if len(xs) > 1 else xs[0]
    return ', '.join(xs[:-1]) + ' and ' + xs[-1] if len(xs) > 1 else xs[0]


def level(rs, lang):
    """The strength levels the sets state ("1 级", "levels 3 and 5"), or nothing while one of them has none on record."""
    ns = sorted({str(r['level']) for r in rs if r.get('level') is not None})
    if not ns or any(r.get('level') is None for r in rs):
        return ''
    return '、'.join(ns) + ' 级' if lang == 'zh' else ('level ' if len(ns) == 1 else 'levels ') + join(ns, 'en')


def names(rows, lang, default=()):
    """The sets of one role: a scheme with more than two sets is named once, with its levels or else their number; further sets of the default's own
    scheme that a reader cannot tell from it by name are "other parameter sets". The default's very set in a second place is not a second one."""
    by, out, same, zh = {}, [], {(r['scheme'], r.get('params')) for r in default}, lang == 'zh'
    for r in rows:
        if (r['scheme'], r.get('params')) not in same:
            by.setdefault(r['scheme'], {}).setdefault(name(r) if FULL.match(r.get('params') or '') else r.get('params'), r)
    known = {name(r) for r in default}
    for s, sets in by.items():
        rs = list(sets.values())
        ns, lv = [name(r) for r in rs], level(rs, lang)
        if ' + ' in s:
            n = s.count(' + ') + 1  # signatures checked together
            cn = '两' if n == 2 else n
            out.append(f"{s} {cn}个一起签" if zh and n == 2 else f"{s} {cn} 个一起签" if zh else f"{s} {'as a pair' if n == 2 else 'together'}")
        elif lv and not any(FULL.match(r.get('params') or '') for r in rs):
            par = re.search(r'\([^)]*\)', ns[0]) if len(rs) == 1 else None
            par = par[0] if par else ''  # "Rainbow（3、5 级）": its own 、 kept apart from the one between schemes
            out.append((f"{s} {lv}{par.replace('(', '（').replace(')', '）')}" if len(rs) == 1 else f'{s}（{lv}）') if zh else f"{s} {lv}{' ' + par if par else ''}")
        elif any(s == r['scheme'] for r in default) and (s in known or any('(' in n for n in ns)):
            out.append(f'{s} 的另外 {len(ns)} 组参数' if zh else f"{len(ns)} other {s} parameter set{'' if len(ns) == 1 else 's'}")
        elif len(ns) > 2:
            out.append(f'{s}（{lv or str(len(ns)) + " 组参数"}）' if zh else f'{s} ({lv or str(len(ns)) + " parameter sets"})')
        else:
            out += [n + ((f'（{level([r], lang)}）' if zh else f' ({level([r], lang)})') if lv else '') for n, r in zip(ns, rs)]
    return list(dict.fromkeys(out))


def classic(h, lang):
    """(the default, what else is accepted) of the classical signatures on mainnet, from the chain's own field `classic` and nowhere else.
    null: looked at, and there is none. The field missing: unfilled(), which says so on the page and turns the check red (0.7.45: it used to be
    guessed from the first words of the free sentence `signs`, which gave Q-BitX a post-quantum default)."""
    c = h.get('classic')
    return ((c['default'] or {}).get(lang, ''), (c.get('also') or {}).get(lang, '')) if c else ('', '')


def unfilled(c, h):
    """No signature of the table is the default, and the field for the classical one is missing."""
    return not rows(c, 'default') and 'classic' not in h


def rows(c, *roles):
    return [r for r in c.get('sig_sets') or [] if r['role'] in roles]


LABEL = {'default': ('默认', 'Default'), 'also': ('也接受', 'Also accepted'), 'selectable': ('可选', 'Optional'), 'validators': ('验证者', 'Validators'),
         'legacy': ('旧密钥', 'Old keys'), 'classic': ('主网', 'Mainnet'), 'said': ('项目称', 'The project says'), 'verify': ('合约能验证', 'Contracts can check'), 'peers': ('仅验证', 'Checks'), 'testnet': ('测试网', 'Testnet'),
         'experimental': ('实验代码', 'Experimental code'), 'proposed': ('提案', 'Proposed')}


def checks(c):
    """What mainnet's check of these signatures is for, by the note of its rows: 'verify' (contracts call it) or 'peers' (Cosmos Hub reads other
    chains' signed headers with it); None when the notes say neither, which errors() reports."""
    t = ' '.join((r.get('note') or {}).get('en', '') for r in rows(c, 'verify')).lower()
    return 'verify' if 'contract' in t else 'peers' if 'other chains' in t else None


def made_before(c, r, lang):
    """How a holder tells an old key: made before the day the default of today took over ("made before the 1 February 2023 upgrade"). Only where
    the table dates today's default and the old set was in use earlier; without that day nothing is said (0.7.46)."""
    d = next((x.get('since_date') for x in rows(c, 'default')), None)
    first = r.get('since_date') or next(iter(re.findall(r'\d{4}-\d{2}-\d{2}', (r.get('since') or {}).get('en', ''))), '')
    if not d or not first or first >= d:
        return ''
    y, m, day = (int(x) for x in d.split('-'))
    return f'{d} 升级前生成的' if lang == 'zh' else f"made before the upgrade of {day} {('January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December')[m - 1]} {y}"


def items(c, h, lang):
    """[(label, text)]: one line per role, in the order a reader asks. c: the chain's record (stage, kind, sig_sets), h: its entry of data/holders.json."""
    zh, J = lang == 'zh', lambda rs, d=(): join(names(rs, lang, d), lang)
    dft, sel, val, old = (rows(c, k) for k in ('default', 'selectable', 'validators', 'legacy'))
    out, a = [], ('没填' if zh else 'Not filled in', '') if unfilled(c, h) else classic(h, lang)
    if c['stage'] >= 4:
        if dft and all(r.get('family') == 'notsig' for r in dft):
            out.append(('default', f'{J(dft)} 证明，没有数字签名' if zh else f'{J(dft)} proof, no digital signature'))
        elif dft:
            out.append(('default', J(dft)))
        else:
            out += [(k, x) for k, x in zip(('default', 'also'), a) if x]
        if names(sel, lang, dft):
            only = (h.get('optional_for') or {}).get(lang)  # where the option holds for one kind of address alone
            out.append(('selectable', J(sel, dft) + ((f'，{only}' if zh else f', {only}') if only else '')))
        if val:
            out.append(('validators', J(val)))
        hits = [r for r in old if r.get('break')]
        for r in hits:
            y = (r.get('break') or {}).get('date', '')[:4]
            hit = (f'，{y} 年已被公开攻破' if zh else f', publicly broken in {y}') if y else ''
            mb = made_before(c, r, lang)
            mb = (f'，{mb}' if zh else f', {mb}') if mb else ''
            out.append(('legacy', f"{name(r)}{mb}{hit}{'，链上仍接受' if zh else ', still accepted'}"))
        rest = [name(r) + ((f'（{mb}）' if zh else f' ({mb})') if mb else '') for r, mb in ((r, made_before(c, r, lang)) for r in old if r not in hits)]  # one line for them all
        if rest:
            out.append(('legacy', join(list(dict.fromkeys(rest)), lang) + ('，链上仍接受' if zh else ', still accepted')))
    else:
        if a[0]:
            out += [(k, x) for k, x in zip(('classic', 'also'), a) if x]  # which one is the default stays clear (0.7.45)
        if h.get('said'):  # a chain with no mainnet and no table: only the project's word
            out.append(('said', h['said'][lang]))
        if rows(c, 'verify'):
            k = checks(c) or 'verify'
            out.append((k, J(rows(c, 'verify')) + ('' if k == 'verify' else '，只用来核对其他链的签名' if zh else ' for the signatures of other chains')))
        out += [(k, J(rows(c, k))) for k in ('testnet', 'experimental', 'proposed') if rows(c, k)]
    tidy = lambda t: re.sub(r' \(([^()]*[\u4e00-\u9fff][^()]*|[A-Z][\w-]+)\)', r'（\1）', re.sub(r'(?<=[\u4e00-\u9fff）]) (?=[\u4e00-\u9fff（])', '', t)).replace('） 和 ', '）和 ') if zh else t if re.match(r'secp|zk-', t) else t[:1].upper() + t[1:]
    return [(LABEL[k][0 if zh else 1], tidy(t)) for k, t in out]


def line(c, h, lang, say_date=None):
    """The same in one line of text, for the places without a table (search descriptions, llms.txt)."""
    xs = items(c, h, lang)
    return ('；'.join(f'{k}：{t}' for k, t in xs) + '。' if lang == 'zh' else '; '.join(f'{k}: {t}' for k, t in xs) + '.') if xs else ''


def both(c):
    """A stage 5 chain whose default itself is a classical and a post-quantum signature checked together, by its table."""
    return any(CLASSICAL.search(r['scheme']) and PQ.search(r['scheme']) for r in rows(c, 'default'))


def swapped(c, h):
    """Stage 1 to 4: the default on mainnet is classical, so no post-quantum name stands there. Stage 5: the other way round, but for both()."""
    out = []
    for lang in ('zh', 'en'):
        for k, t in items(c, h, lang):
            if k in LABEL['default'] + LABEL['also'] + LABEL['classic'] and (PQ.search(t) if c['stage'] < 5 else CLASSICAL.search(t) and not both(c)):
                out.append(f"{c['id']}.{lang}: stage {c['stage']}, and under {k}: {t}")
    return out


def errors(c, h, say_date):
    out = [f"{c['id']}: a 'verify' row's note names neither contracts nor other chains"] if rows(c, 'verify') and not checks(c) else []
    for lang in ('zh', 'en'):
        t = line(c, h, lang, say_date)
        for r in rows(c, 'default', 'selectable', 'validators', 'legacy') if c['stage'] >= 4 else []:
            if name(r).replace(' (', '（').replace(')', '）') not in t and name(r) not in t and r['scheme'].replace(' (BLAKE2s)', '') not in t:
                out.append(f"{c['id']}.{lang}: the table has {name(r)} ({r['role']}), the sentence does not: {t}")
        if ABSOLUTE[lang].search(t):
            out.append(f"{c['id']}.{lang}: says every, each, all or only: {t}")
    if unfilled(c, h):
        out.append(f"{c['id']}: holders.json has no `classic` for it: the data page fills in the classical signature mainnet uses, or null where there is none")
    elif c['kind'] == 'upgrading' and not all(classic(h, x)[0] for x in ('zh', 'en')) and not rows(c, 'default'):
        out.append(f"{c['id']}: a chain that is upgrading has a classical signature, and `classic` names none")
    return out + swapped(c, h)


if __name__ == '__main__':
    sys.path.insert(0, str(ROOT / 'scripts'))
    from datetime import date
    say = lambda d, l: f'{date.fromisoformat(d):%-d %b %Y}'
    H = json.loads((ROOT / 'data/holders.json').read_text(encoding='utf-8'))
    bad = []
    for c in json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']:
        print(c['id'], c['stage'], line(c, H[c['id']], 'zh', say), '|', line(c, H[c['id']], 'en', say), sep='\t')
        bad += errors(c, H[c['id']], say)
    print('\n'.join(bad), file=sys.stderr)
    sys.exit(bool(bad))
