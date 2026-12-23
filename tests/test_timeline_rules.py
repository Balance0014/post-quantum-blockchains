#!/usr/bin/env python3
"""scripts/validate.py checks every chain's timeline (0.7.3 rule B) and the stage 4 holder answer (rule E):
milestones oldest to newest with undated rows last, none of our own checks, negative statements or closed-without-merge
items as rows, latest_step on the newest milestone, and "Yes" for a stage 4 chain only with a sourced official wallet or
tool (pq_tool). This runs those checks on small fixtures, offline, and on the real data.

  python3 -B tests/test_timeline_rules.py
"""
import copy
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import validate as V  # noqa: E402
import build_site as B  # noqa: E402


def ms(date, name='Mainnet launches.', status=None, **kw):
    m = {'date': date, 'type': 'mainnet', 'grade': 'primary', 'name': name, 'zh': '主网上线。', 'source_url': 'https://example.org/a'}
    if status:
        m['status'] = {'en': status, 'zh': '状态'}
    m.update(kw)
    return m


def chain(milestones, ls_date, stage=2, **kw):
    c = {'id': 't', 'stage': stage, 'milestones': milestones, 'latest_step': {'date': ls_date, 'text': 'x', 'zh': 'x'},
         'holder_can_use_today': {'en': 'A holder can opt in.', 'zh': '持币人可以自行选用。'}}
    c.update(kw)
    return c


def check(date, nothing=True):
    return {'date': date, 'type': 'research', 'grade': 'primary', 'name': 'Repo: nothing', 'zh': '代码库：没有',
            'source_url': 'https://example.org/c', 'nothing_found': nothing}


class NothingFoundStillHolds(unittest.TestCase):
    """0.7.32: "searched, nothing found" is not shown beside a later step that found it (rereading 12-24: 42 old lines)."""
    def test_a_later_step_of_that_kind_retires_the_line(self):
        code = {'date': '2026-12-02', 'type': 'code', 'grade': 'primary', 'name': 'Repo: no code', 'zh': '代码库：没有', 'nothing_found': True}
        row = lambda day, kind: {'date': day, 'type': kind, 'pq': 'core'}
        show = lambda *rows: len(B.still_nothing({'checks': [code], 'milestones': list(rows)}))
        self.assertEqual(show(), 1)
        self.assertEqual(show(row('2026-12-22', 'code')), 0)
        self.assertEqual(show(row('2026-12-22', 'proposal')), 1)   # a proposal does not disprove "no code"
        self.assertEqual(show(row('2026-12-01', 'code')), 1)       # an older step: the check saw it


class LatestNewsIsTheRowsNews(unittest.TestCase):
    """0.7.29: latest_step.news repeats the news of its row word for word; a row corrected without its copy fails."""
    def test_copy_equal_to_the_row_passes_and_a_stale_copy_fails(self):
        n = {'en': 'X launched a quantum-resistant mainnet.', 'zh': 'X 的抗量子主网上线。'}
        c = chain([ms('2026-01-01', news=dict(n))], '2026-01-01')
        c['latest_step']['news'] = dict(n)
        self.assertFalse([e for e in V.timeline_errors(c) if 'latest_step.news' in e])
        c['milestones'][0]['news']['en'] = 'X launched its first quantum-resistant mainnet.'
        self.assertTrue([e for e in V.timeline_errors(c) if 'latest_step.news' in e])
        c['latest_step'].pop('news')
        self.assertFalse([e for e in V.timeline_errors(c) if 'latest_step.news' in e])


class VersionOnly(unittest.TestCase):
    """0.7.3: a row that is only a version release is not a timeline event."""
    def test_release_rows_fail(self):
        for name in ('Release v2.1.0.', 'Qbit Core v1.0.1.', 'v0.9'):
            errs = V.timeline_errors(chain([ms('2026-07-01', name)], '2026-07-01'))
            self.assertTrue(any('only a version release' in e for e in errs), (name, errs))

    def test_events_with_a_version_pass(self):
        for name in ('Public testnet4 release v0.1.0-testnet4.', 'Fusaka upgrade (v1.16) activates ML-DSA.', 'EIP-8051 merged.'):
            errs = V.timeline_errors(chain([ms('2026-07-01', name)], '2026-07-01'))
            self.assertFalse(any('only a version release' in e for e in errs), (name, errs))


class Order(unittest.TestCase):
    def test_sorted_passes(self):
        self.assertEqual(V.timeline_errors(chain([ms('2025-03'), ms('2025-Q2'), ms('2025-06-01'), ms(None)], '2025-06-01')), [])

    def test_out_of_order(self):
        errs = V.timeline_errors(chain([ms('2026-07-01'), ms('2026-06-30')], '2026-07-01'))
        self.assertTrue(any('out of order' in e for e in errs), errs)

    def test_quarter_sorts_by_its_middle_month(self):
        # 2026-Q1 counts as 2026-02-15, so it sorts before a row in November
        self.assertEqual(V.timeline_errors(chain([ms('2026-Q1'), ms('2026-11-18')], '2026-11-18')), [])
        errs = V.timeline_errors(chain([ms('2026-11-18'), ms('2026-Q1')], '2026-11-18'))
        self.assertTrue(any('out of order' in e for e in errs), errs)

    def test_dateless_only_at_the_end(self):
        errs = V.timeline_errors(chain([ms(None), ms('2026-01-01')], '2026-01-01'))
        self.assertTrue(any('without a date' in e for e in errs), errs)


class NotMilestones(unittest.TestCase):
    def test_own_check_flag(self):
        errs = V.timeline_errors(chain([ms('2026-01-01', checked=True)], '2026-01-01'))
        self.assertTrue(any('own check' in e for e in errs), errs)

    def test_check_wording(self):
        for name in ('Network check: block #4,442,254', 'Chain data check: params', 'Feature off (checked 2026-12-02)'):
            errs = V.timeline_errors(chain([ms('2026-01-01', name=name)], '2026-01-01'))
            self.assertTrue(any('our own check' in e for e in errs), (name, errs))

    def test_negative_and_closed_status(self):
        for st in ('Not on mainnet', 'Closed without merge', 'Closed, not merged', 'Nothing public', 'No public work', 'No public progress',
                   'Not in Bitcoin Inquisition 29.4', 'No post-quantum content'):
            errs = V.timeline_errors(chain([ms('2026-01-01', status=st)], '2026-01-01'))
            self.assertTrue(any('negative statement' in e for e in errs), (st, errs))

    def test_closed_pr_folded_into_a_proposal_status_passes(self):
        # the Bitcoin pattern: the proposal row carries the closed implementation PR in its status
        st = 'Draft (merged into the BIPs repository). Bitcoin Core implementation pull request #33163 closed without merge on 18 Aug 2025'
        self.assertEqual(V.timeline_errors(chain([ms('2026-02-11', status=st)], '2026-02-11')), [])


class LatestStep(unittest.TestCase):
    def test_newest_milestone(self):
        self.assertEqual(V.timeline_errors(chain([ms('2025-01-01'), ms('2026-01-07'), ms(None)], '2026-01-07')), [])

    def test_not_newest(self):
        errs = V.timeline_errors(chain([ms('2025-01-01'), ms('2026-01-07')], '2025-01-01'))
        self.assertTrue(any('latest_step date' in e for e in errs), errs)

    def test_commit_date_without_a_row(self):
        errs = V.timeline_errors(chain([ms('2025-01-01')], '2026-11-24'))
        self.assertTrue(any('latest_step date' in e for e in errs), errs)

    def test_no_milestones(self):
        self.assertEqual(V.timeline_errors(chain([], None)), [])
        c = chain([], '2026-11-27', checks=[check('2026-11-27')], nothing_public={'checked': '2026-11-27'})
        c['latest_step']['is_check_date'] = True
        self.assertEqual(V.timeline_errors(c), [])
        c['latest_step']['is_check_date'] = False
        self.assertTrue(V.timeline_errors(c))


class NothingPublic(unittest.TestCase):
    def test_required_when_only_empty_checks(self):
        errs = V.timeline_errors(chain([], None, checks=[check('2026-11-27')]))
        self.assertTrue(any('add nothing_public' in e for e in errs), errs)

    def test_date_is_the_last_empty_check(self):
        c = chain([], None, checks=[check('2026-11-27'), check('2026-12-02')], nothing_public={'checked': '2026-11-27'})
        self.assertTrue(any('last check' in e for e in V.timeline_errors(c)))

    def test_not_with_milestones(self):
        c = chain([ms('2025-01-01')], '2025-01-01', checks=[check('2026-11-27')], nothing_public={'checked': '2026-11-27'})
        self.assertTrue(any('only for a chain with no milestones' in e for e in V.timeline_errors(c)))

    def test_closed_unmerged_shape(self):
        good = {'name': 'SIMD-0461', 'zh': 'SIMD-0461', 'date': '2026-06-17', 'url': 'https://github.com/x/y/pull/461'}
        self.assertEqual(V.timeline_errors(chain([], None, closed_unmerged=[good])), [])
        bad = dict(good, date='June 2026')
        self.assertTrue(V.timeline_errors(chain([], None, closed_unmerged=[bad])))


class RuleE(unittest.TestCase):
    def test_yes_needs_a_tool(self):
        c = chain([ms('2026-01-01')], '2026-01-01', stage=4)
        c['holder_can_use_today'] = {'en': 'Yes, as an option: an account can use an ML-DSA-65 key.', 'zh': '可以，可选：账户可以用 ML-DSA-65 密钥。'}
        self.assertTrue(any('pq_tool' in e for e in V.timeline_errors(c)))
        c['pq_tool'] = {'name': 'near-cli-rs', 'url': 'https://github.com/near/near-cli-rs/releases/tag/v0.28.0', 'use': 'command'}
        self.assertEqual(V.timeline_errors(c), [])

    def test_tool_needs_a_source_and_stage_4(self):
        c = chain([ms('2026-01-01')], '2026-01-01', stage=4, pq_tool={'name': 'btcli'})
        self.assertTrue(any('https url' in e for e in V.timeline_errors(c)))
        c = chain([ms('2026-01-01')], '2026-01-01', stage=3, pq_tool={'name': 'btcli', 'url': 'https://example.org/t'})
        self.assertTrue(any('stage 4 chains only' in e for e in V.timeline_errors(c)))


class RealData(unittest.TestCase):
    def test_every_chain_passes(self):
        data = json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))
        errs = [e for c in data['chains'] for e in V.timeline_errors(c)]
        self.assertEqual(errs, [])

    def test_a_broken_copy_fails(self):
        data = json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))
        c = copy.deepcopy(next(c for c in data['chains'] if len(c['milestones']) >= 2 and all(m.get('date') for m in c['milestones'])))
        c['milestones'].reverse()
        self.assertTrue(V.timeline_errors(c))


if __name__ == '__main__':
    unittest.main()
