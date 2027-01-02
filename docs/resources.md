# Resources

Wallets, libraries, standards, proposals and papers on post-quantum cryptography in blockchains. Networks themselves are in the [project comparison](projects.md).

Anything here was checked against its primary source on the date shown. Listing is free and isn't for sale. [Submit a resource](https://github.com/Balance0014/post-quantum-blockchains/issues/new?template=new-project.yml) with the same form as a project.

## Standards

- [FIPS 203: ML-KEM](https://csrc.nist.gov/pubs/fips/203/final) - NIST's module-lattice key-encapsulation standard, published August 13, 2024. Key exchange, not signatures. *Checked November 27, 2026.*
- [FIPS 204: ML-DSA](https://csrc.nist.gov/pubs/fips/204/final) - NIST's module-lattice signature standard, published August 13, 2024. *Checked November 27, 2026.*
- [FIPS 205: SLH-DSA](https://csrc.nist.gov/pubs/fips/205/final) - NIST's stateless hash-based signature standard, published August 13, 2024. *Checked November 27, 2026.*

## Bitcoin proposals

- [BIP-360: Pay-to-Merkle-Root (P2MR)](https://github.com/bitcoin/bips/blob/master/bip-0360.mediawiki) - Draft soft-fork specification. It adds no post-quantum signature; it removes Taproot's key-path spend so public keys stay off-chain until coins are spent. Not deployed on any Bitcoin network. *Checked November 27, 2026.*
- [BIP-361: Post Quantum Migration and Legacy Signature Sunset](https://github.com/bitcoin/bips/blob/master/bip-0361.mediawiki) - Draft, Informational. Proposes phasing out spends with today's signatures in stages. Not deployed. *Checked November 27, 2026.*

## Wallets

None listed yet. [Submit one](https://github.com/Balance0014/post-quantum-blockchains/issues/new?template=new-project.yml).

## Libraries, SDKs and tools

- [BTC Migration Kit](https://github.com/btcmigrationkit/btc-migration-kit) - Open-source tools (Apache-2.0) that show which outputs of a Bitcoin wallet already have their public key on the chain, following the draft [BIP 362](https://github.com/bitcoin/bips/pull/2294), and prepare transactions that move those coins to fresh addresses, signed with the owner's own signer. It adds no post-quantum signature: the new addresses still use secp256k1, and their public key becomes visible when the coins are spent. First released December 12, 2026, by one developer; we found no independent audit and haven't run it. Submitted by its author. *Checked December 16, 2026.*
- [bitcoin2050-shrincs](https://github.com/bitcoin-2050/shrincs) in C and [shrincs-rs](https://github.com/bitcoin-2050/shrincs-rs) in Rust - Open-source libraries (MIT) that make keys, sign and verify with SHRINCS, the hash-based scheme of the [BIP 363 draft](https://github.com/SHRINCS/shrincs-bip/blob/dfc4508/SHRINCS.md). No network uses it: Bitcoin does not have BIP 363, and a later draft may not accept signatures made today. The authors [publish proofs](https://github.com/bitcoin-2050/shrincs-proofs/blob/main/ASSUMPTIONS.md) for verification only; making keys and signing are tested, not proved. The short signatures need a counter: a key that signs twice at the same place can be forged. We have not run the code or checked the proofs. *Checked January 2, 2027.*

## Papers and research

None listed yet. [Submit one](https://github.com/Balance0014/post-quantum-blockchains/issues/new?template=new-project.yml).
