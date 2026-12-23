"""Polkadot and Kusama give no block time beside the height; the patrol must read the block's own time, not the time of its own first read.

0.7.30 took the first of two reads two minutes apart as the block's time, so the page was up to two minutes off (12-23: 11:27:56 for a block of 11:29:54)."""
import datetime
import json
import sys
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import patrol


class SubstrateTime(unittest.TestCase):
    def test_time_and_height_come_from_the_same_block(self):
        asked = []

        def http(url, method='GET', body=None, headers=None):
            asked.append((body['method'], body['params']))
            r = {'chain_getBlockHash': '0xabc', 'chain_getHeader': {'number': '0x20d6d26'}, 'state_getStorage': '0xe0fc17a3a2010000'}[body['method']]
            return json.dumps({'jsonrpc': '2.0', 'id': 1, 'result': r}), {}
        with mock.patch.object(patrol, 'http', http):
            height, when = patrol.latest_block({'preset': 'substrate', 'url': 'https://node.example'})
        self.assertEqual(height, 0x20d6d26)
        self.assertEqual(when, datetime.datetime(2026, 12, 23, 13, 29, 48, tzinfo=datetime.timezone.utc))
        self.assertEqual(asked[1][1], ['0xabc'], 'the header is not of the block whose hash was read')
        self.assertEqual(asked[2][1], [patrol.SUBSTRATE_NOW, '0xabc'], 'the time is not read at the same block as the height')

    def test_the_substrate_chains_use_it(self):
        chains = {c['id']: c for c in json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']}
        for i in ('polkadot', 'kusama'):
            self.assertEqual(chains[i]['network']['probe'].get('preset'), 'substrate', i)


if __name__ == '__main__':
    unittest.main()
