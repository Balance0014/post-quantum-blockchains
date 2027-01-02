# Changelog

Each release opens with a short summary; the details follow.

## 0.7.70 — January 2, 2027

The order of the list and two lines of text. No chain's data changes.

- Home: with the list sorted by stage, highest first, the chains usable the longest come first within a stage; the reverse sort puts the newest first.
- Home, signature families: the line under the proof-based row names the schemes, as in every other row, not the chains.
- Ethereum layer 2: the day we looked for a statement from Scroll now stands with its sources.

## 0.7.69 — January 2, 2027

Data only: the number of posts on X about quantum computers and crypto, through 1 January. No chain's data changes.

## 0.7.68 — January 2, 2027

What projects published up to 1 January. No chain's stage changes.

- Aptos: an existing mainnet account has switched to an SLH-DSA key; the official command-line tool cannot do it yet.
- Verona: v36.0.0 is final, and the mainnet vote on it ends on 5 January.
- Ethereum: draft EIP-8394, on deposits with post-quantum validator keys, was updated. Sui: validators can identify each other with ML-DSA-44 keys; this is off on every chain.
- Dash: nodes will relay payments to post-quantum outputs once the upgrade that carries them is active. Quantus: the Crossbeam upgrade is planned for the first quarter of 2027.
- Dates that projects gave or moved: Conflux, IoTeX and NEAR. Flare's testnet date of the end of 2026 has passed, and we found no code.
- Corrected: Bitcoin SV, Nexus, QRL, Quantaureum, Solana, Tezos and Tidecoin, on details that had changed or were not exact.
- Home: on a wide screen the stage buttons fill their line.

## 0.7.67 — January 1, 2027

What projects published on 30 and 31 December. No chain's stage changes.

- Bitcoin: Waystone's authors published it as three draft BIPs on 30 December. Its new output now also allows today's secp256k1 alone, which they advise against.
- Ethereum: the Ethereum Foundation tells validators without a withdrawal address to set one before the Izar upgrade. The second Hegotá developer network runs the larger leanSPHINCS set; the page had said that no network did.
- Tezos: Vienna B went to the exploration vote, which ends on 14 January. Vienna A dropped out.
- TRON: draft TIP-972 on wallet keys and draft TIP-971 on the block size.
- QRL: the development branch of the QRL 2.0 execution node no longer has secp256k1. THORChain: a vault contract that could ask for ML-DSA-65 signatures later is merged, not in use. Waves: the developer library can sign with ML-DSA; mainnet does not accept it yet.
- The launch chart counts the year of the newest launch, so a new year with no launch yet does not read as zero. In the picture of launches by year the highest year sets the scale, and a year with none has no bar.
- Aere Network: a first outside mainnet node offers public reads. Quantaureum: the fix for shared wallets is released; we could not confirm that mainnet runs it. Neural Engine Byte: the desktop wallet can upgrade an address too.

## 0.7.66 — December 31, 2026

NIST replaced its dates on 30 December. The site gives the new ones, and says which are plans. No chain's stage changes.

- Government deadlines: elliptic curves smaller than 384 bits, P-256 and Ed25519 among them, are deprecated now and disallowed in NIST standards after 2027, except to check old signatures or as one part of a dual signature. RSA and larger curves are deprecated after 2028. NIST plans to disallow quantum-vulnerable signatures generally after 2032. The dates of IR 8547 (2030 and 2035) stay in the list of documents, marked as replaced.
- The same dates on the home page, on the timeline of target dates, on the page about the quantum threat, and in the text and the picture people share.
- Did AI break Bitcoin's signatures: the United States' statement of 30 December. It names P-256 and Ed25519; it does not name secp256k1, the curve of Bitcoin and Ethereum, which is of the listed kind.
- Neo: the draft proposals were closed and opened again under new numbers. The draft on signatures no longer lists ML-DSA-65; it has Falcon, UOV and SQIsign.

## 0.7.65 — December 31, 2026

Data only: what projects published on 30 and 31 December, and sentences that could be misread put right. Theta moves from stage 0 to stage 1.

- Theta: Theta Labs' 2027 roadmap aims for a post-quantum migration plan in the first half of the year. The plan is not published and no algorithm is named.
- Ethereum: late Q1 or early Q2 2027 is what core developers aim for with Bogotá; no date is set.
- BNB Chain and Monad: the January targets are for contracts, not for accounts. BNB Chain's 2027 roadmap plans optional post-quantum keys at the same address, without a date.
- Tezos: a rescue key can be registered but not used until a later protocol upgrade.
- QANplatform: a mainnet the project calls Alpha started on 30 December. It had no transactions when we looked, and its node code is not public.
- Aptos: 4 accounts have signed with SLH-DSA.
- Neural Engine Byte: the Android wallet 0.2.0 can upgrade an existing address in place.
- Government deadlines: the statement of the United Kingdom's NCSC.
- Sources: archived copies of 744 more.

## 0.7.64 — December 31, 2026

The search says "none" first and offers a way out, charts reach back to the first day counted, and every chain is measured by one standard. The day's data is in it. No chain's stage changes.

- Updates and Attention: each condition of a search is a tag that comes off with one press. When nothing fits, that is said first, with the nearest day there is one and a button that takes the condition away. `strk 2026.1`, `12.29` and `2026` are dates, and a word that is half typed is no "not found".
- What is typed while a page is still arriving is kept, on Updates and Attention too, and Enter no longer loads the page again.
- Attention: how many people talk about a coin, and what its project said, stand in two frames. With a month or a topic only the posts are shown, for the count knows neither.
- Posts on X: the chart of a chain goes back 7, 30 or 90 days, or to the first day counted, and says how many days that is. The choice is in the address.
- The table: a coin's name with more words after it names the coin and leads to its updates.
- Phones: on Topics a picture and its words share a frame, and headings stand nearer to what they head than to what came before.
- One standard: no program gives one chain a fixed place in lists and pictures any more, any chain may list posts, and accounts of the same kind have the same label (Monero, Solana). A signature on a testnet that we have not checked says so (Canton Network, QANplatform, Asentum, Retium).
- QuantumCoin: its count on X is of all posts that name it, and the heading says that.
- The list of pending chains, when searched, counts the rows it shows. The picture of signature sizes says that it adds the public key and the signature.
- Pending listing: posts on X are counted from the day a project is on the watchlist and shown, with the whole run, from the day it is listed.
- Data: `x_community_7d` is gone from chains.json (one chain had it); every chain's counts are in data/attention/x_community.json.
- A new test stops a release when chains differ in what is counted, labelled or sourced and no reason is written down.
- Ethereum: two experimental contracts on mainnet check ML-DSA-65 and SLH-DSA-SHA2-128s signatures (30 December); ordinary accounts cannot use them.
- Starknet: OpenZeppelin's release v4.1.0 has a Falcon-512 account. TRON: the draft TIP-899 proposes ML-DSA-44 first. THORChain and Firo: ML-DSA-65 code proposed, not merged. Verona: contracts on its testnet can check ML-DSA-65 and SLH-DSA.
- Addresses with post-quantum signatures: 4,613 on Sui, 858 on Q-BitX, each counted from the chain.
- Deadlines: the statement of five United States agencies on which algorithms to replace first.

## 0.7.63 — December 31, 2026

Seven long pages read well on a phone, and every block stands under the heading it belongs to. No chain's stage changes.

- Phones: seven long pages give each chain one line with the answer first; a tap opens the rest. Two-column tables stay tables, a day is never split over two lines, and every filter choice is whole on the screen.
- Chain pages: each block stands under its own heading, and the box of ready pictures is gone. A signature table says whether a length is the key's or the signature's.
- Filters: every row is a full set, so its numbers add up to "All", or it says that a chain can count more than once.
- Updates: the search finds dates.
- Compare: every published figure of exposed coins, as on the chain's page. Whether a coin can be used today no longer stands in red, amber and green.
- Standards: a parameter set of a project's own is marked as such (Pearl, Abelian, QRL, Algorand), and a level a project claims is not called a NIST category.
- Pearl: 13 addresses have signed with XMSS, read from every payment since the first.
- Jetsam: how its block subsidies are split stands in a row of its own, from the consensus code.
- Raqcoin: coins at addresses from before 1 February 2023 keep their old keys until they are moved.
- Methods: every fold says its answer. A chain with something new is checked that day, every other row at least every 45 days; the site said every month.
- Edge cases, government deadlines and ten more pages say a thing once, in tables and short lines.
- Old links to a section still land on the row they were about.
- Every hour: a source that gives no block times is watched for ten block times before it counts as not read, and an issue stays open until a person has put the page right.
- After each release, the browser tests that the version changed run against the published site.
- TON and Bitcoin Cash: a third party's wallet or vault on a test network is marked as an experiment, not as the chain's testnet.
- Daily patrol: the link check's later rounds end after three minutes each, so one site that never answers no longer leaves every link unreported.

## 0.7.62 — December 31, 2026

Which parts of each chain are post-quantum, and pages in fewer words. No chain's stage changes.

- Chain pages: a new block says which parts use post-quantum cryptography, one row a part. Transfers and making blocks stand on every chain; contracts, links between nodes and privacy where a source supports a row. 146 chains, 373 rows, each with its source.
- Zcash: Hinoki, a plan for post-quantum proofs in the shielded pools, announced on 29 December.
- Seven post-quantum native chains cite launch-day code or the first transaction for "by default from the first block".
- Chain pages, topics and rules say a thing once and in fewer words, in both languages. Facts and sources stay.
- Data page: `quiet` means blocks are made but the main repository had no commits in 90 days; `stalled` was missing from the list. An empty weekly count of posts means that a day is missing, 0 that none were found.
- Methods: which release counts as the latest, when exposed coins have a row, and when an entry is flagged as old now match what the site does.
- Updates: the table of stage changes covers the 90 days to the day it ends.
- The page for a wrong address changes the browser bar's colour with the day and night switch.
- The Chinese README opens the Chinese forms.
- A screen says a number, a button or a sentence once.
- Every hour the chains that take post-quantum signatures on mainnet are read for new blocks; one that stops says so on its page, with the last block and its day.
- An entry of the updates opened by its link is shared as that entry.
- Posts on X about a coin: the chart names the days counted above it.
- A statement by a third party is tagged as its maker's, not the project's.

## 0.7.61 — December 31, 2026

Data only. Bittensor's mainnet runs again. No chain's stage changes.

- Bittensor: it stopped on 30 December at block 9,833,943 (06:22 UTC); holders' transactions got into blocks again from 17:32 UTC that day. The key attached to six accounts without an account signature was removed from them, and switching keys with a proof is turned off. Four accounts have a post-quantum key on record, down from nine.

## 0.7.60 — December 30, 2026

One search over everything that happened, chain pages with the answers in the open, and Bittensor's mainnet stop. No chain's stage changes.

- Bittensor: until mainnet restarts nothing can be sent and no key switched. Earlier that day one ML-DSA-65 key was attached to six accounts without an account signature. The team says it halted the chain itself and gave no restart date.
- Share texts, share pictures and comparisons of a chain whose mainnet has stopped say so.
- "Show all" on the home page keeps its place.
- Updates have a search box: a coin, a word or both, in either language. A letter wrong, pinyin and former names are understood. What has the words as typed comes first, similar wording after it, with the word it was found by. The words stand in the address.
- Attention has the same box for the posts on X; a coin shows its own chart first. The search in the header finds updates too.
- Chain pages: the signature table stands open under the lines about signatures, the ones in use first and the old ones last. A fact true of every row is said once.
- Chain pages: posts on X about the coin and quantum, one bar a day, with the number of the week, its place among the chains, and the share of all posts that name the coin. With under five posts it is one sentence.
- Chain pages: a source says what it proves, and who wrote it (code, chain data, official, document). The limits we found stand open. The stage history left; its address leads to the steps.
- The badge for a project's own site moved to "Make an image"; old addresses open the badge code.
- Phones: the day and night switch stands in the header. A swipe in the middle of a page no longer goes back; the edge of the screen does.
- Compare with one chain left no longer lists that chain among the others.
- How many addresses hold or have switched to post-quantum signatures, on the page of each chain usable on mainnet and in one list: 22 chains have a number, each with its day and how far it was checked; 16 link to a page that shows the same number, for the other 6 the way of counting is written. Where there is no number, the page says why: not public, being counted, or not available.
- Topics: a cover drawn from the data, the question and its answer on each card; the articles have one narrow column, larger text, and the date and minutes to read under the title.
- Charts: a shared, saved or copied chart follows day and night and the period picked. The archived and cited copies stay light.
- Milestones: the image, the CSV file and the link keep the period on the screen.
- The day and night switch answers at once while a page is still opening; other buttons show that they were pressed.
- XRP Ledger: its test network AlphaNet refuses the old account signatures until its next reset. Mainnet is unchanged.
- THORChain, IoTeX and Retium: a new latest step each. Zcash: the two proposals of 29 December are final, and the fees are written with their conditions.
- Every signature set named by a standard is checked against the category that standard gives it.
- Share texts of chains on a test network say once, not three times, that mainnet does not have it yet.
- Submissions: a step a person set stays until the submitter adds something.
- X posts by official accounts of 29 and 30 December.
- Size of keys and signatures: the image and the link are of the group picked, mainnet or all, and the link opens at the chart in that group.
- Attention: the shared image follows day and night, and the logarithmic scale when it is on.
- The list of chains: the link keeps the order picked, with the filters or alone.
- Compare: the image prints the address of these chains. One chain alone has nothing to share yet.
- The link button beside a heading no longer clears the filters and the order from the address.
- Share has a button "Make an image", the name of the page it opens; it said "Progress board". In Chinese the attention picture counts in 万, as the page does.
- The data page in Chinese links the same llms.txt in both places.
- Present step: a sentence that tells several things links a source for each (Bitcoin, BNB Chain, Kaspa, Cronos, Zcash and six more).
- Share texts say the condition with the fact: Cellframe (its own chain only), Zcash (amounts are public), Raqcoin (new keys) and the Ethereum layer 2s (six named networks, and Starknet).
- "Show more" buttons: what opens stands where the button was, on every page. Raqcoin's folded signature sets used to open above the row being read.
- Official deadlines: what a date says opens under its own row. Size chart on a phone: the chart comes before its legend.
- After a change of language, Back opens the page as it was left.

## 0.7.59 — December 30, 2026

Data only. Waves moves from stage 1 to 3: its public testnet switched on ML-DSA checks for account scripts on 30 December.

- Waves: on Testnet, an account can install a script that requires an ML-DSA-44, 65 or 87 signature for transfers. No transfer signed this way has been read yet. Mainnet has none.
- Zano and Hyperliquid: their SLH-DSA sets are NIST category 1; the pages said 3.
- Injective and Zano: the research step starts on 4 and 6 December, at the first public work.

## 0.7.58 — December 30, 2026

Data only. Injective, Zano and Hyperliquid move to stage 3: post-quantum signatures can be tried on their public testnets. Mainnet has none of them yet.

- Injective: from stage 1 to 3. Its public testnet Frontier opened on 29 December; one ordinary transfer signed with ML-DSA-65 was read there and its signature checked.
- Zano: from stage 1 to 3. On its public testnet, a Gateway address spent coins with only an SLH-DSA-SHAKE-128s signature. Ordinary private addresses do not have this option.
- Hyperliquid: from stage 2 to 3. Its testnet accepted an SLH-DSA key for an address on 26 December, then that address's next action; the team announced the feature on 29 December. No transfer signed with such a key was read.
- Zcash: the proposal to pause withdrawals from the Sapling pool has three non-binding polls, all running to 5 January.
- Secret Network: version 2.0, with optional ML-DSA-65 for new accounts, goes to a vote on 5 January 2027.
- X post counts for 29 December.

## 0.7.57 — December 30, 2026

Ethereum's upgrade for accounts has a new name and the same target. No chain's stage changes.

- Ethereum: core developers split Hegotá on 29 December. Post-quantum signatures for accounts now wait for the Bogotá upgrade, still planned for the end of Q1 or early Q2 2027; no activation date is set.
- QuantumCoin: since block 3,426,263 transfers can also be signed with Ed25519 and ML-DSA, the default for new keys in the official SDK. The earlier hybrid is still accepted, and most transactions in late December still used it.
- Aere Network: the switch of its validators from ECDSA to Falcon-512 can be read in the block headers.
- PQCH: block data can also be read from the two public nodes the project runs.
- KVANTA5: the date its mainnet started cites block 1 on the project's explorer.
- Phones: no page is wider than the screen while it opens.
- Filters on a phone: a choice tapped just as the panel grows is kept. The search box of a page that does not exist keeps the first letters typed.
- The two-signature lists: Chinese sentences break between words.

## 0.7.56 — December 30, 2026

Pages that answer in seconds, and chains that take two signatures in one payment now say whether that is required. No chain's stage changes.

- The two lists of chains with two signatures: each chain has one of three words. Required for every payment means the chain accepts no other way to pay; wallet default means the wallet signs this way and the chain accepts others; optional means the holder has to turn it on. The signature details on each chain's page use the same words.
- Data: a new field, `pair_rule`, gives the word and the line of code behind it. No older field changes.
- Topics: a new page lists the pages that answer one question, each with its answer in one sentence. The menu keeps one entry for all of them.
- Tables in place of long paragraphs on the quantum threat, the AI disclosures, Ethereum layer 2s, ML-DSA, the address check, the hard cases and how a project gets listed. Every fact keeps its source.
- Questions: each answer starts with the answer itself.
- Words that were easy to misread are reworded: how many signatures a payment needs, what "checks" means against "signs", and how the attention figures are counted.
- Signature standards and designers: chains are counted apart as on mainnet, on a test network only, and proposed. The ML-DSA count is now the same there and on the ML-DSA page.
- Compare: the target date shows the date and whether it is planned or scheduled; what it is for stands on the chain's page.
- Latest step: only the chain's own work counts. A product another company builds on a chain stays in Updates.
- Government deadlines: South Korea's draft rule on wallet addresses is added, and the US 2031 deadline stands under Executive Order 14412.
- Checks: one paragraph holds at most 70 Chinese characters or 45 English words on the pages rewritten here; the other pages can only get shorter.
- Tables: no English word is cut in its middle at the end of a line, at any width.
- IceRoot: nodes on its testnet accept ML-DSA-65 signatures only.
- QuantumCoin: payments are accepted with four kinds of signature; in the project's emergency mode, only with the two that include SLH-DSA.
- Starknet: the non-binding poll on its planned base layer closed with 94.08% of the voting power cast in favor.

## 0.7.54 — December 29, 2026

Three new chains are pending listing, each rule of the site is now written once, and the programs have a new licence. The data stays free to use with credit.

- Nostra, Lataris and Scruple are pending listing: each has signed with post-quantum schemes since the first block of its mainnet in December 2026, and none has run for 90 days yet.
- Licence: from this version the programs (scripts, tests and the website's own code) are under PolyForm Shield 1.0.0. Quote the site, embed it and build on the data with credit; don't use the code to run a competing site. Versions up to 0.7.53 stay under MIT. Data, charts and text stay under CC BY 4.0, commercial use included.
- Rules: the six stages, the rating rules, the evidence for each stage, the three listing tests and the reasons for declining stand once, in `data/rules.json`. The method page, the listing page, the questions, the submission forms, the automatic reply and `docs/` take their words from there.
- Method: a transfer signed only with a classical key also counts where it can run only inside a limited window that a post-quantum signature opened. That is QoreChain's case; its stage stays 5.
- Questions: the three listing tests are written out. The build had left them off that page in 0.7.53.
- Disclaimer: it now names what the author invests in and holds, in the same words as the page about us.
- Government deadlines: India's dates are added.
- README: the first screen says what the site is, shows it, and leads to it. The November list of 20 projects moves to the foot.

## 0.7.53 — December 29, 2026

One question, one answer: the pages, the forms and the files were read side by side, and thirteen places that told a reader something else than the rule are corrected. Kaspa moves from stage 1 to 3.

- Kaspa: testnet 14, open to anyone since 25 December, has hash-based signatures switched on; read in the node release and in a block. Current mainnet releases leave it switched off.
- Roles of test signatures: Aptos has ML-DSA-44 switched on in devnet (it was listed as proposed); Quantum Bitcoin's ML-DSA-87 is experimental code, as only the operator can submit transactions. BNB Chain's two are for contracts on the Chapel testnet, and the page says so.
- Ethereum: a payment on hegota-devnet-0 needs one signature. Monad: a second target for January, checks for contracts on mainnet.
- Method: keys for validators only do not reach stage 3, and an account contract counts for stage 4 only where every account on the chain is a contract. A block explorer that shows the transaction is evidence; it is no longer named among the things that are not.
- Questions, edge cases and the list of quantum-resistant chains: a core team's roadmap is enough for stage 1; stages 1 and 2 also count encryption and node connections; a merged proposal is evidence of stage 2, not of a feature on mainnet.
- Listing: one list of reasons for removal. Signs of activity are asked only of chains we find ourselves, never of a submission.
- The submission forms: every submission is answered; "not public" and "not yet" are answers. The automatic reply took "none" for a missing mainnet date and asked for it again.
- The list of chains by stage: stage 5 is post-quantum by default, by a signature or by a proof in its place.
- Downloads and their description say the same. The API description no longer writes the number of major chains by hand (it said 69; there were 71), names the coverage value `contract` and the real last column, and no longer promises the algorithm on a card. `default_signature` in `chains.csv` is `proof` for the five chains that use a proof in place of a signature. The field list names every role of a signature set and says which entry `latest_milestone` takes for a chain built post-quantum. A test now compares the description with the files.
- The chart of signature families counts chains that use, test or propose a scheme; its title and its text for sharing said that they had chosen it.
- Government deadlines: "Today" and the years to 2035 follow the reader's day; they stood still at the day the page was written.
- Privacy coins: the page names the signature that spends the coins, in place of "Possible".
- README: of the 20 projects of 28 November, 15 use post-quantum signatures by default and 5 as an option; Aere Network was counted on the wrong side.
- Sei: the code for validators' keys in the live client is merged, not in open pull requests. It is not released; the stage stays 2.
- A shared address with a choice in it (a filtered list, a comparison, a tab of the updates) opens on that choice. It showed the whole list for a second or two first.
- The list of chains whose payments take two post-quantum signatures, and the lists beside it, are named after what a payment can do: both chains offer it as a choice.
- The three listing tests are written out where the questions and the method name them; two values missing from the field list of the CSV are described.

## 0.7.52 — December 29, 2026

Every chain now says how many signatures one payment needs: a single one, a classical and a post-quantum one together, or two post-quantum ones together. No chain changes stage.

- The line stands on each chain's page under its signatures, apart for what mainnet uses by default, what a holder can choose and what runs on a testnet. A chain whose mainnet takes classical signatures only says that; one that uses a proof in place of a signature says that too. Where two post-quantum signatures sign together, the line says whether they rest on the same kind of mathematics.
- The same answer is a filter on the home page, a row in the comparison, the column `signatures_per_payment` in `chains.csv` and a field of the same name in the API. In `chains.json` each signature set has `signed_by`: the signatures that must verify and the code that checks them. The older field `combo` stays, with the same values, for those who read it; use `signed_by`. A test now fails when a field that an earlier version published is missing from the public files. On the site the line takes the place of the yes or no line "Hybrid signature" in the algorithm details.
- Address check: the list of who receives an address now names the six other networks PublicNode is asked about when an address has sent nothing on Ethereum. The page asked them before and did not say so. A test now fails when the page's script asks a service the list does not name.
- Updates: the tag of a stage change stands on the day the change happened; seven stood on a later entry with the same source.
- Two chains are pending listing: Falcon PL (stage 3) and FrostBit (stage 4).
- Sei: the pull request with keys for validators was merged into the v6.9 release branch on 28 December; the page had said it was not.
- Ethereum: orb-devnet-1, a developer network for post-quantum consensus, is added; orb-devnet-0 was taken down on 26 December. Bitcoin: Anthropic's research notes of 22 December.
- QoreChain: inside an open window an EVM transaction carries ECDSA alone; the page had said that both signatures are always needed.

## 0.7.51 — December 29, 2026

Q-BitX moves from stage 4 to stage 5, Bitcoin's exposed coins have a newer figure, and projects without a mainnet are described the same way on every page. No rule changes.

- Q-BitX is stage 5 and post-quantum native: new addresses have been post-quantum by default since its first block. We had read a setting the address code does not use. Its ML-DSA-65 is now shown as the NIST standard: the signing code matches the FIPS 204 reference code.
- Bitcoin: 5.45 million BTC (27.1%) had a visible public key on 27 December 2026, by Glassnode's daily count.
- Official timeline: the letter of 22 December from two US House committees to financial firms.
- Bitcoin Cash, Tempo and Pearl: three entries made more exact or brought up to date. Fifteen chains link the code that decides what a new address uses.
- A project with no mainnet yet is pending listing until its mainnet has run for 90 days in a row; the method page, the boundary rules, the README and llms.txt now all say so.
- Share pictures of four pages: the last tile counts every chain in the headline (it had counted only the first 20).
- A chain's page says when a step was reached before the one above it, as the comparison already did: NEAR and Solana.
- Starknet's own L1 is shown as in development in the deployment chart.

## 0.7.50 — December 29, 2026

MultiversX joins the list at stage 1, the English reads more naturally on every page, and five phone faults are fixed. No chain changes stage.

- MultiversX is listed at stage 1, on the account upgrade plan it published on 29 October 2026.
- The signature list says when a scheme runs only on a dedicated test network, or has a date but is not active yet.
- Eight more chains show their later target dates: Conflux, Kaia, Cardano, Ethereum Classic, Monad, Mina, Provenance and Ozone.
- New steps read on 29 December: Waves, Ethereum Classic and Dash; Polygon, Starknet and Naoris follow what the projects now say.
- Questions: three more answers, on coins held at an exchange, addresses from one recovery phrase, and old bitcoin that never moves.
- Phones: search suggestions stay above the keyboard, the filter sheet opens right after a stage is chosen, and the copy icon no longer covers "Compact".
- Switching language keeps the same chain in the same place on the screen.
- Milestones: each icon in the charts names its chain and date and opens its page. The address check has Bitcoin and Ethereum examples and stands in the first menu, next to the comparison.
- Wording: sentences that said more than their source were narrowed, among them "nothing", "every" and "protects the money".

## 0.7.49 — December 28, 2026

The daily X counts for 27 December, and three new posts. No chain changes stage.

- The attention page has the counts of 27 December.
- The X counts of each chain run to 27 December.
- New posts by Injective, BNB Chain and the Bitcoin developer Jeremy Rubin are summed up on their chain pages.

## 0.7.48 — December 28, 2026

Injective's vote on a quantum-resistant testnet has passed. No chain changes stage.

- Injective: proposal 729 passed on 27 December with 12.36 million INJ for, 8.49 million abstaining and 0.08 million against. It backs the testnet Frontier, which has no opening date.
- Dash: post-quantum outputs have an address format in Dash Core's development code; the wallet refuses to pay to such an address for now.

## 0.7.47 — December 27, 2026

Six chain pages corrected after every sentence was compared with its source. No chain changes stage.

- Algorand: the Dilithium code was proposed on 2 August 2021 and merged on 11 August; the page had put both on the first day.
- Bitcoin SV: two of the four post-quantum documents were updated on 19 December; all four were merged earlier.
- Zcash: the roadmap with post-quantum encryption and a new shielded pool is Zcash's, as Zodl describes it.
- Minima: mainnet launched in March 2023, as the project states; 13 January 2023 is the date of block 1.
- Cardano and Litecoin: a half sentence under "Limits found while checking" is written out.

## 0.7.46 — December 27, 2026

Chain pages again name the wallet or command that signs with post-quantum keys, and say how to tell an old key.

- For each chain where holders can opt in, or where mainnet accepts these signatures, a line names the wallet or command, or says that we have confirmed none, with its source.
- The address of a comparison keeps answering when a coin leaves the 20 largest or two coins swap places: it leads to the comparison as it is today. The image maker links a pair in the right order, whichever coin was picked first.
- What we found wanting while checking a chain is back on its page, in a fold of its own, and in llms-full.txt. It now also says where no node code, no second explorer or no responsible person was found. For Quantaureum and Soqucoin one fact stands in the open, right under the stage.
- An old kind of key that is still accepted comes with the day of the upgrade that ended it, where that day is on record.
- Cellframe, Bitway and Asentum: the page says which coin it speaks of, as the same name is also a token on other networks.
- Texts for sharing: Bittensor and Zcash no longer tell a holder to move coins; Canton Network's says that the project calls it live and that we have not confirmed it; Starknet's agrees with its page; a comparison names the one or two chains that have the signatures and says that it speaks of mainnet.
- The address check starts with Bitcoin's earliest payments and Ethereum accounts that delegate to a contract, and has two addresses to try.
- The milestones page counts the 13 chains that added these signatures later in the list's own two groups.
- A link to one entry of Updates keeps its place in the address after a refresh.

## 0.7.45 — December 27, 2026

A chain's page now answers four questions, with dates and sources: which stage it has reached, which signatures it uses, what comes next and on which official date, and what happened recently. The site states facts and leaves the judgment to the reader. No listed chain changes stage. Jetsam joins the list at stage 5.

**What went**

- The words "yes", "partly" and "not yet" about whether a chain can withstand a quantum computer, and the advice on what holders should do. The stage and the signatures in use say what is known.
- Blocks that said the same thing a second time, and the separate pages of each day's records. Their addresses lead to Updates.

**A chain's page**

- The signatures stand one line per role: used by default, optional, proposed, and old keys that are still accepted. Each names its parameters and their NIST level. A set that has been publicly broken is named with the year.
- For every chain, the page says whether its signature is a NIST standard and whether a published attack is known.
- The classical signature mainnet uses was read again for 106 chains, in the node code where it is public and in the official documentation where it is not. Where several are accepted, the default and the others stand apart.
- Announced dates come first, the nearest one at the top.
- A proposal closed without being merged moves into the fold of older work.

**The home page and lists**

- The search box, the stages, the three newest entries with their chain and date, and the list.
- The list, the layer 2 page, the address check and the questions page give stages and facts in the same way.

**Search results**

- A chain's title names its stage, and its description names the signatures it uses.

**On an iPhone**

- Safari's bars take the colour of the page when the theme changes.

## 0.7.44 — December 26, 2026

Three chains join the list at stage 1: Waves, DigiByte and Ergo. Three more are pending listing: Secret Network, MANTRA Chain and LMEOW. Eighty-nine chains were corrected after another reading of their sources: 189 corrections, each with its source on the page of corrections. No chain already listed changes stage.

**The first screen of a phone**

- The question, the search box and one large number: how many of the chains here offer post-quantum signatures on mainnet. Its whole line opens those chains.
- Five coins stand under the search box, one press from their pages. The six stages are a list of rows under the first screen.
- The switch between dark and light is the last line of the menu.
- The news card holds the newest entry and stands still. It turned a page every 4.5 seconds, and the button to stop it could not be seen there.

**A page stands still once it is drawn**

- A page has the looks of all of itself from the first moment. The part below the first screen used to stand there bare until the stylesheet came, and the page then changed its height: the home page by 1,600 pixels on a phone, Updates by 26,000.
- On the attention page the two charts keep the height they are drawn in.

**Going back on a phone**

- "All chains" at the top of a chain's page, and a swipe to the right on a page opened from elsewhere, lead to the list and no longer to the top of the home page.
- A page or a panel left halfway, because a call or a system window took the finger away, returns to its place at the next touch.
- The first press on a button right after a page opens is no longer lost, and a finger resting on the empty part of the menu closes it when it lifts.
- An iPhone no longer offers to fill in a contact over the search boxes. It did so for the word "name".

**Buttons and links with words on them**

- They open no explanation when the pointer passes over them: Updates, the search button, the filters, the names in the list, "Report an error" and the links to sources. What a filter option means stands behind the "?" of its row. Icons, terms with a dotted line and the date of an archived source still answer the pointer.

**Shared links**

- A link to one section of a chain's page, or to an address that has moved, now counts where the reader came from (X, Telegram, LinkedIn or a letter) as a link to the page itself does. It was lost on the way.

**Fonts**

- In Safari, every word of a page could vanish for a moment on a first visit, when the fonts arrived from Google. A page now takes its fonts from the site itself. Only a picture drawn in the browser still asks Google for them. The first words show as early as they did before.

**Chains**

- Waves checks post-quantum signatures only on Stagenet, its developers' network, where we found no way to get test coins and no transaction since the rule was switched on. It is at stage 1.
- DigiByte has a draft plan and a research blueprint. A core developer of Ergo proposed a hash-based signature. Neither has code for its main network.
- Secret Network waits because a new machine needs a governance vote before it can join mainnet, MANTRA Chain because the version its mainnet runs was published without its source code, LMEOW because its mainnet is three days old.
- Several pages now say what a holder can lose by switching too early or without a new backup, among them Nexus, ZETAPHY, Splendor Quantum, Algorand, Aptos and NEAR.
- Eighteen pages say more about what a backup brings back and what it does not. Bittensor's says never to attach a key to a multisig's own address, and Zcash's that the pause of Sapling withdrawals may come sooner than 12 January 2027.
- QuantumCoin's page said the reverse of how its two signatures protect an account: both must be broken to forge a transfer.

**Authorities**

- The press release of the US National Security Agency of 2 December, which asks for the move to start at once, is on the official timeline.

**Search results**

- Four English pages carry the words people search for in the title a search engine shows: the list of quantum-resistant coins, the privacy coins, the quantum threat and XRP Ledger. The headings on the pages are the same.

**The checks behind the site**

- The daily check for sentences that call a pull request open reads every sentence of a chain's page, not only its timeline and its table of signatures.
- A change is tested in about half the time. A test about room on the screen runs in all eight browsers and any other in four, and a proposed change is asked only for the links it adds. The main branch still asks for every link.
- The page on how much the site stores (docs/archive.md) has measured figures.

## 0.7.43 — December 26, 2026

The site on a phone, gone through by hand on an iPhone. A swipe to the right goes back, the menu is a drawer, and everything that comes up from the bottom can be pulled down again.

**On a phone**

- On a page below another, a swipe to the right goes back: to where the reader was when the page was opened from this site, otherwise to the page named at the top. It never starts from a table, a chart, a row of tabs or the very edge of the screen, which is the browser's own.
- The menu comes in from the right over about half the screen, with the page still in sight beside it. A tap on the page, a swipe to the right, the × or Back closes it.
- The filters, the sort order and Share open at half the screen at most and grow when they are scrolled. Each is dragged down by its title to close it, besides the ×, a tap outside and Back.
- The order of the list is chosen in the same kind of sheet as the filters. The small menu it used to be moved with the page.
- One tap anywhere on a row of the list opens the chain. The market-cap rank, the stage and the marks in the row opened a note instead.
- In the search window, scrolling the results puts the keyboard away.
- A phone no longer offers a name or a postal address for the search boxes and the address check.

**Everywhere**

- In the lists of the questions and the signature pages, the mark and the name of a chain open its page.
- The language button shows the name of the other language only: 中文 on English pages, English on Chinese ones, EN on a phone.
- Counts say that chains "offer" or "support" post-quantum signatures on mainnet everywhere, the data files and the open API among them. On some of these chains no wallet for holders is confirmed.
- News lines no longer open with "Says": the label beside them already tells who said it.
- Chinese pages use Chinese quotation marks throughout.
- On the cards of the largest coins, the name stands out from the answer under it.

**The daily patrol**

- When only the block data could be published, the issue says what went out: releases and commit counts go with it, and only the market-cap ranks and the link-preview cards wait.
- The test that every button answers leaves its own measuring out of the three seconds a button has.

## 0.7.42 — December 26, 2026

Events that outside outlets had reported and our timelines lacked are in, each read at its source: 40 events on 25 chains. Thirty chains were read again, sentence by sentence, against their sources: 40 corrections on 20 chains. One chain changes stage: Arweave, 0 to 1. Its founder set out the core team's plan for a post-quantum hard fork on 12 December, and we had missed the post. That makes 18 chains at stage 0 and 42 at stage 1.

**Added**

- The quantum threat page says how large a machine it would take: fewer than 500,000 physical qubits, by the estimate Google researchers published in March 2026.

**Changed: what could be misread**

- "Crypto-agility: yes" says what we mean by it: a holder can switch to another signature the network already supports. It had said that a new signature can be added without a network upgrade.
- Code that is only a library so far is not called merged in the chain. This concerns the "Public audit" line of Dogecoin, Nexa and three others.
- Canton Network: its parameter sets are "reported live on mainnet; not confirmed by us".
- Where no date is known there is one way to say it: "No published date found".
- "By a person" is gone from the pages that say who checks: no script changes a stage, and each change is checked against its primary source first. AI tools help to read the sources, as the About page says, and every stage follows the published rules and a primary source.
- Counts say how many chains "offer post-quantum signatures on mainnet", not that holders "can use them today": on some of them no wallet or command for holders is confirmed.
- The address page says that a bc1p… address shows its key from the start, and that one 0x… address is one key for an ordinary account.
- The listing page names the option the form has, and the correction panel asks for work that is live or planned. The glossary says what a lattice is.

**Changed: search**

- A search for USDT names the four chains it is held on first, and the listing rules after them.
- On the home page, the names a press on "Check" brings up stay on the screen until a press elsewhere. For a name typed in part they closed again a tenth of a second later, on a phone every time.

**Fixed**

- On a slow connection, switching the language no longer shows the top of the page before going back to where the reader was.
- Switching the language keeps the reader's place on pages with closed folds. From some places the method page opened two sections further down in the other language.
- One post is "1 post", not "1 posts".
- The English milestones chart has a space between the two sentences under its title.
- In the timeline picture of five chains, the step under a name of two lines no longer touches the line below it.

**The daily patrol**

- A patrol issue nobody has looked at stays open when the next one is opened, and the new one names it.
- The check of the published site starts after every deployment, and a deployment that fails raises an alert, also when a release or the patrol started it.

## 0.7.41 — December 26, 2026

The address check answers for 25 chains instead of 2. The day beside each stage is now the day the chain first met it: 64 chains are corrected, each traced to its first record. Readers' errors are counted by kind, so a page that breaks is found the same day. The rest is what a page-by-page read of the site turned up.

**Added**

- Address check: 23 more chains. Fourteen are looked up on chain (Bitcoin, Ethereum, XRP Ledger, TRON, TON, Aptos, Tezos, Cosmos Hub, Dogecoin, Litecoin, Dash, Zcash, Algorand, NEAR), seven are answered from the address itself (Solana, Stellar, Polkadot, Kusama, Bittensor, Kaspa, QRL), and four get the rule only, and the page says that nothing was looked up (Hedera, Bitcoin Cash, Cardano, Sui). The rules cite the chains' own documents, and the page names every service an address is sent to.
- An address that is valid on two chains asks which one is meant. A private key of any of these chains is cleared at once and sent nowhere.
- "Do I need to do anything today?" is answered with each chain's own words from its page, so the two never disagree.
- An address written in groups or over two lines is read. xdc… and "gno:0x…" are answered as XDC Network and Gnosis, not as Ethereum.
- The home page links to the address check under its search box, and every search box recognises an address of these chains and points to that page.
- A page that breaks for a reader is counted by page and kind of error, never with the error text or anything typed. The address check counts nothing: no visits, no errors. The privacy note says both.
- When a page's script cannot load, the page says so and offers to load it again.

**Changed: what could be misread**

- A target date stands on the step it is for. A mainnet date no longer reads as the date of the testnet step above it. Where nobody has named a date, every page says "No date announced".
- Neptune Cash, Neptune Privacy and Parano1d prove ownership without a signature. Their pages, pictures and texts say "proofs", and "classical signatures were never used".
- The day of a check and the date in the sentence beside it agree on every chain page: 41 places on 16 chains did not.
- The day beside a stage links to the record of that day.
- ML-DSA page: Aptos is on a developer network since 24 December 2026, not only planned. The line on the rest says that a chain which can only check such signatures does not let holders sign with them.
- Canton Network: "New accounts" and "Is Canton Network quantum safe?" say what the first sentence says, that the project reports it live and we have not confirmed it.
- Months of the Updates page hold the whole month. The two corrections records of 0.7.40 link to each other.
- Milestones: the text sent with a link counts chains and events apart: 62 chains, 141 events. It had called the events chains.

**Changed: search**

- A search never opens a chain for the name of a coin that is not one. 泰达币 (USDT) opened Cardano. Such a coin is named, with the reason it is not listed.
- What is typed stays as typed. An English iPhone keyboard turned "usdt trc20" into "User trc20" in every box but the address check's.
- Traditional Chinese characters, "$BTC" and "USDT TRC20" are understood: the second opens TRON, where that USDT is held. "bitcoin" no longer lists Litecoin.
- A chain that a filter hides is said to be in the table, with a button that takes the filter off.

**Changed: pictures and small screens**

- No two texts meet on a share picture, and no Chinese word is cut at a line end.
- Phones: the chapter being read is whole in its row, small controls are 44 px, and /designers/ no longer runs past a 360 px screen.
- Turning a phone with the search open no longer slides the search in from the left. On iPhones a link at a line's end keeps inside its column.
- /verify/ takes an ID in every spelling printed on a picture.
- The code to embed on /data/ keeps the chain picked when a reader comes back.

**Checks**

- axe and the W3C checker read every type of page; two linters read the scripts.
- One published address of each chain is pasted into the live address check every day, and the answer read.
- A date later than our own rating, or steps out of order, stops a release.

## 0.7.40 — December 25, 2026

Three people who had not worked on the site read it page by page and wrote down what they misunderstood; 40 more places were then checked at random. This release rewrites those places in both languages, corrects 61 chains against their sources, and tests what can come back. Version 0.7.39 was prepared the same day and is part of this one.

**Changed: wording that could be misread or said too much**

- "Not found" is written only where nothing is on record. Where a chain has a dated step, every page now shows the date.
- One chain, one stage: every page that writes a stage beside a chain takes it from that chain's own record. Cronos was called stage 1 with no testnet on the borderline cases page; it is at stage 3, on testnet.
- Milestones page: 43 chains have set a date. 36 of them have a date for mainnet, 7 only for an earlier step, and each row says which. Chains without a date are in three groups, each explained.
- Official timeline: a date at the end of a year is drawn at the end of that year.
- Updates page and home page: "What we found" under a post is now "Latest step on this chain", and the stage beside it reads "Now".
- Chain pages: "Caution" is open, a chain that is still pending has a grey stage badge, our own corrections are marked as corrections, and "Coverage" is on every page.
- BNB Chain, Stellar, X Layer and Arc: contracts can check a post-quantum signature; holders still cannot use one to transfer. The home table, the Updates page and the milestones page now say both.
- Types of posts on X no longer share a name with a stage.
- Dots, colours and rings have a legend on the page that shows them. Popovers open beside the numbers they explain.
- Search shows what each result is, and never says "nothing here" above a match. On a phone the reason for a match has its own line; it used to cut the name to one letter.
- Q-BitX and one test-network key of XRP Ledger have the sizes of ML-DSA, and nothing shows that they are FIPS 204. Their pages, the lists and the comparison no longer call them "NIST standard" or "standard parameters".
- Official timeline: a date that covers only some systems names them ("Critical infrastructure · done by the end of 2030"). All of them read "Transition complete by". The UK row for 2031 has its year.
- Ratings that are still pending: the stage is called provisional, based on the project's public material.
- Chain pages: the audit line says that the code was audited, or part of it; the line on the signature scheme says that no outside body has reviewed those parameters. Side by side they read as a contradiction (Cellframe). The comparison uses the same line as the chain page.
- Chain pages: a hollow dot marks news that is not counted as a milestone. The definition used to add that such news never moves a stage; a project's own roadmap can support stage 1, and 16 chains stand there on exactly that.
- The dagger beside a name says in one sentence what it means, and a network that did not answer reads "could not check".
- Mochimo and Gate Layer: the tooltip names what is not verified, the supply cap.
- Chain pages: "New accounts" says that they cannot use post-quantum signatures yet, instead of "None yet".
- Address check: "work out a private key from a public one" instead of "use that key".
- A chain that has post-quantum encryption and no post-quantum signature says so: Midnight and Aztec, in headlines and in the text sent with a link. "No post-quantum scheme" now reads "No post-quantum signature scheme".
- Quantaureum: its genesis block could not be read, so neither the text sent with a link nor step 5 says "since its first block" or "since launch". The rule holds for every chain whose genesis was not checked.
- Neptune Privacy: "Not needed (native)" stood above a sentence about old addresses whose coins have to be moved. The bold line now says that one old address type does.
- On a phone, a touch on the dagger opens its explanation. It used to go to the link beside it.
- Chains with nothing on record: "We checked on 24 December 2026: the team has published no post-quantum plan", instead of "nothing public".
- Phases of a project's own roadmap are called its own steps, so they are not taken for a stage on this site (BNB Chain, XRP Ledger, Dogecoin, AERE Network, X Layer).
- An issue of the Updates page opens with its changes shown. The day of an issue is the day its version went out, the same as on /verify/.
- XRP Ledger: the status of ML-DSA names the one set that is not shown to be FIPS 204.
- Address check: a shortened address ("0xd8dA…6045") is called incomplete, and an address that begins with "0X" is accepted.

**Changed: dates and pictures**

- Chain pages: the stage history gives the day of the event and the day of our rating. THORChain: 3 December and 16 December.
- A step has one day: the chain's own page, its stage history, the comparison and the timeline picture take it from the same place. Solana's testnet was 17 December on the picture and 24 December in the comparison; it is 17 December, the day the network started.
- Milestones by month: the chart says, also on the downloaded picture, that we started recording in late October 2026, so the months since cannot be compared with those before.
- Updates page, posts page and the home list on a phone: where contracts can check a post-quantum signature but holders cannot sign with one, the line now says so. It was missing there.
- The attention chart has a number when it is saved, and /verify/ answers it with the counts it is drawn from.
- The picture sent with a link names the chains on it. Chinese pages without a picture of their own send the Chinese one. The steps on the picture of one chain are numbered.
- Ethereum's timeline picture says what is due in the first quarter of 2027: the mainnet upgrade, not decided yet.
- Home page: the card of post-quantum native chains lost a green dot that nothing explained.
- Share images use the same stage names as the site, name the chains they count, and give every step its date.
- /verify/ says which images carry a number and where it is.
- Charts saved as PNG: in Chinese the words came out as empty boxes, and on the timeline the names of the first chains stood on each other. Both are fixed; a picture whose fonts are missing is no longer published.
- Milestones page: where dots stand close together, the card is that of the nearest dot, in every browser.

**Added**

- Did AI break Bitcoin's signatures: the UK (NCSC) and German (BSI) statements of 2 and 3 December.
- Quantum threat: payments waiting to confirm, and the week in which 341,000 BTC left exposed addresses.
- Stage rules: eight sentences that write down what was already applied: chains without signatures, studies of what an attack costs, lock scripts, what makes a testnet public, one coin on two chains, funds of some kinds only, hybrid signatures, and what counts at stages 1 and 2. No stage changes.
- Chain pages: a row of the signature table can link to the page that proves its day ("Source of the date").

**Fixed**

- The Updates issue of 21 December named version 0.7.24; it was 0.7.26. A test compares the two from now on.
- Text at 150% and 200% on a phone: the Updates page no longer slides sideways.
- Official timeline: the last point is no longer under the bar at the top when the keyboard or a link leads to it.

**Data**

- All 133 chains (18 of them pending listing) were read again at the source on the same day: 61 have a correction, among them dates of Ethereum, Dogecoin and Dash, and Zano, whose SLH-DSA code moved into the development branch on 24 December. Each is listed on the Updates page. No stage changes.
- Official timeline: the UK and German statements of December 2026, and the EU Quantum Act proposal.
- Bitcoin: the figure for exposed coins in the week to 6 December.
- Aptos: two testnet blocks were no longer on the public node; the links go to the same blocks on the archive node.

**For developers**

- New tests: a chain has the same stage on every page; a step has the same day wherever it is drawn; a page may not say "not found" where the data has a date; a small card says the same after a second as at first.

## 0.7.38 — December 25, 2026

Search results and link previews of the pending chains name their stage, three chains gain an entry, the launch chart can be read without a pointer, and the small faults found in a walk through 0.7.37 are fixed.

**Changed**

- Milestones page, first chart: both halves say what they show. Every chain before 2026 has its logo over its dot. The card of a dot keeps the logo and the launch date. Quantaureum is in the chart: its genesis block is dated 7 September 2026.
- The small card on a chain's name starts with the chain's logo.
- Pending chains: the description in search results and link previews names the stage the page shows. On all 18, in both languages, it said that there was no stage yet.
- Updates page: a chain that moves from pending to listed counts as a new chain. xCoin was missing there in 0.7.36.
- Ethereum layer 2s, read again on 25 December: ZKsync says that ZKsync Era now also checks a hash-based proof on mainnet for every batch; the page still called it a plan. Base announced a working group on 17 December. The other four are unchanged.
- Comparison and image maker titles in Chinese: Firefox pulled the words apart.
- Chain pages: Evidence and Basics open when the list of contents, or a link, leads to them.
- Copy buttons: "Copied" appears on the button pressed and no longer covers the words beside it.
- A list of chains picked by the reader: the tab and the link preview no longer say "All 115 chains".
- Share panel: without a connection it says so, and the image appears when the connection is back.
- Image maker: "both still plans" instead of "2 still plans", common words are written small after a date, and Chinese lines no longer break inside our own terms.

**Data**

- Algorand: the first State Proof, in mainnet block 23,592,082 (21 September 2022), signed with Falcon-1024 keys. It does not protect accounts. The stage stays 4.
- Zcash: NU8 activated on the public testnet on 11 December 2026, at block 4,726,000. The stage stays 4.
- Stellar: CAP-0087 says that the ML-DSA library behind the contract checks has had no independent audit of a stable release.
- Solana: the target "with Solana 3.0" links to the official upgrade page that names it.

**For developers**

- `chains.csv` has a new last column, `latest_milestone`: the date the site shows. `latest_pq_progress` keeps its meaning and leaves out what is not a step forward, so the two differ on some chains.
- Data page: every column of `chains.csv` is explained, including the counts of posts on X.

## 0.7.37 — December 25, 2026

Two new pictures in the image maker, five small improvements to the site, and ten large chains read again.

**Added**

- Image maker: "What a project said, and what we found" sets a project's own words beside what the code, the network or the documents show. 15 chains have it; each pair was read against its original by someone who had not written it.
- Image maker: the steps of two to five chains on one time line, for every listed chain.

**Changed**

- Search: a coin without a page here gets the reason, when we know it, and the way to have a chain listed.
- Menu: the progress board has its own entry under Tracker.
- Header: the search button stays at every width and text size, and the menu no longer runs into the name of the site when text is enlarged.
- Updates page: about a quarter of its former size. Each month has its own page; "Show all" and links to older entries still work.
- Ethereum and Conflux: a developer network is introduced as a test network for developers.
- Chain pages: the weekly count of posts on X is back on 97 chains. In 0.7.36 it went missing for a few hours, because eight new chains had a count for one day more than the others.

**Data**

- Solana: SIMD-0550 passed a governance vote on 28 August 2026 and is not active; the page still called it in review. New in the timeline: experimental releases of Web3.js that sign with ML-DSA-44, and demo code for a registry of backup keys. The stage stays 3.
- Zcash: the page advises moving coins out of the old Sapling and Orchard pools; a way to recover them later is planned and not live. New: the merged draft for an emergency freeze of shielded pools, and a line on the 60% of fees that is reissued later. The stage stays 4.
- Hyperliquid: the official example signs HyperEVM transactions on testnet since 24 December. The stage stays 2.
- TRON: the author of TIP-899 leans to ML-DSA-44 first on mainnet (24 December); a discussion and open code on retiring ECDSA (18 and 21 December). The stage stays 3.
- Cardano: a charter for a Post-Quantum Resistance Working Group is circulated (16 December). Monero: a draft to end legacy 25-word seeds (10 December). Bitcoin Cash: a third-party vault, the Universal Post-Quantum Vault (18 December). Dogecoin: the draft reserves codes for SHRINCS and Falcon-512. No stage changes.
- Stellar: the official supply figure of 25 December.
- Sui: corrected, the testnet switched on ML-DSA-65 accounts on 26 November; the page gave the day of the release, 24 November.

**For developers**

- Tests that checked the same thing twice are merged.

## 0.7.36 — December 25, 2026

Small improvements from the walk through the site by someone who had not built it.

**Changed**

- The picture of a short list (up to six chains) names each chain under its logo.
- Image maker on a phone: the picture stays in view while you choose, so a change of style shows at once.
- Address check: when the keys of a spent `3…` address cannot be read, the answer says what to assume, what to do and where to go next.
- Image of chains by signature family: a line says that a chain looking at several signatures appears under each.
- Updates page, progress only: twelve entries at first, as intended, also after a busy day.
- Sharing a list with one chain left: the last line of the text also speaks of one chain.
- Chinese texts to share have a space between Chinese and Latin letters throughout.

**Data**

- xCoin moves from pending to listed: its mainnet has run for 90 days in a row. 115 chains are listed, 18 are pending.
- QoreChain (pending listing): validators sign blocks with ML-DSA-65 beside Ed25519 since mainnet block 4,924,700 (24 December), read from the chain. Corrected: the EVM window dates from 25 September, not 20 September. New in the timeline: the Quantum Vault on the testnet.
- Algorand: the preview network FNet has native ML-DSA and Falcon-512 accounts since 24 December, read from the chain; mainnet does not. The stage stays 4.
- Aptos: ML-DSA-44 accounts are on in devnet, off on testnet and mainnet. The stage stays 4.
- Midnight (MPS-0058), Arc (encrypted private transactions on devnet) and Tempo (readiness group): one timeline row each. No stage changes.
- BNB Chain: its own estimate from the testnet, about 700 transactions a second with ML-DSA-65 against about 8,000 with ECDSA (24 December). The stage stays 2.
- Corrected: Firo (transparent addresses: two designs are under evaluation, and the source of the stage), Nexa (the date of the present step), Aere Network (an address in use cannot change its key yet), Bitcoin SV (its developer kit merged the newer WOTS+ script).
- Dash: DIP-18 reserves the address prefix dash1x for post-quantum outputs (23 December), and Dash Core merged groundwork code for them (24 December). Dash Platform's prerelease v5.2.0-dev.1 is in the timeline too. The stage stays 1.
- Mercatura: release v1.0.5 (24 December).
- Blazar Bot Chain (pending): the page now says where each statement about the start comes from: no pre-mine and no team allocation from the README, no presale from the submission.
- Bittensor: the finality votes are read on mainnet: Ed25519 at block 9,744,896, ML-DSA-44 from block 9,745,408 (17 December). The page said they were not read. The numbers of keys attached to accounts are counted again at block 9,796,938. The stage stays 4.

**For developers**

- Browser tests: the built site travels to the test machines compressed, without a second copy of the old versions.

## 0.7.35 — December 25, 2026

Small faults found by pressing every kind of control on a computer, an Android phone and an iPhone, and a shorter test round.

**Fixed**

- Compare chains on a phone: each chain's logo and name stay at the top of its column and lead to its page.
- Compare chains on a tablet: a step's date stands under the step, not at the far edge of the column.
- Typing Chinese: Enter, used to pick a word in the keyboard's own list, no longer adds a chain or runs the search.
- Chinese headings that change with your choices, such as the title of a comparison, also break only between words.
- Compare chains: the menus at the top of the page open after you add or remove a chain; they no longer answered.
- The saved attention chart says the interval it draws, a day, a week or a month, and its last line fits in the picture; under a chart of months it said "per week".
- Attention page: a shared link keeps the log scale.
- Home page: a choice of 15 chains or fewer is shown whole; "8 chains" opened a list of six on a phone.
- Chain pages: closing the badge code brings you back to the button; the page stayed at the top, and on a phone Back left the panel over the page.
- Home page: a search for a chain that another filter hides says the chain is listed and shows it in one press; it said "No chain found" and offered the same name again.
- Sharing a list with one chain left: the picture and the text name the chain.
- QRL: what a holder should do is said in plain words.

**For developers**

- Browser tests: a test whose result cannot differ by language runs in four of the eight projects, which still hold both languages, both screens and all three engines; four tests that pressed the same filter buttons are one.
- The build for the tests makes its two copies at once and shrinks the pictures on every core.

## 0.7.34 — December 24, 2026

A new page answers the question of the month, whether AI broke Bitcoin's signatures, and eight chain pages are corrected or completed after readers who had not written them compared every sentence with its source.

**Fixed**

- Back and reload: every page opens again as you left it, with the tab you were on, the lists and sections you had opened and your place on the page. The Updates page used to go back to its first tab, and lists opened with "Show all" closed again; a month picked on the posts page was lost too.
- The language switch: at the very top of a page you stay at the top in the other language. If the address still named a section, such as the chain list you had visited before, the switch used to jump there. A reload and Back follow the same rule, on every page.
- Compare chains: "Share" works after you add or remove a chain; one press used to open the panel and close it at once. Its picture is drawn, here and on a list you filtered yourself; the box used to say "Drawing the image…" and never finish. Two quick presses on × take both chains away.
- Compare chains: where a later step came first, such as a public test cluster that opened before the proposal became a draft (Solana), the table says that the dates are right.
- Share images: when you pick another chain, its text and links are there at once; while the picture was being drawn they were still those of the last chain. On an iPhone, Enter picks the name you typed.
- Escape closes the filters and the chart's scale menu wherever you pressed last.
- Finding a chain: every search box now follows the same rules as the one on the home page. In "Compare chains" a ticker such as BTC, ADA or DOGE finds its chain, and KAS lists Kaspa first. A name we do not have stays in the box and the page says so.
- The home page's search: the "not found" note goes away with the next letter you type and is no longer shown twice.
- Chinese headings break only between words, on every phone.
- Posts on X: the list of chains stays inside the page; opened near the right edge it used to slide the whole page sideways.

**New page**

- "Did AI break Bitcoin's signatures?": what two AI labs, the US government, NIST and the Ethereum Foundation said in December 2026, which curves were named and which were not, and what Bitcoin, Zcash, Monero and Firo developers are doing about it. Every statement was read at its source.

**Corrected**

- Bitcoin: only addresses starting with 1, 3 or bc1q hide their public key until the first spend; the page said so of every address.
- BNB Chain: both post-quantum schemes are on the Chapel testnet since 21 December, and stage 2 dates from 3 December. The mainnet target from its documentation is added: mid to late January 2027 (the page said there was no date).
- XRP Ledger: the days on which UOV, Falcon-512 and SHRINCS were enabled on AlphaNet, and the day accounts could first use a post-quantum key.
- Ethereum: the leanSPHINCS row gives the parameters the developer network runs, not those of a later draft.

**Added**

- Ethereum: a draft for a shared key store that lets an account change its kind of key and keep its address.
- Stellar: the draft for a new signature format is merged.
- Solana: the merged code for validators to register an ML-DSA-44 key, and the foundation's working group.
- Arc and Ethereum: Circle's registry where an address records a post-quantum public key; it does not protect funds.
- Tempo: quantum-resistant encryption of deposits into private zones, scheduled for its next upgrade.

## 0.7.33 — December 24, 2026

The list of chains starts on the first screen and fits many more chains on it, the header has room to breathe, and seven chains are new. The changes to the pages come from measuring ours against large data and developer sites, side by side.

**The site**

- The list starts on the first screen. On a phone a chain takes one short row instead of a card, so all chains fit in about 9 screens instead of 24; on a computer the rows are lower too. "Details" brings the longer rows back, and the choice is remembered.
- A strip at the top of the home page shows how many rated chains stand at each stage; a tap on a stage filters the list.
- Only the stage filter stands over the list, with a choice for stages 4 and 5 together; the other filters are under "More filters".
- The Updates page opens with the stage changes of the past week and has a tab for stage changes alone.
- Comparing takes one tap: the compare page offers ready pairs, and a chain page has a Compare button.
- On a chain page the stage stands beside the name, on phones too.
- The header: the menu stands in the middle with open space on both sides; the tools at the right are plain icons, and only the search has a frame. Every page now has the same items on the same spots. Before, the home page had no search button, so the whole row moved on the way from home to any other page. On a phone the name of the site is on every page, not on the home page alone.
- Page titles stand at one height, and the sentence under them has one size and one distance.
- On a tablet the list of quantum-resistant coins, the milestones page and the stage changes fit the width; before, they had to be moved sideways.
- The Updates page on a phone shows the first 12 entries and opens the rest on a tap; a busy day had made it 16,000 pixels long.
- On a touch screen "Clear all" no longer opens the keyboard, and the † beside a date says that the date is the project's own.

**New on the chain pages**

- New: IoTeX at stage 2 (five draft proposals merged on 16 December, part of the code merged, nothing switched on). At stage 1: Casper, Syscoin, Firo, Nexa, Core and Qubic, which have published plans or first code.
- Aragon, a third party, says its post-quantum multisig for teams is live on Ethereum, Polygon and Monad (22 December). It does not change a stage.
- Sei Labs reported its own benchmark with ML-DSA-44 and 40 validators (23 December); it is not a public testnet. ML-DSA-44 is switched on in Aptos's devnet, and still off on its testnet and mainnet.
- Corrected: the Cronos page said Cronos (EVM) had no plan for account keys. Its team said on 25 November that accounts will follow Ethereum's scheme once that is final.
- Aztec's roadmap gives two dates for full post-quantum security, the first quarter of 2027 and the end of 2027; the page now says so.
- "On X" has 31 more posts by official accounts and core developers, with the first ones for Hyperliquid, Neo, Dash and Aztec.
- The page on government deadlines has NIST's statement of 3 December 2026: a revised, more aggressive timeline for retiring quantum-vulnerable cryptography will come soon. Our daily watch had not read that page of NIST's; now it does.

**Under the hood**

- Older data versions keep their files, and pictures only for the first version of a month, so the site grows much more slowly.

## 0.7.32 — December 24, 2026

Every one of the 121 chain pages has now been read sentence by sentence against its sources, twice, by people who did not write it. Six chains change stage, all upward, and many dates, figures and missed steps are corrected. Three chains are new: Midnight, Arc and Tempo. The light theme is redesigned, long pages are easier to read, and one picture shows the progress of all rated chains.

**Stage changes**

- Cronos, 1 to 3. CRO is also used on Cronos POS Chain, whose public testnet, Croeseid, has accepted ML-DSA-65 account keys since 21 December 2026; the mainnet upgrade is targeted for 12 January 2027. Accounts on Cronos (EVM) are unchanged.
- Conflux, 1 to 3. Its developers have run net8888, a development network with open access, with post-quantum signatures since 7 December 2026, and we read two transfers there signed with ML-DSA-44 only. It has no faucet, and the dedicated testnet Conflux announced has not opened.
- Quantum Bitcoin, 1 to 2 (pending listing). Its core team has published a specification with ML-DSA-87 signatures; the network is run by one operator.
- Injective, 0 to 1. A member of the Injective Labs team put Frontier, a public post-quantum testnet, to an on-chain vote that ends on 27 December.
- Beldex and Ozone Chain, 0 to 1. Their roadmap pages plan a post-quantum hard fork (Beldex) and post-quantum channels between nodes (Ozone Chain), both for the first quarter of 2027. Our earlier checks had missed those pages.

**New on the chain pages**

- Bitcoin: the December proposals, among them Waystone (17 December) and PQSB (5 December, hash-based single-use spends under today's rules; its authors call the code experimental and unaudited), and what the draft BIP-361 would do to coins that do not move. The questions page answers when a quantum computer could break Bitcoin's signatures, and whether it threatens mining.
- XRP Ledger's own blog moved the target from 2028 to 2027 (23 December). Ethereum's core developers scheduled two account changes for Hegotá (17 December) and made quantum-resistant consensus the headline of Izar (22 December). Solana merged a draft for quantum-resistant finality (SIMD-0772, 23 December). BNB Chain's demo wallet made testnet transfers from smart accounts (21 December).
- Bittensor: on 18 December an existing account attached an ML-DSA-44 key without changing its address, the first on mainnet (block 9,750,673). The old key keeps working, and the stage stays 4.
- QoreChain's mainnet runs v3.3.0, and all eight validators have registered ML-DSA-65 keys (22 December). Splendor Quantum's mainnet changed its validator key (16 December), and its phone wallet has offered post-quantum accounts since 2 November. Quantaureum offers its own wallet with Dilithium accounts for Android and browsers (25 November); we have not tried it.
- Zcash: ten organizations propose pausing transfers out of the old Sapling pool on 12 January 2027 until a post-quantum recovery circuit exists; two non-binding polls run to 5 January. The Zcash Foundation asks holders in FROST multisigs to move their coins out (23 December). Zodl 3.23.0 lets iPhone and Android users hold ZEC at a post-quantum address (18 December).
- Cardano: researchers at Input Output presented a three-step post-quantum plan to the Technical Steering Committee on 9 December, reaching to December 2029; no decision was taken. Pull request #1341 has the candidate number CIP-0213.
- Naoris says a wallet can derive an ML-DSA-87 key from the 12-word phrase a holder already has; it runs only on its invite-only network (9 December). It also says each validator registers an SLH-DSA backup key (22 December). NEAR's command-line tool can open an account with an ML-DSA-65 key (22 December), and Canton's Wallet SDK 1.9.0 supports ML-DSA-65 keys (21 December).
- Plans the pages had passed over: Canton adds ML-DSA-87, SLH-DSA and post-quantum encryption in the first half of 2027; Algorand protects existing application and LogicSig accounts later in the first quarter of 2027; Tezos plans post-quantum consensus for the upgrade after Vienna; Zodl plans post-quantum encryption and a new shielded pool for Zcash, with no dates. Ethereum Foundation researchers recommend Keccak-256 for hash-based signatures (24 November), and Nimiq gives post-quantum research a higher priority (23 December).
- Targets taken from the projects' own roadmap pages: Avalanche's Quill and Aztec's Alpha V7 in the first quarter of 2027, a Monad testnet in January 2027. Verona published a roadmap on 16 December. Aztec said on 23 December that it moves to a zkVM.
- New, all at stage 2. Midnight merged a draft for post-quantum encryption of shielded coin notes (16 December); spending keeps classical signatures. On Arc, Circle's chain, contracts can check SLH-DSA-SHA2-128s signatures on mainnet; we called the check ourselves. Tempo merged ML-DSA-65 and SLH-DSA-SHAKE-128s account keys (11 and 21 December) and set them for 7 January 2027 on testnet and 12 January on mainnet; no network has switched them on. Tempo has no coin of its own, and its page says so.
- Entered as pending listing: IceRoot, whose public testnet accepts only ML-DSA-65 signatures and whose mainnet is planned for 5 February 2027; and Blazar Bot Chain, a proof-of-work chain whose beta mainnet has accepted only ML-DSA-65 signatures since 14 December. Blazar Bot Chain can be listed once it has run for 90 days, on 14 March 2027 at the earliest.
- In all, 63 chains have new rows, each read at its source.
- Eighteen pages now show a fact that stood only in the data files, where readers never saw it: Zano switched off its Gateway addresses in September after a flaw let someone mint coins and the chain was rolled back; Midstate's developer reset the chain in April; BTX closed its shielded pool in August; the time OKX had set for account tests on X Layer has passed without a release.

**Corrected**

- Supply: maximum supply, issuance and burning were looked up at the source for 69 chains where one of them read "not verified". Qbit's maximum is 210,000,000, KCC's coin has a cap of 200,000,000, BitTorrent Chain's is 990 trillion, Neural Engine Byte's about 18.03 million. Beldex creates 10 BDX a block, not 6.5. THETA, NEO and VET are not burned: the separate token that pays the fees is. Where a project's own pages disagree (Akash, Aptos, ADI, Nexus), the page says so.
- Basic facts, read again for all 121 chains: QoreChain has a maximum, about 5.01 billion QOR, and Zetaphy a fixed supply of 1 billion; both pages said there was none. XDC, Polkadot and Nimiq do not burn coins by rule, and Verona does. Midstate keeps issuing new coins. Cronos, Mina and Stacks burn some coins, and Kusama has no maximum; these four had read "not verified". The definition now says that coins destroyed only as a penalty do not count as burning.
- Dates and versions: Minima's running chain starts on 13 January 2023; Mochimo has run on proof of stake since 1 November; Decred's mixing has used a post-quantum key exchange since January 2022, not May 2024; Nimiq's roadmap plans hybrid signatures for 2027, not 2029.
- Signatures: Cellframe's mainnet signatures are 2,044 bytes, not 2,701. TRON's TIP-899 has included SLH-DSA since 18 December. Neo's experiments include SQIsign, an isogeny scheme. QoreChain's table lacked the ML-DSA-65 keys its validators use on the testnet and have registered on mainnet, where signing with them starts at block 4,924,700, about 25 December. Starknet's mainnet holds seven post-quantum account classes, not four, and "Hybrid signature" there reads "On some accounts" instead of "No".
- Neptune Privacy: coins sent to the old short addresses (made before v0.3) are recognised only if they were confirmed before block 97,000, so holders have to replace old addresses and move the coins at them; the page had said there was nothing to move.
- Holders: Asentum's token is an ERC-20 on Ethereum today, held with ECDSA keys. xCoin's default addresses already carry the SLH-DSA fallback. Only one of Ethereum Classic's three merged drafts, ECIP-1133, covers post-quantum accounts. 132.0 million ETC (83.3%) sit at addresses with a public key on chain.
- Bittensor: after an ML-DSA-44 key is attached to an account, browser extensions and Ledger cannot sign for it for now; the page said only that the step cannot be undone. Accounts made with a Google or Apple login on Sui have no post-quantum way yet, and the page now says so. IOTA's SmartAccounts, which let an account change its key scheme, are on for testnet; the page still called them drafts.
- Nine native chains (KVANTA5, Neptune Cash, Discrete, Quantus, Parano1d, Abelian, Splendor Quantum, QRL and QuantumCoin) now say which coins were created for the project or earlier holders at the start. KVANTA5's website calls its code audited but names no auditor; the page says that too.
- Soqucoin: coins sent to script or multisig outputs before block 131,000 can be spent by anyone, and the page now warns holders.
- Audits and flaws: Neptune Cash has an audit from 2024 and QANplatform's post-quantum component one from 2025. Abelian disclosed a critical flaw in October (a coin could be spent more than once; fixed).
- Counts: ten chains had a scheme in their signature table and no tag for it, so two pages counted a different number of ML-DSA chains. The line under a signature table, and its share text, count parameter sets instead of table rows (16 chains). Text copied from Cellframe's signature section called pre-standard versions "non-standard".
- Whether an account can change its signature scheme follows one rule for every chain. Ten chains whose holders can already choose between schemes, NEAR, Sui and Aptos among them, said "not stated" or "needs an upgrade"; Stellar, Filecoin and Litecoin say in their own plans how a scheme would change, and the pages now say it too.
- The NIST security category and the reference sizes of a chain page come from its signature table. On Ethereum, TRON, Sui, Bittensor and QRL the line disagreed with the table under it.

**The site**

- One picture with every rated chain by stage, in English and Chinese, renewed with each version, at a fixed address (`/board/en.png`, `/board/zh.png`). The home page's Share button gives it, and there is a second picture with the day's changes.
- Text is easier to read at a normal screen brightness. In the dark theme the grey text, the lines and the field borders are brighter; type is one step larger on every page; and the greys of the light theme are darker. Measured against the pages of seven widely used sites, words with weak contrast went from about a third of a page to one in a hundred.
- On the milestones page, the dates the chains set themselves are drawn in columns of at most six, so none stands under the NIST line's label.
- The light theme has its own colours instead of a brightened copy of the dark one: clearer edges between cards, rows and the page, darker text, and stage and status colours checked for contrast in both languages.
- Long pages read in a narrower column with their chapters beside it, and a row of chapters on phones. On a phone a chain page puts what holders have to do right after the answer.
- The list of quantum-resistant blockchains opens with the 15 largest coins, each with a one-word answer and its stage. The menu also opens the comparison page, that list, the privacy coins and the layer 2s.
- The dagger beside a stage is explained where it stands, and the data page says how its chains split into rated and pending ones. "No commits in 90 days" says that it counts the main branch. Text at 150% no longer pushes a table or a button off a phone's screen. The number beside "Chains" on the home page no longer turns into "16 of 104" when a phone's address bar folds. The line under a chain's answer says "Updated" for a new step or a new page and "Corrected" only where our page had it wrong.

**Checks**

- A page stops before release when its text names a maximum supply or a launch date that its own boxes call unknown; when its "Keep in mind" text differs from the `note` of the download; when an English sentence stands in a Chinese text; or when the page and its share text count signature sets differently.
- The same words serve the answer at the top of a chain page, the section below it and the download: they had drifted apart on 48 chains.
- The second reading covered about 7,700 sentences and found 55 that were wrong, out of date or missing a step; all are corrected in this version. Consensus, supply, issuance and burning were then looked up again at the source for all 121 chains. Ten pages are read again every day.
- The daily check also reports proposals merged in the official repositories that the pages lack, and the decisions of Ethereum's core developer calls. Every chain has at least one official news source that is read daily.
- The listing rules now say what the rule on referral rewards covers: a share of trading fees paid in the project's own coin counts, also when an exchange run by the same team pays it.
- The daily comparison of linked pull requests with GitHub read "no post-quantum code merged" as merged; it now reads it as open.
- Every new issue from a reader gets a first answer at once, also when it was opened without a form.
- When a network could not be checked because its newest block looked old, the page gives the age of the block and the limit.
- Titles of existing pages are unchanged.

## 0.7.31 — December 24, 2026

- Seven chains are added, and one is entered as pending listing. At stage 1: Sonic, NEO, Zano, Mina and Kusama, each with a plan, a proposal or code of its own and nothing post-quantum live for holders. At stage 5: BTX and Midstate, whose mainnets have used post-quantum signatures since they started in March and April 2026; for both, block data was found from a single source and no responsible party is named. Naoris is pending listing: it has no public mainnet and its node code is not public. The list goes from 97 to 104 chains.
- The listing rule says which chains outside the top 200 we add ourselves: post-quantum native projects; chains that launched with classical signatures and have a post-quantum step of their own, with a first-hand source; and chains many people are searching for or talking about now. Anything else waits for someone to submit it. The same words are on the listing page and in docs/stages.md, docs/methodology.md and llms.txt, and a check stops a chain that does not fit.
- New page, in English and Chinese: are Arbitrum, Base, Optimism and other Ethereum layer 2s quantum resistant? Not today. It lists what Arbitrum, Base, Optimism, ZKsync, Linea and Scroll have published, each with its date and source, and links the layer 2s that have a page of their own here.
- Nine chain pages (TRON, Cardano, Stellar, Zcash, Kaspa, Dogecoin, Monero, Hyperliquid and Litecoin) answer the questions a holder asks, under "What can X holders do now?": is my public key already visible, what will I have to do later, and, where a primary source answers it, is adding a new key enough, is a post-quantum address private, and what about past private payments. Each answer is one to three short sentences with its own source (`asks` in data/holders.json). Lines they replace were taken out.
- New page, in English and Chinese: which privacy coins are quantum resistant. For eleven coins it answers two things apart: could coins be stolen, and could past payments be read. Six large privacy coins we do not track are named as not checked. The build stops when the stage of a coin on it moves, until its answers are read again (data/privacy-coins.json).
- New page, in English and Chinese: paste a Bitcoin or Ethereum address and see whether its public key is already visible on chain. The check runs in the reader's browser, which asks public services directly (mempool.space and blockstream.info; PublicNode and Pocket Network); we never receive the address, and the page has no analytics. Anything that could be a private key or a recovery phrase is refused before any request. When the sources disagree or do not answer, the page says it could not check. The rules, sources and limits are in docs/address-check.md; a daily job asks the same services about published addresses.
- Timing lines call a plan's dates targets (Cardano, Hyperliquid, Stellar, Solana, Canton, Polygon, Filecoin, Ethereum Classic, Sonic, Zano, Mina), or say that a proposal has to be adopted first (Tezos) or that the drafts set no date (Dogecoin).
- Dogecoin: 72.1% of spendable DOGE is behind a public key or script already on chain, by the count of the author of an unmerged draft proposal; we have not repeated it.
- The archive of earlier versions takes less space. The deploy saves its pictures with a palette of 256 colours, at the same address and pixel size; the repository keeps the first files, and each version lists both sets of checksums (docs/archive.md). The preview and the deploy stop when the whole site reaches 800 MB.
- New checks: an answer to a holder's question needs a source, never an X post, gives no verdict, and names only schemes in the chain's record; a year in a timing line must be called a target or a proposal.
- A chain page opens with one card of steps: the stages it has reached with dates and sources, the one it is at, and what the next one still needs, with a target date where the project set one. Every chain has the same card.
- Every chain is shown as its mark and name wherever it can be opened, the six layer 2s on their page included. In the tables a name takes one line, and the open dot stands beside its last letter.
- One place for what is new: "Updates" is on the first level of the menu, with everything, progress and posts on X as three views; a post stands beside the latest step we checked ourselves. The home page shows the newest ones on the first screen. The attention page keeps to how much a chain is talked about.
- The pending list shows each project's three tests (public code, a mainnet producing blocks, 90 days in a row) with progress and dates, and says that nothing is listed automatically.
- The timeline goes on to the dates projects have set for themselves, as open dots with who set them; a target that has passed says so. The compare page puts the steps of each chain side by side. The list of quantum-resistant blockchains groups the coins by who has to do something.
- The signature-size chart draws only what holders or validators can use now, and its count follows the buttons; the table of families holds every chain, also those that have not chosen.
- Seven chains have new rows, each read at its source, and no stage changes: Verona, Ethereum, Avalanche, Sui, Aptos, Celestia and QRL.
- A signature set counts as NIST standard only when its scheme is one: the ready-made share texts of Neo and XRP Ledger had counted round 3 candidates. Sets that are only proposed say so.
- Ten chains were read again against their sources (Pearl, Discrete, Minima, Qbit, Retium, ZETAPHY, Monero, Whitechain, MemeCore, Arweave). Seven are corrected: among them, a Pearl key's 32nd signature is rejected until a fix is merged, a mining pool has its own Qbit page, and a Monero proposal under discussion would mean new addresses. BNB Chain's testnet target, met on 21 December, no longer stands as a target.
- Polkadot and Kusama: the time beside the newest block is the block's own. It had been the time of our first reading, up to two minutes off.
- The chain cards of all but the ten newest versions leave the site and stay in the repository, linked from each version's page (docs/archive.md); charts and data of every version stay on the site.
- Search engines are told only about the pages a release changed.
- On a phone: text at 150% no longer runs over the charts or off the screen; labels, buttons and parameter cells that were cut, mixed in language or hard to tap are corrected.
- No chain already listed changes stage. Titles of existing pages are unchanged.

## 0.7.30 — December 23, 2026

- Eight stage changes, each decided by a person after the sources were read. Ethereum 2 to 3: hegota-devnet-0, a public developer network for the Hegotá upgrade, accepts transfers authorized only by a leanSPHINCS signature; it is not on Sepolia, Hoodi or mainnet. Solana 1 to 3: Edgenet, a separate test cluster that may be short-lived, accepts transactions signed with ML-DSA-44, fee included; it is not on Solana's testnet, devnet or mainnet. XRP Ledger 1 to 3: AlphaNet, an experimental test network, has post-quantum account keys switched on; nothing is on Testnet, Devnet or Mainnet. Hyperliquid 1 to 2: its documentation and example code specify an SLH-DSA-SHA2-128s key beside an address's ECDSA key, on testnet only; no address with such a key was found and the node's code is not public. X Layer 1 to 2: node release v0.0.8.2 (a hard fork release that GitHub marks as a pre-release) specifies ML-DSA-65 and SLH-DSA signature checks for contracts; the upgrade took effect on mainnet at block 79,227,000 on 23 December, and both checks were switched on there at block 79,229,500; accounts still sign with ECDSA. Bitcoin SV 0 to 1: the BSV Association published a roadmap on 22 December. Mantle 0 to 1: its official X account published a roadmap on 3 December; it is not on its site, docs, forum or repositories. Terra Classic 0 to 1: a core developer opened an informal, non-binding roadmap on the forum in May 2026, with no vote, date or code; we had searched only the code. For all eight, holders cannot use it on mainnet: the answer stays "Not yet".
- docs/stages.md and the method page say what a public testnet is, that a stage 3 rating stands while the project keeps running such a network and for 30 days after it ends (then a successor is needed), that a roadmap on a project's own official X account supports stage 1 and never more, that an account's own code counts only where the protocol defines the verifier and nothing classical signs, fee included, and what chain data must show where a chain's node code is not public. Every stage 3 page names its network and says what kind it is, also in the share texts.
- The daily patrol reads every test network a stage 3 rating rests on (Ethereum, Solana, XRP Ledger, Tezos, TRON and Rime Network). When one stops answering, is reset or switches the feature off, it asks a person whether a successor runs, and names the day the 30 days end; no stage drops by itself. It also reads X Layer's mainnet settings, so the page is corrected if the checks are switched off again.
- About 30 chain pages were compared with what the projects themselves publish (their sites, blogs and channels), and corrected where ours was out of date or had missed something; every row is on the changes page. Plans are written as plans, with who set them, and a project's advice to its holders is given as the project's. Among them: Ethereum (three dates side by side), Solana (the mainnet target is February 2027, not 31 March), Cosmos (a draft roadmap in which accounts keep their address), Sui (a second way: add a key to the existing address), Stacks (one upgrade targeted for 31 March 2027), Aztec (the end of 2027, not 2030), Tezos (two upgrade proposals for mainnet), Monad, NEAR, Kaia, Conflux, Celestia, Canton, TON, Kaspa (a contributors' target of the end of January 2027, not decided), Dash, Zcash, Polkadot (Parity's target for accounts on parachains is the end of Q1 2027; two launch dates for JAM, each with its source), Bitcoin Cash, Fetch.ai (the plan is for ASI Chain, a separate future chain), TRON (its founder's target, the first quarter of 2027), BNB Chain (New L1 Devnet-3, a separate chain, is running), Starknet (early node code for a possible base layer, and a poll on its design; no decision) and Abelian (its next hard fork is designed for more than one scheme).
- The algorithm tag beside a chain leads with a scheme the chain uses, on the home table, the chain page and the comparison page: on mainnet at stages 4 and 5, on its public testnet at stage 3. A scheme that is only proposed, in code, checked by contracts or on a testnet says so right after its name. The home table had named ML-DSA first for Aptos (its accounts use SLH-DSA), QRL (XMSS), Tidecoin (Falcon), TRON (Falcon-512, on the Nile testnet) and Ethereum (leanSPHINCS, on a developer network). QRL's own XMSS sets are no longer also tagged as SP 800-208. A test compares the first tag with the recorded signature sets for every chain at stage 3 and up.
- Splendor Quantum's post-quantum date is 9 October 2026, the date of block 1, as in its listing note, not the 21 September of the re-mint.
- KVANTA5, on the pending-listing list: the chain never stopped at block 215,775 (11 December); the public API had stood still, and it now shows block 225,033 on 23 December. Its start date is 2 June 2026, when block 1 was mined, not the 29 May written in the genesis block. The 90 days in a row are being checked again; it is still not counted in any total.
- Every chain page opens with the question people type ("Is Dogecoin (DOGE) quantum resistant?") and its answer: Yes, Partly or Not yet, the reason in one line and the day it was checked. The word follows from the stage by one written rule (scripts/answer.py; docs/stages.md): 15 of the 97 chains read Yes; 14 read Partly (the 13 opt-in chains, and one at stage 5 by the rule in docs/stages.md); the other 68 read Not yet. The reason of every opt-in chain names its limit: which wallet has it, the command line only, developer tools only, or no tool confirmed. The day a chain was checked is said once, in the answer. Sharing comes after the answer.
- Under it, three headings answer from the chain's own record: which signature it uses now, what its plan is and when, and what a holder can do now. Where the record has nothing, the page says so in one short line.
- One title pattern for every chain page: the question, the answer and the month. The list page has the question "Which cryptocurrencies are quantum resistant?" to itself; the home page and /view/ say what they are instead.
- The list page's first sentence names the coins: the 16 that use post-quantum signatures by default, then the 7 a holder can opt in on, with the counts from the data. The page on the quantum threat opens with Bitcoin: no quantum computer that exists can break its signatures (NIST IR 8547, October 2026), and a large enough future one could work out a private key from its public key (BIP-360); then on how many chains holders cannot use post-quantum signatures today.
- Every chain page has the same slots above its progress list, in the same order, and no coin has a line, label or block of its own there. The "Caveats" line, the stage sentence under the title and the cell and notes that a few pages had are gone; their facts stand in the slots every page has: the network cell (no commits in 90 days), what holders can do (the published counts of Bitcoin and Ethereum with an exposed public key, with their sources), the introduction in Basics (who is behind the project, a former name) and the network row in Basics (block data from a single source).
- Raqcoin is written like every other coin. Its page says how its addresses sign, what the default for new keys is and what a holder can do: an address from before the upgrade of 1 February 2023 uses key parameters that were broken in 2022, and its coins can be moved to a new one. That reason is said once above the progress list, in the slot on what holders can do; the evidence stays in the signature table and the dated progress entries, with the sources. A label and a filter that only it had are gone, and the address of the filter's page leads to the Raqcoin page. The rule for "Partly", the stage and the data fields are unchanged.
- On every page, Share stands after the first thing that answers the title.
- Every network status has a page of its own at all times. The home list's filter "Not checked in the last 36 hours" shared an address that did not exist (404, in both languages); it now opens the filtered list, worked out on the reader's clock, with its own preview image.
- The pages about one designer (726) and one pair of chains (30) stay where they are, with every link, and ask search engines not to list them; they are out of the sitemap. The two index pages stay in.
- The sitemap's dates are each page's own: the day the words on that page last changed (data/page-dates.json), not the day of the build.
- Aptos: the share text and card say that only a developer tool was found, as the page does.
- Rime Network is added as pending listing at stage 3: its public testnet accepts ML-DSA and SLH-DSA spends and there is no mainnet. Needing both signatures is the official wallet's default, not a consensus rule.
- Dogecoin (stage 1): draft DIPs for a post-quantum signature opcode are open in dogecoin/dips; we had said there was no DIP. Starknet (stage 4): a fourth account class, from the Bramble wallet, is declared on mainnet. Zcash: ZIP 48 gains a draft revision for post-quantum threshold wallets. Ethereum: EIP-8141's leanSPHINCS parameters changed. Wording updated for Algorand, Sui and TRON.
- Neural Engine Byte is added as pending listing at stage 4: holders can opt in to post-quantum locks on mainnet; the mainnet is younger than 90 days.
- Canton (stage 1, unchanged): the validators' vote of 18 December is recorded. It approved the MainNet upgrade that enables ML-DSA-65 for 19 December. Canton Network says it is live (its own post, quoted by The Block); we have no reading from the network yet, and the page says so instead of "not deployed".
- Every chain names the signature its ordinary accounts use today, with a source. For X Layer, Plasma, Gnosis and Kite the page says it is inferred: the chain is EVM-compatible and Ethereum's client signs with ECDSA.
- Bittensor: the line on validators' ML-DSA-44 block signatures names its source, the project's docs, and the block we read. A new check stops a flat statement about something its own milestone says we have not read or confirmed.
- Starknet and Zcash: the first line follows the wallets. Starknet's Bramble wallet offers it, unaudited, and its own documentation says it is not for mainnet funds yet; Zcash's Zodl has it for Android since 3.23.0 and for iPhone since 3.23.1.
- Cardano: we had said its developer IOG gives no dates. IOG's working draft of 11 December gives targets (a minimum post-quantum mode in Q4 2027, broader activation from March 2028 to January 2029, migration to December 2029); they are now in the timeline, the plan and the holder lines, always as targets in a working draft. Stage unchanged.
- TRON: the algorithm line says that Falcon-512 is switched on in the testnet and ML-DSA-44 is built but not switched on. A new check compares every stage 3 chain's algorithm line with its signature table.
- Chain pages on a phone: the contents bar slides away only once it is stuck under the header. Before that it slid up over the card above and covered its buttons.
- Below stage 3, the "Public audit" box says what post-quantum signature code the chain's record names (only unmerged code, a test branch, merged but not used to sign transactions, third-party or demo code, node code not public, running but not checked), for 28 chains; it had said "no post-quantum code yet" for all of them. A chain whose record names such code must state it.
- Share texts: Quantaureum's leaves out a news line that repeated its first one; Canton's says that the network reports it live and that we have not confirmed it. Every news text is tested to fit one post with its news sentence whole.
- Page dates ignore line-break markup, so a page keeps its date when only the way its lines break changes.
- Corrected: eight chain pages said there was no post-quantum code, only a demo, or nothing merged, and the chain's own repository said otherwise. Merged: Ethereum (leanSPHINCS code in go-ethereum, 14 December). Merged, and used for nothing on a public network yet: Internet Computer (ML-DSA-65 verification, 14 December), Celestia (ML-DSA-65 accounts, 18 December, switched off), Dash (ML-DSA-65 and SLH-DSA-SHA2-128s, 18 December) and THORChain (node keys, 22 December; accounts are still open). Open pull requests on the node: TON, Stacks and Monad. Every listed or pending chain below stage 4 that has a public code repository was compared with it, 64 in all; nine others have none.
- Corrected: Stellar's page said that only a contract somebody writes can require ML-DSA. Third-party wallets and account contracts already do it on mainnet (Manatee Wallet, in beta and not audited; Crossmint, with a transfer we read on 15 December). It needs a new contract address; ordinary accounts still have no option, so the stage stays 2.
- Corrected: Sui's three different sentences about its Slush wallet are one, and address aliases are dated March 2026.
- Corrected, smaller: NEAR (Meteor Wallet), Nervos CKB (a third-party wallet, Quantum Purse), Quantus (ordinary transfers, not every transfer), QuantumCoin (the older Dilithium hybrid is still accepted), Q-BitX (the official wallets make post-quantum addresses), Dogecoin (ML-DSA-87 joined the draft on 12 December), Monad (MIP-24 and MIP-27 are both in Review) and Cardano (a conditional deadline).
- Pending listing: no text states an age against today any more. The page says that our check of the 90 days is still to be made and the first day it is possible, and the daily patrol names each chain from that day. Splendor Quantum's 90 days are now counted from 9 October 2026, the date of its first block after the genesis, so the day is 7 January 2027, not 20 December 2026.
- Q-BitX: one statement everywhere. The desktop and Android wallets make post-quantum addresses; the node's own wallet still makes classical ones by default, so it stays at stage 4.
- Corrected: Avalanche's page said that a roadmap was still to come. Ava Labs' post of 7 December contains it, without dates; Quill, a post-quantum signer for multisig accounts, has been open to try on a dedicated testnet since 17 December, and ACP-312 (ML-DSA node certificates) is an open draft of 22 December. Nothing is on mainnet and no ACP is merged, so the stage stays 1.
- Corrected, smaller: Dash (the signature table called merged code open), THORChain (a closed merge request listed as a proposal), Solana (unmerged ML-DSA-44 code in solana-sdk and Firedancer), Bitcoin and Cardano (the audit box denied draft and demo code), Celestia (ADR-035 is proposed, not accepted), Internet Computer (which pull request merged the verification), Stacks (the plan cites the roadmap), QuantumCoin (what the older hybrid is) and Verona (three pull requests were merged on 22 December and are in release candidate v36.0.0-rc2).
- docs/stages.md says what stage 5 by wallet default means: every official wallet, the node's own included, makes post-quantum addresses for new wallets.
- The patrol says so when its check of the chains' code did not finish: in that day's issue, and in the alert for failed runs. The check also reads the signature tables, and the daily comparison of pull request states covers their rows and GitLab: a closed request still listed as a proposal is named.
- Below stage 4, the top of a chain page says a fact once or twice instead of four or five times.
- Share texts name no start date when the page has none.
- The text density test leaves out the one link that each X post has to carry to its own original. Any other new external link on a page still counts.
- The page on borderline cases says which test networks count for stage 3, with Ethereum, Solana and Hyperliquid as the examples.
- On touch screens the image buttons under "Ready to post" no longer cover their date line.
- The patrol reads the pull requests of every listed chain's code repository every day, on GitHub and GitLab, and keeps one issue open while a page says none, demo or unmerged and the repository says otherwise. It had used GitHub's search, which returned nothing in the patrol's runs. The proposal search reads the same way.
- The daily proposal search also watches dogecoin/dips, 18 other official proposal repositories of listed chains and three wallet repositories.
- The live site check also starts by itself after each completed Website deployment.

## 0.7.29 — December 22, 2026

- Everything on the site now says how it relates to post-quantum work. Every timeline row, the Updates box and the changes page lead with one plain sentence that states the link its source gives (for example, a fork that changed mining but kept the quantum-resistant signatures says so); the technical name follows in smaller type. Every milestone carries a `pq` field (core or usability), and validation requires the sentence in both languages.
- Chain pages put the post-quantum answer first, then a folded "Basics" block in the same format for every chain: a one-sentence introduction with its official source (29 post-quantum-native chains so far, the larger chains this week), market-cap rank, supply and issuance, consensus, and what the team shipped lately in one plain sentence. Commit counts and version numbers are gone; the native-chains card on the home page shows each chain's post-quantum fact or recent work instead of "N days ago · code commit".
- Community talk on X for all 97 chains: posts that name the coin each day, and those among them about quantum, counted (not read) on complete UTC days and kept for good in data/attention/x_community.json; chain pages show the latest days with their span, and the change against last week and a month ago once full weeks are on file. Exports gain five columns.
- Litecoin moves from stage 0 to 1: its developers published a post-quantum plan on 21 December, shared by the official Litecoin account (no LIP or released code yet); MWEB would become exit-only only on credible evidence of a threat, and holders need do nothing. Recorded: Sei's SIP-5 expanded on 16 December, its on-chain text vote passed on 20 December, and on 22 December it was marked Final while six pull requests with its validator-key code were opened in sei-chain (none merged, so Sei stays at stage 2); Soqucoin's release 2.7.0 of 18 December, whose witness version 6 rules switch on at mainnet block 131,000; BNB Chain's ML-DSA and SLH-DSA precompiles live on the Chapel testnet since 21 December (accounts still sign classically); Monad's MIP-27 in review; TRON's TIP-899 adding SLH-DSA; Hedera's Q1 2027 testnet target restated; Filecoin's draft FIP for f5 post-quantum addresses; the official Aptos TypeScript SDK supporting SLH-DSA accounts from version 8.0. Quantus's "what to watch" line no longer says the SLH-DSA pull request is unmerged; it was merged on 16 December.
- Daily stage triggers: every day the patrol reads, for each chain at stage 2 to 4, the signal for its next stage (a chain parameter, a proposal file, a release; data/stage-triggers.json) and opens an issue for a person to re-read the chain when one fires; nothing on the site changes by itself.
- Phone and desktop: fewer items per screen, conclusions first, details folded, larger spacing; the site address line is gone from cards on the pages and stays on downloaded and shared images.
- A chain with no post-quantum signature parameter set (Nimiq, Ozone Chain) no longer offers a share of its empty signature section, which said "0 signature parameter sets" with a standard and break line and linked to a page that does not exist; its section now reads "No verifiable post-quantum signature implementation found." Recent-work lines for thirteen chains now say only what their sources say (Quantus's finality change is for a syncing node; nothing visible changes on mainnet), BNB Chain's share text no longer says a testnet is expected (it has had the precompiles since 21 December), five project introductions cite the source of their launch date, the algorithm map says how many of the chains at stage 2 or higher name a signature family, and the archived 0.7.29 data was frozen again after the last data change (a release-branch check now fails when the archive differs from the data being released).
- A chain's latest line repeats the news of its newest row word for word; five had kept wording their rows had dropped (Ethereum, Zcash, QuantumCoin, Aere Network, Quantaureum), and the data check now fails when the two differ. Raqcoin's share text no longer says it has signed with quantum-resistant keys since its first block: it says its first signature settings were broken in 2022 and the chain still accepts old keys. Plainer lines for Quantus, Soqucoin, Raqcoin, Zcash, Bitcoin, BNB Chain and Verona, and shorter Sei lines; Bitcoin's P2MR row says it covers coins at rest, not a payment waiting to confirm. A news item's ready text on /make/ uses that event's own plain sentence, never its sourced title, which could carry a proposal's full title in brackets (Sei's 20 December vote did once a newer Sei event came in). In Chinese, a number stays on one line with the word, or the comma and word, beside it: on a 390-pixel iPhone a line ended in "274" and the next began with the word after it.
- In Firefox, moving the pointer could raise a script error from the chain hover card (Firefox can send a pointer-over event to the page itself); the card now ignores it. The Firefox English browser tests run in two halves, as the Chinese ones do, so they stay within the 30-minute limit.

## 0.7.28 — December 22, 2026

- Aptos moves from stage 3 to 4: feature 107 (SLH-DSA-SHA2-128s accounts, AIP-137) was switched on in the Aptos mainnet at the epoch change of 21 December 15:22:50 UTC (version 8,596,849,777), read from the chain; 29 of 97 chains now offer post-quantum signatures on mainnet.
- Every chain's block data is published even when a page-text check fails, and a patrol that publishes nothing turns red; the block data was two days old (12-20 to 12-22) because of this. The live check samples share cards instead of asking for all of them at once.
- Nine chains re-read against their own sources after new official posts (Algorand, Filecoin, Hedera, Litecoin, QuantumCoin, Sei, Starknet, Sui, Zcash). No stage changes: Hedera's ML-DSA-87 accounts are a 2027 testnet target, Sei's SIP-5 is still a draft file with no code (its on-chain text vote, proposal 132, passed on 20 December and is recorded in 0.7.29), and the Algorand, Starknet and Sui wallet announcements build on what each mainnet already allows. Filecoin's signature line now follows its December 11 plan: ML-DSA-65 or SLH-DSA under evaluation, with leanXMSS and leanSPHINCS also considered.
- Coin icons for 39 more chains, each the project's own mark copied from its GitHub organization (Aptos from the logo file in its own repository, as the organization avatar is a light mark that disappears on the white icon disc). 102 of 111 chains now show their icon; the other 9 have no mark the project itself publishes in a usable form, so they keep the first letter, and data/icons.json records why for each. A newly listed chain now needs an icon or that reason before its pull request passes.

## 0.7.27 — December 21, 2026

- Three answer pages for the questions holders ask search engines and AI assistants, in English and Chinese, every number counted from the data at build time: which cryptocurrencies are quantum-resistant, with the list of the 28 chains where holders can use post-quantum signatures on mainnet (each with its signature, start date and primary source); which blockchains use or propose ML-DSA, grouped by where ML-DSA itself stands on each (live on mainnet, on a testnet only, proposed or verification only; chains whose mainnet signs with another scheme say which, and chains whose mainnet Dilithium-family signatures are not shown to be FIPS 204 ML-DSA are listed apart, each with the reason: a new `conformance` note on a signature set in data/chains.json), with parameter sets; and what a quantum computer threatens for holders (coins with exposed public keys, NIST's dates, what a holder can do today). Each opens with one dated sentence, says when it was checked, and carries FAQ and list structured data. The home answer, the questions page and the chain pages link them.
- Bitcoin, Ethereum and Solana: the answer card opens with a dated line in the words people search ("Is Bitcoin quantum-resistant?", "Ethereum post-quantum roadmap", "Solana quantum resistance"); the Ethereum and Solana pages carry those words in their titles.
- Milestones: the caption under the chart follows the range chosen (by year, by month, by week). Updates: the stage-change table in the page's own HTML lists every change of the last 90 days, including one rated after the data date. On a phone, a chart opened from its share address lands with its heading clear of the header. The share panel's image frame has its 1200:630 shape from the first frame and shows "Loading the image…" until a ready image arrives, and starts loading it when the pointer or focus reaches the Share button.

## 0.7.26 — December 21, 2026

- One count per claim on the home page: 28 of the 97 chains offer post-quantum signatures on mainnet (16 by default, 12 opt-in); of the 70 major chains that need upgrading, 7 do. Each home chart shares an address of its own whose preview image gives that chart's numbers.
- Facts first: Solana's next step follows SIMD-0759's merge as an Idea (17 Dec) and the Solana Foundation's February 2027 target; Ethereum Classic's share line is at stage 2; NIST's "disallowed after 2035" is quoted as written; the milestones share names the three chains tied at 8.5 years. Source links carry the page's real title.
- No GitHub account needed: every "suggest" and "correct" entry offers email too; Chinese pages open Chinese forms; every form promises a reply within 2 days.
- Phone: larger tap areas, stage names under the chain page's bar, signature-size dots that no longer cover each other, a chain picker one tap from an empty image maker. Back no longer raises a false "Part of this page did not work" bar.
- Charts and share images: readable axes and labels on attention and milestones, stage names that no longer touch, distinct pictures for the method, data and compare cards. /chains/ opens the chain list.

## 0.7.25 — December 21, 2026

- One look and one behaviour for every control. On a desktop, every list, search box and "On this page" menu opens the site's own menu (keys, search, groups) instead of the browser's grey one; a phone keeps its own picker. Every expand/collapse is one component with one chevron. One title size, one back link and one date line on every page; the 404 page has the site's header and footer.
- Signature chart: a dot's details open beside the dot on a desktop and as a sheet from the bottom on a phone; overlapping dots are pulled apart within their own value. Milestones marks where its axis changes from years to months; the attention readout sits above the plot.
- Home filters: no "+N" counts and no empty options; "More filters" opens over the table instead of pushing it down; options that only repeated Stage or Category are gone (old links still open the same chains); "Other / L2" names what that option holds. Back after a filter no longer shows a half-counted title.
- Wording checked by native readers of both languages: share texts say exactly what the page says (Ethereum's parameter sets in proposals, Bitcoin's proposal, Raqcoin), one name for each stage and term.
- Sharing: the designer pages are in the sitemap; the home image and preview text give the same figure; share images use the page's stage names; page titles drop the site-name tail so they fit a search result.

## 0.7.24 — December 20, 2026

- Internet Computer: a new timeline row for 14 Dec 2026. NNS proposal 145697 moved subnet io67a to a replica whose node-to-node TLS prefers the hybrid X25519MLKEM768 (ML-KEM) key exchange. Node certificates stay Ed25519; key exchange is not a signature, so the stage stays 1.
- The home answer opens with the same figure as the top of the page (7 of the 70 major chains) and gives the count over all chains second. A chain's "Is it quantum safe?" answer is one line of fact and one line saying the page is a record, not a security rating.
- Fewer words across the home page, chain pages, the attention, designers, milestones and method pages; no number, date, source or disclaimer was removed.
- Design: the attention chart is drawn whole and fades in; small text is at least 12px; on a wide screen the latest updates sit beside the opening question; the table gives a signature name two lines instead of cutting it; a phone card shows availability as a small tag and its last update on up to two lines; the phone menu is one column filling the screen; a chain page's line under its name is one quiet line; a correction notice sits inside the answer it corrects.

## 0.7.23 — December 20, 2026

- Share panels show each platform as a round logo mark (X, Telegram, Reddit, LinkedIn), with copy link, save image and change style as round marks beside them; on a phone the system share sheet comes first. The note about X's composer is gone from the panel.
- The signature-size chart on the designers page has one segmented switch (mainnet / all), a line saying what the number in a dot means, and more height on a phone; its layout on chain pages was tidied.
- Designers: the share text counts the 60 signature submissions the page counts (it said 63), and the page and the share text count the 359 people who signed those 60 (it said 363, including people listed only on two KEMs that carry a signature and on a later merger).
- A chain's section shares (signatures, progress) carry the chain's own checked date, as its page head does, instead of the site's data date.
- Chains pending listing get a description that says they are pending and not rated; it used to read like a rated chain's.
- Solana: the SIMD-0759 milestone reads the same in English and Chinese: merged as Idea, with no feature gate (the Chinese text had dropped that).
- About: the profile links wrap without a stray separator.

## 0.7.22 — December 19, 2026

- Impossible Cloud Network Token (ICNT) and Predict.fun (PREDICT) are left out of the chain list: each is an application token, not the gas or staking coin of a network of its own.
- X attention counts run through 2026-12-18.
- Recorded official posts on X from 18–19 December for Bittensor, Aptos, Solana (Anza), Tezos (Nomadic Labs), Internet Computer and Sei. No stage changed.
- The home page title and description now state how many listed chains let holders use post-quantum signatures on mainnet. The answer block links to the signature-size chart on the designers page. llms.txt and zh/llms.txt name that chart.
- Quantum Bitcoin (QBX): pending listing at stage 1. Node code is public; there is no mainnet. The research network is three hosted peers on one host, run by one operator, with public read-only access. Separate from Bitcoin and Q-BitX. Verification line `pqb-verify-111` is on the official repository.
- Nimiq (NIM): listed at stage 1. Mainnet has produced blocks since 14 April 2018, with public block data and public node code. A 9 June 2026 analysis and a Quantum Resistance roadmap target 2029; no post-quantum scheme is on mainnet or testnet. Accounts, micro blocks, macro blocks and peer connections still use classical cryptography.
- Aere Network: the Keep in mind box no longer says that part of every consensus message still uses secp256k1; node-to-node transport remains classical. What to watch next no longer lists AIP-22 stage E. Stage stays 4.

## 0.7.21 — December 19, 2026

- BNB Chain: the Chinese page repeated the Hooke date and precompile addresses; the wording is tightened, and the holder text now names ML-DSA-65 and bsc v1.8.3. Stage stays 2.
- Kaspa: rusty-kaspa #1199 merged into the `pq` branch on 2026-12-17. master and mainnet are unchanged, no KIP is merged, and no public testnet 14 was confirmed, so the stage stays 1.
- Bitcoin: the signature table lists BIP 363 (SHRINCS) as a proposal. The empty-table note is for chains with claims only and no verifiable scheme.
- Solana: SIMD-0759 merged on 2026-12-17 with status Idea. Stage stays 1.
- Cardano: CIP pull request #1346 was marked ready for review on 2026-12-17 and is still unmerged.
- Verona: v34.0.1 is a rebuild of v34.0.0. v35.0.1 and proposal 70 add ML-DSA-65 login verification for JWK audiences; mainnet still runs v34, and the stage stays 4.
- XRP Ledger: the stage sentence names XRPLF/xrpld (formerly rippled) and the two unmerged draft pull requests for Dilithium and UOV. Stage stays 1. Check date stays 2026-12-18.
- Scenario sampling (P109): each release picks one chain for every `(category × stage × role × standard_status)` combination and checks the signature table, summary, availability, agility, filters and EN/ZH parity.
- Browser tests (P105): pull-request CI samples one page of each type for the long share walks; the daily live check walks every sitemap page (`FULL_SHARE=1`).
- The network-status filter "Not checked in the last 36 hours" now has share words, so that view page can be shared when a check is stale.

## 0.7.20 — December 18, 2026

**In short**

- Listing is now three tests: the mainnet produces blocks with public block data, the node code is public, and mainnet has run 90 days in a row. An outside proof, a statement of who is responsible and an audit are no longer requirements; when missing they show as a note on the chain. Eight chains join the main table (Raqcoin, Qbit, Discrete, Dilithion, AERE, Quantaureum, Neptune Privacy, Q-BitX): 96 listed. The rest are "Pending listing" (was "Under watch"), each with what it lacks and the date it can be listed.
- Nothing is removed automatically: a listed chain leaves only by a person's decision recorded in `data/removed.json`, for no new block in 30 days confirmed on two daily checks, a shutdown announcement, or fraud.
- Every chain page can carry a table "Signature algorithms", one row per configuration the chain accepts; Raqcoin has it first.
- One standard-status vocabulary on every page and export, the NIST track of each scheme; the filters follow NIST's families.

**Details**
- One standard-status vocabulary on every page and export, the NIST track of each scheme: `std` NIST standard (FIPS 204/205), `sel` NIST-selected with the standard in development (FIPS 206), `hash` NIST stateful hash-based standard (SP 800-208), `round3` round 3 candidate of the additional signatures, `dropped` not selected by NIST, `var` variant or non-standard parameters, `custom` own design, `none`.
- Renamed: the status "Not a NIST or IETF standard" (`nonstd`, CSV `published_not_standard`) is gone. Rainbow is now `dropped` (CSV `nist_not_selected`); a published scheme with non-standard parameters, such as Raqcoin's UOV, is `var` (CSV `variant_not_reviewed`, unchanged). New CSV values: `nist_round3_candidate`, `nist_not_selected`. Chain JSON `schemes` carries the same keys. SPHINCS+ before FIPS 205 and WOTS+ on its own are `var`, not `sel` or `hash`.
- Listing: `scripts/listing.py` decides (`BLOCKING = code, mainnet_90d`); the old status words "Under watch" and "Watchlist" are retired. `data/listed-baseline.json` is the previous release's listed set; a test fails if a chain leaves it without an entry in `data/removed.json`.
- Share lines added for AERE and Q-BitX. Raqcoin always shows among the native chains cut to logos with "+N" (QRL stays).
- The home page size limit is 3,910 bytes per listed chain plus 2,343 per pending-listing row (the 0.7.17 limit of 3,600 x 109 split by row kind).
- The home filter row "Algorithm" is "Signature family" in NIST's families; "Network type" is gone (Category says it).
- Availability has six words, one per chain: Mainnet default, Mainnet (opt-in), Contract wallets only, Validators only, Testnet only, None yet; the empty dash is gone from tables.
- Signature tables and corrected scheme texts for 14 more chains (Cellframe, Dogecoin, QuantumCoin, Quantaureum, Q-BitX, Qbit, Pearl, Zcash, Algorand, Genoryn, Abelian, Neptune Cash, Neptune Privacy, parano1d): older-round parameters named as such, Dogecoin's mainnet commitments described as unverified by consensus, hash-preimage and proof constructions marked "Not a signature scheme". No stage changed.
- Crypto-agility on every chain: Supported, Requires a protocol upgrade or Not stated (NIST CSWP 39upd1's definition), with the mechanism as a short sourced note on the chain page and one filter row.

## 0.7.19 — December 18, 2026

**In short**
- BNB Chain: bsc v1.8.3 ships ML-DSA-65 and SLH-DSA signature-verification precompiles. The Hooke upgrade turns them on for the Chapel testnet on 21 Dec 2026; mainnet is not scheduled. They let contracts verify these signatures and do not change how accounts sign, so the stage stays 2.
- Aere Network: from block 31,992,200 no consensus message carries an ECDSA signature (the project's statement; these messages are not stored on chain), and a wallet whose accounts hold only an ML-DSA key opened on mainnet. Stage stays 4; still under watch, now only for a proof from outside the project.
- XRP Ledger: two draft pull requests add Dilithium and UOV signatures behind new amendments; the repository is now XRPLF/xrpld. Stage stays 1.
- Bitcoin: the holder answer is in plain words; a search with one hit says "1 result".

## 0.7.18 — December 18, 2026

**In short**
- Ethereum: EIP-8483, a post-quantum key registration for validators and builders, is listed as Scheduled for Inclusion in the Hegotá upgrade. Both documents are drafts and no activation date is set, so the stage stays 2.
- Pressing a number in the home page's first sentence now goes to the table it filters.
- A chain that could not be checked is read once more ten minutes later. Bitcoin's page had said for a day that its network could not be checked, because of one slow block.
- Found by new tests and fixed: pages that broke with very large text, a chain search that stayed empty after a dropped connection, an attention chart that could not be saved inside X, Telegram, WeChat or Instagram, and a countdown that followed the reader's time zone.

**Details**
- Mercatura: release v1.0.4 (12 Dec 2026), wallets export and import post-quantum seeds and keys.
- `sitemap.xml` holds the 262 main pages; the designers pages are in `sitemap-designers.xml`. Search descriptions are 110 to 160 characters in English and 50 to 90 in Chinese.
- New browser tests: every kind of button answers on screen, every in-page link moves the page, a new release under an open page, other time zones, large text, a dropped connection, in-app browsers.

## 0.7.17 — December 17, 2026

**In short**
- A listing bar. Outside the market-cap top 200, a project is counted only when it meets five public conditions: public code that matches the running network, a mainnet that has run 90 days in a row, one proof from outside the project that anyone can check, a submitter who speaks for the project, and a plain statement of who is responsible and whether there was a presale or team coins. The rules are on the new page /listing/ and in `docs/methodology.md`.
- 21 projects that do not meet them yet move to a **watchlist**: they keep their page, stage and sources, and say what is still missing, but they are no longer counted in the table, the charts, the maps or any total. The chain count goes from 108 to 88 with Aztec added.
- Aztec enters at stage 2: AZIP-8, a core proposal to keep public keys as hashes against harvest-now attacks, is merged as Accepted. Its account signatures are still Schnorr or ECDSA, with no post-quantum option.
- The default list order has three groups: chains you can already use, then chains with something running on a test network or a proposal, then the rest, each by market cap. The group headings say so.
- Search and share text: a chain page's title and description now open with the answer and the stage with its check date. A share text opens with "Holding BTC?", says in one plain line what it means for you, and ends with what the link shows (`data/share-lines.json`, one line for each of 40 chains).
- The image maker's "native chains" picture fills the image when only a few chains are listed.
- Correction: TON's TEP-911 was called a draft. Its status has read Active since 16 Dec 2026 (accepted by the reviewers), ten minutes after the merge. Text, source and changes entries now say so; the stage stays 2 (no recovery protocol is defined, transfers still use Ed25519).
- Correction: NEAR's NEP-645 row said Draft; its status has read Final since 7 Dec 2026 (it was a Draft when merged). Checked against their sources today with no difference: BIP-360 and BIP-361 (Draft), EIP-8051, EIP-8052 and EIP-8558 (Draft), BEP-736 (Draft), CIP-166 (Draft), NEP-655 (Draft), SIP-5 (Draft), ZIP 273, 274 and 280 (Draft).
- Tests follow the product rules: counts everywhere are of listed chains only; the page-size limit is 3,600 bytes per drawn chain (listed plus watchlist).

## 0.7.16 — December 17, 2026

**In short**
- No data change: no stage, rating rule or sourced fact moved.
- The attention chart zooms. A strip under the chart holds the whole history since 2018: drag its ends to zoom in, its middle to move. Four presets: 3 months, 1 year (the default), 5 years and All. Zoomed to under about five months the chart shows single days. The window stays in the address, so Back, the other language and a shared link or image keep it. The week and month buttons are gone (the chart picks the interval that fits the window), the scale (linear or log) is in a small menu, and Reset appears only when the window is not the default. An older link with `range=2y` still opens two years.
- Every chart popup now answers the same questions: how much, up or down against the period before, whether it is unusual (said only when it is the most since an earlier period, or at least twice the average of the year before), how it splits, and what happened, with its source. The same card is on the attention chart, the page-views chart and the milestone charts. A point with nothing to say has no popup. The page-views chart now answers hover, touch and the arrow keys.
- A little motion, once per visit and never with reduced motion: the chart line draws in, the key numbers count up, the newest point pulses softly. Back or a new filter shows the final state at once. The four tiles on the attention page share one size.
- Lists feel livelier: clicking a chain moves its logo and name into the chain page's heading (browsers that support it); filters and sorting on the home table glide the rows that stay and roll the count; on Updates each stage change reads "0 → 1 Name" and shows a six-step bar that moves once from the old stage to the new.
- Share links to X and Telegram are the plain page address (or the address of the chart window or filter shown). X shows no preview the first time it sees an address, so the old `?via=` marker made every page a second, never-seen address. The note under the X button now says to close the box and press X again. Old links with `?via=` still work.
- The light theme was checked page by page. Text that was too faint is darker (chart month labels, stage number chips, the address on chain cards, the "@balance0014" signature under each chart, now at least 4.5:1 and still never removed); cards and borders stand out more; the attention chart's three layers have softer colours on the light page, still apart by lightness. The dark page looks as before, apart from the small number chip on stage badges, which is now a thin ring in both themes.
- The flame beside "Attention" is now a filled red-orange and yellow flame in both themes that sways gently; it still lights only when the last 7 days are at least twice the 52-week average, and it holds still when your device asks for reduced motion.
- A new test reads every visible text on 17 pages in both themes, on desktop and phone, and fails under 4.5:1 (3:1 for large text); another checks that the theme you chose survives Back, the other language and a reload without a flash of the other one.
- The image maker's attention chart offers 3 months and 1 year too.
- Checks: a block explorer page that times out or refuses the check machines (401, 403, 429, 5xx) is a warning, not a failed run; a 404, a 410 or a host that does not exist still fails. The daily patrol lists such a page only after a second day in a row.

## 0.7.15 — December 17, 2026

**In short**
- Data release: Zcash moves from stage 3 to 4, TON from 1 to 2, and ADI Chain is added at stage 0.
- Zcash: NU8 activated at mainnet block 3,685,000 (03:33 UTC). Holders can move ZEC to transparent outputs that only a Bonsai signature can spend, and block 3,685,005 already has such a spend. ZIPs 273 and 274 are still Draft, Bonsai is a variant of SLH-DSA rather than FIPS 205 itself, and the shielded pools are not covered.
- TON: TEP-911, which lets a wallet record hashes of post-quantum backup keys, was merged as a draft. Transfers are still signed with Ed25519.
- ADI Chain enters under the top-200 rule: a layer 2 of its own with fees paid in ADI.
- The "For holders" text of Aptos, Zcash and TON matches their stage again. `data/holders.json` records the stage each text was written for, and `validate.py` fails when the chain has moved on.
- Zcash block data now comes from api.zecblock.com, because the previous source stopped at the block before NU8. The target block time reads 25 seconds (ZIP 218).
- The banned-word check skips script hashes, and the Chinese language check knows repository names.

## 0.7.14 — December 16, 2026

**In short**
- Redesign pass, no data change: no stage, rating rule or sourced fact moved. Repeats, dead weight and inconsistent controls came out so a first-time visitor finds things faster.
- Home: the answer is one sentence with three linked numbers (69 major chains, 6 with post-quantum signatures on mainnet, 24 native) and one "?" for the definitions; one card for native chains instead of two; the chains table has its count beside its heading; "Check a coin" appears in the header only once the page's own search has scrolled away.
- One name per page: "Updates" for the list that was "Latest milestones" (menu, heading, title); the version archive pages are noindex, out of the sitemap, reachable from /verify/; the 404 page has one way to each place.
- Text cuts: eyebrows, duplicate lines and per-row "Not counted as progress" tags are gone (grey rows say it once, in the column's definition); the disclaimer is stated once, in the footer.
- Feel: hover styles only where a device hovers, every press answers, links outside running text have a 44 px hit area on a phone, the chain page's contents bar slides away on scroll down, terms in tables are not tab stops.
- Time: stage changes show the day the event happened, with the rating day second; a planned mainnet event is tagged "Planned", not "Mainnet"; the home sparkline ends on the day of its figure.
- Share images: the home card counts the same 69 major chains as the page; the attention card gives the fall on the 7 days before and never rounds 4.5 up to 5; the /view/ card says "grouped by what holders can do", not "sorted by progress".
- The attention page offers one download, the daily CSV; the weekly file and the JSON files sit with the embed code. The block explorer links of Zcash, Bitcoin Cash and Litecoin point to explorers that open (blockchair.com now refuses visitors).
- Images drawn in the browser wait for the web fonts at most 3 seconds, then draw in the system font; the box says "Drawing…" meanwhile, and says what to do if the drawing fails.
- Data and use: `data/chains/index.json` gains `major` (the count equals the home number; checked on every build), `coverage` and `post_quantum_mainnet_since`; `group` is documented as legacy. llms.txt opens with a literal command for one chain's stage. Where a stage 4 or 5 chain has no date in its primary sources the table says "Date not found".

## 0.7.13 — December 16, 2026

**In short**
- One "Share" button wherever there were two. It opens one panel in place: the image that goes out, then X, Telegram, Reddit and LinkedIn, then Copy link, Save image and Change style. The ready-made text and the citation sit below. On phones the panel is a bottom sheet with 44 px buttons and the system share sheet.
- The filtered chain list shares the filter that is on: the image, the text and the link (`/view/<filter>/`) all match it.
- The attention chart has its own Share button. The image shows the chart for the range and interval selected, in the page's language, and the link reopens the page at the same range and interval. "Attention chart" is a new style in the image maker.
- X links now use `https://x.com/intent/post` with the address once, in its own `url` value. The panel says that X may not show the image until you post.
- A designer who has several schemes tied at the furthest round is now described the same way on the page, in the search results and in the image maker, naming every tied scheme. No stage changes from the share work.
- Data: later events of proposals we already list now have their own dated rows (Bitcoin and other chains; stages unchanged), and eight edits to listed proposals carry their reason. The record is data/changes/2026-12-16-e.json.

## 0.7.12 — December 16, 2026

**In short**
- No stage changes. Nine chains were rechecked against first-hand sources after X posts claimed news their entries lacked: Cardano, Bittensor, Monero, Tezos, Ethereum, Ethereum Classic, BNB Chain, Canton and QoreChain.
- Added: Cardano's open CIP pull requests #1346 and #1371; Bittensor's same-address key binding (PR #3397), read from mainnet: the call is in runtime v507 and no account had used it at block 9,735,000; Monero's issue #170 and the 9 Dec 2026 straw poll (384-bit classical curves, no decision); Tezos' stateful-accounts post and the full title of draft !228; Ethereum's EIP-8558 (merged as Draft on 15 Dec 2026) and the hegota-devnet-0 configuration; Ethereum Classic's Classix pathway and the three Draft ECIPs in pull request #592; BNB Chain's wallet demo, testnet target and open pull requests #743 and #3927; Canton's Silence Laboratories demonstration.
- Claims we could not confirm from a first-hand source are listed as unverified: Input Output's roadmap items, Bittensor's 17 Dec 2026 block-key switch, and QoreChain's quantum vault test.
- Five more chains were rechecked for the December review: Cellframe, qtcchain, Bitway, VeChain and Verona. No stage changes. Verona's SDK note now reflects the v34 upgrade applied on mainnet on 1 Dec 2026 (ML-DSA-65 account keys still accepted, still opt-in) and records four open xion pull requests for validator ML-DSA-65 keys, a verify query, a classical-signature switch and smart-account authenticators; qtcchain's block interval is now 452 s; VeChain's live documentation site (196 pages) was read, with no post-quantum text; Bitway's chain is still unconfirmed, with its only answering node at block 7,082,778 (16 Aug 2026). Cellframe's wallet default (Dilithium) and its block production were rechecked and unchanged.
- The record of the changes is data/changes/2026-12-16-d.json.

## 0.7.11 — December 16, 2026

**In short**
- The Blockchain Association's joint letter of 9 Dec 2026, in which 83 organizations pledge to support open research, build on NIST's post-quantum standards as applicable and publish post-quantum roadmaps, is recorded for the 15 chains whose own foundation, core developer or main company signed it: Aptos, Avalanche, Filecoin, Hedera, Injective, NEAR, Sei, Stacks, Starknet, Stellar, Sui, Theta, X Layer, XRP Ledger and Zcash. Each row says who signed and what they pledged, and is not counted as progress: a pledge to publish a roadmap is not a roadmap, so no stage changes.
- Theta and Injective said that nothing public exists; both texts now also say that a pledge was signed and still no roadmap, proposal or code is public.
- No stage changes. Facts added from first-hand sources: Hedera (official roadmap of 10 Dec 2026 with ML-DSA-87 account keys on testnet in Q1 2027; three draft HIP pull requests, none merged), Stacks (roadmap of 4 Dec 2026 and draft SIP pull request #287; the mainnet demo is a contract, not a protocol feature), Flare (official plan of 14 Dec 2026, no testnet named), Stellar (stage 2 moved up to Q1 2027), Solana (Foundation update of 14 Dec 2026), Algorand (roadmap and go-algorand v5.1.2, ML-DSA groundwork not enabled), QoreChain (source of v3.2.10, which mainnet has run since 9 Dec 2026).
- Mantle stays at 0: its X account said on 15 Dec 2026 that it is working on post-quantum protection, and no roadmap document, proposal or code was found on its own site, docs or repositories. The old text that said there was no statement and that Ethereum's work is not a Mantle plan is removed.
- Theta, Hedera, Mantle, Flare, Stacks, Stellar, Solana, Algorand, Sui, QoreChain and QuantumCoin were rechecked on 16 Dec 2026 and carry that review date.
- The official timeline adds the joint statement of ONCD, NSA and CISA of 2 Dec 2026 (page of CISA), with its original wording.

**Details**
- The change list of this release is data/changes/2026-12-16-c.json.
- Data version 0.7.11; the archive of 0.7.11 is added.

## 0.7.10 — December 16, 2026

**In short**
- Provenance moves from 0 to 1: its migration plan of 9 Dec 2026 (ML-DSA-65, from Q1 2027, timelines called targets) is a roadmap on its own channel; no code or release exists yet.
- Beldex stays at 0: its article of 7 Dec 2026 says it is exploring SLH-DSA, which is not a roadmap. The text no longer says nothing was found.
- No other stage changes. New first-hand facts on the timelines: TRON (post-quantum signature code merged on an unreleased branch, Nile build of 7 Dec), Monero (open design discussions), Bitcoin Cash (CHIP-2026-06 now proposes only an SLH-DSA hybrid), NEAR (hybrid staking-key hash behind a nightly flag), Polkadot (RFC #165 retitled, SLH-DSA first), Kaspa (open SLH-DSA opcode pull request), XDC (a third-party contract wallet on its testnet), Dash (official plan, never-active deployment merged), IOTA (official 2027 post), Quantus (open SLH-DSA pull request), Soqucoin (planned activation at block 131,000), Splendor Quantum (fork-gated second key) and QANplatform (ML-DSA-87 announced).
- KVANTA5: its block feed could not be checked and stays "Check unavailable", not stopped; the text no longer says it is producing blocks. Cellframe's block check reads the node at its new path.
- Decred's stage sentence now cites the dcrd 2.0.0 release notes for the mixing key exchange. Two Chinese sentences (Litecoin, X Layer) now say what the sources say in Chinese.
- 33 chains re-read on 16 Dec 2026 with their texts unchanged get a new review date.
- Back works the same on every page: however many filters, sorts or dates you choose, one press returns the page to how it was when you arrived and the next one leaves. Menus and sheets on a phone close on Back.
- Pages show their text even when fonts, styles or scripts are slow. If the host doesn't answer, you see the last copy your browser saved, with its time, or a short page with a "Try again" button.
- The share text of the mainnet timeline chart counts all 36 chains, not only the 35 with a known date. Downloadable charts are always drawn in the site's own fonts.

**Details**
- The change list of this release is data/changes/2026-12-16-b.json.
- Data version 0.7.10; the archive of 0.7.10 is added.

## 0.7.9 — December 16, 2026

**In short**
- Stage changes, each from a primary source: Zcash 2 → 3 (a testnet we read ourselves runs NU8, which carries the Draft post-quantum transparent payments of ZIPs 273 and 274; mainnet activation is planned, not live), Aptos 2 → 3 (feature 107 is on in the testnet and off on mainnet), Akash 0 → 2 (AEP-97 merged as Draft), Monad 1 → 2 (MIP-24 and MIP-27 merged; they are verification precompiles for contracts, not a way for holders to sign transfers).
- Nine chains move from 0 to 1: X Layer, Filecoin (outside correction #67), Avalanche, TON, Kaia, Hyperliquid, Conflux, Ethereum Classic and THORChain, each with the first-hand source on its timeline. The two ratings that rest on a role, Ethereum Classic (ECIP editor) and THORChain (521 merged thornode merge requests), name the evidence.
- Rule 4 is clarified in the method (version 1.1): a roadmap or plan that the core developers, the foundation or a main client team publish on their own official channel is enough for stage 1 and never for more; "we are evaluating" is not a roadmap; a project's own statements never establish stages 3 to 5. The stage 1 definition, the evidence table and the method page now agree.
- Litecoin and Ozone Chain move from 1 to 0 under the clarified rule 4 (rated again by method 1.1): a maintainer saying the team is "looking into it" is not a roadmap, and a claim on a project's own site with no code, algorithm or plan is not research. Internet Computer stays at 1 (an adopted governance motion). Injective stays at 0; its text now cites its X account's post of 4 Dec 2026 (a transition is being engineered) and says no roadmap document, proposal or code was found.
- Bitcoin, Canton, Cronos, Cardano, Celestia, Tezos, Polygon, BNB Chain and Ethereum keep their stages and get the new first-hand facts on their timelines.

**Details**
- Pull request status (issue 32): Ethereum Classic #592 reads ready for review; Cardano #1300 and #1320 and Cronos #2263 read merged.
- Release date check (issue 17): qtcchain v0.1.0 is dated by the genesis time its notes give (30 Sep 2026), not the release date (3 Oct 2026), and is listed in `EVENT_DATED` with the reason.
- Mercatura: the repository moved to Mercatura-Official/Mercatura-Core with the same pinned commit and tags; every link was replaced and opened. The testnet milestone now cites the tagged commit, because the new repository has the tag but no GitHub Release.
- Canton: the text no longer says ML-DSA-65 is behind an experimental flag; release 3.7.7 says it is not experimental. December activations are scheduled and not confirmed by us.
- The IOTA documentation link in the account abstraction check now points to the page's pinned commit (the old path was moved). The home page data no longer carries each chain's newest-row link and type, and shows one row per chain in its latest-progress strip.
- Data version 0.7.9; the archive of 0.7.9 is added. The change list of this release is data/changes/2026-12-16.json.

## 0.7.8 — December 10, 2026

**In short**
- Back undoes one click at a time, on every page. A filter, a sort, "Clear all", "Show all", a chart's link to the table, a type, a chain or a month on /x/, a range or "weeks or months" on /milestones/ and /attention/, a country or kind on /official/, "Show more" on a chain page and a chain added to or removed from a comparison each leave one step in the browser's history; Back returns to the view before and to the place on the page where the click was made. A search is one step however many letters are typed.
- Links to a section of the same page work with Back on iPhone too: Back returns to where the link was tapped and closes what it opened.
- The home charts always count every chain; filters and the search box change the table only.
- Each home chart answers one question in its title, worked out from the data: how many major chains can already use post-quantum signatures on mainnet, since when chains have used them, and which family of algorithms most chains use. Each number appears once: no legend repeating the bars, no list repeating the counts.
- A stage row or a year bar lists its chains in place; the link to the same chains in the table says so ("See these 6 in the table").
- The watermark sits beside the plot, clear of every word and number.
- The signature page is "Signature standards and designers" in the menu; its name lookup is the first thing under the title.
- The home page says what its numbers count: major chains are the CoinGecko top 200, and the table's 107 are 70 major, 24 native, 9 smaller and 4 not yet on mainnet. The "6" in the answer lists the six chains in place.
- No control stays silent: a filter that is on shows "×", a greyed option says why when pressed, and an empty search says what to type.
- On phones: the comparison page's box and its empty state, a chain page's info line and the header are laid out cleanly.
- Switching language keeps the view: the chains being compared, the image maker's choices, a looked-up designer, a correction's chain, and every filter, range or month in the address go along to the same page in the other language.
- Quantum attention names the last day in the data ("the 7 days to 8 Dec 2026") instead of "last 7 days", on the page, in the citation and on the share images. The multiple now compares those 7 days with the 52 complete weeks that end before they begin, so the two never overlap; it reads 14.1 times rather than 11.7. The method note says how the counts were gathered: X's full-archive counts up to 27 Nov 2026, X's recent counts from 28 Nov, the same query, reposts left out and replies counted.

**Details**
- Every address change on the site, and whether it leaves a step: see the 0.7.8 pull request.
- Browser tests in Chromium, WebKit and Firefox: Back after a filter, a sort, a chart link, every other view control and an in-page link; the number on each filter button equals the rows its press shows; the charts unchanged by a filter or a search; the stage chart's answer and its rows opening in place; the designers page two taps from the home page; the home page's first screen; the controls that used to stay silent; the phone layouts above.

## 0.7.5 — December 10, 2026

**In short**
- Every page has its own link preview in English and in Chinese: a one-line finding, a key number, a question the page answers and the page's address. The previews are drawn at each deploy, so X and Telegram show the current data.
- /make/ draws a share image in six styles: one chain, one number, a stage change, a comparison of two to four chains, the government timeline, and an overview grouped by stage, signature family, use today, or native and upgrading. X gets a 16:9 landscape image, Telegram a square; no text is smaller than 2% of the image's width. Each image prints its source, date and address; a creator's handle can go on it as "made by".
- The ready text for X and Telegram stays within 240 characters in English and 120 in Chinese (the link not counted), links to the page in the same language, and has no hashtags.
- A stage change or new milestone of the last 7 days comes with ready images for X and Telegram, on /changes/ and on the chain's page.
- Every chain page has a section for the project team: the stage badge with its HTML and Markdown code, and a link to the chain's latest card. The badge and the card name the stage only.
- Each single filter and each pair of the 20 largest chains has a page of its own (/view/…, /compare/<a>-vs-<b>/), kept out of search engines. "Report an error" on a chain page opens the correction form with the chain and the page filled in.

**Details**
- The government timeline (NIST IR 8547 and the other official plans) is stated as a fact about government systems, never as a deadline for a chain: the comparison table no longer has a deadline row, and the chain image shows it only as a labelled line.
- Shares are counted with the site's cookieless analytics only: a visit from a link marked ?via=x or ?via=tg, and each image made, counts once as a view of /_/from/x/, /_/from/tg/ or /_/made/.
- Checks: every link-preview and ready image must exist after the deploy draws it; browser tests check each style's size and smallest text, the ready text's length and punctuation, the ready images and the project-team section.

## 0.7.4 — December 9, 2026

**In short**
- Three stage changes, each from a primary source: Sui 3 → 4 (mainnet protocol 145 turns on ML-DSA-65 account signatures), Pearl 1 → 4 (the node enforces XMSS signatures and a P2MR XMSS spend is confirmed on mainnet), Cardano 1 → 2 (CIP-0206 merged into the CIPs repository as Proposed).
- The daily patrol publishes blocks, releases, commits and market-cap ranks straight to the site; network status says when it was checked. Each chain page shows its next re-check.
- New page /questions/: the questions holders ask most, each answered in short lines with a link to the full rule; the glossary moved there.
- The signature page leads with NIST's standards and their status as NIST states it: FIPS 204 (ML-DSA) and FIPS 205 (SLH-DSA) final since 13 Aug 2024, SP 800-208 (LMS/HSS, XMSS/XMSS^MT) final since 29 Oct 2020, FIPS 206 (Falcon) in development with no draft published. The chains using each come from the data; the designers sit in a fold.
- The method page reads as one line per section, with the detail folded.
- The attention page switches between weeks and months and adds monthly Wikipedia page views of the article on post-quantum cryptography.
- Sources with a copy on the Internet Archive's Wayback Machine show "Archived" (the snapshot date on hover). Milestones that do not count are tagged "Not counted as progress" everywhere.
- The home charts follow the table's filters; the milestones page zooms in on this year.

**Details**
- Cardano: four lines still read as stage 1 after the change; they now follow the sources, and validate fails when a "would mean stage N" line or an edge-case heading names a stage the chain has passed.
- Method page: the update cadence says a daily patrol (it said weekly).
- Raqcoin: the X block adds the 7-day community post count (127, 25 Nov to 2 Dec 2026), counted only.
- Bitcoin: "Design for a Bitcoin cryptography upgrade" (7 Dec 2026) is on the timeline.
- Search: one matcher for every search box; Enter opens only a clear match; Chinese names match.
- Phones and desktops show the same content in the same order.
- Checks: a repeated phrase made only of a date no longer counts in the density check; the chain cards have their own fingerprint (name, ticker, stage, check date, logo), so the daily patrol never takes a chain page's card away; the share image re-renders when the data date moves; every page's link preview image must exist; every unit test runs in CI; browser tests run one job per engine (Chromium, WebKit, Firefox).
- Data files: `data/attention/wiki_monthly.json` and `data/source-archive.json` are new and published.
- Pages request the site script after their first paint (everything is already in the HTML), so they show sooner on a slow phone connection; text typed before the script arrives is kept.
- /designers/: FIPS 204, 205 and 206 in one row; SP 800-208 below at full width.
- Phone home: each card's number sits beside its sentence; the table count says how many rows are shown ("106 chains · showing 20").
- /questions/ and the glossary state facts only (who can use post-quantum signatures today, what a STARK relies on); search for an exact name or ticker no longer lists chains matched only by algorithm or label.
- The daily patrol runs every offline check a pull request runs (`scripts/main_checks.sh`) before it publishes; if one fails, nothing reaches main and an issue says why. A unit test keeps the script and the pull-request workflow in step.

## 0.7.3 — December 3, 2026

**In short**
- Share menus hold the link, the citation, the data and the embed code; the share card preview and image downloads are gone. Links pasted into X still show the chain's card.
- Warning labels such as "old parameters broken" appear only in the table and on chain pages, never on overview cards, lists or share cards. The home page's native-chain card shows its eight chains two per row again.
- The home page's two charts each take a full row, and the by-year chart is now one bar per year with the running total, its chains listed under the chart by year.
- Timelines list each chain's key events only, oldest first, each dated by the day it happened: network launches, upgrades and forks, signature parameter changes, official proposals and first post-quantum releases or tools. Our own checks, third-party research and wallets, comments and "not on mainnet" lines are no longer timeline entries; their sources stay in the evidence. "Latest progress" is always the newest timeline entry.
- Raqcoin's timeline has three entries: the 2018 genesis, the fork at block 267,120 on 1 Feb 2023, which followed the 2022 classical attack on the original Rainbow(16,32,32,32) parameters, and the community client v0.1.0 of 7 Jan 2026. Its note says once that keys made before the fork are still accepted.
- Stage 4 chains record the official wallet or tool that creates post-quantum keys, with its source, where one exists: NEAR (near-cli-rs), Bittensor (btcli), Algorand (algokey pq), Nexus (profiles/update) and Q-BitX (qbitx-cli).
- Each chain page's "Why stage N" answer is one plain sentence of at most 30 words. Code paths, class hashes, parameter names and block readings move to the chain's signing details and sources; no stage changed. Abelian's note now says what "Dual PoW" means.
- The Notes section (/notes/) is withdrawn. Its one note, on the lattice papers of 30 November 2026, is replaced by the edge case "Do the 30 November 2026 lattice papers break ML-DSA chains?", which lists only what the papers, CIRG, Cloudflare and NIST state, each with its link; no stage and no algorithm colour changes.
- This week (/changes/) has its first issue, "What changed in 0.7.3": every fact this release corrects, one row per change, grouped by chain. Each chain it touches shows "Corrected 3 Dec 2026" with a link to its rows, and the page is back in the menu. The About page has a Corrections section.

- Rechecked data for 48 key chains: proposals are dated by their first merge into the chain's proposal repository, ordinary version releases leave the timelines, the latest milestone is each chain's newest timeline row, and Cellframe, Qorechain, Monero, Kvanta5, Raqcoin and Ethereum have corrected facts. Ethereum adds EIP-8355; Q-BitX adds block rewards paid to post-quantum addresses from block 238,938.
- Chain pages: below stage 4 the algorithm row says "Researched", "Proposed" or "On testnet" with "not deployed"; mainnets launched in the last 180 days say "Mainnet since"; Verona shows "formerly XION"; stage 0–1 chains list, folded under Evidence, where we looked and found nothing, with dates and sources; the supply cap always has its row ("Not verified" when no source settles it); a faint site and @balance0014 line closes the stage card.
- The table gains a consensus column and filter; the algorithm map becomes a matrix of family by stage, each cell listing its chains; On X has a month picker; the milestones page shows its newest twelve run rows with "Show all"; the designers page folds long teams and finds people by Chinese name or pinyin; /official/ counts the years to 2035.
- Switching language or going back keeps your place on the page.
- On a phone, every tap target on /official/ and /designers/ is at least 44 px tall, chain-page section links scroll on one line, and no "·" is left hanging at a line start.
- One word list across the site: the stages are No public work, Research, Proposal, Testnet, Mainnet opt-in and Mainnet default (暂无公开进展, 研究, 提案, 测试网, 主网可选, 主网默认), and Chinese uses 阶段 for stage. Chinese citation lines start with 出处：. CONTRIBUTING lists the five rules behind the words.
- Consensus reads as its standard name followed by the chain's own engine, for example "Proof of Stake (PoS) · PoSA" or "Trusted-list consensus · XRP LCP". The filter names every mechanism, with no "Other": Layer 2 rollup, Hybrid (PoW + PoS), Proof of Storage, Proof of Transfer (PoX) and Proof of Math (project's term) are added, and nine more chains have a consensus value.
**Details**
- Share menu: "Share card", "Download image" and "Other formats" are removed from every chart and chain page. The images stay in `archive/v/<version>/` for `/verify/` and for link previews (`og:image`); the attention chart's own downloads are unchanged.
- Warning labels: the home page drops the label on Raqcoin in the native-chain card and the "Worth a closer look" card; its three views (old parameters broken, own construction, project's own statement) stay in the table's View filter, and the questions section now has four cards. A test fails if an overview place on the home, X, attention, milestones, notes or changes page, or a share card, shows a warning label.
- Charts: a test fails if, at desktop width, blocks side by side in one row differ in natural height by more than 1.5 times and 200 px.
- Raqcoin: the fork entry is dated by block 267,120's timestamp on the RAQ-ABC explorer (1 Feb 2023 07:09:23 UTC), cites the fork height in `src/key.h#L24` at 160790d5 and lists the v0.0.1.9 announcement (abcmint commit 10a7c34) and the breaking-abc attack as further sources. The latest step is the v0.1.0 release (published 7 Jan 2026).
- Timeline data, every chain: our own checks move from `milestones` to a new `checks` list (unchanged, with `nothing_found`); a chain whose only entries were such checks has `nothing_public: {checked}` instead of a timeline (34 chains at stage 0 and 1). Closed-without-merge pull requests move to `closed_unmerged` (Solana SIMD-0461 and Firedancer #9446, BNB Chain bsc #3660, Cardano CIP #441, Avalanche ACPs #278, Hedera HIP #1103 and #1437, Celestia celestia-core #3340); Bitcoin's closed Core PR #33163 is now part of the BIP-360 entry. Stage 4 chains with a sourced official wallet or tool have `pq_tool`.
- Timeline data, by chain: Dash's PR #6354 entry is dated by its merge into v5.2-dev (2 Dec 2026); Tidecoin adds v1.0.0rc1 (14 Oct 2026); Ethereum's two EIP-8141 entries are one, pinned to commit e400af28, and the roadmap hub moves to the evidence; Nexus folds the 2019 default switch to Brainpool into the Tritium launch; Neptune Cash folds each flaw into the release that fixed it; QTC Chain's restart is one entry; XDC's Falcon prototype is dated by the day its branch started (28 Jun 2025); Algorand adds go-algorand v5.1.1 (19 Nov 2026). Removed: Monero's hard-fork-table check, QAN's documentation commit, Minima's latest-commit entry, Cellframe's and Canton's code snapshots, Kaspa's and Litecoin's comments, TRON's, Sui's, Cosmos' and Bitcoin's "not on mainnet" or "not included" entries, Bitcoin's undated SHRINCS duplicate, Mochimo's undated proof-of-stake entry, and Cronos' v1.9 article entry (its only source is an X post).
- Checks: `scripts/validate.py` fails when a timeline is out of order or has an undated entry before a dated one, when an entry reads like our own check or is a standalone negative statement or closed item, when the latest step is not the newest entry, or when a stage 4 chain's holder answer opens with "Yes" without `pq_tool` (`tests/test_timeline_rules.py`).
- Stage sentence: `stage_basis` is shortened for 32 chains (Zcash, Starknet, Cellframe, Neptune Cash, QANplatform, Litecoin, Dash, Kaspa, Stellar, Sui, Cronos, Pearl, Splendor Quantum, Qbit, Dilithion, Parano1d, Aere Network, QoreChain, Minima, Quantaureum, Aptos, Monad, Ozone Chain, Genoryn, Neptune Privacy, Kvanta5, Mercatura, Asentum, Retium, Q-BitX, PQCH and Verona), and 26 more that had two sentences become one with the same words. The details that left the sentence are in `algo_note` (Qbit's, QoreChain's and Verona's parameters, the file paths of Kvanta5, Mercatura, PQCH, Q-BitX, Retium and Genoryn, and the block readings of Qbit, Dilithion, Parano1d and Minima), in `note` (Starknet, Splendor Quantum, Cellframe, Neptune Cash, Asentum, Retium) or in the timeline (Kaspa's KIP-22 author; Starknet's class hashes were already there); Splendor Quantum adds its pinned `core/crypto/mldsa.go` as a source. `scripts/validate.py` fails a chain whose `stage_basis.en` is over 30 words or contains a hex hash or a source file path (`tests/test_stage_basis.py`).
- Abelian: the note explains "Dual PoW" (two proof-of-work mining algorithms, ABEL-ETHash and ABEL-Nakamoto, since the Aconcagua upgrade) and calls QDay a separate layer-2 network.
- Closed without merge: each entry is a short handle ("BSC #3660", "SIMD-0461", "CIP #441", "AIP-QR-001 (ACPs #278)" and so on); date and link are unchanged.
- Notes withdrawn: `data/notes/` and the notes pages, menu entries, sitemap and llms.txt lines, structured data and the attention page's link to the note are gone. The four old addresses (/notes/, /notes/lattice-papers-2026-11-30/ and their /zh/ versions) are redirect pages (noindex, not in the sitemap) to `/edge-cases/#lattice-2026-11-30`; `scripts/validate.py` (and `--site` on a built site) fails on anything else under /notes/ (tests/test_notes_withdrawn.py). The edge case's FAQ answer is its "How we rate it" paragraph.
- Corrections: a hand-written issue in `data/changes/` (`kind: corrections`, one group per chain with a `short` line for the chain page and one row per corrected fact) renders on /changes/ and /changes/2026-12-03/ and in the RSS feed; the first lists 61 corrections on 21 chains, from the timeline change script and the Raqcoin timeline.
- Recheck patch (`data/chains.json`, 66 changes): EIP-8051 17 Dec 2025, EIP-8052 20 Nov 2025, EIP-8288 9 Sep 2026, ZIP 2005 17 Oct 2025, ZIP 318 21 Jul 2026, LIP-0003 21 Oct 2019; eleven release rows removed (Qbit, Discrete, Parano1d, QoreChain, Genoryn, Neptune Privacy); Cellframe's mainnet date is 13 Jul 2023 from the official channel's post that day; a Sui check row records protocol 142 with `mldsa65_auth` off. PQCH's "Release v1.0.0" row, the same day as its genesis row, is removed under the same rule.
- Checks: `scripts/validate.py` fails when a timeline row is only a version release, and when a corrections row's "Now <date>" no longer matches the chain's latest milestone; /method/ "Dates on this site" states both dating rules.
- Corrections issue: rows added or updated for Cellframe, Ethereum, Zcash, Litecoin, Qorechain, Monero and Kvanta5 after the recheck; the chain-page line reads "{date} 更正：…" in Chinese.
- Pages kept out of the way: the footer drops "Verify", with "Check an ID" on /data/; archive pages carry one header note and fold the archived chain cards; rating history shows only with two or more rows; empty fact rows are hidden; attention peaks show only where a cause is sourced; "Government deadlines" is the official page's title.
- Citations copied from a chart or page add the data version and the date accessed. Designer names in Chinese (`data/nist-signature-people-zh.json`, 210 names, Xinhua transliteration) are used only by the search; names of Chinese or other East Asian origin keep their own spelling.
- Tests: card balance and text overflow at 1440 and 375 px on twelve pages; place kept across language switches; 44 px tap targets on /official/ and /designers/; the algorithm matrix, consensus filter, month picker and run toggle.
- Wording: `data/retired-terms.json` lists 123 retired words and labels; `scripts/validate.py` fails when one comes back in an interface string or a data text (`tests/test_wording.py`). Archived versions keep their own words.
- Consensus: each chain's `consensus` text is its category's standard label, alone or followed by " · " and the engine (51 chains rewritten; the notes of Dogecoin, Pi Network, MemeCore, Pearl and Qbit keep the detail the old wording carried); `scripts/validate.py` fails a chain whose text does not start with its category's label. "No public progress" in 30 chains' latest-milestone lines reads "No public work".
- Timeline additions: Starknet adds the non-binding Snapshot poll that closed on 22 Oct 2026, where 93.52% of STRK voting power backed researching an independent post-quantum L1 (research only, not counted as progress); Quantus adds its Cold Wallet 1.2.0+9 release of 17 Aug 2026.
- Archive: `archive/v/0.7.3/` holds this version's charts and share cards; earlier versions stay as published. Its chart images no longer end a caption with a stray "?" (the definition button, flattened into the text in 0.7–0.7.2), and `scripts/archive.py` refuses a render that does; chain icons in the charts load before capture.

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
