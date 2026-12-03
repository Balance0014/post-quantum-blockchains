# Changelog

Each release opens with a short summary; the details follow.

## 0.7.3 — December 3, 2026

**In short**
- Share menus hold the link, the citation, the data and the embed code; the share card preview and image downloads are gone. Links pasted into X still show the chain's card.
- Warning labels such as "old parameters broken" appear only in the table and on chain pages, never on overview cards, lists or share cards. The home page's native-chain card shows its eight chains two per row again.
- The home page's two charts each take a full row, and the by-year chart is now one bar per year with the running total, its chains listed under the chart by year.
- Raqcoin's timeline follows its own upgrade: the mainnet fork at block 267120 on 1 February 2023 is a milestone, the 2022 attack on its older parameters is part of that entry, and its note tells holders what to do with coins on addresses made before the fork.

**Details**
- Share menu: "Share card", "Download image" and "Other formats" are removed from every chart and chain page. The images stay in `archive/v/<version>/` for `/verify/` and for link previews (`og:image`); the attention chart's own downloads are unchanged.
- Warning labels: the home page drops the label on Raqcoin in the native-chain card and the "Worth a closer look" card; its three views (old parameters broken, own construction, project's own statement) stay in the table's View filter, and the questions section now has four cards. A test fails if an overview place on the home, X, attention, milestones, notes or changes page, or a share card, shows a warning label.
- Charts: a test fails if, at desktop width, blocks side by side in one row differ in natural height by more than 1.5 times and 200 px.
- Raqcoin: the fork milestone is dated by block 267120's timestamp on the RAQ-ABC explorer (2023-02-01 07:09:23 UTC) and cites the abcmint v0.0.1.9 readme that names the fork height. The 2022 Kannwischer and Panny milestone and the 2026-01-22 code snapshot are no longer separate entries; their sources are listed with the chain. The latest step is the fork, not the last commit to a repository.
- Archive: `archive/v/0.7.3/` holds this version's charts and share cards; earlier versions stay as published.

## 0.7.2 — December 3, 2026

**In short**
- More first-hand sources behind the scheme names: QoreChain, QuantumCoin, Soqucoin and Asentum now cite their own README, code or website where the project itself names ML-DSA or SLH-DSA; QRL and Mochimo cite the node code that signs with XMSS and WOTS+. No stage or scheme name changed.
- Ethereum's EIP-8141 milestone drops a description its cited source (EIP-8081) does not give, and Soqucoin's migration note now links the document that says all transaction signing uses ML-DSA-44.

**Details**
- Added sources: QoreChain `README.md#L167` and `x/pqc/types/algorithm.go#L12`; QuantumCoin `README.md#L99` and `crypto/cryptobase/cryptobase.go#L309-L320`; Soqucoin `src/pubkey.cpp#L11` and `doc/ECDSA_ELIMINATION.md#L49`; Asentum's website and the `asentum-connect` README; QRL `README.md#L12` and `src/qrl/core/txs/Transaction.py#L333`; Mochimo `src/wots.c#L188` and `src/tx.c#L653`. Code links are pinned to a commit.
- Ethereum: the milestone reads "EIP-8141 Frame Transaction"; its status still cites EIP-8081 for "Scheduled for Inclusion in Hegotá".
- Soqucoin: the migration note linked a README table row about PAT; it now links `doc/ECDSA_ELIMINATION.md#L49`.
- Archive: `archive/v/0.7.2/` holds this version's charts and share cards; earlier versions stay as published.

## 0.7.1 — December 3, 2026

**In short**
- On a phone, nothing is cut off any more: the site name wraps onto two lines, a chain page's section links and the attention chart's Linear and Log buttons wrap instead of running off the edge, and the method page's long contents list is one "On this page" menu.
- "Check a coin" with a name that several chains share (such as QTC) now always scrolls to the matching rows, even when the page above is still loading.
- Each page's search and share description is now the introduction the page shows, word for word.
- Corrections against sources: Hyperliquid's signing claim and the hash size on NEAR's ML-DSA milestone are removed because the cited pages do not say them; two document sizes are dropped; Ethereum and Litecoin list the documents their sentences rest on; PQCH's genesis milestone points at the mainnet parameters, and Verona's v32.0.0 release is dated 23 October 2026, the day it was published.

**Details**
- Hyperliquid: "actions are signed with EIP-712" is removed; the cited signing page does not mention EIP-712. NEAR: the ML-DSA milestone now says public keys are stored on-trie "as a hash"; pull request #15731 does not give the size or the hash function. Stable and Kite AI: the sizes of their documentation are removed. Ethereum lists EIP-8052 and EIP-8141, and Litecoin lists LIP-0004, the document its sentence on Schnorr signatures cites. PQCH: the mainnet genesis milestone cited line 278 of `chainparams.cpp`, which is in the testnet class; it now cites line 141 in `CMainParams`. Verona: the v32.0.0 release milestone moves from 2026-10-28 to 2026-10-23 (published 2026-10-23T18:14:43Z); the mainnet upgrade at height 24,718,000 stays on 2026-10-28.
- "Show in the table" and "Check a coin": the scroll to the table is checked again 0.9 s and 1.8 s later, until the first matching row is on screen. Only the reader's own input (touch, click, wheel, key) cancels the check; in 0.7.0 any scroll away from the table cancelled it, including the page moving down as content above it loaded.
- Rows that scrolled sideways with their scrollbar hidden now wrap: the chain-page contents, the contents of the About, Data and note pages, and the attention chart's controls. A contents list of more than 8 entries becomes a menu on phones.
- Descriptions: pages with an introduction (marked `data-desc` in `scripts/site/app.js`) use it as their meta, Open Graph and JSON-LD description; the separate descriptions for those pages are removed from `scripts/build_site.py`, and the build fails if a page ends up with none. The notes page description no longer says notes are written "only when something big happens".
- Daily patrol: `scripts/release_dates.py` compares every milestone that cites a GitHub release with the UTC day the release was published, and every mainnet milestone that cites a line of `chainparams.cpp` with the mainnet class, and opens one issue when they differ. Two milestones that cite a release for an event its notes date (QTC's mainnet start, NEAR's protocol vote) are listed in the script with the reason. `scripts/validate.py` checks offline that such milestones have a date, that every code line is pinned to a commit and that no listed exception is stale.
- Checks: at 375 and 400 px on 16 pages, no link, button, menu or site name may be cut off inside its box or sit in a row that scrolls with its scrollbar hidden; "Check a coin" must leave the matching rows on screen at 375 px, 400 px and on a desktop, with the page above growing during the scroll.
- Archive: `archive/v/0.7.1/` holds this version's six charts and 106 share cards, with IDs such as v0.7.1-C03; the drawings match 0.7.0, and `/v/0.7/` stays as published.

## 0.7.0 — December 3, 2026

**In short**
- Stage names are plainer: Research, Proposal (was "Formal proposal") and Default, with matching Chinese names; the rule for each stage is unchanged.
- Every page says each fact once: the Chinese attention page has half the text it had, the English home page about a third less, and definitions sit behind the ⓘ notes.
- Facts rechecked against their sources: pull request states for Bittensor, Cronos, Dash and Kaspa, the broken old parameter set on Raqcoin, Falcon named as FIPS 206 (in development), and two chains added (PQCH and Verona); no stage changed.
- 52 more posts on X fill in each chain's history, 145 in all (was 93), each dated by the UTC day in its status ID.
- The header keeps every menu label on one line and the site name whole on wide screens, the chain table no longer cuts off its row buttons, and no page scrolls sideways on a phone.

**Details**
- Chain pages: the stage sentence for stages 3 to 5 is one line ("Post-quantum signatures by default on mainnet (stage 5 of 5)."); the credit line appears once in the top card; a non-standard scheme reads "Rainbow · not a NIST standard" outside the Algorithm section; "Single source for network data" replaces "No independent network data"; exposed keys read "No published figure yet", or "Not applicable" on post-quantum native chains.
- Lists of X posts give the date the posts were checked once, above the list, and a person's role once per run of their posts.
- `data/attention/summary.json` ranks the latest complete week (`rank_among_weeks`, `rank_week`, `weeks_ranked`), the figure the attention page and `llms.txt` show; `scripts/attention.py --check` fails if they differ.
- "Show in the table" no longer pulls the page back to the table after the reader has scrolled away.
- Checks: every workflow file is parsed before anything runs (`scripts/workflow_check.py`); a text-density baseline fails a page that gets denser (`scripts/density.py`); X post dates are read from their status IDs; the patrol reports pull requests whose state drifts from what a chain page says (`scripts/pr_drift.py`); browser tests add WebKit (iPhone) and Firefox, a 375 px fit with every font 10% larger, and a speed budget of 300 ms per filter click.
- Archive: `archive/v/0.7/` holds this version's six charts and 106 share cards with IDs such as v0.7-C03; `/v/0.6/` stays as published. `scripts/site/shots.js` now also captures the three charts that moved to the milestones page, and `scripts/archive.py` fails if any chart ID has no image.

## 0.6.0 — December 2, 2026

**In short**
- Two reference pages: who designed the post-quantum signature schemes NIST received (search by name), and an official timeline of standards, deadlines and warnings to 2035.
- Each chain in the table carries consensus, issuance and burn tags that filter it; chain pages add the supply cap, each value with its source. Coin icons come from each project's own files.
- The table now comes right after the first screen, and the header menu has four groups: Tracker, Updates, Research and About.
- Every chain page has three sentences for holders and a rating history; About and Disclaimer pages, one "data as of" date for the site, and contact through GitHub only.
- Quantum attention (/attention/): posts on X per week about the quantum threat to crypto and about post-quantum cryptography, counted every day since 2018 from X’s official counts, by language. The headline gives the last 7 days against the 7 before, the 52-week average and every week since 2018; the peaks list what happened at the same time, each with its primary source and quote; four flagged weeks (spam, or a jump with no matching news) are striped and left out of the baseline, rank and peaks. Downloads (CSV, JSON), a chart to embed with the credit printed on it, the cleaning notes and the full query. The home page links it with the last 7 days.
- Notes (/notes/), written only when something big happens: the first asks whether the lattice papers of 30 November 2026 break ML-DSA. Each weekly issue now has its own page (/changes/YYYY-MM-DD/), which the RSS feed links to.
- Phone first: the home page fits in about seven phone screens, every control is at least 44 pixels tall, filters open in a sheet, and the stage colours keep their contrast in both themes.
- Share, cite and check: every chart and chain page has "Download image" (PNG and SVG, with our credit, the data version, a chart ID and the logo printed at the bottom) and "Copy citation" (one line, APA, BibTeX). Each chain page shares its own card. A chart ID such as v0.5-C03 opens the original at `/v/0.5/#C03`; "Check a chart" in the footer looks one up.
- New pages: how we rate the hard cases, how to use our data, and a weekly changes page with an RSS feed. A glossary explains 22 terms the first time each appears on a page.
- Data, charts and text are under CC BY 4.0 again from 0.6.0, with the credit line "Data: Post-Quantum Blockchains · github.com/Balance0014/post-quantum-blockchains · by @balance0014 (x.com/balance0014)": any use, commercial use included, needs no permission. 0.5.x stays CC BY-NC 4.0 with its two additional permissions. No stage changed.
- Coverage grows from 68 to 103 chains: the market-cap cut-off moves from the CoinGecko top 100 to the top 200 (one setting, `TOP_N` in `scripts/rank.py`), and post-quantum projects found through the sweep and on X are added (Genoryn, Neptune Privacy, KVANTA5, Mercatura, Asentum, Retium).
- One set of words site-wide: every chain is a chain that needs upgrading, a post-quantum native chain, or a pre-mainnet project, decided by two facts only (is there a mainnet, and did it start with post-quantum signatures by default). The home page opens with what the site is for, a headline that names both kinds, two entry cards and four values; the table groups and filters by category; each chart says which chains it covers.
- 30 more posts on X, checked the same way as before; the edge-cases page adds the category rules, chains with "quantum" in the name but unchanged signatures, and the lattice papers of 2026-11-30 (no stage changes).
- For people who build on the data: an OpenAPI 3.1 description and a JSON Schema of the chain file, SHA-256 checksums of every data file, and an "Integration help" issue form answered within 2 days.

**Details**
- `data/nist-signature-people.json` and `data/authority-timeline.json` (with Chinese labels in `*-labels.json`) feed the designers page and the official timeline page. `scripts/official_watch.py` looks for new official documents weekly and files them for review; nothing goes live on its own.
- `data/token-economics.json`: consensus, issuance, burn and supply cap for 97 of the chains, each with verbatim evidence and its address; CoinGecko supply is reference only. Where sources disagree, the chain page shows a short line from `data/token-economics-labels.json`.
- `data/icons.json` records the file each of the 62 coin icons was copied from; a chain without a clear source from the project shows no icon. The coin search lists matches with icons and works with the keyboard.
- The header menu groups every page into four dropdowns (one grouped list behind the menu button on narrow screens), and every page is also linked from the footer. The data version sits in the footer's data column.
- Contact: corrections, listing requests and questions through GitHub Issues (a question form joins the others); security problems through GitHub's private vulnerability reporting. The site lists no email address.
- `data/holders.json`: three sentences per chain in English and Chinese, written only from that chain's record in `chains.json`. The build stops if a chain is missing one.
- `data/stage-history.json`: method versions, each chain's first published stage and every stage change since (Kaspa and Cronos, 2026-11-28), with reason and source. The build stops if a history does not end at the current stage. Downloads: `data/stage-history.csv` and `data/method-versions.csv`.
- The header's main button is now "Check a coin"; GitHub stays in the footer and the menu. The footer shows "Data version v0.5" and "Method v1.0" instead of the full release number.
- The 404 page shows one language: Chinese under `/zh/`, English elsewhere. `/badges/` now leads to the embed section of the data page. The site serves a `robots.txt` that points to the sitemap, and each chain's sitemap entry carries the newest date behind that page.
- `scripts/archive.py` renders every home chart and every chain's share card once per data version (headless Chrome via `scripts/site/shots.js`), in English and Chinese, as PNG and SVG, and keeps them with that version's data files in `archive/v/<version>/`. Archived files never change: `archive.py --check` (run in Data checks) fails if one was edited, if the chart data changed without a new data version, or if CITATION.cff disagrees. Raise the version in `data/release.json` and CITATION.cff before archiving changed data.
- The site serves each archive at `/v/<version>/` (and `/zh/v/<version>/`), links "Download image" and the chain share cards (og:image, `-zh` for Chinese pages) to the current version, and `/verify/` opens a chart ID. The home, data and method pages show the same three citation formats as the buttons; CITATION.cff gains a preferred citation.
- The single "data as of" date appears under the header of every page, with the network check date beside it; the method page explains each date.
- `data/glossary.json` holds the 22 terms (English and Chinese); `data/pages/*.json` holds the text pages, which join the menu, footer, sitemap and llms.txt on their own.
- `scripts/lang_purity.py` also checks share metadata: each page's og:image and twitter:image are the card of its own language and exist in the site, and og:image:alt reads in the page's language.
- A chain without an icon file shows its first letter in a neutral disc, the same size as an icon.
- License: CC BY 4.0 from 0.6.0 (`LICENSES/CC-BY-4.0.txt`); the two additional permissions and the "Used by" registration go, since CC BY already allows commercial use. The credit line is the requested manner of attribution under section 3(a); a "Used by" issue is now an optional invitation. `LICENSE`, `CITATION.cff`, both READMEs, `/use/`, the data page, the API index, the OpenAPI file, chart footers and the `license` block of `chains.json`, `sources.json` and `network.json` say the same. No stage or data value changed.
- `category` (needs_upgrade, native, pre_mainnet) joins the JSON API, `chains.csv`, `llms.txt` and the chart data; it is computed from `kind` and `network_status`. The old `group` field stays, marked as old, so nothing that reads it breaks.
- `TOP_N = 200` in `scripts/rank.py` is the only market-cap cut-off: `rank.py`, `validate.py`, the home page, the share image and `llms.txt` all read it. `validate.py` fails when a top-200 coin is neither tracked nor in `not_listed` with a reason.
- The patrol reads endpoints that give microsecond times (`time_fmt` "us"), POST queries in custom steps, the `cosmos-rest` preset, and endpoints with a block count but no block time (`height_only`: two reads two minutes apart; no rise means could not check, never stopped).
- A coin whose name is written in Chinese (币安人生) carries `name_en` for English pages.
- `data/openapi.json` (OpenAPI 3.1; the build sets `info.version` to the release) and `data/schema/chain-v1.json` (JSON Schema 2020-12) are served under `/data/`. The build checks every `data/chains/{id}.json` against the schema (`scripts/schema_check.py`, standard library only) and stops on a mismatch, so CI goes red before people's code breaks.
- Data version 0.6 (`data/release.json`, `CITATION.cff`, `info.version` of the OpenAPI file): its charts and chain share cards are archived at `archive/v/0.6/`. The 35 chains added in this release carry their own first-published entry (0.6.0) in `data/stage-history.json`.
- `data/SHA256SUMS` lists the SHA-256 of every file under `/data/` on each build, and each archive at `/v/<version>/` carries its own `SHA256SUMS`; `/use/` says how to check a download.
- New issue form "Integration help" (`.github/ISSUE_TEMPLATE/integration.yml`): what you are doing, which address, expected and actual result, code or error. The triage bot answers it with the 2-day promise, the OpenAPI and schema links and a check of the address given, and tags it `integration`. It is linked from the data page, `/use/`, the footer and `llms.txt`, which also lists the OpenAPI, schema and checksum files.
- The coin search and the signature-designers search match full pinyin, initials and near misses, and say so when nothing matches, with the closest names.
- On phones the stage chart folds to its title like the other charts (its bar is also in the first entry card), and the category line under each table heading sits behind its ⓘ.

## 0.5.0 — November 27, 2026

**In short**
- A stage tracker website in English and Chinese: every chain rated 0 to 5 against primary sources, with its own page, a home table with filters, charts and a method page.
- Coverage: every CoinGecko top-100 coin with its own network, plus older chains with a mainnet opt-in and post-quantum native projects.
- A weekly network patrol, posts on X as claims that never set a stage, and a data page with a JSON API, badges and cards.
- Data, charts and text move to CC BY-NC 4.0 with free commercial use on conditions; scripts stay MIT.
- Stage changes on 2026-11-28: Kaspa and Cronos move from 0 to 1.

**Details**

- **License.** From this version, the data, charts and text are under CC BY-NC 4.0 with an additional permission: commercial use is free when every screen that uses the data shows the credit with both links (or the official badge or card), shows the check date and updates at least weekly, and is registered in a "Used by" issue. Scripts stay MIT. Versions up to 0.4.0 stay under CC BY 4.0. `LICENSE`, `CITATION.cff`, both READMEs, the website and a `license` block at the top of `chains.json`, `sources.json` and `network.json` say the same.
- **Data, API and embeds.** A data page lists the files, documents a JSON API (`data/chains/index.json` and one file per chain, schema `post-quantum-blockchains/chain@1`, with every field explained), and offers a live badge and a 360 × 112 card for every chain in English and Chinese, with one-click copy. Badges and cards are rebuilt from the data on every build and carry the credit. Charts and figures cite "this site's data (each entry links its primary source)" and link to the data page instead of naming a file.
- **Algorithm map by NIST family.** Rows are NIST's mathematical families (lattice, hash-based, multivariate, code-based, isogeny, MPC-in-the-Head, symmetric); colour is NIST status: final standard (FIPS 204 and 205, 2024-08-13), selected with the standard in development (FN-DSA, FIPS 206), stateful hash-based standard (SP 800-208, 2020-10-29), candidate in round 3 of the additional signatures (8 candidates; NIST expects the round to take about two years), dropped by NIST after round 3 (Rainbow, 2022: all submitted parameter sets below target, the SL1 parameters practically broken), publicly broken at every parameter set (none on the map), or not submitted to NIST. Variants have a dashed outline. Raqcoin's Rainbow and UOV keys sit under multivariate. The method page adds a NIST status table with its sources.
- **Search.** The table search and "Check a coin" ignore case, spaces and hyphens, match aliases (BNB Chain, BSC and 币安链; Polygon, MATIC and POL; TON and Toncoin), the full pinyin and the initials of Chinese names (gougoubi and ggb for 狗狗币; `validate.py` requires both) and names with one wrong letter (two from eight letters), and suggest the nearest names instead of an empty result; with no match, the "Check a coin" list says so, offers the three nearest names and links to the listing request, as the table does. The signature-designer search follows the same rules, also matching ü/ue, ö/oe, ä/ae and ß/ss, and offers the three nearest names when nothing matches.
- **Chinese names.** 18 chains get the names mainland China market sites use (比特币, 以太坊, 瑞波币, 波场, 莱特币, 狗狗币, 门罗币, 大零币, 艾达币 and others); brand names without a common Chinese name stay as they are. Chinese pages show "name + ticker" in the coin list. `scripts/lang_purity.py` runs in CI: English pages must have no Chinese, and Chinese pages may use Latin script only for names, tickers, standards and other proper nouns.
- **Home page.** The first screen keeps the answer, one line, "Check a coin" and three figures, each with its definition behind an ⓘ; how the home page numbers are counted is a section of the method page. The stage chart lists only stages that have chains, and the chain page keeps the badge and card code behind one button for project teams. Filters are lighter, with counts as small badges, and only scope and stage show until "More filters" is opened. Every list that expands folds back to where the reader was, and Back from a chain page restores the filters, "show all" and the scroll position. "Submit a project" sits on the home, method and data pages.
- **X posts.** `x_talk` (dated posts by people or official accounts with a public identity, with their role around the chain, the post's type (plan or timeline, proposal, release, research or statement), a one-sentence summary in each language, the link and the day we opened it), with validation. They show on chain pages (the three newest, the rest behind "Show more") and on the weekly changes page, as claims that never set a stage, and only when there is checked data. Questions from ordinary holders are not published.
- **Discussion on X.** The third home figure counts the tracked chains with posts on X in the 90 days up to the network check, and the posts themselves; the check date moves to a line under the figures. A new page, `x/` (in the menu, the sitemap and `llms.txt`), lists every one of those posts, newest first, with counts (chains, accounts, posts, last 30 days), one sentence comparing them with mainnet use, and filters by type of post. All numbers are counted when the site is built. Claims only: they never change a stage.
- **Replies.** Submissions and corrections get an automatic reply at once, a maintainer's reply within 2 days and a decision usually within 3 days. The reply that closes an accepted submission gives the chain's page and its badge code (`scripts/triage.py --approved <id>`).
- **Stage changes, 2026-11-28.** Kaspa moves from stage 0 to 1: a core developer opened KIP-22 "Pay-to-Public-Key-Hash via P2SH" (kaspanet/kips pull request #48, Draft, not merged); it hides keys only, so Kaspa can reach stage 2 at most on it, and the page tells it apart from the older, different "KIP22" pull request #37. Cronos moves from stage 0 to 1: pull request #2263 in its own repository upgrades to Cosmos SDK v0.55.1 and CometBFT v0.40 for v1.9 and tests ML-DSA-65 validator keys; it is not merged or released, and accounts stay secp256k1. Cosmos Hub stays at stage 1, with the SDK v0.55.0 release date corrected to 2026-07-28. Ethereum Classic stays at stage 0; skinnyCAT, a third-party unaudited demo contract that verifies leanSPHINCS signatures on mainnet, is on its timeline without changing the stage. Bitcoin adds the SHRINCS draft BIP posted to bitcoindev (no BIP number) and Ethereum adds EIP-8288 (Draft); neither changes a stage. The NIST table on the method page notes the 2026-09-22 key-recovery attack on SNOVA (ePrint 2026/2154), which breaks its six odd-characteristic alternative parameter sets and not the recommended q=16 sets.
- **Browser tests.** A Playwright run in CI (`tests/e2e`, `.github/workflows/e2e.yml`) clicks every control on every page type in English and Chinese, on a desktop screen and a phone, including keyboard use, Back and Forward, the language switch and links that open with filters, and reports a page × control table.
- A stage tracker website, in English and Chinese: https://balance0014.github.io/post-quantum-blockchains/. Each chain has its own page. It opens with one dated sentence that gives the stage, the reason for it and a link to the source, followed by dated milestones, all sources and network status. Every label has a definition on hover or tap, and the method page publishes the rules, thresholds, data fields, limits and how to cite. `scripts/build_site.py` builds it from the data, and GitHub Actions publishes it.
- The home page reads in layers: an overview (the answer, four headline figures, the largest chains by stage, a running total of post-quantum mainnet launches and an algorithm map), five questions a holder asks (usable today, closest to mainnet, moving now, no post-quantum progress in a year, worth a closer look), each card stating its rule and opening the table filtered to the same chains, then the full table. The table has one column per dimension: stage, algorithm with its standard status and NIST security level, coverage (new accounts and how existing coins move), the post-quantum mainnet start date, and the latest post-quantum progress with a count for the last 90 days. It filters by scope, stage, design, standard status and coverage (algorithm family, migration, audit and network status under More filters), searches by name, and sorts from a menu. Every filter option has a definition. Filters live in the address, so a filtered view can be shared, and `/` jumps to the search box. Below the table come a timeline (how long each chain has run post-quantum signatures on mainnet, milestones by year, month or week, and launches by year), a short version of the method, data downloads and public contact channels. Every chart has a title, a source and date line, a CSV download, and values on hover or tap. Motion is limited to short transitions that respect reduced-motion settings. The site follows the system's light or dark theme and has a switch, and switching language keeps the reader's place.
- Chain pages follow the same order: the answer, then algorithm (standard status, security level, hybrid or not, reference sizes, audit), coverage (new accounts, how existing coins move, coins behind exposed public keys where research has published a figure), progress, evidence and background (network status, code activity, market cap). A missing page shows the site header and a search that opens the table.
- Three researched fields in `data/chains.json`, each with its own source and grade: `migration` (stage 2 and up: native, available, testnet, planned, none or unknown), `audit` (stage 3 and up: audited, partial, none found or unknown; only a report by an outside firm whose scope covers the post-quantum signature code counts), and `exposure` (coins behind public keys already visible on chain, only where published research gives a figure: Bitcoin and Ethereum).
- Code activity counts commits to the main repository's default branch in 90 days and leaves out authors whose name ends in `[bot]`; it is background and never sets a stage. The site no longer counts commits by keyword: the method page explains why.
- Chains at stage 4 or 5 can record `pq_mainnet_since` in `data/chains.json`: the day post-quantum signatures became usable on the current mainnet (the genesis block for post-quantum native chains, the upgrade's activation for the others), with its own source. 23 of the 26 chains at stage 4 or 5 have one; Starknet and Minima are shown as not yet sourced rather than guessed, and Dilithion's sources disagree on the day (2026-01-28, 2026-01-18 and 2025-01-18), so none is picked.
- The website serves the data for download (`data/chains.csv`, `chains.json`, `network.json`, `projects.json`, `sources.json`) and an `llms.txt` for AI assistants, rebuilt from `data/` on every build.
- `data/chains.json` rates chains from stage 0 to 5 under the rules in [docs/stages.md](docs/stages.md): every CoinGecko top-100 coin that has its own network (layer 1 or layer 2), older chains with a mainnet opt-in, and post-quantum native and early projects. Top-100 coins without their own network are listed with the reason, and `scripts/rank.py` fails CI when a top-100 coin is in neither list.
- Eight new projects in `projects.json`: Splendor Quantum, Qbit, Discrete, Dilithion, Parano1d, Aere Network, QoreChain and Minima. Existing project entries are unchanged.
- A weekly patrol (`scripts/patrol.py`) reads each chain's newest block from its own RPC or explorer, its latest release and its commits in 90 days, checks every source link, and proposes the results in a pull request that a person reviews. It never changes a stage.
- New CI checks: the chain schema and evidence rules (stage 3 and up needs primary evidence; a feature described only in a project's own documents is capped at stage 2), matching numbers in English and Chinese, banned words, every source link opens (`scripts/check_links.py`), every link inside the website resolves, and the share image shows current figures.
- Corrections in `chains.json`, which differ from `projects.json` (not edited in this release): QANplatform is rated 2, because only its documentation describes post-quantum signing on the testnet; Quantus accepts both ML-DSA-87 and ML-DSA-65; QuantumCoin is also labelled "NIST family" for its pre-standard hybrid, which is still accepted.
- Corrections after an independent review of every entry. Litecoin moves from stage 0 to 1: LIP-0003, the MWEB specification, only mentions a later ElGamal switch for amount commitments against quantum computers, which is not a quantum-related protocol change, and a core maintainer said in September 2026 that the team is looking into it. Nexus, Nervos CKB, Raqcoin, Tidecoin, Abelian and Mochimo get sourced mainnet milestones; Neptune Cash records its 2025 relaunch and its 2026 pause; qtcchain records its first mainnet and the restart with a 2,000,000 QTC treasury; Starknet names the author of each Falcon account class and that none is audited. Wording was tightened for Aere, Parano1d, Quantus, QuantumCoin, Cellframe, BNB Chain, Pearl, Zcash, Bitcoin, Raqcoin and QANplatform.
- After acceptance review: standard status is given per scheme, and variants of NIST schemes get their own status, "variant, version not reviewed"; "still accepts publicly broken legacy parameters" is a flag, not a status, and names the parameter set. Reference sizes appear only for the parameter sets a chain names. "Hybrid" is defined and reads "not applicable" until a scheme is deployed. The home page says who it is for, answers for Bitcoin and Ethereum, adds a coin search, a line that reconciles every headline count, and a citation strip with BibTeX; the table shows 20 rows before "show all". Chain pages add a "for holders" block and a report or appeal button; the contact section lists what it takes to be listed or re-rated, links the public correction log, and says who runs the site and how it is funded. Milestones unrelated to a chain's signatures (KCC's HTTPS gateway, Hedera's TLS and hashing items, Kaspa KIP-16, Monero MRL #151) are removed.
- Rule changes after the second data review (in [docs/stages.md](docs/stages.md)): stage 1 needs research, a roadmap, a proposal or a prototype from the core developers, the foundation or the main client teams, and outside contributors' proposals stay on the timeline only (Kaspa stays at 0, Polkadot at 1); stage 2 also counts a formal protocol specification published by the core team when a chain has no public proposal process, and a passing mention inside a proposal about something else does not count (Litecoin moves to 1). "Post-quantum progress" has one definition with a list of what counts and what does not; entries that do not count carry `progress: false`, are greyed on the timeline and are left out of "latest" and the 90-day count, which are recomputed for every chain. "Design" has three values: post-quantum native, added later (stage 3 and up) and not yet. Security level and hybrid signing read "not applicable" before a scheme is deployed. Stage 4 and 5 ratings show where the evidence stops: own construction, variant not reviewed, no audit found, or no independent network data. A neutral `supply` note records premines and treasury or developer shares (qtcchain, Parano1d, Splendor Quantum). Data corrections from the same review: Nervos CKB is SLH-DSA (FIPS 205) with a partial audit (the SPHINCS+ library is not in the audited files); Bittensor's Falcon is the original, not FN-DSA; Aere's security level counts only its ML-DSA transaction keys; QuantumCoin's hybrid switch is dated by its block (2026-02-03); Sui testnet runs protocol 144; QAN's documentation names ML-DSA-65 (added 2026-02-27); QoreChain's hybrid requirement is stated as of 2026-11-27; Neptune's elliptic-curve use is limited to one address type's payment notifications; Dogecoin records libdogecoin PR #294 (Raccoon-G); xCoin and Soqucoin get their mainnet launches as milestones. Cardano's CIP-0197 and CIP-0206 stay on the timeline but are not counted as progress: CIP-0206 comes from an outside company, and CIP-0197's author could not be confirmed as a member of the core teams. Bittensor's mainnet switch is confirmed from an archive node (unset at block 9,484,618, on at block 9,484,619, 2026-11-11) and recorded as a milestone. On the chain page, "For holders" opens with the same answer for every stage, and technical detail moves to the algorithm block. A chain with no mainnet carries the label "Early · testnet only" at the top of its page, as in the home page's groups; its design is stated in the algorithm block.
- The home page is prerendered and kept as is in the browser instead of being built again, lists the first 20 chains in its HTML, and carries only its own language's text, so it is about 40% smaller; the stylesheet is minified and web fonts no longer shift the layout when they load. Each page inlines only the style rules its first screen uses and loads the full stylesheet without blocking the first paint; sections far below the first screen are laid out only when they come near, and the table measures its clipped text only then. The Lighthouse check serves the site compressed, as GitHub Pages does (`scripts/serve_site.py`), and takes the median of three runs per page.
- Every date is the day the event happened, in UTC. Entries that record our own checks are marked "checked" and left out of the monthly chart, and CI requires every entry dated on a review day to say which it is. Chain pages say when network data comes from the project's own node or a community explorer.
- The patrol reads every block endpoint two or three times and keeps the highest block, recording when it read it and every height it saw: QANplatform's public testnet RPC sits behind a load balancer, and one backend still answers with a block from September. A chain is marked stopped only when an independent explorer (`network.check`) agrees; with one source it is marked could not check, which moves Bitway from stopped to could not check.
- A golden regression check: ten facts checked by hand against pinned primary sources (`data/golden.json`, `scripts/golden.py`). CI fails if the data stops stating one of them, and the links job confirms that each pinned source still shows it.
- Five source links that no longer open, or close the connection for automated clients, now point to archived copies of the same pages: Abelian milestones, the Neptune Cash genesis block and three Cellframe pages.

## 0.4.0 — November 27, 2026

**In short**
- The repository becomes a maintained map instead of an October 23 snapshot.
- Charts and README summaries are drawn from the data, and CI fails when they fall out of date.
- Listed projects can show a badge that links back to their entry.

**Details**

- The repository is now a continuously maintained map rather than an October 23 snapshot. The READMEs open with what it is, separate chains and projects from resources, and state what gets listed and how quickly submissions are reviewed (within 7 days).
- Both charts are now drawn from the data by `scripts/charts.py` as SVG, with a "data as of" date: a deployment timeline and an algorithm map with a log-scale size comparison. They replace the hand-drawn October 23 PNGs, which remain in the git history.
- The summary counts at the top of both READMEs are generated from the data too. CI regenerates the charts, tables and summaries, fails on any difference, and now runs Python 3.9 and 3.12 on Ubuntu 24.04.
- Listed projects can link back to their entry with a [badge](CONTRIBUTING.md#listed-badge).
- The resource list has a section for papers. The methodology explains how the charts sort projects by deployment status.
- No project, source or size data changed.

## 0.3.1 — November 27, 2026

- New submissions and corrections get an automatic reply that checks their links and looks for an existing entry; a maintainer replies within 7 days.
- Added a [resource list](docs/resources.md) for wallets, libraries, standards and proposals, starting with NIST FIPS 203–205 and BIP-360/361.
- The submission form takes "None yet" for proposals without a scheme, allows more than one relationship to the project, and blank issues are off.

## 0.3.0 — November 27, 2026

- Opened the map to new projects. A submission form asks for the deployment status, scheme, primary sources, limits and the submitter's relationship to the project; no fork or pull request is needed.
- Wrote down what gets listed and how review works in the README, the Chinese README and CONTRIBUTING. Listing is free and isn't for sale.
- Each entry now carries its own review date. The 17 original entries and both maps still date from October 23, 2026.
- No data, chart or research changes.

## 0.2.2 — November 4, 2026

- Renamed the title to Post-Quantum Blockchains, matching the repository name. Old links to the repository redirect.
- No data or research changes.


## 0.2.1 — November 3, 2026

- Replaced the newly adapted Bitcoin diagrams with unchanged copies of the original English and Chinese four-panel editions.
- Recorded original filenames, hashes, dimensions and publication links; identified the editions' different scope.
- Removed the adaptation source and diagram builder. The homepage still displays all four panels after the two original maps.
- Preserved all original project and algorithm data.


## 0.2.0 — November 3, 2026

- Organized the research into project deployments, algorithm comparisons and Bitcoin migration.
- Changed the displayed title to Post-Quantum Crypto Research; the repository URL stays the same.
- Added a sourced BRUTER explainer, four paired English/Chinese diagrams and an independently written capacity calculation.
- Kept r8's framework and scenarios attributed, with earlier X editions linked separately.
- Preserved the October 23 project and signature-size data and the two original map images.

## 0.1.0 — October 28, 2026

- Opened the data behind the October 23 deployment timeline and algorithm map.
- Added 17 project entries with scope notes and source references.
- Added 12 signature-size reference rows, identifying the eight shown in the algorithm chart.
- Preserved the two original English PNGs with snapshot dates and SHA-256 checksums.
- Added CSV exports, readable tables, contribution forms and local data checks.
- Documented release-day source checks separately from the snapshot's review dates.

This release adds traceability and reuse. It does not claim that all network states were independently reverified on October 28.
