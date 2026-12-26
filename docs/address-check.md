# The address check: rules, sources and test addresses

[/quantum-address-check/](https://balance0014.github.io/post-quantum-blockchains/quantum-address-check/) tells the holder of an address on
25 chains whether its public key is already public, whether that chain can switch to post-quantum signatures, and whether anything has to be
done today. The check runs in the reader's browser ([scripts/site/address.js](../scripts/site/address.js)). We never receive the address. The
second and third answers come from our own data (`data/holders.json`, `data/chains.json`) and are written into the page when it is built.

## What shows a public key

| Address | Shown when | Primary source |
|---|---|---|
| Bitcoin P2PK (no address; explorers list it under a `1…` address) | From the start: the output is the key and `OP_CHECKSIG` | [BIP-360, exposure table](https://github.com/bitcoin/bips/blob/1520e170e6a3754924acaf6402bfb400a0f51c7b/bip-0360.mediawiki?plain=1#L60-L115); [block 0 in Bitcoin Core](https://github.com/bitcoin/bitcoin/blob/8261ea557ccd135beec6848c048f302988c37a60/src/kernel/chainparams.cpp#L72) |
| Bitcoin P2PKH (`1…`), P2WPKH (short `bc1q…`) | At the first spend, which must include the key | BIP-360; [BIP-141](https://github.com/bitcoin/bips/blob/1520e170e6a3754924acaf6402bfb400a0f51c7b/bip-0141.mediawiki?plain=1#L96-L97) |
| Bitcoin P2SH (`3…`), P2WSH (long `bc1q…`) | At the first spend, which publishes the script and the keys in it | BIP-360; [BIP-16](https://github.com/bitcoin/bips/blob/1520e170e6a3754924acaf6402bfb400a0f51c7b/bip-0016.mediawiki?plain=1#L29-L38); BIP-141 |
| Bitcoin P2TR (`bc1p…`) | From the start: the address is itself a public key | [BIP-341](https://github.com/bitcoin/bips/blob/1520e170e6a3754924acaf6402bfb400a0f51c7b/bip-0341.mediawiki?plain=1#L46) |
| Ethereum account | At the first signature on chain: a transaction or an EIP-7702 authorization. The key is recovered from the signature | [Ethereum's post-quantum FAQ](https://pq.ethereum.org/faq/); [EIP-7702](https://github.com/ethereum/EIPs/blob/255a0b123e449404e1fa8c732cd14a5afda3ca2b/EIPS/eip-7702.md) |
| Ethereum account with a delegation (code `0xef0100` + address) | Already shown: the authorization is signed with the key, which still controls the account | EIP-7702 |
| Ethereum contract | It has no key. The keys that control it count | Ethereum's post-quantum FAQ |

The other chains (0.7.41). "Asked" means that a public service is asked about the address; "rule" means that the page says what is true on that
chain and that it did not look the address up; "read" means that the address alone answers.

| Chain | How | Shown when | What the answer reads | Primary source |
|---|---|---|---|---|
| Litecoin | Asked | At the first spend (`L…`, `M…`, `ltc1q…`); from the start for `ltc1p…` and `ltcmweb1…` | Outputs spent, as on Bitcoin | [Litecoin Core, address forms](https://github.com/litecoin-project/litecoin/blob/master/src/key_io.cpp) |
| Dogecoin | Asked | At the first spend | SoChain's `txs_sent`, and `has_p2pk` for the oldest payments | [Dogecoin Core](https://github.com/dogecoin/dogecoin/blob/master/src/chainparams.cpp) |
| Zcash (`t1…`, `t3…`) | Asked | At the first spend. Shielded addresses are not covered | As Dogecoin | [Zcash addresses](https://zcash.readthedocs.io/en/latest/rtd_pages/addresses.html) |
| Dash | Asked | At the first spend | Received is more than what is left. An address that moved in the last seven hours gets no "not visible" | [Dash developer guide](https://docs.dash.org/en/stable/docs/core/guide/transactions.html) |
| XRP Ledger | Asked | With the account's first own transaction, which carries `SigningPubKey` | A transaction of its own, or a `Sequence` above the one it was created with | [Cryptographic keys](https://xrpl.org/docs/concepts/accounts/cryptographic-keys) |
| TRON | Asked | With the first own transaction: the key is recovered from its signature | `latest_opration_time`; `type`; `owner_permission` | [TIP-899](https://github.com/tronprotocol/tips/issues/899) |
| TON | Asked | When the wallet's contract is deployed, which its first transfer out does | `state`, then `get_public_key` | [How wallets work](https://docs.ton.org/contracts/standard/wallets/how-it-works) |
| Aptos | Asked | With the first own transaction | `sequence_number` above 0, or an `authentication_key` that is not the address. **0 proves nothing**: orderless transactions (AIP-123) do not move it | [Accounts](https://aptos.dev/network/blockchain/accounts) |
| Tezos | Asked | With the reveal, before the first own operation | `numReveals`, because an account that was emptied has `revealed: false` again | [Accounts](https://docs.tezos.com/architecture/accounts) |
| Cosmos Hub | Asked | With the first own transaction, which stores the key in the account | `pub_key`, `sequence`; module accounts have no key | [Accounts](https://docs.cosmos.network/sdk/latest/learn/concepts/accounts) |
| Algorand | Read, then asked | From the start: an ordinary address is the key. Applications, unsigned multisigs, logic signatures and Falcon accounts are hashes | Whether the 32 bytes are a curve point; `sig-type`; `auth-addr` | [Post-quantum accounts](https://dev.algorand.co/concepts/accounts/post-quantum) |
| NEAR | Asked; 64 digits: read | A named account lists its keys. A 64-digit account ID is the key | The access key list | [Access keys](https://docs.near.org/protocol/accounts-contracts/access-keys) |
| Solana | Read | From the start: a wallet's address is the key. An address off the curve belongs to a program and has no private key | Whether the 32 bytes are a curve point. A token account can look like a wallet, and the result says so | [Wallets](https://solana.com/docs/core/wallets) |
| Stellar | Read | From the start for `G…` and `M…`. `C…` is a contract | The version byte | [SEP-23](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0023.md) |
| Polkadot, Kusama | Read | From the start for sr25519 and ed25519 accounts. ECDSA accounts, multisigs and proxies are hashes and can look the same: the result says so | Whether the 32 bytes are a point on either curve | [Accounts](https://docs.polkadot.com/reference/parachains/accounts/) |
| Bittensor | Read | As Polkadot. Accounts with a post-quantum or rotating key cannot be told from the address: the result says that we did not look | As Polkadot | [Post-quantum guide](https://github.com/opentensor/subtensor/blob/main/docs/guides/post-quantum.mdx) |
| Kaspa | Read | From the start for `q…`. `p…` is the hash of a script | The version byte | [Address versions](https://github.com/kaspanet/rusty-kaspa/blob/master/crypto/addresses/src/lib.rs) |
| Hedera | Rule | The account record keeps the key. An account that was created by a payment has none until it signs | Nothing: Hedera calls its free public node [not for production](https://docs.hedera.com/operators/mirror-node) | [Auto account creation](https://docs.hedera.com/learn/core-concepts/accounts/auto-account-creation) |
| Bitcoin Cash, Cardano, Sui | Rule | Bitcoin Cash and Cardano: at the first spend. Sui: with the first own transaction | Nothing: we found no service whose terms cover this use, or whose answer a second source could confirm | [CashAddr](https://github.com/bitcoincashorg/bitcoincash.org/blob/master/spec/cashaddr.md), [CIP-19](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0019/README.md), [Sui signatures](https://docs.sui.io/develop/transactions/transaction-auth/post-quantum-signatures) |
| QRL | Read | Signs with XMSS, a post-quantum scheme | The form of the address and its checksum | [Address scheme](https://docs.theqrl.org/build/address/address-scheme/) |

Texts that are an address on more than one chain: a `3…` address is Bitcoin's or, in the old form, Litecoin's, and 64 hexadecimal digits are an
Aptos, Sui or NEAR address, a transaction ID or a private key. The page never guesses. For `3…` it shows two buttons. The 64 digits are
cleared from the box and nothing is sent; only when the reader then says which chain the address is on are they used.

## How a result is decided

**The chain a text names is the chain that answers.** `xdc…` and Safe's `gno:0x…` are addresses of XDC Network and Gnosis (the page's `own` list).
They are not looked up, so the page gives the rule and that chain's own rows, never an answer about Ethereum. A prefix of a chain without a page
here (`ronin:`, `bsv:`) is refused. Spaces and line breaks inside an address are taken out before it is read.

**"Do I need to do anything today?"** is the chain's own record, word for word: `act` in
[data/pages/quantum-address-check.json](../data/pages/quantum-address-check.json) picks the words from `action` in
[data/holders.json](../data/holders.json). When the record changes, the page shows the whole record until new words are picked
(`python3 tests/test_address_today.py`).

1. **Visible** needs one source that shows it, because what is on chain stays there. Ethereum: see 3.
2. **Not visible** needs two sources that agree and are at the same height (two blocks apart at most on Bitcoin, 25 on Ethereum), or one
   source whose newest block is recent (three hours on Bitcoin, 15 minutes on Ethereum). The result says when only one answered.
3. On Ethereum, PublicNode leads, because Pocket Network hands each request to an operator nobody can name:
   - The two say different things (key visible, contract, or neither): **could not check**, the sources disagree. When PublicNode shows a
     key first, the page waits up to two more seconds for Pocket Network.
   - Only Pocket Network answers: a visible key is reported, with the line that only one source answered and without a balance. Anything
     else it says is **could not check**.
   - Only PublicNode answers: as in 1 and 2. Pocket Network's block number never makes PublicNode's data count as old; its own newest block does.
4. Anything else is **could not check**. An answer in an unexpected form counts as a failure, never as "nothing found".
5. For a spent `3…` or long `bc1q…` address the page reads up to three pages of transactions, takes the script from a spend, checks that
   it hashes to the address and reads the keys in it. A script without a key is reported as such.
6. Early P2PK outputs under a `1…` address: the Esplora servers do not list them there; SoChain does (`has_p2pk`). When SoChain does not
   answer, the result says that an early type of payment (mostly 2009–2010) may already show the key, and that this page could not see it.
   The page knows the one in block 0.
7. For an unspent `1…` or short `bc1q…` address it also asks about the other two addresses the same key can have.
8. For an Ethereum address that has sent nothing it asks for the same address on BNB Chain, Base, Arbitrum One, Polygon, OP Mainnet and
   Avalanche. One key has one address on all of them.
9. The other chains: "not visible" needs a service whose newest block is less than 15 minutes old (Litecoin, Dogecoin and Zcash: 90 minutes;
   Dash: at the height of a node that is not told the address). Where two services are asked (Litecoin, TRON, Aptos), they must agree. A service
   behind which nobody can be named (Pocket Network, for NEAR) can show a key, never deny one.
10. The zero address and `0x…dEaD` get "nobody has a private key for this address", without a request.

Not covered: messages signed off chain, other networks, Bitcoin keys used on forks such as Bitcoin Cash, extended public keys shared with
others, bare multisig outputs. The result says so.

Input that could be a private key, a recovery phrase or an extended public key is refused and cleared before any request. A
64-character hexadecimal text is refused too: it can be a private key. The forms that are recognised: raw hexadecimal keys, WIF of every chain
here, BIP 32 and BIP 38, phrases of four words or more in any language, XRP Ledger seeds and secret numbers, Solana key pairs in base58 and as
a list of bytes, Stellar `S…`, Aptos `ed25519-priv-0x…`, Sui `suiprivkey1…`, Tezos `edsk…` and its relatives, NEAR `ed25519:…`, Cardano `…_sk1…`,
Zcash spending keys, Algorand keys in base64, Hedera's DER keys, Polkadot's derivation paths and wallet files. `tests/address_rules.js` makes
new ones at random on every run.

## Who receives the address

| Host (allowed in this page's `connect-src` only) | Asked for |
|---|---|
| `mempool.space`, `blockstream.info` | Every Bitcoin address |
| `sochain.com` | A `1…` Bitcoin address that was never spent from; every Litecoin, Dogecoin and transparent Zcash address |
| `litecoinspace.org` | Every Litecoin address |
| `chainz.cryptoid.info`; `dash-rpc.publicnode.com` | Every Dash address; the second is asked for its height only |
| `xrplcluster.com` | Every XRP Ledger address |
| `api.trongrid.io`, `tron-rpc.publicnode.com` | Every TRON address |
| `toncenter.com` | Every TON address |
| `api.mainnet.aptoslabs.com`, `aptos-rest.publicnode.com` | An Aptos address, once the reader has said that it is one |
| `api.tzkt.io` | Every Tezos `tz…` address except `tz5…` |
| `cosmos-rest.publicnode.com` | Every Cosmos Hub address |
| `mainnet-idx.4160.nodely.dev` | Every Algorand address |
| `near.api.pocket.network` | Every named NEAR account |
| `ethereum-rpc.publicnode.com`, `eth.api.pocket.network` | Every Ethereum address. Pocket Network passes the request to one of its [independent node operators](https://docs.pocket.network/foundation/api-portal/) |
| `bsc-rpc`, `base-rpc`, `arbitrum-one-rpc`, `polygon-bor-rpc`, `optimism-rpc`, `avalanche-c-chain-rpc`, all `.publicnode.com` | An Ethereum address that has sent nothing on Ethereum |

Solana, Stellar, Polkadot, Kusama, Bittensor, Kaspa, Hedera, Bitcoin Cash, Cardano, Sui and QRL addresses are sent to nobody.

May a free public website let its visitors' browsers call them without a key? Read on 22 December 2026, the services from SoChain down on 25
December:

| Service | What it says | Limits it publishes |
|---|---|---|
| PublicNode, all seven networks | Yes. [Terms](https://www.publicnode.com/terms), "Automated Access": endpoints may be used in production and what they return may be displayed to users; access may not be resold. [Usage notes](https://www.publicnode.com/llms.txt): no account | Shared limit, 429, back off |
| Pocket Network | Yes, in its documentation: [free for production, no key, no sign-up](https://api.pocket.network/llms.txt); ["moderate production use"](https://docs.pocket.network/foundation/api-portal/). The foundation's general [terms](https://pocket.network/terms-of-use/) do not mention the endpoints and reserve all use it has not authorized. The "fair use policy" is not published anywhere we found, and the portal's own terms link is dead | 2,000 requests per second. We were refused for half a minute after about 20 checks in a row |
| mempool.space | Not forbidden, and not granted in so many words. The [terms](https://mempool.space/terms-of-service) cover the API and set no rule on who may call it or from where. Its [own library](https://github.com/mempool/mempool.js/blob/a27b4a61e813b2382f927659fae3c437b7369597/README.md) shows other websites how to call it from a page without a key | [Limits enforced, 429, repeated abuse can be banned](https://mempool.space/docs/api/rest) |
| blockstream.info | Not forbidden, and not granted in so many words. The [terms](https://blockstream.com/terms) do not mention the API. Its [documentation](https://github.com/Blockstream/esplora/blob/ecb8e3fc9e3cc15bde14cfb21c392988f35fa27e/API.md) calls it a public API, and its [API page](https://blockstream.info/docs) sends requests without a key from the browser | None that we found |
| SoChain | Yes: ["lookups work without a key at all"](https://sochain.com/docs/authentication); [terms](https://sochain.com/terms) | 2,500 a day per IP address |
| Litecoin Space | Not forbidden, and not granted in so many words. Run by the Litecoin Foundation; we found no terms. [Its API](https://litecoinspace.org/docs/api/rest) is public | None that we found |
| Chainz | [Its API page](https://chainz.cryptoid.info/api.dws) lets these questions be asked without a key | One question every ten seconds |
| XRPL Cluster | Yes, [for non-commercial use](https://xrplcluster.com/), without a key. This site is non-commercial | Dynamic, in the response's headers |
| TronGrid | Not forbidden. The documentation gives [calls without a key a limit](https://developers.tron.network/reference/rate-limits) and [recommends a key](https://developers.tron.network/reference/select-network) for production; [terms](https://www.trongrid.io/terms-of-service) | 300 credits per second |
| Toncenter | Not forbidden. TON's documentation gives [calls without a key a limit](https://docs.ton.org/api/rate-limit); the [terms](https://toncenter.com/toncenter_gtc.pdf) speak of one's own site and do not mention visitors' browsers | One request per second |
| Aptos Labs | Yes: ["APIs allow anonymous access"](https://aptos.dev/build/apis). Its general [terms](https://aptoslabs.com/terms) speak of an account | Low, per IP address |
| TzKT | Yes, with attribution: ["free for everyone"](https://api.tzkt.io/). The page carries the line and the link it asks for | 10 per second |
| Nodely | Yes, [front-end traffic included](https://nodely.io/docs/free/policy/) | Per IP address and per site, daily |

Not used: BlockCypher (100 requests an hour), Tatum and NEAR's own node (their terms exclude it), TonAPI (needs a key), Koios and Yoroi for
Cardano (no access from a browser; another wallet's back end). Also not used: Bitcoin explorers whose terms need an issued key or a customer agreement, or cannot be read; and Tenderly's keyless gateway
(its [terms](https://tenderly.co/terms-of-service), sections 1.1 and 1.3: personal use, registration required).

One check makes 1 to 15 small requests. A Dash check takes up to 27 seconds, because its service asks for a pause between two questions. They carry no cookie and no referrer. They do show the reader's IP address to these services.
The page has no analytics script, so its visits are not counted.

## Tests

- [tests/address_cases.json](../tests/address_cases.json): each kind of address with the expected result and its evidence. All of them are
  widely published addresses, or were made for the test and their keys never kept. `node scripts/address_live.js --replay` runs them on recorded answers; `--record` records them again.
- [tests/address_examples.json](../tests/address_examples.json): one public address per chain and the head the page answers with, for a daily look at the live page.
- `python3 -B tests/test_address_check.py`: the cases, the rules when sources fail, and the built page.
- `node scripts/address_live.js`: the daily check of the live endpoints. One source down is a warning. It fails when an endpoint
  changes its form or stops allowing browsers, when a result is wrong or the sources disagree twice in a row, or when a chain has no source left.
- `tests/e2e/address-check.spec.js`: the page in a browser, on recorded answers.
