# How the tracker rates chains

The website at <https://balance0014.github.io/post-quantum-blockchains/> answers one question for each chain: can someone holding the coin use a post-quantum signature today? This page is the rulebook behind it. The listing rules for [projects.md](projects.md) are in the [methodology](methodology.md); this page covers the stage tracker built on [`data/chains.json`](../data/chains.json).

The tracker rates what is live. It doesn't forecast when quantum computers might break today's cryptography, and it says nothing about prices. Stages are never paid for.

## The six stages

| Stage | Name | Reached when |
| --- | --- | --- |
| 0 | No public work | <!--r:stage-0.en-->No public post-quantum research, roadmap or proposal from the core developers, the foundation or the main client teams.<!--/r--> |
| 1 | Research | <!--r:stage-1.en-->Research, an official roadmap or plan, an open proposal or prototype code from the core developers, the foundation or the main client teams exists; nothing is merged into the proposal repository yet. Outside contributors' proposals are shown on the timeline and do not set a stage.<!--/r--> |
| 2 | Proposal | <!--r:stage-2.en-->A quantum-related protocol change is merged into the proposal repository (BIP, EIP, ZIP and so on) at Draft status or later. A chain with no public proposal process counts a protocol specification published by its core team. A passing mention in a proposal about something else does not count.<!--/r--> |
| 3 | Testnet | <!--r:stage-3.en-->On a public testnet of the chain, holders can authorize a transfer with a post-quantum signature. That can be the chain's standing testnet or one set up for the post-quantum work.<!--/r--> See rule 6. |
| 4 | Mainnet opt-in | <!--r:stage-4.en-->On mainnet, holders can choose post-quantum signatures for their funds (on Starknet, through account classes; see rule 3 on the method page).<!--/r--> |
| 5 | Mainnet default | <!--r:stage-5.en-->New accounts use post-quantum signatures by default, or transfers require them.<!--/r--> |

Stages 1 and 2 count any post-quantum work on the chain's own protocol, encryption and node connections included.

What counts for stage 1, and from which day: the first day on which the chain's own core team, about its own chain, published research that says how its signatures or encryption could change (a white paper counts where it gives this a section of its own, an issue where it is about this), published a roadmap, opened a proposal, or published prototype code. Prototype code counts from the day it appeared, merged or not, and so does a contract or script prototype that the core team wrote itself, which never supports more than stage 1 (rule 3 has the two exceptions). A passing line, a study of what an attack costs, "we are watching this", work on something other than the chain's own protocol, and work by third parties do not count. A core developer is someone who has committed to the main node software over a long time, or who wrote a part that the node uses directly.

第 1 阶段算什么、从哪天算：这条链自己的核心团队，针对自己这条链，第一次做了下面任何一件事的那天——公布研究，写明签名或加密可以怎么换（白皮书要有专门一节，议题要专门讲这件事）；公布路线图；提出提案；公开原型代码。原型代码从出现那天算，后来合没合并都算；核心团队自己写的合约或脚本原型也算，但最高只到第 1 阶段（第 3 条里的两个例外除外）。一句带过、只算攻击代价、只说「在关注」、不是这条链自己协议的工作、第三方做的，都不算。长期给主节点软件提交代码的人，或写了节点直接使用的部件的人，算核心开发者。

Rules:

1. <!--r:rule-best.en-->A chain gets the highest stage that primary sources support on the check date. Where one coin runs on two chains, the stage is the higher of the two and the basis sentence names the chain (Cronos). Where only some kinds of funds can use it, the page says which (Zcash).<!--/r-->
2. <!--r:rule-holders.en-->Stages 3 to 5 need a post-quantum way to authorize spending. Hiding public keys or making funds recoverable later is recorded, but caps a chain at stage 2. On chains without signatures, proving knowledge of a secret behind a hash inside a hash-based proof (Neptune Cash, Neptune Privacy) counts as authorizing a spend. A hybrid signature counts when the post-quantum part must be valid for the transfer to pass (QuantumCoin). A classical-only transfer also counts where it can run only inside a limited window that a post-quantum signature opened (QoreChain).<!--/r-->
3. <!--r:rule-third-party.en-->Third-party wallets, vaults and contracts are listed but do not change a chain's stage. A contract or script prototype written by the core team itself counts for stage 1 and no higher. One exception: on a chain where every account is a contract and the protocol has no built-in account signature (Starknet), a post-quantum account class declared on mainnet counts, whoever wrote it. The chain's page names the author and whether it is audited. The same holds where every coin is guarded by a lock script and the protocol has no built-in signature (Nervos CKB): a post-quantum lock published by the chain's own core team and deployed on mainnet counts.<!--/r-->
4. <!--r:rule-plans.en-->Target dates are shown and never rated. A roadmap or plan that the core developers, the foundation or a main client team publish on their own official channel is enough for stage 1, and never for more; "we are evaluating" or "we are scoping a roadmap" is not a roadmap. A protocol specification from the core team of a chain with no proposal process can support stage 2. A project's own statements can never establish stages 3 to 5; that takes working code or data from the chain.<!--/r-->
5. No script changes a stage. Each change needs a primary-source milestone in `data/chains.json` and a check against that source. The daily automated check never changes one.
6. <!--r:rule-public-testnet.en-->A public testnet is any test network of this chain's protocol that its core developers, foundation or a main client team run and that anyone can use without asking (a public endpoint, and a faucet or node software to join), whether it is the chain's standing testnet or one set up for the post-quantum work; a devnet open only to client teams, a local network, and a contract or account module deployed on a testnet are not. A stage 3 rating stands while the project keeps running such a network, that one or its successor, and the basis sentence of each chain names the network and says what kind it is. When such a network ends, the chain's page says so from that day; if the project opens no successor within 30 days, the rating goes back to what the remaining evidence supports. Each case is judged on its sources; no rating drops by itself. What counts is whether anyone can join and use it, not its name: a network called a devnet with a public endpoint and a faucet is a public testnet.<!--/r-->

   The daily automated check reads each of these networks and opens an issue when one stops answering or switches the feature off (`holds` in `data/stage-triggers.json`); the issue names the day the 30 days run out, and the automated check never changes the stage.
7. <!--r:rule-own-code.en-->An account whose own code checks a signature counts only where the protocol defines the verifier and the whole transaction, fee included, is authorized with no classical signature (the exception in rule 3 is Starknet).<!--/r-->
8. <!--r:rule-closed-code.en-->Where a chain's node code is not public, the chain data must show both that a post-quantum key was set for the address and that the network accepted an action from that address after the key was set. We read the evidence through the network’s own API or explorer. The project’s documentation and example code tell us how to read it, but cannot establish either fact. The page says the node code is closed.<!--/r-->

## What a chain page says

A chain page states facts with their day and source, and answers four questions in this order:

1. **Where it stands:** the stage the chain has reached, and the day and source of each step on the way.
2. **Which signatures it uses:** one sentence put together from the chain's signature table (`sig_sets` in `data/chains.json`, with the classical signature from `data/holders.json`) by `scripts/sigline.py`: the default, what can be chosen, and old keys that are still accepted. A parameter set that was publicly broken is named with the year. Below it: whether the sets are standard, whether an attack has been published, and whether an audit was found.
3. **The next step and official dates:** who officially asked holders to move coins, or proposed to stop old addresses, and when; then what the next stage still needs and any target date the project has published. Not shown when there is nothing.
4. **What happened recently:** the chain's milestones and news, newest first. What only the project itself says is marked.

It does not say whether a chain can withstand a quantum computer, and gives no advice. Until version 0.7.44 a chain page opened with the word Yes, Partly or Not yet, derived from the stage; the word was dropped because it read as a verdict on safety, which the stages do not measure.

## What evidence each stage needs

Node code means the software that validates blocks and transactions on the official network: the full node, validator client or runtime. An SDK, wallet library or document shows how to sign, not what the network accepts, so on its own it cannot confirm a stage 3 to 5 feature.

| Stage | What must be shown | What counts as proof | Not enough on its own |
| --- | --- | --- | --- |
| 1 Research | <!--r:evidence-1-show.en-->Post-quantum research, a roadmap or plan on the team's own official channel, an open proposal or prototype code from the core developers, the foundation or the main client teams<!--/r--> | <!--r:evidence-1-proof.en-->A link to it and the author's role<!--/r--> | <!--r:evidence-1-not.en-->Work by outside contributors; a study of what an attack costs, with no plan for the chain<!--/r--> |
| 2 Proposal | <!--r:evidence-2-show.en-->A quantum-related protocol change merged into the proposal repository at Draft or later; with no proposal process, a protocol specification from the core team<!--/r--> | <!--r:evidence-2-proof.en-->The merged file, pinned to a commit; with no proposal process, the specification's address and its version or date<!--/r--> | <!--r:evidence-2-not.en-->An open pull request; a passing mention inside another proposal<!--/r--> |
| 3 Testnet | <!--r:evidence-3-show.en-->Holders can authorize a transfer with a post-quantum signature on a public testnet<!--/r--> (rules 6 to 8) | <!--r:evidence-3-proof.en-->Node code or an official release with the feature, plus testnet data showing it is switched on (a protocol setting or enacted proposal read from the chain, or a post-quantum-signed transaction in an explorer)<!--/r--> | <!--r:evidence-3-not.en-->A blog post, an SDK or a demo<!--/r--> |
| 4 Mainnet opt-in | <!--r:evidence-4-show.en-->Holders can authorize transfers on mainnet with post-quantum signatures and can choose that option at the protocol level: an address type, a key type, a lock script, or on a chain where every account is a contract, an account class<!--/r--> | <!--r:evidence-4-proof.en-->Node code or a release, plus the activation on mainnet (height, protocol version or chain setting), or a post-quantum-signed mainnet transaction<!--/r--> | <!--r:evidence-4-not.en-->Testnet only; wallets, vaults or contracts by third parties (rule 3)<!--/r--> |
| 5 Mainnet default | <!--r:evidence-5-show.en-->Post-quantum signatures authorize transfers on mainnet, and transfers require them or every official wallet, the node's own included, creates post-quantum addresses for new wallets by default<!--/r--> | <!--r:evidence-5-proof.en-->The consensus rule, or the code of each official wallet<!--/r--> | <!--r:evidence-5-not.en-->A README or website that says "default"<!--/r--> |

"Default" means what the protocol or the official wallets do for a new wallet, not how many holders have moved. Where stage 5 rests on the wallet and not on a consensus rule, it means every official wallet: each wallet the project itself publishes, the one built into the node included. A chain whose wallet still makes classical addresses unless asked, with a post-quantum option, is stage 4. So is a chain whose official wallets differ, because stage 5 needs all of them. To ask for a higher stage, open a correction with the links above.

## Evidence grades

| Grade | What counts | What it can do |
| --- | --- | --- |
| Primary source | Running code, releases, chain parameters read from the chain, the proposal repository | Can set any stage |
| Project statement | Project websites, blogs, roadmaps, and a roadmap or plan the project publishes on its own official X account | Shown on the timeline as a plan; at most stage 1 (rule 4) |
| Unverified | Media, third parties, other social posts | Listed apart until a primary source confirms it |

Every date is the day the event happened, in UTC, not the day we read about it. When an entry records our own check (for example, "no post-quantum proposal in the repository" or a block height read from an explorer), it is dated on the check day and marked **checked**, and it is left out of the monthly milestone chart. A data source run by the project itself, or by its community, is labelled as such on the chain page.

## Dimensions beside the stage

The stage answers one question. The table and chain pages add the dimensions below, each with a fixed definition, a source and a date. None of them changes a stage.

| Dimension | What it counts | Where it comes from | How often | Limits |
| --- | --- | --- | --- | --- |
| Standard status | Given per scheme, so a chain that names two schemes has two statuses (Ethereum: ML-DSA is a NIST standard, Falcon is selected but not final). Each scheme is a NIST standard (ML-DSA, SLH-DSA), NIST-selected but not final (Falcon / FN-DSA, SPHINCS+), a variant whose version no outside body has reviewed (a project's own Dilithium, a deterministic Falcon, a reduced-usage SLH-DSA profile), stateful hash-based (XMSS, WOTS+), the project's own construction, or none. | The algorithm labels in `chains.json` | Each review | Says what the scheme is, not how well the chain implemented it |
| NIST security category | Stage 3 and up only ("not applicable" before a scheme is deployed). The NIST category of each parameter set the entry names (ML-DSA-44 is 2, ML-DSA-65 is 3, ML-DSA-87 is 5, Falcon-512 is 1, Falcon-1024 is 5, SLH-DSA-SHA2-128s is 1) | The parameter set named in the algorithm text | Each review | A family named without a parameter set is shown as not stated; an own construction is not assessed |
| Design | Post-quantum native (the current mainnet has used post-quantum signatures by default since genesis), added later (launched with classical signatures, post-quantum signatures now run on a public testnet or mainnet: stage 3 and up), or not yet (stage 0 to 2) | `kind` and the stage | Each review | A chain relaunched from a new genesis counts as native from that genesis |
| Evidence boundary | Tags beside a stage 4 or 5 rating: own construction, variant not reviewed, no audit found, and no independent network data (outside the top `TOP_N`, where the only block data we read comes from the project's own node or explorer) | Standard status, `audit` and `network` in `chains.json` | Each review | The stage is unchanged; the tags show where the evidence stops |
| Availability | Whether new accounts get post-quantum signatures by default, can opt in on mainnet, only on a testnet, or not at all | Follows the stage (5, 4, 3, below 3) | Each review | Says nothing about coins already held under old keys; see migration |
| Signatures per payment | How many signatures must verify before one payment from one holder's own address is accepted: a single signature; a classical signature and one or two post-quantum signatures together; or two post-quantum signatures together, with a note on whether the two rest on the same kind of mathematics. A coin spent with a proof instead of a signature is listed on its own as "no signature, a proof". A chain can be in more than one group; each way of signing is marked default, optional, testnet or old | `signed_by` in `sig_sets` of `chains.json`, read from the code that checks the payment | Each review, and when that code changes | "Either one is enough" is a single signature. Several people signing (multisig) and validators' votes are not counted. It says what is required now, not whether the scheme can be replaced later; that is crypto-agility |
| Migration | How coins under classical keys move to post-quantum keys: native (none exist), available, testnet, planned, none or unknown | `migration` in `chains.json`, with a primary source or the project's own claim | Each review, stage 2 and up | A plan is recorded as planned even when its date is set |
| Audit | Whether an outside firm published a report whose scope covers the post-quantum signature code now live: audited, partial (scope or version does not match), none found, unknown | `audit` in `chains.json`, with the report or the place we looked | Each review, stage 3 and up | Self-reviews, bug bounties and proofs of an upstream library are not audits; "none found" means we did not find one |
| Exposure | Coins behind public keys already visible on chain | `exposure` in `chains.json`, only where published research gives a figure | When new research appears | Estimates differ by method; we show one published figure with its date and name the others |
| Post-quantum progress | Post-quantum events with a primary source dated in the 90 days before the check date, and the newest such event. Counted: the core team opens or merges a post-quantum proposal in the official process; the official client merges post-quantum code; a testnet or mainnet turns on or changes a post-quantum scheme; an official release whose notes include a post-quantum change; an audit report of the post-quantum code; the mainnet launch of a post-quantum native chain. Not counted: ordinary releases, comments and statements, target dates and roadmaps, checks that found nothing new, proposals by outside contributors, and changes that touch only validators, not holders' signatures | Milestones in `chains.json`; an entry that does not count has `progress: false` and is shown greyed on the timeline | Each review | Counts what we recorded, not all work in progress; our own checks are left out |
| Post-quantum mainnet start date | The day post-quantum signatures could first be used on the current mainnet; it does not change when a chain later makes them the default | `pq_mainnet_since` in `chains.json` | Each review, stage 4 and up | Left blank rather than guessed when no source gives the date |
| Code activity | Commits to the main repository's default branch in 90 days, leaving out `[bot]` authors | GitHub API, daily automated check | Daily | Background only: counts every kind of change, not post-quantum work |

We do not count commits by keyword. Words like "quantum" or "dilithium" match renames, dependency bumps and comments as easily as real work, miss work described in other words, and reward projects that write more commit messages. Post-quantum progress is counted from sourced milestones instead.

## Categories

Every chain is in one of three categories, decided by two facts and nothing else: is there a mainnet (a mainnet genesis with blocks visible on a block explorer), and did that mainnet start with post-quantum signatures as the default for new wallets? The stage and the market cap play no part.

| Category | Rule | Stages |
|---|---|---|
| **Chains that need upgrading** (`needs_upgrade`) | A mainnet that launched with classical signatures (ECDSA, EdDSA and the like) | 0 to 4; stage 5, marked “Upgrade complete”, once post-quantum signatures become the default for new wallets; the chain stays in this category |
| **Post-quantum native** (`native`) | A mainnet whose new wallets have used post-quantum signatures by default since its genesis | Always 5 |
| **Pre-mainnet** (`pre_mainnet`) | Designed for post-quantum signatures from the start, but none seen on a mainnet yet: only a testnet or devnet, or a mainnet still without them. Pending listing: on a page of its own, not counted in any total, table or chart | 0 to 3 |

The category is worked out from `kind` and `network_status` in `data/chains.json`, not stored; the API carries it as `category`, and the older `group` field stays for existing users.

Edge cases:
- A relaunch counts from the new genesis: an old chain that starts again from a new genesis with post-quantum signatures by default is post-quantum native.
- Where both kinds of signature exist, the default for new wallets decides: classical by default with a post-quantum option is a chain that needs upgrading, at stage 4.
- A project with no mainnet yet becomes post-quantum native on the day of its mainnet genesis, with a primary source, recorded in the stage history. It can be listed once it passes the three listing tests, <!--r:mainnet_days-->90<!--/r--> days in a row among them.
- A mainnet that stops producing blocks keeps its category; its network status shows that blocks have stopped.
- Layer 2s and sidechains are judged by the signatures on their own chain, not by the layer 1 under them.
- A project that has only a testnet is not listed yet. If it was designed for post-quantum signatures from the start, it can be pending listing, on a page of its own that says what is missing.
- The category ignores the market cap and the project's own claims. The market cap decides only which chains that need upgrading are listed.

## Worked examples

Real chains where the rules left room, and how they were read. The site shows the result in one table ([edge cases](https://balance0014.github.io/post-quantum-blockchains/edge-cases/)).

- **Kaspa: no proposal merged, but a public testnet has the signatures switched on → stage 3** What happened: No proposal with post-quantum signatures is merged in kaspanet/kips; KIP-22 (October 2026) only hides public keys and is not merged either. On 25 December 2026 developers opened a public testnet, TN14, with hash-based signatures on from its first block. How we rate it: Steps can be skipped. Stage 3 asks for a public testnet where holders can authorize transfers with it, shown by released node code and on-chain settings. TN14 has both; today’s mainnet has it switched off, so not stage 4.
- **Cardano: the problem statements did not count; the merged CIP-0206 does → stage 2** What happened: Two problem statements were merged first: CPS-0027 (12 May 2026) and CPS-0030 (19 August). CIP-0206, functions that check ML-DSA and SLH-DSA (PR #1300), followed on 8 December 2026. It comes from an outside team, Quantova Inc, with status Proposed and no implementation listed. How we rate it: A problem statement proposes no change, so those two did not raise the stage. CIP-0206 does, and it is merged: stage 2. That its author is an outside team makes no difference.
- **Bitcoin: proposals merged, but they only hide keys → capped at stage 2** What happened: BIP-360 (P2MR, an output that keeps the public key hidden while coins rest) and BIP-361 (moving coins and retiring old signatures) are merged as drafts. Neither has a post-quantum signature. How we rate it: Merged proposals make stage 2. Hiding a public key reduces exposure but is not a post-quantum signature; stage 3 waits for one on a public testnet.
- **XDC Network: a prototype for validator signatures → holders' keys unchanged, stage 1** What happened: XDC Network's Falcon prototype sits on an unmerged branch and signs blocks and votes. How we rate it: A stage says whether holders can protect their own coins. Validator signatures protect blocks and consensus, not accounts, so this counts as research. The chain’s page still shows it, outside the 90-day count.
- **Starknet (stage 4) and Stellar (stage 2): when an account contract counts** What happened: On Starknet every account is a contract. We read 7 post-quantum account classes declared on mainnet (Falcon-512 or SLH-DSA): two from OpenZeppelin Contracts for Cairo v4.1.0-rc.0 (a pre-release), others from individual developers, such as S2morrow and Bramble. None has a public audit. How we rate it: Starknet is the exception because its protocol leaves signing to the account contract, so a class holders can use on mainnet makes stage 4. Its page names the author and says no audit was found. Compared with Stellar: Stellar’s built-in accounts sign with Ed25519. Its contracts can check ML-DSA, but coins must move into somebody’s contract, which does not count. It moves up when an ordinary G… account can add a post-quantum signer; the Stellar Development Foundation aims for 2027.
- **Ethereum, Solana and Hyperliquid: which test network counts for stage 3** What happened: Ethereum: hegota-devnet-0, a developer network for the next upgrade, accepts transfers signed only with leanSPHINCS. Sepolia and Hoodi do not. Solana: Edgenet, a separate cluster that may be short-lived, accepts transactions signed with ML-DSA-44. Hyperliquid: on 26 December 2026 its testnet accepted an SLH-DSA key for an address, then that address's next action. We read no transfer signed with one; the node code is not public. How we rate it: A running test network counts if run by the project, on the chain's protocol and open to anyone. So Ethereum, Solana and Hyperliquid are at stage 3.

## Which chains are listed

The market-cap cut-off (`TOP_N` below) is `top_n` in [`data/rules.json`](../data/rules.json), now <!--r:top_n-->200<!--/r-->; the home page, the share image, `llms.txt` and `validate.py` all read it.

- **Chains that need upgrading, among the largest coins.** Every coin in the CoinGecko top `TOP_N` by market cap that pays fees or secures consensus on a network of its own, layer 1 or layer 2. Stablecoins, tokenized funds and commodities, wrapped and staked tokens, and exchange, app, governance or meme tokens without their own network are left out. Each coin left out is in `not_listed` in `data/chains.json` with its reason, and [`scripts/rank.py`](../scripts/rank.py) and `validate.py` fail CI when a top-`TOP_N` coin is in neither list.
- **Outside the largest coins.** <!--r:own-initiative.en-->Outside the top 200, we add only three kinds of projects on our own initiative: (1) post-quantum native projects; (2) chains that launched with classical signatures and have taken a documented post-quantum step of their own, with a primary source (a proposal, a testnet, code or an official roadmap); (3) chains that many people are searching for or talking about now. Other projects need to be submitted for consideration. Every project outside the top 200 must pass the same three listing tests.<!--/r--> The three tests are in [the listing bar](methodology.md#the-listing-bar); `validate.py` fails a listed chain that needs upgrading, is outside the top `TOP_N` and is at stage 0, unless it was in the top `TOP_N` before or `data/chains.json` records why it is listed (`found_by`: many people searching or talking, or submitted).
- **Post-quantum native and pre-mainnet projects.** Of those we find ourselves, we add projects with <!--r:activity.en-->public code or a running network and at least one sign of activity: a CoinGecko or CoinMarketCap listing, 50 or more stars on the main GitHub repository, or posts from the project or its community in the last 30 days (the team's own commits do not count). A submitted project needs no sign of activity, only the three tests.<!--/r--> A project without a running mainnet is pending listing until its mainnet has run for <!--r:mainnet_days-->90<!--/r--> days in a row ([the three tests](methodology.md)). Projects with only a white paper are kept as leads, not listed.

## Network status

Each chain names the explorer or public RPC it is read from (`network.probe` in `data/chains.json`). [`scripts/patrol.py`](../scripts/patrol.py) reads the newest block, the latest release and the commits of the main node repository, then sets one status:

| Status | Shown when |
| --- | --- |
| Running | The newest block is within the limit, and the main repository had at least one commit in the last 90 days (or no repository is tracked). |
| Blocks yes, code quiet | The newest block is within the limit, but the main repository had no commits in the last 90 days. |
| No recent blocks | The chain's endpoint and an independent explorer both show a newest block older than the limit. |
| No new block read | The endpoint answers and its newest block is older than the limit, and no independent explorer confirms it. The page says since when no new block was read. |
| Check unavailable | The endpoint did not answer, or the chain has no public endpoint. |

**The limit** is `max(10 minutes, 6 × target block time)`. Most chains get 10 minutes. Chains whose target block time is longer than 100 seconds get six target block times, for example 60 minutes for Bitcoin. Block times follow a roughly exponential distribution on proof-of-work chains, so a healthy chain shows a block older than six target times in about 1 check in 400 (e⁻⁶). A slow chain must state its target block time and the source of that number (`block_interval_s` and `block_interval_source`).

Public RPCs often sit behind load balancers, and a lagging node can answer with an old block. The automated check reads every endpoint at least twice, three seconds apart, and a third time when the two reads disagree; it keeps the highest block and records when it read it and every height it saw. When the newest block is older than the limit, the automated check reads an independent explorer (`network.check`), if the chain has one. A chain is marked stopped only when both sources agree; with one source, the page says that no new block was read, and since when. For the chains at stages 4 and 5 a second check looks every hour ([`scripts/halt_watch.py`](../scripts/halt_watch.py)): a newest block over an hour old and over ten block times old is written to the page at once.

**The 90-day window** runs from the date of the automated check minus 90 days. Commits are counted on the default branch of the repository in `code.repo`; repositories in `code.also` are shown but don't change the status. A repository hosted outside GitHub names its host in `code.host` (and the host's software in `code.host_name`); the chain page links to it and says its commits are not counted, and its status never becomes "no code commits". Official mirrors elsewhere go in `code.mirrors` as links and are not counted. The latest release is the one GitHub marks Latest, or the newest stable release by date; drafts, pre-releases and names with pre, alpha, beta or rc are left out. A repository with none of these shows its newest tag.

## Algorithm labels

| Label | Meaning |
| --- | --- |
| ML-DSA · NIST FIPS 204 | ML-DSA as published in NIST FIPS 204 (August 2024) |
| SLH-DSA · NIST FIPS 205 | SLH-DSA as published in NIST FIPS 205 (August 2024) |
| Falcon · NIST-selected (FN-DSA) | Selected by NIST and being standardized as FN-DSA (FIPS 206, not final yet) |
| XMSS · IETF RFC 8391 | Stateful hash-based signature standardized in RFC 8391 |
| NIST family · pre-standard version or parameters not reviewed | From a NIST-selected family, but a pre-standard version or a parameter set not reviewed here |
| SPHINCS+ · basis of SLH-DSA | The submission NIST standardized as SLH-DSA; pre-standard versions differ in details |
| A component of XMSS (RFC 8391); not approved on its own in NIST SP 800-208 | A one-time signature such as WOTS+, a building block of standards like XMSS |
| Not a NIST standard | Not standardized by NIST or the IETF |
| Custom construction | Designed by the project itself, without an outside standard |
| No post-quantum scheme yet | The chain has no post-quantum signature scheme |

### On the algorithm map

The map groups each scheme a chain uses by NIST's mathematical family and colors it by NIST status. Families: lattice-based, hash-based (stateless or stateful), multivariate, code-based, isogeny-based, MPC-in-the-Head and symmetric-based; families with no listed chain are left out. A project's own construction sits in the family it is built on, and a variant of a NIST scheme has a dashed outline.

| Status | Meaning |
| --- | --- |
| Final standard | FIPS 204 (ML-DSA) and FIPS 205 (SLH-DSA), published 2024-08-13 |
| Selected, standard in development | FN-DSA (Falcon): selected by NIST; FIPS 206 is not final |
| Stateful hash-based standard | NIST SP 800-208 (LMS/HSS, XMSS/XMSS^MT), final 2020-10-29 |
| Round 3 candidate | In round 3 of NIST's additional signatures call (8 candidates, among them UOV, MAYO, SQIsign and FAEST); NIST expects the round to take about two years |
| Not selected by NIST (round 3 finalist, 2022) | A round 3 finalist NIST did not advance. Rainbow: NIST IR 8413 judged all submitted parameter sets below their security targets and the Rainbow-I (SL1) parameters practically attackable; Beullens (2022) recovers keys for the round-2 SL1 parameters, Rainbow(16,32,32,32). No source says the scheme fails at every parameter set |
| Publicly broken at every parameter set | A public attack breaks the scheme whatever the parameters, as for SIKE in 2022. No signature scheme on the map is in this group |
| Not submitted to NIST | Not in a NIST standard or call, for example WOTS+ used on its own or a project's own construction |

## Posts on X

`x_talk` records posts on X about a chain's quantum plans, only from people or official accounts with a public identity (such as founders, foundations, core developers, proposal authors, researchers, wallets, exchanges and official accounts). The post itself must be about quantum computing or post-quantum work; a project's ordinary updates (releases, forks, wallet listings, audit dates) are not listed, on post-quantum native chains too. `scripts/validate.py` checks that both summaries name the quantum or post-quantum content. Each entry has the post's date, who wrote it and their stated role around the chain (in English and Chinese), the type (`plan`: a plan or timeline, `proposal`: a proposal discussion, `release`: something shipped, `research`, or `statement`), a one-sentence summary in English and Chinese, the link and the day we opened the post to check it. Entries are listed newest first and each post appears once; a chain page shows the three newest and the rest behind "Show more". Ordinary users are not named, and questions from holders are not published. These are claims: they never change a stage, with one exception. A roadmap or plan that a project publishes on its own official account is published on its own channel, so it supports stage 1, and never more (rule 4); it is then a row on the chain's timeline too. A chain with no entries shows nothing rather than "nobody said anything", so a decentralized chain without a spokesperson is not marked down.

## Data and scripts

| File | Written by | Holds |
| --- | --- | --- |
| [`data/chains.json`](../data/chains.json) | People, through pull requests | Stage, milestones, summaries, algorithm labels, the endpoint and repository to check, the top-`TOP_N` coins left out |
| [`data/network.json`](../data/network.json) | [`scripts/patrol.py`](../scripts/patrol.py), daily | Newest block, latest release, commits in 90 days, watched proposals, status |
| [`data/holders.json`](../data/holders.json) | People, through pull requests | Three sentences per chain for the "For holders" block: where a holder stands today, the signal to watch, whether to act now; the classical signature in use (`classic`, or `signs`), official calls to move coins (`calls`) and the plan's timing (`when`); written only from the chain's record. For some chains also `asks`: the questions a holder really asks (is my public key already visible, what will I have to do later, is a new key enough, is a post-quantum address private, what about past private payments), each answered in at most three short sentences with its own primary source; only where a source answers it, never resting on an X post, and a date goes in `when`, called a target |
| [`data/privacy-coins.json`](../data/privacy-coins.json) | People, through pull requests | The privacy-coin page: for each privacy coin tracked here, whether coins could be stolen and whether past payments could be read, each with its source, and the stage it was written at (the build stops when the chain's stage moves); the coins we have not checked, by name |
| [`data/page-dates.json`](../data/page-dates.json) | [`scripts/page_dates.py`](../scripts/page_dates.py) `--record`, after a build | For each page in the sitemap, the day its own words last changed (the sitemap's `lastmod`) and a signature of those words; `tests/test_page_dates.py` fails when a change is not recorded |
| [`data/stage-history.json`](../data/stage-history.json) | People, through pull requests | Method versions with the day each took effect, each chain's first published stage and every stage change since, with reason and source, and whether a step of the chain or its project stands behind the change (`chain_step`: `true` when one does, on a day of its own that can be long before the change; `false` when only the rating changed, which is never listed or shared as news). A chain added after the first release needs its `first` entry (the day it was listed and the release): the "New" tag reads it for 14 days, and `scripts/validate.py` fails a chain without one |
| [`data/nist-signature-people.json`](../data/nist-signature-people.json) and [`data/nist-signature-labels.json`](../data/nist-signature-labels.json) | People, through pull requests | Every signature scheme submitted to NIST and the people named on it, from NIST's pages, for the signature designers page; the labels file holds the standard names, withdrawals and the Chinese text of each NIST status note |
| [`data/authority-timeline.json`](../data/authority-timeline.json) and [`data/authority-timeline-labels.json`](../data/authority-timeline-labels.json) | People, through pull requests | Official documents on the move to post-quantum cryptography (date, agency, title, verbatim quote, deadlines) and announced milestones, for the official timeline page; the labels file holds the Chinese text |
| [`data/token-economics.json`](../data/token-economics.json) and [`data/token-economics-labels.json`](../data/token-economics-labels.json) | People, through pull requests | Consensus, issuance, burning and supply cap per chain, each with verbatim evidence and its address, for the tags in the main table and the chain pages; CoinGecko supply is kept for reference only and never used as evidence. The labels file holds the short public line, in English and Chinese, for each recorded disagreement between sources |
| [`data/icons.json`](../data/icons.json) and `scripts/site/icons/` | People, through pull requests | The coin icon shown for each chain, 64 px, with the exact https file it was copied from (the project's own GitHub organization avatar or a logo file it publishes). `scripts/validate.py` checks that every icon file has an entry with a source and every entry has a file; a chain without a clear source from the project gets no icon and no placeholder, and its reason is recorded under `none`; a chain with neither fails the check |
| [`data/authority-candidates.json`](../data/authority-candidates.json) | `scripts/official_watch.py` (daily automated check) | New official documents found in the Federal Register, NIST's publication search and NIST news, waiting to be checked against the original; not shown on the website |
| `data/changes/<date>.json` | [`scripts/patrol.py`](../scripts/patrol.py), daily | What differs from the previous automated check |
| [`data/market_cap.json`](../data/market_cap.json) | [`scripts/rank.py`](../scripts/rank.py), daily | CoinGecko's top `TOP_N`: rank, ID, symbol and name only |
| [`data/projects.json`](../data/projects.json) | People, through pull requests | The projects that already use post-quantum cryptography; the tracker links these entries with `projects_id` |
| `data/chains/<id>.json`, `badges/` on the website | [`scripts/build_site.py`](../scripts/build_site.py), on every build | The JSON API (one file per chain and `data/chains/index.json`), and each chain's badge and card in English and Chinese |

[`scripts/build_site.py`](../scripts/build_site.py) builds the website from these files, and [`.github/workflows/pages.yml`](../.github/workflows/pages.yml) publishes each release when its version tag is pushed (`.github/workflows/release.yml`) and the daily automated check's data.

`chains.json`, `sources.json` and `network.json` start with a `license` block: CC BY 4.0 from version 0.6.0, with the credit line to show; see [LICENSE](../LICENSE).

## How it stays current

- **Daily**, [`.github/workflows/patrol.yml`](../.github/workflows/patrol.yml) reads each chain's newest block, latest release, commits in 90 days and market-cap rank, and publishes them once every check passes. Anything that needs judgment (a changed proposal, merged post-quantum code, a network that stopped) goes into an issue, and each item is checked against its source before the page changes. The automated check never changes a stage. If a scheduled run fails, [`.github/workflows/ops-alert.yml`](../.github/workflows/ops-alert.yml) opens an issue labelled `ops` (one per workflow, later failures add a comment) and closes it after the next successful run.
- **By hand**, a chain with something new is checked against its sources that day, and every other row at least every 45 days; `last_reviewed` is the date. A coin new to the top `TOP_N` (named by the daily check) is classified.
- **On every change**, CI checks ten facts in [`data/golden.json`](../data/golden.json) that were checked against pinned primary sources (for example Algorand's consensus version 42, NEAR's protocol version 85 and Raqcoin's default key configuration 274). An edit that drops or contradicts one fails, and [`scripts/golden.py`](../scripts/golden.py) `--online` confirms that each pinned source still shows its fact.
- **Any time**, anyone can [report a correction](https://github.com/Balance0014/post-quantum-blockchains/issues/new?template=correction.yml) or [submit a project](https://github.com/Balance0014/post-quantum-blockchains/issues/new?template=new-project.yml) with primary sources. The automatic reply comes at once, a maintainer replies within 2 days, and a decision usually comes within 3 days.
