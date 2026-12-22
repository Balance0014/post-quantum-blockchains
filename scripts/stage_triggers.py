#!/usr/bin/env python3
"""Daily: has a chain reached the signal for its next stage? (patrol, 12-22)

The other watchers see what a cited pull request or proposal file says. None of them read the signal that changes a
stage: on 2026-12-21 Aptos switched feature 107 (SLH-DSA accounts) on in mainnet, and nothing here noticed for a day.
data/stage-triggers.json gives every chain at stage 2, 3 or 4 one to three probes, each a read of a primary signal
(a chain parameter, a proposal file, a release), or a reason why no such read exists. A probe that fires opens or
updates one issue per probe, "Stage trigger: <chain>: <label>", for a person to re-read the chain under docs/stages.md;
nothing on the site changes by itself. When the data is updated, the probe is changed to the next signal.

Probe types:
  aptos_feature  bit `feature` of 0x1::features::Features on the Aptos `network`; fires_when on|off
  json           `url` (GET, or POST with `body`), value at dotted `path`; op equals|not_equals|exists|gte|contains
  github_file    regex `pattern` (multiline, case-insensitive) matches `path` on the default branch of `repo`
  github_release a release of `repo` published after `since` has a name or body matching `pattern`
  github_pr      pull request `number` of `repo` is merged (fires_when merged)
  github_path    `path` exists on the default branch of `repo`

    python3 scripts/stage_triggers.py                    # print
    python3 scripts/stage_triggers.py --report t.md      # also write the issue text (one "### " block per probe)

Exit status: 0 nothing fired, 1 a probe fired (listed), 2 a read failed and nothing fired.
"""
import argparse
import base64
import json
import os
import re
import ssl
import subprocess
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TYPES = {
    'aptos_feature': ('network', 'feature', 'fires_when'),
    'json': ('url', 'path', 'op'),
    'github_file': ('repo', 'path', 'pattern'),
    'github_release': ('repo', 'pattern', 'since'),
    'github_pr': ('repo', 'number'),
    'github_path': ('repo', 'path'),
}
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
        for i, p in enumerate(e.get('probes') or []):
            t = p.get('type')
            if t not in TYPES:
                out.append(f'{cid} probe {i + 1}: unknown type {t!r}'); continue
            miss = [k for k in TYPES[t] + ('label', 'next') if k not in p]
            if miss:
                out.append(f'{cid} probe {i + 1} ({t}): missing {", ".join(miss)}')
            if t == 'json' and p.get('op') not in OPS:
                out.append(f'{cid} probe {i + 1}: op must be one of {OPS}')
            if t == 'aptos_feature' and p.get('fires_when') not in ('on', 'off'):
                out.append(f'{cid} probe {i + 1}: fires_when must be on or off')
            if 'pattern' in p:
                try:
                    re.compile(p['pattern'])
                except re.error as e:
                    out.append(f'{cid} probe {i + 1}: pattern does not compile ({e})')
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


def source(p):
    t = p['type']
    if t == 'aptos_feature':
        return f"https://api.{p['network']}.aptoslabs.com/v1/accounts/0x1/resource/0x1::features::Features"
    if t == 'json':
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
    lines = []
    for cid, p, what in fired:
        lines.append(f"### Stage trigger: {names.get(cid, cid)}: {p['label']}\n\n"
                     f"- Chain: `{cid}`, stage {stage.get(cid)} today\n- What it would mean: {p['next']}\n"
                     f"- Read today: {what}\n- Source: {source(p)}\n\n"
                     f"Re-read the chain under docs/stages.md. When the data is updated, change this probe in "
                     f"data/stage-triggers.json to the next signal, then comment here and close.\n")
    for cid, p, why in failed:
        print(f'read failed: {cid}: {p["label"]}: {why}', file=sys.stderr)
    print(f'{len(fired)} fired, {quiet} quiet, {len(failed)} failed to read')
    for cid, p, what in fired:
        print(f'  FIRED {cid}: {p["label"]}: {what}')
    if a.report:
        with open(a.report, 'w', encoding='utf-8') as f:
            f.write('\n'.join(lines))
            if failed:
                f.write('\n### Stage trigger reads that failed\n\n' + ''.join(
                    f'- `{cid}` {p["label"]}: {why}\n' for cid, p, why in failed))
    return 1 if fired else (2 if failed else 0)


if __name__ == '__main__':
    sys.exit(main())
