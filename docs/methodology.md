# How to read and update the data

## Scope

The project dataset started with the data behind the two October 23, 2026 maps and is open to new submissions. Any project that meets the evidence bar below can be listed. Inclusion is not an endorsement or a claim of complete market coverage, and listing is never paid. A submission needs public technical material that identifies the project and supports a specific cryptographic use. A ticker or a marketing claim alone is not enough.

A chain whose mainnet runs can be listed while its post-quantum part is opt-in or still on a testnet; its page says so. A project that has only a testnet or a demonstration can be pending listing, not listed. A new submission does not need to claim whole-chain post-quantum security.

## The listing bar

Listing is free, is not for sale and is not a recommendation or a rating. The same rules are on the site at <https://balance0014.github.io/post-quantum-blockchains/listing/>.

**Who it applies to.** <!--r:scope.en-->Every project outside the top 200 coins by market cap on CoinGecko, whether it was submitted by its team, by someone else or found by us, and whether it is new or already listed. Projects in the top 200 are collected by us and do not go through this. A project listed while it was in the top 200 keeps its place if it later drops out.<!--/r-->

**What we add ourselves.** <!--r:own-initiative.en-->Outside the top 200, we add only three kinds of projects on our own initiative: (1) post-quantum native projects; (2) chains that launched with classical signatures and have taken a documented post-quantum step of their own, with a primary source (a proposal, a testnet, code or an official roadmap); (3) chains that many people are searching for or talking about now. Other projects need to be submitted for consideration. Every project outside the top 200 must pass the same three listing tests.<!--/r-->

**Listed.** All three tests must be true:

1. <!--r:test-blocks.en-->The mainnet is producing blocks, and the block data is public. The project's own block explorer counts.<!--/r-->
2. <!--r:test-code.en-->The node code is public, so anyone can run a node and check.<!--/r-->
3. <!--r:test-days.en-->Mainnet has run for 90 days in a row. If mainnet starts again from a new genesis block, the count starts again too.<!--/r-->

Listing doesn’t require independent evidence, disclosure of who’s responsible or of presale and team token allocations, or an audit. When one is missing, the chain's page shows a note: "Block data can be checked in only one place" (or, where that place is the project's own node or explorer, that it comes only from there) or "Responsible party, presale or team coins not stated". Whoever submits on a project's behalf puts one line we give them (`pqb-verify-<issue number>`) on the project's website or in its official code repository; that decides only who may submit, never whether a project is listed.

**Declined at once**, any one of these:

- <!--r:declined-1.en-->The project promises returns.<!--/r-->
- <!--r:declined-2.en-->It rewards people with coins or deposits for each person they bring in, or pays through several levels of referrals.<!--/r--> <!--r:declined-2-more.en-->A referral reward includes a share of trading fees paid in the project’s own coin, even when an exchange or app run by the same team pays it.<!--/r-->
- <!--r:declined-3.en-->It pretends to be another project.<!--/r-->
- <!--r:declined-4.en-->It has a credible record of fraud.<!--/r-->
- <!--r:declined-5.en-->It describes our listing as a certificate, an endorsement or proof of security.<!--/r-->

The reply names the rule. <!--r:appeal.en-->After a decline you can appeal once with a new source, and we answer within 3 days.<!--/r--> It is not reviewed again without something new.

**Pending listing.** <!--r:pending.en-->A project that fails one of the three tests but meets no rule for rejection goes to the Pending listing block. Its page stays up, marked "Pending listing", with what is missing.<!--/r--> <!--r:not-counted.en-->It is not counted in the table, the charts or any total.<!--/r--> Its page also says, for the <!--r:mainnet_days-->90<!--/r--> days, the first date they can be confirmed. <!--r:pending-after.en-->When the tests are met and we have checked them, the project is listed. A project still short after 90 days in Pending listing is checked once more against all three tests. Falling short alone is no reason for removal; those are listed under Removal.<!--/r--> <!--r:pending-material.en-->If we cannot read the network at all, through an explorer or a public node, a new project waits for material first and has no page yet.<!--/r-->

**Removal.** <!--r:removal.en-->A listed project leaves the main table only when one of these is confirmed at its source: (a) there has been no new block for 30 days in a row, confirmed on two separate daily checks; (b) the project announces that the network is shut down; or (c) it meets any of the criteria for being declined at once, fraud included, and then it is removed the same day.<!--/r--> A project pending listing is removed for the same reasons. The Changes page records the fact and its source, nothing without a clear source, and its old page shows a short note instead of an error. Removed projects are recorded in `data/removed.json`.

**Not networks.** <!--r:not-networks.en-->Wallets, code libraries and papers are not networks. The 90-day rule does not apply to them; they go to the resources list instead.<!--/r--> The list: [resources](resources.md).

**Where each result shows up.** Listed: the main table, the project's page and the Changes page. Pending listing: the Pending listing block below the main table and the project's page. Removed: the Changes page and the project's old address. Declined: not on the site; the reply on the issue names the rule.

**In the data.** Each chain in `data/chains.json` may carry `listing`: `{"status": "listed" | "watch", "since": date, "missing": ["code", "mainnet_90d"], "note": {en, zh}}`. A chain without it is listed, and so is a chain whose `missing` names neither `code` nor `mainnet_90d` (older entries may still name `independent` or `disclosure`, which show as notes). The `data/chains.json` published on the website applies this: every entry there says `listed` or `watch`, the same as `chains.csv` and the per-chain files. The file of that name in this repository is the working record and says `watch` for a few more chains. `mainnet_90d` means that we have not confirmed the <!--r:mainnet_days-->90<!--/r--> days, not that they have not passed; `eligible_on` is the first day they can be confirmed, and from that day the daily report names the chain until it has been checked. Every count, table, chart, picker, image, sitemap and text file on the site takes its chains from one function, `scripts/listing.py`; no script changes a status. A chain pending listing that climbs into the top <!--r:top_n-->200<!--/r--> is listed for review in the daily report; nothing changes by itself.

## Evidence

- Use original standards and algorithm specifications for parameter sizes and standardization status.
- Use release notes, governance records, implementation code and deployment records for project-specific claims. Pin code to a commit when possible.
- Treat an explorer as evidence of the activity it shows, not proof of user adoption, decentralization or correct cryptography.
- Label community histories and project claims. Neither is an independent security review.
- Where sources disagree, narrow the statement to what they support. Do not turn an unresolved claim into a confident label.

Each project has a `last_reviewed` date, source IDs and notes on milestones, consensus, signing and agility. `data/sources.json` resolves the source IDs and describes their purpose. The repository revision checks have their own date. A matching commit does not establish that a live network is still running that code.

## Dates and networks

`timeline_year` refers to the milestone shown, not always the chain's genesis. Algorand is placed at its 2022 State Proofs deployment; its mainnet launched in 2019. QANplatform is placed at its 2024 public testnet announcement. Raqcoin's 2018 entry refers to predecessor genesis, not adoption of every current signing option.

Consensus and cryptographic features describe the entry's `last_reviewed` date, not necessarily the original milestone date. Mainnet, testnet, optional accounts, demonstrations and planned upgrades must remain distinct.

## Cryptographic roles

**Transaction signatures** authorize spending. **Validity proofs** establish that a computation or state transition follows specified rules. **KEMs** establish shared secrets. These are different jobs.

The algorithm map's signature families are lattice-based, hash-based and multivariate, with validity proofs in a column of their own. KEMs such as lattice-based ML-KEM and code-based HQC are left out of the map because they don't sign anything. The families shown do not cover every family represented in NIST's post-quantum work. HQC's original PQC Round 4 selection and UOV's additional-signatures Round 3 candidacy are different processes.

`crypto_uses` records the role as well as the family. Neptune's hash-preimage spending conditions and Triton STARKs are not ordinary signature schemes. Starknet's proof system does not establish that all user accounts use post-quantum signatures.

## Signatures per payment

How many signatures one payment needs today, read from the code that checks them (`signed_by` in each row of `sig_sets`): one; a classical and a post-quantum one together, where both must verify; or two post-quantum ones together. Where a holder may use either of two signatures, those are two single signatures, not a pair. The answer is given apart for mainnet's default, for what a holder can choose and for a public testnet; proposals, experimental code and keys only validators use are left out. Where a payment can carry more than one signature, each combination has one of three words (`pair_rule`): required for every payment (the chain accepts no other way to pay), wallet default (the wallet signs this way unless told otherwise, and the chain accepts others) or optional (the holder has to turn it on). A chain that spends with a proof and no signature is recorded as that. Whether a chain can change its signature later is a different question, answered under crypto-agility.

## Crypto-agility

Record the actual mechanism: choosing a parameter set, rotating to a different scheme, deploying a verification script or activating a protocol upgrade. These provide different flexibility and have different conditions. A hybrid signature or multisig feature alone does not establish the ability to replace an algorithm.

Crypto-agility is "the capabilities needed to replace and adapt cryptographic algorithms" without disrupting the running system (NIST CSWP 39upd1, "Considerations for Achieving Crypto Agility: Strategies and Practices", final, first published 19 December 2025, updated 29 June 2026).

Every chain carries exactly one `agility` value: `yes` (the protocol already lets a key or account use another algorithm or parameter set without a fork), `fork` (replacing the algorithm requires a fork) or `unknown` (not stated in the sources read). The mechanism is sourced plain text in `agility_note`, such as "per-key configuration selects the algorithm" or "account abstraction (ERC-4337)"; it is shown on the chain page under the value and is never a category. The home filter row "Crypto-agility" counts chains by the three values.

## Size comparisons

All values are bytes for a named parameter set and encoding. Falcon points use padded signatures. The RSA reference uses a PKCS #1 DER public key with exponent 65537. The XMSS example includes a four-byte public-key identifier; it is not QRL's serialized transaction format.

The two UOV-Is points use the same parameter set with compact and expanded public keys. They are not two security categories. Their category is a submission target, not certification of a blockchain deployment. Compare security assumptions, implementation needs and deployment scope alongside size. Do not infer fees, TPS or device compatibility from size alone.

## Deployment status in the charts

The timeline, the README summary and the counts in them sort each project into one of three groups, using only the data. **Not on mainnet yet:** `network_status` isn't `mainnet`. **Opt-in or demo:** every entry in `crypto_uses`, other than a validity proof, has "opt-in" or "demonstration" in its scope. **On by default:** everything else. Write the scope accordingly when you add or correct an entry.

## Application notes and the SEC-hosted document

The original October 23 algorithm map cited a third-party PQFIF submission hosted on SEC.gov for conceptual financial-use examples. It is not an SEC position, standard or endorsement. The relevant material is Appendix A, pages 62 and 69. It is not used to validate the size table or project security.

Engineering statements are tied to algorithm specifications: small signatures can reduce one part of bandwidth use; large public keys still cost storage and transfer; stateful signatures require state management. None of these facts alone establishes the best algorithm for a particular blockchain or device.

## Updating the map

Change the affected claim, attach sources and update that entry's review date. Record substantive corrections in the changelog. Then run `scripts/export.py`: it redraws both charts and rebuilds the tables, CSVs and README summaries from the JSON. Each chart is stamped "data as of" the latest review date in the data it draws on. CI fails if a committed chart or table no longer matches the data, so a chart can't silently go stale. Earlier editions, including the hand-drawn October 23 maps, stay in the git history.

Submissions and corrections get a maintainer's reply within 2 days, and a review decision usually within 3 days. Each day a group of chain pages is read again, sentence by sentence, against its sources. An entry's `last_reviewed` date says when it was last checked, and a repository update date is not a promise that every network has been checked that day.

## Bitcoin migration notes

Migration notes sit outside the project dataset. They identify the framework author, source edition, adoption status and assumptions behind any calculation. The [BRUTER note](../research/bitcoin-migration/r8-bruter/README.md) separates r8's scenarios from a historical chain-capacity model and discusses the rights of holders whose funds remain under old rules. Source scope and bilingual diagram pairs are recorded with that note. Adding a note does not change the dated project's deployment classification.
