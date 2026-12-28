"""The publication gate must reject wrong machine data even when the site checks are advisory."""
import copy
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'scripts'))
import patrol_check as C


class PatrolCheck(unittest.TestCase):
    def setUp(self):
        # Use the committed data as it exists in this checkout, including all real probe configs.
        self.base = {p: Path(p).read_bytes() for p in (C.CHAINS, C.NET, C.MARKET)}
        self.readings = {p: json.loads(raw) for p, raw in self.base.items()}

    def check(self, path=None, bad=None):
        def git(*args):
            return (path or C.NET).encode() + b'\0' if args[0] == 'diff' else self.base[args[1].split(':', 1)[1]]

        def read(p):
            name = str(p)
            return bad if name == path and bad is not None else json.dumps(self.readings[name]).encode()

        with patch.object(C, 'git', side_effect=git), patch.object(Path, 'read_bytes', read):
            C.check()

    def test_current_readings_pass(self):
        self.check()

    def test_height_cannot_roll_back_even_with_consistent_samples(self):
        url = 'https://rpc.example'
        time = '2026-12-28T00:00:00Z'
        old = {'ok': True, 'source': url, 'height': 100}
        new = {**old, 'height': 99, 'heights_seen': [99], 'reads': 2, 'age_minutes': 0,
               'queried_at_utc': time, 'time_utc': time}
        with self.assertRaisesRegex(ValueError, 'block height went back'):
            C.check_block('test chain', new, {'url': url}, old, C.stamp(time))

    def test_a_different_chains_data_cannot_be_copied_in(self):
        net = self.readings[C.NET]['chains']
        net['ethereum']['block'] = copy.deepcopy(net['bnb-chain']['block'])
        with self.assertRaisesRegex(ValueError, 'wrong source'):
            self.check()

    def test_the_right_rpc_url_can_answer_for_the_wrong_chain(self):
        probe = {'preset': 'evm', 'url': 'https://rpc.example'}
        with patch.object(C.patrol, 'http', return_value=('{"result":"0x38"}', {})):
            with self.assertRaisesRegex(C.patrol.WrongChain, 'expected chain 1, got 56'):
                C.patrol.read_probe(C.patrol.identified_probe('ethereum', probe))

    def test_one_chain_that_went_back_does_not_stop_the_others(self):
        was = {'ok': True, 'source': 'https://rpc.example', 'height': 100}
        new = {**was, 'height': 99, 'queried_at_utc': '2026-12-28T00:00:00Z'}
        got = C.patrol.not_lower(new, was)
        self.assertFalse(got['ok'])
        self.assertIn('below 100', got['error'])
        self.assertIs(C.patrol.not_lower({**new, 'height': 101}, was)['ok'], True)
        self.assertIs(C.patrol.not_lower(new, {'ok': False, 'source': was['source']})['ok'], True)   # a day after the failed read a restarted chain counts again
        entries = {'x': {'block': got, 'status': 'unknown', 'threshold_min': 10}}
        C.patrol.read_again({'x': {'network': {'probe': {'url': was['source']}}}}, entries, wait=lambda s: None,
                            read=lambda p: dict(new), last=lambda cid, slot: was)
        self.assertFalse(entries['x']['block']['ok'])
        C.check_block('x', got, {'url': was['source']}, was, C.stamp('2026-12-28T00:00:00Z'))

    def test_a_truncated_file_cannot_be_published(self):
        with self.assertRaisesRegex(ValueError, 'data/market_cap.json'):
            self.check(C.MARKET, b'{"coins": [')

    def test_the_patrol_cannot_change_a_stage(self):
        row = self.readings[C.CHAINS]['chains'][0]
        row['stage'] = (row['stage'] + 1) % 6
        with self.assertRaisesRegex(ValueError, 'including the stage'):
            self.check(C.CHAINS)


if __name__ == '__main__':
    unittest.main()
