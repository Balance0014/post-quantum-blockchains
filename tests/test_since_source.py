"""0.7.39: a row of the signature table may name the page that proves its day (since_source), apart from the row's source, which is mostly
the code. It must be a second address, stand in the chain's evidence, and be read by the archive of sources and the dead-link check."""
import copy
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import source_archive  # noqa: E402

URL = 'https://example.org/the-day-it-went-live'


class SinceSource(unittest.TestCase):
    def setUp(self):
        self.chains = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']

    def test_the_archive_reads_it(self):
        c = copy.deepcopy(next(c for c in self.chains if c.get('sig_sets')))
        c['sig_sets'][0]['since_source'] = URL
        self.assertIn(URL, source_archive.source_urls([c]))

    def test_the_evidence_list_carries_every_one(self):
        import build_site as B
        views = {v['id']: v for v in [*B.site_views()[4], *B.site_all()[5]]}
        want = [(c['id'], r['since_source']) for c in self.chains for r in c.get('sig_sets') or [] if r.get('since_source')]
        self.assertEqual([w for w in want if w[1] not in {s['url'] for s in views[w[0]]['sources']}], [])

    def test_the_validator_asks_for_a_second_address(self):
        text = (ROOT / 'scripts/validate.py').read_text(encoding='utf-8')
        self.assertTrue(re.search(r"require\(r\['since_source'\]!=r\['source'\]", text))

    def test_the_table_links_it(self):
        text = (ROOT / 'scripts/site/app.js').read_text(encoding='utf-8')
        self.assertIn('srcLink(r.since_source, L("sigs_ds"))', text)


if __name__ == '__main__':
    unittest.main()
