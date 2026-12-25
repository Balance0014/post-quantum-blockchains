/* The address check (/quantum-address-check/): is an address's public key already visible on chain?
   Two parts. PQAddr below is the logic: it reads the address, asks the public sources and decides; it touches no page, so the
   unit tests (tests/test_address_check.py, on recorded answers) and the daily live check (scripts/address_live.js) run this
   same file in Node. The part after it fills the page and runs only there.
   Privacy: the address goes from the reader's browser to the sources named on the page, and nowhere else. It is never put in
   our address bar, in storage, in a link, in an attribute or in anything shared. Input that looks like a private key or a
   recovery phrase is refused here, before any request. docs/address-check.md says what reveals a key and why, with sources. */
"use strict";
const PQAddr = (() => {
  /* ---------- bytes and hashes (no library: the page loads only our own files) ---------- */
  const hex = (b) => Array.from(b, (x) => (x < 16 ? "0" : "") + x.toString(16)).join("");
  const unhex = (s) => { const o = new Uint8Array(s.length / 2); for (let i = 0; i < o.length; i++) o[i] = parseInt(s.substr(i * 2, 2), 16); return o; };
  const bytes = (...p) => { const o = []; for (const x of p) if (typeof x === "number") o.push(x); else for (const y of x) o.push(y); return Uint8Array.from(o); };
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  const frac = (root) => { const out = []; for (let n = 2; out.length < 64; n++) { let p = true; for (let d = 2; d * d <= n; d++) if (n % d === 0) { p = false; break; } if (p) { const r = Math.pow(n, root); out.push(((r - Math.floor(r)) * 4294967296) | 0); } } return out; };
  const K256 = frac(1 / 3), H256 = frac(1 / 2).slice(0, 8), rr = (x, n) => (x >>> n) | (x << (32 - n)), rl = (x, n) => (x << n) | (x >>> (32 - n));
  function sha256(m) {
    const h = H256.slice(), L = m.length, b = new Uint8Array(((L + 72) >> 6) << 6), w = new Int32Array(64);
    b.set(m); b[L] = 128; new DataView(b.buffer).setUint32(b.length - 8, Math.floor(L / 536870912)); new DataView(b.buffer).setUint32(b.length - 4, (L * 8) >>> 0);
    for (let i = 0; i < b.length; i += 64) {
      for (let j = 0; j < 16; j++) w[j] = (b[i + j * 4] << 24) | (b[i + j * 4 + 1] << 16) | (b[i + j * 4 + 2] << 8) | b[i + j * 4 + 3];
      for (let j = 16; j < 64; j++) { const x = w[j - 15], y = w[j - 2]; w[j] = (w[j - 16] + (rr(x, 7) ^ rr(x, 18) ^ (x >>> 3)) + w[j - 7] + (rr(y, 17) ^ rr(y, 19) ^ (y >>> 10))) | 0; }
      const s = h.slice();
      for (let j = 0; j < 64; j++) {
        const t1 = (s[7] + (rr(s[4], 6) ^ rr(s[4], 11) ^ rr(s[4], 25)) + ((s[4] & s[5]) ^ (~s[4] & s[6])) + K256[j] + w[j]) | 0;
        const t2 = ((rr(s[0], 2) ^ rr(s[0], 13) ^ rr(s[0], 22)) + ((s[0] & s[1]) ^ (s[0] & s[2]) ^ (s[1] & s[2]))) | 0;
        s.pop(); s.unshift((t1 + t2) | 0); s[4] = (s[4] + t1) | 0;
      }
      for (let j = 0; j < 8; j++) h[j] = (h[j] + s[j]) | 0;
    }
    const o = new Uint8Array(32); h.forEach((x, i) => new DataView(o.buffer).setInt32(i * 4, x)); return o;
  }
  const R1 = [], R2 = [], S1 = [11, 14, 15, 12, 5, 8, 7, 9, 11, 13, 14, 15, 6, 7, 9, 8, 7, 6, 8, 13, 11, 9, 7, 15, 7, 12, 15, 9, 11, 7, 13, 12, 11, 13, 6, 7, 14, 9, 13, 15, 14, 8, 13, 6, 5, 12, 7, 5, 11, 12, 14, 15, 14, 15, 9, 8, 9, 14, 5, 6, 8, 6, 5, 12, 9, 15, 5, 11, 6, 8, 13, 12, 5, 12, 13, 14, 11, 8, 5, 6],
    S2 = [8, 9, 9, 11, 13, 15, 15, 5, 7, 7, 8, 11, 14, 14, 12, 6, 9, 13, 15, 7, 12, 8, 9, 11, 7, 7, 12, 7, 6, 15, 13, 11, 9, 7, 15, 11, 8, 6, 6, 14, 12, 13, 5, 14, 13, 13, 7, 5, 15, 5, 8, 11, 14, 14, 6, 14, 6, 9, 12, 9, 12, 5, 15, 8, 8, 5, 12, 9, 12, 5, 14, 6, 8, 13, 6, 5, 15, 13, 11, 11],
    RHO = [7, 4, 13, 1, 10, 6, 15, 3, 12, 0, 9, 5, 2, 14, 11, 8];
  { let a = RHO.map((_, i) => i), b = a.map((i) => (9 * i + 5) % 16); for (let r = 0; r < 5; r++) { R1.push(...a); R2.push(...b); a = a.map((i) => RHO[i]); b = b.map((i) => RHO[i]); } }
  function ripemd160(m) {
    const L = m.length, b = new Uint8Array(((L + 72) >> 6) << 6), dv = new DataView(b.buffer); b.set(m); b[L] = 128; dv.setUint32(b.length - 8, (L * 8) >>> 0, true);
    const h = [0x67452301, 0xefcdab89 | 0, 0x98badcfe | 0, 0x10325476, 0xc3d2e1f0 | 0], KA = [0, 0x5a827999, 0x6ed9eba1, 0x8f1bbcdc | 0, 0xa953fd4e | 0], KB = [0x50a28be6, 0x5c4dd124, 0x6d703ef3, 0x7a6d76e9, 0];
    const f = (j, x, y, z) => j === 0 ? x ^ y ^ z : j === 1 ? (x & y) | (~x & z) : j === 2 ? (x | ~y) ^ z : j === 3 ? (x & z) | (y & ~z) : x ^ (y | ~z);
    for (let i = 0; i < b.length; i += 64) {
      const run = (R, S, K, flip) => { let [A, B, C, D, E] = h; for (let j = 0; j < 80; j++) { const q = j >> 4, t = (rl((A + f(flip ? 4 - q : q, B, C, D) + dv.getInt32(i + R[j] * 4, true) + K[q]) | 0, S[j]) + E) | 0; A = E; E = D; D = rl(C, 10); C = B; B = t; } return [A, B, C, D, E]; };
      const p = run(R1, S1, KA, false), q = run(R2, S2, KB, true), t = (h[1] + p[2] + q[3]) | 0;
      h[1] = (h[2] + p[3] + q[4]) | 0; h[2] = (h[3] + p[4] + q[0]) | 0; h[3] = (h[4] + p[0] + q[1]) | 0; h[4] = (h[0] + p[1] + q[2]) | 0; h[0] = t;
    }
    const o = new Uint8Array(20); h.forEach((x, i) => new DataView(o.buffer).setInt32(i * 4, x, true)); return o;
  }
  const hash160 = (b) => ripemd160(sha256(b));
  /* Keccak-256 (Ethereum's hash, for the capital letters of an address): 64-bit lanes as pairs [high, low] */
  function keccak256(m) {
    const A = Array.from({ length: 25 }, () => [0, 0]), rate = 136, b = new Uint8Array((Math.floor(m.length / rate) + 1) * rate);
    b.set(m); b[m.length] ^= 1; b[b.length - 1] ^= 128;
    const rot = ([h, l], n) => { if (n >= 32) { [h, l] = [l, h]; n -= 32; } return n ? [(h << n) | (l >>> (32 - n)), (l << n) | (h >>> (32 - n))] : [h, l]; }, xor = (p, q) => [p[0] ^ q[0], p[1] ^ q[1]];
    let lfsr = 1; const bit = () => { const o = lfsr & 1; lfsr = lfsr & 128 ? ((lfsr << 1) ^ 0x171) : lfsr << 1; return o; }, RC = [];
    for (let r = 0; r < 24; r++) { const c = [0, 0]; for (let j = 0; j < 7; j++) if (bit()) { const n = (1 << j) - 1; if (n >= 32) c[0] ^= 1 << (n - 32); else c[1] ^= 1 << n; } RC.push(c); }
    for (let i = 0; i < b.length; i += rate) {
      for (let j = 0; j < rate; j += 8) { const w = (k) => b[i + j + k] | (b[i + j + k + 1] << 8) | (b[i + j + k + 2] << 16) | (b[i + j + k + 3] << 24); A[j / 8] = xor(A[j / 8], [w(4), w(0)]); }
      for (let r = 0; r < 24; r++) {
        const C = [0, 1, 2, 3, 4].map((x) => [0, 5, 10, 15, 20].map((y) => A[x + y]).reduce(xor));
        for (let x = 0; x < 5; x++) { const d = xor(C[(x + 4) % 5], rot(C[(x + 1) % 5], 1)); for (let y = 0; y < 25; y += 5) A[x + y] = xor(A[x + y], d); }
        let x = 1, y = 0, cur = A[1]; for (let t = 0; t < 24; t++) { const nx = y, ny = (2 * x + 3 * y) % 5, k = nx + 5 * ny, was = A[k]; A[k] = rot(cur, ((t + 1) * (t + 2) / 2) % 64); cur = was; x = nx; y = ny; }
        for (let yy = 0; yy < 25; yy += 5) { const q = A.slice(yy, yy + 5); for (let xx = 0; xx < 5; xx++) { const n1 = q[(xx + 1) % 5], n2 = q[(xx + 2) % 5]; A[yy + xx] = [q[xx][0] ^ (~n1[0] & n2[0]), q[xx][1] ^ (~n1[1] & n2[1])]; } }
        A[0] = xor(A[0], RC[r]);
      }
    }
    const o = new Uint8Array(32); for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { o[i * 8 + k] = A[i][1] >>> (8 * k); o[i * 8 + 4 + k] = A[i][0] >>> (8 * k); } return o;
  }
  const ascii = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
  /* ERC-55: the capital letters are a checksum. An address in one case carries none */
  const eip55 = (a) => { const l = a.slice(2).toLowerCase(), h = hex(keccak256(ascii(l))); return "0x" + [...l].map((c, i) => (parseInt(h[i], 16) > 7 ? c.toUpperCase() : c)).join(""); };

  /* ---------- Bitcoin's two address alphabets ---------- */
  const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz", B32 = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
  function unb58(s) { let o = []; for (const c of s) { let k = B58.indexOf(c); if (k < 0) return null; o = o.map((x) => { k += x * 58; const r = k & 255; k >>= 8; return r; }); while (k) { o.push(k & 255); k >>= 8; } } for (const c of s) { if (c !== "1") break; o.push(0); } return Uint8Array.from(o.reverse()); }
  const b58c = (s) => { const b = unb58(s); if (!b || b.length < 5) return null; const d = b.slice(0, -4); return same(sha256(sha256(d)).slice(0, 4), b.slice(-4)) ? d : null; };
  function tob58(d) { const b = bytes(d, sha256(sha256(d)).slice(0, 4)); let o = [0]; for (const x of b) { let k = x; o = o.map((y) => { k += y * 256; const r = k % 58; k = Math.floor(k / 58); return r; }); while (k) { o.push(k % 58); k = Math.floor(k / 58); } } while (o.length && !o[o.length - 1]) o.pop(); for (const x of b) { if (x) break; o.push(0); } return o.reverse().map((x) => B58[x]).join(""); }
  const polymod = (v) => { let c = 1; for (const x of v) { const t = c >>> 25; c = ((c & 0x1ffffff) << 5) ^ x; [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3].forEach((g, i) => { if ((t >> i) & 1) c ^= g; }); } return c >>> 0; };
  const hrpX = (h) => [...[...h].map((c) => c.charCodeAt(0) >> 5), 0, ...[...h].map((c) => c.charCodeAt(0) & 31)];
  const bits = (v, from, to, pad) => { let a = 0, n = 0; const o = []; for (const x of v) { a = (a << from) | x; n += from; while (n >= to) { n -= to; o.push((a >> n) & ((1 << to) - 1)); } a &= (1 << n) - 1; } if (pad) { if (n) o.push((a << (to - n)) & ((1 << to) - 1)); } else if (n >= from || a) return null; return o; };
  /* BIP 173 and BIP 350: version 0 has the bech32 checksum, every later version bech32m */
  function unsegwit(s) { const at = s.lastIndexOf("1"), hrp = s.slice(0, at), d = [...s.slice(at + 1)].map((c) => B32.indexOf(c)); if (at < 1 || d.length < 7 || d.includes(-1) || s.length > 90) return null; const k = polymod([...hrpX(hrp), ...d]), ver = d[0], prog = bits(d.slice(1, -6), 5, 8, false);
    if (k !== (ver === 0 ? 1 : 0x2bc830a3) || ver > 16 || !prog || prog.length < 2 || prog.length > 40 || (ver === 0 && prog.length !== 20 && prog.length !== 32)) return null; return { hrp, ver, prog: Uint8Array.from(prog) }; }
  function segwit(ver, prog, hrp = "bc") { const d = [ver, ...bits(prog, 8, 5, true)], k = (polymod([...hrpX(hrp), ...d, 0, 0, 0, 0, 0, 0]) ^ (ver === 0 ? 1 : 0x2bc830a3)) >>> 0; return hrp + "1" + [...d, ...[0, 1, 2, 3, 4, 5].map((i) => (k >>> (5 * (5 - i))) & 31)].map((x) => B32[x]).join(""); }
  /* the addresses one key hash can have: 1…, bc1q… and 3… (P2SH-P2WPKH). The last two only exist for a compressed key */
  const forms = (h, ltc) => ({ p2pkh: tob58(bytes(ltc ? 48 : 0, h)), p2wpkh: segwit(0, h, ltc ? "ltc" : "bc"), p2sh: tob58(bytes(ltc ? 50 : 5, hash160(bytes(0, 20, h)))) });

  /* ---------- the other chains' alphabets, checksums and keys (0.7.41; each chain's rule and source: docs/address-check.md) ----------
     64-bit hashes and curve arithmetic use BigInt, made on first use: a browser without it (before 2020) still reads Bitcoin and Ethereum */
  const XB = "rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz", A32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567", swap = (t, a, b) => [...t].map((c) => b[a.indexOf(c)] || "?").join(""); /* the XRP Ledger's base58 has its own order of letters */
  const crc16 = (b) => { let c = 0; for (const x of b) { c ^= x << 8; for (let i = 0; i < 8; i++) c = c & 32768 ? ((c << 1) ^ 4129) & 65535 : (c << 1) & 65535; } return c; };
  const crc32 = (b) => { let c = -1; for (const x of b) { c ^= x; for (let i = 0; i < 8; i++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
  const un32 = (t) => { const d = [...t].map((c) => A32.indexOf(c)); return d.includes(-1) ? null : bits(d, 5, 8, false); };
  /* bech32 (1) or bech32m (2) of any length, its data as bytes: Cosmos, Cardano, Zcash */
  function bech(t) { const lo = t.toLowerCase(), at = lo.lastIndexOf("1"), hrp = lo.slice(0, at), d = [...lo.slice(at + 1)].map((c) => B32.indexOf(c)); if (at < 1 || d.length < 7 || d.includes(-1) || (t !== lo && t !== t.toUpperCase())) return null; const k = polymod([...hrpX(hrp), ...d]), v = k === 1 ? 1 : k === 0x2bc830a3 ? 2 : 0; return v ? { hrp, v, d: d.slice(0, -6), b: Uint8Array.from(bits(d.slice(0, -6), 5, 8, false) || []) } : null; }
  /* "prefix:data" with a 40-bit checksum: Kaspa and Bitcoin Cash */
  function cash(hrp, t) { const d = [...t].map((c) => B32.indexOf(c)), N = BigInt; if (d.length < 9 || d.includes(-1)) return null; let c = N(1); const G = ["0x98f2bc8e61", "0x79b76d99e2", "0xf33e5fb3c4", "0xae2eabe2a8", "0x1e4f43e470"].map(N); for (const x of [...[...hrp].map((y) => y.charCodeAt(0) & 31), 0, ...d]) { const t0 = Number(c >> N(35)); c = ((c & N("0x7ffffffff")) << N(5)) ^ N(x); G.forEach((g, i) => { if ((t0 >> i) & 1) c ^= g; }); } const b = c === N(1) && bits(d.slice(0, -8), 5, 8, false); return b ? Uint8Array.from(b) : null; }
  let big64 = null; /* the constants of SHA-512 and BLAKE2b: fractions of the square and cube roots of the first primes */
  function k64() {
    if (big64) return big64; const N = BigInt, M = (N(1) << N(64)) - N(1), pr = []; for (let n = 2; pr.length < 80; n++) if (pr.every((q) => n % q)) pr.push(n);
    const root = (n, k) => { let r = N(1) << N(Math.ceil(n.toString(2).length / k)); for (;;) { const q = (r * N(k - 1) + n / (k === 2 ? r : r * r)) / N(k); if (q >= r) return r; r = q; } };
    return (big64 = { N, M, K: pr.map((q) => root(N(q) << N(192), 3) & M), H: pr.slice(0, 8).map((q) => root(N(q) << N(128), 2) & M), ror: (x, n) => ((x >> N(n)) | (x << N(64 - n))) & M });
  }
  function sha512(m, iv) {
    const { N, M, K, H, ror } = k64(), b = new Uint8Array(((m.length + 144) >> 7) << 7), h = (iv || H).slice(), at = (i) => { let v = N(0); for (let j = 0; j < 8; j++) v = (v << N(8)) | N(b[i + j]); return v; }; b.set(m); b[m.length] = 128; new DataView(b.buffer).setUint32(b.length - 4, m.length * 8);
    for (let i = 0; i < b.length; i += 128) {
      const w = []; for (let j = 0; j < 80; j++) if (j < 16) w.push(at(i + j * 8)); else { const x = w[j - 15], y = w[j - 2]; w.push((w[j - 16] + (ror(x, 1) ^ ror(x, 8) ^ (x >> N(7))) + w[j - 7] + (ror(y, 19) ^ ror(y, 61) ^ (y >> N(6)))) & M); }
      const s = h.slice(); for (let j = 0; j < 80; j++) { const t1 = s[7] + (ror(s[4], 14) ^ ror(s[4], 18) ^ ror(s[4], 41)) + ((s[4] & s[5]) ^ ((s[4] ^ M) & s[6])) + K[j] + w[j], t2 = (ror(s[0], 28) ^ ror(s[0], 34) ^ ror(s[0], 39)) + ((s[0] & s[1]) ^ (s[0] & s[2]) ^ (s[1] & s[2])); s.pop(); s.unshift((t1 + t2) & M); s[4] = (s[4] + t1) & M; }
      s.forEach((x, j) => { h[j] = (h[j] + x) & M; });
    }
    return Uint8Array.from(h.flatMap((x) => [56, 48, 40, 32, 24, 16, 8, 0].map((n) => Number((x >> N(n)) & N(255)))));
  }
  function sha512_256(m) { const { N, H } = k64(), a5 = N("0xa5a5a5a5a5a5a5a5"), v = sha512(ascii("SHA-512/256"), H.map((x) => x ^ a5)), iv = []; for (let i = 0; i < 64; i += 8) iv.push(N("0x" + hex(v.slice(i, i + 8)))); return sha512(m, iv).slice(0, 32); }
  const SIG = ["0123456789abcdef", "ea489fd61c02b753", "b8c052fdae367194", "7931dcbe265a40f8", "905724afe1bc683d", "2c6a0b834d75fe19", "c51fed4a0763928b", "db7ec13950f4862a", "6fe9b308c2d714a5", "a2847615fb9e3cd0"];
  function blake2b(m) { /* 64 bytes, no key; up to one block, which is all an address needs */
    const { N, M, H, ror } = k64(), b = new Uint8Array(128), h = H.slice(), w = []; b.set(m); h[0] ^= N(0x01010040); for (let i = 0; i < 128; i += 8) { let v = N(0); for (let j = 7; j >= 0; j--) v = (v << N(8)) | N(b[i + j]); w.push(v); }
    const v = [...h, ...H]; v[12] ^= N(m.length); v[14] ^= M;
    const g = (a, c, d, e, x, y) => { v[a] = (v[a] + v[c] + x) & M; v[e] = ror(v[e] ^ v[a], 32); v[d] = (v[d] + v[e]) & M; v[c] = ror(v[c] ^ v[d], 24); v[a] = (v[a] + v[c] + y) & M; v[e] = ror(v[e] ^ v[a], 16); v[d] = (v[d] + v[e]) & M; v[c] = ror(v[c] ^ v[d], 63); };
    for (let r = 0; r < 12; r++) { const o = [...SIG[r % 10]].map((c) => w[parseInt(c, 16)]); [[0, 4, 8, 12], [1, 5, 9, 13], [2, 6, 10, 14], [3, 7, 11, 15], [0, 5, 10, 15], [1, 6, 11, 12], [2, 7, 8, 13], [3, 4, 9, 14]].forEach((q, i) => g(...q, o[2 * i], o[2 * i + 1])); }
    return Uint8Array.from(h.flatMap((x, i) => { const y = x ^ v[i] ^ v[i + 8]; return [0, 8, 16, 24, 32, 40, 48, 56].map((n) => Number((y >> N(n)) & N(255))); }));
  }
  /* Can these 32 bytes be a public key? ed: an Ed25519 point (RFC 8032); sr: a Ristretto one (RFC 9496), the kind Polkadot's wallets make.
     "No" is certain. "Yes" is not: about half of all hashes pass the first test and one in sixteen the second */
  function point(b) {
    const N = BigInt, one = N(1), P = (one << N(255)) - N(19), mod = (x) => ((x % P) + P) % P, pow = (x, e) => { let r = one; for (x = mod(x); e > N(0); e >>= one) { if (e & one) r = (r * x) % P; x = (x * x) % P; } return r; }, inv = (x) => pow(x, P - N(2)), D = mod(N(-121665) * inv(N(121666))), I = pow(N(2), (P - one) / N(4));
    const root = (u, v) => { const v3 = mod(v * v * v), r = mod(u * v3 * pow(u * v3 * v3 * v, (P - N(5)) / N(8))), c = mod(v * r * r); return c === mod(u) ? r : c === mod(-u) ? mod(r * I) : null; }, le = N("0x" + hex(Uint8Array.from(b).reverse()));
    const y = le & ((one << N(255)) - one), ed = root(y * y - one, D * y * y + one) !== null; let sr = false;
    if (le < P && !(le & one)) { const ss = mod(le * le), u1 = mod(one - ss), u2 = mod(one + ss), v = mod(-D * u1 * u1 - u2 * u2), q = root(one, v * u2 * u2); if (q !== null) { const dx = mod(q * u2), dy = mod(q * dx * v), x0 = mod(N(2) * le * dx), x = x0 & one ? P - x0 : x0, y1 = mod(u1 * dy); sr = y1 !== N(0) && !(mod(x * y1) & one); } }
    return { ed, sr };
  }

  /* ---------- reading what was pasted ---------- */
  /* true for anything that could be a private key, a recovery phrase or a part of one, on any of these chains. Checked before
     everything else; a text that is no address and could be a secret counts as one */
  const RUN = "(?:^|[^A-Za-z0-9])", END = "(?![A-Za-z0-9])", C58 = "[1-9A-HJ-NP-Za-km-z]";
  const KEYS = [/\b(?:[xyztuvYZk]prv|dgpv|Ltpv|Mtpv|drkv)[1-9A-HJ-NP-Za-km-z]{8,}/, /\b(?:nsec1|suiprivkey1|secret-(?:extended-)?(?:spending-)?key-)[a-z0-9-]{8,}/i, /PRIVATE KEY|"(?:ciphertext|encoded|secretPhrase|secretSeed|secret_?key|private_?key|seed|cborHex|mnemonic|privkey|sk)"\s*:|mnemonic/i, /* extended keys, Nostr, Sui, Zcash; wallet files */
    /-priv-0x[0-9a-f]{8,}/i, /\b[a-z0-9]+_x?sk1[a-z0-9]{12,}/i, /\b(?:edsk|spsk|p2sk|BLsk|mdsk|edesk|spesk|p2esk|BLesk|mdesk)[1-9A-HJ-NP-Za-km-z]{20,}/, /\b(?:ed25519|secp256k1|ml-dsa-65):[1-9A-HJ-NP-Za-km-z]{60,}/, /* Aptos, Cardano, Tezos, NEAR */
    /(?:^|[^A-Za-z0-9])S[A-Z2-7]{55}(?![A-Za-z0-9])/, /(?:^|[^A-Za-z0-9])s[1-9A-HJ-NP-Za-km-z]{25,31}(?![A-Za-z0-9])/, /(?:^|\s)\/{2}[A-Za-z0-9]/, /(?:\b\d{1,3}\b[\s,]+){15}/, /* Stellar, XRP Ledger, Polkadot's derivation paths, a list of bytes (Solana) */
    new RegExp(`${RUN}(?:${C58}{51,53}|6P${C58}{56}|${C58}{80,92})${END}`), /(?:^|[^A-Za-z0-9+/=])(?:[A-Za-z0-9+/]{43}=|[A-Za-z0-9+/]{86}==)(?![A-Za-z0-9+/=])/]; /* WIF of every chain, BIP 38, a 64-byte key in base58 (Solana) or base64 (Algorand) */
  function secret(raw) {
    const s = raw.normalize ? raw.normalize("NFKC") : raw, t = s.trim(), one = t.replace(/^["'`]+|["'`,;.]+$/g, "");
    if (KEYS.some((x) => x.test(s))) return true;
    if (/^S[1-9A-HJ-NP-Za-km-z]{21}(?:[1-9A-HJ-NP-Za-km-z]{8})?$/.test(one)) return true; /* mini private key */
    if ((s.match(/(?:^|[^0-9])\d{6}(?![0-9])/g) || []).length > 3) return true; /* eight groups of six digits: the XRP Ledger's secret numbers */
    const words = s.split(/[^A-Za-z0-9\u00c0-\u024f]+/).filter((w) => /^\d{0,2}[A-Za-z\u00c0-\u024f]{3,8}\d{0,2}$/.test(w)).length, held = address(s) || (find(s) || { err: 1 }).err === undefined;
    if (words >= (held ? 11 : 4)) return true; /* four short words or more: a recovery phrase, or part of one (they have 12 to 34) */
    if ((s.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) || []).length >= 6 && !held) return true; /* a phrase in Chinese, Japanese or Korean */
    const h = one.replace(/^0x/i, "").replace(/\s+/g, "");
    if (/^[0-9a-f]{48,}$/i.test(h) && !pubkey(h)) return true; /* 64 characters: a private key, a transaction ID or another chain's address; none is worth the risk */
    if (!/:\/\//.test(s) && /(?:^|[^0-9a-z])(?:0x)?[0-9a-f]{64}(?![0-9a-z])/i.test(s.replace(/(^|[^0-9a-z])(?:-1|0):[0-9a-f]{64}(?![0-9a-z])/gi, "$1"))) return true; /* the same inside a sentence ("0:…" is TON's own form) */
    if (/^[A-Za-z0-9+/]{44}$/.test(one) && /[+/]/.test(one) && !held) return true; /* a key with its scheme byte in base64 (Sui's older files) */
    return false;
  }
  const pubkey = (h) => (/^0[23][0-9a-f]{64}$/i.test(h) || /^04[0-9a-f]{128}$/i.test(h) ? h.toLowerCase() : null);
  /* the address inside a longer text: a wallet's "bitcoin:…?amount=" or an explorer's link */
  function address(s) { const m = /(?:^|[^A-Za-z0-9])(0x[0-9a-fA-F]{40}|(?:bc1|BC1)[a-zA-Z0-9]{8,87}|[13][1-9A-HJ-NP-Za-km-z]{25,34})(?![A-Za-z0-9])/.exec(s); return m ? m[1] : ""; }
  const pieces = (s) => { const o = []; for (const w of s.split(/[^\x21-\x7e]+|["'`<>()[\]{},;|\\]+/)) { const x = w.replace(/[.:!]+$/, ""); if (!x) continue; o.push(x); if (/[:/?&=#]/.test(x)) o.push(...x.split(/[/?&=#]+/), ...x.split(/[:/?&=#]+/)); } return o.filter((x) => x.length > 4); };
  const find = (s) => { for (const x of pieces(s)) { const r = read(x); if (r && (!r.err || r.stop)) return r; } return null; };

  /* the version byte of a base58 address: its chain and kind. 5 is Bitcoin's and, in its old form, Litecoin's too */
  const V21 = { 0: ["btc", "p2pkh"], 48: ["ltc", "p2pkh"], 50: ["ltc", "p2sh"], 30: ["doge", "p2pkh"], 22: ["doge", "p2sh"], 76: ["dash", "p2pkh"], 16: ["dash", "p2sh"], 65: ["trx", "trx"] };
  const TZ = { "06a19f": "tz1", "06a1a1": "tz2", "06a1a4": "tz3", "06a1a6": "tz4", "06a1a9": "tz5", "025a79": "KT1", "067c75": "sr1" };
  const OWN = ["xdc", "gno", "sei", "etc", "cro", "mantle", "okb"]; /* the page's "own": the short names of ethereum-lists/chains */
  const evm = (a) => { if (/[a-f]/.test(a.slice(2)) && /[A-F]/.test(a) && eip55(a) !== a) return { err: "typo" }; const x = eip55(a); return { chain: "eth", type: /^0x0{39,40}[01]?$/.test(x) || /^0x0{36}dead$/i.test(x) ? "burn" : "eth", addr: x }; };
  /* one piece of text: {chain, type, addr, h?} · {pick: [the same text on two chains]} · {err} · null when it has none of these forms */
  function read(t) {
    let b, d; const B = /^[1-9A-HJ-NP-Za-km-z]+$/.test(t), lo = t.toLowerCase();
    if (/^0x[0-9a-fA-F]{40}$/.test(t)) return evm(t);
    /* a chain's own way to write an EVM address: xdc…, or Safe's "gno:0x…". It is that chain's address, which is not looked up here, never Ethereum's (0.7.41) */
    if ((d = /^(?:xdc|([a-z]{2,9}):0x)([0-9a-f]{40})$/i.exec(t)) && OWN.includes((d[1] || "xdc").toLowerCase())) { const x = evm("0x" + (d[1] ? d[2] : d[2].toLowerCase())); return x.err ? x : { ...x, chain: (d[1] || "xdc").toLowerCase(), type: x.type === "burn" ? "burn" : "own" }; }
    if (/^bitcoincash:[13]/i.test(t)) { d = b58c(t.slice(12)); return d && d.length === 21 && (d[0] === 0 || d[0] === 5) ? { chain: "bch", type: d[0] ? "script" : "bch", addr: t.slice(12) } : { err: "typo" }; } /* its old form, the same letters as Bitcoin's */
    if (/^(?:ronin|ron|ecash|xec|bitcoin-?sv|bsv|bitcoin-?gold|btg|digibyte|dgb|celo|linea|scr|zksync|blast|bera|sonic|harmony|fuse|kaia|klay|astr|ftm|metis-andromeda|boba|moonbeam|mbeam):./i.test(t)) return { err: "other", stop: true }; /* names a chain that has no page here to answer from */
    if (/^(?:bc|ltc)1[a-z0-9]{8,87}$/i.test(t)) {
      if (t !== lo && t !== t.toUpperCase()) return { err: "typo" };
      const w = unsegwit(lo), chain = lo[0] === "b" ? "btc" : "ltc"; if (!w) return { err: "typo" };
      if (w.ver === 0) return { chain, type: w.prog.length === 20 ? "p2wpkh" : "p2wsh", addr: lo, h: w.prog };
      return w.ver === 1 && w.prog.length === 32 ? { chain, type: "p2tr", addr: lo, h: w.prog } : { err: "future" };
    }
    if (/^(?:tb|bcrt|tltc|tmweb|addr_test|textest|ztestsapling|utest)1[a-z0-9]{8,}$/.test(lo) || /^(?:kaspatest|kaspadev|bchtest|bchreg):[a-z0-9]{20,}$/.test(lo)) return { err: "testnet" };
    if (/^(?:ltcmweb|cosmos|addr|stake|tex)1[a-z0-9]{6,}$/.test(lo)) {
      const w = bech(t), k = w && w.hrp; if (!w) return { err: "typo" };
      if (k === "ltcmweb") return w.d[0] === 0 && (bits(w.d.slice(1), 5, 8, false) || []).length === 66 ? { chain: "ltc", type: "mweb", addr: lo } : { err: "typo" };
      if (k === "cosmos") return w.v === 1 && (w.b.length === 20 || w.b.length === 32) ? { chain: "atom", type: "atom", addr: lo } : { err: "typo" };
      if (k === "tex") return w.v === 2 && w.b.length === 20 ? { chain: "zec", type: "p2pkh", addr: tob58(bytes(28, 184, w.b)) } : { err: "typo" };
      const kind = w.b[0] >> 4; return w.v === 1 && (k === "stake" ? w.b.length === 29 : w.b.length > 28) ? ((w.b[0] & 15) === 1 ? { chain: "ada", type: kind & 1 ? "script" : "ada", addr: lo } : { err: "testnet" }) : { err: "typo" };
    }
    if (/^(?:kaspa:|bitcoincash:)?[qprz][02-9ac-hj-np-z]{40,64}$/.test(lo) && (t === lo || t === t.toUpperCase())) {
      const [pre, x] = lo.includes(":") ? lo.split(":") : [lo.length > 50 ? "kaspa" : "bitcoincash", lo]; b = cash(pre, x);
      if (b && pre === "kaspa") return b[0] === 0 && b.length === 33 ? { chain: "kas", type: "kas", addr: x } : b[0] === 1 && b.length === 34 ? { chain: "kas", type: "kas", addr: x } : b[0] === 8 && b.length === 33 ? { chain: "kas", type: "script", addr: x } : { err: "typo" };
      if (b) return { chain: "bch", type: (b[0] >> 3) & 1 ? "script" : "bch", addr: x }; if (lo.includes(":")) return { err: "typo" };
    }
    if (/^(?:kaspa|bitcoincash):/.test(lo)) return { err: "typo" };
    if ((d = /^(0|-1):([0-9a-fA-F]{64})$/.exec(t))) return { chain: "ton", type: "ton", addr: d[1] + ":" + d[2].toLowerCase() };
    if (/^[A-Za-z0-9+/_-]{48}$/.test(t)) {
      b = Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
      if (crc16(b.slice(0, 34)) === ((b[34] << 8) | b[35]) && (b[0] & 63) === 17) return b[0] & 128 ? { err: "testnet" } : b[1] === 0 || b[1] === 255 ? { chain: "ton", type: "ton", addr: (b[1] ? "-1:" : "0:") + hex(b.slice(2, 34)) } : { err: "typo" };
      if (/^[EUk0][Qf]/.test(t) && !B) return { err: "typo" };
    }
    if (/^(?:[GC][A-Z2-7]{55}|M[A-Z2-7]{68})$/.test(t)) { b = un32(t); return b && b.length > 34 && [48, 16, 96].includes(b[0]) && crc16(b.slice(0, -2)) === (b[b.length - 2] | (b[b.length - 1] << 8)) ? { chain: "xlm", type: t[0] === "C" ? "script" : "xlm", addr: t } : { err: "typo" }; }
    if (/^[A-Z2-7]{58}$/.test(t)) { b = un32(t); return b && same(sha512_256(b.slice(0, 32)).slice(-4), b.slice(32)) ? { chain: "algo", type: "algo", addr: t, on: point(b.slice(0, 32)).ed } : { err: "typo" }; }
    if (/^Q[0-9a-fA-F]{78}$/.test(t)) { b = unhex(lo.slice(1)); return same(sha256(b.slice(0, 35)).slice(-4), b.slice(35)) ? { chain: "qrl", type: "qrl", addr: t } : { err: "typo" }; }
    if (/^0\.0\.[1-9]\d{0,11}(?:-[a-z]{5})?$/.test(t)) return { chain: "hbar", type: "hbar", addr: t };
    if (/^(?:[a-z0-9]+[-_.])*[a-z0-9]+\.(?:near|tg)$/.test(t) && t.length < 65) return { chain: "near", type: "near", addr: t };
    if (/^r[1-9A-HJ-NP-Za-km-z]{24,34}$/.test(t)) { d = b58c(swap(t, XB, B58)); return d && d.length === 21 && d[0] === 0 ? { chain: "xrp", type: "xrp", addr: t } : { err: "typo" }; }
    if (/^[XT][1-9A-HJ-NP-Za-km-z]{45,47}$/.test(t) && (d = b58c(swap(t, XB, B58))) && d.length === 31) return d[0] === 5 && d[1] === 68 ? { chain: "xrp", type: "xrp", addr: swap(tob58(bytes(0, d.slice(2, 22))), B58, XB) } : { err: "testnet" };
    if (!B || t.length < 25 || t.length > 120) return null;
    b = unb58(t);
    if (b.length === 32) { const ones = (t.match(/1/g) || []).length > 9, k = point(b); return { chain: "sol", type: ones ? "system" : k.ed ? "sol" : "script", addr: t }; }
    if (t.length < 38) {
      d = b58c(t); if (!d) return /^(?:[13LMDA97XT]|t[13]|tz[1-6]|KT1|sr1)/.test(t) ? { err: "typo" } : null;
      if (d.length === 21) { const h = d.slice(1), v = V21[d[0]]; return d[0] === 5 ? { pick: [{ chain: "btc", type: "p2sh", addr: t, h }, { chain: "ltc", type: "p2sh", addr: tob58(bytes(50, h)), h }] } : v ? { chain: v[0], type: v[1], addr: t, h } : { err: [111, 196, 113, 58, 140, 19].includes(d[0]) ? "testnet" : "other" }; }
      const x = hex(d); if (d.length === 22) return /^1cb[8d]/.test(x) ? { chain: "zec", type: x[3] === "8" ? "p2pkh" : "p2sh", addr: t } : { err: /^1d25|^1cba/.test(x) ? "testnet" : "other" };
      return d.length === 23 && TZ[x.slice(0, 6)] ? { chain: "xtz", type: /^(?:KT1|sr1)/.test(t) ? "script" : t.slice(0, 3) === "tz5" ? "pq" : "xtz", addr: t } : { err: "other" };
    }
    if (/^(?:Ae2|DdzFF)/.test(t)) { const n = b[4], q = b.slice(5, 5 + n), e = b.slice(5 + n); return b[0] === 130 && b[1] === 216 && b[2] === 24 && b[3] === 88 && e[0] === 26 && ((e[1] << 24) | (e[2] << 16) | (e[3] << 8) | e[4]) >>> 0 === crc32(q) ? { chain: "ada", type: "ada", addr: t } : b[2] === 24 && b[3] < 88 ? { chain: "ada", type: "ada", addr: t } : { err: "typo" }; }
    if (b.length === 35 && b[0] < 64) {
      const x = b.slice(1, 33); if (!same(blake2b(bytes(ascii("SS58PRE"), b.slice(0, 33))).slice(0, 2), b.slice(33))) return { err: "typo" };
      const chain = { 0: "dot", 2: "ksm", 42: "tao" }[b[0]], tag = String.fromCharCode(...x.slice(0, 4)), k = point(x); if (!chain) return { err: "other" };
      return { chain, type: /^(?:modl|para|sibl)$/.test(tag) ? "script" : x.slice(20).every((y) => y === 238) || !(k.ed || k.sr) ? "hash" : "sub", addr: t };
    }
    return null;
  }
  /* {chain, type, addr, …} | {pick: [two of them]} | {err, may?}. err: empty, secret, xpub, typo, testnet, future, name, shield, other.
     may: 64 hexadecimal digits look the same as a private key and as an Aptos, Sui or NEAR address: the box is cleared and the reader says which (as) */
  function parse(raw, as) {
    const s = String(raw || "").replace(/[\u200b-\u200f\u2060\ufeff]/g, "").trim(); if (!s) return { err: "empty" };
    const x64 = /^(0x)?([0-9a-f]{64})$/i.exec(s), link = /:\/\/[^\s]*?\b(aptos|sui|near)[^\s]*?[/=](?:0x)?([0-9a-f]{64})(?![0-9a-z])/i.exec(s);
    if (x64 && as) return wide(as, x64[2]);
    if (link && !/\/(?:tx|txn|txblock|transactions?)\//i.test(s)) return wide({ aptos: "apt", sui: "sui", near: "near" }[link[1].toLowerCase()], link[2]);
    /* some wallets show an address in groups, and a copy keeps the spaces or the line breaks: read without them (0.7.41). Groups of letters look like
       words, so a whole text whose checksum holds is read before it is taken for a recovery phrase, which has none of these forms */
    const one = s.replace(/\s+/g, ""), gap = one !== s && /^[\x21-\x7e]{20,130}$/.test(one) && /\d/.test(one), w = gap && !secret(one) ? read(one) : null; if (w && !w.err && !/^(?:eth|sol|near|hbar|apt|sui)$/.test(w.chain || (w.pick ? "btc" : "eth"))) return w;
    if (secret(s) || (gap && secret(one))) return { err: "secret", ...(x64 ? { may: x64[1] ? ["apt", "sui"] : ["near", "apt", "sui"] } : {}) };
    if (/\b(?:[xyztuvYZk]pub|dgub|Ltub|Mtub|drkp)[1-9A-HJ-NP-Za-km-z]{20,}|\b(?:uview|zxviews)1[a-z0-9]{20,}/.test(s)) return { err: "xpub" };
    const pk = pubkey(s.replace(/^0x/i, "")); if (pk) return { chain: "btc", type: "key", key: pk, h: hash160(unhex(pk)) };
    const s2 = s.replace(/(^|[^A-Za-z0-9])0X(?=[0-9a-fA-F]{40}(?![0-9A-Za-z]))/, "$10x"), hit = find(s2); if (hit) return hit;
    if (w && !w.err && !/^(?:near|hbar)$/.test(w.chain)) return w;
    const all = pieces(s2), bad = all.map(read).find((x) => x && x.err); if (bad && !(gap && bad.err === "typo")) return bad;
    const a = address(s2), r = a && read(a); if (r && !r.err) return r; if (gap && !/[^\sA-Za-z0-9:_+/=-]/.test(s2)) return { err: "space" }; if (r) return r; if (bad) return bad;
    return { err: /^[^\s/]+\.(?:eth|sol|bnb|ton|trx|xrp|sui|apt|algo|btc|ada|tez|xlm|crypto|wallet|base)$/i.test(s) ? "name" : /^(?:tb1|bcrt1)|^[mn2][1-9A-HJ-NP-Za-km-z]{25,34}$/i.test(s) ? "testnet" : /^(?:zs1|u1)[a-z0-9]{40,}$/i.test(s) ? "shield"
      : /^0x[0-9a-f]*$/i.test(s) || /^[A-Za-z0-9:]{2,}(?:\u2026|\.{2,}|\*{2,})[A-Za-z0-9]{2,}$/.test(s) || /^(?:bc1|ltc1|cosmos1|addr1|stake1|kaspa:|bitcoincash:|[EU]Q[A-Za-z0-9_-]{20,}$|[GC][A-Z2-7]{40,}$|Q[0-9a-f]{30,}$)/i.test(s) || /^[1-9A-HJ-NP-Za-km-z]{22,49}$/.test(s) ? "typo" : "other" };
  }
  const wide = (as, h) => { const x = h.toLowerCase(), b = unhex(x); return as === "near" ? { chain: "near", type: point(b).ed ? "implicit" : "script", addr: x } : as === "sui" ? { chain: "sui", type: "sui", addr: "0x" + x } : { chain: "apt", type: /^0{63}/.test(x) ? "system" : "apt", addr: "0x" + x }; };

  /* ---------- the sources ----------
     Each is asked once, with a time limit, without cookies, cache or referrer. An answer counts only in the exact form its
     documentation gives; anything else is a failure with a reason: "slow", "busy" (429), "down" or "odd" (another form) */
  const WAIT = 9000, BTC = [["mempool.space", "https://mempool.space/api"], ["blockstream.info", "https://blockstream.info/api"]],
    ETH = [["PublicNode", "https://ethereum-rpc.publicnode.com"], ["Pocket Network", "https://eth.api.pocket.network"]],
    NETS = [["BNB Chain", 56, "https://bsc-rpc.publicnode.com"], ["Base", 8453, "https://base-rpc.publicnode.com"], ["Arbitrum One", 42161, "https://arbitrum-one-rpc.publicnode.com"], ["Polygon", 137, "https://polygon-bor-rpc.publicnode.com"], ["OP Mainnet", 10, "https://optimism-rpc.publicnode.com"], ["Avalanche", 43114, "https://avalanche-c-chain-rpc.publicnode.com"]];
  /* the other chains' services (0.7.41). SoChain also answers one question about Bitcoin: did an early payment show this key? */
  const LTC = [["Litecoin Space", "https://litecoinspace.org/api"]], SO = "https://sochain.com/api/v3", XRP = "https://xrplcluster.com/", TRON = [["TronGrid", "https://api.trongrid.io"], ["PublicNode", "https://tron-rpc.publicnode.com"]], TON = "https://toncenter.com/api/v2", APT = [["Aptos Labs", "https://api.mainnet.aptoslabs.com/v1"], ["PublicNode", "https://aptos-rest.publicnode.com/v1"]],
    XTZ = "https://api.tzkt.io/v1", DASH = ["https://chainz.cryptoid.info/dash/api.dws", "https://dash-rpc.publicnode.com"], ATOM = "https://cosmos-rest.publicnode.com/cosmos", ALGO = "https://mainnet-idx.4160.nodely.dev/v2", NEAR = "https://near.api.pocket.network";
  const HOSTS = [...new Set([...BTC, ...ETH, ...NETS.map((n) => [n[0], n[2]]), ...LTC, ...TRON, ...APT, ...[SO, XRP, TON, XTZ, ...DASH, ATOM, ALGO, NEAR].map((u) => ["", u])].map((x) => new URL(x[1]).origin))];
  const fail = (why) => Object.assign(new Error(why), { why });
  async function ask(io, url, body, miss) { /* miss: a 404 whose text says "no such account" is an answer */
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), Math.max(1, Math.min(io.wait || WAIT, (io.end || Infinity) - Date.now())));
    try {
      let r; try { r = await io.fetch(url, { method: body ? "POST" : "GET", ...(body ? { body: JSON.stringify(body), headers: { "content-type": "application/json" } } : {}), signal: ac.signal, credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", mode: "cors" }); } catch (e) { throw fail(ac.signal.aborted ? "slow" : "down"); }
      if (r.status === 429 || r.status === 430 || r.status === 402) throw fail("busy");
      if (!r.ok && !(miss && r.status === 404)) throw fail(r.status >= 500 || r.status === 403 ? "down" : "odd");
      try { return await r.json(); } catch (e) { throw fail(ac.signal.aborted ? "slow" : "odd"); }
    } finally { clearTimeout(t); }
  }
  const nat = (x) => Number.isInteger(x) && x >= 0, want = (ok) => { if (!ok) throw fail("odd"); };
  /* one Esplora server's counts for an address or a script: received, spent (blocks and waiting transactions together), balance */
  async function stats(io, base, path, id) {
    const d = await ask(io, `${base}/${path}/${id}`), c = d && d.chain_stats, m = d && d.mempool_stats, K = ["funded_txo_count", "funded_txo_sum", "spent_txo_count", "spent_txo_sum", "tx_count"];
    want(c && m && K.every((k) => nat(c[k]) && nat(m[k])) && (d.address === id || d.scripthash === id) && c.spent_txo_count <= c.funded_txo_count);
    return { n: c.tx_count + m.tx_count, got: c.funded_txo_count + m.funded_txo_count, spent: c.spent_txo_count + m.spent_txo_count, bal: c.funded_txo_sum - c.spent_txo_sum + m.funded_txo_sum - m.spent_txo_sum, wait: !c.spent_txo_count && m.spent_txo_count > 0 };
  }
  /* SoChain's summary in the same form; p2pk: it lists an early payment that holds the key itself. An address it has never seen is a 404 with a reason */
  const coins = (x) => { want(/^\d+(?:\.\d+)?$/.test(x)); return Math.round(parseFloat(x) * 1e8); };
  async function soch(io, net, id) {
    const d = await ask(io, `${SO}/address_summary/${net}/${id}`), a = d && d.data; want(d.status === "success" && a && nat(a.txs_sent) && nat(a.txs_received) && nat(a.txs_total) && typeof a.has_p2pk === "boolean");
    return { n: a.txs_total, got: a.txs_received, spent: a.txs_sent, bal: coins(a.confirmed_balance), wait: false, p2pk: a.has_p2pk };
  }
  const sotip = async (io, net) => { const d = await ask(io, `${SO}/network_info/${net}`); want(d && d.data && nat(d.data.block_count)); return d.data.block_count; };
  const tip = async (io, base) => { const n = await ask(io, `${base}/blocks/tip/height`); want(nat(n) && n > 900000); return n; };
  /* When only one source is left, nothing shows whether it has fallen behind: its newest block's own time does (three hours for
     Bitcoin, fifteen minutes for Ethereum). "Not visible" is never said from a source that fails this */
  async function fresh(io, chain, base) {
    const now = Date.parse(io.now()) / 1000;
    if (base === SO) { const n = await sotip(io, chain), d = await ask(io, `${SO}/block/${chain}/${n}`); want(d && d.data && nat(d.data.time)); return Math.abs(now - d.data.time) < 5400; }
    if (chain === "btc" || chain === "ltc") { const l = await ask(io, `${base}/blocks`); want(Array.isArray(l) && l[0] && nat(l[0].timestamp)); return Math.abs(now - l[0].timestamp) < 10800; }
    const d = await ask(io, base, { jsonrpc: "2.0", id: 1, method: "eth_getBlockByNumber", params: ["latest", false] }), t = d && d.result && parseInt(d.result.timestamp, 16); want(nat(t)); return Math.abs(now - t) < 900;
  }
  const settled = async (io, chain, rs, list) => { const f = rs.filter((r) => r.ok && !r.old); if (f.length !== 1) return f.length > 1; const u = list[rs.indexOf(f[0])][1]; try { if (await fresh(io, u === SO ? "LTC" : chain, u)) return true; } catch (e) { /* not shown to be up to date */ } f[0].old = true; return false; };
  /* a JSON-RPC batch: the answers by id, each checked; chain: the network's own number, so a wrong network is never read */
  async function rpc(io, url, chain, addr, more) {
    const m = [["eth_chainId", []], ["eth_getTransactionCount", [addr, "latest"]], ["eth_getCode", [addr, "latest"]], ["eth_getBalance", [addr, "latest"]], ...(more ? [["eth_blockNumber", []]] : [])];
    const d = await ask(io, url, m.map(([method, params], i) => ({ jsonrpc: "2.0", id: i + 1, method, params })));
    if (d && !Array.isArray(d) && d.error) throw fail(/limit|too many/i.test(JSON.stringify(d.error)) ? "busy" : "odd");
    want(Array.isArray(d)); const v = m.map((_, i) => d.find((x) => x && x.id === i + 1)), bad = v.find((x) => x && x.error);
    if (bad) throw fail(/limit|too many/i.test(JSON.stringify(bad.error)) ? "busy" : "odd");
    want(v.every((x) => x && typeof x.result === "string" && /^0x[0-9a-f]*$/i.test(x.result)) && parseInt(v[0].result, 16) === chain && v[1].result.length > 2 && v[3].result.length > 2);
    const code = v[2].result.toLowerCase(), deleg = /^0xef0100[0-9a-f]{40}$/.test(code);
    return { nonce: parseInt(v[1].result, 16), deleg, contract: code !== "0x" && !deleg, bal: v[3].result, block: more ? parseInt(v[4].result, 16) : 0 };
  }
  /* asks several sources at once: [{name, ok, why, ...answer}], in their order; never rejects */
  const all = (list) => until(list, () => false);
  /* the same, but once an answer passes the test the others get only hold more milliseconds (then they stay "late") */
  const until = (list, test, hold = 0) => new Promise((done) => { const out = list.map(([name]) => ({ name, ok: false, why: "late" })); let n = 0; if (!list.length) done(out); list.forEach(([name, p], i) => p.then((v) => { out[i] = { name, ok: true, v }; if (test(v, i)) hold ? setTimeout(() => done(out.slice()), hold) : done(out.slice()); }, (e) => { out[i] = { name, ok: false, why: e.why || "down" }; }).then(() => { if (++n === list.length) done(out.slice()); })); });

  /* ---------- the scripts a spend publishes ---------- */
  const pushes = (h) => { const b = unhex(h), o = []; for (let i = 0; i < b.length;) { const op = b[i++]; let n = 0; if (op >= 1 && op <= 75) n = op; else if (op === 76) n = b[i++]; else if (op === 77) { n = b[i] | (b[i + 1] << 8); i += 2; } else if (op === 78) { n = b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24); i += 4; } if (n > 0) { if (i + n > b.length) return o; o.push(b.slice(i, i + n)); i += n; } } return o; };
  const isKey = (b) => (b.length === 33 && (b[0] === 2 || b[0] === 3)) || (b.length === 65 && b[0] === 4);
  /* the public keys one input shows, given the address it spends; checked against the address, so a wrong answer cannot pass.
     null: this input does not match the address */
  function inputKeys(p, vin) {
    const w = (vin.witness || []).map(unhex), sig = pushes(vin.scriptsig || "");
    if (p.type === "p2pkh") { const k = sig[sig.length - 1]; return k && same(hash160(k), p.h) ? [hex(k)] : null; }
    if (p.type === "p2wpkh") return w.length === 2 && same(hash160(w[1]), p.h) ? [hex(w[1])] : null;
    const script = (sc) => { const ks = pushes(hex(sc)).filter(isKey), more = [...sig, ...w].filter(isKey); return [...new Set([...ks, ...more].map(hex))]; };
    if (p.type === "p2wsh") { const sc = w[w.length - 1]; return sc && same(sha256(sc), p.h) ? script(sc) : null; }
    if (p.type === "p2sh") {
      const r = sig[sig.length - 1]; if (!r || !same(hash160(r), p.h)) return null;
      if (r.length === 22 && r[0] === 0 && r[1] === 20) return w.length === 2 && same(hash160(w[1]), r.slice(2)) ? [hex(w[1])] : null;
      if (r.length === 34 && r[0] === 0 && r[1] === 32) { const sc = w[w.length - 1]; return sc && same(sha256(sc), r.slice(2)) ? script(sc) : null; }
      return script(r);
    }
    return null;
  }
  /* the newest spends from an address and the keys they show: {tx, keys} or null when none is in the pages read */
  async function spend(io, base, p, pages = 3) {
    let last = "", seen = null;
    for (let k = 0; k < pages; k++) {
      const l = await ask(io, `${base}/address/${p.addr}/txs${last ? "/chain/" + last : ""}`); want(Array.isArray(l) && l.every((t) => /^[0-9a-f]{64}$/.test(t.txid) && Array.isArray(t.vin)));
      for (const t of l) for (const v of t.vin) if (v.prevout && v.prevout.scriptpubkey_address === p.addr) { const ks = inputKeys(p, v); if (ks) { if (ks.length) return { tx: t.txid, keys: ks }; seen = seen || { tx: t.txid, keys: [] }; } }
      const conf = l.filter((t) => t.status && t.status.confirmed); if (conf.length < 25) break; last = conf[conf.length - 1].txid;
    }
    return seen;
  }

  /* ---------- the answers ----------
     k: what we found (the page's words are chosen by it); vis: true (visible), false (not visible in what we checked) or null
     (no answer, or a contract). A key once public stays public, so one source that shows it is enough; "not visible" is said
     only with what was asked, when and which part went unanswered (skip) */
  const GENESIS = "04678afdb0fe5548271967f1a67130b7105cd6a828e03909a67962e0ea1f61deb649f6bc3f4cef38c4f35504e51ec112de5c384df7ba0b8d578a4c702b6bf11d5f"; /* block 0's key, in Bitcoin Core's chainparams.cpp */
  const p2pk = (key) => hex(sha256(bytes(key.length / 2, unhex(key), 172))); /* Esplora's name for a script: its SHA-256 */
  const best = (rs) => rs.filter((r) => r.ok).sort((a, b) => (b.v.block || b.v.n) - (a.v.block || a.v.n))[0];

  /* Bitcoin, and Litecoin with the same rules: two Esplora servers there, one and SoChain here */
  async function btc(io, p) {
    const ltc = p.chain === "ltc", list = ltc ? [LTC[0], ["SoChain", SO]] : BTC, count = (b, a) => (b === SO ? soch(io, "LTC", a) : stats(io, b, "address", a));
    const done = (r) => ({ chain: p.chain, type: p.type, block: Math.max(0, ...(r.src || []).map((x) => (x.ok && x.v.tip) || 0)), at: io.now(), skip: [], ...r });
    const at = (b, f) => Promise.all([f, (b === SO ? sotip(io, "LTC") : tip(io, b)).catch(() => 0)]).then(([v, h]) => ({ ...v, tip: h }));
    /* a source that names no block, or is more than two blocks behind the other (Litecoin's come four times as fast), says too little about "nothing spent" */
    const age = (rs) => { const h = Math.max(...rs.map((r) => (r.ok ? r.v.tip : 0))); for (const r of rs) if (r.ok && (!r.v.tip || h - r.v.tip > (ltc ? 8 : 2))) r.old = true; return rs; };
    if (p.type === "key") return btcKey(io, p, done, at, age);
    if (p.type === "mweb") return done({ k: "self", vis: true });
    const rs = age(await until(list.map(([n, b]) => [n, at(b, count(b, p.addr))]), (v) => p.type === "p2tr" || v.spent > 0)), top = best(rs);
    if (p.type === "p2tr") return done({ k: "tap", vis: true, src: rs, bal: top ? top.v.bal : null, got: top ? top.v.got : null });
    if (!top) return done({ k: "down", vis: null, src: rs });
    const hit = rs.find((r) => r.ok && r.v.spent), bal = top.v.bal, base = ltc ? LTC[0][1] : BTC[rs.indexOf(hit || top)][1];
    if (hit) {
      const o = { src: rs, bal, spent: hit.v.spent, wait: hit.v.wait };
      if (p.type === "p2pkh" || p.type === "p2wpkh") return done({ k: "spent", vis: true, ...o }); /* spending is impossible without showing the key (docs/address-check.md) */
      let s = null; try { s = await spend(io, base, p); } catch (e) { s = null; }
      return done(s ? s.keys.length ? { k: "script", vis: true, ...o, tx: s.tx, keys: s.keys.length } : { k: "nokey", vis: null, ...o, tx: s.tx } : { k: "unread", vis: null, ...o });
    }
    if (!await settled(io, p.chain, rs, list)) return done({ k: "down", vis: null, src: rs });
    const skip = [], out = { src: rs, bal, got: top.v.got };
    /* Bitcoin's oldest outputs (P2PK) hold the key itself, and the Esplora servers do not count them under the 1… address. Block 0's is known;
       for any other 1… address SoChain is asked. Without its answer the result says that such a payment would not be seen (early) */
    if (!ltc && p.type === "p2pkh" && same(hash160(unhex(GENESIS)), p.h)) return done({ k: "p2pk", vis: true, ...out, at0: 0 });
    if (p.type === "p2pkh" || p.type === "p2wpkh") {
      const f = forms(p.h, ltc), others = Object.keys(f).filter((x) => x !== p.type);
      const look = async (a) => { try { return await stats(io, base, "address", a); } catch (e) { if (ltc) throw e; return stats(io, BTC.map((x) => x[1]).find((x) => x !== base), "address", a); } };
      const [sib, [old]] = await Promise.all([all(others.map((x) => [x, look(f[x])])), all(p.type === "p2pkh" ? [["SoChain", soch(io, ltc ? "LTC" : "BTC", p.addr)]] : [])]);
      if (old && !ltc) rs.push(old);
      const sh = sib.find((r) => r.ok && r.v.spent); if (sh) return done({ k: "twin", vis: true, ...out, twin: sh.name });
      if (old && old.ok && old.v.p2pk) return done({ k: "p2pk", vis: true, ...out });
      if (sib.some((r) => !r.ok)) skip.push("forms"); else out.forms = true;
      if (old && !old.ok && !ltc) out.early = true;
    }
    return done({ k: top.v.got ? "hidden" : "unused", vis: false, ...out, skip });
  }
  /* a public key was pasted (the oldest outputs have no address): where has it been used? */
  async function btcKey(io, p, done, at, age) {
    const f = forms(p.h), ids = [["p2pk", "scripthash", p2pk(p.key)], ["p2pkh", "address", f.p2pkh], ...(p.key.length === 66 ? [["p2wpkh", "address", f.p2wpkh], ["p2sh", "address", f.p2sh]] : [])], sum = (v, k) => v.reduce((s, x) => s + x[k], 0);
    const one = async (b) => { const v = await Promise.all(ids.map((x) => stats(io, b, x[1], x[2]))); return { n: sum(v, "n"), old: v[0].got, spent: sum(v.slice(1), "spent"), got: sum(v, "got"), bal: sum(v, "bal") }; };
    const rs = age(await until(BTC.map(([n, b]) => [n, at(b, one(b))]), (v) => v.old || v.spent)), top = best(rs), seen = rs.find((r) => r.ok && (r.v.old || r.v.spent));
    if (!top || (!seen && !await settled(io, "btc", rs, BTC))) return done({ k: "down", vis: null, src: rs });
    return done({ k: seen ? "key" : "keynew", vis: !!seen, src: rs, bal: top.v.bal, got: top.v.got, old: !!(seen && seen.v.old) });
  }
  /* PublicNode leads. Pocket Network hands each question to an operator nobody can name, so its answer can stop a finding, never
     overturn one or reassure: if the two say different things there is no answer; alone it may show a visible key, nothing else */
  async function eth(io, p) {
    const says = (v) => (v.contract ? "contract" : v.nonce > 0 || v.deleg ? "key" : "none");
    const rs = await until(ETH.map(([n, u]) => [n, rpc(io, u, 1, p.addr, true)]), (v, i) => i === 0 && says(v) === "key", io.hold || 2000), [a, b] = rs, only = !a.ok, top = a.ok ? a : b.ok ? b : null;
    const done = (r) => ({ chain: "eth", type: "eth", block: top ? top.v.block : 0, at: io.now(), src: rs, skip: [], ...r });
    if (!top) return done({ k: "down", vis: null });
    const w = says(top.v), bal = only ? null : top.v.bal;
    if (only && w !== "key") { b.alone = true; return done({ k: "down", vis: null }); }
    if (!only && b.ok && says(b.v) !== w) return done({ k: "differ", vis: null });
    if (w === "contract") return done({ k: "contract", vis: null, bal });
    if (w === "key") return done({ k: top.v.deleg ? "deleg" : "sent", vis: true, bal, n: top.v.nonce, only });
    /* nothing sent: both at the same height (25 blocks are five minutes), or PublicNode shows that its own newest block is recent */
    if (b.ok && a.v.block - b.v.block > 25) b.old = true;
    if (!(b.ok && Math.abs(a.v.block - b.v.block) <= 25) && !await settled(io, "eth", [a], ETH)) return done({ k: "down", vis: null });
    /* nothing sent on Ethereum: the same address on another network is the same key */
    const o = await all(NETS.map(([n, id, u]) => [n, rpc(io, u, id, p.addr, false)])), used = o.filter((r) => r.ok && !r.v.contract && r.v.nonce > 0).sort((a, b) => b.v.nonce - a.v.nonce), code = o.find((r) => r.ok && r.v.contract), out = { bal, nets: o };
    if (used.length) return done({ k: "net", vis: true, ...out, net: used.map((r) => r.name), n: used[0].v.nonce });
    if (code) return done({ k: "netcode", vis: null, ...out, net: [code.name] });
    return done({ k: "hidden", vis: false, ...out, okNets: o.filter((r) => r.ok).map((r) => r.name), skip: o.filter((r) => !r.ok).map((r) => r.name) });
  }
  /* ---------- the other chains (0.7.41) ----------
     One pattern: each service says "seen" (the key is visible) or gives what it knows; a visible key needs one service, "nothing sent"
     needs one whose newest block is recent. What each answer proves, and its source: docs/address-check.md */
  const recent = (io, t, max = 900) => Math.abs(Date.parse(io.now()) / 1000 - t) < max, one = (name, f) => all([[name, f]]);
  const over = (p, io, src) => (r) => ({ chain: p.chain, type: p.type, block: 0, at: io.now(), src, skip: [], ...r });
  /* services asked side by side; f(base) gives {k, vis, block, time, …}. A visible key ends it; otherwise only current answers count, and they must agree */
  async function sides(io, p, list, f) {
    const rs = await until(list.map(([n, u]) => [n, f(u)]), (v) => v.vis === true), done = over(p, io, rs), hit = rs.find((r) => r.ok && r.v.vis === true); if (hit) return done({ ...hit.v });
    for (const r of rs) if (r.ok && !recent(io, r.v.time)) r.old = true;
    const g = rs.filter((r) => r.ok && !r.old); if (!g.length) return done({ k: "down", vis: null });
    return done(g.some((r) => r.v.k !== g[0].v.k) ? { k: "differ", vis: null } : { ...g[0].v });
  }
  /* Dogecoin and Zcash: SoChain alone */
  async function soOnly(io, p) {
    const net = p.chain === "doge" ? "DOGE" : "ZEC", rs = await one("SoChain", soch(io, net, p.addr)), v = rs[0].v, done = over(p, io, rs); if (!rs[0].ok) return done({ k: "down", vis: null });
    if (v.spent) return done({ k: p.type === "p2sh" ? "unread" : "spent", vis: p.type === "p2sh" ? null : true, bal: v.bal });
    if (v.p2pk) return done({ k: "p2pk", vis: true, bal: v.bal });
    if (!await settled(io, net, rs, [["SoChain", SO]])) return done({ k: "down", vis: null });
    return done({ k: v.got ? "hidden" : "unused", vis: false, bal: v.bal, got: v.got });
  }
  /* Dash: Chainz gives what came in and what is left. Its figures may be hours old, so a recent movement gives no answer. It asks for ten seconds
     between two questions, so this chain has 27 seconds. Its height must match PublicNode's Dash node, which is not told the address */
  async function dash(io, p) {
    const gap = () => new Promise((r) => setTimeout(r, io.gap || 10000)), q = (x) => ask(io, `${DASH[0]}?q=${x}${x === "getblockcount" ? "" : "&a=" + p.addr}`), rs = await one("Chainz", (async () => {
      const i = await q("addressinfo"), node = ask(io, DASH[1], { jsonrpc: "1.0", id: 1, method: "getblockcount", params: [] }).then((d) => d && d.result, () => 0); if (i !== null) want(i.address === p.addr && typeof i.balance === "number" && nat(i.transactionCount) && nat(i.lastBlockTimestamp));
      const v = { bal: i ? Math.round(i.balance * 1e8) : 0, none: !i, spent: !!i && !i.balance && i.transactionCount > 1 }; if (v.spent) return v; const still = !i || !recent(io, i.lastBlockTimestamp, 25200); await gap();
      if (i && i.transactionCount > 1) { const got = await q("getreceivedbyaddress"); want(typeof got === "number"); if (got * 1e8 - v.bal > 0.5) { if (!still) v.old = true; return { ...v, spent: true }; } await gap(); }
      const [h, n] = [await q("getblockcount"), await node]; want(nat(h)); return { ...v, block: h, old: !still || !nat(n) || !n || Math.abs(h - n) > 40 }; })()), done = over(p, io, rs), v = rs[0].v; if (!rs[0].ok) return done({ k: "down", vis: null });
    if (v.old) { rs[0].old = true; return done({ k: "down", vis: null }); }
    if (v.spent) return done({ k: p.type === "p2sh" ? "unread" : "spent", vis: p.type === "p2sh" ? null : true, bal: v.bal });
    return done({ k: v.none ? "unused" : "hidden", vis: false, bal: v.bal, block: v.block });
  }
  /* XRP Ledger: an account's Sequence grows only with its own transactions, and the payment that made the account records the first one */
  async function xrp(io, p) {
    const q = async (method, x) => { const d = await ask(io, XRP, { method, params: [x] }), r = d && d.result; want(r); if (/slowDown|tooBusy/.test(r.error || "")) throw fail("busy"); return r; };
    const rs = await one("XRPL Cluster", (async () => {
      const [i, t, l] = await Promise.all([q("account_info", { account: p.addr, ledger_index: "validated" }), q("account_tx", { account: p.addr, forward: true, limit: 20, ledger_index_min: -1 }), q("ledger", { ledger_index: "validated" })]), a = i.account_data;
      want((a ? a.Account === p.addr && nat(a.Sequence) : i.error === "actNotFound") && Array.isArray(t.transactions) && l.ledger && l.ledger.close_time_iso); const mine = t.transactions.find((x) => (x.tx || x.tx_json || {}).Account === p.addr);
      const made = t.transactions.flatMap((x) => (x.meta && x.meta.AffectedNodes) || []).map((x) => x.CreatedNode).find((x) => x && x.LedgerEntryType === "AccountRoot" && x.NewFields && x.NewFields.Account === p.addr), o = { block: Number(l.ledger.ledger_index) || 0, time: Date.parse(l.ledger.close_time_iso) / 1000, bal: a ? Number(a.Balance) : null };
      if (a && (a.AMMID || a.VaultID)) return { ...o, k: "prog", vis: null }; if (mine) return { ...o, k: "sent", vis: true, tx: mine.hash || (mine.tx || {}).hash };
      if (a && made && nat(made.NewFields.Sequence)) return a.Sequence > made.NewFields.Sequence ? { ...o, k: "sent", vis: true } : { ...o, k: "hidden", vis: false };
      want(!a && !t.marker); return { ...o, k: "unused", vis: false }; })());
    return sum(io, p, rs);
  }
  /* one service's finding: a visible key as it is; the rest only from current data */
  const sum = (io, p, rs) => { const done = over(p, io, rs), r = rs[0]; if (!r.ok) return done({ k: "down", vis: null }); if (r.v.vis !== true && !recent(io, r.v.time)) { r.old = true; return done({ k: "down", vis: null }); } return done({ ...r.v }); };
  /* TRON: the account records the time of its own last transaction; an account whose owner is another key has given control away */
  const tron = (io, p) => sides(io, p, TRON, async (b) => {
    const a = await ask(io, `${b}/wallet/getaccount`, { address: p.addr, visible: true }), k = await ask(io, `${b}/wallet/getblock`, { detail: false }), h = k && k.block_header && k.block_header.raw_data;
    want(a && !a.Error && (a.address === p.addr || !Object.keys(a).length) && h && nat(h.timestamp)); const o = { block: h.number || 0, time: h.timestamp / 1000, bal: a.balance || 0 }, own = (a.owner_permission && a.owner_permission.keys) || [];
    if (a.type === "Contract") return { ...o, k: "contract", vis: null };
    if (a.latest_opration_time) return { ...o, k: own.length && !own.some((x) => x.address === p.addr) ? "handed" : "sent", vis: true };
    return { ...o, k: own.length && !own.some((x) => x.address === p.addr) ? "differ" : a.address ? "hidden" : "unused", vis: own.length && !own.some((x) => x.address === p.addr) ? null : false };
  });
  /* TON: a wallet's contract holds its key from the day it is deployed, which is its first transfer out. One question a second without a key */
  async function ton(io, p) {
    const gap = () => new Promise((r) => setTimeout(r, io.gap || 1200)), q = async (path, body) => { const d = await ask(io, TON + path, body); want(d && d.ok === true && d.result); return d.result; }, a = encodeURIComponent(p.addr);
    return sum(io, p, await one("Toncenter", (async () => {
      const i = await q(`/getAddressInformation?address=${a}`), o = { block: (i.block_id && i.block_id.seqno) || 0, time: i.sync_utime, bal: Number(i.balance) }; want(nat(i.sync_utime) && ["active", "uninitialized", "frozen"].includes(i.state));
      if (i.state === "uninitialized") return { ...o, k: Number(i.balance) || (i.last_transaction_id && i.last_transaction_id.lt !== "0") ? "hidden" : "unused", vis: false }; if (i.state === "frozen") return { ...o, k: "stored", vis: true };
      await gap(); const m = await q("/runGetMethod", { address: p.addr, method: "get_public_key", stack: [] }), v = m.stack && m.stack[0]; if (m.exit_code === 0 && v && v[0] === "num" && /^0x[0-9a-f]{40,}$/.test(v[1])) return { ...o, k: "stored", vis: true };
      await gap(); const w = await q(`/getWalletInformation?address=${a}`); return w.wallet === true ? { ...o, k: "stored", vis: true } : { ...o, k: "contract", vis: null }; })())); /* the oldest wallets have no method that gives the key */
  }
  /* Aptos: a counter above 0 proves a transaction; 0 proves nothing, because orderless transactions do not move it (AIP-123) */
  async function apt(io, p) {
    const r = await sides(io, p, APT, async (b) => { const [a, h] = await Promise.all([ask(io, `${b}/accounts/${p.addr}`), ask(io, b)]); want(a && /^\d+$/.test(a.sequence_number) && /^0x[0-9a-f]+$/.test(a.authentication_key) && h && /^\d+$/.test(h.ledger_timestamp)); const o = { block: Number(h.block_height) || 0, time: Number(h.ledger_timestamp) / 1e6 }, key = BigInt(a.authentication_key), moved = key !== BigInt(p.addr); if (!Number(key)) return { ...o, k: "prog", vis: null }; /* a resource account or a multisig: created without a key */
      return Number(a.sequence_number) > 0 || moved ? { ...o, k: moved ? "rekey" : "sent", vis: true } : { ...o, k: "unsure", vis: null }; });
    if (r.k === "unsure") { const [m] = await one("", ask(io, `${APT[0][1]}/accounts/${p.addr}/resource/0x1::object::ObjectCore`)); if (m.ok && m.v.type === "0x1::object::ObjectCore") return { ...r, k: "prog" }; } return r;
  }
  /* Tezos: a reveal writes the key on chain. An account that was emptied forgets it, the history does not: numReveals counts */
  const xtz = async (io, p) => sum(io, p, await one("TzKT", (async () => { const [a, h] = await Promise.all([ask(io, `${XTZ}/accounts/${p.addr}`), ask(io, `${XTZ}/head`)]); want(a && a.address === p.addr && h && nat(h.level) && h.timestamp); const o = { block: h.level, time: h.synced === false ? 0 : Date.parse(h.timestamp) / 1000, bal: a.balance || 0 };
    if (a.type === "empty") return { ...o, k: "unused", vis: false }; want(a.type === "user" || a.type === "delegate"); return a.revealed === true || a.numReveals > 0 || a.type === "delegate" ? { ...o, k: "stored", vis: true } : { ...o, k: "hidden", vis: false }; })()));
  /* Cosmos Hub: the account record has the key from its first transaction on */
  const atom = async (io, p) => sum(io, p, await one("PublicNode", (async () => {
    const t = ask(io, `${ATOM}/base/tendermint/v1beta1/blocks/latest`); t.catch(() => 0); const a = await ask(io, `${ATOM}/auth/v1beta1/accounts/${p.addr}`, null, true), h = ((await t).block || {}).header; want(h && h.time && a); const o = { block: Number(h.height) || 0, time: Date.parse(h.time) / 1000 }; if (a.code === 5) return { ...o, k: "unused", vis: false };
    const x = a.account; want(x && x["@type"]); if (/ModuleAccount/.test(x["@type"])) return { ...o, k: "prog", vis: null }; const u = (x.base_vesting_account && x.base_vesting_account.base_account) || x.base_account || x; want(u.address === p.addr && "pub_key" in u && /^\d+$/.test(u.sequence)); return u.pub_key || u.sequence !== "0" ? { ...o, k: "stored", vis: true } : { ...o, k: "hidden", vis: false }; })()));
  /* Algorand: an ordinary address is its key. The indexer says which kind of signature the account last used and whether another key took over */
  async function algo(io, p) {
    const rs = await one("Nodely", ask(io, `${ALGO}/accounts/${p.addr}?include-all=true&exclude=all`, null, true).then((d) => { const a = d && d.account; want(a ? a.address === p.addr : d && /no accounts found/.test(d.message || "")); return { block: d["current-round"] || (a && a.round) || 0, sig: (a && a["sig-type"]) || "", auth: (a && a["auth-addr"]) || "" }; })), done = over(p, io, rs), v = rs[0].v || {}, own = p.on ? { k: "self", vis: true } : { k: "hash", vis: null }; if (!rs[0].ok) return done({ ...own, skip: ["acct"] });
    const t = v.auth ? read(v.auth) : null, o = { block: v.block }; if (v.sig === "pqsig" && (t ? !t.on : !p.on)) return done({ ...o, k: "pq", vis: null }); if (v.auth) return done({ ...o, k: p.on ? "handed" : "hash", vis: p.on ? true : null });
    return done(v.sig === "msig" ? { ...o, k: "members", vis: true } : v.sig === "lsig" && !p.on ? { ...o, k: "prog", vis: null } : { ...o, ...own });
  }
  /* NEAR: an account's keys are in its public record. Pocket Network's operator cannot be named, so it may show a key, never deny one */
  async function near(io, p) {
    const rs = await one("Pocket Network", ask(io, NEAR, { jsonrpc: "2.0", id: 1, method: "query", params: { request_type: "view_access_key_list", finality: "final", account_id: p.addr } }).then((d) => { const k = d && d.result && d.result.keys; if (!k && d && d.error && (d.error.cause || {}).name === "UNKNOWN_ACCOUNT") return { keys: [] }; want(Array.isArray(k)); return { keys: k.map((x) => String(x.public_key)), block: d.result.block_height }; })), done = over(p, io, rs), r = rs[0];
    if (r.ok && r.v.keys.some((x) => /^(?:ed25519|secp256k1):/.test(x))) return done({ k: "stored", vis: true, only: true, block: r.v.block }); if (r.ok) r.alone = true; return done({ k: "down", vis: null });
  }
  /* answered from the address alone: nothing is sent */
  const LOCAL = { sol: "self", xlm: "self", sub: "self", kas: "self", implicit: "self", mweb: "self", hash: "hash", system: "prog", burn: "burn", pq: "pq", qrl: "pq", hbar: "ruleyes", ada: "rule", bch: "rule", sui: "rule", own: "rule" }, SCRIPT = { xlm: "contract", xtz: "contract", kas: "scr", ada: "scr", bch: "scr" };
  const ASK = { btc, ltc: btc, eth, doge: soOnly, zec: soOnly, dash, xrp, trx: tron, ton, apt, xtz, atom, algo, near };
  const local = (p) => p.type in LOCAL || p.type === "script";
  const run = (p, io) => { const o = { ...io, end: Date.now() + (io.total || (p.chain === "dash" ? 27000 : 15000)) }; /* 15 seconds in all, whatever the sources do */
    if (local(p)) { const k = LOCAL[p.type] || SCRIPT[p.chain] || "prog"; return Promise.resolve({ chain: p.chain, type: p.type, k, vis: k === "self" ? true : null, local: true, src: [], skip: [], at: o.now(), block: 0 }); } return ASK[p.chain](o, p); };
  const FORM = { btc: { p2pkh: "1…", p2sh: "3…", p2wpkh: "bc1q…", p2wsh: "bc1q…", p2tr: "bc1p…" }, ltc: { p2pkh: "L…", p2sh: "M…", p2wpkh: "ltc1q…", p2wsh: "ltc1q…", p2tr: "ltc1p…", mweb: "ltcmweb1…" }, doge: { p2pkh: "D…", p2sh: "9…/A…" }, dash: { p2pkh: "X…", p2sh: "7…" }, zec: { p2pkh: "t1…", p2sh: "t3…" } }, NAME = { p2pkh: "P2PKH", p2sh: "P2SH", p2wpkh: "P2WPKH", p2wsh: "P2WSH", p2tr: "Taproot", mweb: "MWEB" };
  /* the head and the reason of each finding: a kind (address.js, "k") that several chains share takes the words that are true on this one */
  const HEAD = { netcode: "contract", scr: "hash", burn: "prog", self: "self", tap: "self", ruleyes: "ruleyes" };
  function reason(r) {
    const c = r.chain, eth = c === "eth", coin = c in FORM;
    if (r.type === "own") return "own"; if (r.k === "spent" && r.wait) return "wait"; if (r.k === "self" && /^(?:dot|ksm|tao)$/.test(c)) return "selfsub"; if (r.k === "script") return r.keys > 1 ? "scripts" : "script"; if (r.k === "p2pk") return r.at0 == null ? "p2pks" : "p2pk";
    if (r.k === "hidden" || r.k === "unused") return eth ? (r.okNets && r.okNets.length ? "ethno" : "ethno1") : r.early ? "early" : r.k === "unused" ? (coin ? "unused" : "acct0") : coin ? "utxono" : "acct";
    if (r.k === "sent") return eth ? "sent" : "out"; if (r.k === "unread") return FORM[c].p2wpkh ? "unread" : "unreads"; if (r.k === "prog") return c === "sol" && r.type !== "system" ? "progsol" : "prog";
    if (r.k === "hash") return c === "algo" ? "hashalgo" : c === "tao" ? "hashtao" : "hash"; if (r.k === "pq") return c === "algo" ? "pqacct" : c === "xtz" ? "tz5" : "pq"; if (r.k === "contract" && !eth) return "code"; return r.k;
  }
  /* which words a finding takes: v, the head (the page's "v") and k, the reason (its "k") */
  const words = (r) => ({ v: r.early ? "early" : reason(r) === "selfsub" ? "selfsub" : HEAD[r.k] || (r.vis === true ? "yes" : r.vis === false ? "no" : r.k), k: reason(r) });
  return { words, FORM, NAME, OWN, point, parse, run, spend, secret, local, HOSTS, BTC, ETH, NETS, ask, stats, tip, fresh, rpc, forms, hex, sha256, ripemd160, keccak256, eip55, inputKeys, p2pk, hash160 };
})();
if (typeof module !== "undefined") module.exports = PQAddr;

/* ---------- the page (app.js calls this once it is ready; esc, L, setHTML, shareMenu, PQSay and the rest are app.js's) ----------
   Every answer has the same three parts: is the key visible and why; can this chain switch to post-quantum signatures (D.doc.adr: the
   site's own records, written in at build); does anything have to be done today. The rest waits under "More about this answer" */
function initAddress() {
  const u = D.doc.ui, A = D.doc.adr, $ = (id) => document.getElementById(id), form = $("adr"), inp = $("adr-in"), out = $("adr-out"), msg = $("adr-m"), btn = form.querySelector("button");
  /* a chain taken off the list is not answered for: its addresses are "not one we cover" until its rule leaves this file too */
  const parse = (t, as) => { const p = PQAddr.parse(t, as), has = (c) => !!A[c]; if (p.chain && !has(p.chain)) return { err: "other" };
    if (p.may) { const may = p.may.filter(has); return { ...p, may: may.length ? may : undefined }; }
    if (p.pick) { const pick = p.pick.filter((x) => has(x.chain)); return pick.length > 1 ? { ...p, pick } : pick[0] || { err: "other" }; }
    return p; };
  const fill = (t, v) => Object.keys(v).reduce((s, k) => s.split(`{${k}}`).join(v[k]), t), and = (l) => (lang === "zh" ? l.join("、") : l.length < 3 ? l.join(" and ") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]);
  const ICON = { yes: '<path d="M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5z"/><circle cx="10" cy="10" r="2.4"/>', no: '<path d="M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5z"/><path d="M4 16 16 4"/>', na: '<circle cx="10" cy="10" r="7.5"/><path d="M10 6.2v4.6M10 13.6v.2"/>' };
  const UNIT = { xrp: 1e6, trx: 1e6, xtz: 1e6, ton: 1e9 };
  const amount = (r) => { if (r.bal == null) return ""; const e = r.chain === "eth", v = e ? parseInt(r.bal, 16) / 1e18 : r.bal / (UNIT[r.chain] || 1e8);
    return `${v && e && v < 0.0001 ? "<0.0001" : v.toLocaleString("en-US", { maximumFractionDigits: e ? 4 : 8 })} ${A[r.chain].t}`; };
  let run = 0, asked = "", timer = 0, held = "";
  const say = (t, bad) => { msg.textContent = t || ""; msg.classList.toggle("bad", !!bad); if (bad) inp.setAttribute("aria-invalid", "true"); else inp.removeAttribute("aria-invalid"); };
  const stop = () => { run++; clearTimeout(timer); held = ""; btn.removeAttribute("aria-busy"); out.textContent = ""; };
  /* a choice only the reader can make: which chain a text that is an address on several of them belongs to */
  const choose = (q, list, f) => { setHTML(out, `<div class="adr-p" role="group" aria-labelledby="adr-pq"><p id="adr-pq">${esc(q)}</p><p class="row-btns">${list.map((c, i) => `<button type="button" class="btn" data-i="${i}">${esc(A[c].n)}</button>`).join("")}</p></div>`);
    for (const b of out.querySelectorAll("button")) b.addEventListener("click", () => f(+b.dataset.i)); };
  /* a key or a phrase leaves the box at once, before anything is asked; nothing was sent. 64 hexadecimal digits may also be an address: they
     are kept in this function only, for the one press that says so, and dropped at the next change or after a minute */
  const refuse = (p) => { const err = p.err, was = inp.value; stop(); if (err === "secret" || err === "xpub") inp.value = ""; say(u.e[err], true); if (p.may) { held = was; timer = setTimeout(stop, 60000); choose(u.pick.may, p.may, (i) => { const t = held; stop(); if (!t) return; inp.value = t; check(parse(t, p.may[i])); }); } inp.focus(); if (p.may) out.scrollIntoView({ block: "nearest" }); };
  inp.addEventListener("input", (e) => { if (inp.value === asked && asked) return; if (asked || msg.textContent || out.textContent) { stop(); asked = ""; say(""); } /* another address: the answer to the last one goes */
    if (e.inputType === "insertFromPaste" || e.inputType === "insertFromDrop") { const p = parse(inp.value); if (p.err === "secret" || p.err === "xpub") refuse(p); } });
  addEventListener("pagehide", () => { held = ""; });

  const TX = { btc: "https://mempool.space/tx/", ltc: "https://litecoinspace.org/tx/", xrp: "https://livenet.xrpl.org/transactions/" };
  const { FORM, NAME } = PQAddr;
  function result(r) {
    const c = r.chain, a = A[c], eth = c === "eth", yes = r.vis === true, no = r.vis === false, look = yes ? "yes" : no ? "no" : "na", early = !!r.early, fail = r.k === "down" || r.k === "differ", F = FORM[c] || {}, sp = lang === "zh" ? "" : " ";
    const nets = r.net || r.okNets || [], v = { c: a.n, keys: r.keys, b: N0(r.at0 || 0), n: N0(r.n || 0), net: and(nets), nets: and(nets), s: a.s, form: F[r.twin] || "", pre: (F.p2tr || "").slice(0, -1), hid: c === "btc" ? (lang === "zh" ? "1…、3… 或 bc1q…" : "1…, 3… or bc1q…") : lang === "zh" ? "L…、M… 或 ltc1q…" : "L…, M… or ltc1q…", tap: F.p2tr };
    const word = (t) => fill(t, v).replace(/([\u4e00-\u9fff]) (?=[\u4e00-\u9fff])/g, "$1"), p = (t, k) => (t ? `<p${k ? ` class="${k}"` : ""}>${esc(t)}</p>` : ""), out1 = (href, t) => `<li><a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(t)} ↗</a></li>`;
    const W = PQAddr.words(r), head = u.v[W.v], up = r.src.filter((x) => x.ok && !x.old && !x.alone);
    const warn = [r.k === "self" || r.k === "ruleyes" ? (u.maybe[c === "ksm" ? "dot" : c] || "") : "", (no || r.only) && up.length === 1 ? fill(u.one, { src: up[0].name }) : "", eth ? (r.skip.length ? fill(u.skip.nets, { nets: and(r.skip) }) : "") : r.skip.map((s) => u.skip[s]).join(sp)].filter(Boolean);
    const src = [...r.src, ...(r.nets || [])].map((x) => `<li>${esc(x.name)}${CO()}${esc(u.src[x.ok ? (x.alone ? "alone" : x.old && !yes ? "old" : "ok") : x.why])}</li>`).join("") + (r.local ? `<li>${esc(u.src.local)}</li>` : "") + (c === "xtz" && r.src.length ? out1("https://tzkt.io", "Data provided by TzKT API") : "");
    const tx = r.k === "p2pk" && r.at0 === 0 ? TX.btc + "4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b" : r.tx && TX[c] ? TX[c] + r.tx : "";
    const now = new Date(r.at), two = (n) => String(n).padStart(2, "0"), time = `${fmtDate(`${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`)} ${two(now.getHours())}:${two(now.getMinutes())}`;
    const hold = early && !r.bal ? "" : amount(r); /* early: coins in the earliest outputs are not in the balance, so it is given as what the sources list, and never as zero */
    const tips = r.k === "keynew" || !(yes || no || r.k === "unread") ? [] : F.p2pkh ? [u.d.fresh, ...(F.p2tr ? [u.d.tap] : [])] : eth ? [u.d.eth, ...(yes ? [u.d.ethyes] : [])] : [];
    const kind = r.type === "key" ? u.keyt : F[r.type] ? `${a.n}${sp ? ", " : "，"}${F[r.type]}${sp ? ` (${NAME[r.type]})` : `（${NAME[r.type]}）`}` : a.n;
    const row = (q, b, t, more) => `<div><dt>${esc(word(q))}</dt><dd>${b ? `<b>${esc(b)}</b>${sp}` : ""}${esc(word(t))}${more || ""}</dd></div>`, act = r.k === "pq" && c !== "qrl" ? { t: u.today.yes } : { ...a.act, ...(yes || r.k === "unread" || r.k === "nokey" ? a.act.yes : no ? a.act.no : {}) };
    const told = r.k === "self" && /^(?:sol|xlm|dot|ksm|tao|kas|algo)$/.test(c) ? "self" : look; /* what is true of every ordinary address of a chain is shared as that, not as a finding */
    if (yes || no) SHARE_LIVE["sh-addr"] = () => ({ id: "addr", url: `${D.site_url}${D.doc.slug}/`, date: D.asof, say: PQSay.of({ t: "addr", v: told, c: a.n }).post, job: { kind: "view", size: "og", path: `${D.doc.slug}/`, f: { t: "addr", v: told, c: a.n } }, foot: `<p class="note-small">${esc(u.shnote)}</p>` });
    setHTML(out, `<section class="adr-r is-${early ? "na" : look}" aria-labelledby="adr-h"><h2 id="adr-h" tabindex="-1"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[early ? "na" : look]}</svg>${esc(head)}</h2>
      ${p(word(u.k[W.k]), "adr-why")}${warn.map((w) => p(word(w), "adr-w")).join("")}
      ${fail || r.k === "burn" ? "" : `<dl class="adr-q">${row(u.q.can, a.w + (sp ? "." : "。"), a.d, ` <a href="${href(`chains/${a.id}/`)}">${esc(word(u.q.stage))}\u00a0→</a>`)}${row(u.q.today, act.b == null ? u.today.b : act.b, act.t)}</dl>${p(u.scam, "note-small")}`}
      ${yes || no ? `<div class="adr-go">${shareMenu({ id: "addr", label: u.share, date: D.asof, url: `${D.site_url}${D.doc.slug}/`, say: " ", live: true })}</div>` : ""}
      <details class="dsc"${fail ? " open" : ""}><summary>${esc(u.how)}${ICON_CHEV}</summary><p class="adr-f">${esc(kind)}${hold ? `<span>${esc(fill(early || r.k === "p2pk" ? u.listed : u.holds, { x: hold }))}</span>` : ""}</p>${p(yes ? u.m.yes : early ? u.m.early : no ? u.m.no : r.k === "unread" ? u.m.unread : "")}${tips.length ? `<h3>${esc(u.do)}</h3><ul>${tips.map((x) => `<li>${esc(word(x))}</li>`).join("")}</ul>` : ""}${no ? p(eth ? u.lim.eth : u.lim.all, "adr-lim") : ""}${(eth && (yes || no)) || a.own ? p(u.evm) : ""}
      <h3>${esc(u.from)}</h3><ul>${src}${tx ? out1(tx, u.tx) : ""}${out1(a.r, word(u.rule))}</ul>${r.src.length ? p(fill(r.block ? u.at : u.at0, { t: time, b: N0(r.block) }), "note-small") : ""}</details></section>`);
    const h = $("adr-h"); h.focus({ preventScroll: true }); h.closest("section").scrollIntoView({ block: "nearest", behavior: "auto" }); if (h.getBoundingClientRect().top < 70) window.scrollBy(0, h.getBoundingClientRect().top - 84);
  }
  async function check(p) {
    if (p.err) { refuse(p); return; }
    stop(); asked = inp.value; say(""); if (p.pick) { choose(u.pick.two, p.pick.map((x) => x.chain), (i) => check(p.pick[i])); out.querySelector("button").focus({ preventScroll: true }); out.scrollIntoView({ block: "nearest" }); return; }
    const me = run; say(u.busy); btn.setAttribute("aria-busy", "true"); timer = setTimeout(() => { if (me === run) say(p.chain === "dash" ? u.slowdash : u.slow); }, 4000);
    let r; try { r = await PQAddr.run(p, { fetch: (a, o) => fetch(a, o), now: () => new Date().toISOString() }); } catch (x) { r = { chain: p.chain, type: p.type, k: "down", vis: null, src: [], skip: [], at: new Date().toISOString(), block: 0 }; } /* whatever went wrong: "could not check", never an answer */
    if (me !== run) return;
    clearTimeout(timer); btn.removeAttribute("aria-busy");
    if (r.k === "down" && navigator.onLine === false) { say(lang === "zh" ? "现在没有网络，连上后再查。" : "You are offline. Connect, then check again.", true); addEventListener("online", () => { if (me === run) say(""); }, { once: true }); return; } /* 0.7.41: waiting a minute does not help here */
    say(""); result(r);
  }
  form.addEventListener("submit", (e) => { e.preventDefault(); let p; try { p = parse(inp.value); } catch (x) { p = { err: "other" }; } check(p); });
}
