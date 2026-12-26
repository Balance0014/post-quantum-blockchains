"""The address page's "Do I need to do anything today?" never disagrees with the chain's own page (0.7.41).

It said "No. Dash has nothing to switch to yet" to someone whose Dash address had been spent from, one press away from a page that said
"Dash's own advice is ... to move coins off any address already spent from". Every line now is the chain's own record, word for word
(data/holders.json, "action"), and this test reads all of them in both languages. When it fails after a change of data: choose the
words again in data/pages/quantum-address-check.json, "act"; until then the page shows the whole record.

Run: python3 tests/test_address_today.py
"""
import copy
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402

DOC = json.loads((ROOT / 'data/pages/quantum-address-check.json').read_text(encoding='utf-8'))
HOLD = json.loads((ROOT / 'data/holders.json').read_text(encoding='utf-8'))
ASKS = {'en': re.compile(r"\brecommends\b|'s own advice|\bask(?:s)? (?:you|holders) to move\b"), 'zh': re.compile('建议|请你')}  # its developers want holders to do something
QUIET = {'en': re.compile(r'^(?:Nothing|There is no(?:thing| post-quantum step)|No\b)'), 'zh': re.compile('^(?:现在(?:什么都)?不用|目前不用|主网上尚无|现在不需要)')}  # they want nothing


def wrong(doc):
    """Every line that is not the chain's own words, or whose short answer says the opposite of them."""
    ids, bad = {**{a: x['id'] for a, x in doc['chains'].items()}, **doc['own']}, []
    for a, i in ids.items():
        for lang in ('en', 'zh'):
            action, act = HOLD[i]['action'][lang], doc['act'].get(a, {})
            pick = {k: (v[lang] if lang in v else {n: t[lang] for n, t in v.items()}) for k, v in act.items()}
            step = B.holder_step(pick, action, lang)
            if step.get('b') == '':
                bad.append(f'{a} {lang}: not the words of its record any more: {action}')
                continue
            for state in ('yes', 'no', ''):
                s = {**step, **step.get(state, {})}
                b, no = s.get('b', doc['ui']['today']['b'][lang]), re.compile(r'^(?:No\b|不用)')
                if state == 'yes' and ASKS[lang].search(action) and (no.match(b) or not ASKS[lang].search(b + s['t'])):
                    bad.append(f'{a} {lang}: its developers ask for something and the page says "{b} {s["t"]}"')
                if QUIET[lang].match(action) and not ASKS[lang].search(action) and not no.match(b):
                    bad.append(f'{a} {lang}: nothing is asked and the page says "{b}"')
    return bad


class Today(unittest.TestCase):
    def test_every_chain_in_both_languages(self):
        self.assertEqual(set(DOC['act']), set(DOC['chains']) | set(DOC['own']))
        self.assertGreaterEqual(len(DOC['act']), 32)
        self.assertEqual(wrong(DOC), [])

    def test_the_check_sees_what_went_wrong(self):
        """The two of 26 December, and a record that changed."""
        for a, change in (('dash', lambda x: x.pop('yes')), ('ton', lambda x: x.pop('b')), ('btc', lambda x: x['t'].update(en='You should move your coins now.')), ('trx', lambda x: x.update(b={'en': 'Yes.', 'zh': '要。'}))):
            doc = copy.deepcopy(DOC)
            change(doc['act'][a])
            self.assertTrue(any(x.startswith(a) for x in wrong(doc)), a)

    def test_a_record_that_changed_is_shown_whole(self):
        self.assertEqual(B.holder_step({'t': 'Old words.'}, 'New words. All of them.', 'en'), {'t': 'New words. All of them.', 'b': ''})
        self.assertEqual(B.holder_step({}, 'New words.', 'en'), {'t': 'New words.', 'b': ''})

    def test_the_chains_with_their_own_way_to_write_an_address(self):
        """The script reads the same short names as the page has rows for, and none of them is one of the 25."""
        js = (ROOT / 'scripts/site/address.js').read_text(encoding='utf-8')
        self.assertEqual(sorted(json.loads(re.search(r'const OWN = (\[[^\]]*\])', js).group(1))), sorted(DOC['own']))
        self.assertFalse(set(DOC['own']) & set(DOC['chains']))
        self.assertLessEqual(set(DOC['own'].values()), set(DOC['evm']))


if __name__ == '__main__':
    unittest.main(verbosity=2)
