# How to read and update the data

## Scope

The project dataset started with the data behind the two October 23, 2026 maps and is open to new submissions. Any project that meets the evidence bar below can be listed. Inclusion is not an endorsement or a claim of complete market coverage, and listing is never paid. A submission needs public technical material that identifies the project and supports a specific cryptographic use. A ticker or a marketing claim alone is not enough.

Projects with testnets, demonstrations or opt-in features can be included when those limits are explicit. A new submission does not need to claim whole-chain post-quantum security.

## The listing bar

Listing is free, is not for sale and is not a recommendation or a rating. The same rules are on the site at <https://balance0014.github.io/post-quantum-blockchains/listing/>.

**Who it applies to.** Every project outside the top 200 coins by market cap on CoinGecko, whether its team submitted it, someone else did, or we found it, and whether it is new or already listed. Projects in the top 200 are collected by us and do not go through this. A project listed while it was in the top 200 keeps its place if it later drops out.

**Listed.** All five must be true:

1. The code is public, and it is clear which running network it belongs to.
2. Mainnet has run for 90 days in a row, and anyone can check that at any time.
3. At least one proof anyone can check comes from outside the project: an external audit, a third-party block explorer or independently run nodes, public support from a third-party mining pool, or a market for the coin on an exchange that CoinGecko tracks.
4. The person submitting can speak for the project: they put one line we give them (`pqb-verify-<issue number>`) on the project's website or in its official code repository. This applies only when the project's own team submits; for a submission by someone else, or a project we found, the page says "not submitted by the project".
5. It says who is responsible, whether there was a presale and how many tokens the team kept. A project with no team says "no project team" and gives the source. What we cannot find in public sources counts as not met.

**Declined at once** (any one): it promises returns; it rewards people with coins or deposits for each person they bring in, or pays through several levels of referrals (airdrop points for referrals are not that, but the page says so); it pretends to be another project; it has a credible record of fraud; it calls our listing a certificate, an endorsement or proof of security. The reply names the rule. A declined project can appeal once with a new source and gets an answer within 3 days; it is not reviewed again without something new.

**Watchlist.** A project that hits no decline rule but does not meet all five is under watch: its page stays up, marked "Under watch" with what is missing, and it is not counted in any table, chart or total. When the missing points are met and checked, it is listed. A project still short after 90 days under watch is checked once more and removed if nothing has changed.

**Removal.** A listed or watched project that hits a decline rule is removed the same day. The Changes page records the fact and its source, nothing without a clear source, and the old address shows a short note instead of an error. Removed projects are recorded in `data/removed.json`.

**Wallets, code libraries and papers** are not networks: the 90-day rule does not apply and they go to the [resources list](resources.md).

**Where each result shows up.** Listed: the main table, the project's page and the Changes page. Under watch: the Watchlist block below the main table and the project's page. Removed: the Changes page and the project's old address. Declined: not on the site; the reply on the issue names the rule.

**In the data.** Each chain in `data/chains.json` may carry `listing`: `{"status": "listed" | "watch", "since": date, "missing": ["code", "mainnet_90d", "independent", "represents", "disclosure"], "note": {en, zh}}`. A chain without it is listed. Every count, table, chart, picker, image, sitemap and text file on the site takes its chains from one function, `scripts/listing.py`; only a person changes a status. A chain under watch that climbs into the top 200 is listed for review in the daily report; nothing changes by itself.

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

## Crypto-agility

Record the actual mechanism: choosing a parameter set, rotating to a different scheme, deploying a verification script or activating a protocol upgrade. These provide different flexibility and have different conditions. A hybrid signature or multisig feature alone does not establish the ability to replace an algorithm.

## Size comparisons

All values are bytes for a named parameter set and encoding. Falcon points use padded signatures. The RSA reference uses a PKCS #1 DER public key with exponent 65537. The XMSS example includes a four-byte public-key identifier; it is not QRL's serialized transaction format.

The two UOV-Is points use the same parameter set with compact and expanded public keys. They are not two security levels. Their category is a submission target, not certification of a blockchain deployment. Compare security assumptions, implementation needs and deployment scope alongside size. Do not infer fees, TPS or device compatibility from size alone.

## Deployment status in the charts

The timeline, the README summary and the counts in them sort each project into one of three groups, using only the data. **Not on mainnet yet:** `network_status` isn't `mainnet`. **Opt-in or demo:** every entry in `crypto_uses`, other than a validity proof, has "opt-in" or "demonstration" in its scope. **On by default:** everything else. Write the scope accordingly when you add or correct an entry.

## Application notes and the SEC-hosted document

The original October 23 algorithm map cited a third-party PQFIF submission hosted on SEC.gov for conceptual financial-use examples. It is not an SEC position, standard or endorsement. The relevant material is Appendix A, pages 62 and 69. It is not used to validate the size table or project security.

Engineering statements are tied to algorithm specifications: small signatures can reduce one part of bandwidth use; large public keys still cost storage and transfer; stateful signatures require state management. None of these facts alone establishes the best algorithm for a particular blockchain or device.

## Updating the map

Change the affected claim, attach sources and update that entry's review date. Record substantive corrections in the changelog. Then run `scripts/export.py`: it redraws both charts and rebuilds the tables, CSVs and README summaries from the JSON. Each chart is stamped "data as of" the latest review date in the data it draws on. CI fails if a committed chart or table no longer matches the data, so a chart can't silently go stale. Earlier editions, including the hand-drawn October 23 maps, stay in the git history.

Submissions and corrections get a maintainer's reply within 2 days, and a review decision usually within 3 days. No scheduled re-check of every network is running: an entry's `last_reviewed` date says when it was last checked, and a repository update date is not a promise that every network has been checked that day.

## Bitcoin migration notes

Migration notes sit outside the project dataset. They identify the framework author, source edition, adoption status and assumptions behind any calculation. The [BRUTER note](../research/bitcoin-migration/r8-bruter/README.md) separates r8's scenarios from a historical chain-capacity model and discusses the rights of holders whose funds remain under old rules. Source scope and bilingual diagram pairs are recorded with that note. Adding a note does not change the dated project's deployment classification.
