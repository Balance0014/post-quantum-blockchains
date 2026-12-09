"""Browser tests must not hard-code what the daily patrol changes (12-10: pages.spec expected NEAR's "next chain" to be
Litecoin; the 2026-12-09 patrol moved the market-cap ranks, the next chain became Canton Network, and every open PR went
red while the page was right).

The patrol rewrites market-cap ranks, and with them the default order, every chain's neighbours and the ranked counts. So
a test that follows a link picked by position (the next or previous chain, the Nth row, the first row) reads where it
landed from the page or the data, never as a fixed chain address; and no test asserts a count equal to today's number of
chains, of ranked chains or of chains in a group. Chains opened by name (a search for "bitcoin") do not move and may be
named. Run on another copy with PQ_ROOT=<dir>."""
import json
import os
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(os.environ.get('PQ_ROOT') or Path(__file__).resolve().parents[1])
SPECS = sorted((ROOT / 'tests/e2e').glob('*.js'))
# a click on a link chosen by its position, not its name
POSITIONAL = re.compile(r"(cn-s\.(next|prev)|\.(nth)\(\d+\)|tr\.row[^)]*\)\.first\(\))[^;]*\.click\(")
# a fixed chain address in a check: /chains\/litecoin\/$/ or 'chains/litecoin/'
FIXED_CHAIN = re.compile(r"chains\\?/([a-z0-9-]+)\\?/")
CHECK = re.compile(r"\.(toMatch|toHaveURL|toBe|toEqual|toContain)\(|waitForURL\(")  # a line that checks where the page is
WINDOW = 8  # lines after the click that check where it landed
COUNT = re.compile(r"\.(toHaveCount|toBe|toEqual)\((\d+)\)")


def daily_counts():
    chains = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
    ranked = [c for c in chains if c.get('mcap_rank') is not None]
    out = {len(chains): 'chains listed', len(ranked): 'chains with a market-cap rank'}
    for cat in {c.get('category') for c in chains} - {None}:
        out.setdefault(len([c for c in ranked if c.get('category') == cat]), f'ranked chains in {cat}')
    return {n: why for n, why in out.items() if n > 20}  # small numbers are page constants (20 rows, 8 on a phone)


def problems(files=SPECS, counts=None):
    counts = daily_counts() if counts is None else counts
    out = []
    for f in files:
        lines = f.read_text(encoding='utf-8').splitlines()
        for i, line in enumerate(lines):
            if POSITIONAL.search(line):
                for j in range(i + 1, min(i + 1 + WINDOW, len(lines))):
                    m = FIXED_CHAIN.search(lines[j])
                    if m and '${' not in lines[j] and CHECK.search(lines[j]):
                        out.append(f'{f.name}:{j + 1}: lands on the fixed chain "{m.group(1)}" after a click by position '
                                   f'(line {i + 1}); read the expected chain from the page or the data')
            for m in COUNT.finditer(line):
                n = int(m.group(2))
                if n in counts:
                    out.append(f'{f.name}:{i + 1}: {m.group(0)} is today\'s number of {counts[n]}; count it from the data')
    return out


class NoDailyValues(unittest.TestCase):
    def test_the_browser_tests(self):
        bad = problems()
        self.assertEqual(bad, [], '\n'.join(bad))

    def test_the_old_neighbour_check_fails(self):
        old = ROOT / 'tests' / '_old_neighbour.spec.js'
        old.write_text("    await nav.locator('a.cn-s.next').click();\n    await expect(page.locator('nav.cnav')).toBeAttached();\n"
                       "    expect(pathOf(page)).toMatch(/chains\\/litecoin\\/$/);\n", encoding='utf-8')
        try:
            self.assertEqual(len(problems([old], counts={})), 1)
        finally:
            old.unlink()

    def test_a_count_of_todays_chains_fails(self):
        n = next(iter(daily_counts()))
        old = ROOT / 'tests' / '_old_count.spec.js'
        old.write_text(f"    await expect(rows(page)).toHaveCount({n});\n", encoding='utf-8')
        try:
            self.assertEqual(len(problems([old])), 1)
        finally:
            old.unlink()

    def test_a_search_by_name_passes(self):
        ok = ROOT / 'tests' / '_by_name.spec.js'
        ok.write_text("    await page.locator('#q').press('Enter');\n    await expect(page).toHaveURL(/chains\\/solana\\/$/);\n"
                      "    const row = page.locator('#tbody tr.row').nth(25);\n    await row.locator('a').first().click();\n"
                      "    await page.waitForURL(`**/chains/${id}/`);\n", encoding='utf-8')
        try:
            self.assertEqual(problems([ok], counts={}), [])
        finally:
            ok.unlink()


if __name__ == '__main__':
    sys.exit(unittest.main(verbosity=2))
