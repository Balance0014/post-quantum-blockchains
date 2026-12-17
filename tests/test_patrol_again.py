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
