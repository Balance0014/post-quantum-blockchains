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

import signed_by as SB

ROOT = Path(__file__).resolve().parents[1]
PAIR = re.compile(r' (?:[两\d] ?个一起签|as a pair|together)|，没有数字签名$|, no digital signature$')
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
    """The strength levels the sets state ("NIST 第 1 类", "NIST categories 3 and 5", as in the glossary), or nothing while one of them has none on record. A level the
    project gave its own parameters is none of NIST's categories (0.7.63: Raqcoin's own Rainbow sets stood there as "NIST category 1")."""
    ns = sorted({str(r['level']) for r in rs if r.get('level') is not None})
    if not ns or any(r.get('level') is None or r.get('level_by') == 'project' for r in rs):
        return ''
    return f"NIST 第 {'、'.join(ns)} 类" if lang == 'zh' else ('NIST category ' if len(ns) == 1 else 'NIST categories ') + join(ns, 'en')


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
            par = par[0] if par else ''  # "Rainbow（NIST 第 3、5 类）": its own 、 kept apart from the one between schemes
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


def early(c, role):
    """The word for a scheme that was only put forward. "Proposal" is the name of stage 2, so below it the scheme is a candidate (0.7.63: Flare's
    page said "no proposal yet" and, one block further down, "Proposal: ML-DSA")."""
    return 'candidate' if role == 'proposed' and c['stage'] < 2 else role


def unfilled(c, h):
    """No signature of the table is the default, and the field for the classical one is missing."""
    return not rows(c, 'default') and 'classic' not in h


def rows(c, *roles):
    return [r for r in c.get('sig_sets') or [] if r['role'] in roles]


LABEL = {'default': ('默认', 'Default'), 'also': ('也接受', 'Also accepted'), 'selectable': ('可选', 'Optional'), 'validators': ('验证者', 'Validators'),
         'legacy': ('旧密钥', 'Old keys'), 'classic': ('主网', 'Mainnet'), 'said': ('项目称', 'The project says'), 'verify': ('合约能验证', 'Contracts can check'), 'peers': ('能验证，不能用来签', 'Checks, cannot sign'), 'testnet': ('测试网', 'Testnet'),
         'testnet_said': ('测试网，还没核实', 'Testnet, not verified'),
         'experimental': ('实验代码', 'Experimental code'), 'proposed': ('提案', 'Proposed'), 'candidate': ('候选', 'Candidate'),
         'pq_not_live': ('抗量子账户签名', 'Post-quantum accounts')}


DISPLAY_ROLES = {'dedicated_testnet': ('专用测试网', 'Dedicated test network'),
                 'scheduled': ('已排期，还没启用', 'Scheduled, not active yet')}
LABEL.update(DISPLAY_ROLES)
MONTH = ('January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December')
# a network of its own by its name in the row's date text: AlphaNet, Edgenet, net8888, orb-devnet-0, TN14; Testnet, Devnet and Mainnet are no names
NET = re.compile(r'\b(?!(?:Test|Dev|Main)net\b)(?:[A-Z][A-Za-z]*[nN]et|[a-z]+-devnet-\d+|net\d+|TN\d+)\b')


def on_nets(rs, lang):
    """The rows of dedicated test networks, each scheme with the network it runs on and, where its note says so, that it is the validators' own or
    that the operator alone submits: "leanSPHINCS on hegota-devnet-0, leanXMSS for validators on orb-devnet-0" (0.7.50: two lists side by side said
    nothing of which runs where)."""
    zh, by = lang == 'zh', {}
    for r in rs:
        n = (r.get('note') or {}).get('en', '')
        by.setdefault((tuple(dict.fromkeys(NET.findall(r['since']['en']))), n.startswith('Validator'), 'the operator can submit' in n), []).append(r)
    out = []
    for (ns, val, op), xs in by.items():
        t, at = join(names(xs, lang), lang), join(list(ns), lang) if ns else ''
        t = (f'{at} 上' if at else '') + ('验证者用的 ' if val else '的 ' if at else '') + t if zh else t + (' for validators' if val else '') + (f' on {at}' if at else '')
        out.append(t + (('，交易由运营方提交' if zh else ', transactions submitted by its operator') if op else ''))
    return ('、' if zh else ', ').join(out)


def due(r, lang):
    """The day a scheduled row is to start on mainnet: the last day its date text names, "about" where the text says so."""
    t = r['since']['en']
    d = re.findall(r'\d{4}-\d{2}-\d{2}', t)
    if not d:
        return ''
    y, m, day = (int(x) for x in d[-1].split('-'))
    return ('约 ' if 'about' in t else '') + d[-1] if lang == 'zh' else ('about ' if 'about' in t else '') + f'{day} {MONTH[m - 1]} {y}'


def checks(c):
    """What mainnet's check of these signatures is for, by the note of its rows: 'verify' (contracts call it) or 'peers' (Cosmos Hub reads other
    chains' signed headers with it); None when the notes say neither, which errors() reports."""
    t = ' '.join((r.get('note') or {}).get('en', '') for r in rows(c, 'verify')).lower()
    return 'verify' if 'contract' in t else 'peers' if 'other chains' in t else None


def made_before(c, r, lang):
    """How a holder tells an old key: made before the day the default of today took over ("made before 1 February 2023"). Only where
    the table dates today's default and the old set was in use earlier; without that day nothing is said (0.7.46)."""
    d = next((x.get('since_date') for x in rows(c, 'default')), None)
    first = r.get('since_date') or next(iter(re.findall(r'\d{4}-\d{2}-\d{2}', (r.get('since') or {}).get('en', ''))), '')
    if not d or not first or first >= d:
        return ''
    y, m, day = (int(x) for x in d.split('-'))
    return f'{d} 前生成' if lang == 'zh' else f"made before {day} {MONTH[m - 1]} {y}"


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
            out.append(('legacy', f"{name(r)}{mb}{hit}{still(r, zh)}"))
        for by in (None, 'code'):  # one line for them all; those only the code was read for have their own
            rs = [r for r in old if r not in hits and r.get('accepted_in') == by]
            rest = [name(r) + ((f'（{mb}）' if zh else f' ({mb})') if mb else '') for r, mb in ((r, made_before(c, r, lang)) for r in rs)]
            if rest:
                out.append(('legacy', join(list(dict.fromkeys(rest)), lang) + still(rs[0], zh)))
    else:
        if a[0]:
            out += [(k, x) for k, x in zip(('classic', 'also'), a) if x]  # which one is the default stays clear (0.7.45)
        if h.get('said'):  # a chain with no mainnet and no table: only the project's word
            out.append(('said', h['said'][lang]))
        # said in so many words, so that a list of plans is not read as something to use (0.7.50); a project's claim we could not check says that
        out.append(('pq_not_live', (('主网能不能用，我们还没核实到', 'Not confirmed on mainnet') if c.get('avail_note') and c['stage'] < 3 else ('主网还没有', 'None on mainnet'))[not zh]))
        if rows(c, 'verify'):
            k = checks(c) or 'verify'
            out.append((k, J(rows(c, 'verify')) + ('' if k == 'verify' else '，只用来核对其他链的签名' if zh else ' for the signatures of other chains')))
        tn, by_net = rows(c, 'testnet'), {}
        for r in tn:  # a testnet where contracts can check it and nobody can sign with it: said so, with the testnet's name (0.7.53)
            if r.get('contracts_on'):
                by_net.setdefault(r['contracts_on'], []).append(r)
        out += [('verify', f'{J(rs)}，在 {n} 测试网' if zh else f'{J(rs)} on the {n} testnet') for n, rs in by_net.items()]
        if any(not r.get('contracts_on') for r in tn):
            # one that we checked makes stage 3; below that the project says so (0.7.64: four chains said "Testnet" beside a stage that says it is not verified)
            out.append(('testnet' if c['stage'] >= 3 else 'testnet_said', J([r for r in tn if not r.get('contracts_on')])))
        if rows(c, 'dedicated_testnet'):
            out.append(('dedicated_testnet', on_nets(rows(c, 'dedicated_testnet'), lang)))
        days = {}  # one line for each day
        for r in rows(c, 'scheduled'):
            days.setdefault(due(r, lang), []).append(r)
        out += [('scheduled', J(rs) + ((f'，{d}' if zh else f', {d}') if d else '')) for d, rs in days.items()]
        out += [(early(c, k), J(rows(c, k))) for k in ('experimental', 'proposed') if rows(c, k)]
    tidy = lambda t: re.sub(r' \(([^()]*[\u4e00-\u9fff][^()]*|[A-Z][\w-]+)\)', r'（\1）', re.sub(r'(?<=[\u4e00-\u9fff）]) (?=[\u4e00-\u9fff（])', '', t)).replace('） 和 ', '）和 ') if zh else t if re.match(r'secp|zk-|lean', t) else t[:1].upper() + t[1:]
    return [(LABEL[k][0 if zh else 1], tidy(t)) for k, t in out]


def still(r, zh):
    """An old signature is still accepted: by the chain, or by the node code alone where which version mainnet's nodes run is not known (accepted_in: code, 0.7.56)."""
    if r.get('accepted_in') == 'code':
        return '，节点代码仍接受' if zh else ', still accepted by the node code'
    return '，链上仍接受' if zh else ', still accepted'


def card(c, h, lang):
    """The rows of the chain page's card: items(), with how many signatures one payment carries on a line of its own (scripts/signed_by.py). That line
    takes the place of "as a pair" behind each name, of "no digital signature" behind a proof and of "none on mainnet": it says the same."""
    i, gs = 0 if lang == 'zh' else 1, SB.groups(c, bool(classic(h, lang)[0]))
    drop = gs[0][0] == 'mainnet' and not (c.get('avail_note') and c['stage'] < 3)
    rows_ = [(k, re.sub(r'(?<=[A-Za-z0-9+])和 ', ' 和 ', PAIR.sub('', t))) for k, t in items(c, h, lang) if not (drop and k == LABEL['pq_not_live'][i])]
    use = {LABEL[x][i] for x in ('default', 'also', 'selectable', 'classic', 'testnet', 'testnet_said', 'dedicated_testnet')}
    at = max([n + 1 for n, (k, _) in enumerate(rows_) if k in use] or [0])
    return rows_[:at] + [(SB.LABEL[i], SB.say(gs, lang))] + rows_[at:]


def line(c, h, lang, say_date=None):
    """The same in one line of text, for the places without a table (search descriptions, llms.txt)."""
    return said(items(c, h, lang), lang)


def said(xs, lang):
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
        if lang == 'zh' and c['stage'] < 4 and '抗量子' not in t:
            out.append(f"{c['id']}.zh: the signature summary must say 抗量子")
        for r in rows(c, *DISPLAY_ROLES) if c['stage'] < 4 else []:
            label = DISPLAY_ROLES[r['role']][lang == 'en']
            text = ' '.join(x for k, x in items(c, h, lang) if k == label).lower()
            want = [r['scheme'], *(NET.findall(r['since']['en']) if r['role'] == 'dedicated_testnet' else [due(r, lang)])]
            if not text or not all(x.lower() in text for x in want):
                out.append(f"{c['id']}.{lang}: {name(r)} is missing its recorded role, network or day")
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
