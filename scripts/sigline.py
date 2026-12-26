#!/usr/bin/env python3
"""What a chain signs with, in one sentence, put together from its signature table (data/chains.json sig_sets) and the names of the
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


def names(rows, lang, default=()):
    """The sets of one role: a scheme with more than two sets is named once, with their number; further sets of the default's own
    scheme that a reader cannot tell from it by name are "other parameter sets". The default's very set in a second place is not a second one."""
    by, out, same = {}, [], {(r['scheme'], r.get('params')) for r in default}
    for r in rows:
        if (r['scheme'], r.get('params')) not in same:
            by.setdefault(r['scheme'], {}).setdefault(name(r) if FULL.match(r.get('params') or '') else r.get('params'), name(r))
    known = {name(r) for r in default}
    for s, ns in by.items():
        ns = list(ns.values())
        if any(s == r['scheme'] for r in default) and (s in known or any('(' in n for n in ns)):
            out.append(f'{s} 的另外 {len(ns)} 组参数' if lang == 'zh' else f"{len(ns)} other {s} parameter set{'' if len(ns) == 1 else 's'}")
        elif len(ns) > 2:
            out.append(f'{s}（{len(ns)} 组参数）' if lang == 'zh' else f'{s} ({len(ns)} parameter sets)')
        else:
            out += [n for n in dict.fromkeys(ns) if n not in out]
    return out


def classic(h, lang):
    """(the default, what else is accepted) of the classical signatures on mainnet."""
    c = h.get('classic')
    if c:  # each {'default': {en, zh}, 'also': {en, zh} or null}
        return (c['default'] or {}).get(lang, ''), (c.get('also') or {}).get(lang, '')
    s = (h.get('signs') or {}).get(lang, '')
    s = re.split('；' if lang == 'zh' else '; ', s)[0]
    return re.sub(r'^(?:默认|[Dd]efault(?:s to)?:?|by default)\s*|，(?:EVM|可).*$|\s*by default$', '', s).strip(), ''


def rows(c, *roles):
    return [r for r in c.get('sig_sets') or [] if r['role'] in roles]


def line(c, h, lang, say_date):
    """The sentence. c: the chain's record (stage, kind, sig_sets), h: its entry of data/holders.json."""
    zh, J = lang == 'zh', lambda rs, d=(): join(names(rs, lang, d), lang)
    dft, sel, val, old = (rows(c, k) for k in ('default', 'selectable', 'validators', 'legacy'))
    out = []
    if c['stage'] >= 4 and dft and all(r.get('family') == 'notsig' for r in dft):
        out.append(f'没有数字签名：花币时出示 {J(dft)} 证明' if zh else f'No digital signature: spending takes a {J(dft)} proof')
    elif c['stage'] >= 4 and dft:
        more = names(sel, lang, dft)
        many = more or old
        out.append((f'新密钥默认 {J(dft)}' if many else f'签名用 {J(dft)}') if zh else (f'New keys use {J(dft)} by default' if many else f'Signatures use {J(dft)}'))
    elif c['stage'] >= 4:
        a, b = classic(h, lang)
        out.append(f'默认 {a}' if zh else f'{a[:1].upper()}{a[1:]} by default')
        if b:
            out.append(f'也接受 {b}' if zh else f'{b} accepted too')
    elif classic(h, lang)[0]:
        a = join([x for x in classic(h, lang) if x], lang)
        out.append(f'主网用 {a}' if zh else f'Mainnet uses {a}')
    if c['stage'] >= 4:
        if names(sel, lang, dft):
            x = J(sel, dft)
            out.append(f'可选 {x}' if zh else f'{x} can be chosen')
        if val:
            out.append(f'验证者用 {J(val)}' if zh else f'validators use {J(val)}')
        for r in old:
            day = min((x['since_date'] for x in dft + sel if x.get('since_date')), default='')
            y = (r.get('break') or {}).get('date', '')[:4]
            hit = (f'，{y} 年已被公开攻破' if zh else f', publicly broken in {y}') if y else ''
            out.append((f'{day} 前的旧密钥是 {name(r)}{hit}，链上仍接受' if day else f'旧密钥是 {name(r)}{hit}，链上仍接受') if zh else
                       f"keys from before {say_date(day, 'en') if day else 'the change'} are {name(r)}{hit}, still accepted")
        if sel and not dft:
            out.append('旧地址还是传统签名' if zh else 'older addresses stay classical')
    else:
        for role, a, b in (('verify', '合约能验证 {}', 'contracts can check {}'), ('testnet', '测试网在试 {}', '{} on testnet'),
                           ('experimental', '实验代码有 {}', '{} in experimental code'), ('proposed', '提案里有 {}', '{} proposed')):
            rs = rows(c, role)
            if rs:
                out.append((a if zh else b).format(J(rs)))
    text = ('；' if zh else '; ').join(out)
    text = re.sub(r'(?<=[\u4e00-\u9fff）]) (?=[\u4e00-\u9fff（])', '', text)
    if zh:
        text = re.sub(r' \(([^()]*)\)', r'（\1）', text)
    return text and text[0].upper() + text[1:] + ('。' if zh else '.')


def errors(c, h, say_date):
    out = []
    for lang in ('zh', 'en'):
        t = line(c, h, lang, say_date)
        for r in rows(c, 'default', 'selectable', 'validators', 'legacy') if c['stage'] >= 4 else []:
            if name(r).replace(' (', '（').replace(')', '）') not in t and name(r) not in t and r['scheme'].replace(' (BLAKE2s)', '') not in t:
                out.append(f"{c['id']}.{lang}: the table has {name(r)} ({r['role']}), the sentence does not: {t}")
        if ABSOLUTE[lang].search(t):
            out.append(f"{c['id']}.{lang}: says every, each, all or only: {t}")
        if c['kind'] == 'upgrading' and not classic(h, lang)[0]:
            out.append(f"{c['id']}.{lang}: no name for the classical signature")
    return out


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
