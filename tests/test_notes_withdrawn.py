#!/usr/bin/env python3
"""/notes/ was withdrawn in 0.7.3: scripts/validate.py (notes_errors) passes a site whose only pages under /notes/ are the
four redirect pages to the edge case, and fails note data in data/notes/, a content page under /notes/, a redirect page
that can be indexed, and a /notes/ address in the sitemap. Runs offline on fixtures, then on the real source data:

  python3 -B tests/test_notes_withdrawn.py
"""
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import validate as V  # noqa: E402

O = 'https://balance0014.github.io/post-quantum-blockchains/'


def redirect(lang, noindex=True):
    to = ('zh/' if lang == 'zh' else '') + 'edge-cases/#lattice-2026-11-30'
    robots = '<meta name="robots" content="noindex">' if noindex else ''
    return (f'<!doctype html><html><head><meta charset="utf-8">{robots}'
            f'<meta http-equiv="refresh" content="0; url=/post-quantum-blockchains/{to}"><link rel="canonical" href="{O}{to}">'
            f'<title>t</title></head><body><p>Withdrawn: <a href="/post-quantum-blockchains/{to}">the edge case</a></p></body></html>\n')


class NotesWithdrawn(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name) / 'repo'
        (self.root / 'data/pages').mkdir(parents=True)
        (self.root / 'data/pages/edge-cases.json').write_text(json.dumps({'slug': 'edge-cases'}), encoding='utf-8')
        self.site = Path(self.tmp.name) / 'site'
        for rel in V.NOTES_REDIRECT_PAGES:
            f = self.site / rel / 'index.html'
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_text(redirect('zh' if rel.startswith('zh/') else 'en'), encoding='utf-8')
        (self.site / 'sitemap.xml').write_text(f'<urlset><url><loc>{O}edge-cases/</loc></url></urlset>\n', encoding='utf-8')

    def tearDown(self):
        self.tmp.cleanup()

    def errors(self):
        return V.notes_errors(self.root, self.site)

    def test_four_redirect_pages_pass(self):
        self.assertEqual(self.errors(), [])

    def test_note_data_fails(self):
        (self.root / 'data/notes').mkdir()
        (self.root / 'data/notes/some-event-2027-01-01.json').write_text('{}', encoding='utf-8')
        self.assertTrue(any('data/notes/some-event-2027-01-01.json' in e for e in self.errors()), self.errors())

    def test_text_page_with_the_slug_fails(self):
        (self.root / 'data/pages/notes.json').write_text(json.dumps({'slug': 'notes'}), encoding='utf-8')
        self.assertTrue(any('data/pages/notes.json' in e for e in self.errors()), self.errors())

    def test_new_note_page_fails(self):
        f = self.site / 'notes/another-note-2027-01-01/index.html'
        f.parent.mkdir(parents=True)
        f.write_text(redirect('en'), encoding='utf-8')
        self.assertTrue(any('notes/another-note-2027-01-01/index.html' in e for e in self.errors()), self.errors())

    def test_content_at_an_old_address_fails(self):
        (self.site / 'zh/notes/index.html').write_text('<!doctype html><html><body><main><h1>事件解读</h1><p>正文</p></main></body></html>', encoding='utf-8')
        errs = self.errors()
        self.assertTrue(any(e.startswith('zh/notes/index.html: a redirect page needs noindex') for e in errs), errs)
        self.assertTrue(any(e.startswith('zh/notes/index.html: a redirect page has one line') for e in errs), errs)

    def test_indexable_redirect_fails(self):
        (self.site / 'notes/index.html').write_text(redirect('en', noindex=False), encoding='utf-8')
        self.assertEqual(self.errors(), ['notes/index.html: a redirect page needs noindex'])

    def test_sitemap_with_notes_fails(self):
        (self.site / 'sitemap.xml').write_text(f'<urlset><url><loc>{O}notes/</loc></url></urlset>\n', encoding='utf-8')
        self.assertTrue(any('sitemap.xml' in e for e in self.errors()), self.errors())

    def test_real_source_data(self):
        self.assertEqual(V.notes_errors(), [])


if __name__ == '__main__':
    unittest.main(verbosity=2)
