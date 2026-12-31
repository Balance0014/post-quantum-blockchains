"""A chain that could not be checked is read once more before the day's answer is written (12-17: Bitcoin, one slow block)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'scripts'))
import patrol  # noqa: E402

P = {'network': {'probe': {'url': 'x'}}}
old = {'ok': True, 'age_minutes': 61.5}
entries = {'slow': {'threshold_min': 60, 'block': old, 'status': 'unknown'}, 'down': {'threshold_min': 10, 'block': {'ok': False}, 'status': 'unknown'},
           'still': {'threshold_min': 10, 'block': {'ok': True, 'age_minutes': 999}, 'status': 'unknown'},
           'none': {'threshold_min': 10, 'block': {'ok': False}, 'status': 'unknown'}, 'fine': {'threshold_min': 10, 'block': {'ok': True, 'age_minutes': 1}, 'status': 'ok'}}
chains = {'slow': {'network': {'probe': 'slow'}}, 'down': {'network': {'probe': 'down'}}, 'still': {'network': {'probe': 'still'}}, 'none': {'network': {}}, 'fine': {'network': {'probe': 'fine'}}}
seen, waits = [], []


def read(probe):
    seen.append(probe)
    if probe == 'down':
        raise OSError('HTTP 500')
    return {'ok': True, 'age_minutes': 3 if probe == 'slow' else 1200}


fixed = patrol.read_again(chains, entries, wait=waits.append, read=read)
assert fixed == ['slow'] and entries['slow']['status'] == 'ok' and entries['slow']['block']['age_minutes'] == 3, entries['slow']
assert entries['down']['status'] == 'unknown' and entries['still']['status'] == 'unknown', 'one source alone never makes a chain running or stopped'
assert seen == ['slow', 'down', 'still'] and waits == [patrol.RETRY_WAIT_S], (seen, waits)
assert patrol.read_again(chains, {'fine': entries['fine']}, wait=waits.append, read=read) == [] and len(waits) == 1, 'nothing to read again: no wait'
print('patrol: a chain that could not be checked is read once more')

# 12-22: a natural gap between two blocks (Litecoin, 15-minute limit) shows old on both sources at once; read again, it is running.
# A stall that is still there ten minutes later stays "stalled".
gap = {'threshold_min': 15, 'block': {'ok': True, 'age_minutes': 16}, 'check': {'ok': True, 'age_minutes': 16}, 'status': 'stalled'}
dead = {'threshold_min': 15, 'block': {'ok': True, 'age_minutes': 70}, 'check': {'ok': True, 'age_minutes': 70}, 'status': 'stalled'}
gc = {'gap': {'network': {'probe': 'gap'}}, 'dead': {'network': {'probe': 'dead'}}}
w2 = []
fx = patrol.read_again(gc, {'gap': gap, 'dead': dead}, wait=w2.append, read=lambda p: {'ok': True, 'age_minutes': 2 if p == 'gap' else 80})
assert fx == ['gap'] and gap['status'] == 'ok' and dead['status'] == 'stalled', (gap['status'], dead['status'])

# 31 December: Zano's block makers write their own times, so its newest block can look old while blocks are added. The height tells.
S = {'source': 'z', 'queried_at_utc': '2026-12-31T03:00:00Z'}
late = {'threshold_min': 10, 'block': {'ok': True, 'age_minutes': 14, 'height': 100, **S}, 'status': 'unknown'}
stuck = {'threshold_min': 10, 'block': {'ok': True, 'age_minutes': 14, 'height': 100, **S}, 'status': 'unknown'}
other = {'threshold_min': 10, 'block': {'ok': True, 'age_minutes': 14, 'height': 100, **S}, 'status': 'unknown'}
again = lambda p: {'ok': True, 'age_minutes': 13, 'height': 100 if p == 'stuck' else 104, 'queried_at_utc': '2026-12-31T03:10:00Z', 'source': 'y' if p == 'other' else 'z'}
rf = patrol.read_again({k: {'network': {'probe': k}} for k in ('late', 'stuck', 'other')}, {'late': late, 'stuck': stuck, 'other': other}, wait=w2.append, read=again)
assert rf == ['late'] and late['status'] == 'ok' and late['block']['rose_from']['height'] == 100, late
assert stuck['status'] == 'unknown' and 'rose_from' not in stuck['block'], 'the same height twice proves nothing'
assert other['status'] == 'unknown', 'two sources with different heights prove nothing'
print('patrol: a height that rose between two reads is a running chain, whatever its block times say')

print('patrol: a stall is called only when two reads ten minutes apart agree')
