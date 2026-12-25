# The address check: rules, sources and test addresses

[/quantum-address-check/](https://balance0014.github.io/post-quantum-blockchains/quantum-address-check/) tells the holder of a Bitcoin
or Ethereum address whether its public key is already visible on chain. The check runs in the reader's browser
([scripts/site/address.js](../scripts/site/address.js)). We never receive the address.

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

## How a result is decided

1. **Visible** needs one Bitcoin source that shows it, because what is on chain stays there. Ethereum: see 3.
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
6. Early P2PK outputs under a `1…` address: the sources do not list them there, and no source we found both lists them and allows this
   use. The page knows the one in block 0. Every other `1…` address without a spend gets a note beside the result: an early type of
   payment (mostly 2009–2010) may already show the key, and this page cannot see that type or the coins in it.
7. For an unspent `1…` or short `bc1q…` address it also asks about the other two addresses the same key can have.
8. For an Ethereum address that has sent nothing it asks for the same address on BNB Chain, Base, Arbitrum One, Polygon, OP Mainnet and
   Avalanche. One key has one address on all of them.

Not covered: P2PK outputs under a `1…` address other than block 0's, messages signed off chain, other networks, Bitcoin keys used on
forks such as Bitcoin Cash, extended public keys
shared with others, bare multisig outputs. The result says so.

Input that could be a private key, a recovery phrase or an extended public key is refused and cleared before any request. A
64-character hexadecimal text is refused too: it can be a private key.

## Who receives the address

| Host (allowed in this page's `connect-src` only) | Asked for |
|---|---|
| `mempool.space`, `blockstream.info` | Every Bitcoin address |
| `ethereum-rpc.publicnode.com`, `eth.api.pocket.network` | Every Ethereum address. Pocket Network passes the request to one of its [independent node operators](https://docs.pocket.network/foundation/api-portal/) |
| `bsc-rpc`, `base-rpc`, `arbitrum-one-rpc`, `polygon-bor-rpc`, `optimism-rpc`, `avalanche-c-chain-rpc`, all `.publicnode.com` | An Ethereum address that has sent nothing on Ethereum |

May a free public website let its visitors' browsers call them without a key? Read on 22 December 2026:

| Service | What it says | Limits it publishes |
|---|---|---|
| PublicNode, all seven networks | Yes. [Terms](https://www.publicnode.com/terms), "Automated Access": endpoints may be used in production and what they return may be displayed to users; access may not be resold. [Usage notes](https://www.publicnode.com/llms.txt): no account | Shared limit, 429, back off |
| Pocket Network | Yes, in its documentation: [free for production, no key, no sign-up](https://api.pocket.network/llms.txt); ["moderate production use"](https://docs.pocket.network/foundation/api-portal/). The foundation's general [terms](https://pocket.network/terms-of-use/) do not mention the endpoints and reserve all use it has not authorized. The "fair use policy" is not published anywhere we found, and the portal's own terms link is dead | 2,000 requests per second. We were refused for half a minute after about 20 checks in a row |
| mempool.space | Not forbidden, and not granted in so many words. The [terms](https://mempool.space/terms-of-service) cover the API and set no rule on who may call it or from where. Its [own library](https://github.com/mempool/mempool.js/blob/a27b4a61e813b2382f927659fae3c437b7369597/README.md) shows other websites how to call it from a page without a key | [Limits enforced, 429, repeated abuse can be banned](https://mempool.space/docs/api/rest) |
| blockstream.info | Not forbidden, and not granted in so many words. The [terms](https://blockstream.com/terms) do not mention the API. Its [documentation](https://github.com/Blockstream/esplora/blob/ecb8e3fc9e3cc15bde14cfb21c392988f35fa27e/API.md) calls it a public API, and its [API page](https://blockstream.info/docs) sends requests without a key from the browser | None that we found |

Not used: Bitcoin explorers whose terms need an issued key or a customer agreement, or cannot be read; and Tenderly's keyless gateway
(its [terms](https://tenderly.co/terms-of-service), sections 1.1 and 1.3: personal use, registration required).

One check makes 4 to 14 small requests. They carry no cookie and no referrer. They do show the reader's IP address to these services.
The page has no analytics script, so its visits are not counted. If a script or file of the page fails, one count goes out as on every
other page: this page and the kind of error, never the error text or the address ([err.js](../scripts/site/err.js)).

## Tests

- [tests/address_cases.json](../tests/address_cases.json): each kind of address with the expected result and its evidence. All of them are
  widely published addresses. `node scripts/address_live.js --replay` runs them on recorded answers; `--record` records them again.
- `python3 -B tests/test_address_check.py`: the cases, the rules when sources fail, and the built page.
- `node scripts/address_live.js`: the daily check of the live endpoints. One source down is a warning. It fails when an endpoint
  changes its form or stops allowing browsers, when a result is wrong or the sources disagree twice in a row, or when a chain has no source left.
- `tests/e2e/address-check.spec.js`: the page in a browser, on recorded answers.
