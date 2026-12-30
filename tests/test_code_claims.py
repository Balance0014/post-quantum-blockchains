"""scripts/code_claims.py (patrol, 12-22): a chain page that says "no code", "only a demo" or "not merged" while the chain's own
repository has the code. tests/fixtures/code-claims-0730.json keeps what seven pages said before the review of 0.7.30 and the
pull requests it cited, so this shows that the watch would have raised each of them, and that it stays quiet on pages and
pull requests that agree. Offline."""
import copy
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import code_claims as K  # noqa: E402

F = json.loads((ROOT / 'tests/fixtures/code-claims-0730.json').read_text(encoding='utf-8'))
CHAINS = {c['id']: c for c in F['chains']}
PRS = {(p['repo'].split('/')[-1], p['number']): p for p in F['prs']}


def by_place(prs):
    out = {}
    for p in prs:
        out.setdefault((p['host'], p['repo']), []).append(p)
    return out


def check(chains=None, prs=None, reviewed=(), before=None, day='2026-12-22', holders=None):
    return K.check(chains or F['chains'], F['holders'] if holders is None else holders, by_place(F['prs'] if prs is None else prs), reviewed, before, day)


def like(p, **more):
    return {**copy.deepcopy(p), **more}


class TheReviewedCases(unittest.TestCase):
    """The pages as they were on 12-22, before they were corrected."""

    def raised(self, repo, n):
        p = PRS[(repo, n)]
        return check(prs=[p]).get(p['html_url'])

    def test_ethereum_said_none_and_go_ethereum_had_merged_leansphincs(self):
        e = self.raised('go-ethereum', 36137)
        self.assertEqual((e['chain'], e['why']), ('ethereum', 'merged into the main line'))

    def test_internet_computer_said_no_code_and_ml_dsa_65_was_merged(self):
        self.assertEqual(self.raised('ic', 12490)['chain'], 'internet-computer')

    def test_ton_said_demo_and_a_pull_request_was_open_on_the_node(self):
        e = self.raised('ton', 2671)
        self.assertEqual((e['chain'], e['why']), ('ton', 'open'))

    def test_stacks_said_demo_and_a_pull_request_was_open_on_the_node(self):
        e = self.raised('stacks-core', 7988)
        self.assertEqual((e['chain'], e['why']), ('stacks', 'open'))

    def test_thorchain_said_unmerged_and_the_node_key_was_merged_on_gitlab(self):
        e = self.raised('thornode', 5515)
        self.assertEqual((e['chain'], e['why']), ('thorchain', 'merged into the main line'))

    def test_celestia_said_merged_elsewhere_but_nothing_implemented_in_celestia_app(self):
        """pq_code was already "merged" (a library), so only the sentence gives it away."""
        self.assertEqual(CHAINS['celestia']['pq_code'], 'merged')
        self.assertEqual(self.raised('celestia-app', 8941)['chain'], 'celestia')

    def test_monad_had_nothing_recorded_and_that_counts_as_none(self):
        self.assertNotIn('pq_code', CHAINS['monad'])
        self.assertEqual(self.raised('monad', 2966)['chain'], 'monad')

    def test_the_issue_quotes_the_page_and_links_the_pull_request(self):
        text = K.report_text(check(), F['chains'], F['holders'])
        self.assertIn('### Celestia', text)
        self.assertIn('nothing is implemented in celestia-app yet', text)
        self.assertIn('https://github.com/ethereum/go-ethereum/pull/36137', text)
        self.assertIn('merged into the main line, 2026-12-14', text)


class Quiet(unittest.TestCase):
    def test_the_corrected_pages_raise_nothing(self):
        """Today's data/chains.json and data/holders.json against the same pull requests."""
        chains = [c for c in json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains'] if c['id'] in CHAINS]
        holders = json.loads((ROOT / 'data/holders.json').read_text(encoding='utf-8'))
        self.assertEqual({e['chain'] for e in check(chains, holders=holders).values()}, set())

    def test_a_key_exchange_an_open_one_where_the_page_says_unmerged_and_a_known_merge_are_not_contradictions(self):
        for repo, n in (('thornode', 5443), ('thornode', 5449), ('dash', 8419)):
            self.assertEqual(check(prs=[PRS[(repo, n)]]), {}, (repo, n))

    def test_titles_that_are_not_signature_work(self):
        base = PRS[('go-ethereum', 36137)]
        for t in ('p2p: hybrid X25519MLKEM768 key exchange', 'build(deps): bump ml-dsa from 0.1.1 to 0.1.2', 'docs: post-quantum roadmap', 'Revert "add ML-DSA-65"',
                  'core/txpool: replace the pq with a heap', 'crypto: lattice of forks in the fork choice', 'consensus: quantum of time per slot',
                  'tests: run the Falcon network simulator', 'tls: prefer post-quantum handshake'):
            self.assertFalse(K.is_signature_work(t), t)
            self.assertEqual(check(prs=[like(base, title=t)]), {}, t)

    def test_titles_that_are(self):
        for t in ('feat(crypto): add AlgorithmId::MlDsa65', 'TVM: add MLDSA44_CHKSIGNU', 'crypto/leansphincs: move to the 160-bit parameters', 'Add Falcon-512 verification precompile',
                  'feat: SLH-DSA-SHA2-128s (FIPS 205)', 'add XMSS verifier', 'post-quantum accounts', 'pq account keys', 'feat: add pqai2 and ecdsa_freeze deployments'):
            self.assertTrue(K.is_signature_work(t), t)

    def test_a_stranger_opening_a_pull_request_is_not_the_chain_working_on_it(self):
        self.assertEqual(check(prs=[like(PRS[('stacks-core', 7988)], author_association='NONE')]), {})

    def test_a_closed_one_never_merged_is_not_code(self):
        self.assertEqual(check(prs=[like(PRS[('stacks-core', 7988)], state='closed')]), {})

    def test_a_merge_into_another_branch_does_not_contradict_a_page_that_says_branch(self):
        p = like(PRS[('go-ethereum', 36137)], base='pq-devnet')
        self.assertEqual(check(prs=[p])[p['html_url']]['why'], 'merged into the branch pq-devnet')
        e = like(CHAINS['ethereum'], pq_code='branch')
        self.assertEqual(check([e], [p]), {})

    def test_dated_history_is_not_read_as_a_claim_about_today(self):
        c = like(CHAINS['ethereum'], pq_code='merged', milestones=[{'date': '2026-01-01', 'name': 'No post-quantum code is merged.'}], checks=[{'name': 'no post-quantum code'}])
        self.assertEqual(check([c], [PRS[('go-ethereum', 36137)]]), {})


class MainnetWording(unittest.TestCase):
    def test_none_live_or_on_mainnet_can_describe_code_already_merged(self):
        for chain, line in (
            ('Neo', 'None live (verification code merged, not activated: Falcon-1024 padded, SQIsign-I, UOV-Is-pkc)'),
            ('Waves', 'None on mainnet (merged code: account scripts can require ML-DSA-44, ML-DSA-65 or ML-DSA-87, FIPS 204)'),
        ):
            with self.subTest(chain=chain):
                self.assertEqual(K.says({'stage': 1, 'pq_code': 'merged', 'algo': {'en': line}}, {}), ('merged', []))

    def test_dogecoin_and_thorchain_code_denials_still_count(self):
        for chain, line in (
            ('Dogecoin', 'Draft proposals and reference code for post-quantum signatures exist, including open pull requests in dogecoin/dips; none is merged, and Dogecoin consensus verifies no post-quantum signature.'),
            ('THORChain', 'Accounts and vaults use classical signatures; ML-DSA-65 accounts are not merged.'),
        ):
            with self.subTest(chain=chain):
                denied = line.split('; ', 1)[1]
                self.assertEqual(K.says({'stage': 1, 'pq_code': 'merged', 'note': {'en': line}}, {}), ('merged', [denied]))


class TheRepositoryASentenceNames(unittest.TestCase):
    """12-31, Sei: the page says that sei-chain has no code for accounts; the second client, Axion, merged some more."""
    SEI = {'id': 'sei', 'stage': 2, 'pq_code': 'merged', 'note': {'en': 'sei-chain, the software that runs the network, has no code for such accounts.'},
           'code': {'repo': 'sei-protocol/sei-chain', 'also': ['sei-protocol/axion']}}

    def raised(self, repo, chain=None):
        u = f'https://github.com/sei-protocol/{repo}/pull/1'
        pr = {'html_url': u, 'number': 1, 'title': 'Add ML-DSA-44 account signatures', 'state': 'closed', 'base': 'main', 'default_branch': 'main', 'pull_request': {'merged_at': '2026-12-30'}}
        return u in K.check([chain or self.SEI], {}, {(None, f'sei-protocol/{repo}'): [pr]}, ())

    def test_only_work_in_that_repository_contradicts_it(self):
        self.assertFalse(self.raised('axion'))
        self.assertTrue(self.raised('sei-chain'))

    def test_a_sentence_that_names_none_speaks_for_all(self):
        self.assertTrue(self.raised('axion', {**self.SEI, 'note': {'en': 'There is no code for such accounts.'}}))


class Standing(unittest.TestCase):
    def test_it_stays_raised_when_the_pull_request_leaves_the_window_and_keeps_its_first_day(self):
        first = check(day='2026-12-22')
        later = check(prs=[], before=first, day='2026-12-30')
        self.assertEqual(set(later), set(first))
        self.assertEqual({e['first'] for e in later.values()}, {'2026-12-22'})

    def test_correcting_the_page_settles_it(self):
        first = check()
        fixed = [like(c, pq_code='merged') if c['id'] == 'ethereum' else c for c in F['chains']]
        self.assertNotIn('ethereum', {e['chain'] for e in check(fixed, prs=[], before=first).values()})

    def test_a_written_reason_settles_it(self):
        u = PRS[('ton', 2671)]['html_url']
        self.assertIn(u, check())
        self.assertNotIn(u, check(reviewed={u: 'reason'}))

    def test_an_open_one_that_was_merged_later_is_judged_by_its_new_state(self):
        p = PRS[('stacks-core', 7988)]
        first = check(prs=[p])
        done = like(p, state='closed', pull_request={'merged_at': '2026-12-29T00:00:00Z'})
        self.assertEqual(check(prs=[done], before=first)[p['html_url']]['why'], 'merged into the main line')


class SignatureTableRows(unittest.TestCase):
    """12-22, second review: Dash's table row said the code was in open pull requests, four days after it was merged."""
    R = json.loads((ROOT / 'tests/fixtures/code-claims-rows.json').read_text(encoding='utf-8'))
    PR = {'html_url': 'https://github.com/dashpay/dash/pull/8395', 'number': 8395, 'title': 'feat: add ML-DSA-65 (FIPS 204) from the mldsa-native subtree', 'state': 'closed',
          'draft': False, 'created_at': '2026-12-11T09:02:34Z', 'pull_request': {'merged_at': '2026-12-18T15:08:31Z'}, 'base': 'develop', 'default_branch': 'develop',
          'author_association': 'MEMBER'}

    def check(self, chains, pr):
        return K.check(chains, {}, {(None, 'dashpay/dash'): [pr]}, ())

    def test_the_dash_row_is_named_and_quoted_in_the_issue(self):
        out = self.check(self.R['chains'], self.PR)
        self.assertEqual(out[self.PR['html_url']]['why'], 'merged into the main line')
        self.assertIn('the code is in open pull requests', K.report_text(out, self.R['chains'], {}))

    def test_a_row_speaks_for_its_own_scheme_only(self):
        dash = copy.deepcopy(self.R['chains'][0])
        dash['sig_sets'] = [r for r in dash['sig_sets'] if r['scheme'] == 'SLH-DSA']  # "the library is an open pull request"
        self.assertEqual(self.check([dash], self.PR), {})
        slh = {**self.PR, 'html_url': 'https://github.com/dashpay/dash/pull/8419', 'title': 'feat: add SLH-DSA-SHA2-128s (FIPS 205) from the slhdsa-c subtree'}
        self.assertEqual(list(self.check([dash], slh)), [slh['html_url']])

    def test_todays_table_agrees(self):
        now = [c for c in json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains'] if c['id'] == 'dash']
        self.assertEqual(self.check(now, self.PR), {})


if __name__ == '__main__':
    unittest.main(verbosity=2)
