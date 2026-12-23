"""Every file a reader can download gives the same chains the same listing status (0.7.31): chains.json, chains.csv, data/chains/<id>.json and the
count on the home page. Before, chains.json still said "watch" for chains that the listing rule already counts.

Run: python3 -B tests/test_listing_status_files.py   (PQ_SITE=<built site folder> reuses a build)"""
import csv
import io
import json
import unittest

from test_chain_slots import Built
import listing as LST


class Status(Built):
    def test_all_files_say_the_same(self):
        js = {c['id']: c['listing']['status'] for c in json.loads(self.html('data/chains.json'))['chains']}
        rows = {r['id']: r['listing'] for r in csv.DictReader(io.StringIO(self.html('data/chains.csv').lstrip('\ufeff')))}
        self.assertEqual(js, rows)
        self.assertEqual({i for i, s in js.items() if s == 'listed'}, {c['id'] for c in LST.listed(self.chains)})
        for i, s in js.items():
            self.assertEqual(json.loads(self.html(f'data/chains/{i}.json'))['listing']['status'], s, i)

    def test_nothing_of_our_record_is_lost(self):
        js = {c['id']: c for c in json.loads(self.html('data/chains.json'))['chains']}
        for c in self.chains:
            self.assertEqual({k: v for k, v in js[c['id']].items() if k != 'listing'}, {k: v for k, v in c.items() if k != 'listing'}, c['id'])
            self.assertLessEqual(set(c.get('listing') or {}), set(js[c['id']]['listing']), c['id'])


if __name__ == '__main__':
    unittest.main()
