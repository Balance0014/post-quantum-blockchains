"""The site has one contact address: MAIL in scripts/site/app.js (0.7.28).

Every page that offers plain email draws it from that constant. The issue forms are plain YAML and cannot read it, so they repeat it; this
fails when a form, a script or a page source names any other address, so a change of address is one constant plus the forms this lists.

  python3 -B tests/test_contact_mail.py
"""
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP = ROOT / 'scripts' / 'site' / 'app.js'
ADDR = re.compile(r'[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}', re.I)
# addresses that are not a way to reach us: the commit identity GitHub hides, placeholders in examples, the Unicode of an @handle
NOT_CONTACT = re.compile(r'noreply|example\.(?:com|org)|users\.noreply\.github\.com', re.I)


class ContactMail(unittest.TestCase):
    def test_one_address(self):
        m = re.search(r'const MAIL = "([^"]+)"', APP.read_text(encoding='utf-8'))
        self.assertIsNotNone(m, 'app.js lost its MAIL constant')
        mail = m.group(1)
        files = [*sorted((ROOT / '.github' / 'ISSUE_TEMPLATE').glob('*.yml')), *sorted((ROOT / 'scripts').rglob('*.py')), *sorted((ROOT / 'scripts' / 'site').glob('*.js'))]
        bad, forms = [], 0
        for f in files:
            t = f.read_text(encoding='utf-8')
            for a in set(ADDR.findall(t)):
                if NOT_CONTACT.search(a) or a == mail:
                    continue
                bad.append(f'{f.relative_to(ROOT)}: {a}')
            forms += f.parent.name == 'ISSUE_TEMPLATE' and mail in t
        self.assertEqual(bad, [], f'one contact address, {mail} (MAIL in app.js); these name another:\n' + '\n'.join(bad))
        self.assertGreater(forms, 0, 'no issue form offers the email any more')
        self.assertEqual(APP.read_text(encoding='utf-8').count(mail), 1, 'app.js names the address outside MAIL: use the constant')


if __name__ == '__main__':
    unittest.main(verbosity=2)
