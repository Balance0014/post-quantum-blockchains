"""12-31: QRL's block could not be read for seven days and no issue said so. A second day in a row is an issue; a looked-at chain has a day to look again."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'scripts'))
import patrol  # noqa: E402
import unread  # noqa: E402

fail = lambda **k: {'status': 'unknown', 'block': {'ok': False, 'source': 'https://a.example', 'error': 'HTTP 403'}, **k}
day1 = fail()
patrol.keep_unread(day1, {'status': 'ok'}, '2026-12-24', '2026-12-23')
assert day1['unread'] == {'block': '2026-12-24'}
day2 = fail(code={'repo': 'a/b', 'error': 'HTTP 404'})
patrol.keep_unread(day2, day1, '2026-12-25', '2026-12-24')
assert day2['unread'] == {'block': '2026-12-24', 'code': '2026-12-25'}, day2
same = fail()
patrol.keep_unread(same, fail(), '2026-12-25', '2026-12-24')
assert same['unread'] == {'block': '2026-12-24'}, 'a file written before this rule: the failure it holds counts from its own day'
good = {'status': 'ok', 'block': {'ok': True}}
patrol.keep_unread(good, day2, '2026-12-26', '2026-12-25')
assert 'unread' not in good, 'one good read ends the row'
w = {'status': 'ok', 'watch': {'PR 1': {'state': 'error: HTTP 404'}}, 'code_also': [{'repo': 'a/c', 'error': 'x'}]}
assert patrol.not_read(w) == ['code a/c', 'watch PR 1']

net = lambda d, e: {'checked_at_utc': d + 'T03:00:00Z', 'chains': {'a': e}}
chain = lambda **n: [{'id': 'a', 'network': n}]
assert unread.overdue(net('2026-12-24', day1), chain()) == [], 'one day is not yet an issue'
rows = unread.overdue(net('2026-12-25', day2), chain())
assert [r[:4] for r in rows] == [('a', 'block', '2026-12-24', 2)], rows
assert 'HTTP 403' in unread.text(rows) and unread.text([]) == ''
seen = {'unread': {'en': 'x', 'zh': 'y', 'until': '2027-01-14'}}
assert unread.overdue(net('2027-01-14', day1), chain(**seen)) == [] and unread.overdue(net('2027-01-15', day1), chain(**seen)), 'listed again after its day'

h = iter([5, 5, 5, 6])
slept = []
patrol.latest_block, patrol.time.sleep = (lambda p: (next(h), None)), slept.append
r = patrol.read_height_only({'url': 'u', 'wait_s': 600})
assert r['ok'] and r['height'] == 6 and slept == [patrol.HEIGHT_ONLY_STEP_S] * 3, 'the wait ends with the next block'
assert patrol.iso(patrol.parse_time('Dec 30, 2026, 6:42:05 PM', 'en_utc')) == '2026-12-30T18:42:05Z'
print('OK')
