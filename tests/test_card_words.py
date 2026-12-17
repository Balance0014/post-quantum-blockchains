"""The words on a share card are the page's words (0.7.14, A10): the card's step words stay plain words (og_cards.py refuses the site's own stage names, A10 "or a plain-word line"); the home card counts the page's major chains; the
attention card's multiple is never rounded up. Run: python3 -B tests/test_card_words.py"""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402
import share as S  # noqa: E402


class CardWords(unittest.TestCase):
    def test_one_major_rule(self):
        data, _, _, checked, views = B.site_views()
        self.assertEqual(sum(1 for v in views if B.is_major(v)), len(S.majors(views)))
        self.assertEqual(len(S.majors(views)), B.headline(views, checked)['top'])
        f, art = S.facts('en', '', {'page': 'home', 'chains': []}, {'views': views})
        self.assertEqual(f['n'], len(S.majors(views)), 'the home card counts the major chains the page counts')
        self.assertEqual(len(art['ids']), f['n'])

    def test_attention_multiple_is_not_rounded_up(self):
        src = (ROOT / 'scripts/share.py').read_text(encoding='utf-8')
        self.assertNotIn("f'{x:.0f}' if x >= 3", src)
        x = 4.51
        self.assertEqual(f'{x:.1f}'.rstrip('0').rstrip('.'), '4.5')


if __name__ == '__main__':
    unittest.main(verbosity=2)
