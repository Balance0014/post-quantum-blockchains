#!/usr/bin/env python3
"""Fields of the public files are only added, never renamed or removed: the data page, data/openapi.json and data/schema/chain-v1.json promise it.
0.7.52 nearly went out without `combo`, which 0.7.51 had on nine rows. tests/public_fields.json lists every field a release has had, file by file;
one that is gone from the built site is red, and so is a new one that is not on the list yet.
  python3 -B tests/test_public_fields.py --record [folder of a built site]    adds the new ones; it never takes one off the list
A field that only some records have can go when the last fact behind it goes (a corrected row): then its line moves by hand from "fields" to
"no_record_now" with the reason, and the description has to keep it."""
import csv
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))
LIST = Path(__file__).with_name('public_fields.json')
KEY = re.compile(r'^[A-Za-z_@$][A-Za-z0-9_@$-]*$')
DAILY = re.compile(r'^(network|source-archive|attention/.*)\.json$')  # written every day by a program: a field only some records have (an error, a halt) comes and goes, so
# only those that every record has are put on the list, and none has to be put there


def names():
    """The ids used as keys: they are records, not fields."""
    ids = set()
    for f, k in (('chains.json', 'chains'), ('projects.json', 'projects'), ('sources.json', 'sources')):
        ids |= {x['id'] for x in json.loads((ROOT / 'data' / f).read_text(encoding='utf-8'))[k]}
    return ids


def walk(x, ids, at=''):
    if isinstance(x, dict):
        for k, v in x.items():
            p = f'{at}.*' if k in ids or not KEY.match(k) else f'{at}.{k}'
            yield p
            yield from walk(v, ids, p)
    elif isinstance(x, list):
        for v in x:
            yield from walk(v, ids, at + '[]')


def always(x, ids, at=''):
    """The fields every record has."""
    if isinstance(x, dict):
        rec = [v for k, v in x.items() if k in ids or not KEY.match(k)]
        out = {f'{at}.*'} | set.intersection(*(always(v, ids, at + '.*') for v in rec)) if rec else set()
        for k, v in x.items():
            if not (k in ids or not KEY.match(k)):
                out |= {f'{at}.{k}'} | always(v, ids, f'{at}.{k}')
        return out
    return set.intersection(*(always(v, ids, at + '[]') for v in x)) if isinstance(x, list) and x else set()


def fields(site, always_only=False):
    """{file: fields} of every JSON and CSV file under data/; the files of single chains count as one."""
    ids, out = names(), {}
    for f in sorted((Path(site) / 'data').rglob('*')):
        rel = f.relative_to(Path(site) / 'data').as_posix()
        if f.suffix == '.csv':
            with f.open(encoding='utf-8-sig', newline='') as h:
                out[rel] = {f'column {c}' for c in next(csv.reader(h))}
        elif f.suffix == '.json':
            doc = json.loads(f.read_text(encoding='utf-8'))
            one = re.sub(r'^(chains|attention)/(?!index\.json).*', r'\1/{id}.json', rel)
            out.setdefault(one, set()).update(always(doc, ids) if always_only and DAILY.match(rel) else walk(doc, ids))
    return out


class PublicFields(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import built
        cls.now = fields(built.site())
        cls.doc = json.loads(LIST.read_text(encoding='utf-8'))

    def test_no_field_is_gone(self):
        gone = {f: sorted(set(v) - self.now.get(f, set())) for f, v in self.doc['fields'].items()}
        self.assertEqual({f: v for f, v in gone.items() if v}, {}, 'readers of the older format would break: keep the field, or see the head of this file')

    def test_a_new_field_is_on_the_list(self):
        new = {f: sorted(v - set(self.doc['fields'].get(f, ())) - set(self.doc['no_record_now'].get(f, {}))) for f, v in self.now.items() if not DAILY.match(f)}
        self.assertEqual({f: v for f, v in new.items() if v}, {}, 'run python3 -B tests/test_public_fields.py --record')

    def test_a_field_without_a_record_says_why(self):
        self.assertEqual([k for v in self.doc['no_record_now'].values() for k, why in v.items() if len(why) < 20], [])

    def test_it_sees_a_field_that_goes(self):
        had = set(walk({'chains': [{'id': 'a', 'sig_sets': [{'scheme': 'x'}, {'scheme': 'x + y', 'combo': 'and'}]}]}, set()))
        self.assertEqual(had - set(walk({'chains': [{'id': 'a', 'sig_sets': [{'scheme': 'x'}]}]}, set())), {'.chains[].sig_sets[].combo'})


if __name__ == '__main__':
    if '--record' in sys.argv:
        import built
        rest = [a for a in sys.argv[1:] if a != '--record']
        doc = json.loads(LIST.read_text(encoding='utf-8')) if LIST.exists() else {'fields': {}, 'no_record_now': {}}
        n = 0
        for f, v in fields(rest[0] if rest else built.site(), True).items():
            old = set(doc['fields'].get(f, ()))
            n += len(v - old)
            doc['fields'][f] = sorted(old | v)
        doc['fields'] = dict(sorted(doc['fields'].items()))
        LIST.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
        print(f'{n} new, {sum(map(len, doc["fields"].values()))} in all')
    else:
        unittest.main(verbosity=1)
