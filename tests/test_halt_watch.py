"""A chain that stops is found within the hour, once; a slow block, a dead endpoint and a chain already named are not news."""
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'scripts'))
import halt_watch as H  # noqa: E402


def chain(i, interval=12, stage=4):
    return {'id': i, 'name': i.title(), 'stage': stage, 'network': {'probe': {'url': 'u/' + i}, 'block_interval_s': interval}}


def block(age):
    return {'ok': True, 'age_minutes': age, 'source': 'u', 'height': 9, 'time_utc': 'T', 'queried_at_utc': 'Q'}


def page(age, limit=10):
    return {'threshold_min': limit, 'block': block(age)}


class HaltWatch(unittest.TestCase):
    def test_a_source_without_block_times_is_given_ten_block_times(self):
        seen = {}
        c = [{'id': 'a', 'network': {'probe': {'url': 'u', 'height_only': True, 'steps': []}, 'block_interval_s': 60}},
             {'id': 'b', 'network': {'probe': {'url': 'u', 'steps': []}, 'block_interval_s': 60}}]
        H.read_all(c, read=lambda p: seen.setdefault(len(seen), p) and {'ok': True})
        self.assertEqual(sorted(p.get('wait_s', 0) for p in seen.values()), [0, 600])

    def test_compare(self):
        rows = [chain('stopped'), chain('named'), chain('back'), chain('fine'), chain('dead'), chain('slow', 600), chain('gap')]
        got = {'stopped': block(200), 'named': block(200), 'back': block(1), 'fine': block(1), 'dead': {'ok': False, 'error': 'x'}, 'slow': block(90), 'gap': block(30)}
        stored = {'stopped': page(1), 'named': page(300), 'back': page(300), 'fine': page(1), 'dead': page(1), 'slow': page(1, 60), 'gap': page(1)}
        self.assertEqual(H.compare(rows, got, stored), (['stopped'], ['named'], ['back'], ['dead']))

    def test_page_without_a_reading(self):
        self.assertEqual(H.compare([chain('a')], {'a': block(500)}, {'a': {'threshold_min': 10, 'block': {'ok': False}}})[0], ['a'])

    def test_watched(self):
        no_probe = {**chain('n'), 'network': {}}
        self.assertEqual([c['id'] for c in H.watched([chain('a', stage=3), chain('b'), no_probe, chain('c', stage=5)])], ['b', 'c'])

    def test_one_dead_endpoint_stops_nothing(self):
        def read(p):
            if p['url'] == 'u/a':
                raise OSError('HTTP 500')
            return block(1)
        got = H.read_all([chain('a'), chain('b')], read)
        self.assertEqual((got['a']['ok'], got['b']['ok']), (False, True))

    def test_issues_open_once_and_stay_until_a_person_read_the_page(self):
        calls = []

        def call(*a):
            calls.append(a)
            return json.dumps([{'number': 7, 'title': H.TITLE + 'Named'}, {'number': 8, 'title': H.TITLE + 'Back'}, {'number': 9, 'title': 'Scheduled run failing: x'}])
        H.issues({'halted': [{'name': n, **{k: block(200)[k] for k in ('source', 'height', 'time_utc', 'age_minutes', 'queried_at_utc')}} for n in ('Stopped', 'Named')],
                  'running': ['Back', 'Fine']}, 'run', call)
        self.assertEqual([(c[1], c[3] if c[1] == 'create' else c[2]) for c in calls[1:]], [('create', H.TITLE + 'Stopped'), ('edit', '8'), ('comment', '8')])
        self.assertEqual(calls[2][4], H.BACK + 'Back')


if __name__ == '__main__':
    unittest.main()
