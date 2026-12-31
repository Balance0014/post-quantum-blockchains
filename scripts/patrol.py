#!/usr/bin/env python3
"""Daily patrol: is each network still running, and did anything change?

For every chain in data/chains.json this reads
  - the latest block (height and timestamp) from the endpoint listed under `network.probe`,
  - the latest release, the commit count of the last 90 days and the last commit of `code.repo`,
  - the state of the proposals and issues listed under `watch`,
derives the network status with the thresholds in docs/stages.md, and writes data/network.json.
When something changed since the previous data/network.json, it also writes
data/changes/<date>.json with one sentence per change, in English and Chinese.

Stages are never changed here. A person reads the patrol pull request and decides.

    python3 scripts/patrol.py                # everything
    python3 scripts/patrol.py --only bitcoin,qrl --dry-run
"""
import argparse
import json
import os
import re
import ssl
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

from embeds import DATA_LICENSE

ROOT = Path(__file__).resolve().parents[1]
UA = 'post-quantum-blockchains-patrol/1.0 (+https://github.com/Balance0014/post-quantum-blockchains)'
# A block counts as recent if it is younger than STALL_MIN_MINUTES or STALL_MULTIPLE target block times,
# whichever is longer. docs/stages.md explains why.
STALL_MIN_MINUTES = 10
STALL_MULTIPLE = 6
RETRY_WAIT_S = 600  # a chain that could not be checked is read once more after this
WINDOW_DAYS = 90
# Public endpoints often sit behind load balancers, and a lagging backend can answer with an old block. Each probe is
# read at least twice, a few seconds apart, and a third time when the two reads disagree; the highest block wins.
READS_MIN, READS_MAX, READ_GAP_S = 2, 3, 3
HEIGHT_ONLY_WAIT_S = 120  # endpoints with a block count but no block time (network.probe.height_only); probe.wait_s sets a longer wait
HEIGHT_ONLY_STEP_S = 30   # such an endpoint is asked again this often, so the wait ends soon after the next block

CTX = ssl.create_default_context()
if os.path.exists('/etc/ssl/cert.pem'):  # macOS Python ships without a CA bundle
    CTX.load_verify_locations('/etc/ssl/cert.pem')


def now_utc():
    return datetime.now(timezone.utc).replace(microsecond=0)


def iso(dt):
    return dt.strftime('%Y-%m-%dT%H:%M:%SZ')


def http(url, method='GET', body=None, headers=None, timeout=20, tries=3):
    data = None
    h = {'User-Agent': UA, 'Accept': 'application/json, text/plain, */*'}
    if body is not None:
        data = json.dumps(body).encode()
        h['Content-Type'] = 'application/json'
    h.update(headers or {})
    last = None
    for attempt in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers=h, method=method)
            with urllib.request.urlopen(req, context=CTX, timeout=timeout) as r:
                return r.read().decode('utf-8', 'replace'), dict(r.headers)
        except (urllib.error.URLError, OSError, ValueError) as e:  # HTTPError is a URLError
            last = e
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f'{type(last).__name__}: {last}')


# ---------- latest block ----------

SUBSTRATE_NOW = '0xf0c365c3cf59d671eb72da0e7a4113c49f1f0515f462cdcf84e0f1d6045dfcbb'  # storage key of Timestamp.Now, the same on every Substrate chain
PRESETS = {
    # Ethereum-compatible JSON-RPC
    'evm': lambda u: {'steps': [{'url': u, 'method': 'POST', 'body': {'jsonrpc': '2.0', 'id': 1, 'method': 'eth_getBlockByNumber', 'params': ['latest', False]},
                                 'extract': {'height': 'result.number', 'time': 'result.timestamp'}}], 'height_fmt': 'hex', 'time_fmt': 'hex_s'},
    'esplora': lambda u: {'steps': [{'url': u + '/blocks/tip/hash', 'extract': {'hash': ''}},
                                    {'url': u + '/block/{hash}', 'extract': {'height': 'height', 'time': 'timestamp'}}], 'time_fmt': 's'},
    'cometbft': lambda u: {'steps': [{'url': u + '/status', 'extract': {'height': 'result.sync_info.latest_block_height', 'time': 'result.sync_info.latest_block_time'}}], 'time_fmt': 'iso'},
    'cosmos-rest': lambda u: {'steps': [{'url': u + '/cosmos/base/tendermint/v1beta1/blocks/latest', 'extract': {'height': 'block.header.height', 'time': 'block.header.time'}}], 'time_fmt': 'iso'},
    'solana': lambda u: {'steps': [{'url': u, 'method': 'POST', 'body': {'jsonrpc': '2.0', 'id': 1, 'method': 'getSlot', 'params': [{'commitment': 'finalized'}]}, 'extract': {'height': 'result'}},
                                   {'url': u, 'method': 'POST', 'body': {'jsonrpc': '2.0', 'id': 1, 'method': 'getBlockTime', 'params': ['{height:int}']}, 'extract': {'time': 'result'}}], 'time_fmt': 's'},
    'tron': lambda u: {'steps': [{'url': u + '/wallet/getnowblock', 'method': 'POST', 'body': {}, 'extract': {'height': 'block_header.raw_data.number', 'time': 'block_header.raw_data.timestamp'}}], 'time_fmt': 'ms'},
    'xrpl': lambda u: {'steps': [{'url': u, 'method': 'POST', 'body': {'method': 'ledger', 'params': [{'ledger_index': 'validated'}]},
                                  'extract': {'height': 'result.ledger.ledger_index', 'time': 'result.ledger.close_time'}}], 'time_fmt': 'ripple'},
    'horizon': lambda u: {'steps': [{'url': u + '/ledgers?order=desc&limit=1', 'extract': {'height': '_embedded.records.0.sequence', 'time': '_embedded.records.0.closed_at'}}], 'time_fmt': 'iso'},
    'algod': lambda u: {'steps': [{'url': u + '/v2/status', 'extract': {'height': 'last-round'}},
                                  {'url': u + '/v2/blocks/{height}?format=json', 'extract': {'time': 'block.ts'}}], 'time_fmt': 's'},
    'near': lambda u: {'steps': [{'url': u, 'method': 'POST', 'body': {'jsonrpc': '2.0', 'id': 1, 'method': 'block', 'params': {'finality': 'final'}},
                                  'extract': {'height': 'result.header.height', 'time': 'result.header.timestamp_nanosec'}}], 'time_fmt': 'ns'},
    'sui': lambda u: {'steps': [{'url': u, 'method': 'POST', 'body': {'jsonrpc': '2.0', 'id': 1, 'method': 'sui_getLatestCheckpointSequenceNumber', 'params': []}, 'extract': {'height': 'result'}},
                                {'url': u, 'method': 'POST', 'body': {'jsonrpc': '2.0', 'id': 1, 'method': 'sui_getCheckpoint', 'params': ['{height}']}, 'extract': {'time': 'result.timestampMs'}}], 'time_fmt': 'ms'},
    'starknet': lambda u: {'steps': [{'url': u, 'method': 'POST', 'body': {'jsonrpc': '2.0', 'id': 1, 'method': 'starknet_getBlockWithTxHashes', 'params': ['latest']},
                                      'extract': {'height': 'result.block_number', 'time': 'result.timestamp'}}], 'time_fmt': 's'},
    'ckb': lambda u: {'steps': [{'url': u, 'method': 'POST', 'body': {'jsonrpc': '2.0', 'id': 1, 'method': 'get_tip_header', 'params': []},
                                 'extract': {'height': 'result.number', 'time': 'result.timestamp'}}], 'height_fmt': 'hex', 'time_fmt': 'hex_ms'},
    # Substrate chains (Polkadot, Kusama): the time is the block's own, kept in storage by the timestamp module (Timestamp.Now), read at the same block as the height
    'substrate': lambda u: {'steps': [{'url': u, 'method': 'POST', 'body': {'jsonrpc': '2.0', 'id': 1, 'method': 'chain_getBlockHash', 'params': []}, 'extract': {'hash': 'result'}},
                                      {'url': u, 'method': 'POST', 'body': {'jsonrpc': '2.0', 'id': 1, 'method': 'chain_getHeader', 'params': ['{hash}']}, 'extract': {'height': 'result.number'}},
                                      {'url': u, 'method': 'POST', 'body': {'jsonrpc': '2.0', 'id': 1, 'method': 'state_getStorage', 'params': [SUBSTRATE_NOW, '{hash}']}, 'extract': {'time': 'result'}}],
                            'height_fmt': 'hex', 'time_fmt': 'hex_le_ms'},
    'blockchair': lambda u: {'steps': [{'url': u, 'extract': {'height': 'data.best_block_height', 'time': 'data.best_block_time'}}], 'time_fmt': 'iso_space'},
}


def pick(obj, path, raw):
    """Read a dotted path from parsed JSON. '' returns the raw text; 're:<regex>' searches the raw text."""
    if path == '':
        return raw.strip().strip('"')
    if path.startswith('re:'):
        m = re.search(path[3:], raw)
        if not m:
            raise KeyError(path)
        return m.group(1)
    cur = obj
    for part in path.split('.'):
        if isinstance(cur, list):
            cur = cur[int(part)]
        else:
            cur = cur[part]
    return cur


def fill(template, values):
    """Substitute {name} or {name:int} placeholders in a URL or JSON body."""
    if isinstance(template, str):
        m = re.fullmatch(r'\{(\w+)(?::int)?\}', template)
        if m and m.group(1) in values:
            return int(values[m.group(1)]) if template.endswith(':int}') else str(values[m.group(1)])
        return re.sub(r'\{(\w+)\}', lambda x: str(values.get(x.group(1), x.group(0))), template)
    if isinstance(template, list):
        return [fill(v, values) for v in template]
    if isinstance(template, dict):
        return {k: fill(v, values) for k, v in template.items()}
    return template


TIME_FMTS = ('iso', 'iso_space', 'rfc2822', 's', 'ms', 'us', 'ns', 'hex_s', 'hex_ms', 'hex_le_ms', 'ripple', 'en_utc')


def parse_time(v, fmt):
    if fmt == 'iso':
        s = str(v).replace('Z', '+00:00')
        s = re.sub(r'(\.\d{6})\d+', r'\1', s)  # nanosecond timestamps
        dt = datetime.fromisoformat(s)
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    if fmt == 'rfc2822':  # "Thu, 10 Dec 2026 03:08:29 +0000" (Cellframe node)
        from email.utils import parsedate_to_datetime
        return parsedate_to_datetime(str(v)).astimezone(timezone.utc)
    if fmt == 'iso_space':  # "2026-11-27 11:40:12", UTC
        return datetime.strptime(str(v), '%Y-%m-%d %H:%M:%S').replace(tzinfo=timezone.utc)
    if fmt == 'en_utc':  # "Dec 30, 2026, 6:42:05 PM", UTC (the page of the Mercatura explorer)
        return datetime.strptime(str(v), '%b %d, %Y, %I:%M:%S %p').replace(tzinfo=timezone.utc)
    n = {'s': lambda x: float(x), 'ms': lambda x: float(x) / 1e3, 'us': lambda x: float(x) / 1e6, 'ns': lambda x: float(x) / 1e9,
         'hex_s': lambda x: int(x, 16), 'hex_ms': lambda x: int(x, 16) / 1e3,
         'hex_le_ms': lambda x: int.from_bytes(bytes.fromhex(x[2:]), 'little') / 1e3,  # SCALE: least significant byte first
         'ripple': lambda x: float(x) + 946684800}[fmt](v)
    return datetime.fromtimestamp(n, timezone.utc)


# Pin identities already documented by the project. An endpoint can answer for a different network.
EVM_IDS = {'ethereum': 1, 'bnb-chain': 56, 'polygon': 137, 'avalanche': 43114,
           'aere-network': 2800, 'quantaureum': 1668}


class WrongChain(ValueError):
    pass


def identified_probe(cid, probe):
    if cid in EVM_IDS and probe and probe.get('preset') == 'evm':
        return {**probe, 'expected_chain_id': EVM_IDS[cid]}
    return probe


def not_lower(block, was):
    """A height below the last one read from the same source is a lagging node, another network or a restarted chain: that one chain
    could not be checked, with the reason, and the other chains go out as usual. The next day's read starts from this failed one,
    so a chain that really restarted is counted again a day later."""
    was = was or {}
    if block.get('ok') and was.get('ok') and was.get('source') == block.get('source') and block['height'] < was['height']:
        return {'ok': False, 'queried_at_utc': block['queried_at_utc'], 'source': block['source'],
                'error': f"answered block {block['height']}, below {was['height']} read there before"}
    return block


def latest_block(probe):
    if 'expected_chain_id' in probe:
        url = probe['url'].rstrip('/')
        body = {'jsonrpc': '2.0', 'id': 1, 'method': 'eth_chainId', 'params': []}
        raw, _ = http(url, 'POST', body, probe.get('headers'))
        identity = int(json.loads(raw)['result'], 16)
        if identity != probe['expected_chain_id']:
            raise WrongChain(f'{url}: expected chain {probe["expected_chain_id"]}, got {identity}')
    spec = PRESETS[probe['preset']](probe['url'].rstrip('/')) if 'preset' in probe else probe
    values = {}
    for step in spec['steps']:
        url = fill(step['url'], values)
        raw, _ = http(url, step.get('method', 'GET'), fill(step.get('body'), values) if 'body' in step else None, probe.get('headers'))
        try:
            obj = json.loads(raw)
        except ValueError:
            obj = None
        for key, path in step['extract'].items():
            values[key] = pick(obj, path, raw)
    h = values['height']
    height = int(h, 16) if spec.get('height_fmt') == 'hex' else int(float(h))
    return height, (parse_time(values['time'], spec.get('time_fmt', 's')) if 'time' in values else None)


def read_probe(probe):
    """Read the newest block READS_MIN to READS_MAX times and keep the highest. Returns the block, the time of the read
    that returned it, and every height seen, so a lagging backend shows up in network.json."""
    if probe.get('height_only'):
        return read_height_only(probe)
    reads, err = [], None
    for i in range(READS_MAX):
        if i:
            time.sleep(READ_GAP_S)
        try:
            h, t = latest_block(probe)
            reads.append((h, t, now_utc()))
        except WrongChain:
            raise
        except Exception as e:  # one failed read is not a failed probe while another read answers
            err = e
        if len(reads) >= READS_MIN and reads[-1][0] == reads[-2][0]:
            break
    if not reads:
        raise err
    h, t, q = max(reads, key=lambda r: (r[0], r[1]))
    return {'ok': True, 'height': h, 'time_utc': iso(t), 'queried_at_utc': iso(q),
            'age_minutes': round(max(0.0, (q - t).total_seconds() / 60), 1), 'source': probe['url'],
            'reads': len(reads), 'heights_seen': sorted({r[0] for r in reads})}


def read_height_only(probe):
    """An endpoint that gives a block count but no block time: read it, then again every HEIGHT_ONLY_STEP_S until it rises (at most wait_s). A higher
    count means a block was added after the first read, so the first read's time is the newest block's earliest possible
    time (its age is overstated by at most the wait). No rise is not a stopped chain: the read fails and the status is
    could not check, since one source never marks a chain stopped."""
    h1, _ = latest_block(probe)
    q1 = now_utc()
    wait, waited, h2 = probe.get('wait_s', HEIGHT_ONLY_WAIT_S), 0, h1
    while h2 <= h1 and waited < wait:
        time.sleep(HEIGHT_ONLY_STEP_S)
        waited += HEIGHT_ONLY_STEP_S
        h2, _ = latest_block(probe)
    q2 = now_utc()
    if h2 <= h1:
        raise RuntimeError(f'block count did not rise in {wait} s ({h1} then {h2}); the endpoint gives no block time')
    return {'ok': True, 'height': h2, 'time_utc': iso(q1), 'queried_at_utc': iso(q2),
            'age_minutes': round((q2 - q1).total_seconds() / 60, 1), 'source': probe['url'],
            'reads': 2, 'heights_seen': [h1, h2], 'height_only': True}


def threshold_minutes(chain):
    interval = chain['network'].get('block_interval_s') or 0
    return max(STALL_MIN_MINUTES, round(STALL_MULTIPLE * interval / 60))


# ---------- GitHub ----------

def gh_token():
    tok = os.environ.get('GITHUB_TOKEN') or os.environ.get('GH_TOKEN')
    if tok:
        return tok
    try:
        return subprocess.run(['gh', 'auth', 'token'], capture_output=True, text=True, timeout=10).stdout.strip() or None
    except (OSError, subprocess.SubprocessError):
        return None


TOKEN = None


def gh(path):
    headers = {'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'}
    if TOKEN:
        headers['Authorization'] = f'Bearer {TOKEN}'
    raw, hdr = http('https://api.github.com/' + path.lstrip('/'), headers=headers)
    return json.loads(raw), hdr


COMMIT_PAGES_MAX = 30  # 3,000 commits in 90 days is more than any tracked repository makes


def is_bot(c):
    """GitHub App and bot accounts (dependabot[bot], github-actions[bot] and so on) are not people maintaining the code."""
    login = ((c.get('author') or {}).get('login') or '').lower()
    name = ((c.get('commit') or {}).get('author') or {}).get('name', '').lower()
    return login.endswith('[bot]') or name.endswith('[bot]')


def count_commits(repo, since):
    """Commits on the default branch since the date, leaving out commits by bot accounts. Returns (people, bots)."""
    people = bots = 0
    for page in range(1, COMMIT_PAGES_MAX + 1):
        items, _ = gh(f'repos/{repo}/commits?since={since}&per_page=100&page={page}')
        for c in items:
            if is_bot(c):
                bots += 1
            else:
                people += 1
        if len(items) < 100:
            break
    return people, bots


UNSTABLE = re.compile(r'(?i)(^|[^a-z])(pre|alpha|beta|rc)([^a-z]|\d|$)')


def code_activity(repo, since):
    out = {'repo': repo}
    # the latest release is the one GitHub marks "Latest" (12-09: the newest by date picked BNB's pre-alpha and an old Bitcoin
    # maintenance line); a name with pre / alpha / beta / rc never counts, then the newest stable release by date stands in
    rels, _ = gh(f'repos/{repo}/releases?per_page=20')
    rels = [r for r in rels if not r.get('draft') and not r.get('prerelease') and not UNSTABLE.search(f"{r.get('tag_name') or ''} {r.get('name') or ''}")]
    try:
        lat, _ = gh(f'repos/{repo}/releases/latest')
    except Exception:
        lat = None
    if lat and lat.get('tag_name') and not UNSTABLE.search(f"{lat.get('tag_name') or ''} {lat.get('name') or ''}"):
        rels = [lat]
    if rels:
        r = rels[0] if len(rels) == 1 else max(rels, key=lambda r: r.get('published_at') or r.get('created_at') or '')
        out.update(release=r['tag_name'], release_date=(r.get('published_at') or r['created_at'])[:10], prerelease=False)
    else:
        tags, _ = gh(f'repos/{repo}/tags?per_page=1')
        if tags:
            c, _ = gh(f"repos/{repo}/commits/{tags[0]['commit']['sha']}")
            out.update(release=tags[0]['name'], release_date=c['commit']['committer']['date'][:10], tag_only=True)
    info, _ = gh(f'repos/{repo}')
    out['branch'] = info.get('default_branch')
    out['commits_90d'], out['bot_commits_90d'] = count_commits(repo, since)
    out['queried_at_utc'] = iso(datetime.now(timezone.utc))
    last, _ = gh(f'repos/{repo}/commits?per_page=1')
    if last:
        out['last_commit'] = last[0]['commit']['committer']['date'][:10]
    return out


def watch_state(w):
    """Return (state, comments) for a watched pull request, issue or proposal file."""
    if w['type'] == 'pr':
        pr, _ = gh(f"repos/{w['repo']}/pulls/{w['number']}")
        return ('merged' if pr.get('merged_at') else pr['state']), pr.get('comments', 0) + pr.get('review_comments', 0)
    if w['type'] == 'issue':
        it, _ = gh(f"repos/{w['repo']}/issues/{w['number']}")
        return it['state'], it['comments']
    if w['type'] == 'file':
        raw, _ = http(f"https://raw.githubusercontent.com/{w['repo']}/{w.get('ref', 'HEAD')}/{w['path']}")
        m = re.search(w['pattern'], raw, re.I | re.M)
        return (m.group(1).strip() if m else 'not found'), None
    raise ValueError(w['type'])


# ---------- status and changes ----------

def read_again(chains, entries, wait=time.sleep, read=None, last=lambda cid, slot: None):
    """Chains whose last answer is 'could not be checked' because the block was old or the endpoint failed are read once more, RETRY_WAIT_S later.
    One slow block is ordinary (12-17: Bitcoin's newest was 61.5 minutes old against a limit of 60, and its page said for a day that the network could not be checked)."""
    read = read or read_probe
    # 12-22: 'stalled' too. Both sources are read in the same minute, so a natural gap between two blocks shows old on both (Litecoin,
    # one block per 2.5 minutes on average, has a gap over its 15-minute limit about once a day; Poisson: e^-6 of the blocks). A real
    # stall is still there 10 minutes later, a gap is not: a chain is called stalled only when two reads 10 minutes apart agree.
    late = [i for i, e in entries.items() if e.get('status') in ('unknown', 'stalled') and i in chains and chains[i]['network'].get('probe')]
    if not late:
        return []
    wait(RETRY_WAIT_S)
    fixed = []
    for i in late:
        try:
            b = not_lower(read(identified_probe(i, chains[i]['network']['probe'])), last(i, 'block'))
        except Exception as e:  # the first answer stays
            print(f'{i:<22} read again: {str(e)[:120]}', flush=True)
            continue
        if b.get('ok'):
            first = entries[i].get('block') or {}
            if first.get('ok') and first.get('source') == b.get('source') and b.get('height', 0) > first.get('height', 0):
                b = {**b, 'rose_from': {'height': first['height'], 'queried_at_utc': first['queried_at_utc']}}
            entries[i]['block'] = b
            before = entries[i]['status']
            entries[i]['status'] = status(entries[i])
            if entries[i]['status'] != before and entries[i]['status'] != 'unknown':
                fixed.append(i)
        print(f"{i:<22} read again: {entries[i]['status']}", flush=True)
    return fixed


def old_block(read, limit):
    """Is the newest block too old for a running chain? Not when the height rose between the two reads of one patrol: blocks are being added, whatever time their
    makers wrote into them. 31 December: Zano's newest block said it was over the limit, was called not checked, and had 131 more blocks two hours later."""
    return read['age_minutes'] > limit and not read.get('rose_from')


def status(entry):
    """Running when any source shows a recent block. Stopped only when the chain's endpoint and an independent explorer
    (network.check) both show an old block; one source alone is never enough to call a chain stopped."""
    reads = [r for r in (entry.get('block') or {}, entry.get('check') or {}) if r.get('ok')]
    if not reads:
        return 'unknown'
    if all(old_block(r, entry['threshold_min']) for r in reads):
        return 'stalled' if len(reads) == 2 else 'unknown'
    code = entry.get('code') or {}
    if code.get('commits_90d') == 0:
        return 'quiet'
    return 'ok'


def not_read(entry):
    """What the last patrol could not read for one chain: 'block' (status could not be checked), 'code', 'code <repo>', 'watch <label>'."""
    keys = ['block'] if entry.get('status') == 'unknown' else []
    keys += ['code'] if 'error' in (entry.get('code') or {}) else []
    keys += [f"code {a['repo']}" for a in entry.get('code_also') or [] if 'error' in a]
    return keys + [f'watch {k}' for k, w in (entry.get('watch') or {}).items() if str(w.get('state')).startswith('error')]


def keep_unread(entry, was, today, was_day):
    """entry['unread']: what could not be read -> the first day of the failures in a row. scripts/unread.py opens an issue from the second day.
    12-31: QRL was grey for seven days and nobody was told. The day's issue listed it every morning under 'Chains not marked running', the same
    line on day 1 and day 7, among chains that have no source at all."""
    was = was or {}
    since, failed = was.get('unread') or {}, not_read(was)
    entry['unread'] = {k: since.get(k) or (was_day if k in failed else today) for k in not_read(entry)}
    if not entry['unread']:
        del entry['unread']


STATE_ZH = {'open': '开放', 'closed': '已关闭', 'merged': '已合并', 'draft': '草案', 'review': '审核中', 'last call': '最后征求意见',
            'final': '定稿', 'stagnant': '停滞', 'withdrawn': '已撤回', 'living': '持续更新', 'complete': '已完成', 'deployed': '已部署',
            'proposed': '已提议', 'not found': '找不到'}


def zh_state(s):
    return STATE_ZH.get(str(s).lower(), s)


STATUS_TEXT = {
    'ok': ('running', '运行中'),
    'quiet': ('running · default branch quiet for 90 days', '运行中 · 默认分支 90 天无提交'),
    'stalled': ('no recent block', '近期无新区块'),
    'unknown': ('could not be checked', '暂时无法检查'),
}


def changes(chains, old, new, today):
    items = []
    names = {c['id']: c['name'] for c in chains}
    for cid, n in new['chains'].items():
        o = (old or {}).get('chains', {}).get(cid)
        if not o:
            continue
        oc, nc = o.get('code') or {}, n.get('code') or {}
        if nc.get('release') and nc.get('release') != oc.get('release'):
            items.append({'date': nc.get('release_date') or today, 'chain': cid, 'type': 'code', 'stage': None,
                          'en': f"{names[cid]}: {nc['repo']} published {nc['release']}{' (pre-release)' if nc.get('prerelease') else ''}.",
                          'zh': f"{names[cid]}：{nc['repo']} 发布 {nc['release']}{'（预发布）' if nc.get('prerelease') else ''}。",
                          'url': f"https://github.com/{nc['repo']}/releases"})
        if o.get('status') != n.get('status'):
            a, b = STATUS_TEXT[o.get('status', 'unknown')], STATUS_TEXT[n['status']]
            items.append({'date': today, 'chain': cid, 'type': 'network', 'stage': None,
                          'en': f"{names[cid]}: network status changed from “{a[0]}” to “{b[0]}”.",
                          'zh': f"{names[cid]}：网络状态由「{a[1]}」变为「{b[1]}」。", 'url': None})
        for key, w in (n.get('watch') or {}).items():
            ow = (o.get('watch') or {}).get(key)
            if not ow or str(w['state']).startswith('error') or str(ow['state']).startswith('error'):
                continue
            if ow['state'] != w['state']:
                items.append({'date': today, 'chain': cid, 'type': 'proposal', 'stage': None,
                              'en': f"{names[cid]}: {w['label']} changed from “{ow['state']}” to “{w['state']}”.",
                              'zh': f"{names[cid]}：{w['label']} 由「{zh_state(ow['state'])}」变为「{zh_state(w['state'])}」。", 'url': w['url']})
            elif (w.get('comments') or 0) > (ow.get('comments') or 0):
                k = w['comments'] - ow['comments']
                items.append({'date': today, 'chain': cid, 'type': 'proposal', 'stage': None,
                              'en': f"{names[cid]}: {k} new comment{'s' if k > 1 else ''} on {w['label']}.",
                              'zh': f"{names[cid]}：{w['label']} 新增 {k} 条评论。", 'url': w['url']})
    return items


def main():
    global TOKEN
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', help='comma-separated chain ids')
    ap.add_argument('--no-code', action='store_true', help='skip GitHub calls')
    ap.add_argument('--dry-run', action='store_true', help='print, write nothing')
    ap.add_argument('--report', help='also write a Markdown summary (the daily issue for a person) to this path')
    ap.add_argument('--no-changes-file', action='store_true',
                    help='do not write data/changes/<day>.json: the daily run lists changes in its issue for a person to check')
    args = ap.parse_args()
    TOKEN = gh_token()
    chains = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
    out_path = ROOT / 'data/network.json'
    old = json.loads(out_path.read_text(encoding='utf-8')) if out_path.exists() else None
    only = set(args.only.split(',')) if args.only else None
    start = now_utc()
    since = iso((start - timedelta(days=WINDOW_DAYS)).replace(hour=0, minute=0, second=0))
    result = {'license': DATA_LICENSE, 'checked_at_utc': iso(start), 'window_start': since[:10],
              'rule': {'stall_min_minutes': STALL_MIN_MINUTES, 'stall_multiple': STALL_MULTIPLE, 'window_days': WINDOW_DAYS},
              'chains': dict((old or {}).get('chains', {})) if only else {}}
    if only and old:
        # a partial run reads a few chains: the file keeps the start of its last full run, or every other chain
        # would claim a check it did not have (12-17: --only adi made 107 chains look 12 hours fresher)
        result['checked_at_utc'], result['window_start'] = old['checked_at_utc'], old['window_start']
    def last(cid, slot):
        return ((old or {}).get('chains', {}).get(cid) or {}).get(slot)

    failures = 0
    for c in chains:
        if only and c['id'] not in only:
            continue
        entry = {'threshold_min': threshold_minutes(c)}
        probe = c['network'].get('probe')
        if probe:
            q = now_utc()
            try:
                entry['block'] = not_lower(read_probe(identified_probe(c['id'], probe)), last(c['id'], 'block'))
            except Exception as e:  # report and keep going: one dead endpoint must not stop the patrol
                failures += 1
                entry['block'] = {'ok': False, 'queried_at_utc': iso(q), 'source': probe['url'], 'error': str(e)[:200]}
            # An independent explorer, read when the chain's own endpoint shows no recent block (or none at all).
            check = c['network'].get('check')
            b = entry['block']
            if check and not (b.get('ok') and b['age_minutes'] <= entry['threshold_min']):
                q = now_utc()
                try:
                    entry['check'] = not_lower(read_probe(identified_probe(c['id'], check)), last(c['id'], 'check'))
                except Exception as e:
                    failures += 1
                    entry['check'] = {'ok': False, 'queried_at_utc': iso(q), 'source': check['url'], 'error': str(e)[:200]}
        else:
            entry['block'] = {'ok': False, 'source': None, 'error': c['network'].get('no_probe_reason', 'no public endpoint')}
        repo = (c.get('code') or {}).get('repo')
        host = (c.get('code') or {}).get('host')
        if repo and host:
            # hosted outside GitHub: no release or commit count, and no "quiet" status from it
            entry['code'] = {'repo': repo, 'host': host, 'not_github': True}
        elif repo and not args.no_code:
            try:
                entry['code'] = code_activity(repo, since)
                for extra in c['code'].get('also', []):
                    try:
                        entry.setdefault('code_also', []).append(code_activity(extra, since))
                    except Exception as e:
                        failures += 1
                        entry.setdefault('code_also', []).append({'repo': extra, 'error': str(e)[:200]})
            except Exception as e:
                failures += 1
                entry['code'] = {'repo': repo, 'error': str(e)[:200]}
        elif repo and old and c['id'] in old.get('chains', {}):
            entry.update({k: old['chains'][c['id']][k] for k in ('code', 'code_also') if k in old['chains'][c['id']]})
        for w in c.get('watch', []):
            url = f"https://github.com/{w['repo']}/{'pull' if w['type'] == 'pr' else 'issues'}/{w['number']}" if w['type'] in ('pr', 'issue') \
                else f"https://github.com/{w['repo']}/blob/HEAD/{w['path']}"
            try:
                state, comments = watch_state(w)
            except Exception as e:
                failures += 1
                state, comments = f'error: {str(e)[:80]}', None
            entry.setdefault('watch', {})[w['label']] = {'label': w['label'], 'state': state, 'comments': comments, 'url': url}
        entry['status'] = status(entry)
        result['chains'][c['id']] = entry
        b = entry['block']
        print(f"{c['id']:<22} {entry['status']:<8} " + (f"#{b['height']} {b['age_minutes']}m" if b.get('ok') else f"block: {b.get('error')}"), flush=True)
    if not only and not args.dry_run:
        read_again({c['id']: c for c in chains}, result['chains'], last=last)
    today = start.strftime('%Y-%m-%d')
    for cid, entry in result['chains'].items():
        if not only or cid in only:
            keep_unread(entry, ((old or {}).get('chains') or {}).get(cid), today, ((old or {}).get('checked_at_utc') or today)[:10])
    items = changes(chains, old, result, today) if old else []
    if args.dry_run:
        print(json.dumps(items, ensure_ascii=False, indent=1))
        return
    out_path.write_text(json.dumps(result, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    if items and not args.no_changes_file and not only:  # a partial run is a person filling a gap, not the day's news
        prev = old['checked_at_utc'][:10]
        issue = {'date': today, 'range': {'from': prev, 'to': today}, 'source': 'patrol', 'items': items}
        (ROOT / 'data/changes').mkdir(exist_ok=True)
        out = ROOT / f'data/changes/{today}.json'
        # never overwrite a hand-written corrections issue of the same day (12-03: a patrol run replaced the release's corrections)
        if out.exists() and json.loads(out.read_text(encoding='utf-8')).get('kind') == 'corrections':
            out = ROOT / f'data/changes/{today}-patrol.json'
        out.write_text(json.dumps(issue, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    if args.report:
        Path(args.report).write_text(report(chains, result, items, failures), encoding='utf-8')
    print(f'{len(result["chains"])} chains, {len(items)} changes, {failures} failed lookups')


def report(chains, result, items, failures):
    """Pull-request text: what changed, which chains are not running normally, and what a person must decide."""
    names = {c['id']: c['name'] for c in chains}
    lines = [f"Patrol run {result['checked_at_utc']}. Commit window starts {result['window_start']}. "
             "Blocks, releases and commit counts are already on the site; the items below are for a person to check.", '']
    lines += ['## Changes since the last patrol', '']
    lines += [f"- {it['en']}" + (f" ([source]({it['url']}))" if it.get('url') else '') for it in items] or ['- None.']
    odd = [(cid, e) for cid, e in result['chains'].items() if e['status'] != 'ok']
    lines += ['', '## Chains not marked running', '']
    for cid, e in sorted(odd, key=lambda x: x[1]['status']):
        b = e.get('block', {})
        detail = f"newest block {b['age_minutes']} min old, limit {e['threshold_min']} min" if b.get('ok') else f"block lookup: {b['error']['en'] if isinstance(b.get('error'), dict) else b.get('error')}"
        x = e.get('check') or {}
        if x:
            detail += f"; independent explorer: {'newest block ' + str(x['age_minutes']) + ' min old' if x.get('ok') else 'no answer'}"
        elif e['status'] == 'unknown' and b.get('ok'):
            detail += '; no independent explorer to confirm, so not called stopped'
        if e['status'] == 'quiet':
            detail += f", 0 commits since {result['window_start']} in {e.get('code', {}).get('repo')}"
        lines.append(f"- **{names.get(cid, cid)}**: {STATUS_TEXT[e['status']][0]} ({detail})")
    if not odd:
        lines.append('- None.')
    lines += ['', f'{failures} lookup(s) failed.' if failures else 'Every lookup answered.', '',
              'Stages are never changed by the patrol. Check each change against its source and, if the timeline or a stage '
              'should change, edit data/chains.json with a primary-source milestone in a pull request.']
    return '\n'.join(lines) + '\n'


if __name__ == '__main__':
    sys.exit(main())
