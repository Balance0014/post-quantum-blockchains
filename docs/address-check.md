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

1. **Visible** needs one source that shows it, because what is on chain stays there.
2. **Not visible** needs two sources that agree and are at the same height (two blocks apart at most on Bitcoin, 25 on Ethereum), or one
   source whose newest block is recent (three hours on Bitcoin, 15 minutes on Ethereum). The result says when only one answered.
3. Anything else is **could not check**. An answer in an unexpected form counts as a failure, never as "nothing found".
4. For a spent `3…` or long `bc1q…` address the page reads up to three pages of transactions, takes the script from a spend, checks that
   it hashes to the address and reads the keys in it. A script without a key is reported as such.
5. Early P2PK outputs under a `1…` address: the sources do not list them there, and no source we found both lists them and allows this
   use. The page knows the one in block 0. Every other `1…` address without a spend gets a note beside the result: an early type of
   payment (mostly 2009–2010) may already show the key, and this page cannot see that type or the coins in it.
6. For an unspent `1…` or short `bc1q…` address it also asks about the other two addresses the same key can have.
7. For an Ethereum address that has sent nothing it asks for the same address on BNB Chain, Base, Arbitrum One, Polygon, OP Mainnet and
   Avalanche. One key has one address on all of them.

Not covered: P2PK outputs under a `1…` address other than block 0's, messages signed off chain, other networks, Bitcoin keys used on forks such as Bitcoin Cash, extended public keys shared
with others, bare multisig outputs. The result says so.

Input that could be a private key, a recovery phrase or an extended public key is refused and cleared before any request. A
64-character hexadecimal text is refused too: it can be a private key.

## Who receives the address

| Host (allowed in this page's `connect-src` only) | Asked for | Published limits |
|---|---|---|
| `mempool.space`, `blockstream.info` | Every Bitcoin address | mempool.space: [limits enforced, 429, repeated abuse can be banned](https://mempool.space/docs/faq). Blockstream: none published that we found |
| `ethereum-rpc.publicnode.com` | Every Ethereum address | [Shared limit, 429, back off; use in apps allowed without a key](https://www.publicnode.com/llms.txt) |
| `mainnet.gateway.tenderly.co` | Every Ethereum address | [20 read requests per second per IP address, 1 GB a day, without a key](https://docs.tenderly.co/node-rpc/overview) |
| `bsc-rpc`, `base-rpc`, `arbitrum-one-rpc`, `polygon-bor-rpc`, `optimism-rpc`, `avalanche-c-chain-rpc`, all `.publicnode.com` | An Ethereum address that has sent nothing on Ethereum | As PublicNode |

One check makes 4 to 14 small requests. They carry no cookie and no referrer. They do show the reader's IP address to these services.
The page has no analytics script, so its visits are not counted.

## Tests

- [tests/address_cases.json](../tests/address_cases.json): each kind of address with the expected result and its evidence. All of them are
  widely published addresses. `node scripts/address_live.js --replay` runs them on recorded answers; `--record` records them again.
- `python3 -B tests/test_address_check.py`: the cases, the rules when sources fail, and the built page.
- `node scripts/address_live.js`: the daily check of the live endpoints. One source down is a warning. It fails when an endpoint
  changes its form or stops allowing browsers, when a result is wrong twice, or when a chain has no source left.
- `tests/e2e/address-check.spec.js`: the page in a browser, on recorded answers.
