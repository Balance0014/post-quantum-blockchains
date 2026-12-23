#!/usr/bin/env python3
"""Stage triggers (12-22): every chain at stage 2-4 has a daily probe of the signal for its next stage, and a probe
that should fire does fire. Planted faults, each of which must be caught:
- a stage 3 chain with no entry, an entry with both probes and a reason, an unknown probe type, a bad regex;
- the Aptos feature bit read as on when the probe waits for "on" (it fires), and as off (it stays quiet);
- a json probe whose value meets `gte`; a release after `since` whose notes match;
- the issue text splits into one block per fired probe, which is how the patrol opens one issue each;
- a stage 3 chain without "holds"; its test network switched off, halted, reset or not answering (0.7.30): each opens an issue."""
import json
import os
import subprocess
import sys
import tempfile
import time
from datetime import timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import stage_triggers as st  # noqa: E402

fails = []


def check(cond, msg):
    if not cond:
        fails.append(msg)


chains = [{'id': 'a', 'name': 'A', 'stage': 3}, {'id': 'b', 'name': 'B', 'stage': 1}, {'id': 'c', 'name': 'C', 'stage': 4}]
ok = {'chains': {'a': {'probes': [{'type': 'aptos_feature', 'network': 'mainnet', 'feature': 107, 'fires_when': 'on',
                                   'label': 'L', 'next': 'N'}],
                       'holds': {'network': 'Net', 'probes': [{'type': 'json', 'url': 'u', 'path': 'on', 'op': 'equals', 'value': True, 'label': 'switch on'},
                                                              {'type': 'block_age', 'url': 'b', 'path': 't', 'unit': 's', 'max_h': 6, 'label': 'blocks'}]}}, 'c': {'none': 'no machine-readable signal'}}}
check(st.problems(ok, chains) == [], f'a good file reports problems: {st.problems(ok, chains)}')
bad = json.loads(json.dumps(ok)); del bad['chains']['a']
check(any('a: stage 3 has no entry' in x for x in st.problems(bad, chains)), 'planted fault not caught: stage 3 chain without an entry')
bad = json.loads(json.dumps(ok)); bad['chains']['c']['probes'] = ok['chains']['a']['probes']
check(any('either' in x for x in st.problems(bad, chains)), 'planted fault not caught: probes and a reason at once')
bad = json.loads(json.dumps(ok)); bad['chains']['a']['probes'][0]['type'] = 'rss'
check(any('unknown type' in x for x in st.problems(bad, chains)), 'planted fault not caught: unknown probe type')
bad = json.loads(json.dumps(ok)); bad['chains']['a']['probes'] = [{'type': 'github_file', 'repo': 'o/r', 'path': 'p', 'pattern': '(', 'label': 'L', 'next': 'N'}]
check(any('does not compile' in x for x in st.problems(bad, chains)), 'planted fault not caught: a regex that does not compile')
bad = json.loads(json.dumps(ok)); bad['chains']['zz'] = {'none': 'x'}
check(any('zz: not in' in x for x in st.problems(bad, chains)), 'planted fault not caught: an id that is not a chain')

# Aptos feature bits: bit 107 = byte 13, bit 3
feat = bytearray(20)
real_http = st.http_json
st.http_json = lambda url, body=None: {'data': {'features': '0x' + bytes(feat).hex()}}
p = ok['chains']['a']['probes'][0]
check(st.read(p)[0] is False, 'probe fired with the feature off')
feat[13] |= 1 << 3
check(st.read(p)[0] is True, 'planted fault not caught: feature 107 on did not fire')
check(st.read(dict(p, fires_when='off'))[0] is False, 'an "off" probe fired with the feature on')
st.http_json = lambda url, body=None: {'result': {'height': 120}}
check(st.read({'type': 'json', 'url': 'u', 'path': 'result.height', 'op': 'gte', 'value': 100})[0] is True, 'planted fault not caught: gte')
check(st.read({'type': 'json', 'url': 'u', 'path': 'result.missing', 'op': 'exists'})[0] is False, 'an absent path fired')
st.http_json = real_http
real_gh = st.gh
st.gh = lambda path: [{'tag_name': 'v2', 'published_at': '2026-12-20T00:00:00Z', 'name': 'v2', 'body': 'Mainnet activation at block 100'},
                      {'tag_name': 'v1', 'published_at': '2026-12-01T00:00:00Z', 'name': 'v1', 'body': 'Mainnet activation'}]
r = {'type': 'github_release', 'repo': 'o/r', 'pattern': r'mainnet activation', 'since': '2026-12-10'}
check(st.read(r)[0] is True, 'planted fault not caught: a matching release after since')
check(st.read(dict(r, since='2026-12-21'))[0] is False, 'a release before since fired')
st.gh = real_gh

# what a stage 3 rating rests on
bad = json.loads(json.dumps(ok)); del bad['chains']['a']['holds']
check(any('a: stage 3 needs "holds"' in x for x in st.problems(bad, chains)), 'planted fault not caught: a stage 3 chain whose test network nobody reads')
bad = json.loads(json.dumps(ok)); bad['chains']['c'] = dict(ok['chains']['a'])
check(any('is for stage 3' in x for x in st.problems(bad, chains)), 'planted fault not caught: "holds" left on a chain that is no longer at stage 3')


def net(answers):
    """http_json that answers per url; an exception instance is raised."""
    def f(url, body=None):
        a = answers[url]
        if isinstance(a, Exception):
            raise a
        return a
    return f


now = time.time()
a = ok['chains']['a']
st.http_json = net({'u': {'on': True}, 'b': {'t': now - 60}})
check(st.lost(a, wait=0) == [], f'a running network with its switch on is reported: {st.lost(a, wait=0)}')
for what, ans in (('the switch turned off', {'u': {'on': False}, 'b': {'t': now}}),
                  ('the switch gone after a reset', {'u': {}, 'b': {'t': now}}),
                  ('a halted network', {'u': {'on': True}, 'b': {'t': now - 7 * 3600}}),
                  ('no answer', {'u': OSError('connection refused'), 'b': {'t': now}}),
                  ('an answer without a block time', {'u': {'on': True}, 'b': {}})):
    st.http_json = net(ans)
    check(len(st.lost(a, wait=0)) == 1, f'planted fault not caught: {what}')
seq = [OSError('timeout'), {'on': True}]
st.http_json = lambda url, body=None: (_ for _ in ()).throw(seq.pop(0)) if url == 'u' and isinstance(seq[0], Exception) else ({'on': True} if url == 'u' else {'t': now})
check(st.lost(a, wait=0) == [], 'one failed read out of three is reported as a lost network')
for unit, v in (('ms', now * 1000), ('hex', hex(int(now))), ('iso', time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(now))), ('age', 2)):
    st.http_json = lambda url, body=None, v=v: {'t': v}
    check(st.read({'type': 'block_age', 'url': 'b', 'path': 't', 'unit': unit, 'max_h': 1})[0] is True, f'block_age misreads unit {unit}')
# end to end: the report and the exit status, with the network gone
with tempfile.TemporaryDirectory() as d:
    Path(d, 'stage-triggers.json').write_text(json.dumps({'chains': {'a': dict(a, probes=[dict(a['probes'][0], type='json', url='q', path='x', op='exists')]), 'c': {'none': 'r'}}}))
    Path(d, 'chains.json').write_text(json.dumps({'chains': chains}))
    st.HOLD_WAIT, st.lost.__defaults__ = 0, (0,)
    st.http_json = net({'u': OSError('connection refused'), 'b': OSError('connection refused'), 'q': {}})
    out = Path(d, 'r.md')
    code = st.main(['--data', d, '--report', str(out)])
    rep = out.read_text()
    check(code == 1, f'a lost test network ends with exit {code}, not 1')
    check(rep.startswith('### Stage trigger: A: has Net, the test network its stage 3 rests on, been replaced?'), f'no issue block for a lost network: {rep[:120]}')
    check('the stage stays until someone has read the network by hand' in rep and 'lower the stage' not in rep, 'a lost network must be a question, not an order to lower the stage')
    check(rep.count('Expected: ') == 2 and 'no usable answer in 3 reads' in rep, 'the issue does not say what was expected and what was read')
    check('run out on ' + str(st.today() + timedelta(days=30)) in rep, 'the question does not name the day the 30 days for a successor run out')
    # a person has recorded the end (test_network.ended): quiet until the 30 days are over, then one more question; and a question if the network answers again
    def with_end(days_ago):
        over = json.loads(json.dumps(chains))
        next(c for c in over if c['id'] == 'a')['test_network'] = {'name': 'Net', 'ended': str(st.today() - timedelta(days=days_ago))}
        Path(d, 'chains.json').write_text(json.dumps({'chains': over}))
        out.write_text('')
        return st.main(['--data', d, '--report', str(out)]), out.read_text()
    code, rep = with_end(30)
    check(code == 0 and 'Stage trigger: A' not in rep, f'the patrol asks again inside the 30 days (exit {code}): {rep[:120]}')
    code, rep = with_end(31)
    check(code == 1 and 'and the 30 days for a successor are over' in rep and 'goes back to what the remaining evidence supports' in rep, f'nobody is asked when the 30 days are over (exit {code}): {rep[:120]}')
    st.http_json = net({'u': {'on': True}, 'b': {'t': time.time()}, 'q': {}})
    code, rep = with_end(5)
    check(code == 1 and 'Net answers again, and its page says it ended' in rep, f'a network that is back is not reported (exit {code}): {rep[:120]}')
st.http_json = real_http

# the report splits into one block per fired probe (the patrol's awk)
with tempfile.TemporaryDirectory() as d:
    rep = os.path.join(d, 't.md')
    Path(rep).write_text('### Stage trigger: A: one\n\n- x\n\n### Stage trigger: B: two\n\n- y\n\n### Stage trigger reads that failed\n\n- z\n')
    wf = (ROOT / '.github' / 'workflows' / 'patrol.yml').read_text()
    line = next(x for x in wf.splitlines() if x.strip().startswith('awk -v d="$d"'))
    cmd = line.strip().replace('"$f"', f'"{rep}"').replace('"$d"', f'"{d}"')
    subprocess.run(['bash', '-c', cmd], check=True)
    titles = sorted(Path(d).glob('*.title'))
    check([t.read_text().strip() for t in titles] == ['Stage trigger: A: one', 'Stage trigger: B: two'],
          f'the patrol does not split the report into one issue per fired probe: {[t.read_text() for t in titles]}')
    check('- z' not in ''.join(Path(str(t)[:-6] + '.md').read_text() for t in titles), 'failed reads leaked into a trigger issue')

# the real file passes
real = json.loads((ROOT / 'data' / 'stage-triggers.json').read_text(encoding='utf-8'))
allc = json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains']
check(st.problems(real, allc) == [], f'data/stage-triggers.json: {st.problems(real, allc)[:5]}')

# Zano's explorer counts transactions per block; a Gateway address is in gw_addr of an input or output (12-23)
def zano(gw):
    def get(url, body=None):
        if 'get_info' in url:
            return {'result': {'height': 11}}
        if 'get_blocks_details' in url:
            return [{'tr_count': '2' if n == 0 else '1', 'prev_id': f'h{n}'} for n in range(3)]
        assert url.endswith('/get_main_block_details/h1'), url
        return {'transactions_details': [{'ins': json.dumps([{'gw_addr': ''}]), 'outs': json.dumps([{'gw_addr': gw}])}]}
    real, st.http_json = st.http_json, get
    try:
        return st.read({'type': 'zano_gateway', 'url': 'x', 'blocks': 3})[0]
    finally:
        st.http_json = real


check(zano('gwZ') is True, 'planted fault not caught: a Gateway transaction on the Zano testnet')
check(zano('') is False, 'the Zano probe fires with no Gateway address')

if fails:
    print('FAIL ' + '\nFAIL '.join(fails))
    sys.exit(1)
print('ok stage triggers: every stage 2-4 chain has a probe or a reason; probes fire on planted signals; one issue per fired probe; a stage 3 test network that stops, resets or switches off opens an issue')
