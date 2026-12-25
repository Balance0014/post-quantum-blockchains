# Reference public-key and signature sizes

Data as of **December 17, 2026**. Units: **bytes**. These are algorithm encodings, not complete transaction sizes. 39 rows appear in the [algorithm map](../charts/algorithm-map.svg); the other none are reference rows in the data only.

| Parameter set | Public key | Signature | NIST category | In chart | Source |
| --- | ---: | ---: | --- | --- | --- |
| Ed25519 | 32 | 64 | Not assigned here | Yes | [Specification](https://www.rfc-editor.org/rfc/rfc8032.html) |
| RSA-2048 | 270 | 256 | Not assigned here | Yes | [Specification](https://www.rfc-editor.org/rfc/rfc8017.html) |
| Falcon-512 | 897 | 666 | 1 | Yes | [Specification](https://falcon-sign.info/impl/falcon.h.html) |
| Falcon-1024 | 1,793 | 1,280 | 5 | Yes | [Specification](https://falcon-sign.info/impl/falcon.h.html) |
| ML-DSA-44 | 1,312 | 2,420 | 2 | Yes | [Specification](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.204.pdf) |
| ML-DSA-65 | 1,952 | 3,309 | 3 | Yes | [Specification](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.204.pdf) |
| ML-DSA-87 | 2,592 | 4,627 | 5 | Yes | [Specification](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.204.pdf) |
| SLH-DSA-SHA2-128s | 32 | 7,856 | 1 | Yes | [Specification](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.205.pdf) |
| SLH-DSA-SHA2-256s | 64 | 29,792 | 5 | Yes | [Specification](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.205.pdf) |
| XMSS-SHA2_10_256 | 68 | 2,500 | Not assigned here | Yes | [Specification](https://www.rfc-editor.org/rfc/rfc8391.html) |
| UOV-Is, compact public key | 66,576 | 96 | 1 (target) | Yes | [Specification](https://csrc.nist.gov/csrc/media/Projects/pqc-dig-sig/documents/UOV_Specification_R3.pdf) |
| UOV-Is, expanded public key | 412,160 | 96 | 1 (target) | Yes | [Specification](https://csrc.nist.gov/csrc/media/Projects/pqc-dig-sig/documents/UOV_Specification_R3.pdf) |
| SLH-DSA-SHA2-128f | 32 | 17,088 | 1 | Yes | [Specification](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.205.pdf) |
| SLH-DSA-SHA2-192s | 48 | 16,224 | 3 | Yes | [Specification](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.205.pdf) |
| SLH-DSA-SHA2-192f | 48 | 35,664 | 3 | Yes | [Specification](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.205.pdf) |
| SLH-DSA-SHA2-256f | 64 | 49,856 | 5 | Yes | [Specification](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.205.pdf) |
| FN-DSA-512 | 897 | 666 | 1 | Yes | [Specification](https://falcon-sign.info/impl/falcon.h.html) |
| Falcon-512 (compressed signature) | 897 | 809 | 1 | Yes | [Specification](https://falcon-sign.info/impl/falcon.h.html) |
| Falcon-512 (896-byte public key) | 896 | 666 | 1 | Yes | [Specification](https://falcon-sign.info/impl/falcon.h.html) |
| Dilithium3 (round 3) | 1,952 | 3,293 | 3 | Yes | [Specification](https://pq-crystals.org/dilithium/data/dilithium-specification-round3.pdf) |
| Dilithium5 (round 3) | 2,592 | 4,595 | 5 | Yes | [Specification](https://pq-crystals.org/dilithium/data/dilithium-specification-round3.pdf) |
| SPHINCS+-SHA2-128f | 32 | 17,088 | 1 | Yes | [Specification](https://sphincs.org/data/sphincs+-r3.1-specification.pdf) |
| UOV-Ip, compact public key | 46,591 | 135 | 1 (target) | Yes | [Specification](https://csrc.nist.gov/csrc/media/Projects/pqc-dig-sig/documents/UOV_Specification_R3.pdf) |
| Rainbow(16,72,8,48) | 48,470 | 80 | Not assigned here | Yes | [Specification](https://github.com/RAQ-coin/Raqcoin/blob/160790d5bedd1332722159ce0e0035d6c81f88aa/src/librainbowpro/src/rainbow/core/rb_core_rainbow-sign.c#L137-L187) |
| Rainbow(256,104,8,64) | 207,430 | 192 | Not assigned here | Yes | [Specification](https://github.com/RAQ-coin/Raqcoin/blob/160790d5bedd1332722159ce0e0035d6c81f88aa/src/librainbowpro/src/rainbow/core/rb_core_rainbow-sign.c#L137-L187) |
| Rainbow(256,148,8,96) | 604,358 | 268 | Not assigned here | Yes | [Specification](https://github.com/RAQ-coin/Raqcoin/blob/160790d5bedd1332722159ce0e0035d6c81f88aa/src/librainbowpro/src/rainbow/core/rb_core_rainbow-sign.c#L137-L187) |
| Rainbow(16,32,32,32) | 152,097 | 64 | Not assigned here | Yes | [Specification](https://github.com/RAQ-coin/Raqcoin/blob/160790d5bedd1332722159ce0e0035d6c81f88aa/src/key.h#L20-L22) |
| UOV(q=256, v=112, o=44) | 43,598 | 172 | Not assigned here | Yes | [Specification](https://github.com/RAQ-coin/Raqcoin/blob/160790d5bedd1332722159ce0e0035d6c81f88aa/src/librainbowpro/src/rainbow/core/rb_core_rainbow-sign.c#L137-L187) |
| UOV(q=256, v=184, o=72) | 189,254 | 272 | Not assigned here | Yes | [Specification](https://github.com/RAQ-coin/Raqcoin/blob/160790d5bedd1332722159ce0e0035d6c81f88aa/src/librainbowpro/src/rainbow/core/rb_core_rainbow-sign.c#L137-L187) |
| UOV(q=256, v=244, o=96) | 447,014 | 356 | Not assigned here | Yes | [Specification](https://github.com/RAQ-coin/Raqcoin/blob/160790d5bedd1332722159ce0e0035d6c81f88aa/src/librainbowpro/src/rainbow/core/rb_core_rainbow-sign.c#L137-L187) |
| Rainbow(256,148,8,96) + UOV(q=256, v=244, o=96) | 1,051,378 | 624 | Not assigned here | Yes | [Specification](https://github.com/RAQ-coin/Raqcoin/blob/160790d5bedd1332722159ce0e0035d6c81f88aa/src/librainbowpro/src/rainbow/core/rb_core_rainbow-sign.c#L137-L187) |
| WOTS+ (SHA-256, n=32, w=16) | 2,144 | 2,144 | Not assigned here | Yes | [Specification](https://www.rfc-editor.org/rfc/rfc8391.html) |
| LM-OTS (SHA-256, n=32, w=4) | 2,144 | 2,144 | Not assigned here | Yes | [Specification](https://www.rfc-editor.org/rfc/rfc8554.html) |
| Raccoon-G-44 | 16,144 | 20,768 | Not assigned here | Yes | [Specification](https://github.com/dogecoinfoundation/libdogecoin/blob/0.1.5-dev/doc/spec/bip-post-quantum-signature-commitments.mediawiki) |
| SLH-DSA-SHA2-128s-bounded30 (Qbit) | 32 | 3,680 | Not assigned here | Yes | [Specification](https://github.com/Qbit-Org/qbit/blob/d868462af42b38820c22ecf3d9016e775d922bb6/src/libbitcoinpqc/README.md?plain=1#L56-L58) |
| Bonsai (Zcash) | 40 | 7,812 | Not assigned here | Yes | [Specification](https://github.com/zcash/zips/blob/12f2f0ef2d995b878c692744e2cf7e82883a789d/zips/zip-0274.md) |
| XMSS-SHAKE256_5_256 (Pearl) | 64 | 2,340 | Not assigned here | Yes | [Specification](https://github.com/pearl-research-labs/pearl/blob/c205b5e5737f4ba5a82b37464a9b46d1860519a9/xmss/xmss.h#L7-L10) |
| XMSS, tree height 12 (QRL) | 67 | 2,564 | Not assigned here | Yes | [Specification](https://github.com/theQRL/qrllib/blob/2f700910b677354166a9769add4bbd45cddc0b02/src/qrl/xmssBase.cpp#L149-L161) |
| Dilithium (4,3,6,4,325,80) (Cellframe) | 1,184 | 2,044 | Not assigned here | Yes | [Specification](https://github.com/demlabs-cellframe/dap-sdk/blob/36ae0a27058cbf461d0747f6d62e6e5a599598e2/crypto/src/sig_dilithium/dilithium_params.h) |

## Encoding and comparison notes

- **Ed25519:** Raw key and signature; RFC 8032. Classical reference; not post-quantum.
- **RSA-2048:** PKCS #1 DER public key, e=65537; 256-byte signature. Classical reference; not post-quantum.
- **Falcon-512:** Padded signature encoding. NIST-selected Falcon; do not equate a project implementation with a final FN-DSA standard.
- **Falcon-1024:** Padded signature encoding. NIST-selected Falcon; do not equate a project implementation with a final FN-DSA standard.
- **ML-DSA-44:** FIPS 204. Final standard.
- **ML-DSA-65:** FIPS 204. Final standard.
- **ML-DSA-87:** FIPS 204. Final standard.
- **SLH-DSA-SHA2-128s:** FIPS 205; SHAKE-128s has the same sizes. Final standard.
- **SLH-DSA-SHA2-256s:** FIPS 205; SHAKE-256s has the same sizes. Final standard.
- **XMSS-SHA2_10_256:** RFC 8391 format; public key includes a 4-byte OID. RFC example; not a QRL transaction-size measurement.
- **UOV-Is, compact public key:** UOV Round 3 specification v3.0; compact public key. Additional digital signatures Round 3 candidate; target category; not Raqcoin deployment parameters.
- **UOV-Is, expanded public key:** UOV Round 3 specification v3.0; expanded public key. Same parameter set as the compact point; not a different security category.
- **SLH-DSA-SHA2-128f:** FIPS 205; SHAKE-128f has the same sizes. Final standard.
- **SLH-DSA-SHA2-192s:** FIPS 205; SHAKE-192s has the same sizes. Final standard.
- **SLH-DSA-SHA2-192f:** FIPS 205; SHAKE-192f has the same sizes. Final standard.
- **SLH-DSA-SHA2-256f:** FIPS 205; SHAKE-256f has the same sizes. Final standard.
- **FN-DSA-512:** Padded signature encoding, as named on the proposal; FN-DSA (FIPS 206) is still in development. NIST-selected Falcon; the standard is not final.
- **Falcon-512 (compressed signature):** Compressed signature encoding named by the chain (809 bytes). Pre-standard Falcon; not a final FN-DSA encoding.
- **Falcon-512 (896-byte public key):** Public key recorded as 896 bytes on the test network. Pre-standard Falcon; not a final FN-DSA encoding.
- **Dilithium3 (round 3):** CRYSTALS-Dilithium round 3 specification. Pre-standard version; not interoperable with ML-DSA-65.
- **Dilithium5 (round 3):** CRYSTALS-Dilithium round 3 specification. Pre-standard version; not interoperable with ML-DSA-87.
- **SPHINCS+-SHA2-128f:** SPHINCS+ round 3.1 specification. Pre-standard version; not interoperable with SLH-DSA.
- **UOV-Ip, compact public key:** UOV Round 3 specification v3.0; compact public key. Additional digital signatures Round 3 candidate; target category.
- **Rainbow(16,72,8,48):** Raqcoin configuration table: compressed public key and signature bytes. Raqcoin default for new keys; not a NIST Rainbow parameter set.
- **Rainbow(256,104,8,64):** Raqcoin configuration table: compressed public key and signature bytes. Raqcoin selectable configuration; not a NIST Rainbow parameter set.
- **Rainbow(256,148,8,96):** Raqcoin configuration table: compressed public key and signature bytes. Raqcoin selectable configuration; not a NIST Rainbow parameter set.
- **Rainbow(16,32,32,32):** Raqcoin key.h: RAINBOW_PUBLIC_KEY_SIZE and RAINBOW_SIGNATURE_SIZE. Raqcoin keys made before the upgrade of 1 Feb 2023.
- **UOV(q=256, v=112, o=44):** Raqcoin configuration table: compressed public key and signature bytes. Raqcoin UOV parameters; not the NIST Round 3 UOV sets.
- **UOV(q=256, v=184, o=72):** Raqcoin configuration table: compressed public key and signature bytes. Raqcoin UOV parameters; not the NIST Round 3 UOV sets.
- **UOV(q=256, v=244, o=96):** Raqcoin configuration table: compressed public key and signature bytes. Raqcoin UOV parameters; not the NIST Round 3 UOV sets.
- **Rainbow(256,148,8,96) + UOV(q=256, v=244, o=96):** Raqcoin mix configuration: both public keys and both signatures. Both signatures must verify; not a NIST parameter set.
- **WOTS+ (SHA-256, n=32, w=16):** WOTS+ public key and signature are both len·n = 67·32 bytes. One-time hash signature used as a chain default; not a NIST category.
- **LM-OTS (SHA-256, n=32, w=4):** LM-OTS public key and signature sizes as recorded on the test network (2144 bytes). One-time hash signature; RFC 8554 family.
- **Raccoon-G-44:** Public key and signature bytes named on the Dogecoin commitment specification. Experimental HD variant of Raccoon; not a NIST standard parameter set.
- **SLH-DSA-SHA2-128s-bounded30 (Qbit):** Qbit's own set: h=30, d=5, k=8, a=16, w=256; sizes stated in the project's README. Not a FIPS 205 parameter set.
- **Bonsai (Zcash):** ZIP 274: a 40-byte public key and a 7,812-byte signature. Not a FIPS 205 parameter set; ZIP 274 is a draft.
- **XMSS-SHAKE256_5_256 (Pearl):** Tree height 5; the key carries no parameter identifier. Not an RFC 8391 or SP 800-208 parameter set.
- **XMSS, tree height 12 (QRL):** 4 + 32 + 67·32 bytes plus 32 for each level of the tree, at the wallet default height of 12; the key is a 3-byte descriptor and 64 bytes. XMSS predating RFC 8391 and SP 800-208; a taller tree has a longer signature.
- **Dilithium (4,3,6,4,325,80) (Cellframe):** Bare key and signature; on chain each carries a header (1196 and 2096 bytes). NIST round-2 (2019) parameters, superseded by round 3 and FIPS 204.

NIST security categories are not speed rankings. A smaller signature alone does not establish a better scheme. Candidate algorithms use a target category. Falcon sizes are the padded signature encoding. These figures are algorithm encodings, not transaction sizes. The two UOV-Is points show one Round 3 parameter set in two public-key formats. Raqcoin uses its own Rainbow and UOV configurations, listed separately. XMSS-SHA2_10_256 is a reference RFC format, not QRL transaction serialization. KEM ciphertexts and STARK proofs are excluded from this signature table.

[Read the methodology](methodology.md).
