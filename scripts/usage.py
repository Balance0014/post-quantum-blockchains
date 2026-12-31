#!/usr/bin/env python3
"""How many addresses use post-quantum signatures on each mainnet where holders can use them (P419).

Reads one public source per chain and writes data/usage.json. Two kinds of number, never mixed in one list:
  native  the chain has used post-quantum signatures since genesis: addresses that hold a balance
  optin   holders switch by themselves: addresses that have switched (Algorand: accounts that have signed with it)
A number the project's explorer already states is copied, with its address; otherwise it is counted from chain data.
A source that fails keeps the chain's last number and its day: never empty, never 0. History is one number per UTC day.
A number that is 0, or moves by more than half in a day, is held back and reported: a person looks first.

  python3 scripts/usage.py [--out data/usage.json] [--only zcash,qrl] [--report report.md]
"""
import argparse, calendar, concurrent.futures, csv, datetime, gzip, html, io, json, os, re, time, urllib.error, urllib.request

UA = 'pq-tracker-check/1.0'
NOW = lambda: datetime.datetime.now(datetime.timezone.utc)


def http(url, body=None, tries=4, timeout=45):
    h = {'User-Agent': UA, 'Accept-Encoding': 'gzip'}
    if body is not None:
        h['Content-Type'] = 'application/json'
        body = json.dumps(body).encode()
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, body, h), timeout=timeout) as r:
                b = r.read()
                return (gzip.decompress(b) if r.headers.get('Content-Encoding') == 'gzip' else b).decode()
        except urllib.error.HTTPError as e:
            if e.code in (401, 403, 404) or i == tries - 1:
                raise
        except Exception:
            if i == tries - 1:
                raise
        time.sleep(3 * 2 ** i)


def js(url, body=None, **k):
    return json.loads(http(url, body, **k))


def rpc(url, method, params):
    d = js(url, {'jsonrpc': '2.0', 'id': 1, 'method': method, 'params': params})
    if 'result' not in d:
        raise RuntimeError(str(d.get('error'))[:120])
    return d['result']


# ---- native chains: addresses with a balance
def raqcoin():
    d = js('https://explorer.raqscan.top/api/v1/stats/network')
    return {'n': d['holdersCount'], 'height': d['height'],
            'second': ('https://abcscan.io/', js('https://api.abcscan.io/api/abc/v1/web/abcbase')['data']['allHoders'])}


def mochimo():
    net = {'blockchain': 'mochimo', 'network': 'mainnet'}
    # with ascending=false the API lists the empty accounts first; find where they end
    page = lambda off: js('https://api.mochimo.org/stats/richlist', {'network_identifier': net, 'limit': 1, 'offset': off, 'ascending': False})
    d = page(0)
    total, a = d['total_accounts'], 0
    b = total
    while a < b:
        m = (a + b) // 2
        r = page(m)['accounts']
        a, b = (m + 1, b) if r and int(r[0]['balance']['value']) == 0 else (a, m)
    if a == total or (a and int(page(a - 1)['accounts'][0]['balance']['value'])):
        raise RuntimeError('the list is not in the order expected')
    return {'n': total - a, 'height': d['block_identifier']['index']}


def dilithion():
    d = js('https://explorer.dilithion.org/api/holders.php?count=1')
    return {'n': d['holders'], 'height': js('https://explorer.dilithion.org/api/blocks.php?limit=1&chain=dil')['blocks'][0]['height']}


def quantus():
    q = '{a:account_aggregate(where:{_or:[{free:{_gt:"0"}},{reserved:{_gt:"0"}}]}){aggregate{count}} block(limit:1,order_by:{height:desc}){height}}'
    d = js('https://sqm.quantus.com/v1/graphql', {'query': q})['data']
    return {'n': js('https://qtcscan.com/accounts-data.json')['funded_count'], 'height': d['block'][0]['height'],
            'second': ('https://sqm.quantus.com/v1/graphql', d['a']['aggregate']['count'])}


def midstate():
    d = js('https://rpc.cypherpunk.gold/supply')
    i = d['index']
    if i['status'] != 'ready' or i['indexed_blocks'] < i['chain_blocks'] - 5 or not d['verified']:
        raise RuntimeError('the node is still indexing')
    return {'n': d['holders'], 'height': d['height']}


def parano1d():
    api = 'https://noidexplorer.org/api/v1'
    st, rows = js(api + '/stats'), js(api + '/richlist?limit=10000')
    held = [r for r in rows if int(r['live_balance_micronoid']) > 0 and not r.get('native')]
    if len(held) == len(rows):
        raise RuntimeError('the rich list is cut off')
    cover = sum(int(r['live_balance_micronoid']) for r in held) / int(st['network']['free_supply_micronoid'])
    if not .99 <= cover <= 1.01:
        raise RuntimeError(f'the list holds {cover:.1%} of the supply')
    return {'n': len({r['address'] for r in held}), 'height': st['last_processed_height'],
            'second': ('https://api.noidium.com/v1/holders?limit=1', js('https://api.noidium.com/v1/holders?limit=1')['summary']['total_holders'])}


def qrl():
    api = 'https://richlist-api.theqrl.org/richlist'
    rows = list(csv.DictReader(io.StringIO(http(api + '?csv=1', timeout=60))))
    live = {r['address'] for r in rows if int(r['balance']) > 0}
    out = int(js('https://explorer.theqrl.org/api/status')['coins_emitted'])
    if abs(sum(int(r['balance']) for r in rows) - out) / out > .001:
        raise RuntimeError('the rich list does not add up to the supply')
    return {'n': len(live), 'height': js(api + '/latest-block')['number']}


def xcoin():
    st = js('https://superknet.com/api/stats')
    t = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', http('https://superknet.com/richlist'))))
    held = float(re.search(r'([\d,]+(?:\.\d+)?) XID in the UTXO set', t).group(1).replace(',', ''))
    if abs(held - st['supply']) > .01 * st['supply']:
        raise RuntimeError('the rich list does not add up to the supply')
    return {'n': int(re.search(r'([\d,]+) addresses hold coins', t).group(1).replace(',', '')), 'height': st['height']}


def tidecoin():
    t = re.sub(r'<!--.*?--!?>', '', http('https://tidecoin.org/explorer/holders'), flags=re.S)
    n = int(re.search(r'([\d,]+)\s+holders</span>', t).group(1).replace(',', ''))
    return {'n': n, 'height': int(http('https://explorer.tidecoin.org/api/getblockcount'))}


def qbit():
    d = js('https://qbitinfo.org/api/summary')
    b = d['metrics']['buckets']
    if not d['ready'] or sum(x['count'] for x in b) != d['holders'] or sum(x['sats'] for x in b) != d['total_sats'] \
            or abs(d['total_sats'] / d['metrics']['issued_expected'] - 1) > .001:
        raise RuntimeError('the balances do not add up to the supply')
    day = lambda t: time.strftime('%Y-%m-%d', time.gmtime(t))
    past = {day(h[0]): h[2] for h in d['history'] if day(h[0]) < day(time.time())}  # the last reading of each past day
    return {'n': d['holders'], 'height': d['tip'], 'past': [list(x) for x in sorted(past.items())]}


def quantaureum():
    """A chain with under 200 transactions: every address that ever appeared in one, in genesis or as a block producer, asked for its balance."""
    u, x = 'https://rpc.quantaureum.com', 'https://quantaureum.com/api/explorer/'
    seen, made, n, p = set(), [], 0, 1
    while True:
        d = js(x + f'transactions?page={p}&limit=50')
        for t in d['txs']:
            seen |= {a.lower() for a in (t['from'], t.get('to')) if a} | {'0x' + w for w in re.findall(r'0{24}([0-9a-f]{40})', t.get('input') or '')}
        made += [t['hash'] for t in d['txs'] if not t.get('to')]
        n += len(d['txs'])
        p += 1
        if not d.get('hasMore') or not d['txs']:
            break
    if n != d['total'] or n > 5000:
        raise RuntimeError(f'{n} of {d["total"]} transactions read')
    src = http('https://raw.githubusercontent.com/Quantaureum/qau/HEAD/node/network_genesis.go')
    seen |= {a.lower() for a in re.findall(r'"(0x[0-9a-fA-F]{40})"', src[:src.index('Alloc:', src.index('Alloc:') + 5)])}
    seen |= {b['miner'].lower() for b in js(x + 'blocks?limit=50')['blocks']}
    height = int(rpc(u, 'eth_blockNumber', []), 16)
    with concurrent.futures.ThreadPoolExecutor(2) as ex:
        for r in ex.map(lambda h: rpc(u, 'eth_getTransactionReceipt', [h]), made):  # new contracts: they hold most of the supply
            seen |= {r['contractAddress'].lower()} if r.get('contractAddress') else set()
            seen |= {'0x' + w for w in re.findall(r'0{24}([0-9a-f]{40})', json.dumps(r.get('logs') or []))}
        bal = {a: v for a, v in zip(seen, ex.map(lambda a: int(rpc(u, 'eth_getBalance', [a, 'latest']), 16), seen)) if v}
        code = dict(zip(bal, ex.map(lambda a: rpc(u, 'eth_getCode', [a, 'latest']), bal)))
    if not .99 <= sum(bal.values()) / 1e18 / 20e6 <= 1.01:  # genesis put out 20,000,000 QAU; a balance we missed would show here
        raise RuntimeError(f'the balances found add up to {sum(bal.values()) / 1e18:,.0f} QAU')
    return {'n': sum(c in ('0x', '0x0', '', None) for c in code.values()), 'height': height}


# ---- chains where a holder switches by themselves
def zcash():
    d = js('https://api.zecblock.com/v1/network/supply/transparent-breakdown')
    q = [t for t in d['data']['addressTypes'] if t['type'] == 'PQ'][0]
    node = int(js('https://status-mainnet.valargroup.dev/bonsai-status.json')['pq_pool_zat']) / 1e8  # another node: the amount, not the addresses
    if abs(node - q['totalBalance']) > .03 * node:
        raise RuntimeError(f"ZecBlock says {q['totalBalance']:,.0f} ZEC, another node {node:,.0f}")
    return {'n': q['addressCount'], 'pct': q['percentage'], 'amount': round(q['totalBalance'], 2), 'height': d['meta']['indexedHeight']}


def nervos():
    u = 'https://mainnet.ckb.dev/rpc'
    key = {'script': {'code_hash': '0x302d35982f865ebcbedb9a9360e40530ed32adb8e10b42fbbe70d8312ff7cedf', 'hash_type': 'type', 'args': '0x'},
           'script_type': 'lock', 'script_search_mode': 'prefix'}
    tip, cur, who, cap = int(rpc(u, 'get_tip_block_number', []), 16), None, set(), 0
    while True:
        r = rpc(u, 'get_cells', [key, 'asc', '0x3e8'] + ([cur] if cur else []))
        if not r['objects']:
            return {'n': len(who), 'amount': round(cap / 1e8), 'height': tip}
        for o in r['objects']:
            who.add(o['output']['lock']['args'])
            cap += int(o['output']['capacity'], 16)
        cur = r['last_cursor']


def nexus():
    api = 'https://explorer.nexus.io/api/v1/mainnet/'
    who, new, p = set(), 0, 0
    while True:  # key type 0x01 is Falcon in the node code (TAO/Ledger/include/enum.h)
        r = js(api + f'register/list/crypto?limit=1000&page={p}&where=results.auth%3D01%2A')['result']
        who |= {x['owner'] for x in r}
        new = max([new] + [x['created'] for x in r])
        p += 1
        if len(r) < 1000:
            break
    of = js(api + 'system/get/metrics')['result']['sigchains']
    return {'n': len(who), 'newest': time.strftime('%Y-%m-%d', time.gmtime(new)), 'pct': len(who) / of * 100, 'of': of, 'height': js(api + 'system/get/info')['result']['blocks']}


def bittensor():
    u = 'https://archive.chain.opentensor.ai'
    pre = '0x8bffaf71bb005c925b131caf0d156cb6a89582a28b507fe59308b01b4b9a9b61'  # PqKeys.PqKeyOf
    h = rpc(u, 'chain_getFinalizedHead', [])
    time.sleep(.6)
    k = rpc(u, 'state_getKeysPaged', [pre, 1000, pre, h])
    time.sleep(.6)
    return {'n': len(k), 'height': int(rpc(u, 'chain_getHeader', [h])['number'], 16)}


def algorand():
    """There is no on-chain list of accounts that switched: Falcon is a field of each transaction. ALGO Tables keeps the running count
    of accounts that have signed with it; its number for the last whole UTC day is checked here against the chain, transaction by transaction."""
    idx = 'https://mainnet-idx.algonode.cloud/v2/'
    head = lambda r: js(idx + f'blocks/{r}?header-only=true')
    end = calendar.timegm(NOW().date().timetuple())
    tip = js('https://mainnet-idx.algonode.cloud/health')['round']

    def first(ts, a, b):  # the first round at or after ts
        while a < b:
            m = (a + b) // 2
            a, b = (m + 1, b) if head(m)['timestamp'] < ts else (a, m)
        return a
    hi = first(end, tip - 36000, tip) - 1
    lo = first(end - 86400, hi - 36000, hi)

    def part(a):  # a page of 1,000 takes the public indexer half a minute, so the day is read in parts, three at a time
        got, nxt = [], None
        while True:
            d = js(idx + f'transactions?sig-type=pqsig&limit=1000&min-round={a}&max-round={min(a + step - 1, hi)}' + (f'&next={nxt}' if nxt else ''), timeout=90)
            got += [t['sender'] for t in d['transactions']]
            nxt = d.get('next-token')
            if not nxt or not d['transactions']:
                return got
    step = (hi - lo) // 12 + 1
    with concurrent.futures.ThreadPoolExecutor(3) as ex:
        signed = [w for g in ex.map(part, range(lo, hi + 1, step)) for w in g]
    who, n = set(signed), len(signed)
    of = head(hi)['txn-counter'] - head(lo - 1)['txn-counter']
    day = time.strftime('%Y-%m-%d', time.gmtime(end - 1))
    t = js('https://algotables.github.io/data/quantum.json')
    dd = [x for x in t['daily'] if x['day'] == day][0]
    if (dd['accounts'], dd['n']) != (len(who), n):
        raise RuntimeError(f"ALGO Tables {day}: {dd['accounts']} accounts, {dd['n']} transactions; the chain: {len(who)}, {n}")
    return {'n': [x['accounts'] for x in t['adoption'] if x['day'] == day][0], 'active': len(who), 'txs': n, 'pct': n / of * 100, 'height': hi, 'day': day,
            'past': [[x['day'], x['accounts']] for x in t['adoption'] if x['day'] <= day]}



# Two chains have no list anywhere, so their transactions are read one by one since the switch went live. Where the reading
# stopped is kept in data/usage-state.json; a day reads only that day's new blocks.
STATE = {}
LIMIT = 300  # seconds a day for one chain


def scan(name, start, tip, step, read):
    """Adds every sender of a post-quantum signature in blocks start..tip to the chain's state; `read(a, b)` gives those of a range, whole or an error."""
    st = STATE.setdefault(name, {'next': start, 'who': []})
    who, t0 = set(st['who']), time.time()
    with concurrent.futures.ThreadPoolExecutor(2) as ex:
        while st['next'] <= tip:
            if time.time() - t0 > LIMIT:
                raise RuntimeError(f"read up to block {st['next'] - 1:,} of {tip:,}; goes on next time")
            parts = [(a, min(a + step - 1, tip)) for a in range(st['next'], min(st['next'] + 2 * step, tip + 1), step)]
            for (_, b), got in zip(parts, ex.map(lambda ab: read(*ab), parts)):
                who |= set(got)
                st.update(next=b + 1, who=sorted(who))
    return {'n': len(who), 'height': tip, 'whole': True}  # whole: every block was read, so 0 means nobody


def aere():
    u = 'https://rpc.aere.network'

    def post(calls):
        d = js(u, [{'jsonrpc': '2.0', 'id': i, 'method': m, 'params': p} for i, (m, p) in enumerate(calls)], timeout=60)
        if not isinstance(d, list) or len(d) != len(calls) or any(x.get('result') is None for x in d):
            raise RuntimeError(str(d)[:120])
        return [x['result'] for x in sorted(d, key=lambda x: x['id'])]

    def read(a, b):  # fee history says which blocks have transactions; only those are read
        full = []
        for r in post([('eth_feeHistory', [hex(min(b, x + 1023) - x + 1), hex(min(b, x + 1023)), []]) for x in range(a, b + 1, 1024)]):
            full += [int(r['oldestBlock'], 16) + i for i, g in enumerate(r['gasUsedRatio']) if g > 0]
        got = []
        for i in range(0, len(full), 50):
            for bl in post([('eth_getBlockByNumber', [hex(h), True]) for h in full[i:i + 50]]):
                got += [t['from'].lower() for t in bl['transactions'] if t.get('type') == '0x50']
        return got
    return scan('aere-network', 19900000, int(post([('eth_blockNumber', [])])[0], 16) - 5, 40960, read)


def verona():
    u = 'https://api.xion-mainnet-1.burnt.com/cosmos/'

    def read(a, b):
        got, n, p = [], 0, 1
        while True:
            d = js(u + f'tx/v1beta1/txs?query=tx.height%3E%3D{a}%20AND%20tx.height%3C%3D{b}&page={p}&limit=100', timeout=60)
            for t in d['txs']:
                for k in (json.dumps(x.get('public_key') or {}) for x in t['auth_info']['signer_infos']):
                    if 'dsa' in k.lower():
                        got.append(json.loads(k).get('key') or k)
            n += len(d['txs'])
            p += 1
            if n >= int(d['total']):
                return got
            if not d['txs']:
                raise RuntimeError(f"{n} of {d['total']} transactions in {a}-{b}")
    return scan('verona', 24718000, int(js(u + 'base/tendermint/v1beta1/blocks/latest')['block']['header']['height']) - 2, 10000, read)



PQ_CLASS = {  # account contracts whose own code checks a post-quantum signature
    '0x14660ce3739fbde6e33d994cebd6a9fb20e800516b2e1b6c253d4d09baa9ae0',  # OpenZeppelin Falcon-512
    '0x16111958d61eedfa5a950b608997abb4981b548f1862d620cc9247461ddeeb1',  # OpenZeppelin Falcon-512 (2)
    '0x24c8f3dfa5425b4436f859316920f738fdddcc96d42a5c3ed174e084ad20b93',  # S2morrow / OpenZeppelin
    '0x7447ab103ca93652ba42729ff22f60f68784a7b57ac4383b71be5a159b3bd9',  # SLH-DSA BLAKE2s
    '0x77bbf717b8d23178d2e21e9373e05526cc042c762a4421e65fcb9695f2b4c9c',  # SLH-DSA BLAKE2s (2)
    '0x37c7626b50ba517835c9556b53bce57cb6633704bb702f8c2f13a44cf151d5',  # S2morrow
    '0xa60c75061c9650d7f15e11e1bb687917da5bddf23a36eeddee24b2611d6754',  # Bramble
}


def starknet():
    """Accounts running one of those contracts now. A new or upgraded account leaves an event; each one found is then asked which contract it runs."""
    st = STATE.setdefault('starknet', {'next': 7185000, 'who': []})
    norm = lambda h: hex(int(h, 16))
    key = {'owner': '0x38f6a5b87c23cee6e7294bcc3302e95019f70f81586ff3cac38581f5ca96381', 'upgraded': '0x2db340e6c609371026731f47050d3976552c89b4fbb012941663841c59d1af3',
           'deployed': '0x26b160f10156dea0639bec90696772c640b9706a47f5b8c52ea1abe5858b34d'}
    deployers = ('0x41a78e741e5af2fec34b695679bc6891742439f7afb8484ecd7766661ad02bf', '0x2ceed65a4bd731034c01113685c831b01c15d7d432f71afb1cf1634b53a2125')

    def read(u):
        tip = rpc(u, 'starknet_blockNumber', [])
        found = set(st['who'])
        for k, at in (('owner', None), ('upgraded', None), ('deployed', deployers[0]), ('deployed', deployers[1])):
            for a in range(st['next'], tip + 1, 20000):
                token = None
                while True:
                    f = {'from_block': {'block_number': a}, 'to_block': {'block_number': min(a + 19999, tip)}, 'keys': [[key[k]]], 'chunk_size': 1000}
                    f.update({'address': at} if at else {}, **({'continuation_token': token} if token else {}))
                    r = rpc(u, 'starknet_getEvents', {'filter': f})
                    for e in r['events']:
                        if k == 'owner' or k == 'upgraded' and e['data'] and norm(e['data'][0]) in PQ_CLASS:
                            found.add(norm(e['from_address']))
                        elif k == 'deployed' and any(norm(d) in PQ_CLASS for d in e['data'][1:5]):
                            found.add(norm(e['data'][0]))
                    token = r.get('continuation_token')
                    if not token:
                        break
        ask, who = sorted(found), []
        for i in range(0, len(ask), 50):
            d = js(u, [{'jsonrpc': '2.0', 'id': k, 'method': 'starknet_getClassHashAt', 'params': {'block_id': {'block_number': tip}, 'contract_address': a}} for k, a in enumerate(ask[i:i + 50])])
            if not isinstance(d, list) or len(d) != len(ask[i:i + 50]) or any('result' not in x and (x.get('error') or {}).get('code') != 20 for x in d):  # 20: no such contract
                raise RuntimeError(str(d)[:120])
            who += [ask[i + x['id']] for x in d if x.get('result') and norm(x['result']) in PQ_CLASS]
        st.update(next=tip + 1, who=who)
        return {'n': len(who), 'height': tip}
    try:
        return read('https://api.zan.top/public/starknet-mainnet')
    except Exception:
        return read('https://starknet-rpc.publicnode.com')


HOLD = {'en': 'addresses with a balance', 'zh': '个地址有余额'}
REG = {'en': 'accounts have registered a post-quantum key', 'zh': '个账户登记了抗量子密钥'}
# These sources answer a program, but no page of theirs shows a reader this number, so the page says how we count and links no source.
def pearl():
    """Pearl's P2MR addresses (prl1z…) hold two kinds of lock: an ordinary signature shows 64 bytes when it is spent, XMSS-SHAKE256_5_256 shows
    2,340 (4 + 32 + 67 × 32 + 5 × 32), cut into pieces. The first XMSS payment is in block 56,313."""
    u = 'https://blockbook.pearlresearch.ai/api/v2'

    def witness(raw):  # the length of every witness item of every input; None for a transaction without witnesses
        b, i = bytes.fromhex(raw), 6
        if b[4]:
            return None

        def n():
            nonlocal i
            v, i = b[i], i + 1
            if v > 252:
                k = {253: 2, 254: 4, 255: 8}[v]
                v, i = int.from_bytes(b[i:i + k], 'little'), i + k
            return v

        def skip(more):
            nonlocal i
            k = n()
            i += k + more
            return k
        ins = n()
        for _ in range(ins):
            i += 36
            skip(4)
        for _ in range(n()):
            i += 8
            skip(0)
        return [[skip(0) for _ in range(n())] for _ in range(ins)]

    def read(a, b):
        got = []
        for h in range(a, b + 1):
            d = js(f'{u}/block/{h}')
            txs = list(d.get('txs') or [])
            for p in range(2, d.get('totalPages', 1) + 1):
                txs += js(f'{u}/block/{h}?page={p}')['txs']
            for t in txs:
                if any(x.startswith('prl1z') for v in t.get('vin', []) for x in v.get('addresses') or []):
                    x = js(f"{u}/tx/{t['txid']}")
                    w = witness(x['hex'])
                    got += [y for k, v in enumerate(x['vin']) for y in v.get('addresses') or [] if y.startswith('prl1z') and w and sum(w[k][:-2]) == 2340]
        return got
    return scan('pearl', 56313, js(u)['blockbook']['bestHeight'] - 10, 25, read)


UNSEEN = ('sui', 'aptos', 'near', 'q-bitx', 'btx', 'pearl', 'minima', 'quantumcoin', 'quantaureum', 'verona', 'bittensor')
# How far a number was checked. Fixed words, one per chain, shown with the number.
TIP = {'midstate': {'en': 'each address is used once', 'zh': '地址用一次就换'}, 'near': {'en': '783 of them use one shared key', 'zh': '其中 783 个共用一把密钥'}}  # shown under the name in the list, where `how` is not
CHECK = {
    'two': {'en': 'Two sources agree.', 'zh': '两个来源对得上。'},
    'sum': {'en': 'The balances listed add up to the supply.', 'zh': '名单里的余额加起来等于发行量。'},
    'chain': {'en': 'Read from the chain itself.', 'zh': '直接从链上读的。'},
    'one': {'en': 'Only one source for the number of addresses so far.', 'zh': '地址数目前只有这一个来源。'},
}
# A chain with no number: one word where the number stands on the others, then the reason. Three cases, fixed words.
NONE = {
    'private': {'word': {'en': 'Not public', 'zh': '不公开'}, 'en': 'A privacy chain: no total can be seen', 'zh': '隐私链，看不到总数'},
    'counting': {'word': {'en': 'Being counted', 'zh': '还在数'}, 'en': 'Every transaction has to be read first. The number goes here when that is done.', 'zh': '每一笔都要读过才准，读完就放上来。'},
    'none': {'word': {'en': 'Not available', 'zh': '暂无数据'}, 'en': 'No public total yet', 'zh': '暂无公开总数'},
}
WEEKLY = ('btx', 'quantumcoin', 'minima', 'sui', 'aptos', 'q-bitx')  # the rest are read every day
COUNTING = ()  # leaves this list the day its number is in
PRIVATE = ('abelian', 'neptune-cash', 'neptune-privacy', 'discrete')
C = {  # id: (kind, reader, a page where a reader finds the same number, what is counted, how, how far checked)
    'raqcoin': ('native', raqcoin, 'https://explorer.raqscan.top/holders', HOLD, {'en': 'As stated by a block explorer.', 'zh': '区块链浏览器上写的数。'}, 'two'),
    'mochimo': ('native', mochimo, 'https://mochiscan.org/richlist', HOLD, {'en': 'The accounts on the rich list, less the empty ones.', 'zh': '富豪榜上的全部账户，减去余额为 0 的。'}, 'one'),
    'dilithion': ('native', dilithion, 'https://explorer.dilithion.org/#/holders', HOLD, {'en': "As stated by the project's explorer.", 'zh': '官方区块链浏览器上写的数。'}, 'one'),
    'quantus': ('native', quantus, 'https://qtcscan.com/accounts/', HOLD, {'en': "As stated by a block explorer; the project's own index agrees.", 'zh': '区块链浏览器上写的数，和项目方自己的索引对得上。'}, 'two'),
    'midstate': ('native', midstate, 'https://rpc.cypherpunk.gold/supply', HOLD, {'en': 'As stated by a public node ("holders"). An address is used once, so one person has many.', 'zh': '公开节点给的数（holders）。这条链的地址用一次就换，一个人会有很多个。'}, 'one'),
    'parano1d': ('native', parano1d, 'https://noidexplorer.org/api/v1/richlist?limit=10000', HOLD, {'en': "Counted in the explorer's full list of balances.", 'zh': '按区块链浏览器的完整余额名单数出来。'}, 'two'),
    'qrl': ('native', qrl, 'https://explorer.theqrl.org/richlist', HOLD, {'en': "Counted in the official explorer's full list of balances.", 'zh': '按官方区块链浏览器的完整余额名单数出来。'}, 'sum'),
    'xcoin': ('native', xcoin, 'https://superknet.com/richlist', HOLD, {'en': "As stated by the project's explorer.", 'zh': '区块链浏览器上写的数。'}, 'sum'),
    'tidecoin': ('native', tidecoin, 'https://tidecoin.org/explorer/holders', HOLD, {'en': "As stated by the project's explorer.", 'zh': '官方区块链浏览器上写的数。'}, 'one'),
    'qbit': ('native', qbit, 'https://qbitinfo.org/api/summary', HOLD, {'en': 'As stated by a block explorer ("holders").', 'zh': '区块链浏览器上写的数（holders）。'}, 'sum'),
    # no reader: 80 MB of coins have to be kept to count this one, so it is counted on our own machine once a week and written into the file
    'btx': ('native', None, 'https://btxscan.io/', HOLD, {'en': "From the project's list of unspent coins at block 228,000, every later transaction read. Counted once a week.", 'zh': '从官方公布的第 228,000 块未花费清单起，把之后每一笔都读过。每周数一次。'}, 'chain'),
    'quantumcoin': ('native', None, 'https://quantumscan.com/', HOLD, {'en': 'Every address in any transaction, in genesis or producing blocks, asked for its balance; contracts left out. Counted once a week.', 'zh': '把交易、创世分配和出块人里出现过的地址逐个查余额，不含合约。每周数一次。'}, 'sum'),
    'minima': ('native', None, 'https://explorer.minima.global/', HOLD, {'en': "From the project's weekly backup.", 'zh': '读项目方每周的备份。'}, 'sum'),
    'quantaureum': ('native', quantaureum, 'https://quantaureum.com/explorer/', HOLD, {'en': 'Every address in any transaction, in genesis or producing blocks, asked for its balance; contracts left out.', 'zh': '把交易、创世分配和出块人里出现过的地址逐个查余额，不含合约。'}, 'sum'),
    'zcash': ('optin', zcash, 'https://api.zecblock.com/v1/network/supply/transparent-breakdown', {'en': 'post-quantum addresses with a balance', 'zh': '个抗量子地址有余额'}, {'en': 'As stated by ZecBlock; the share is of all ZEC on transparent addresses. Another node gives the same amount of ZEC.', 'zh': '区块链浏览器 ZecBlock 上写的数；占比是占全部透明地址里的 ZEC。ZEC 的总额和另一个节点对得上。'}, 'one'),
    'algorand': ('optin', algorand, 'https://algotables.github.io/quantum/', {'en': 'accounts have signed with Falcon', 'zh': '个账户用 Falcon 签过名'}, {'en': 'Counted by ALGO Tables since 2026-08-22; its number for each day is checked against the chain.', 'zh': 'ALGO Tables 从 2026-08-22 起累计的数；每天的数我们回链上核一遍。'}, 'two'),
    'nervos-ckb': ('optin', nervos, 'https://explorer.ckbccc.com/mainnet/scripts', {'en': 'addresses hold CKB behind the quantum-resistant lock', 'zh': '个地址把 CKB 放在抗量子锁下面'}, {'en': 'Every live cell behind the official quantum-resistant lock.', 'zh': '数官方抗量子锁下面全部还没花掉的币。'}, 'chain'),
    'nexus': ('optin', nexus, 'https://explorer.nexus.io/api/v1/mainnet/register/list/crypto?limit=1000&where=results.auth%3D01%2A', {'en': 'accounts have registered a Falcon key', 'zh': '个账户登记了 Falcon 密钥'}, {'en': "Counted in the official explorer's API; the share is of all accounts.", 'zh': '用官方区块链浏览器的接口数；占比是占全部账户。'}, 'chain'),
    'aere-network': ('optin', aere, 'https://explorer.aere.network/block/19900028', {'en': 'addresses have signed with ML-DSA', 'zh': '个地址用 ML-DSA 签过交易'}, {'en': 'Every transaction since it became possible on 2026-09-23.', 'zh': '从 2026-09-23 开通起，每一笔交易都读过。'}, 'chain'),
    'verona': ('optin', verona, 'https://api.xion-mainnet-1.burnt.com/cosmos/base/tendermint/v1beta1/blocks/latest', {'en': 'accounts have signed with ML-DSA-65', 'zh': '个账户用 ML-DSA-65 签过交易'}, {'en': 'Every transaction since it became possible on 2026-10-28.', 'zh': '从 2026-10-28 开通起，每一笔交易都读过。'}, 'chain'),
    'starknet': ('optin', starknet, 'https://voyager.online/class/0xa60c75061c9650d7f15e11e1bb687917da5bddf23a36eeddee24b2611d6754', {'en': 'accounts run a post-quantum account contract', 'zh': '个账户用的是抗量子账户合约'}, {'en': 'New and upgraded accounts are found by their events, then each is asked which contract it runs. Not checked: how many hold coins or are developer tests.', 'zh': '从链上事件找出新开和换过合约的账户，再逐个问它现在用哪份合约。没核有多少里面有币、多少是开发者测试用的。'}, 'chain'),
    'pearl': ('optin', pearl, 'https://blockbook.pearlresearch.ai/block/56313', {'en': 'addresses have signed with XMSS', 'zh': '个地址用 XMSS 签过交易'}, {'en': 'Every payment from a P2MR address since the first with XMSS on 2026-05-19.', 'zh': '从 2026-05-19 第一笔 XMSS 付款起，每一笔从 P2MR 地址付出的都读过。'}, 'chain'),
    'sui': ('optin', None, 'https://www.sui.io/post-quantum', {'en': 'addresses have signed with ML-DSA', 'zh': '个地址用 ML-DSA 签过交易'}, {'en': 'Every transaction since it became possible on 2026-12-09; for the busiest automatic senders only a sample. Counted once a week.', 'zh': '从 2026-12-09 开通起，每一笔交易都读过；发得最多的几个自动程序只抽查。每周数一次。'}, 'chain'),
    'aptos': ('optin', None, 'https://explorer.aptoslabs.com/txn/8597399447?network=mainnet', {'en': 'accounts have signed with SLH-DSA', 'zh': '个账户用 SLH-DSA 签过交易'}, {'en': 'Every transaction since it became possible on 2026-12-21, in the official index of signatures. Counted once a week.', 'zh': '从 2026-12-21 开通起，在官方的签名索引里查过每一笔交易。每周数一次。'}, 'one'),
    'near': ('optin', None, 'https://docs.near.org/data-infrastructure/big-query', {'en': 'accounts have signed with ML-DSA-65', 'zh': '个账户用 ML-DSA-65 签过交易'}, {'en': "Found in Google's public copy of NEAR's data, from 2026-07-20 on. 783 of them share one key of the app Intear. Keys never used to sign are left out.", 'zh': '从 2026-07-20 起逐笔查谷歌公开的链上数据；783 个共用应用 Intear 的一把密钥，加了密钥没签过的不算。'}, 'one'),
    'q-bitx': ('native', None, 'https://explorer.qbitx.org/', HOLD, {'en': 'Every transaction since the first block read. Counted once a week.', 'zh': '从第一个区块起，每一笔交易都读过。每周数一次。'}, 'chain'),
    'bittensor': ('optin', bittensor, 'https://archive.chain.opentensor.ai', REG, {'en': 'The on-chain registry, at the newest final block.', 'zh': '最新确认区块里的链上登记表。'}, 'chain'),
}


def held_back(n, old, whole=False):
    """Why a new number is not published by itself, or None. `whole`: every transaction was read, so 0 is a result."""
    if not isinstance(n, int) or n < 0 or n == 0 and not whole:
        return f'read {n!r}'
    if old and old > 20 and not old / 2 <= n <= old * 1.5:
        return f'{old:,} → {n:,} in one step'
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='data/usage.json')
    ap.add_argument('--only', default='')
    ap.add_argument('--report', default='')
    a = ap.parse_args()
    try:
        with open(a.out, encoding='utf-8') as f:
            data = json.load(f)
    except FileNotFoundError:
        data = {'license': {'name': 'CC BY 4.0', 'url': 'https://creativecommons.org/licenses/by/4.0/',
                            'attribution': 'Data: Post-Quantum Blockchains · github.com/Balance0014/post-quantum-blockchains · by @balance0014 (x.com/balance0014)'},
                'note': {'en': 'An address is not a person: one person can have many. The source shows a live figure, so it can differ a little from the one here.', 'zh': '一个地址不等于一个人，一个人可以有很多个。出处显示的是实时的数，会和这里差一点。'}, 'chains': {}}

    def save():  # after every chain, so a run that is cut off keeps what it read
        data['checked_at_utc'] = NOW().strftime('%Y-%m-%dT%H:%M:%SZ')
        data['chains'] = {i: data['chains'][i] for i in C if i in data['chains']}
        for i, c in data['chains'].items():
            c['source_shows_count'] = i not in UNSEEN
        data.update(checks=CHECK, none=NONE, private=list(PRIVATE), counting=[i for i in COUNTING if i not in data['chains']])
        with open(a.out + '.tmp', 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
            f.write('\n')
        os.replace(a.out + '.tmp', a.out)
        if STATE:
            with open(state + '.tmp', 'w', encoding='utf-8') as f:
                json.dump(STATE, f, indent=1)
                f.write('\n')
            os.replace(state + '.tmp', state)

    state = a.out[:-5] + '-state.json'
    if os.path.exists(state):
        with open(state, encoding='utf-8') as f:
            STATE.update(json.load(f))
    ids = [i for i in C if C[i][1] and (not a.only or i in a.only.split(','))]
    bad, ask = [], []
    for i in C:
        last = (data['chains'].get(i) or {}).get('as_of')
        if not C[i][1] and not a.only and (not last or (NOW().date() - datetime.date.fromisoformat(last)).days > 9):
            ask.append(f'- {i}: counted by us once a week, last on {last or "—"}; count it again')

    def one(i):
        t = time.time()
        try:
            return i, C[i][1](), None, time.time() - t
        except Exception as e:
            return i, None, f'{type(e).__name__}: {e}'[:160], time.time() - t
    with concurrent.futures.ThreadPoolExecutor(6) as ex:
        for f in concurrent.futures.as_completed([ex.submit(one, i) for i in ids]):
            i, r, err, sec = f.result()
            kind, _, src, what, how, chk = C[i]
            c = data['chains'].setdefault(i, {'kind': kind, 'count': None, 'history': []})
            why = err or held_back(r['n'], c['count'], r.get('whole'))
            if not why and r.get('second') and abs(r['second'][1] - r['n']) > .03 * r['n']:
                why = f"{r['n']:,}, but {r['second'][0]} says {r['second'][1]:,}"
            print(f'{i:12} {"HELD " + why if why else format(r["n"], ",")}  {sec:.0f}s', flush=True)
            if why:
                bad.append(i)
                last = c.get('as_of')
                # one missed day repairs itself; a number that jumped, or a source silent for two days, needs a person
                if not err or not last or (NOW().date() - datetime.date.fromisoformat(last)).days >= 2:
                    ask.append(f'- {i}: {why}; the page keeps {c["count"]} of {last or "—"}')
                continue
            day = r.get('day') or NOW().strftime('%Y-%m-%d')
            if c.get('source') and (c['source'], c['what']) != (src, what) and c['history']:  # another source or another thing counted: the line of the chart breaks here
                c['method_from'] = [d for d in c.get('method_from', []) if d != day] + [day]
            c.update(kind=kind, count=r['n'], as_of=day, height=r['height'], source=src, what=what, how=how, check=chk, **({'tip': TIP[i]} if i in TIP else {}))
            if r.get('second'):
                c['second'] = {'source': r['second'][0], 'count': r['second'][1]}
            for k in ('pct', 'amount', 'txs', 'active', 'of', 'newest'):
                if k in r:
                    c[k] = round(r[k], 3) if k == 'pct' else r[k]
            had = {h[0] for h in c['history']}
            c['history'] += [h for h in r.get('past', []) if h[0] not in had and h[0] != day]
            c['history'] = [h for h in c['history'] if h[0] != day] + [[day, r['n']]]
            c['history'].sort()
            save()
    save()
    if a.report and ask:
        with open(a.report, 'a', encoding='utf-8') as f:
            f.write('\n## Addresses in use: look at these\n' + '\n'.join(ask) + '\n')
    print(f'{len(ids) - len(bad)} of {len(ids)} chains updated')


if __name__ == '__main__':
    main()
