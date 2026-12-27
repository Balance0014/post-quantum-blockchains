"""The address page says whether an address's public key is public and which stage the chain is at, and gives no advice (0.7.45; until then
it answered "Do I need to do anything today?").

Run: python3 tests/test_address_today.py
"""
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOC = json.loads((ROOT / 'data/pages/quantum-address-check.json').read_text(encoding='utf-8'))


class Today(unittest.TestCase):
    def test_the_page_gives_no_advice(self):
        """0.7.45: the check says whether the public key is public and which stage the chain is at, and nothing about what to do."""
        self.assertFalse({'today', 'do', 'd'} & set(DOC['ui']) | {'act'} & set(DOC))
        said = json.dumps([DOC[k] for k in ('title', 'desc', 'lede', 'ui', 'sections')], ensure_ascii=False)
        self.assertNotRegex(said, r'(?i)what you can do|do I need to do|你可以做什么|今天要不要动')

    def test_the_chains_with_their_own_way_to_write_an_address(self):
        """The script reads the same short names as the page has rows for, and none of them is one of the 25."""
        js = (ROOT / 'scripts/site/address.js').read_text(encoding='utf-8')
        self.assertEqual(sorted(json.loads(re.search(r'const OWN = (\[[^\]]*\])', js).group(1))), sorted(DOC['own']))
        self.assertFalse(set(DOC['own']) & set(DOC['chains']))
        self.assertLessEqual(set(DOC['own'].values()), set(DOC['evm']))


if __name__ == '__main__':
    unittest.main(verbosity=2)
