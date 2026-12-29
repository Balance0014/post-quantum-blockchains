"""What the downloads say about themselves is what is in them (0.7.53). The API description named 69 major chains when there were 71, a last
column that had moved, and roles and a coverage value were missing from the field lists: nothing compared the words with the files.
Reads the built site (PQ_SITE)."""
import csv, json, os, re, sys, unittest
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import schema_check  # noqa: E402

SITE = Path(os.environ.get('PQ_SITE') or ROOT / 'site')
APP = (ROOT / 'scripts/site/app.js').read_text(encoding='utf-8')


def said(table, field):
    """What the data page says of a field, in English and in Chinese."""
    out = []
    for block in re.findall(rf'^  {table}: (\[\[.*\]\]),?$', APP, re.M):
        out += [t for names, t in json.loads(block) if field in re.split(r', |、', names)]
    return out


class Words(unittest.TestCase):
    def setUp(self):
        self.oas = json.loads((SITE / 'data/openapi.json').read_text(encoding='utf-8'))
        with open(SITE / 'data/chains.csv', encoding='utf-8', newline='') as f:
            r = csv.DictReader(f)
            self.cols, self.rows = r.fieldnames, list(r)
        self.docs = [json.loads(p.read_text(encoding='utf-8')) for p in sorted((SITE / 'data/chains').glob('*.json')) if p.name != 'index.json']

    def test_index_fits_its_description(self):
        idx = json.loads((SITE / 'data/chains/index.json').read_text(encoding='utf-8'))
        self.assertEqual(schema_check.errors(idx, self.oas['components']['schemas']['Index']), [])

    def test_last_column(self):
        text = self.oas['paths']['/data/chains.csv']['get']['description']
        m = re.search(r'the last one is (\w+)', text)
        self.assertTrue(m, 'the description names the last column')
        self.assertEqual(m.group(1), self.cols[-1])

    def test_no_count_written_by_hand(self):
        self.assertNotRegex(json.dumps(self.oas), r'\b\d+ (?:major |listed )?chains\b')

    def test_every_column_is_described(self):
        for c in self.cols:
            self.assertEqual(len(said('csv_rows', c)), 2, f'column {c}: described in both languages')

    def names_all(self, values, texts, what):
        self.assertGreaterEqual(len(texts), 2, what)
        for t in texts:
            self.assertEqual(sorted(v for v in values if not re.search(rf'(?<![\w-]){re.escape(v)}(?![\w-])', t)), [], f'{what}: in the files, not in "{t[:60]}…"')

    def test_values(self):
        oas_cov = self.oas['components']['schemas']['Index']['properties']['chains']['items']['properties']['coverage']['description']
        self.names_all({r['coverage'] for r in self.rows}, said('csv_rows', 'coverage') + said('fields_rows', 'coverage') + [oas_cov], 'coverage')
        self.names_all({r['default_signature'] for r in self.rows}, said('csv_rows', 'default_signature'), 'default_signature')
        schema = json.loads((SITE / 'data/schema/chain-v1.json').read_text(encoding='utf-8'))['properties']['signature_sets']['description']
        self.names_all({s['role'] for d in self.docs for s in d.get('signature_sets') or []}, said('fields_rows', 'signature_sets') + [schema], 'role')

    def test_every_value_of_every_listed_column(self):
        """A column whose cells are words from a fixed set (snake_case or lower case, at most 20 of them): every word that is in the file is in what
        the page says of the column, in both languages. security_level had no_category and audit had unknown, said nowhere (0.7.53)."""
        seen = []
        for c in self.cols:
            words = {w for r in self.rows for w in re.split(r'\s*[;|/=:]\s*', r[c]) if re.fullmatch(r'[a-z]+(?:[_-][a-z]+)*', w)}
            cells = [r[c] for r in self.rows if r[c]]
            if c in ('id', 'signature_sets') or not words or len(words) > 20 or any(not re.fullmatch(r'[\w +().,;:/=|*-]*', x) or ' ' in re.sub(r' ?[;,/|:=] ?', '', x) for x in cells):
                continue
            seen.append(c)
            self.names_all(words, said('csv_rows', c), c)
        for c in ('security_level', 'audit', 'coverage', 'migration', 'standard_status', 'default_signature', 'network_status', 'listing', 'category', 'group', 'kind', 'signatures_per_payment'):
            self.assertIn(c, seen, f'{c} is a column of fixed words and was not compared')

    def test_a_proof_is_not_a_signature(self):
        got = {r['id']: r['default_signature'] for r in self.rows}
        for d in self.docs:
            if d['stage'] == 5:
                only = bool(d.get('signature_sets')) and all(s['family'] == 'notsig' for s in d['signature_sets'])
                self.assertEqual(got[d['id']], 'proof' if only else 'post-quantum', d['id'])


if __name__ == '__main__':
    unittest.main()
