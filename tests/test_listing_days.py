"""Nothing about the 90 days goes false by itself, and the patrol names each pending chain whose day has come (0.7.30).

On 20 December 2026 Splendor Quantum's page still said "less than 90 days ago". A pending chain's texts now give dates, never an age
against today; what is missing is our check, possible from `eligible_on`, and that is as true the day before as the day after.

  python3 -B tests/test_listing_days.py
"""
import json
import sys
import tempfile
import unittest
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import intake  # noqa: E402
import listing  # noqa: E402
import rules  # noqa: E402

CHAINS = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
HOLDERS = json.loads((ROOT / 'data/holders.json').read_text(encoding='utf-8'))
# the note as it was published until 23 December 2026
SPLENDOR = {'en': 'The repository states the chain was re-minted on 21 September 2026, less than 90 days ago; it also states there is no third-party audit.',
            'zh': '仓库说明该链于 2026 年 9 月 21 日重新铸造，不满 90 天；仓库也写明没有第三方审计。'}


def pending(**kw):
    return {'id': 'x', 'name': 'X', 'listing': {'status': 'watch', 'since': '2026-12-17', 'missing': ['mainnet_90d'], 'eligible_on': '2026-12-20',
                                                'note': {'en': 'Mainnet started on 21 September 2026.', 'zh': '主网 2026 年 9 月 21 日上线。'}, **kw}}


class Days(unittest.TestCase):
    def test_the_old_splendor_note_is_refused_in_both_languages(self):
        bad = listing.age_errors([pending(note=SPLENDOR)])
        self.assertEqual([b.split(':')[0] for b in bad], ['x.listing.note.en', 'x.listing.note.zh'])

    def test_other_ways_to_say_it_are_refused_and_dates_and_periods_are_not(self):
        for t in ('The mainnet is younger than 90 days.', 'Mainnet is 40 days old.', 'It has run under 90 days.', 'It started 12 days ago.', '主网未满 90 天。', '主网还不到90天。', '主网 40 天前上线。', '主网已满 90 天。'):
            self.assertTrue(listing.age_errors([pending(note={'en': t, 'zh': t})]), t)
        for t in ('Mainnet started on 21 September 2026.', 'It starts the 90-day 1:1 migration window.', '发布后开始 90 天 1:1 迁移期。', '主网 2026 年 9 月 21 日上线。'):
            self.assertEqual(listing.age_errors([pending(note={'en': t, 'zh': t})]), [], t)

    def test_no_pending_chain_states_an_age_today(self):
        self.assertEqual(listing.age_errors(CHAINS, HOLDERS), [])

    def test_the_labels_say_what_we_have_not_checked_and_the_page_never_compares_the_date_with_today(self):
        self.assertIn('Our check', listing.LABELS['mainnet_90d']['en']); self.assertIn('由我们核实', listing.LABELS['mainnet_90d']['zh'])
        js = rules.fill_js((ROOT / 'scripts/site/app.js').read_text(encoding='utf-8'))  # as it is served
        for want in ('mainnet_90d: "Our check that mainnet has run for 90 days in a row"', 'mainnet_90d: "由我们核实主网已连续运行满 90 天"'):
            self.assertIn(want, js)
        self.assertNotRegex(js, r'eligible_on\s*(?:<|>)', 'a page that compares the date with its own build date is wrong until the next build')

    def test_the_patrol_names_a_chain_from_its_day_on_and_not_before(self):
        for c in listing.watching(CHAINS):
            on = c['listing'].get('eligible_on')
            if not on:
                continue
            d = date.fromisoformat(on)
            for day, want in ((d - timedelta(days=1), False), (d, True), (d + timedelta(days=5), True)):
                said = any(f"({c['id']}): its mainnet could reach 90 days on {on}" in x for x in intake.review_lines(day))
                self.assertEqual(said, want, (c['id'], day))
        self.assertEqual([c['id'] for c in listing.due([pending()], '2026-12-23')], ['x'])

    def test_the_reminder_is_written_even_when_github_cannot_be_read(self):
        class Down:
            def pages(self, *a, **k):
                return None
        first = min(c['listing']['eligible_on'] for c in listing.watching(CHAINS) if c['listing'].get('eligible_on'))
        with tempfile.TemporaryDirectory() as t:
            f = Path(t) / 'r.md'
            self.assertEqual(intake.daily(Down(), today=date.fromisoformat(first), report=str(f)), 0)
            self.assertIn(f'could reach 90 days on {first}', f.read_text(encoding='utf-8'))

    def test_a_chain_is_not_listed_by_the_calendar(self):
        self.assertTrue(listing.is_watch(pending(eligible_on='2020-01-01')), 'only a person lists it')

    def test_q_bitx_says_the_same_everywhere(self):
        # 29 Dec 2026: the page cited wallet.h DEFAULT_ADDRESS_TYPE, which the code that creates addresses never reads, and said the wrong default
        c = next(c for c in CHAINS if c['id'] == 'q-bitx'); h = HOLDERS['q-bitx']
        self.assertEqual((c['stage'], c['kind'], h['stage'], c['sig_sets'][0]['role']), (5, 'native', 5, 'default'))
        for en, zh in ((x['en'], x['zh']) for x in (c['holder_can_use_today'], c['four']['today'], h['today'])):
            self.assertRegex(en, r'node, desktop and Android wallets are post-quantum \(ML-DSA-65\) by default')
            self.assertRegex(zh, r'节点自带钱包、桌面钱包和安卓钱包，新地址默认都是抗量子')
        self.assertRegex(c['stage_basis']['en'], r'node wallet makes ML-DSA-65 addresses by default, and so do the desktop and Android wallets')
        self.assertNotIn('wallet.h', ' '.join([c['basis_cite']['url'], *c['sources'], *(p['url'] for p in c['basis_parts'])]))
        self.assertIn('rpc/addresses.cpp', c['basis_cite']['url'])
        self.assertNotIn('Q-BitX', (ROOT / 'docs/stages.md').read_text(encoding='utf-8'))


if __name__ == '__main__':
    unittest.main()
