#!/usr/bin/env python3
"""Stage triggers (12-22): every chain at stage 2-4 has a daily probe of the signal for its next stage, and a probe
that should fire does fire. Planted faults, each of which must be caught:
- a stage 3 chain with no entry, an entry with both probes and a reason, an unknown probe type, a bad regex;
- the Aptos feature bit read as on when the probe waits for "on" (it fires), and as off (it stays quiet);
- a json probe whose value meets `gte`; a release after `since` whose notes match;
- the issue text splits into one block per fired probe, which is how the patrol opens one issue each."""
import json
import os
import subprocess
import sys
import tempfile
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
                                   'label': 'L', 'next': 'N'}]}, 'c': {'none': 'no machine-readable signal'}}}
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

if fails:
    print('FAIL ' + '\nFAIL '.join(fails))
    sys.exit(1)
print('ok stage triggers: every stage 2-4 chain has a probe or a reason; probes fire on planted signals; one issue per fired probe')
