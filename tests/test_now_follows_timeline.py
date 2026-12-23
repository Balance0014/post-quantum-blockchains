#!/usr/bin/env python3
"""A sentence about now may not contradict a dated timeline row (0.7.29 final acceptance, 12-23).

The same fact is written in several files (chains.json, holders.json, share-lines.json) and only some were updated: BNB Chain's
share line still said "a testnet is expected around January 2027" after the 21 Dec testnet row; Sei's pages said SIP-5 "is still
a Draft" after it was marked Final; Soqucoin's latest step said 2.7.0 "is not yet a GitHub release" after the release. This runs
scripts/validate.py's two checks on small fixtures, and on the real data.

  python3 -B tests/test_now_follows_timeline.py
"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import validate as V  # noqa: E402


def row(date, type_, name, status_en, **kw):
    m = {'date': date, 'type': type_, 'name': name, 'zh': '行', 'status': {'en': status_en, 'zh': '状态'}, 'source_url': 'https://example.org/r'}
    m.update(kw)
    return m


def chain(rows, **kw):
    c = {'id': 't', 'stage': 2, 'milestones': rows, 'latest_step': {'date': rows[-1]['date'], 'text': 'x', 'zh': 'x'}}
    c.update(kw)
    return c


class DoneSteps(unittest.TestCase):
    def test_a_testnet_still_expected_after_the_testnet_row(self):
        c = chain([row('2026-12-21', 'testnet', 'Live on the testnet.', 'On the testnet')])
        lines = {'t': {'en': 'A testnet is expected around January 2027.', 'zh': '测试网预计 2027 年 1 月前后上线。'}}
        bad = V.done_step_errors([c], {}, lines, '2026-12-22')
        self.assertEqual(len(bad), 2, bad)
        self.assertEqual(V.done_step_errors([c], {}, lines, '2026-12-20'), [], 'a row dated after today is not done yet')
        lines = {'t': {'en': 'It is on the testnet only. No mainnet date has been given.', 'zh': '目前只在测试网上，主网日期还没公布。'}}
        self.assertEqual(V.done_step_errors([c], {}, lines, '2026-12-22'), [])

    def test_a_version_not_released_after_its_release_row(self):
        rows = [row('2026-12-07', 'code', 'Release notes for 2.7.0.', 'Planned; not released'),
                row('2026-12-18', 'code', 'Core 2.7.0 is released.', 'Released; activates at block 131,000')]
        c = chain(rows, latest_step={'date': '2026-12-18', 'text': 'The notes plan block 131,000; 2.7.0 is not yet a GitHub release.', 'zh': '2.7.0 尚未作为 GitHub 版本发布。'})
        self.assertEqual(len(V.done_step_errors([c], {}, {}, '2026-12-22')), 2)
        self.assertEqual(V.done_step_errors([c], {}, {}, '2026-12-10'), [], 'before the release row only "planned; not released" is on file')

    def test_a_pull_request_not_merged_after_its_merge_row(self):
        c = chain([row('2026-12-16', 'code', 'Pull request #746 merged: SLH-DSA support.', 'Merged')])
        h = {'t': {'signal': {'en': 'Watch for pull request #746 to merge.', 'zh': '关注 PR #746 是否合并。'}}}
        self.assertEqual(len(V.done_step_errors([c], h, {}, '2026-12-22')), 2)
        h = {'t': {'signal': {'en': 'SLH-DSA support (pull request #746) was merged and is not yet in a release.', 'zh': 'x'}}}
        self.assertEqual(V.done_step_errors([c], h, {}, '2026-12-22'), [])


class ProposalStatus(unittest.TestCase):
    ROWS = [row('2026-07-27', 'proposal', 'SIP-5 is merged as Draft.', 'Draft'),
            row('2026-12-22', 'proposal', "SIP-5's status changes from Draft to Final (sips pull request #24).", 'Final; no code merged')]

    def test_draft_after_a_final_row(self):
        c = chain(self.ROWS, algo={'en': 'SIP-5 (Draft) proposes ML-DSA-44.', 'zh': 'SIP-5（草案）提议用 ML-DSA-44。'},
                  holder_can_use_today={'en': 'Not yet: SIP-5 is still a Draft with no code.', 'zh': '目前不能：SIP-5 仍是草案。'})
        bad = V.proposal_status_errors([c], {}, {}, '2026-12-22')
        self.assertEqual(len(bad), 4, bad)
        self.assertEqual(V.proposal_status_errors([c], {}, {}, '2026-12-21'), [], 'before the Final row, Draft is right')

    def test_final_matches(self):
        c = chain(self.ROWS, algo={'en': 'SIP-5 (Final) specifies ML-DSA-44.', 'zh': 'SIP-5（终稿）规定用 ML-DSA-44。'})
        self.assertEqual(V.proposal_status_errors([c], {}, {}, '2026-12-22'), [])

    def test_a_row_with_two_proposals_and_one_status_line_is_not_read_as_either(self):
        self.assertEqual(V.row_status(row('2026-12-14', 'proposal', 'BEPs pull request #743 updates BEP-736; BEP-713 is open.', 'Merged')), {})


class UnreadClaims(unittest.TestCase):
    ROWS = [row('2026-11-11', 'mainnet', 'Mainnet allows ML-DSA-65 accounts.', 'Live on mainnet'),
            row('2026-12-17', 'mainnet', 'The docs state that validators sign blocks with ML-DSA-44.', "Stated in the project's docs; not read by us")]

    def test_a_flat_statement_needs_who_says_so(self):
        flat = chain(self.ROWS, stage_basis={'en': 'Holders can opt in to ML-DSA-65; validators already sign blocks with ML-DSA-44.', 'zh': '持币人可选 ML-DSA-65；验证者已用 ML-DSA-44 签区块。'})
        self.assertEqual(len(V.unread_claim_errors([flat], {}, '2026-12-22')), 2, 'both languages; ML-DSA-65 has a row we read')
        said = chain(self.ROWS, stage_basis={'en': "Validators sign blocks with ML-DSA-44, per the project's docs.", 'zh': '据项目文档，验证者用 ML-DSA-44 签区块。'})
        self.assertEqual(V.unread_claim_errors([said], {}, '2026-12-22'), [])


class RealData(unittest.TestCase):
    def test_the_data_passes_both_checks(self):
        r = lambda n: json.loads((ROOT / 'data' / n).read_text(encoding='utf-8'))
        ch, h, s = r('chains.json')['chains'], r('holders.json'), r('share-lines.json')
        today = __import__('datetime').datetime.now(__import__('datetime').timezone.utc).strftime('%Y-%m-%d')
        self.assertEqual(V.done_step_errors(ch, h, s, today), [])
        self.assertEqual(V.proposal_status_errors(ch, h, s, today), [])
        self.assertEqual(V.unread_claim_errors(ch, h, today), [])


class PlannedTag(unittest.TestCase):
    """0.7.30: the row of 23 December said "Planned" beside "X Layer's mainnet began to let contracts verify": the tag followed the chain's
    stage alone. A mainnet row is tagged "Planned" only when its own status does not say that it is live."""
    def test_a_live_mainnet_event_is_never_tagged_planned(self):
        import build_site as B
        views = B.site_views()[-1]
        raw = {c['id']: c for c in json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains']}
        seen = 0
        for v in views:
            says = {(m.get('date'), m['name']): (m.get('status') or {}).get('en') or '' for m in raw[v['id']]['milestones']}
            for t in v['timeline']:
                if t['type'] != 'mainnet' or v['stage'] >= 4:
                    continue
                seen += 1
                st = says[(t['date'], t['en'])]
                self.assertEqual(t['plan'], not st.startswith(('Live', 'Mainnet running')), f"{v['id']} {t['date']}: {st}")
        self.assertGreaterEqual(seen, 6)

    def test_a_mainnet_step_without_such_a_status_stays_planned(self):
        import build_site as B
        for st in ('', 'Planned', 'Scheduled for mainnet', 'Lively debate'):
            self.assertIsNone(B.LIVE_STATUS.match(st), st)


if __name__ == '__main__':
    unittest.main(verbosity=1)
