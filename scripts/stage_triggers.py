#!/usr/bin/env python3
"""Daily: has a chain reached the signal for its next stage? (patrol, 12-22)

The other watchers see what a cited pull request or proposal file says. None of them read the signal that changes a
stage: on 2026-12-21 Aptos switched feature 107 (SLH-DSA accounts) on in mainnet, and nothing here noticed for a day.
data/stage-triggers.json gives every chain at stage 2, 3 or 4 one to three probes, each a read of a primary signal
(a chain parameter, a proposal file, a release), or a reason why no such read exists. A probe that fires opens or
updates one issue per probe, "Stage trigger: <chain>: <label>", for a person to re-read the chain under docs/stages.md;
nothing on the site changes by itself. When the data is updated, the probe is changed to the next signal.

A stage 3 rating holds only while its test network runs with the feature on (docs/stages.md, 0.7.30), so every stage 3 chain
also has "holds": the network's name and one or more reads that must stay TRUE, such as the switch read from that network and
the age of its newest block. When one is false, or the network does not answer three reads, the patrol opens an issue for that
chain the same day, as a question for a person (test networks are often replaced by a next one): the stage never drops by itself,
and a network that is gone must not read as "nothing changed". The question names the day the 30 days for a successor run out
(docs/stages.md rule 6). Once a person has confirmed the end, the chain's page says so and data/chains.json records the day
(test_network.ended); the patrol then keeps quiet until the 30 days are over, and asks again that day.

Probe types:
  aptos_feature  bit `feature` of 0x1::features::Features on the Aptos `network`; fires_when on|off
  json           `url` (GET, or POST with `body`), value at dotted `path`; op equals|not_equals|exists|gte|contains
  github_file    regex `pattern` (multiline, case-insensitive) matches `path` on the default branch of `repo`
  github_release a release of `repo` published after `since` has a name or body matching `pattern`
  github_pr      pull request `number` of `repo` is merged (fires_when merged)
  github_path    `path` exists on the default branch of `repo`
  block_age      the newest block at `url` (as json, time at `path`, `unit` s|ms|hex|iso|age) is at most `max_h` hours old
  zano_gateway   a transaction in the newest `blocks` blocks of the Zano explorer API at `url` spends from or pays a Gateway address

    python3 scripts/stage_triggers.py                    # print
    python3 scripts/stage_triggers.py --report t.md      # also write the issue text (one "### " block per probe)

Exit status: 0 nothing fired, 1 a probe fired or a test network was lost (listed), 2 a read failed and nothing fired.
"""
import argparse
import base64
import json
import os
import re
import ssl
import subprocess
import sys
import time
import urllib.request
from datetime import date, datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TYPES = {
    'aptos_feature': ('network', 'feature', 'fires_when'),
    'json': ('url', 'path', 'op'),
    'github_file': ('repo', 'path', 'pattern'),
    'github_release': ('repo', 'pattern', 'since'),
    'github_pr': ('repo', 'number'),
    'github_path': ('repo', 'path'),
    'block_age': ('url', 'path', 'unit', 'max_h'),
    'zano_gateway': ('url', 'blocks'),
}
UNITS = ('s', 'ms', 'hex', 'iso', 'age')
HOLD_READS = 3   # reads of a test network before it counts as not answering
HOLD_WAIT = 20   # seconds between them
GRACE_DAYS = 30  # after its test network ends, a stage 3 rating waits this long for a successor (docs/stages.md rule 6)
OPS = ('equals', 'not_equals', 'exists', 'gte', 'contains')


def _ctx():
    for f in ('/etc/ssl/cert.pem', '/etc/ssl/certs/ca-certificates.crt'):
        if os.path.exists(f):
            return ssl.create_default_context(cafile=f)
    return ssl.create_default_context()


def http_json(url, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, headers={'User-Agent': 'post-quantum-blockchains-patrol',
                                                           'Content-Type': 'application/json', 'Accept': 'application/json'})
    with urllib.request.urlopen(req, timeout=30, context=_ctx()) as r:
        return json.load(r)


def gh(path):
    out = subprocess.run(['gh', 'api', path], capture_output=True, text=True, timeout=60)
    if out.returncode:
        if 'Not Found' in out.stderr or '404' in out.stderr:
            return None
        raise RuntimeError(out.stderr.strip().splitlines()[-1] if out.stderr.strip() else f'gh api {path} failed')
    return json.loads(out.stdout)


def dig(doc, path):
    cur = doc
    for k in str(path).split('.') if path else []:
        if isinstance(cur, list):
            cur = cur[int(k)]
        elif isinstance(cur, dict):
            if k not in cur:
                raise KeyError(path)
            cur = cur[k]
        else:
            raise KeyError(path)
    return cur


def zano_gateway(url, blocks):
    """(transactions that name a Gateway address, transactions read) in the newest `blocks` blocks of a Zano explorer. The block
    list counts transactions; only a block with more than the miner's own is opened, by its hash (the next block's prev_id)."""
    tip = int(http_json(f'{url}/get_info/4294967295')['result']['height']) - 1
    rows = []
    for start in range(tip - blocks + 1, tip + 1, 200):
        rows += http_json(f'{url}/get_blocks_details/{start}/{min(200, tip - start + 1)}')
    hits = read_n = 0
    for b, after in zip(rows, rows[1:]):  # the newest block has no next one yet; the next run reads it
        if int(b['tr_count']) <= 1:
            continue
        for t in http_json(f"{url}/get_main_block_details/{after['prev_id']}")['transactions_details']:
            read_n += 1
            ends = [e for k in ('ins', 'outs') for e in (json.loads(t[k]) if isinstance(t.get(k), str) else t.get(k) or [])]
            hits += any(e.get('gw_addr') for e in ends)
    return hits, read_n


def problems(triggers, chains):
    """Shape of data/stage-triggers.json against data/chains.json (used by validate.py)."""
    out = []
    ids = {c['id']: c for c in chains}
    entries = triggers.get('chains') or {}
    for cid in sorted(entries):
        if cid not in ids:
            out.append(f'{cid}: not in data/chains.json')
    for c in chains:
        if 2 <= c['stage'] <= 4 and c['id'] not in entries:
            out.append(f"{c['id']}: stage {c['stage']} has no entry (give probes, or a reason under \"none\")")
    for cid, e in entries.items():
        if not isinstance(e, dict) or bool(e.get('probes')) == bool(e.get('none')):
            out.append(f'{cid}: give either a non-empty "probes" list or a "none" reason'); continue
        h = e.get('holds')
        if h is not None and (not isinstance(h, dict) or not h.get('network') or not h.get('probes')):
            out.append(f'{cid}: "holds" needs the network\'s name and at least one probe'); h = None
        if ids.get(cid) and ids[cid]['stage'] == 3 and not h:
            out.append(f'{cid}: stage 3 needs "holds": reads that fail when its test network stops or switches the feature off')
        if ids.get(cid) and ids[cid]['stage'] != 3 and h:
            out.append(f"{cid}: \"holds\" is for stage 3 (this chain is at {ids[cid]['stage']})")
        for i, p in enumerate((e.get('probes') or []) + ((h or {}).get('probes') or [])):
            t = p.get('type')
            if t not in TYPES:
                out.append(f'{cid} probe {i + 1}: unknown type {t!r}'); continue
            held = i >= len(e.get('probes') or [])  # a "holds" probe says what must stay true; its issue text is written by lost()
            miss = [k for k in TYPES[t] + (('label',) if held else ('label', 'next')) if k not in p]
            if miss:
                out.append(f'{cid} probe {i + 1} ({t}): missing {", ".join(miss)}')
            if t == 'json' and p.get('op') not in OPS:
                out.append(f'{cid} probe {i + 1}: op must be one of {OPS}')
            if t == 'block_age' and p.get('unit') not in UNITS:
                out.append(f'{cid} probe {i + 1}: unit must be one of {UNITS}')
            if t == 'aptos_feature' and p.get('fires_when') not in ('on', 'off'):
                out.append(f'{cid} probe {i + 1}: fires_when must be on or off')
            if 'pattern' in p:
                try:
                    re.compile(p['pattern'])
                except re.error as err:
                    out.append(f'{cid} probe {i + 1}: pattern does not compile ({err})')
    return out


def read(p):
    """(fired, what was read). Raises on a failed read."""
    t = p['type']
    if t == 'aptos_feature':
        d = http_json(f"https://api.{p['network']}.aptoslabs.com/v1/accounts/0x1/resource/0x1::features::Features")
        b = bytes.fromhex(d['data']['features'][2:])
        n = int(p['feature'])
        on = n // 8 < len(b) and bool((b[n // 8] >> (n % 8)) & 1)
        return on == (p['fires_when'] == 'on'), f"feature {n} is {'on' if on else 'off'} on {p['network']}"
    if t == 'zano_gateway':
        hits, seen = zano_gateway(p['url'], int(p['blocks']))
        return hits > 0, f"{hits} of {seen} transactions in the newest {p['blocks']} blocks name a Gateway address"
    if t == 'block_age':
        v = dig(http_json(p['url'], p.get('body')), p['path'])
        if p['unit'] == 'iso':
            at = datetime.fromisoformat(str(v).replace('Z', '+00:00')).timestamp()
        elif p['unit'] == 'hex':
            at = int(str(v), 16)
        elif p['unit'] == 'age':
            at = time.time() - float(v)
        else:
            at = float(v) / (1000 if p['unit'] == 'ms' else 1)
        h = (time.time() - at) / 3600
        return h <= float(p['max_h']), f'newest block {h:.1f} hours old'
    if t == 'json':
        if p['url'].startswith('https://api.github.com/'):  # through the token: unauthenticated calls get 60 an hour
            d = gh(p['url'][len('https://api.github.com/'):]) or {}
        else:
            d = http_json(p['url'], p.get('body') if p.get('method', 'POST' if p.get('body') else 'GET').upper() == 'POST' else None)
        try:
            v = dig(d, p['path'])
        except (KeyError, IndexError, ValueError, TypeError):
            v = None  # a missing path reads as null: `not_equals` fires, `exists` does not
        op, want = p['op'], p.get('value')
        if op == 'exists':
            fired = v is not None
        elif op == 'equals':
            fired = v == want
        elif op == 'not_equals':
            fired = v != want
        elif op == 'contains':  # a list holds an element equal to value; a string holds the text
            fired = (want in v) if isinstance(v, list) else (isinstance(v, str) and str(want) in v)
        else:  # gte
            try:
                fired = v is not None and float(v) >= float(want)
            except (TypeError, ValueError):
                fired = False
        return fired, f"{p['path']} = {json.dumps(v)[:120]}"
    if t == 'github_file':
        f = gh(f"repos/{p['repo']}/contents/{p['path']}")
        if f is None:
            return False, 'file not found'
        text = base64.b64decode(f.get('content', '')).decode('utf-8', 'replace')
        m = re.search(p['pattern'], text, re.M | re.I)
        return bool(m), (f'matches: {m.group(0).strip()[:120]}' if m else 'no match')
    if t == 'github_release':
        rels = gh(f"repos/{p['repo']}/releases?per_page=30") or []
        for r in rels:
            if (r.get('published_at') or '')[:10] > p['since'] and not r.get('draft'):
                m = re.search(p['pattern'], f"{r.get('name') or ''}\n{r.get('body') or ''}", re.M | re.I)
                if m:
                    return True, f"release {r.get('tag_name')} ({r['published_at'][:10]}): {m.group(0).strip()[:120]}"
        return False, f"no release after {p['since']} matches"
    if t == 'github_pr':
        pr = gh(f"repos/{p['repo']}/pulls/{p['number']}")
        if pr is None:
            return False, 'pull request not found'
        return bool(pr.get('merged_at')), ('merged ' + pr['merged_at'][:10]) if pr.get('merged_at') else f"{pr.get('state')}, not merged"
    if t == 'github_path':
        f = gh(f"repos/{p['repo']}/contents/{p['path']}")
        return f is not None, 'exists' if f is not None else 'absent'
    raise ValueError(t)


def lost(entry, wait=HOLD_WAIT):
    """(probe, why) for every read a stage 3 rating rests on that is no longer true, or that did not answer HOLD_READS times."""
    out = []
    for p in (entry.get('holds') or {}).get('probes') or []:
        for n in range(HOLD_READS):
            if n:
                time.sleep(wait)
            try:
                ok, what = read(p)
            except Exception as ex:  # a refused connection, a bad answer, a missing field: read again, then report it
                ok, what = False, f'no usable answer in {HOLD_READS} reads ({type(ex).__name__}: {str(ex)[:140]})'
                continue
            break
        if not ok:
            out.append((p, what))
    return out


def run(triggers, chains):
    names = {c['id']: c['name'] for c in chains}
    stage = {c['id']: c['stage'] for c in chains}
    fired, failed, quiet = [], [], 0
    for cid, e in sorted((triggers.get('chains') or {}).items()):
        for p in e.get('probes') or []:
            try:
                hit, what = read(p)
            except Exception as ex:  # one failed read must not stop the others
                failed.append((cid, p, f'{type(ex).__name__}: {str(ex)[:160]}'))
                continue
            if hit:
                fired.append((cid, p, what))
            else:
                quiet += 1
    return fired, failed, quiet, names, stage


def today():
    return datetime.now(timezone.utc).date()


def ended_on(c):
    """The day a person confirmed that the chain's test network ended (data/chains.json test_network.ended), or None."""
    d = (c.get('test_network') or {}).get('ended')
    return date.fromisoformat(d) if d else None


def source(p):
    t = p['type']
    if t == 'aptos_feature':
        return f"https://api.{p['network']}.aptoslabs.com/v1/accounts/0x1/resource/0x1::features::Features"
    if t in ('json', 'zano_gateway'):
        return p['url']
    if t == 'block_age':
        return p['url']
    if t in ('github_file', 'github_path'):
        return f"https://github.com/{p['repo']}/blob/HEAD/{p['path']}"
    if t == 'github_release':
        return f"https://github.com/{p['repo']}/releases"
    return f"https://github.com/{p['repo']}/pull/{p['number']}"


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--report')
    ap.add_argument('--data', default=os.path.join(ROOT, 'data'))
    a = ap.parse_args(argv)
    triggers = json.load(open(os.path.join(a.data, 'stage-triggers.json'), encoding='utf-8'))
    chains = json.load(open(os.path.join(a.data, 'chains.json'), encoding='utf-8'))['chains']
    bad = problems(triggers, chains)
    if bad:
        print('stage-triggers.json has problems:\n' + '\n'.join('  ' + x for x in bad), file=sys.stderr)
        return 2
    fired, failed, quiet, names, stage = run(triggers, chains)
    byid = {c['id']: c for c in chains}
    lines, gone, waiting, back = [], [], [], []
    for cid, e in sorted((triggers.get('chains') or {}).items()):
        why, end = lost(e), ended_on(byid.get(cid) or {})
        if end:
            net, due = e['holds']['network'], end + timedelta(days=GRACE_DAYS)
            if not why:
                lines.append(f"### Stage trigger: {names.get(cid, cid)}: {net} answers again, and its page says it ended\n\n"
                             f"- Chain: `{cid}`, stage {stage.get(cid)} today. Its page says {net} ended on {end}.\n\nRead the network by hand; if it runs with the "
                             f"feature on, take test_network.ended out of data/chains.json and correct the page.\n")
                back.append((cid, net))
            elif today() > due:
                lines.append(f"### Stage trigger: {names.get(cid, cid)}: {net} ended on {end} and the {GRACE_DAYS} days for a successor are over\n\n"
                             f"- Chain: `{cid}`, stage {stage.get(cid)} today\n- The {GRACE_DAYS} days ran out on {due}.\n\nA question for a person; nothing on the site changes by itself. "
                             f"If the project opened a successor, point the chain's \"holds\" and its page at it. If not, the rating goes back to what the remaining evidence "
                             f"supports (docs/stages.md rule 6): decide it and record it in data/stage-history.json.\n")
                back.append((cid, net))
            else:
                waiting.append((cid, net, end, due))
        elif why:
            gone.append((cid, e['holds']['network'], why))
    for cid, net, why in gone:
        nxt = triggers['chains'][cid]['holds'].get('successor')
        lines.append(f"### Stage trigger: {names.get(cid, cid)}: has {net}, the test network its stage {stage.get(cid)} rests on, been replaced?\n\n"
                     f"- Chain: `{cid}`, stage {stage.get(cid)} today\n" + ''.join(
                         f"- Expected: {p['label']}. Read today: {what}. Source: {source(p)}\n" for p, what in why) +
                     f"\nA question for a person; nothing on the site changes by itself, and the stage stays until someone has read the network by hand. "
                     + (f"{net} is expected to be replaced by {nxt}: is that running with the feature on? " if nxt else "Is a successor running with the feature on? ")
                     + "If so, point the chain's \"holds\" in data/stage-triggers.json and its page at it. A stage 3 rating stands while the project "
                     "keeps running such a network. If it has ended, say so on the page from that day and record the day (data/chains.json test_network.ended). "
                     f"If the project opens no successor within {GRACE_DAYS} days, the rating goes back to what the remaining evidence supports (docs/stages.md rule 6): "
                     f"counted from today, the day this was first read, the {GRACE_DAYS} days run out on {today() + timedelta(days=GRACE_DAYS)}.\n")
    for cid, p, what in fired:
        lines.append(f"### Stage trigger: {names.get(cid, cid)}: {p['label']}\n\n"
                     f"- Chain: `{cid}`, stage {stage.get(cid)} today\n- What it would mean: {p['next']}\n"
                     f"- Read today: {what}\n- Source: {source(p)}\n\n"
                     f"Re-read the chain under docs/stages.md. When the data is updated, change this probe in "
                     f"data/stage-triggers.json to the next signal, then comment here and close.\n")
    for cid, p, why in failed:
        print(f'read failed: {cid}: {p["label"]}: {why}', file=sys.stderr)
    held = sum(1 for e in (triggers.get('chains') or {}).values() if e.get('holds'))
    print(f'{len(fired)} fired, {quiet} quiet, {len(failed)} failed to read; {held} test networks a rating rests on read, {len(gone)} no longer show it')
    for cid, net, why in gone:
        print(f'  LOST {cid} ({net}): ' + '; '.join(f"{p['label']}: {what}" for p, what in why))
    for cid, net, end, due in waiting:
        print(f'  WAITING {cid} ({net}): ended on {end}; the days for a successor run out on {due}')
    for cid, net in back:
        print(f'  ASK {cid} ({net}): see the report')
    for cid, p, what in fired:
        print(f'  FIRED {cid}: {p["label"]}: {what}')
    if a.report:
        with open(a.report, 'w', encoding='utf-8') as f:
            f.write('\n'.join(lines))
            if failed:
                f.write('\n### Stage trigger reads that failed\n\n' + ''.join(
                    f'- `{cid}` {p["label"]}: {why}\n' for cid, p, why in failed))
    return 1 if fired or gone or back else (2 if failed else 0)


if __name__ == '__main__':
    sys.exit(main())
