"""Every sentence written in data/pages/*.json is on its built page, in both languages. The three listing tests were written into the questions page
as a list, and the build dropped every list of that section: the data had them, the page did not, and no check looked (0.7.53).
Reads the built site (PQ_SITE)."""
import html, json, os, re, sys, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import rules  # noqa: E402
SITE = Path(os.environ.get('PQ_SITE') or ROOT / 'site')
flat = lambda t: re.sub(r'[\W_]+', '', html.unescape(t)).lower()


def texts(o, lang):
    """The words of a page's sections: each {en, zh} pair, wherever it sits."""
    if isinstance(o, dict):
        if isinstance(o.get(lang), str):
            yield o[lang]
        else:
            for k, v in o.items():
                yield from texts(v, lang)
    elif isinstance(o, list):
        for v in o:
            yield from texts(v, lang)


def lost(doc, page, lang):
    page = re.sub(r'(<wbr>)?<span class="nb-[wl]">[\[〔]<a [^>]*>(source|出处)</a>[\]〕]</span>', '', page)  # 0.7.67: the word "source" may stand between two sentences of one text
    have = flat(re.sub(r'<[^>]+>', '', re.sub(r'<(script|style)\b.*?</\1>', '', page, flags=re.S)))
    out = []
    for t in texts(doc.get('sections') or [], lang):
        # a value put in at build time ({top_n}) and a date (the page writes it its own way) split the sentence, and so does (1), which the page makes a list of; each part has to be there
        if not t.startswith('https://') and not all(flat(x) in have for x in re.split(r'\{\w+\}|\d{4}-\d\d-\d\d|[(（][1-3][)）]', re.sub(r'\[([^\]]*)\]\([^)]*\)|[*`]', r'\1', t))):
            out.append(t[:90])
    return out


class PageTexts(unittest.TestCase):
    def test_every_sentence_is_on_its_page(self):
        bad, seen = [], 0
        for f in sorted((ROOT / 'data/pages').glob('*.json')):
            doc = rules.fill_doc(json.loads(f.read_text(encoding='utf-8')))
            for lang, pre in (('en', ''), ('zh', 'zh/')):
                p = SITE / pre / doc['slug'] / 'index.html'
                self.assertTrue(p.exists(), p)
                seen += 1
                bad += [f'{pre}{doc["slug"]}/: {t}' for t in lost(doc, p.read_text(encoding='utf-8'), lang)]
        self.assertGreaterEqual(seen, 8)
        self.assertEqual(bad, [], 'written in data/pages, not on the page')

    def test_a_dropped_sentence_is_found(self):
        doc = {'sections': [{'body': [{'p': {'en': 'One is here.', 'zh': '一'}}, {'list': [{'en': 'Two is not.', 'zh': '二'}]}]}]}
        self.assertEqual(lost(doc, '<p>One <b>is</b> here.</p>', 'en'), ['Two is not.'])


    def test_no_empty_place_on_the_site(self):
        # {{stage-4.en}} is a place for a rule (scripts/rules.py); 0.7.54 first left them in every page drawn at build time
        bad = [str(f.relative_to(SITE)) for f in SITE.rglob('*') if f.suffix in ('.html', '.js', '.txt', '.json', '.xml', '.md', '.csv') and 'v' not in f.relative_to(SITE).parts[:1]
               and any(m.group(1) in rules.RULES['texts'] or m.group(1) in rules.RULES['numbers'] for m in rules.PLACE.finditer(f.read_text(encoding='utf-8')))]
        self.assertEqual(bad[:10], [], f'{len(bad)} files')


if __name__ == '__main__':
    unittest.main()
