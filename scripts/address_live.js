/* The address check's rules, run against its cases (tests/address_cases.json) with the page's own code (scripts/site/address.js).

     node scripts/address_live.js            the daily live check (.github/workflows/live-smoke.yml): do the public endpoints still
                                             answer in the documented form, and do the cases marked "live" still come out right?
     node scripts/address_live.js --replay   every case on its recorded answers, no network (tests/test_address_check.py runs it)
     node scripts/address_live.js --record   asks every case for real and rewrites the recording (tests/fixtures/address-answers.json);
                                             with ids after it, or "new" for the cases without a recording, only those

   What turns the daily check red: an endpoint that answers in another form or stops allowing browsers (twice, a minute apart), a
   wrong result (twice), or no usable source for Bitcoin or for Ethereum (three times over ten minutes). One source that is down or
   busy only adds a warning: the page works with the other one. The other chains (0.7.41) turn it red for another form, a wrong result or no service left after three tries:
   a chain whose one service is down gets "could not check" on the page, and a warning here. PQ_BREAK=form|cors|result|down breaks it on purpose, to see it fail. */
"use strict";
const fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "..");
const P = require("./site/address.js");
const CASES = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/address_cases.json"), "utf8")).cases, FIX = path.join(ROOT, "tests/fixtures/address-answers.json");
const ORIGIN = "https://balance0014.github.io", BREAK = process.env.PQ_BREAK || "", sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const key = (u, o) => (o && o.body ? `${u} ${o.body}` : u);

/* only the fields the page reads are recorded: a page of transactions is up to 1 MB */
function trim(u, j, addr) {
  if (/\/txs(\/chain\/\w+)?$/.test(u)) { let kept = 0; return j.map((t) => ({ txid: t.txid, status: { confirmed: !!(t.status && t.status.confirmed) }, vin: t.vin.filter((v) => v.prevout && v.prevout.scriptpubkey_address === addr && kept++ < 3).map((v) => ({ prevout: { scriptpubkey_address: addr }, scriptsig: v.scriptsig, witness: v.witness })) })); }
  if (/\/blocks$/.test(u)) return j.slice(0, 1).map((b) => ({ height: b.height, timestamp: b.timestamp }));
  const pick = (o, ...k) => (o && typeof o === "object" ? Object.fromEntries(k.filter((x) => x in o).map((x) => [x, o[x]])) : o), h = new URL(u).host;
  if (h === "xrplcluster.com" && j.result) { const r = j.result; return { result: { ...pick(r, "error", "marker"), ...(r.account_data ? { account_data: pick(r.account_data, "Account", "Sequence", "Balance", "AMMID", "VaultID") } : {}), ...(r.ledger ? { ledger: pick(r.ledger, "close_time_iso", "ledger_index") } : {}),
    ...(r.transactions ? { transactions: r.transactions.slice(0, 6).map((t) => ({ hash: t.hash || (t.tx || {}).hash, tx: pick(t.tx || t.tx_json || {}, "Account"), meta: { AffectedNodes: ((t.meta || {}).AffectedNodes || []).filter((n) => n.CreatedNode && n.CreatedNode.LedgerEntryType === "AccountRoot").map((n) => ({ CreatedNode: { LedgerEntryType: "AccountRoot", NewFields: pick(n.CreatedNode.NewFields, "Account", "Sequence") } })) } })) } : {}) } }; }
  if (/\/wallet\/getaccount$/.test(u)) return pick(j, "address", "type", "balance", "latest_opration_time", "owner_permission");
  if (/\/wallet\/getblock$/.test(u)) return { block_header: { raw_data: pick(j.block_header.raw_data, "number", "timestamp") } };
  if (h === "toncenter.com" && j.result) return { ok: j.ok, result: /getAddressInformation/.test(u) ? { ...pick(j.result, "balance", "state", "sync_utime"), block_id: pick(j.result.block_id, "seqno"), last_transaction_id: pick(j.result.last_transaction_id, "lt") } : pick(j.result, "exit_code", "stack", "wallet") };
  if (h === "api.tzkt.io") return pick(j, "address", "type", "revealed", "numReveals", "balance", "level", "timestamp", "synced");
  if (/blocks\/latest$/.test(u)) return { block: { header: pick(j.block.header, "height", "time") } };
  if (h === "near.api.pocket.network" && j.result) return { result: { block_height: j.result.block_height, keys: j.result.keys.slice(0, 3).map((k) => pick(k, "public_key")) } };
  if (/ObjectCore$/.test(u)) return pick(j, "type");
  return j;
}
const verdict = (r) => `${r.k} ${r.vis}`;
/* a text that is an address on two chains: the case says which one the reader presses ("as"); 64 hexadecimal digits likewise */
const read = (c) => { const p = P.parse(c.input, c.as); return p.pick ? p.pick.find((x) => x.chain === c.as) || { err: "pick" } : p; };
async function one(c, io) { const p = read(c); return p.err ? { k: "err:" + p.err, vis: null, src: [] } : P.run(p, io); }

async function replay() {
  const F = JSON.parse(fs.readFileSync(FIX, "utf8")), bad = [];
  for (const c of CASES) {
    const f = F[c.id]; if (!f && !c.expect.k.startsWith("err:") && !P.local(read(c))) { bad.push(`${c.id}: not recorded`); continue; }
    const io = { gap: 1, now: () => (f ? f.at : new Date().toISOString()), fetch: async (u, o) => { /* the transactions were read from whichever Esplora server showed the spend first: both serve the same */
      const k = [key(u, o), key(u, o).replace(P.BTC[0][1], P.BTC[1][1]), key(u, o).replace(P.BTC[1][1], P.BTC[0][1])].find((x) => x in f.answers); if (!k) throw new Error("not recorded: " + u); const a = f.answers[k]; if (a && a.$404) return { status: 404, ok: false, json: async () => a.$404 }; return { status: 200, ok: true, json: async () => JSON.parse(JSON.stringify(a)) }; } };
    const r = await one(c, io), got = verdict(r), want = `${c.expect.k} ${c.expect.vis}`;
    if (got !== want || (r.skip && r.skip.length)) bad.push(`${c.id}: expected ${want}, got ${got}${r.skip && r.skip.length ? ", skipped " + r.skip : ""}`);
    for (const k of ["keys", "at0", "twin", "net", "tx", "early"]) if (k in c.expect && JSON.stringify(r[k]) !== JSON.stringify(c.expect[k])) bad.push(`${c.id}: ${k} is ${JSON.stringify(r[k])}, expected ${JSON.stringify(c.expect[k])}`);
  }
  console.log(bad.length ? "FAILED\n" + bad.join("\n") : `OK: ${CASES.length} addresses, each with the expected result`); return bad.length ? 1 : 0;
}
async function record() {
  const ids = process.argv.slice(process.argv.indexOf("--record") + 1), old = ids.length && fs.existsSync(FIX) ? JSON.parse(fs.readFileSync(FIX, "utf8")) : {}, F = {}; let bad = 0;
  for (const c of CASES) {
    if (c.expect.k.startsWith("err:") || P.local(read(c))) continue;
    if (ids.length && old[c.id] && !ids.includes(c.id)) { F[c.id] = old[c.id]; continue; }
    const answers = {}, at = new Date().toISOString(), addr = read(c).addr;
    const wait = []; /* the page stops waiting once one source has shown the key; the recording keeps both */
    const io = { now: () => at, fetch: async (u, o) => { const t = (async () => { const r = await fetch(u, { ...o, signal: undefined, headers: { ...(o.headers || {}), Origin: ORIGIN } }), j = await r.json(); if (r.ok) answers[key(u, o)] = trim(u, j, addr); else if (r.status === 404) answers[key(u, o)] = { $404: j }; return { status: r.status, ok: r.ok, json: async () => j }; })(); wait.push(t.catch(() => 0)); return t; } };
    const r = await one(c, io); await Promise.all(wait); F[c.id] = { at, answers };
    const ok = verdict(r) === `${c.expect.k} ${c.expect.vis}`; bad += !ok;
    console.log(ok ? "ok  " : "DIFF", c.id, verdict(r), JSON.stringify({ keys: r.keys, at0: r.at0, twin: r.twin, net: r.net, tx: r.tx, skip: r.skip })); await sleep(6000);
  }
  fs.mkdirSync(path.dirname(FIX), { recursive: true }); fs.writeFileSync(FIX, JSON.stringify(F, null, 1) + "\n"); return bad ? 1 : 0;
}

/* a real request, checked the way a browser would: the answer must allow our site to read it */
const liveFetch = async (u, o) => {
  if (BREAK === "down" && /mempool|blockstream/.test(u)) throw new Error("down");
  const r = await fetch(u, { ...o, headers: { ...(o.headers || {}), Origin: ORIGIN } }), cors = BREAK === "cors" ? null : r.headers.get("access-control-allow-origin");
  if (r.ok && cors !== "*" && cors !== ORIGIN) return { status: 400, ok: false, json: async () => ({}) }; /* a browser would refuse it: counted as another form */
  if (BREAK === "form") return { status: r.status, ok: r.ok, json: async () => ({ data: await r.json() }) };
  return r;
};
const A_BTC = "1BitcoinEaterAddressDontSendf59kuE", A_ETH = "0xdEAD000000000000000042069420694206942069";
/* every endpoint on its own: [name, chain or "", request] */
const io = { fetch: liveFetch, now: () => new Date().toISOString(), wait: 15000 };
const PROBES = [
  ...P.BTC.flatMap(([n, b]) => [[`${n} address`, "btc", () => P.stats(io, b, "address", A_BTC)], [`${n} newest block`, "", async () => { await P.tip(io, b); await P.fresh(io, "btc", b); }],
    [`${n} transactions`, "", async () => { const p = P.parse("bc1qvhu3557twysq2ldn6dut6rmaj3qk04p60h9l79wk4lzgy0ca8mfsnffz65"), s = await P.spend(io, b, p); if (!s || s.keys.length !== 3) throw Object.assign(new Error(), { why: "odd" }); }]]),
  ...P.ETH.map(([n, u]) => [`${n} Ethereum`, "eth", async () => { await P.rpc(io, u, 1, A_ETH, true); await P.fresh(io, "eth", u); }]),
  ...P.NETS.map(([n, id, u]) => [`PublicNode ${n}`, "", () => P.rpc(io, u, id, A_ETH, false)]),
  /* the other chains: the page's own run for one address, and what each of its services did ("late": the other one was enough) */
  ...CASES.filter((c) => c.probe).map((c) => [`${c.probe} services`, "", async () => { const r = await P.run(read(c), { fetch: liveFetch, now: io.now }), why = r.src.map((s) => (s.ok || s.why === "late" ? "" : s.why)).filter(Boolean); if (why.length) throw { why: why.includes("odd") ? "odd" : why[0], all: !r.src.some((s) => s.ok) }; }]),
];
const probe = async (list) => { const out = []; for (const [n, chain, f] of list) { let why = "ok", all = false; try { await f(); } catch (e) { why = e.why || "odd"; all = !!e.all || (/^PublicNode /.test(n) && n !== "PublicNode Ethereum"); } out.push([n, chain, why, all]); await sleep(1200); } return out; };
async function live() {
  const fast = !!BREAK, note = (kind, t) => console.log(process.env.GITHUB_ACTIONS ? `::${kind}::${t}` : `${kind}: ${t}`), red = [];
  let st = await probe(PROBES);
  const again = async (pick, ms) => { const l = PROBES.filter(([n]) => pick(st.find((x) => x[0] === n))); if (!l.length) return; await sleep(fast ? 500 : ms); const n = await probe(l); st = st.map((x) => n.find((y) => y[0] === x[0]) || x); };
  await again((x) => x[2] !== "ok", 60000);
  const dead = (ch) => st.filter((x) => x[1] === ch).every((x) => x[2] !== "ok");
  /* 0.7.61: a chain none of whose services answers is an alarm as well, after the same three tries: a reader who pastes an address there gets no answer, and a warning told nobody */
  for (let i = 0; i < 2 && (dead("btc") || dead("eth") || st.some((x) => x[3])); i++) await again((x) => (x[1] || x[3]) && x[2] !== "ok", 270000);
  for (const [n, , why] of st) { console.log(`${why.padEnd(5)} ${n}`); if (why === "odd") red.push(`${n}: the answer has another form, or browsers may no longer read it`); else if (why !== "ok") note("warning", `${n}: ${why}; ${n === "PublicNode Ethereum" ? "until it is back the page can only show visible keys" : / services$/.test(n) ? "the page says it could not check, or uses the other source" : "the page uses the other source"}`); }
  for (const [ch, t] of [["btc", "Bitcoin"], ["eth", "Ethereum"]]) if (dead(ch)) red.push(`${t}: no source gives a usable answer`);
  for (const [n, , why, all] of st) if (all && why !== "odd") red.push(`${n}: none of them gives a usable answer`);
  const wrong = async (l) => { const o = []; for (const c of l) { const r = await one(c, io), got = r.vis === null && ["down", "unread", "unsure"].includes(r.k) ? null : r.k === "differ" ? "differ" : BREAK === "result" ? "broken" : String(r.vis); console.log(`${got === null ? "none " : got === String(c.expect.vis) ? "ok   " : "WRONG"} ${c.id}: ${verdict(r)}`); if (got !== null && got !== String(c.expect.vis)) o.push(c); await sleep(2500); } return o; };
  const w1 = await wrong(CASES.filter((c) => c.live)); let w2 = []; if (w1.length) { await sleep(fast ? 500 : 60000); w2 = await wrong(w1); }
  for (const c of w2) red.push(`${c.id}: the result is not "${c.expect.k}"`);
  for (const t of red) note("error", t); console.log(red.length ? "FAILED" : "OK: every endpoint answers in the documented form, or its partner does; the results are right"); return red.length ? 1 : 0;
}
(process.argv.includes("--replay") ? replay() : process.argv.includes("--record") ? record() : live()).then((c) => { process.exitCode = c; });
