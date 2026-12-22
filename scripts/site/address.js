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
  function segwit(ver, prog) { const d = [ver, ...bits(prog, 8, 5, true)], k = (polymod([...hrpX("bc"), ...d, 0, 0, 0, 0, 0, 0]) ^ (ver === 0 ? 1 : 0x2bc830a3)) >>> 0; return "bc1" + [...d, ...[0, 1, 2, 3, 4, 5].map((i) => (k >>> (5 * (5 - i))) & 31)].map((x) => B32[x]).join(""); }
  /* the addresses one key hash can have: 1…, bc1q… and 3… (P2SH-P2WPKH). The last two only exist for a compressed key */
  const forms = (h) => ({ p2pkh: tob58(bytes(0, h)), p2wpkh: segwit(0, h), p2sh: tob58(bytes(5, hash160(bytes(0, 20, h)))) });

  /* ---------- reading what was pasted ---------- */
  /* true for anything that could be a private key, a recovery phrase or a part of one. Checked before everything else; a text
     that is no address and could be a secret counts as one */
  function secret(raw) {
    const s = raw.normalize ? raw.normalize("NFKC") : raw, t = s.trim(), one = t.replace(/^["'`]+|["'`,;.]+$/g, "");
    if (/\b(?:xprv|yprv|zprv|tprv|uprv|vprv|Yprv|Zprv)[1-9A-HJ-NP-Za-km-z]{8,}/.test(s) || /\bnsec1[a-z0-9]{8,}/i.test(s) || /PRIVATE KEY|"ciphertext"|mnemonic/i.test(s)) return true;
    if (/(?:^|[^1-9A-HJ-NP-Za-km-z])(?:[5KL9c][1-9A-HJ-NP-Za-km-z]{50,51}|6P[1-9A-HJ-NP-Za-km-z]{56})(?![1-9A-HJ-NP-Za-km-z])/.test(s)) return true; /* WIF, BIP 38 */
    if (/^S[1-9A-HJ-NP-Za-km-z]{21}(?:[1-9A-HJ-NP-Za-km-z]{8})?$/.test(one)) return true; /* mini private key */
    const words = s.split(/[^A-Za-z0-9\u00c0-\u024f]+/).filter((w) => /^\d{0,2}[A-Za-z\u00c0-\u024f]{3,8}\d{0,2}$/.test(w)).length;
    if (words >= (address(s) ? 11 : 4)) return true; /* four short words or more: a recovery phrase, or part of one (they have 12 to 24) */
    if ((s.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) || []).length >= 6 && !address(s)) return true; /* a phrase in Chinese, Japanese or Korean */
    const h = one.replace(/^0x/i, "").replace(/\s+/g, "");
    if (/^[0-9a-f]{48,}$/i.test(h) && !pubkey(h)) return true; /* 64 characters: a private key, a transaction ID or another chain's address; none is worth the risk */
    return false;
  }
  const pubkey = (h) => (/^0[23][0-9a-f]{64}$/i.test(h) || /^04[0-9a-f]{128}$/i.test(h) ? h.toLowerCase() : null);
  /* the address inside a longer text: a wallet's "bitcoin:…?amount=" or an explorer's link */
  function address(s) { const m = /(?:^|[^A-Za-z0-9])(0x[0-9a-fA-F]{40}|(?:bc1|BC1)[a-zA-Z0-9]{8,87}|[13][1-9A-HJ-NP-Za-km-z]{25,34})(?![A-Za-z0-9])/.exec(s); return m ? m[1] : ""; }
  /* {chain: "btc", type, addr, h} | {chain: "eth", addr} | {err}. err: empty, secret, xpub, typo, testnet, future, name, other */
  function parse(raw) {
    const s = String(raw || "").replace(/[\u200b-\u200f\u2060\ufeff]/g, "").trim(); if (!s) return { err: "empty" };
    if (secret(s)) return { err: "secret" };
    if (/\b[xyzYZ]pub[1-9A-HJ-NP-Za-km-z]{20,}/.test(s)) return { err: "xpub" };
    const pk = pubkey(s.replace(/^0x/i, "")); if (pk) return { chain: "btc", type: "key", key: pk, h: hash160(unhex(pk)) };
    const a = address(s);
    if (!a) return { err: /^[^\s/]+\.eth$/i.test(s) ? "name" : /^(?:tb1|bcrt1)|^[mn2][1-9A-HJ-NP-Za-km-z]{25,34}$/i.test(s) && !/^(?:ltc|bitcoincash)/i.test(s) ? "testnet" : /^0x[0-9a-f]*$/i.test(s) || /^(?:bc1|[13][1-9A-HJ-NP-Za-km-z]{20,}$)/i.test(s) ? "typo" : "other" };
    if (a[1] === "x") return /[a-f]/.test(a.slice(2)) && /[A-F]/.test(a) && eip55(a) !== a ? { err: "typo" } : { chain: "eth", addr: eip55(a) };
    if (/^bc1/i.test(a)) {
      const lo = a.toLowerCase(); if (a !== lo && a !== a.toUpperCase()) return { err: "typo" };
      const w = unsegwit(lo); if (!w) return { err: "typo" };
      if (w.ver === 0) return { chain: "btc", type: w.prog.length === 20 ? "p2wpkh" : "p2wsh", addr: lo, h: w.prog };
      return w.ver === 1 && w.prog.length === 32 ? { chain: "btc", type: "p2tr", addr: lo, h: w.prog } : { err: "future" };
    }
    const d = b58c(a); if (!d || d.length !== 21 || (d[0] !== 0 && d[0] !== 5)) return { err: "typo" };
    return { chain: "btc", type: d[0] ? "p2sh" : "p2pkh", addr: a, h: d.slice(1) };
  }

  /* ---------- the sources ----------
     Each is asked once, with a time limit, without cookies, cache or referrer. An answer counts only in the exact form its
     documentation gives; anything else is a failure with a reason: "slow", "busy" (429), "down" or "odd" (another form) */
  const WAIT = 9000, BTC = [["mempool.space", "https://mempool.space/api"], ["blockstream.info", "https://blockstream.info/api"]], OLD = ["blockchain.com", "https://blockchain.info"],
    ETH = [["PublicNode", "https://ethereum-rpc.publicnode.com"], ["Tenderly", "https://mainnet.gateway.tenderly.co"]],
    NETS = [["BNB Chain", 56, "https://bsc-rpc.publicnode.com"], ["Base", 8453, "https://base-rpc.publicnode.com"], ["Arbitrum One", 42161, "https://arbitrum-one-rpc.publicnode.com"], ["Polygon", 137, "https://polygon-bor-rpc.publicnode.com"], ["OP Mainnet", 10, "https://optimism-rpc.publicnode.com"], ["Avalanche", 43114, "https://avalanche-c-chain-rpc.publicnode.com"]];
  const HOSTS = [...BTC, OLD, ...ETH, ...NETS.map((n) => [n[0], n[2]])].map((x) => new URL(x[1]).origin);
  const fail = (why) => Object.assign(new Error(why), { why });
  async function ask(io, url, body) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), Math.max(1, Math.min(io.wait || WAIT, (io.end || Infinity) - Date.now())));
    try {
      let r; try { r = await io.fetch(url, { method: body ? "POST" : "GET", ...(body ? { body: JSON.stringify(body), headers: { "content-type": "application/json" } } : {}), signal: ac.signal, credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", mode: "cors" }); } catch (e) { throw fail(ac.signal.aborted ? "slow" : "down"); }
      if (r.status === 429 || r.status === 430) throw fail("busy");
      if (!r.ok) throw fail(r.status >= 500 || r.status === 403 ? "down" : "odd");
      try { return await r.json(); } catch (e) { throw fail(ac.signal.aborted ? "slow" : "odd"); }
    } finally { clearTimeout(t); }
  }
  const nat = (x) => Number.isInteger(x) && x >= 0, want = (ok) => { if (!ok) throw fail("odd"); };
  /* one Esplora server's counts for an address or a script: received, spent (blocks and waiting transactions together), balance */
  async function stats(io, base, path, id) {
    const d = await ask(io, `${base}/${path}/${id}`), c = d && d.chain_stats, m = d && d.mempool_stats, K = ["funded_txo_count", "funded_txo_sum", "spent_txo_count", "spent_txo_sum", "tx_count"];
    want(c && m && K.every((k) => nat(c[k]) && nat(m[k])) && (d.address === id || d.scripthash === id) && c.spent_txo_count <= c.funded_txo_count);
    return { n: c.tx_count + m.tx_count, got: c.funded_txo_count + m.funded_txo_count, spent: c.spent_txo_count + m.spent_txo_count, sum: c.funded_txo_sum + m.funded_txo_sum, bal: c.funded_txo_sum - c.spent_txo_sum + m.funded_txo_sum - m.spent_txo_sum, wait: !c.spent_txo_count && m.spent_txo_count > 0 };
  }
  const tip = async (io, base) => { const n = await ask(io, `${base}/blocks/tip/height`); want(nat(n) && n > 900000); return n; };
  /* When only one source is left, nothing shows whether it has fallen behind: its newest block's own time does (three hours for
     Bitcoin, fifteen minutes for Ethereum). "Not visible" is never said from a source that fails this */
  async function fresh(io, chain, base) {
    const now = Date.parse(io.now()) / 1000;
    if (chain === "btc") { const l = await ask(io, `${base}/blocks`); want(Array.isArray(l) && l[0] && nat(l[0].timestamp)); return Math.abs(now - l[0].timestamp) < 10800; }
    const d = await ask(io, base, { jsonrpc: "2.0", id: 1, method: "eth_getBlockByNumber", params: ["latest", false] }), t = d && d.result && parseInt(d.result.timestamp, 16); want(nat(t)); return Math.abs(now - t) < 900;
  }
  const settled = async (io, chain, rs, list) => { const f = rs.filter((r) => r.ok && !r.old); if (f.length !== 1) return f.length > 1; try { if (await fresh(io, chain, list[rs.indexOf(f[0])][1])) return true; } catch (e) { /* not shown to be up to date */ } f[0].old = true; return false; };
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
  /* the same, but does not wait for the others once one answer passes the test (they stay "late") */
  const until = (list, test) => new Promise((done) => { const out = list.map(([name]) => ({ name, ok: false, why: "late" })); let n = 0; list.forEach(([name, p], i) => p.then((v) => { out[i] = { name, ok: true, v }; if (test(v)) done(out.slice()); }, (e) => { out[i] = { name, ok: false, why: e.why || "down" }; }).then(() => { if (++n === list.length) done(out.slice()); })); });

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
  const GENESIS = "04678afdb0fe5548271967f1a67130b7105cd6a828e03909a67962e0ea1f61deb649f6bc3f4cef38c4f35504e51ec112de5c384df7ba0b8d578a4c702b6bf11d5f"; /* block 0's key, in Bitcoin Core's chainparams.cpp: blockchain.com does not serve that far back */
  const p2pk = (key) => hex(sha256(bytes(key.length / 2, unhex(key), 172))); /* Esplora's name for a script: its SHA-256 */
  const best = (rs) => rs.filter((r) => r.ok).sort((a, b) => (b.v.block || b.v.n) - (a.v.block || a.v.n))[0];

  /* Bitcoin's oldest outputs (P2PK) hold the key itself. Esplora does not count them under the 1… address; blockchain.com does.
     So a larger total there means such outputs may exist; the key is then read from the transaction and its hash compared with the
     address: only that proves it */
  async function oldest(io, p, base, mine) {
    if (same(hash160(unhex(GENESIS)), p.h)) return { key: GENESIS, block: 0 };
    const j = await ask(io, `${OLD[1]}/balance?active=${p.addr}&cors=true`), b = j && j[p.addr]; want(b && nat(b.total_received) && nat(b.n_tx));
    if (b.total_received <= mine.sum) return null;
    const read = async (off) => { const d = await ask(io, `${OLD[1]}/rawaddr/${p.addr}?limit=50&offset=${off}&cors=true`); want(d && d.address === p.addr && Array.isArray(d.txs)); for (const t of d.txs) for (const o of t.out || []) { const m = /^(?:21(0[23][0-9a-f]{64})|41(04[0-9a-f]{128}))ac$/.exec(o.script || ""), k = m && (m[1] || m[2]); if (k && same(hash160(unhex(k)), p.h)) return { key: k, tx: t.hash, block: nat(t.block_height) ? t.block_height : null }; } return null; };
    const k = (b.n_tx > 50 && b.n_tx <= 50000 ? await read(b.n_tx - 50) : null) || await read(0); /* the oldest transactions first: these outputs are mostly from 2009 and 2010 */
    if (k) return k;
    const again = await stats(io, base, "address", p.addr); if (b.total_received <= again.sum) return null; /* a payment that had reached only one of them */
    throw fail("differ");
  }
  async function btc(io, p) {
    const done = (r) => ({ chain: "btc", type: p.type, block: Math.max(0, ...(r.src || []).map((x) => (x.ok && x.v.tip) || 0)), at: io.now(), skip: [], ...r });
    const at = (b, f) => Promise.all([f, tip(io, b).catch(() => 0)]).then(([v, h]) => ({ ...v, tip: h }));
    /* a source that names no block, or is more than two blocks behind the other, says too little about "nothing spent" */
    const age = (rs) => { const h = Math.max(...rs.map((r) => (r.ok ? r.v.tip : 0))); for (const r of rs) if (r.ok && (!r.v.tip || h - r.v.tip > 2)) r.old = true; return rs; };
    if (p.type === "key") return btcKey(io, p, done, at, age);
    const rs = age(await until(BTC.map(([n, b]) => [n, at(b, stats(io, b, "address", p.addr))]), (v) => p.type === "p2tr" || v.spent > 0)), top = best(rs);
    if (p.type === "p2tr") return done({ k: "tap", vis: true, src: rs, bal: top ? top.v.bal : null, got: top ? top.v.got : null });
    if (!top) return done({ k: "down", vis: null, src: rs });
    const hit = rs.find((r) => r.ok && r.v.spent), bal = top.v.bal, base = BTC[rs.indexOf(hit || top)][1];
    if (hit) {
      const o = { src: rs, bal, spent: hit.v.spent, wait: hit.v.wait };
      if (p.type === "p2pkh" || p.type === "p2wpkh") return done({ k: "spent", vis: true, ...o }); /* spending is impossible without showing the key (docs/address-check.md) */
      let s = null; try { s = await spend(io, base, p); } catch (e) { s = null; }
      return done(s ? s.keys.length ? { k: "script", vis: true, ...o, tx: s.tx, keys: s.keys.length } : { k: "nokey", vis: null, ...o, tx: s.tx } : { k: "unread", vis: null, ...o });
    }
    if (!await settled(io, "btc", rs, BTC)) return done({ k: "down", vis: null, src: rs });
    const skip = [], out = { src: rs, bal, got: top.v.got };
    if (p.type === "p2pkh" || p.type === "p2wpkh") {
      const f = forms(p.h), others = Object.keys(f).filter((x) => x !== p.type);
      const look = async (a) => { try { return await stats(io, base, "address", a); } catch (e) { return stats(io, BTC.map((x) => x[1]).find((x) => x !== base), "address", a); } };
      const [sib, old] = await Promise.all([all(others.map((x) => [x, look(f[x])])), p.type === "p2pkh" ? oldest(io, p, base, top.v).then((v) => ({ v }), (e) => ({ why: e.why || "down" })) : { v: null }]);
      if (old.v) return done({ k: "p2pk", vis: true, ...out, tx: old.v.tx, at0: old.v.block, old: p.type });
      const sh = sib.find((r) => r.ok && r.v.spent); if (sh) return done({ k: "twin", vis: true, ...out, twin: sh.name });
      if (sib.some((r) => !r.ok)) skip.push("forms"); else out.forms = true;
      if (old.why) skip.push("p2pk"); else if (p.type === "p2pkh") out.p2pk = true;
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
  async function eth(io, p) {
    const rs = await until(ETH.map(([n, u]) => [n, rpc(io, u, 1, p.addr, true)]), (v) => v.contract || v.nonce > 0), top = best(rs), done = (r) => ({ chain: "eth", type: "eth", block: top ? top.v.block : 0, at: io.now(), src: rs, skip: [], ...r });
    if (!top) return done({ k: "down", vis: null });
    for (const r of rs) if (r.ok && top.v.block - r.v.block > 25) r.old = true; /* five minutes of blocks behind the other */
    const live = rs.filter((r) => r.ok && !r.old), bal = top.v.bal, sent = live.filter((r) => !r.v.contract && r.v.nonce > 0).sort((a, b) => b.v.nonce - a.v.nonce)[0];
    if (live.some((r) => r.v.contract)) return live.every((r) => r.v.contract) ? done({ k: "contract", vis: null, bal }) : done({ k: "differ", vis: null });
    if (sent) return done({ k: sent.v.deleg ? "deleg" : "sent", vis: true, bal, n: sent.v.nonce });
    if (!await settled(io, "eth", rs, ETH)) return done({ k: "down", vis: null });
    /* nothing sent on Ethereum: the same address on another network is the same key */
    const o = await all(NETS.map(([n, id, u]) => [n, rpc(io, u, id, p.addr, false)])), used = o.filter((r) => r.ok && !r.v.contract && r.v.nonce > 0).sort((a, b) => b.v.nonce - a.v.nonce), code = o.find((r) => r.ok && r.v.contract), out = { bal, nets: o };
    if (used.length) return done({ k: "net", vis: true, ...out, net: used.map((r) => r.name), n: used[0].v.nonce });
    if (code) return done({ k: "netcode", vis: null, ...out, net: [code.name] });
    return done({ k: "hidden", vis: false, ...out, okNets: o.filter((r) => r.ok).map((r) => r.name), skip: o.filter((r) => !r.ok).map((r) => r.name) });
  }
  const run = (p, io) => { const o = { ...io, end: Date.now() + (io.total || 15000) }; return p.chain === "btc" ? btc(o, p) : eth(o, p); }; /* 15 seconds in all, whatever the sources do */
  return { parse, run, spend, secret, HOSTS, BTC, ETH, NETS, OLD, ask, stats, tip, fresh, rpc, forms, hex, sha256, ripemd160, keccak256, eip55, inputKeys, p2pk, hash160 };
})();
if (typeof module !== "undefined") module.exports = PQAddr;

/* ---------- the page (app.js calls this once it is ready; esc, L, setHTML, shareMenu, PQSay and the rest are app.js's) ---------- */
function initAddress() {
  const u = D.doc.ui, $ = (id) => document.getElementById(id), form = $("adr"), inp = $("adr-in"), out = $("adr-out"), msg = $("adr-m"), btn = form.querySelector("button");
  const fill = (t, v) => Object.keys(v).reduce((s, k) => s.split(`{${k}}`).join(v[k]), t), and = (l) => (lang === "zh" ? l.join("、") : l.length < 3 ? l.join(" and ") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]);
  const ICON = { yes: '<path d="M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5z"/><circle cx="10" cy="10" r="2.4"/>', no: '<path d="M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5z"/><path d="M4 16 16 4"/>', na: '<circle cx="10" cy="10" r="7.5"/><path d="M10 6.2v4.6M10 13.6v.2"/>' };
  const amount = (r) => { if (r.bal == null) return ""; const e = r.chain === "eth", v = e ? parseInt(r.bal, 16) / 1e18 : r.bal / 1e8;
    return `${v && e && v < 0.0001 ? "<0.0001" : v.toLocaleString("en-US", { maximumFractionDigits: e ? 4 : 8 })} ${e ? "ETH" : "BTC"}`; };
  let run = 0, asked = "", timer = 0;
  const say = (t, bad) => { msg.textContent = t || ""; msg.classList.toggle("bad", !!bad); if (bad) inp.setAttribute("aria-invalid", "true"); else inp.removeAttribute("aria-invalid"); };
  const stop = () => { run++; clearTimeout(timer); btn.removeAttribute("aria-busy"); out.textContent = ""; };
  /* a key or a phrase leaves the box at once, before anything is asked; nothing was sent */
  const refuse = (err) => { stop(); if (err === "secret" || err === "xpub") inp.value = ""; say(u.e[err], true); inp.focus(); };
  inp.addEventListener("input", (e) => { if (inp.value === asked) return; if (asked || msg.textContent) { stop(); asked = ""; say(""); } /* another address: the answer to the last one goes */
    if (e.inputType === "insertFromPaste" || e.inputType === "insertFromDrop") { const p = PQAddr.parse(inp.value); if (p.err === "secret" || p.err === "xpub") refuse(p.err); } });

  function result(r) {
    const vis = r.vis === true ? "yes" : r.vis === false ? "no" : r.k === "contract" || r.k === "netcode" ? "contract" : r.k, look = r.vis === true ? "yes" : r.vis === false ? "no" : "na", btc = r.chain === "btc", known = r.vis != null || vis === "contract";
    const nets = r.net || r.okNets || [], v = { keys: r.keys, b: N0(r.at0 || 0), n: N0(r.n || 0), net: and(nets), nets: and(nets), form: u.form[r.twin] || "" };
    const why = fill(u.k[r.k === "spent" && r.wait ? "wait" : r.k === "script" && r.keys > 1 ? "scripts" : r.k === "hidden" ? (btc ? "btcno" : nets.length ? "ethno" : "ethno1") : r.k], v);
    const empty = btc && r.bal === 0, d = u.d, does = r.k === "keynew" || !look || look === "na" ? [] : btc ? (look === "no" ? d.btcno : r.k === "tap" ? [d.btcyes[0], d.btcyes[2]] : empty ? d.btcempty : d.btcyes) : look === "yes" ? d.ethyes : d.ethno;
    const warn = [...(r.vis === false && r.src.filter((x) => x.ok && !x.old).length === 1 ? [fill(u.one, { src: r.src.find((x) => x.ok && !x.old).name })] : []), ...(btc ? r.skip.map((s) => u.skip[s]) : r.skip.length ? [fill(u.skip.nets, { nets: and(r.skip) })] : [])];
    const src = [...r.src, ...(r.nets || [])].map((x) => `<li>${esc(x.name)}${CO()}${esc(u.src[x.ok ? (x.old && r.vis !== true ? "old" : "ok") : x.why])}</li>`).join("");
    const tx = r.tx ? (r.k === "p2pk" ? "https://www.blockchain.com/explorer/transactions/btc/" : "https://mempool.space/tx/") + r.tx : r.k === "p2pk" ? "https://mempool.space/tx/4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b" : "";
    const now = new Date(r.at), two = (n) => String(n).padStart(2, "0"), time = `${fmtDate(`${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`)} ${two(now.getHours())}:${two(now.getMinutes())}`;
    const p = (t, c) => (t ? `<p${c ? ` class="${c}"` : ""}>${esc(t)}</p>` : ""), hold = amount(r);
    if (known) SHARE_LIVE["sh-addr"] = () => ({ id: "addr", url: `${D.site_url}${D.doc.slug}/`, date: D.asof, say: PQSay.of({ t: "addr", v: vis, c: r.chain }).post, job: { kind: "view", size: "og", path: `${D.doc.slug}/`, f: { t: "addr", v: vis, c: r.chain } }, foot: `<p class="note-small">${esc(u.shnote)}</p>` });
    setHTML(out, `<section class="adr-r is-${look}" aria-labelledby="adr-h"><h2 id="adr-h" tabindex="-1"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[look]}</svg>${esc(u.v[vis])}</h2>
      ${p(why, "adr-why")}<p class="adr-f">${esc(u.types[r.type])}${hold ? `<span>${esc(fill(u.holds, { x: hold }))}</span>` : ""}</p>${warn.map((w) => p(w, "adr-w")).join("")}
      ${does.length ? `<h3>${esc(u.mean)}</h3>${p(look === "yes" ? u.m.yes + (empty ? (lang === "zh" ? "" : " ") + u.m.empty : "") : u.m.no)}<h3>${esc(u.do)}</h3><ul>${does.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
      ${r.vis === false ? p(u.lim[r.chain], "adr-lim") : ""}${known ? p(u.scam) : ""}
      ${known ? `<div class="adr-go">${shareMenu({ id: "addr", label: u.share, date: D.asof, url: `${D.site_url}${D.doc.slug}/`, say: " ", live: true })}<a class="btn" href="${href(`chains/${btc ? "bitcoin" : "ethereum"}/`)}">${esc(u.where[r.chain])} →</a></div>` : ""}
      <details class="dsc"${known ? "" : " open"}><summary>${esc(u.how)}${ICON_CHEV}</summary><ul>${src}${tx ? `<li><a href="${tx}" target="_blank" rel="noopener noreferrer">${esc(u.tx)} ↗</a></li>` : ""}</ul>${r.block ? p(fill(u.at, { t: time, b: N0(r.block) }), "note-small") : ""}</details></section>`);
    const h = $("adr-h"); h.focus({ preventScroll: true }); h.closest("section").scrollIntoView({ block: "nearest", behavior: "auto" }); if (h.getBoundingClientRect().top < 70) window.scrollBy(0, h.getBoundingClientRect().top - 84);
  }
  form.addEventListener("submit", async (e) => {
    e.preventDefault(); let p; try { p = PQAddr.parse(inp.value); } catch (x) { p = { err: "other" }; }
    if (p.err) { refuse(p.err); return; }
    stop(); const me = run; asked = inp.value; say(u.busy); btn.setAttribute("aria-busy", "true"); timer = setTimeout(() => { if (me === run) say(u.slow); }, 4000);
    let r; try { r = await PQAddr.run(p, { fetch: (a, o) => fetch(a, o), now: () => new Date().toISOString() }); } catch (x) { r = { chain: p.chain, type: p.type || "eth", k: "down", vis: null, src: [], skip: [], at: new Date().toISOString(), block: 0 }; } /* whatever went wrong: "could not check", never an answer */
    if (me !== run) return;
    clearTimeout(timer); btn.removeAttribute("aria-busy"); say(""); result(r);
  });
}
