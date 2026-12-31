#!/usr/bin/env python3
"""One standard for every chain (0.7.64, 31 December 2026: "not one standard for one chain and another for the next"). Whatever a page says about chains,
it counts and words it the same way for each: upgrading or native, listed or pending, with a company behind it or without. A difference has a reason, and
the reason is written down here; one without a reason stops the build.

  python3 -B tests/test_one_standard.py
"""
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import listing as LS  # noqa: E402
import sigline as SGL  # noqa: E402


def data(p):
    return json.loads((ROOT / p).read_text(encoding='utf-8'))


CHAINS = data('data/chains.json')['chains']
LISTED = [c for c in CHAINS if not LS.is_watch(c)]
# a listed chain without a count of posts on X: why, and until when
NOT_COUNTED = {'multiversx': ('missed when it was listed; counted with the next count', '2027-01-04')}
# chains with a rule of their own in the programs that choose or order what is shown: none (a fixed place for one chain was taken out on 31 December 2026)
CHOOSERS = ('scripts/site/say.js', 'scripts/site/cards.js', 'scripts/site/news.js', 'scripts/xcount.py', 'scripts/rank.py')


class OneStandard(unittest.TestCase):
    def test_every_listed_chain_is_counted_on_x(self):
        have, rel = set(data('data/attention/x_community.json')['chains']), data('data/release.json')['published_on']
        for c in LISTED:
            if c['id'] not in have:
                why, until = NOT_COUNTED.get(c['id'], ('no reason given', ''))
                self.assertLessEqual(rel, until, f"{c['id']}: {why}")
        self.assertEqual(set(NOT_COUNTED) & have, set(), 'counted now: take it off the list')

    def test_the_same_kind_of_account_has_the_same_label(self):
        """An account of the project, or of somebody who works for its foundation, is "Official" on every chain; four chains' accounts said "Community"."""
        for c in CHAINS:
            for x in c.get('x_talk') or []:
                r = x['relation']['en']
                if x['role'] == 'community' and re.search(r"\bmain X account\b|\bofficial (X )?account\b|\bat the [A-Z][\w ]* Foundation\b", r):
                    self.assertIn('community', r.lower(), f"{c['id']}: {x['who']}: {r}")

    def test_testnet_means_a_testnet_we_checked(self):
        """Stage 3 is a signature seen on the chain's public testnet. Below it the page may not say "Testnet" as if it were checked."""
        holders = data('data/holders.json')
        for c in CHAINS:
            if c['stage'] < 3 and c['id'] in holders:
                for i, lang in enumerate(('zh', 'en')):
                    self.assertNotIn(SGL.LABEL['testnet'][i], [k for k, _ in SGL.items(c, holders[c['id']], lang)], c['id'])

    def test_no_program_that_chooses_or_orders_names_a_chain(self):
        ids = {c['id'] for c in CHAINS}
        for p in CHOOSERS:
            text = re.sub(r'/\*.*?\*/', '', (ROOT / p).read_text(encoding='utf-8'), flags=re.S)
            text = '\n'.join(ln for ln in text.split('\n') if not ln.strip().startswith('#'))
            self.assertEqual(sorted(ids & set(re.findall(r"""['"]([a-z0-9-]{3,})['"]""", text))), [], p)

    def test_a_value_has_a_source_of_its_own(self):
        """Consensus, issuance, cap and burning: a new value comes with its source, and "Not verified" with the pages we looked in. The ones that have none yet are on a list that only gets shorter."""
        econ, old = data('data/token-economics.json'), data('tests/no_source_yet.json')
        econ = econ.get('chains', econ)
        for f in ('consensus', 'issuance', 'supply_cap', 'burn'):
            now = {c['id'] for c in CHAINS if (e := econ.get(c['id'])) and e.get(f) not in (None, '') and not any(x.get('field') == f for x in (e.get('evidence') or []) + (e.get('searched') or [] if e[f] == 'unverified' else []))}
            self.assertEqual(sorted(now - set(old[f])), [], f'{f}: no source')
            self.assertEqual(sorted(set(old[f]) - now), [], f'{f}: has a source now, take it off tests/no_source_yet.json')


if __name__ == '__main__':
    unittest.main(verbosity=1)
