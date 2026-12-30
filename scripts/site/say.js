/* Post-Quantum Blockchains · what a share says (2026-12-16 design). One place for the words on every share image and in every
   share text: PQSay.of(facts) gives the headline, the one supporting line and the figure of an image (drawn by cards.js), and
   the text to post with it: first the conclusion with its number, then a short line that leads to the page, then the link.

   The facts are small records worked out from the data: by scripts/share.py for a page (page data "sf", link-preview jobs)
   and by cardFacts() in app.js for the image maker. No chain's stage, name or count is written here.

   Words: for someone who meets the subject for the first time. The six steps are called what the site calls them (STEPS below, 0.7.39:
   one set of names everywhere; what a holder can do with it is an explanation, never a name), no stage numbers (JARGON; the browser tests and
   scripts/site/og_cards.js hold every image and text to it), and never "safe" or "secure". A chain whose signatures work but whose
   official wallet does not support them says so in its headline.

   Marks: [x] the part in the card's colour, {x} a big number, *x* bold, a line break where the line should end.
   Loaded with app.js (scripts/build_site.py and prerender.js put search.js and this file in front of it). */
"use strict";
const PQSay = (() => {
  const JARGON = /\bstages?\s*\d|safe\b|\bsecure|\bpost-quantum native\b|阶段\s*\d|可选启用|原生抗量子|安全/i;
  const isZh = () => lang === "zh";
  /* one space between Chinese and Latin letters or digits, as the site writes it (the marks above do not count) */
  const cj = (s) => s.replace(/([㐀-鿿])([[*{]*)(?=[A-Za-z0-9])/g, "$1 $2").replace(/([A-Za-z0-9%])([\]*}]*)(?=[㐀-鿿])/g, "$1$2 ").replace(/([㐀-鿿][\]*}]*) (?=[[*{]*[㐀-鿿])/g, "$1");
  const z = (cn, en) => isZh() ? cj(cn) : en;
  const join = (a) => a.length < 2 ? a.join("") : a.slice(0, -1).join(isZh() ? "、" : ", ") + (isZh() ? "和" : " and ") + a[a.length - 1];
  const nm = (c) => c.n.replace(/ Protocol$/, "");
  const plain = (s) => s.replace(/[[\]{}*]/g, "").replace(/\n/g, isZh() ? "" : " ");
  const is = (n) => n === 1 ? "is" : "are";
  /* the six steps, in the site's own stage names (app.js stageName; tests/test_share_words.py holds the two lists together) */
  const STEPS = () => isZh() ? ["暂无公开进展", "研究", "提案", "测试网", "主网可选", "主网默认"] : ["No public work", "Research", "Proposal", "Testnet", "Mainnet opt-in", "Mainnet default"];
  const chainsN = (n) => z(`${n} 条`, `${n} chain${n === 1 ? "" : "s"}`);
  /* 0.7.39: a chain at the proposal step whose contracts can already check these signatures (c.cc: scripts/steps.py contract_checks, "testnet",
     "mainnet" or "accounts"). Its news says "works on testnet" beside the step "Proposal"; this half sentence says why both are true */
  const ccOn = (c) => c.cc === "testnet" ? z("测试网", "testnet") : z("主网", "mainnet"); /* "accounts": on mainnet, and a contract account can already ask for them (Stellar), so only ordinary accounts cannot */
  const contractLine = (c, row) => row && !isZh() ? `${c.cc === "testnet" ? "Testnet" : "Mainnet"} contracts check these signatures; ${c.cc === "accounts" ? "ordinary accounts" : c.nc ? "accounts" : "holders"} can't use them yet` /* one line of the board */ : z(`${ccOn(c)}合约能验证，${c.cc === "accounts" || c.nc ? "普通账户" : "持币人"}还不能用它转账`, `Contracts on ${ccOn(c)} can check these signatures, but ${c.cc === "accounts" ? "ordinary accounts" : c.nc ? "accounts" : "holders"} can't use them for transfers yet`);
  /* what is left out of a picture is counted in words */
  const moreOf = (n) => z(`还有 ${n} 条`, `+${n} more`);
  /* a chain by what its holders can do (share.py use_of): can = today with an official tool or by default; half = the
     network takes the signatures but no official wallet or tool is known */
  const can = (c) => c.u === "default" || c.u === "switch", half = (c) => ["nowallet", "notool", "sdk"].includes(c.u);
  const stairs = (c) => ({ k: "stairs", at: c.s, id: c.id });
  const date = (d) => isZh() ? `${+d.slice(5, 7)} 月 ${+d.slice(8, 10)} 日` : `${+d.slice(8, 10)} ${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][+d.slice(5, 7) - 1]}`;

  const day = (d) => (isZh() ? d : `${date(d)} ${d.slice(0, 4)}`);

  /* ---------- the share text standard (2026-12-17): a hook, the value, a reason to click ----------
     o.pl = { h: the hook, m: [lines of value, the last dropped first when the post is too long], e: the reason to click }.
     Every line comes from the page's own facts; a fact the entry lacks leaves its line out. */
  const sents = (s) => (s || "").replace(/\*\*|[[\]{}]/g, "").replace(/\s+/g, " ").trim().replace(isZh() ? /([。！？])/g : /([.!?])\s+(?=[A-Z0-9“"(])/g, "$1\n").split("\n").reduce((o, x) => { if (o.length && /(^|\s)[A-Z]\.$/.test(o[o.length - 1])) o[o.length - 1] += " " + x; else o.push(x); return o; }, []).map((x) => x.trim())  /* no lookbehind: older Safari does not run a script with one */.filter((x) => x.length > (isZh() ? 4 : 5));
  /* the first sentences of a page text that fit `room` characters together (at least one, if it is a sentence at all) */
  const tick = (c) => (c.k && c.k.length <= 6 && c.k.toUpperCase() !== nm(c).toUpperCase() ? "$" + c.k.toUpperCase() : "");
  /* who a line is for: "Holding ZEC? " / "ZEC 持有者：". A chain with no coin of its own, or whose coin nobody can hold yet (share.py
     nobody_holds: Tempo, Arc), has users, not holders: "Using Tempo? " / "在用 Tempo："; it goes before a whole sentence. */
  const hd = (c) => { const n = nm(c), T = tick(c); return c.nc ? z(`在用 ${n}：`, `Using ${n}? `) : z(`${T || n} 持有者：`, `Holding ${T || n}? `); };
  /* the freshest dated event that has a plain sentence of its own (share.py fresh_of: the milestone's `news`, only inside 30 days of the
     data date), said with its date: for a chain it is line 2; for a list, a comparison or the overview it is the latest among them. The
     sentence comes from the data and names who did what; never "just" or "today": the date is the claim. No sentence, no news line. */
  const NEWS_LOW = /^(?:A|An|The|One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|After|On|All|Accounts|New|Developers|Researchers|Validators|Experimental|Shielded)(?= )/;
  /* 0.7.60: "not on mainnet yet" is said once in a text. The hook says it ("not yet for real coins"), so the news under it leaves that clause out; where the news opens the text and says it, nothing repeats it */
  const NOT_MAIN = /主网(?:还没有|还不能|还不行|没变)|\bmainnet (?:cannot|does not|doesn|do not|has no|is unchanged|is not)|\bnot mainnet/i;
  const TAIL = /；(?:供测试，)?主网(?:还没有|还不能|还不行|没变)[^；。]*。$|; (?:for testing, not mainnet|mainnet (?:cannot|does not|do not|has no|is unchanged|is not)[^;.]*)\.$/i;
  const noTail = (t) => t.replace(TAIL, z("。", "."));
  const freshOf = (nw) => (nw && nw.d && nw[isZh() ? "zh" : "en"] ? z(`${date(nw.d)}，${nw.zh}`, `On ${date(nw.d)}, ${nw.en.replace(NEWS_LOW, (w) => w.toLowerCase()).replace(/ now(?= )/, "") /* 0.7.60: "On 6 December, Q-BitX now encrypts" had two times in it */}`) : "");
  /* common words a news line may begin with: after "On 24 December, " they are written small (scripts/validate.py reads this list). Core is not one of them: it is also the name of a chain */
  /* a chain's post, in the owner's words (2026-12-17): the hook says who it is for and where the chain stands; the value is the chain's
     own plain line (data/share-lines.json, c.v) or, where there is none, the home page's own pair (up: k of the n major chains that
     need this upgrade have it live); the end says what the link shows. No sentence of the entry itself goes into a post. */
  function chainPl(c, up) {
    const n = nm(c), native = c.g === "native", rl = !!c.rl;
    let hw = false;
    const who = (cn, en) => { hw = true; return z(`${hd(c)}${cn}`, `${hd(c)}${en}`); };
    const x = c.x ? plain(expoT(c.x)).trim() : "";
    let h, e, m = [c.v], hm = null;
    const seeTodo = z("看看它的下一步。", "See what comes next."), seeLeft = z("看看它还差哪几步。", "See what it still has to do.");
    /* the sentence that stands by itself: after a news line, or a first line of the chain's own, nothing says what "them" is. Not "from the start": some pages say the start could not be checked (0.7.60) */
    const many = up && up.nat ? z(`我们收录的链里，${up.nat} 条的主网默认就用抗量子签名。`, `On mainnet, ${up.nat} of the chains we track use quantum-resistant signatures by default.`) : "";
    if (c.u === "default") {
      if (native && c.ns) { /* no sourced start date (share.py ns): the page says so, and the post claims no start */
        h = c.ns === 2 ? who(`${n} 现在只接受抗量子签名。`, `${n} accepts only quantum-resistant signatures today.`) : who(`${n} 默认就用抗量子签名。`, `${n} uses quantum-resistant signatures by default.`);
        m = [c.v];
        e = z("看看它和别的链差在哪。", "See how it compares.");
      } else if (native && c.pf) { /* 0.7.41: no signature at all (share.py proof_only) */
        h = who(rl ? `${n}从现在这条网络启动起，就用抗量子证明保护币，不用签名。` : `${n}从第一个区块起就用抗量子证明保护币，不用签名。`, rl ? `${n} has protected coins with quantum-resistant proofs, not signatures, since its current network started.` : `${n} has protected coins with quantum-resistant proofs, not signatures, since its first block.`);
        m = [c.v];
        e = z("看看它和别的链差在哪。", "See how it compares.");
      } else if (native) {
        h = who(rl ? `${n}从现在这条网络启动起，就用抗量子签名。` : `${n}从第一个区块起就用抗量子签名。`, rl ? `${n} has signed with quantum-resistant keys since its current network started.` : `${n} has signed with quantum-resistant keys since its first block.`);
        m = [up && up.nat ? (c.hk || (c.nw && freshOf(c.nw)) ? many : z(`我们收录的链里，${up.nat} 条的主网默认就用。`, `On mainnet, ${up.nat} of the chains we track use them by default.`)) : "", c.v];
        if (up && up.nat) hm = [many, c.v];
        e = z("看看它和别的链差在哪。", "See how it compares.");
      } else { h = who(`${n} 的新账户已经默认用抗量子签名了。`, `${n} now uses quantum-resistant signatures by default for new accounts.`); e = z("看看它和别的链差在哪。", "See how it compares."); }
    } else if (c.u === "switch") {
      h = who(`${n} 能用抗量子签名了，但你的币不会自动升级。`, `${n} now supports quantum-resistant signatures, but your coins don't switch over by themselves.`); e = seeTodo;
    } else if (c.u === "stopped") {
      h = who(`${n} 的主网停了，恢复之前不能转账，也换不了密钥。`, `${n}'s mainnet has stopped. Until it restarts, nothing can be sent and no key switched.`); e = seeTodo;
    } else if (c.u === "nowallet") {
      h = who(`${n} 的网络已经支持抗量子签名，但官方钱包还不支持。`, `${n}'s network accepts quantum-resistant signatures, but its official wallet doesn't support them yet.`); e = seeTodo;
    } else if (c.u === "notool") {
      h = who(`${n} 的网络已经支持抗量子签名，但还没查到能用它的官方钱包或工具。`, `${n}'s network accepts quantum-resistant signatures, but we found no official wallet or tool for them yet.`); e = seeTodo;
    } else if (c.u === "sdk") {
      h = who(`${n} 的网络已经支持抗量子签名，但查到的官方工具只有开发工具包。`, `${n}'s network accepts quantum-resistant signatures, but we found only a developer tool for them.`); e = seeTodo;
    } else if (c.u === "test") {
      h = c.tk ? who(`${n} 的抗量子签名已经在${c.tk}上跑，真币还用不上。`, `Quantum-resistant signatures are running on ${c.tk} for ${n}, but not yet for real coins.`) : who(`${n} 的抗量子签名已经在测试网上跑，真币还用不上。`, `Quantum-resistant signatures are running on ${n}'s testnet, but not yet for real coins.`); e = z("看看离上线还差什么。", "See what is left before launch.");
    } else if (c.u === "pre") {
      h = who(`${n} 的主网还没上线，它的抗量子签名还用不上。`, `${n} hasn't launched its mainnet yet, so its quantum-resistant signatures can't be used.`); e = z("看看它走到哪一步了。", "See how far it has got.");
    } else if (c.s === 2 && c.cc) {
      h = c.cc === "accounts" && c.v ? who(`${n} 主网合约能验证抗量子签名了。`, `Contracts on ${n}'s mainnet can check quantum-resistant signatures.`) /* its own line says what accounts can and cannot do */
        : who(`${n} ${ccOn(c)}合约能验证抗量子签名了，但你还不能用它转账。`, `Contracts on ${n}'s ${ccOn(c)} can check quantum-resistant signatures, but you can't use them for transfers yet.`); e = seeLeft;
    } else if (c.s === 2) {
      h = who(`${n} 有升级提案了，但还没有能用的抗量子签名。`, `${n} has upgrade proposals, but no quantum-resistant signature you can use yet.`); e = seeLeft;
    } else if (c.s === 1) {
      h = who(`${n} 的抗量子升级还在研究，主网上还用不上。`, `${n}'s quantum upgrade is still in research; nothing is live yet.`); e = seeLeft;
    } else {
      h = who(`没查到 ${n} 有公开的抗量子计划。`, `We found no public plan to make ${n} quantum-resistant.`); e = z("看看走在前面的链做了什么。", "See what the chains ahead of it have done.");
    }
    if (c.hk) h = who(c.hk, c.hk); /* its own report goes further than its stage (share.py hook_of) */
    const gen = up && up.n ? z(`需要升级的 ${up.n} 条主流链里，${up.k} 条已经能用了。`, `${up.k} of the ${up.n} major chains that need this upgrade already have it live.`) : "";
    if (!(c.u === "default" && native)) m = c.v ? [c.v] : [x, c.nw ? "" : gen]; /* where there is news, it takes the place of the filler pair */ /* the home's pair is the value only where the chain has no line of its own */
    /* a chain whose page shows the exposed addresses: what that means, and the question the page answers */
    /* only what the page says (A14, A24): no "first at risk" line; a count of the largest accounts only (Ethereum's) does not ask a holder "are yours among them" */
    if (c.x && c.x.b && c.u !== "default") { m = [c.v || x]; e = c.x.top ? z("看看这个数是怎么算出来的。", "See how the figure was worked out.") : z("你的在不在里面？看看哪些地址已经公开。", "Are yours among them? See which addresses are exposed."); }
    const fr = freshOf(c.nw), ms = m.filter(Boolean), hn = fr && hw && !half(c) ? z(`${hd(c)}${fr}`, `${hd(c)}${fr}`) : "";
    /* the news: as line 2 where it fits beside the hook, else as the hook itself ("Holding X? On 17 December, ...") with the value lines
       after it (not where the hook is the limit a holder must know: no official wallet or tool); where it fits in neither way it is left out
       (n: the news line, hn: the news as the hook) */
    if (c.cc && hn) {
      const says = (t) => /合约|contract/i.test(t || "");
      if (says(fr)) return { h: hn, m: ms, e }; /* the news is the hook's own fact with its day: said once */
      if (!/签名|signature/i.test(fr)) return { h, m: ms, e, n: fr }; /* the news is about something else: it never takes the place of the limit */
      return { h, m: ms, e, n: fr, hn, hm: [...(says(c.v) ? [] : [`${contractLine(c)}${z("。", ".")}`]), c.v].filter(Boolean) }; /* the limit stays where the news becomes the hook */
    }
    if (c.hk) return { h, m: ms, e, ...(fr ? { n: fr } : {}) }; /* 0.7.60: its first line is a limit a holder must know (Raqcoin's broken old keys): the news never takes its place */
    return { h, m: ms, e, ...(fr ? { n: /真币还用不上|not yet for real coins/.test(h) ? noTail(fr) : fr } : {}), ...(hn ? { hn, ...(hm ? { hm: hm.filter(Boolean) } : {}) } : {}) };
  }

  /* ---------- one chain ---------- */
  const CHAIN = {
    default: (n) => ({ tone: "yes", h: z("[默认就用]\n抗量子签名", "[On by default:]\nquantum-resistant\nsignatures"), sub: z("新账户不用自己开启", "New accounts have nothing to switch on"),
      t: z(`${n}的新账户默认就用抗量子签名，不用自己开启。`, `${n} uses quantum-resistant signatures by default: new accounts have nothing to switch on.`), q: z("用的是哪种签名、证据在哪：", "Which signature it uses, with the evidence:") }),
    switch: (n) => ({ tone: "yes", h: z("[今天就能用]\n抗量子签名", "[You can use]\nquantum-resistant\nsignatures today"), sub: z("要自己开启，不是默认", "You can turn them on yourself"),
      t: z(`${n}今天就能用抗量子签名，不过要自己开启，不是默认。`, `${n} lets you use quantum-resistant signatures today, but you have to turn them on yourself.`), q: z("怎么开、还差什么：", "How to turn them on, and what is still missing:") }),
    stopped: (n) => ({ tone: "no", h: z("[主网停了]\n现在换不了密钥", "[Mainnet has stopped:]\nno key can be\nswitched now"), sub: z("恢复之前也不能转账", "Nothing can be sent until it restarts"),
      t: z(`${n}的主网停了，恢复之前不能转账，也换不了密钥。`, `${n}'s mainnet has stopped. Until it restarts, nothing can be sent and no key switched.`), q: z("停之前做到哪一步：", "How far it had got:") }),
    nowallet: (n) => ({ tone: "yes", warn: true, h: z("抗量子签名能用了\n[但官方钱包不支持]", "Quantum-resistant\nsignatures work,\n[but not in the\nofficial wallet]"), sub: z("要用别的工具自己签名", "You need other tools to sign"),
      t: z(`${n}的网络已经支持抗量子签名，但官方钱包还不支持。`, `${n}'s network accepts quantum-resistant signatures, but its official wallet does not support them yet.`), q: z("现在还能怎么用：", "What holders can do for now:") }),
    notool: (n) => ({ tone: "yes", warn: true, h: z("抗量子签名能用了\n[但没查到官方工具]", "Quantum-resistant\nsignatures work,\n[but we found no\nofficial tool]"), sub: z("要自己开启，不是默认", "They are not the default"),
      t: z(`${n}的网络已经支持抗量子签名，但还没查到能用它的官方钱包或工具。`, `${n}'s network accepts quantum-resistant signatures, but we found no official wallet or tool for them yet.`), q: z("现在做到哪一步了：", "Where it stands now:") }),
    sdk: (n) => ({ tone: "yes", warn: true, h: z("抗量子签名能用了\n[官方工具只有开发包]", "Quantum-resistant\nsignatures work,\n[official tool for\ndevelopers only]"), sub: z("要自己开启，不是默认", "They are not the default"),
      t: z(`${n}的网络已经支持抗量子签名，但查到的官方工具只有开发工具包。`, `${n}'s network accepts quantum-resistant signatures, but we found only a developer tool for them.`), q: z("现在做到哪一步了：", "Where it stands now:") }),
    test: (n, s, tk) => ({ tone: "no", h: z("抗量子签名\n[还在测试]", "[Only in testing:]\nquantum-resistant\nsignatures"), sub: z("真币今天还用不上", "Real coins can't use them yet"),
      t: z(`${n}的抗量子签名还只在${tk || "测试网"}上，真币今天用不上。`, `${n} has quantum-resistant signatures on ${tk || "a testnet"} only. Real coins can't use them yet.`), q: z("离上线还差什么：", "What is left before they go live:") }),
    pre: (n) => ({ tone: "no", h: z("[主网还没上线]\n抗量子签名用不上", "[Mainnet\nnot launched yet]"), sub: z("现在还没有真币可用", "Nothing for real coins to use yet"),
      t: z(`${n}的主网还没上线，它的抗量子签名今天还用不上。`, `${n} has not launched its mainnet, so its quantum-resistant signatures can't be used for real coins yet.`), q: z("现在做到哪一步了：", "How far it has got:") }),
    low: (n, s) => ({ tone: "no", h: z("[还没有]\n抗量子签名", "Still [no]\nquantum-resistant\nsignatures"),
      sub: s === 2 ? z("有升级提案，还没上线", "An upgrade is proposed, not live") : s === 1 ? z("还在研究，主网还用不上", "Still research, nothing live on mainnet yet") : z("还没有公开的计划或提案", "No public plan or proposal yet"),
      t: z(`${n}主网还没有抗量子签名。`, `${n} has no quantum-resistant signatures on its mainnet yet.`),
      q: s === 2 ? z("有升级提案，还没上线。提案说了什么：", "An upgrade is proposed but not live. What it would change:") : s === 1 ? z("团队还在研究，主网还用不上。接下来看什么：", "Its developers are working on it; nothing is live on mainnet yet. What to watch next:") : z("还没有公开的计划或提案。接下来看什么：", "There is no public plan or proposal yet. What to watch next:") }),
  };
  /* published figures of coins whose public key is already visible on chain (c.x, share.py expo_of) */
  const expoSub = (x) => x.top ? z(`{${x.a}}公钥已公开\n只算余额最大的 ${x.top} 个账户`, `{${x.a}}\nin the ${x.top} largest accounts have exposed public keys`)
    : z(`{${x.a}}\n公钥已经公开在链上`, `{${x.a}}\nalready have public keys exposed on chain`);
  const expoT = (x) => x.top ? z(`余额最大的 ${x.top} 个账户里，${x.b}的公钥已经公开在链上。`, `${x.b} in the ${x.top} largest accounts already have public keys exposed on chain. `)
    : z(`${x.b}的公钥已经公开在链上${x.p ? `，占已发行的 ${x.p}` : ""}。`, `${x.b} already have public keys exposed on chain${x.p ? `, ${x.p} of the supply issued` : ""}. `);
  function chain(c, up) {
    const n = nm(c), o = (CHAIN[c.u] || CHAIN.low)(n, c.s, c.tk), low = !CHAIN[c.u] || c.u === "low";
    if (c.pf && c.u === "default") { o.h = z("[默认就用]\n抗量子证明", "[On by default:]\nquantum-resistant\nproofs"); o.sub = z("用证明保护币，没有签名", "Proofs protect the coins, not signatures"); o.t = z(`${n}默认用抗量子证明保护币，不用签名。`, `${n} protects coins with quantum-resistant proofs by default, not with signatures.`); o.q = z("用的是哪种证明、出处在哪：", "Which proof it uses, with the evidence:"); }
    if (c.hk) { o.t = c.hk; o.h = z("抗量子签名\n[称已上线，未核实]", "Quantum-resistant\nsignatures: [reported\nlive, not confirmed]"); o.sub = z("项目方的说法，我们还没有核实", "The project says so; we have not confirmed it"); }
    if (low && c.s === 2 && c.cc) o.sub = contractLine(c);
    if (low && c.x) { o.sub = expoSub(c.x); o.q = expoT(c.x) + z("升级走到哪了：", "How far the upgrade is:"); }
    /* the picture says who it is for before the plain line under its headline (the standard's hook): "Holding ZEC? Real coins can't use them yet."; the plain line alone is the fallback where it does not fit */
    const T = tick(c), sub = o.sub;
    if (T && typeof sub === "string" && !/[{\n]/.test(sub) && c.g !== "native") o.sub = [z(`${hd(c)}${sub}`, `${hd(c)}${sub}`), sub];
    return { ...o, who: c.id, fig: stairs(c), pl: chainPl(c, up) };
  }

  /* ---------- several chains ---------- */
  /* what each chain of a comparison has done, grouped, furthest behind first: "比特币和以太坊还在提案，Solana 还在研究" */
  const DID = (u, s, k) => ({ default: z("默认就用", k > 1 ? "use them by default" : "uses them by default"), switch: z("已经能用了", "can use them today"), stopped: z("主网停了，现在用不了", k > 1 ? "cannot use them now, their mainnets have stopped" : "cannot use them now, its mainnet has stopped"), nowallet: z("能用，但官方钱包不支持", k > 1 ? "have them, but not in the official wallet" : "has them, but not in the official wallet"),
    notool: z("能用，但没查到官方工具", k > 1 ? "have them, but we found no official tool" : "has them, but we found no official tool"), sdk: z("能用，但官方工具只有开发包", k > 1 ? "have them, but the official tool is for developers" : "has them, but the official tool is for developers"), test: z("还在测试", k > 1 ? "are still testing" : "is still testing"), pre: z("主网还没上线", k > 1 ? "have not launched" : "has not launched") })[u]
    || [z(k > 1 ? "都还没有计划" : "还没有计划", k > 1 ? "have no public plan" : "has no public plan"), z(k > 1 ? "都还在研究" : "还在研究", k > 1 ? "are still studying them" : "is still studying them"), z(k > 1 ? "都还在提案" : "还在提案", k > 1 ? "are at the proposal step" : "is at the proposal step")][s];
  function did(cs) {
    const g = []; for (const c of cs) { const k = CHAIN[c.u] && c.u !== "low" ? c.u : "s" + c.s, e = g.find((x) => x.k === k); e ? e.cs.push(c) : g.push({ k, cs: [c] }); }
    const p = g.map(({ cs: l }) => cj(`${join(l.map(nm))}${isZh() ? "" : " "}${DID(l[0].u, l[0].s, l.length)}`)), sep = p.some((x) => /[,，]/.test(x.replace(join(g[0].cs.map(nm)), ""))), s = isZh() ? p.join(sep ? "；" : "，") : sep ? p.join("; ") : p.length < 2 ? p[0] : `${p.slice(0, -1).join(", ")} and ${p[p.length - 1]}`;
    return isZh() ? s + "。" : `Quantum-resistant signatures: ${s}.`;
  }
  /* a step's height is how far it is, never how many stand on it: each step carries its place (at) and its count (n) in words, an empty one too */
  const onSteps = (cs) => ({ k: "cols", steps: 1, cols: STEPS().map((l, i) => { const ids = cs.filter((c) => c.s === i).map((c) => c.id); return { l, ids, yes: i >= 4, at: i ? z(`第 ${i} 步`, `Step ${i}`) : z("起点", "Start"), n: chainsN(ids.length) }; }) });
  /* what stands between the holders and a network that already takes the signatures */
  const LACK = (c) => c.u === "nowallet" ? z(`${nm(c)}官方钱包不支持`, `not in ${nm(c)}'s official wallet`) : z(`${nm(c)}没查到官方工具`, `no official tool found on ${nm(c)}`);
  function compare(cs) {
    const off = (c) => c.u === "stopped"; /* it has them, and its mainnet makes no blocks */
    const ok = cs.filter(can), hf = cs.filter(half), no = cs.filter((c) => !can(c) && !half(c)), N = cs.length; let h;
    if (N === 1) { /* one chain left on the timeline: named, not "None of these 1" */
      const a = nm(cs[0]);
      h = ok.length ? z(`${a}\n[今天能用]抗量子签名`, `${a}: [yes], quantum-resistant signatures can be used today`) : hf.length ? z(`${a}\n网络支持抗量子签名\n[但${cs[0].u === "nowallet" ? "官方钱包不支持" : "没查到官方工具"}]`, `Quantum-resistant signatures: [${LACK(cs[0])}]`) : z(`${a}\n[还用不上]抗量子签名`, off(cs[0]) ? `${a}: [mainnet has stopped], quantum-resistant signatures cannot be used now` : `${a} [has no] quantum-resistant signatures yet`);
    } else if (N === 2) {
      const [a, b] = cs.map(nm), pair = z(`${a}和${b}`, `${a} and ${b}`);
      if (ok.length === 2) h = z(`${pair}的主网\n[都能用]抗量子签名`, `${pair}: [both offer] quantum-resistant signatures on mainnet`);
      else if (no.length === 2) h = z(`${pair}的主网\n[都还用不上]抗量子签名`, no.some(off) ? `${pair}: [neither] can use quantum-resistant signatures on mainnet now` : `${pair}: [neither] has quantum-resistant signatures on mainnet yet`);
      else if (ok.length && no.length) h = z(`[${nm(ok[0])}主网能用]抗量子签名\n${nm(no[0])}主网${off(no[0]) ? "停了" : "还没有"}`, `Quantum-resistant signatures on mainnet: [yes on ${nm(ok[0])}], ${off(no[0]) ? `not now on ${nm(no[0])}, which has stopped` : `not yet on ${nm(no[0])}`}`);
      else if (hf.length === 2) h = hf.every((c) => c.u === "nowallet") ? z(`${pair}\n网络支持抗量子签名\n[但官方钱包都不支持]`, `${pair}: the networks are ready, [the official wallets are not]`) : z(`${pair}\n网络支持抗量子签名\n[但没查到官方工具]`, `${pair}: the networks are ready, but [we found no official tool]`);
      else if (ok.length) h = z(`[${nm(ok[0])}主网能用]抗量子签名\n${LACK(hf[0])}`, `Quantum-resistant signatures on mainnet: [yes on ${nm(ok[0])}], ${LACK(hf[0])}`);
      else h = z(`抗量子签名，[${LACK(hf[0])}]\n${nm(no[0])}还用不上`, `Quantum-resistant signatures: [${LACK(hf[0])}], nothing live on ${nm(no[0])}`);
    } else h = ok.length === N ? z(`这 ${N} 条链的主网\n[都能用]抗量子签名`, `[All ${N} chains] offer quantum-resistant signatures on mainnet`)
      /* 0.7.46: one or two are named, and it says mainnet; "2 of these 4" sent the reader to the rows below to find out which */
      : ok.length <= 2 && ok.length ? ((w, opt) => z(`[${w}]的主网\n${opt ? "可以选用" : "能用"}抗量子签名`, opt ? `[${w}] let${ok.length === 1 ? "s" : ""} holders opt in to quantum-resistant signatures on mainnet` : `[${w}] offer${ok.length === 1 ? "s" : ""} quantum-resistant signatures on mainnet`))(join(ok.map(nm)), ok.every((c) => c.u !== "default"))
      : ok.length ? z(`这 ${N} 条链里，[${ok.length} 条]的主网\n能用抗量子签名`, `[${ok.length} of these ${N}] offer quantum-resistant signatures on mainnet`)
        : hf.length ? z(`这 ${N} 条链，抗量子签名\n[都没查到官方工具能用]`, `Quantum-resistant signatures: [no official tool] found on any of these ${N}`) : z(`这 ${N} 条链的主网\n[都还用不上]抗量子签名`, no.some(off) ? `[None of these ${N}] can use quantum-resistant signatures on mainnet now` : `[None of these ${N}] has quantum-resistant signatures on mainnet yet`);
    const o = { tone: "v", h, fig: onSteps(cs), t: did(cs), t2: `${isZh() ? h.replace(/[[\]]/g, "").replace(/([^，])\n(?=\S)/, N === 2 ? "$1，" : "$1").replace(/\n/g, "") : plain(h)}${z("。", ".")}`, q: z(N === 2 ? "两条链的抗量子进度，并排看：" : `${N} 条链的抗量子进度，并排看：`, "What each one still lacks, side by side:") };
    /* hook: who is ahead; value: where each one stands in plain words; end: add your own */
    const WHERE = [z("还没有计划", "no public plan yet"), z("还在研究", "still studying it"), z("还在提案，没上线", "a proposal, not live"), z("只在测试网上", "on a testnet only"), z("能用，要自己开启", "live, but you turn it on yourself"), z("默认就用", "on by default")];
    const where = (c) => (can(c) ? (c.u === "default" ? WHERE[5] : WHERE[4]) : half(c) ? (c.u === "nowallet" ? z("网络支持，官方钱包不支持", "the network accepts them, the official wallet does not") : z("网络支持，没查到官方工具", "the network accepts them, no official tool found")) : off(c) ? z("主网停了，现在用不了", "its mainnet has stopped, so not now") : c.u === "pre" ? z("主网还没上线", "mainnet not launched") : c.s === 3 && c.tk ? z(`只在${c.tk}上`, `on ${c.tk} only`) : c.s === 2 && c.cc ? z("合约能验证，还不能用来转账", "contracts can check them, transfers can't use them") : WHERE[Math.min(c.s, 3)]);
    o.pl = { h: o.t2, m: [cs.slice(0, 4).map((c) => `${nm(c)}${z("", ": ")}${where(c)}`).join(z("；", "; ")) + z("。", ".")], e: N === 2 ? z("你的币呢？加进来比一比。", "And your coin? Add it and compare.") : z("你的币呢？也加进来比一比。", "And your coin? Add it to the comparison.") };
    return o;
  }
  /* the largest chains: how many have nothing for holders yet, and which do. One whose network takes the signatures without
     a known official wallet or tool (half) is never said to "offer" them: the line says what it lacks */
  function big(f) {
    /* 0.7.25: the home page's own headline figure (k of all N listed chains live on mainnet), the same in the image and the text */
    if (f.all) { const [N, k] = f.all, t = z(`${N} 条区块链里，${k} 条的主网支持抗量子签名。`, `${k} of ${N} blockchains support quantum-resistant signatures on mainnet.`);
      return { tone: "v", h: z(`${N} 条区块链里，[${k} 条]的主网\n支持抗量子签名`, `[${k} of ${N}] blockchains support quantum-resistant signatures on mainnet`), sub: z("你的币在里面吗？", "Is your coin one of them?"),
        fig: { k: "grid", ids: f.ids || [], on: f.ids || [], all: k }, t, q: z("查查你的币走到哪一步了：", "Check how far your coin has got:"), pl: { h: t, m: [], e: z("找找你的币在哪一步。", "Find where your coin stands.") } }; }
    const N = f.n, k = N - f.can.length, ok = f.can.filter((c) => !half(c)), hf = f.can.filter(half), few = f.can.length <= 3, one = f.can.length === 1;
    const lack = hf.every((c) => c.u === "nowallet") ? z("官方钱包还不支持", "official wallet support is still missing") : z("没查到官方工具", "we found no official tool");
    const line = (b, count) => { const L = (cs) => join(cs.map((c) => b(nm(c)))), s = ok.length === 1 ? "s" : "";
      if (!few || count) return hf.length ? z(`另外 ${f.can.length} 条网络支持，其中 ${hf.length} 条${lack}`, `The other ${one ? "one accepts" : `${f.can.length} accept`} them, but ${lack} for ${hf.length}`) : z(`另外 ${f.can.length} 条今天能用`, `The other ${one ? "one offers" : `${f.can.length} offer`} them today`);
      if (!hf.length) return z(`能用的只有 ${L(ok)}`, `Only ${L(ok)} offer${s} them today`);
      return (ok.length ? z(`${L(ok)} 能用，`, `${L(ok)} offer${s} them today; `) : "") + z(`${L(hf)} ${ok.length ? "" : "网络支持，但"}${lack}`, `${ok.length ? "" : "Only "}${L(hf)} accept${hf.length === 1 ? "s" : ""} them, but ${lack}`); };
    const none = !f.can.length, tell = z("你的币在里面吗？", "Is your coin one of them?");
    /* 0.7.14: the home card counts the page's major chains (6 of 69), so it says "major", not "top N" / "N largest" (the image maker's top-20 style keeps its words) */
    const majw = (o) => { if (!f.maj) return o; const w = (s) => typeof s !== "string" ? s : s.replace(/前 (\d+) 大区块链/g, "$1 条主流区块链").replace(/None of the top (\d+)/g, "None of the $1 major").replace(/of the top (\d+)/g, "of $1 major").replace(/None of the (\d+) largest blockchains/g, "None of the $1 major blockchains").replace(/of the (\d+) largest blockchains/g, "of $1 major blockchains")
        .replace(/(\d+ major\]?)(\s)blockchains/g, "$1$2blockchains that need upgrading").replace(/(\d+) 条主流区块链/g, "需要升级的 $1 条主流区块链"); /* A3: which major chains */
      return { ...o, h: w(o.h), sub: w(o.sub), t: w(o.t), t2: w(o.t2) }; };
    const bo = majw({ tone: "no",
      h: none ? (f.fig ? z(`前 ${N} 大区块链里\n[没有一条]能用抗量子签名`, `[None of the top ${N}] blockchains has quantum-resistant signatures yet`) : z(`前 ${N} 大区块链\n[没有一条]今天\n能用抗量子签名`, `[None of the top ${N}]\nblockchains has\nquantum-resistant\nsignatures yet`))
        : f.fig ? z(`前 ${N} 大区块链里，[${k} 条]\n今天还用不上抗量子签名`, `[${k} of the top ${N}] blockchains have no quantum-resistant signatures yet`) : z(`前 ${N} 大区块链\n[${k} 条]今天\n还用不上抗量子签名`, `[${k} of the top ${N}]\nblockchains have no\nquantum-resistant\nsignatures yet`),
      sub: none ? tell : `${line((x) => `*${x}*`).replace(/能用，/, f.fig ? "能用，" : "能用，\n")}${isZh() && !f.fig && !hf.length ? `\n${tell}` : ""}`,
      fig: f.fig || { k: "grid", ids: f.ids || [], on: f.can.map((c) => c.id) },
      t: !none ? z(`前 ${N} 大区块链里，${k} 条今天还用不上抗量子签名，${line((x) => x)}。`, `${k} of the ${N} largest blockchains have no quantum-resistant signatures yet. ${line((x) => x)}.`) : z(`前 ${f.n} 大区块链里，今天还没有一条能用抗量子签名。`, `None of the ${f.n} largest blockchains has quantum-resistant signatures yet.`),
      t2: none ? null : z(`前 ${N} 大区块链里，${k} 条今天还用不上抗量子签名，${line((x) => x, true)}。`, `${k} of the ${N} largest blockchains have no quantum-resistant signatures yet. ${line((x) => x, true)}.`), /* names too long for one post: the count alone */
      q: f.top ? z("是哪些链、各走到哪一步：", "Which ones, and how far each has got:") : z("查查你的币走到哪一步了：", "Check how far your coin has got:") });
    /* the sentences that name the live chains; a long list of names falls back on the one with their count (t2) */
    let ts = sents(bo.t); if (bo.t2 && xlen(ts.join(" ")) > 190) ts = sents(bo.t2);
    const hook = ts[0] || bo.t;
    return { ...bo, pl: { h: hook, m: ts.slice(1), e: z("找找你的币在哪一步。", "Find where your coin stands.") } };
  }

  /* ---------- filtered views: what the chains in each have in common, after "38 条链" / "38 blockchains" ----------
     [Chinese, English plural, English singular]; tests/test_share_words.py requires an entry for every view the site has */
  const CONS = (cn, en) => [`用${cn}来达成共识`, `run on ${en}`, `runs on ${en}`], ALG = (cn, en) => [`在用或考虑${cn}签名`, `use or consider ${en} signatures`, `uses or considers ${en} signatures`];
  const VIEW = {
    "cov-default": ["[默认就用]抗量子签名", "use quantum-resistant signatures [by default]", "uses quantum-resistant signatures [by default]"],
    "cov-none": ["主网[还没有]抗量子签名", "have [no quantum-resistant signatures] yet", "has [no quantum-resistant signatures] yet"],
    "cov-optin": ["的抗量子签名[要自己开启]", "have quantum-resistant signatures you [turn on yourself]", "has quantum-resistant signatures you [turn on yourself]"],
    "cov-testnet": ["抗量子签名[还在测试]", "have quantum-resistant signatures [only in testing]", "has quantum-resistant signatures [only in testing]"],
    "stage-0": ["[还没有公开的]抗量子计划", "have [no public plan] for quantum resistance", "has [no public plan] for quantum resistance"],
    "stage-1": ["[还在研究]抗量子签名", "are [still studying] quantum-resistant signatures", "is [still studying] quantum-resistant signatures"],
    "stage-2": ["有抗量子方案，[还没上线]", "have a quantum-resistance plan, [not live yet]", "has a quantum-resistance plan, [not live yet]"],
    "cat-native": ["上线起[默认就用]抗量子签名", "have used quantum-resistant signatures [by default] since launch", "has used quantum-resistant signatures [by default] since launch"],
    "cat-needs-upgrade": ["上线时用的是[普通签名]", "launched with [ordinary signatures]", "launched with [ordinary signatures]"],
    "cat-pre-mainnet": ["[主网还没上线]", "have [not launched] their mainnet", "has [not launched] its mainnet"],
    "view-use": ["的主网[支持抗量子签名]", "support quantum-resistant signatures [on mainnet]", "supports quantum-resistant signatures [on mainnet]"],
    "view-claim": ["目前[只有项目方的说法]", "have [only the project's word] so far", "has [only the project's word] so far"],
    "view-custom": ["用[自己设计的]签名算法", "use a signature [they designed themselves]", "uses a signature [it designed itself]"],
    "view-quiet": ["[一年没有]抗量子新进展", "had [no new step] on quantum resistance in a year", "had [no new step] on quantum resistance in a year"],
    "view-move": ["近三个月[有抗量子新进展]", "took [a new step] on quantum resistance in the last three months", "took [a new step] on quantum resistance in the last three months"],
    "agility-yes": ["[已具备]密码敏捷性，能换签名算法", "are [crypto-agile]: they can swap the signature algorithm", "is [crypto-agile]: it can swap the signature algorithm"],
    "agility-fork": ["换签名算法[要靠协议升级]", "need [a protocol upgrade] to change the signature algorithm", "needs [a protocol upgrade] to change the signature algorithm"],
    "agility-unknown": ["能否换签名算法[还没说明]", "have [not said] whether they can change the signature algorithm", "has [not said] whether it can change the signature algorithm"],
    "audit-na": ["[没有审计记录]", "have [no audit on record]", "has [no audit on record]"],
    "audit-unknown": ["的抗量子代码[审计情况不明]", "have quantum-resistant code whose audit status is [unclear]", "has quantum-resistant code whose audit status is [unclear]"],
    "cov-contract": ["的抗量子签名[只有合约钱包能用]", "have quantum-resistant signatures [only in contract wallets]", "has quantum-resistant signatures [only in contract wallets]"],
    "mig-noscheme": ["还[没有]可换的抗量子签名方案", "have [no quantum-resistant scheme yet] to switch to", "has [no quantum-resistant scheme yet] to switch to"],
    "audit-none-found": ["的抗量子代码[没找到审计]", "have [no audit we could find] of their quantum-resistant code", "has [no audit we could find] of its quantum-resistant code"],
    "audit-partial": ["的抗量子代码[只审计了一部分]", "have quantum-resistant code that is [only partly audited]", "has quantum-resistant code that is [only partly audited]"],
    "audit-audited": ["的抗量子代码[有审计报告]", "have [an audit] of their quantum-resistant code", "has [an audit] of its quantum-resistant code"],
    /* how many signatures one payment needs (0.7.52); a chain counts by any way it offers, on mainnet or a testnet; "classical" is mainnet's only way */
    "sgn-one": ["的付款[一个抗量子签名]就够", "take [one quantum-resistant signature] per payment", "takes [one quantum-resistant signature] per payment"],
    "sgn-both": ["的付款能让[传统和抗量子签名]一起签", "can check [a classical and a quantum-resistant signature] together", "can check [a classical and a quantum-resistant signature] together"],
    "sgn-pqs": ["的付款能让[两种抗量子签名]一起签", "can check [two quantum-resistant signatures] together", "can check [two quantum-resistant signatures] together"],
    "sgn-proof": ["付款[不用签名，用证明]", "take [a proof, not a signature], for a payment", "takes [a proof, not a signature], for a payment"],
    "sgn-classical": ["的主网[只用传统签名]", "use [only classical signatures] on mainnet", "uses [only classical signatures] on mainnet"],
    "sgn-unknown": ["一笔付款要几个签名，我们[还没查到]", "need a number of signatures per payment [we could not confirm]", "needs a number of signatures per payment [we could not confirm]"],
    "burn-true": ["[会销毁]一部分币", "[burn] some of their coins", "[burns] some of its coins"],
    "cons-bft": CONS("[指定节点名单]", "a [list of trusted nodes]"), "cons-dpos": CONS("[投票选出的节点]", "[elected] block producers"), "cons-hybrid": ["[挖矿和质押]一起用", "combine [mining and staking]", "combines [mining and staking]"],
    "cons-other": CONS("[别的办法]", "[another kind] of consensus"), "cons-poa": CONS("[授权节点]", "[approved] block producers"), "cons-pom": CONS("[自称的「数学证明」]", "what the project calls [Proof of Math]"),
    "cons-pos": CONS("[质押]", "[staking]"), "cons-pow": ["靠[挖矿]出块", "run on [mining]", "runs on [mining]"], "cons-pox": CONS("[转移证明]", "[proof of transfer]"),
    "cons-rollup": ["是[二层网络]", "are [layer 2 networks]", "is [a layer 2 network]"], "cons-storageproof": CONS("[存储证明]", "[proof of storage]"), "cons-unverified": ["的出块方式[还没核实]", "have a consensus method [we have not verified]", "has a consensus method [we have not verified]"],
    /* NIST's names (app.js SFAMS): each has its words before a chain picks it */
    "fam-lattice": ALG("[格密码]", "[lattice-based]"), "fam-hash": ALG("[哈希]", "[hash-based]"), "fam-multivariate": ALG("[多变量]", "[multivariate]"), "fam-code": ALG("[编码]", "[code-based]"), "fam-isogeny": ALG("[同源]", "[isogeny-based]"),
    "fam-mpcith": ALG("[MPC-in-the-Head]", "[MPC-in-the-Head]"), "fam-symmetric": ALG("[对称密码]", "[symmetric-based]"), "fam-notsig": ["[用证明代替签名]", "use [a proof instead of a signature]", "uses [a proof instead of a signature]"],
    "fam-none": ["[还没选定]抗量子签名算法", "have [not picked] a quantum-resistant signature", "has [not picked] a quantum-resistant signature"],
    "issue-capped-emission": ["[总量有上限]，慢慢发行", "have [a supply cap] and issue coins over time", "has [a supply cap] and issues coins over time"], "issue-fixed-supply": ["的币[总量固定]", "have [a fixed supply]", "has [a fixed supply]"],
    "issue-inflationary": ["[一直在增发]", "[keep issuing] new coins", "[keeps issuing] new coins"], "issue-other": ["用[别的发行方式]", "issue coins [another way]", "issues coins [another way]"], "issue-unverified": ["的发行方式[还没核实]", "have an issuance model [we have not verified]", "has an issuance model [we have not verified]"],
    "mig-available": ["[已经能换]成抗量子签名", "let holders [switch now] to quantum-resistant signatures", "lets holders [switch now] to quantum-resistant signatures"], "mig-native": ["[不用换]，本来就是抗量子签名", "need [no switch]: quantum-resistant from the start", "needs [no switch]: quantum-resistant from the start"],
    "mig-planned": ["[打算换]成抗量子签名", "[plan to switch] to quantum-resistant signatures", "[plans to switch] to quantum-resistant signatures"], "mig-testnet": ["换抗量子签名[还在测试]", "are [still testing] the switch to quantum-resistant signatures", "is [still testing] the switch to quantum-resistant signatures"],
    "mig-unknown": ["怎么换抗量子签名[还不清楚]", "have [no clear way yet] to switch to quantum-resistant signatures", "has [no clear way yet] to switch to quantum-resistant signatures"],
    "net-ok": ["的网络[正常运行]", "are [up and running]", "is [up and running]"], "net-quiet": ["在运行，但[三个月没更新代码]", "are running, with [no code changes] in three months", "is running, with [no code changes] in three months"], "net-unknown": ["的运行状态[暂时查不到]", "could [not be checked] right now", "could [not be checked] right now"], "net-stalled": ["[没有新区块]", "have [stopped making blocks]", "has [stopped making blocks]"], "net-old": ["超过 36 小时[未查询]", "have [not been checked] in 36 hours", "has [not been checked] in 36 hours"],
    "netw-mainnet": ["[主网已经上线]", "have [a live mainnet]", "has [a live mainnet]"],
    "scope-other": ["在[市值前 200 名以外]", "are [outside the top 200] by market cap", "is [outside the top 200] by market cap"], "scope-top": ["在[市值前 200 名以内]", "are [in the top 200] by market cap", "is [in the top 200] by market cap"],
    "ss-custom": ["用的是[自研方案]", "use [a scheme of their own]", "uses [a scheme of its own]"], "ss-hash": ["用[每把钥匙次数有限]的签名", "use signatures with [a limited number of uses per key]", "uses signatures with [a limited number of uses per key]"], "ss-none": ["[还没有]抗量子方案", "have [no quantum-resistant scheme] yet", "has [no quantum-resistant scheme] yet"],
    "ss-dropped": ["用的签名[NIST 未入选]", "use a signature [NIST did not select]", "uses a signature [NIST did not select]"], "ss-round3": ["用的签名是[NIST 第 3 轮候选]", "use a signature that is [a NIST round 3 candidate]", "uses a signature that is [a NIST round 3 candidate]"], "ss-sel": ["选的签名[正在成为标准]", "chose a signature that is [about to be a standard]", "chose a signature that is [about to be a standard]"],
    "ss-std": ["选了[美国标准]的抗量子签名", "chose a quantum-resistant signature that is [a US standard]", "chose a quantum-resistant signature that is [a US standard]"], "ss-var": ["用[变体或非标准参数]的签名", "use a signature [variant or non-standard parameters]", "uses a signature [variant or non-standard parameters]"],
  };
  const SAME = { "stage-3": "cov-testnet", "stage-4": "cov-optin", "stage-5": "cov-default", "view-close": "cov-testnet", "netw-testnet": "cat-pre-mainnet" };
  const viewOf = (slug) => VIEW[SAME[slug] || slug];
  function view(f) {
    const v = viewOf(f.slug), one = f.n === 1;
    const fig = f.n === 1 && f.c ? stairs(f.c) : { k: "grid", ids: f.ids || [], all: f.n };
    if (!v) return { tone: "v", h: z(`${f.N} 条区块链里\n[${f.n} 条]符合这个条件`, `[${f.n} of ${f.N}] blockchains match this filter`), fig, t: z(`${f.N} 条区块链里，${f.n} 条符合这个条件。`, `${f.n} of ${f.N} blockchains match this filter.`), q: z("看看是哪几条：", "See which ones:") };
    /* the count is bold, the part that answers is coloured */
    const en = v[one ? 2 : 1], cn = v[0].replace(/^的/, "");
    /* 0.7.30: a network status no chain has today (its page is always there: app.js viewIndex). The list fills with the reader's clock, so no count is said */
    if (!f.n) return { tone: "v", h: z(`哪些链${v[0]}？`, `Which blockchains ${en}?`), fig: { k: "logo", g: "?" }, t: z(`哪些链${plain(v[0])}？`, `Which blockchains ${plain(en)}?`), q: z("看现在的名单：", "See the list as it stands:") };
    return { tone: "v", who: one && f.c ? f.c.id : null, h: one && f.c ? z(cn.replace(/，/, "，\n"), en.replace(/^(\[?)(\w)/, (m, b, a) => b + a.toUpperCase())) : z(`${f.n} 条链${/^的/.test(v[0]) ? "的" : ""}\n${cn}`, `${f.n} blockchain${one ? "" : "s"} ${en}`),
      fig, t: one && f.c ? z(`${f.N} 条区块链里，只有 ${nm(f.c)} ${plain(v[0])}。`, `1 of ${f.N} blockchains, ${nm(f.c)}, ${plain(en)}.`) : z(`${f.N} 条区块链里，${f.n} 条${plain(v[0])}。`, `${f.n} of ${f.N} blockchains ${plain(en)}.`),
      q: one ? z("来龙去脉和出处：", "The story, with sources:") : z("看看是哪几条：", "See which ones:") };
  }
  /* a list a reader put together (/view/?…, the maker's own pick) */
  function list(f) {
    const { n, k } = f, no = n - k;
    /* 0.7.35: one chain left in the list: named, not "None of these 1 blockchains has" */
    if (n === 1 && f.c) { const m = nm(f.c); return { tone: k ? "yes" : "no", who: f.c.id, h: k ? z("主网[支持]\n抗量子签名", "[Supports]\nquantum-resistant\nsignatures") : z("[还用不上]\n抗量子签名", "[Has no]\nquantum-resistant\nsignatures yet"), fig: stairs(f.c),
      t: k ? z(`${m}主网支持抗量子签名。`, `${m} supports quantum-resistant signatures on mainnet.`) : z(`${m}还用不上抗量子签名。`, `${m} has no quantum-resistant signatures yet.`), q: z("走到了哪一步：", "How far it has got:") }; }
    return { tone: k === n ? "yes" : "no", h: k === n ? z(`这 ${n} 条链的主网\n[都支持]抗量子签名`, `[All ${n}] support quantum-resistant signatures`) : k ? z(`这 ${n} 条链里，[${no} 条]\n还用不上抗量子签名`, `[${no} of these ${n}] blockchains have no quantum-resistant signatures yet`) : z(`这 ${n} 条链\n[都还用不上]\n抗量子签名`, `[None of these ${n}] blockchains has quantum-resistant signatures yet`),
      fig: f.fig || { k: "grid", ids: f.ids || [], on: f.on || [] },
      t: k === n ? z(`这 ${n} 条链的主网都支持抗量子签名。`, `All ${n} of these blockchains support quantum-resistant signatures on mainnet.`) : k ? z(`这 ${n} 条区块链里，${no} 条还用不上抗量子签名。`, `${no} of these ${n} blockchains have no quantum-resistant signatures yet.`) : z(`这 ${n} 条区块链都还用不上抗量子签名。`, `None of these ${n} blockchains has quantum-resistant signatures yet.`),
      q: z("每条链走到哪一步：", "How far each one has got:") };
  }
  /* the maker's overview by signature family or by how the chain started */
  function group(f) {
    const n = f.n, fam = f.g === "fam", k = fam ? f.none : f.nat, fig = { k: "cols", cols: f.cols.map((c) => ({ ...c, n: chainsN(c.ids.length) })), flat: true };
    const A = f.top ? z(`前 ${n} 大区块链里，`, `of the top ${n} blockchains`) : z(`这 ${n} 条链里，`, `of these ${n} blockchains`), num = k === n ? "All" : k ? String(k) : "None", one = k === 1 || !k, count = k === n ? "全部" : k ? `${k} 条` : "没有一条";
    const [h, t] = fam ? (k ? [z("还没选定抗量子签名", `${one ? "has" : "have"} not picked a quantum-resistant signature`), z("还没选定用哪种抗量子签名", `${one ? "has" : "have"} not picked a quantum-resistant signature yet`)] : [])
      : [z("一上线就用抗量子签名", `${one ? "has" : "have"} been quantum-resistant since launch`), z("一上线就用抗量子签名", `${one ? "has" : "have"} used quantum-resistant signatures since launch`)];
    /* 0.7.36: the logos can add up to more than the chains counted, and the picture says why */
    const sub = fam && f.cols.reduce((s, c) => s + c.ids.length, 0) > n ? z("一条链考虑几种签名，就出现几次", "A chain looking at several signatures appears under each") : undefined;
    if (!h) return { tone: "v", fig, sub, h: z(`${A}\n[每一条]都选了抗量子签名`, `[All] ${A} have picked a quantum-resistant signature`), t: z(`${A}每一条都选了抗量子签名。`, `All ${A} have picked a quantum-resistant signature.`), q: z("各选了哪一种：", "Which one each picked:") };
    return { tone: "v", fig, sub, h: z(`${A}\n[${count}]${h}`, `[${num}] ${A} ${h}`), t: z(`${A}${count}${t}。`, `${num} ${A} ${t}.`),
      q: fam ? z("其他链看中了哪一种：", "Which ones the others are looking at:") : k === n ? z("看看是哪几条：", "See which ones:") : z("其他链还要怎么升级：", "What the others still have to change:") };
  }

  /* ---------- the ecosystem map (the maker's "Ecosystem map" style, 0.7.16) ----------
     every blockchain in the data, in boxes by the step it has reached, the furthest first. f: n chains, k of them supporting the
     signatures on the live network, a of those by default (the home page's own two counts); boxes [{k, ids, pre}] in the order of
     ECO_KEYS, `pre` the ones whose mainnet is not live */
  const ECO_KEYS = ["def", "opt", "test", "prop", "res", "none"];
  const ECO_BOX = () => Object.fromEntries(ECO_KEYS.map((k, i) => [k, STEPS()[5 - i]]));
  /* The owner's standing rule: wherever a selection of chains is shown as logos or names with a "+N" overflow, these are always among
     the shown ones while they are listed (build_site.py reads this line too). They take the place of the least-known shown chain,
     never QRL (KEEP). Every renderer that cuts a list calls shownIds. */
  const FEATURED_NATIVE = ["raqcoin"], KEEP = ["qrl"];
  const shownIds = (ids, n) => { const out = ids.slice(0, Math.max(0, n)); if (ids.length <= n) return out; for (const f of FEATURED_NATIVE) if (ids.includes(f) && !out.includes(f)) { let j = out.length - 1; while (j >= 0 && (FEATURED_NATIVE.includes(out[j]) || KEEP.includes(out[j]))) j--; if (j >= 0) out[j] = f; } return out; };
  function eco(f) {
    const { n, k, a } = f, b = k - a, W = ECO_BOX();
    const h = k === 0 ? z(`${n} 条区块链里\n[没有一条]的主网支持抗量子签名`, `[None of ${n}] blockchains supports quantum-resistant signatures on mainnet`)
      : k === n ? z(`[${n} 条]区块链的主网\n都支持抗量子签名`, `[All ${n}] blockchains support quantum-resistant signatures on mainnet`)
      : z(`${n} 条区块链里，[${k} 条]的主网\n已经支持抗量子签名`, `[${k} of ${n}] blockchains support quantum-resistant signatures on mainnet`);
    const how = a && b ? z(`：${a} 条默认就用，${b} 条可选`, `: ${a} by default, ${b} as an option`) : "";
    return { tone: "v", h, fig: { k: "eco", boxes: f.boxes.map((x) => ({ ...x, l: W[x.k] })), more: moreOf, legend: z("虚线圈：主网还没上线", "Dashed ring: mainnet not live yet") },
      t: k === 0 ? z(`${n} 条区块链里，还没有一条的主网支持抗量子签名。`, `None of ${n} blockchains supports quantum-resistant signatures on mainnet yet.`)
        : z(`${n} 条区块链里，${k} 条的主网已经支持抗量子签名${how}。`, `${k} of ${n} blockchains support quantum-resistant signatures on mainnet${how}.`),
      q: z("每条链走到哪一步，一张图看全：", "Every blockchain and how far it has got, in one picture:") };
  }

  /* ---------- people, news, pages ---------- */
  /* the one place that picks which of a designer's schemes the image and the text name: the furthest round, a published standard
     before a drafted one, and when several tie all of them are named (sorted by name, so the order the caller has them in does not matter) */
  const DZ_STEPS = ["standard", "on3", "r3f", "r3a", "on2", "r2", "on1", "r1", "wd"];
  const dzTop = (gs) => { const key = (g) => DZ_STEPS.indexOf(g[1]) * 2 + (g[2] ? 0 : 1), best = Math.min(...gs.map(key)); return gs.filter((g) => key(g) === best).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)); };
  /* the facts of a designer page's image and text, from the page's list of schemes [shown name, round reached, FIPS, published, submitters];
     the card build (share.py) and the page (app.js) both pass the same list and get the same record */
  const desFacts = (n, g, ch) => ({ t: "des", n, g: g.length, gs: g.map((x) => [x[0], x[1], !!x[3]]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)), solo: g.every((x) => x[4] === 1), ch });
  /* 0.7.39: the picture beside a designer is the schemes themselves with how far each got (yes: chosen, on: still being judged), furthest
     first; our mark stood there and read as a chart of six figures */
  /* only round 3 of the additional call is being evaluated now; every other round is how far a scheme got (app.js dz_step says the same) */
  const PLAN = () => { const to = (n) => z(`止于第 ${n} 轮`, `Got to round ${n}`); return { standard: z("美国标准", "US standard"), on3: z("第 3 轮，还在评", "In round 3 now"), r3f: to(3), r3a: to(3), on2: to(2), r2: to(2), on1: to(1), r1: to(1), wd: z("已撤回", "Withdrawn") }; };
  const planRows = (gs) => { const P = PLAN(), at = (g) => DZ_STEPS.indexOf(g[1]) * 2 + (g[2] ? 0 : 1); return gs.slice().sort((a, b) => at(a) - at(b) || (a[0] < b[0] ? -1 : 1)).map(([n, st, pub]) => ({ n, l: st === "standard" && !pub ? z("已选中，待发布", "Chosen, not out yet") : P[st] || "", st: st === "standard" ? "yes" : st === "on3" ? "on" : "off" })); };
  function designer(f) {
    const tops = dzTop(f.gs), [s0, step, pub] = tops[0], pl = tops.length > 1, one = f.g === 1, at = /^standard/.test(step) ? 3 : /3/.test(step) ? 2 : /2/.test(step) ? 1 : 0, r = at + 1;
    const names = pl ? (tops.length <= 3 ? tops.map((g) => g[0]) : null) : [s0];
    const nm = () => pl ? (names ? z(names.join("、"), names.length === 2 ? names.join(" and ") : names.slice(0, -1).join(", ") + ", and " + names[names.length - 1]) : "") : s0;
    const how = step === "standard" ? (pub ? z("已经是美国标准", pl ? "are now US standards" : "is now a US standard") : z("已被 NIST 选中，标准还在制定", pl ? "were selected by NIST; the standards are still being written" : "was selected by NIST; the standard is still being written"))
      : step === "on3" ? z("走到第 3 轮，还在评选", "reached round 3 and " + (pl ? "are" : "is") + " still in the running")
      : step === "wd" ? z("后来撤回了", pl ? "were later withdrawn" : "was later withdrawn") : z(`走到第 ${r} 轮，没有继续`, `got as far as round ${r}`);
    const verb = f.solo ? z("设计", "Designed") : z("参与设计", "Helped design");
    const who = pl ? z(`其中 ${tops.length} 套（${nm()}）`, names ? `${tops.length} of them, ${nm()},` : `${tops.length} of them`) : null;
    const sub = one ? z(`它${how}`, `It ${how}`) : pl ? z(`其中 ${tops.length} 套${names ? "，" + nm() + "，" : ""}${how}`, `${who} ${how}`) : z(`其中 *${s0}* ${how}`, `*${s0}* ${how}`);
    return { tone: "v", big: f.n, h: one ? z(`${verb} [${s0}] 抗量子签名\n送美国标准局 NIST 评选`, `${verb} [${s0}],\na quantum-resistant signature sent to the US standards body NIST`) : z(`${verb} [${f.g} 套]抗量子签名\n送美国标准局 NIST 评选`, `${verb} [${f.g} signature schemes]\nsent to the US standards body NIST`),
      sub, fig: { k: "plans", rows: planRows(f.gs) },
      t: one ? z(`${f.n} ${verb}了送 NIST 评选的抗量子签名 ${s0}，它${how}。`, `${f.n} ${f.solo ? "designed" : "helped design"} ${s0}, a quantum-resistant signature sent to NIST. It ${how}.`) : z(`${f.n} ${verb}了 ${f.g} 套送 NIST 评选的抗量子签名，${pl ? `其中 ${tops.length} 套${names ? "（" + nm() + "）" : ""}` : "其中 " + s0}${how}。`, `${f.n} ${f.solo ? "designed" : "helped design"} ${f.g} quantum-resistant signatures sent to NIST. ${pl ? who : s0} ${how}.`),
      q: f.ch ? z("哪些链在用这些方案：", "Which blockchains use them:") : z("每一套走到了哪一轮：", "How far each one got:") };
  }
  const NOW = (s) => [z("[还没有公开的]\n抗量子计划", "[No public plan]\nfor quantum resistance"), z("[开始研究]\n抗量子签名", "[Started studying]\nquantum-resistant\nsignatures"), z("[有了]\n抗量子升级提案", "[Has a proposal:]\nquantum-resistant\nsignatures"), z("抗量子签名\n[上了测试网]", "[Now in testing:]\nquantum-resistant\nsignatures")][s];
  const EV = { research: ["[新研究]\n抗量子签名怎么换", "[New research]\non quantum resistance", "有新研究", "new research"], proposal: ["[新提案]\n抗量子升级怎么做", "[New proposal]\non quantum resistance", "有新提案", "a new proposal"], code: ["[新代码]\n抗量子签名有进展", "[New code]\nfor quantum resistance", "有新代码", "new code"], testnet: ["[测试网]\n抗量子有新进展", "[Testnet news]\non quantum resistance", "测试网有动作", "testnet news"],
    mainnet: ["[主网]\n抗量子有新进展", "[Mainnet news]\non quantum resistance", "主网有动作", "mainnet news"], wallet: ["[钱包]\n抗量子有新进展", "[Wallet news]\non quantum resistance", "钱包有动作", "wallet news"] };
  function news(f) {
    const c = f.c, n = nm(c), d = date(f.d);
    if (f.k === "stage") {
      /* the day is the day it happened (share.py event_day), as on /changes/, never the day we changed our record; nd: the source gives none, so it is the day we found it, and says so */
      const on = f.nd ? z(`${d}查到`, `Found on ${d}`) : d;
      if (f.to >= 4) { const o = chain(c, f.up); return { ...o, sub: z(`${d}起能用`, `First usable ${d}`), t: o.t, q: z(`${d}的新变化，改了什么：`, `New on ${d}. What changed:`) }; }
      const was = DID(null, f.from, 1) || z("还在测试", "was still testing");
      return { tone: "no", who: c.id, h: NOW(f.to), sub: f.to === 2 && c.cc ? `${on}${z("，", ". ")}${contractLine(c)}` : z(`${on}，今天还用不上`, `${on}. Holders can't use it yet`), fig: stairs({ ...c, s: f.to }),
        t: f.to > f.from ? z(`${n}的抗量子升级往前走了一步：${plain(NOW(f.to))}，之前${was}。`, `${n} took a step toward quantum resistance: ${["no public plan", "its developers are now studying it", "it now has a proposal", `it now runs on ${c.tk || "a testnet"}`][f.to]} (${d}).`) : z(`${n}的抗量子进度改了：现在是“${STEPS()[f.to]}”。`, `${n}'s progress on quantum resistance was corrected: ${["no public plan", "still being studied", "proposal only", "testnet only"][f.to]}.`),
        q: z("凭什么这么说，出处在这：", "What changed, with its source:") };
    }
    /* a progress line of the page is written for readers who know the subject; here it is one plain sentence by its kind,
       and the link carries the rest */
    const e = EV[f.type] || EV.research, no = z("今天还用不上", "Holders can't use it yet"), low = c.s < 4;
    return { tone: "v", who: c.id, h: z(e[0], e[1]), sub: low ? z(`${d}，${no}`, `${d}. ${no}`) : d, fig: stairs(c), t: z(`${n}的抗量子升级${d}有新进展：${e[2]}${low ? `，${no}` : ""}。`, `${n} has ${e[3]} on quantum resistance, dated ${d}.${low ? ` ${no}.` : ""}`), q: z("说了什么，原文在这：", "What it says, with the original:") };
  }
  const logo = (g) => ({ k: "logo", g });
  /* ---------- 0.7.37: what a project said beside what we found; several chains on one time axis ----------
     said: rows [day, what it said, verdict, what we found] from data/said.json (scripts/said.py). The headline only counts; the verdicts
     never say or suggest that a project was wrong: what we could not confirm is "not confirmed", a plan is a plan
     tl: per chain the dated steps of its page and the date it published (scripts/said.py time_of), said as they stand there */
  const VERDICT = () => ({ ok: z("核到了", "Confirmed"), off: z("核到了，主网还没有", "Confirmed, not on mainnet"), part: z("核到一部分", "Partly confirmed"), limit: z("范围不同", "Different scope"), plan: z("是计划，还没上线", "A plan, not live yet"), none: z("没核到", "Not confirmed") });
  /* how many of them stand where, in the order of the verdicts: "1 confirmed, 1 still a plan" */
  const tally = (f) => ["ok", "off", "part", "limit", "plan", "none"].map((k) => [k, f.rows.filter((r) => r[2] === k).length]).filter(([, n]) => n).map(([k, n]) => ({ ok: z(`${n} 件核到了`, `${n} confirmed`), off: z(`${n} 件核到了但主网还没有`, `${n} confirmed but not on mainnet`), part: z(`${n} 件核到一部分`, `${n} partly confirmed`), limit: z(`${n} 件范围不同`, `${n} with a different scope`), plan: n > 1 && n === f.rows.length ? z(`${n} 件都还是计划`, `${n === 2 ? "both" : "all"} still plans`) : z(`${n} 件是计划`, n === 1 ? "1 still a plan" : `${n} still plans`), none: z(`${n} 件没核到`, `${n} not confirmed`) })[k]);
  function saidOf(f) {
    const n = nm(f.c), N = f.rows.length, V = VERDICT(), S = (x) => (isZh() ? cj(x) : x), C = tally(f), long = (d) => (isZh() ? `${+d.slice(0, 4)} 年 ${date(d)}` : day(d));
    return { tone: "v", who: f.c.id, h: z(`${n} 说的 ${N} 件事\n[${C[0]}]${C.slice(1).map((x) => "，" + x).join("")}`, `${N} things ${n} said:\n[${C[0]}]${C.slice(1).map((x) => ", " + x).join("")}`),
      sub: "", fig: { k: "said", id: f.c.id, heads: [z("项目方说的（大意）", "What the project said, in short"), z("我们核到的", "What we found")], rows: f.rows.map(([d, a, v, b]) => ({ d: long(d), s: S(a), k: v, v: V[v], f: S(b) })) },
      t: z(`${n} 说的 ${N} 件事，我们逐件查了出处：${C.join("，")}。`, `We checked ${N} things ${n} said against the original sources: ${C.join(", ")}.`), q: z("这条链的时间线和出处：", "The timeline and its sources:") };
  }
  function tlOf(f) {
    const o = compare(f.cs), S = STEPS(); /* a dot is named by the step it reached: "Code" is no step of ours */
    const low = (w) => w.replace(/^(By|Around|Mid|Early|Late|Before|End)\b/, (m) => m.toLowerCase()); /* "by the end of January 2027", inside a line */
    const goal = (g) => { if (!g) return null; if (g.k === "plan") return { p: 1, t: [z("没查到公布的日期", "No published date found")] }; 
      const w = g.w.replace(/(\d{4})-(\d\d)-(\d\d) ?/, (m, y, a, b) => (isZh() ? `${y} 年 ${+a} 月 ${+b} 日` : m)), L = g.p ? z(`目标 ${w}，日期已过`, `Target ${low(g.w)}, date passed`) : g.u ? z(`目标 [${w}]，还没定`, `Target [${low(g.w)}], not decided`) : z(`目标 [${w}]`, `Target [${low(g.w)}]`);
      /* 0.7.40: where the whole sentence does not fit, the line still says what is due then ("Target Q1 2027, not decided" said of what?) */
      const due = g.d === "mainnet" || g.d === "default", L1 = due ? (isZh() ? L.replace(/^目标/, "主网升级目标") : L.replace(/^Target/, "Mainnet upgrade targeted for").replace(/^(Mainnet upgrade targeted for) \[(?:in )?(end of )?/, (m, a, e) => `${a} [${e ? "the end of " : ""}`)) : L;
      return { ...(g.p ? { p: 1 } : { a: g.a, b: g.b }), t: [`${L}${z("：", ": ")}${isZh() ? cj(g.s) : g.s}`, L1, ...(L1 === L ? [] : [L1.replace("主网升级目标", "主网升级").replace(" targeted for", ":")])] }; };
    return { ...o, fig: { k: "tl", d: f.d, one: now(f.cs.length === 2 && isZh() ? o.h.replace(/([^，])\n(?=\S)/g, "$1，") : o.h).replace(/\n/g, isZh() ? "" : " "), key: [z("走到的一步", "Step reached"), z("公开提过的目标", "Announced target"), z(`数据日期 ${date(f.d)}`, `Data as of ${date(f.d)}`)],
      rows: f.cs.map((c) => { const T = f.tl[c.id] || { m: [] }; return { id: c.id, n: nm(c), s: c.s, w: S[c.s], m: T.m.map(([, d, s]) => [S[s], d, s]), g: goal(T.g),
        ...(T.m.length || !c.s ? {} : { z: z("没有日期", "No date") }) }; }) } };
  }
  const cnt = (n) => z("零一二三四五六七八九十"[n] || `${n} `, ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][n] || String(n));
  const PAGE = {
    said: saidOf, tl: tlOf,
    home: big, eco,
    chain: (f) => chain(f.c, f.up), cmp: (f) => compare(f.cs), view, list, group, des: designer, news,
    scatter: (f) => ({ tone: "v", h: z(`你的币签一笔交易，[公钥和签名有多大]？`, `How large is [your coin's] public key and signature?`),
      sub: f.m === "main" ? z(`主网在用、公开了尺寸的 ${f.n} 条链`, `${f.n} chains using one on mainnet, with published sizes`) : z(`${f.n} 条链有公开尺寸数据`, `${f.n} chains with published sizes`), /* 0.7.60: the group picked on the page */
      fig: { k: "scatter", pts: f.pts || [], on: f.on },
      t: f.m === "main" ? z(`你的币签一笔交易，公钥和签名有多大？主网在用抗量子签名、公开了尺寸的 ${f.n} 条链，放在一张图上。`, `How large is your coin's public key and signature? Compare published sizes from the ${f.n} chains that use a post-quantum signature on mainnet.`)
        : z(`你的币签一笔交易，公钥和签名有多大？${f.n} 条链有公开尺寸数据，放在一张图上。`, `How large is your coin's public key and signature? Compare published sizes from ${f.n} chains.`),
      q: z("点开看你的币落在哪：", "See where your coin sits:") }),
    sigs: (f) => { const n = nm(f.c), sch = f.sch || n, k = f.n || 0, std = f.std || 0, cb = f.cb ?? f.brk ?? 0, pre = f.pre || 0, s1 = k === 1 ? "" : "s";
      /* 0.7.29: a chain with no parameter set (Nimiq, Ozone Chain) gets no share of this section, as no share page is built for it
         (build_site.py); should one be asked for, it says only that, never "0 sets" with a standard or break tail made for a count */
      if (!k) { const t0 = z(`${hd(f.c)}${n} 还没有可核实的抗量子签名实现。`, `${hd(f.c)}${n} has no verifiable post-quantum signature implementation yet.`);
        return { tone: "no", who: f.c.id, h: z(`${n}\n[还没有]抗量子签名`, `${n}:\n[no] post-quantum signature yet`), sub: "", fig: { k: "logo" }, t: t0, q: z("看出处。", "See the sources."), pl: { h: t0, m: [], e: z("看出处。", "See the sources.") } }; }
      /* the same count as the page's own line: none live on mainnet (proposals, a testnet or a default-off branch) is said first. nb: the
         chain still accepts an older set with a published break, so the text says nothing about breaks, not "none found" (its row is on the page) */
      const all = k === 1 ? z("", "") : z("都", ""), none = k === 1 ? "not live on mainnet" : "none live on mainnet";
      const h = f.c.pf ? z(`${n} 用 [${sch}] 证明\n不是签名`, `${n} uses [${sch}] proofs,\nnot signatures`) : f.cl ? z(`${n} 称主网已能用抗量子签名\n[我们还没核实到]`, `${n} says its mainnet has them:\n[we have not confirmed it]`) : f.nl ? z(`${n} 的 ${k} 个签名参数集\n[主网${all}还没启用]`, `${n}: ${k} signature parameter set${s1},\n[${none}]`) : f.vf ? z(`${n} 能验证 [${sch}] 签名\n普通账户还不能用它签名`, `${n} can check [${sch}] signatures;\nordinary accounts cannot sign with them`) : z(`${n} 用 [${sch}]\n${k} 个签名参数集`, `${n} signs with [${sch}]\n${k} parameter set${s1}`);
      const sub = z(`${f.cf ? "长度同标准参数，没做一致性测试" : std ? `${std} 个是标准参数` : "没有一个是标准参数"}${f.nb ? "" : `，${cb ? `${cb} 个已有公开攻击` : "未发现公开攻击"}`}`, `${f.cf ? "standard sizes, conformance not tested" : std ? `${std} standard` : "none standard"}${f.nb ? "" : `, ${cb ? `${cb} with a published break` : "no published break found"}`}`);
      const hook = f.cl && f.c.hk ? z(`${hd(f.c)}${f.c.hk}`, `${hd(f.c)}${f.c.hk}`) : f.nl ? (f.pr ? z(`${hd(f.c)}${n} 有 ${k} 个抗量子签名参数集已提出，主网${all}还没启用。`, `${hd(f.c)}${n} has ${k} quantum-resistant signature parameter set${s1} proposed, ${none}.`)
        : z(`${hd(f.c)}${n} 有 ${k} 个抗量子签名参数集，主网${all}还没启用。`, `${hd(f.c)}${n} has ${k} quantum-resistant signature parameter set${s1}, ${none}.`))
        : f.vf ? z(`${hd(f.c)}${n} 能验证 ${sch} 签名，但普通账户还不能用它签名。`, `${hd(f.c)}${n} can check ${sch} signatures, but ordinary accounts cannot sign with them yet.`)
        : f.c.pf ? z(`${hd(f.c)}${n} 用 ${k} 组证明参数保护币，不用签名。`, `${hd(f.c)}${n} protects coins with ${k} proof parameter set${s1}, not with signatures.`)
        : z(`${hd(f.c)}${n} ${f.on ? "现用" : "列出"} ${k} 个签名参数集。`, `${hd(f.c)}${n} ${f.on ? "uses" : "lists"} ${k} signature parameter set${s1}.`);
      const brk = cb ? z(`${cb} 个已有公开攻击`, `${cb} ${cb === 1 ? "has" : "have"} a published break`) : "";
      const val = f.nl ? z(`${std ? (k === 1 ? "是标准参数" : `其中 ${std} 个是标准参数`) : k === 1 ? "不是标准参数" : "没有一个是标准参数"}${brk ? `，${brk}` : ""}。`, `${std ? (k === 1 ? "It uses NIST-standard parameters" : `${std} ${std === 1 ? "uses" : "use"} NIST-standard parameters`) : k === 1 ? "It does not use NIST-standard parameters" : "None uses NIST-standard parameters"}${brk ? `; ${brk}` : ""}.`)
        : z(`${f.cf ? "长度同标准参数，没做一致性测试" : std === 0 ? (pre === k ? (k > 1 ? "都是标准前版本" : "是标准前版本") : k > 1 ? "都是非标准参数" : "是非标准参数") : std === k ? (k > 1 ? "都是标准参数" : "是标准参数") : `其中 ${std} 个是标准参数`}${f.nb ? "" : `，${brk || (k > 1 ? "都未发现公开攻击" : "未发现公开攻击")}`}。`,
          `${f.cf ? "Standard sizes, conformance not tested" : std === 0 ? (pre === k ? (k > 1 ? "All are pre-standard versions" : "It is a pre-standard version") : k > 1 ? "All are non-standard" : "It is non-standard") : std === k ? (k > 1 ? "All are standard" : "It is standard") : `${std} ${is(std)} standard`}${f.nb ? "" : `; ${brk || "no published break found"}`}.`);
      return { tone: "v", who: f.c.id, h, sub, fig: { k: "logo" },
        t: hook,
        q: z("看看每个参数集有多大、出处在哪。", "See each set's size and its source."),
        pl: { h: hook, m: [val], e: z("看明细和出处。", "See the list and sources.") } }; },
    prog: (f) => { const n = nm(f.c), k = f.n || 0, d = f.d && f.d.length === 10 ? date(f.d) : "";
      const h = z(`${n} 的抗量子进展\n[记下了 ${k} 步]`, `${n}: [${k} dated step${k === 1 ? "" : "s"}]\ntoward quantum resistance`);
      const sub = f.d && f.d.length === 10 ? z(`最近一步：${f.d}`, `Latest step: ${f.d}`) : z("按日期记下每一步", "Each step, dated");
      return { tone: "v", who: f.c.id, h, sub, fig: { k: "logo" },
        t: z(`${hd(f.c)}${n} 的抗量子进展记下了 ${k} 步。`, `${hd(f.c)}${n} has ${k} dated step${k === 1 ? "" : "s"} on quantum resistance.`),
        q: z("最近一步是什么、出处在哪。", "What the latest step was, with its source."),
        pl: { h: z(`${hd(f.c)}${n} 的抗量子进展记下了 ${k} 步。`, `${hd(f.c)}${n} has ${k} dated step${k === 1 ? "" : "s"} on quantum resistance.`),
          m: [d ? z(`最近一步记在 ${d}。`, `The latest step is dated ${d}.`) : ""].filter(Boolean),
          e: z("要不要动手？看每一步和出处。", "Do you need to act? See each step and source.") } }; },
    bubble: (f) => ({ tone: "v", h: z(`用 ${f.name} 的\n[${f.n} 条链]`, `[${f.n} chains]\nuse ${f.name}`),
      sub: z("点开看是哪几条", "Open the list to see which ones"),
      fig: { k: "bubble", ids: f.ids || [], n: f.n, name: f.name },
      t: z(`用 ${f.name} 的有 ${f.n} 条链。`, `${f.n} chain${f.n === 1 ? "" : "s"} use ${f.name}.`),
      q: z("是哪几条：", "Which chains:") }),
    att: (f) => ({ tone: "no", h: z(`X 上聊量子和加密的帖子\n一周 [${f.a} 条]`, `[${f.a} posts] on X about quantum and crypto in one week`), sub: z(`是过去一年平均的 {${f.m} 倍}${f.p == null ? "" : `；比前 7 天${f.p < 0 ? "少" : "多"} ${Math.abs(f.p)}%`}`, `{${f.m} times} the average week of the past year${f.p == null ? "" : `, ${Math.abs(f.p)}% ${f.p < 0 ? "fewer" : "more"} than the 7 days before`}`), fig: { k: "bars", v: f.w || [], pk: f.pk, pkl: f.pkd ? z(`最高的一周：${date(f.pkd)}`, `Peak week: ${date(f.pkd)}`) : "" }, /* B18: the date says what it marks */
      t: z(`X 上聊量子和加密的帖子，一周 ${f.a} 条，是过去一年平均的 ${f.m} 倍${f.p == null ? "" : `，比前 7 天${f.p < 0 ? "少" : "多"} ${Math.abs(f.p)}%`}。`, `${f.a} posts on X about quantum and crypto in one week, ${f.m} times the average week of the past year${f.p == null ? "" : `, ${Math.abs(f.p)}% ${f.p < 0 ? "fewer" : "more"} than the 7 days before`}.`), q: z("以前哪几次也这么热：", "When else it ran this hot:") }),
    /* the attention chart as the visitor has it set (0.7.13): the busiest week or month in the range chosen, with its number; the
       figure is the chart itself (cards.js "lines"). f: r range, g interval, y0 first year, n the number, d the date or month, v the
       series, yr the year marks, at the busiest one */
    attc: (f) => {
      const mo = f.g === "m", dy = f.g === "d";
      const R = f.r === "win" ? z(`${f.a} 到 ${f.b} 之间`, `between ${f.a} and ${f.b}`) : z({ "3m": "近 3 个月里", "1y": "近 1 年里", "2y": "近 2 年里", "5y": "近 5 年里", all: `${f.y0} 年以来` }[f.r], { "3m": "in the last 3 months", "1y": "in the last year", "2y": "in the last 2 years", "5y": "in the last 5 years", all: `since ${f.y0}` }[f.r]);
      const en = dy ? "day" : mo ? "month" : "week", one = z(dy ? "一天" : mo ? "一个月" : "一周", ""), thisZ = dy ? "这一天" : mo ? "这个月" : "这一周", key = [z("英文", "English"), z("中文", "Chinese"), z("其他语言", "Other languages")];
      const P = z(dy || mo ? f.d : `${f.d}那一周`, dy || mo ? f.d : `the week of ${f.d}`), Pz = z(dy || mo ? f.d : `${f.d}那一周`, dy || mo ? f.d : `the week of ${f.d}`);
      const fig = { k: "lines", v: f.v, yr: f.yr, at: f.at, key, ...(f.log ? { log: 1 } : {}) };
      if (f.run) { /* the period still running is already the busiest: said as unfinished, with the last day of data */
        return { tone: "v", fig,
          h: z(`X 上聊量子和加密的帖子\n${thisZ}已有 [${f.n} 条]`, `Posts on X about quantum and crypto have hit [${f.n} in the ${en} so far]`),
          sub: [z(`${P}，${R}最多，还没过完（数据到 ${f.to}）`, `${P[0].toUpperCase() + P.slice(1)}, so far the busiest ${en} ${R} (data to ${f.to})`), z(`${R}最多，还没过完`, `So far the busiest ${en} ${R}`)],
          t: z(`X 上聊量子和加密的帖子，${P}已有 ${f.n} 条（数据到 ${f.to}），是${R}最多的${one}，${thisZ}还没过完。`, `Posts on X about quantum and crypto have already reached ${f.n} in ${P} so far (data to ${f.to}), the most in any ${en} ${R}, and the ${en} is not over yet.`),
          q: z("每次高峰背后发生了什么：", "What was behind each peak:") };
      }
      return { tone: "v",
        h: z(`X 上聊量子和加密的帖子\n最多的${one}有 [${f.n} 条]`, `Posts on X about quantum and crypto peaked at [${f.n} in one ${en}]`),
        sub: [z(`${R}，${P}最多`, `${P[0].toUpperCase() + P.slice(1)} was the busiest ${en} ${R}`), z(`${R}最多的${dy ? "天" : mo ? "月" : "一周"}：${f.d}`, `Busiest ${en} ${R}: ${f.d}`)],
        fig,
        t: z(`X 上聊量子和加密的帖子，${R}最多的${one}有 ${f.n} 条（${Pz}）。`, `Posts on X about quantum and crypto peaked at ${f.n} in one ${en} (${P}), the most ${R}.`),
        q: z("每次高峰背后发生了什么：", "What was behind each peak:") };
    },
    /* B15/B16: the comparison page's own card: the chains its example opens with, under a headline that fits any comparison
       (a link to another choice of chains shows this same card) */
    cmp0: (f) => ({ tone: "v", h: z(`任选几条区块链\n[比一比]抗量子进度`, `[Compare] any blockchains on quantum resistance, side by side`), fig: onSteps(f.cs), t: did(f.cs), q: z(`${f.cs.length} 条大链的抗量子进度放一起看：`, `${f.cs.length} big blockchains, side by side:`) }),
    /* 0.7.26 (A4): the preview images of two home charts, with the chart's own numbers (share.py chart_facts) */
    stg: (f) => ({ tone: "yes", h: z(`需要升级的 ${f.n} 条主流区块链里，\n[${f.k} 条]的主网支持抗量子签名`, `[${f.k} of the ${f.n}] major blockchains that need upgrading support quantum-resistant signatures on mainnet`),
      sub: f.n > f.k ? z(`其余 ${f.n - f.k} 条还用不上`, `The other ${f.n - f.k} cannot use them yet`) : "", fig: { k: "grid", ids: f.ids || [], on: f.on || [] }, ...CHART["fig-stages"](f) }),
    yrs: (f) => ({ tone: "yes", h: z(`${f.y} 年最多：\n[${f.k} 条链]用上抗量子签名`, `[${f.k} blockchains] got quantum-resistant signatures in ${f.y}`), sub: z(`第一条在 ${f.y0} 年`, `The first one was in ${f.y0}`),
      fig: { k: "years", v: f.years || [] }, ...CHART["fig-years"](f) }),
    alg: (f) => ({ tone: "v", h: z(`已选定抗量子方案的 ${f.n} 条链里，\n[${f.k} 条]选了${f.f}签名`, `[${f.k} of ${f.n}] blockchains with a chosen quantum-resistant scheme use ${f.f.toLowerCase()} signatures`), sub: z("按签名背后的数学分类", "Grouped by the maths behind each signature"),
      fig: f.ids && f.ids.length ? { k: "grid", ids: f.ids, on: f.on || [], all: f.n } : logo(), ...CHART["fig-algo"](f) }),
    ms: (f) => ({ tone: "yes", h: z(`已有 [${f.n} 条]区块链的主网\n支持抗量子签名`, `[${f.n} blockchains] now support quantum-resistant signatures`), fig: { k: "years", v: f.years || [] },
      t: z(`已有 ${f.n} 条区块链的主网支持抗量子签名${f.first ? `，最早的从 ${f.first[1]} 年就有` : ""}。`, `${f.n} blockchains support quantum-resistant signatures on mainnet${f.first ? `. The first dates from ${f.first[1]}` : ""}.`), q: f.first ? z("后来是谁：", "Who came next:") : z("都有谁：", "Who they are:") }),
    /* the last 30 days, for /changes/ and the maker's figure alike (share.py up30) */
    ch: (f) => ({ tone: "v", h: f.n ? z(`近 30 天，[${f.n} 条]链的\n抗量子进度往前走了一步`, `[${f.n} blockchain${f.n === 1 ? "" : "s"}] moved a step toward quantum resistance in 30 days`) : z("谁的抗量子升级\n[往前走了]", "Who [moved closer] to quantum resistance"), fig: f.ids && f.ids.length ? { k: "grid", ids: f.ids, all: f.n } : logo(),
      t: f.n ? z(`近 30 天，${f.n} 条区块链在这张进度表上往前走了一步。`, `${f.n} blockchain${f.n === 1 ? "" : "s"} moved a step forward on this tracker in the last 30 days.`) : z("每条链的抗量子升级有没有往前走，按日期记在一页上。", "Every step blockchains take toward quantum resistance, listed by date."), q: z("是哪几条、走到哪了：", "Which ones, and where they are now:") }),
    /* one month of the updates (/changes/2026-10/): what that month holds */
    chm: (f) => { const y = f.m.slice(0, 4), mo = +f.m.slice(5), en = `${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][mo - 1]} ${y}`, one = f.n === 1;
      return { tone: "v", h: z(`${y} 年 ${mo} 月${f.so ? "到现在" : ""}，\n[${f.n} 条]区块链有抗量子动态`, `${en}${f.so ? " so far" : ""}: [${f.n} blockchain${one ? "" : "s"}]\nwith post-quantum news`), fig: f.ids && f.ids.length ? { k: "grid", ids: f.ids, all: f.n } : logo(),
        t: z(`${y} 年 ${mo} 月${f.so ? "到现在" : ""}，${f.n} 条区块链有抗量子动态，共 ${f.k} 条，每条都附出处。`, `${en}${f.so ? " so far" : ""}: post-quantum news from ${f.n} blockchain${one ? "" : "s"}, ${f.k} ${f.k === 1 ? "entry" : "entries"}, each with its source.`), q: z("是哪几条、各做了什么：", "Which ones, and what they did:") }; },
    /* 0.7.32: the post-quantum progress board (share.py board_facts): the largest chains side by side, the same cells for each */
    board: (f) => ({ tone: "v", h: z("抗量子进度榜", "Post-quantum progress board"), sub: z(`市值最大的 ${f.rows.length} 条链 · 数据截至 ${f.d}`, `The ${f.rows.length} largest blockchains by market cap · data as of ${day(f.d)}`), fig: { k: "board", rows: f.rows.map((r) => (r.cc ? { ...r, c: contractLine(r, true) } : r)), d: f.d },
      t: z(`市值最大的 ${f.rows.length} 条链，抗量子各做到哪一步。`, `How far along the ${f.rows.length} largest blockchains are with quantum resistance.`), q: z("每条链最近一步和下一个日期：", "Each chain's latest step and next date:") }),
    /* 0.7.39: the dates on one time axis; three rising steps read as amounts. y1: the year of the data, where the axis begins */
    of: (f) => ({ tone: "no", h: z(`NIST 标准：${f.y} 年后\n[不再允许 ECDSA 这类签名]`, `NIST standards: ECDSA-type signatures [disallowed after ${f.y}]`), sub: `${f.be ? z(`${f.be.join("、")}现在用的就是这类。`, `${join(f.be)} use this kind now. `) : ""}${z("规定只管美国政府系统，不管区块链", "The rule covers US government systems, not blockchains")}`,
      fig: { k: "when", y: [f.y1 || f.y0 - 4, f.y0, f.y], at: [z("现在", "Now"), z(`${f.y0} 年后`, `After ${f.y0}`), z(`${f.y} 年后`, `After ${f.y}`)], l: [z("在用", "In use"), z("不推荐", "Deprecated"), z("不再允许", "Disallowed")] },
      t: z(`NIST 定了期限：${f.y} 年后，NIST 标准不再允许 ECDSA 这类签名。管的是美国政府系统，不是区块链。`, `NIST has set a date: ECDSA-type signatures are disallowed in NIST standards after ${f.y}. The rule covers US government systems, not blockchains.`), q: z("别的国家定在哪一年：", "Which year other governments chose:") }),
    dzs: (f) => ({ tone: "v", h: z(`[${f.n} 人]设计了\n送 NIST 评选的\n抗量子签名`, `[${f.n} people] designed the quantum-resistant signatures sent to NIST`), sub: z("NIST 是美国定标准的机构", "NIST is the US standards body"), fig: logo(),
      t: z(`${f.n} 人设计了送美国标准局 NIST 评选的抗量子签名，方案一共 ${f.a} 套。`, `${f.n} people designed the ${f.a} quantum-resistant signatures sent to NIST, the US standards body.`), q: z("他们是谁、设计走到了哪一轮：", "Who they are, and how far each design got:") }),
    x: (f) => ({ tone: "v", h: z(`${f.c} 条链的团队\n[在 X 上怎么说]\n抗量子`, `What ${f.c} blockchain teams [say on X] about quantum computers`), sub: z("每条都链到原帖", "Each one links to the original post"), fig: { k: "grid", ids: f.ids || [], all: f.c },
      t: z(`${f.n} 条帖子，看 ${f.c} 条区块链的团队和研究者怎么说抗量子。`, `${f.n} posts on X show what the teams behind ${f.c} blockchains say about quantum computers.`), q: z("你的币的团队说了什么：", "What your coin's team said:") }),
    questions: (f) => ({ tone: "v", h: z("[我的币]抗量子\n走到哪一步了？", "How far along is [my coin] with quantum resistance?"), sub: z(`${f.n} 个常见问题，几句话说清`, `${f.n} common questions, answered in a few lines`), fig: logo("?"),
      t: z(`你的币，抗量子走到哪一步了？持币人最常问的 ${f.n} 个问题，几句话说清。`, `How far along is your coin with quantum resistance? ${f.n} questions holders ask most, answered in a few lines.`), q: z("先看第一个：", "Start with the first one:") }),
    removedc: (f) => ({ tone: "v", h: z(`${f.n}\n[已移出]`, `${f.n}\n[Removed]`), sub: z("不再计入本站任何数字", "No longer counted anywhere on this site"), fig: logo(),
      t: z(`${f.n} 已移出本站，原因和出处写在页面上。`, `${f.n} was removed from this site. The page gives the reason and the source.`), q: z("原因和出处：", "The reason and the source:") }),
    /* 0.7.27: the answer pages (build_site.answer_pages), each with the counts it answers with */
    "quantum-resistant-blockchains": (f) => ({ tone: "v", h: z(`[${f.u} 条]区块链\n主网能用抗量子签名`, `[${f.u} blockchains] offer post-quantum signatures on mainnet`),
      sub: z(`本站跟踪 ${f.n} 条：${f.d} 条默认，${f.o} 条自选`, `Of the ${f.n} we track: ${f.d} by default, ${f.o} as an option`), fig: f.ids && f.ids.length ? { k: "grid", ids: f.ids, all: f.u } : logo(),
      t: z(`本站跟踪的 ${f.n} 条区块链里，${f.u} 条的主网能用抗量子签名：${f.d} 条默认，${f.o} 条自选。`, `Which cryptocurrencies are quantum-resistant? ${f.u} of the ${f.n} blockchains we track offer post-quantum signatures on mainnet: ${f.d} by default, ${f.o} as an option.`),
      q: z("是哪几条、出处在哪：", "Which ones, with sources:") }),
    topics: (f) => ({ tone: "v", h: z("量子计算机和加密货币\n[你想问的]", "Quantum computers and crypto: [your questions]"), sub: z(`${f.n} 个问题，每个一句话答案`, `${f.n} questions, one sentence each`), fig: logo("?"),
      t: z(`现在的量子计算机还破解不了币的签名；${f.u} 条链的主网已经能用抗量子签名。${f.n} 个常见疑问，每个先给一句话答案，再给出处。`, `Today's quantum computers cannot break a coin's signatures, and ${f.u} blockchains already offer post-quantum signatures on mainnet. ${f.n} common questions, one sentence each, then the sources.`), q: z("先看哪一个：", "Pick one:") }),
    "ml-dsa": (f) => ({ tone: "v", h: z(`[${f.m} 条]区块链的主网\n能用 ML-DSA 签名`, `[${f.m} blockchains] have ML-DSA signatures on mainnet`),
      sub: z(`连测试网和提案一共 ${f.n} 条`, `${f.n} in all, with testnets and proposals`), fig: f.ids && f.ids.length ? { k: "grid", ids: f.ids, all: f.n } : logo(),
      t: z(`${f.a} 条区块链里，${f.n} 条在用或提议用 ML-DSA（FIPS 204）签名，其中 ${f.m} 条的主网今天能用 ML-DSA 签名。`, `${f.n} of ${f.a} blockchains use or propose ML-DSA (FIPS 204) signatures; on ${f.m} of them, ML-DSA signatures are live on mainnet.`),
      q: z("是哪几条、用哪组参数：", "Which ones, and with which parameter sets:") }),
    "quantum-threat": (f) => ({ tone: "no", h: z("量子计算机\n[威胁的是什么]", "What a quantum computer [threatens] for crypto holders"),
      sub: z(`${f.n} 条链里，${f.u} 条今天能换用抗量子签名`, `Holders can switch to post-quantum signatures on ${f.u} of ${f.n} chains today`), fig: logo("?"),
      t: z(`量子计算机威胁的是持币人的签名：公钥已经公开的币首当其冲。本站跟踪的 ${f.n} 条区块链里，${f.u} 条的主网支持抗量子签名。`, `A quantum computer threatens the signatures that hold crypto, starting with coins whose public key is already on chain. ${f.u} of the ${f.n} blockchains we track offer post-quantum signatures on mainnet.`),
      q: z("哪些币的公钥已经公开、出处在哪：", "Which coins have exposed public keys, with sources:") }),
    "did-ai-break-bitcoin": () => ({ tone: "no", h: z("AI 攻破比特币的\n[签名了吗？]", "Did AI break\n[Bitcoin's signatures?]"),
      sub: z("没有人公开证明过：方法没有公开", "Not that anyone has shown: no method is published"), fig: logo("?"),
      t: z("AI 攻破比特币的签名了吗？没有人公开证明过。两家 AI 公司在部分现用的密码学算法里找到弱点，但没有公开方法，也没有点名是哪些曲线。", "Did AI break Bitcoin's signatures? Not that anyone has shown. Two AI labs found weaknesses in some cryptography in use, but published no method and named no curve."),
      q: z("谁说了什么，逐条附出处：", "Who said what, with sources:") }),
    "ethereum-layer-2": (f) => ({ tone: "no", h: z("以太坊 layer 2\n[抗量子走到哪一步]", "Ethereum layer 2s:\n[how far on quantum resistance]"),
      sub: z(`${cnt(f.n)}条的普通账户仍用 ECDSA 签名${f.s ? "；Starknet 可以自选" : ""}`, `Ordinary accounts on ${cnt(f.n)} still sign with ECDSA${f.s ? "; Starknet has an opt-in" : ""}`), fig: logo("?"),
      t: z(`Arbitrum、Base 等${cnt(f.n)}条以太坊 layer 2 的普通账户仍用 ECDSA 签名${f.s ? "；Starknet 可以自选抗量子账户" : ""}。各条链自己说过什么，都附日期和出处。`, `Ordinary accounts on ${cnt(f.n)} Ethereum layer 2s, Arbitrum and Base among them, still sign with ECDSA${f.s ? "; Starknet lets you choose a quantum-resistant account" : ""}. What each network has said, dated and sourced.`),
      q: z("各条链打算怎么做：", "What each network plans:") }),
    "quantum-resistant-privacy-coins": (f) => ({ tone: "no", h: z("[隐私币]的\n抗量子进度", "[Privacy coins] and quantum resistance"),
      sub: z(`${f.n} 个币，两个问题分开答：会被偷吗，会被读出来吗`, `${f.n} coins, two answers each: theft, and past payments`), fig: f.ids && f.ids.length ? { k: "grid", ids: f.ids, all: f.n } : logo("?"),
      t: z(`大的隐私币还没有用抗量子签名保护隐私付款。我们逐个看了 ${f.n} 个：币会不会被偷，过去的付款会不会被读出来。`, `No large privacy coin protects private payments with post-quantum signatures yet. We looked at ${f.n}: could coins be stolen, and could past payments be read?`),
      q: z("每个币的答案和出处：", "The answers for each coin, with sources:") }),
    /* 0.7.31: the address check's page, and what a reader shares of a result ("addr"): the finding, never the address */
    "quantum-address-check": () => ({ tone: "no", h: z("我的钱包地址\n[公开公钥]了吗？", "Is [my wallet's public key] exposed?"),
      sub: z("粘贴钱包地址，就能查", "Paste a wallet address to see"), fig: logo("?"),
      t: z("你的钱包地址公开公钥了吗？粘贴就能查，不用注册。", "Is your wallet's public key already on chain? Paste an address and see, no sign-up."),
      q: z("查你的地址：", "Check yours:") }),
    addr: (f) => { const c = f.c, g = z(/^[A-Za-z]/.test(c) ? " " : "", ""), e = z(/[A-Za-z]$/.test(c) ? " " : "", ""), a = `${/^(?:[AEIOU]|XRP)/.test(c) ? "an" : "a"} ${c}`; /* c: the chain's name in this language */
      const T = { yes: { h: z(`这个${g}${c}${e}地址\n[公钥已经公开]`, `This ${c} address: [public key visible]`), t: z(`我查了一个${g}${c}${e}地址：公钥已经公开在链上。`, `I checked ${a} address: its public key is already visible on chain.`), m: z("将来足够强的量子计算机可以从公钥推算私钥，目前已知的都还做不到。", "A strong enough quantum computer could one day work out the private key from it. No publicly known one can today.") },
        no: { h: z(`这个${g}${c}${e}地址\n[没有看到公钥]`, `This ${c} address: [public key not seen]`), t: z(`我查了一个${g}${c}${e}地址：在查过的范围里，没有看到公钥。`, `I checked ${a} address: its public key was not visible in what the check covers.`), m: z("从一个地址花费或转出，就会让它的公钥公开。", "Spending or sending from an address makes its public key visible.") },
        self: { h: z(`${c}${e}普通地址\n[本身就是公钥]`, `On ${c}, [the address is the public key]`), t: z(`${c}${e}的普通地址本身就是公钥，从一开始就公开。`, `An ordinary ${c} address is its own public key, so it is public from the start.`), m: z("将来足够强的量子计算机可以从公钥推算私钥，目前已知的都还做不到。", "A strong enough quantum computer could one day work out the private key from it. No publicly known one can today.") } }[f.v];
      return { tone: f.v === "no" ? "v" : "no", h: T.h, sub: z("你的地址呢？粘贴就能查", "And yours? Paste it and see"), fig: logo("?"), t: T.t, q: z("查你的地址：", "Check yours:"), pl: { h: T.t, m: [T.m], e: z("你的地址呢？粘贴就能查，不用注册。", "And yours? Paste it and see, no sign-up.") } }; },
    listing: () => ({ tone: "v", h: z("[怎样才能]\n被收录", "How a project [gets listed]"), sub: z("规则公开，收录免费", "The rules are public, and listing is free"), fig: logo("?"),
      t: z("收录规则是公开的：要过哪三项检验、哪些直接拒绝、结果在哪里能看到。", "Want a project listed? The rules are public: the three tests it needs to pass, what is declined, and where each result shows up."), q: z("规则在这里：", "The rules are here:") }),
    "edge-cases": (f) => ({ tone: "v", h: z("难判的链\n[各算到哪一步]", "Where the [hard cases] stand"), sub: z("每行一条真实的链", "Real blockchains, one row each"), fig: logo("?"),
      t: z("有的链很难说算不算抗量子。我们用真实的例子，写清楚每一条为什么这么判。", "Some blockchains are hard to call on quantum resistance. Here is how we judged each one, on real cases."), q: z("看看你会怎么判：", "See if you would judge them the same way:") }),
    use: () => ({ tone: "v", h: z("这里的数据\n[拿去用]", "[Use our data]\nin your own work"), sub: z("商用也行，注明出处就好", "Free, even commercially, with credit"), fig: logo(),
      t: z("这里的图表和数据都能免费拿去用，商用也行，注明出处就好。", "Our charts and data are free to use, even commercially, as long as you credit us."), q: z("怎么引用、怎么接入：", "How to cite them or plug them in:") }),
    method: (f) => ({ tone: "v", h: z("抗量子做到哪了\n[分六步看]", "Post-quantum progress, [in six steps]"), sub: z("只认公开证据，不收钱", "Public evidence only; no project can pay to move up"), fig: { k: "stairs", at: null }, /* B17: the six steps themselves */
      t: z(`${f.n} 条区块链的抗量子进度，按同一个标准分成六步。只认公开证据，不收钱。`, `${f.n} blockchains, six steps of post-quantum progress, set by public evidence only. No project can pay to move up.`), q: z("要有什么证据才能往上走一步：", "What it takes to move up a step:") }),
    about: (f) => ({ tone: "v", h: z(`${f.n} 条区块链\n[每条都有出处]`, `${f.n} blockchains,\n[each with sources]`), sub: z("公开、免费，谁都能来核对", "Open, free, and anyone can check it"), fig: logo(),
      t: z(`${f.n} 条区块链抗量子做到哪了，每一条都附原始出处，谁都能来核对。`, `How far along ${f.n} blockchains are with quantum resistance, each with its original sources, so anyone can check.`), q: z("谁在做、守哪些规矩：", "Who runs it, and by which rules:") }),
    watchc: (f) => ({ tone: "v", h: z(`${f.n}\n[待收录]`, `${f.n}\n[Pending listing]`), sub: z("还没正式收录，缺什么写在页面上", "Not listed yet; what is missing is on the page"), fig: logo(),
      t: z(`${f.n} 还在待收录名单里，没有正式收录。`, `${f.n} is pending listing and not listed yet.`),
      pl: { h: z(`${f.n} 还在待收录名单里，没有正式收录。`, `${f.n} is pending listing and not listed yet.`), m: [z("它不在主表，也不计入任何数字；收录不代表推荐。", "It is in no table or count here, and listing is not a recommendation.")], e: z("看看它还缺哪几条才能收录。", "See what it still lacks to be listed.") } }),
    disclaimer: () => ({ tone: "v", h: z("[不给投资建议]\n也不预测价格", "[No investment advice],\nno price predictions"), sub: z("只说每条链做到了哪一步", "Only how far each blockchain has got"), fig: logo(),
      t: z("这里不给投资建议，也不预测价格，只说每条区块链的抗量子升级做到了哪一步。", "No investment advice and no price predictions here: only how far each blockchain has got with quantum resistance."), q: z("这些结论说明什么、不说明什么：", "What the results mean, and what they don't:") }),
    data: (f) => ({ tone: "v", h: z(`${f.n} 条链的数据\n[免费下载]`, `Data on ${f.n} blockchains, [free to download]`), sub: z("商用也行，注明出处就好", "Commercial use is fine, with credit"), fig: f.ids && f.ids.length ? { k: "grid", ids: f.ids, all: f.n } : logo("↓"),
      t: z(`${f.n} 条区块链的抗量子数据，全部免费下载，商用也行，注明出处就好。`, `Quantum-resistance data on ${f.n} blockchains, all free to download, even for commercial use with credit.`), q: z("表格和接口都在这：", "Tables and files are here:") }),
    verify: () => ({ tone: "v", h: z("那张截图\n[是真的吗？]", "Is that screenshot [real?]"), sub: z("和我们发布的原图对一下", "Check it against the original we published"), fig: logo("?"),
      t: z("看到一张抗量子进度图，不知道真假？和我们发布的原图对一下就知道。", "Not sure a chart of ours is real? Check it against the original we published."), q: z("输入图上的编号：", "Enter the ID printed on it:") }),
    archive: (f) => ({ tone: "v", h: z(`[${f.v} 版]数据\n发布时的原图`, `Version [${f.v}]: the charts as published`), sub: z("发布后就不再改动", "Kept unchanged since then"), fig: logo(),
      t: z(`抗量子数据 ${f.v} 版，发布时的原图都在这，之后没改过。`, `Version ${f.v} of our quantum-resistance data: every chart as it was published, unchanged since.`), q: z("和今天的比一比：", "Compare it with today's:") }),
    make: () => ({ tone: "v", h: z("给你的币\n[做一张图]", "[Make an image]\nfor your coin"), sub: z("选好链，写上名字，就能下载", "Pick a chain, add your name, download"), fig: logo("+"),
      t: z("给你的币做一张抗量子进度图：选好链，写上名字，就能下载。", "Make an image of your coin's progress on quantum resistance: pick it, add your name, download."), q: z("现在就做一张：", "Make yours:") }),
    fix: () => ({ tone: "v", h: z("发现写错了？\n[告诉我们]", "Spotted a mistake?\n[Tell us]"), sub: z("带上出处，2 天内回复", "Bring a source, we reply within 2 days"), fig: logo("!"),
      t: z("发现哪条链写错了？带上出处告诉我们，2 天内回复。", "Spotted a mistake about a blockchain? Send us the source and we reply within 2 days."), q: z("在这里提交：", "Report it here:") }),
    views: (f) => ({ tone: "v", h: z(`${f.n} 条区块链\n[按阶段分组]`, `${f.n} blockchains, [grouped by stage]`), sub: z("你的币走到哪一步了？", "Where is your coin?"), fig: logo(),
      t: z(`${f.n} 条区块链，按抗量子进度分了组。`, `${f.n} blockchains, grouped by stage.`), q: z("你的币走到哪一步了：", "Find where yours stands:") }),
    /* a published number on its own (the maker's "Number" style): coins whose public key is visible */
    expo: (f) => { const x = f.c.x; return { tone: "no", who: f.c.id, h: z(`[${x.b}]\n公钥已经公开`, `[${x.a}]\nhave public keys\nexposed on chain`), sub: x.top ? z(`只算余额最大的 ${x.top} 个账户`, `Counting only the ${x.top} largest accounts`) : x.p ? z(`占已发行的 ${x.p}`, `That is ${x.p} of the supply issued`) : "", fig: stairs(f.c),
      t: plain(expoT(x)).trim(), q: z("哪些地址已经公开：", "Which addresses are exposed:") }; },
  };

  /* ---------- hook, value and reason to click for the page types the share standard names (2026-12-17) ---------- */
  const withPl = (k, fn) => { const g = PAGE[k]; PAGE[k] = (f) => { const o = g(f); return { ...o, pl: fn(f, o) }; }; };
  /* attention on X: the week's number against the average week, then the change on the week before; the day-by-day chart is the reason to click */
  withPl("att", (f) => {
    const hook = z(`一周内 X 上有 ${f.a} 条帖子提到量子和加密，是平时的 ${f.m} 倍。`, `One week, ${f.a} posts on X about quantum and crypto: ${f.m} times the usual.`);
    /* the reason comes from data/attention/events.json (the events of the peak week, a "share" phrase each), said as what happened that week */
    if (f.ev && f.ev.length) return { h: hook, m: [f.p < 0 && f.pv ? z(`比前 7 天少 ${Math.abs(f.p)}%；前 7 天：${f.ev.join("，")}。`, `That is ${Math.abs(f.p)}% fewer than the 7 days before, when ${f.ev.join(" and ")}.`) : z(`这一周：${f.ev.join("，")}。`, `That week: ${f.ev.join(" and ")}.`)],
      e: z("这和你的币有关吗？看看每个高峰背后发生了什么。", "Does it affect your coin? See what was behind each peak.") };
    return { h: hook, m: f.p == null ? [] : [f.p < 0 ? z(`比前 7 天少 ${Math.abs(f.p)}%。`, `That is ${Math.abs(f.p)}% fewer than the 7 days before.`) : z(`比前 7 天多 ${f.p}%。`, `That is ${f.p}% more than the 7 days before.`)], e: z("每次高峰是什么引起的？看看每一天的走势。", "What set off each peak? See the day-by-day trend.") };
  });
  /* the government deadline: the date, who set it and whom it covers; then where the chains stand against it */
  withPl("of", (f) => ({ h: z(`NIST 定了期限：${f.y} 年后，NIST 标准不再允许 ECDSA 这类签名。`, `NIST has set a date: ECDSA-type signatures are disallowed in NIST standards after ${f.y}.`),
    m: [f.up && f.up.n ? z(`${f.be ? `${f.be.join("、")}现在用的就是这类，` : ""}${f.up.n} 条主流链里 ${f.up.n - f.up.k} 条还在用。管的是政府系统，不是区块链。`, `${f.be ? `${join(f.be)} sign that way now, like` : "Still signing that way:"} ${f.up.n - f.up.k} of ${f.up.n} major chains. The rule is for US government systems.`)
      : z(`${f.y0} 年后就不再推荐用它们。管的是美国政府系统，不是区块链。`, `They are deprecated after ${f.y0}. The rule covers US government systems, not blockchains.`)],
    e: z("你的币是其中之一吗？看看各链走到哪一步了。", "Is your coin one of them? See where each chain stands.") }));
  /* a news item: what just happened, whom it touches, whether they have to do something */
  withPl("news", (f, o) => {
    const c = f.c, n = nm(c), d = date(f.d), who = (cn, en) => z(`${hd(c)}${cn}`, `${hd(c)}${en}`);
    /* where the chain stands, as a whole sentence that names it (never "Name: sentence") */
    const at = (st) => [z(`${n} 还没有公开的抗量子计划。`, `${n} has no public plan to become quantum-resistant.`), z(`${n} 的抗量子升级还在研究，主网上还用不上。`, `${n}'s quantum upgrade is still in research; nothing is live yet.`), z(`${n} 有抗量子升级提案了，但你现在还用不上。`, `${n} has a quantum upgrade proposal, but nothing you can use yet.`),
      z(`${n} 的抗量子签名已经在测试网上跑，真币还用不上。`, `Quantum-resistant signatures are running on ${n}'s testnet, but not yet for real coins.`), z(`${n} 的抗量子签名已经能用了。`, `${n}'s quantum-resistant signatures are usable.`)][Math.min(st, 4)];
    /* where the news leaves the chain, for a holder; "" when the chain's own verdict already says what contracts can do */
    const left = (st) => [z("目前还没有公开计划。", "There is still no public plan."), z("团队开始研究了，主网还用不上。", "Its developers are studying it; nothing is live on mainnet yet."),
      !c.cc ? z("已经有升级提案，你现在还用不上。", "There is an upgrade proposal, but nothing you can use yet.") : /合约|contract/i.test(c.v || "") ? "" : `${contractLine(c)}${z("。", ".")}`,
      z(`已经在${c.tk || "测试网"}上跑，真币还用不上。`, `It runs on ${c.tk || "a testnet"}, but not yet for real coins.`), z("它的抗量子签名已经能用了。", "Its quantum-resistant signatures are usable.")][st];
    if (f.k === "stage" && f.to >= 4) { return { h: who(`${n} 的抗量子签名${d}能用了。`, `${n}'s quantum-resistant signatures became usable on ${d}.`), m: c.v ? [c.v] : [z("你的币不会自动升级，要自己动手。", "Your coins don't switch over by themselves.")], e: z("看看它的下一步。", "See what comes next.") }; }
    if (f.k === "stage") { /* our own stage change is not news by itself: the text leads with what happened (f.nw: the sentence of the entry behind it, or the change's own reason), then says where that leaves the chain. No day in it where the source gives none */
      const own = f.nw && f.nw[isZh() ? "zh" : "en"], fr = own ? (f.nd ? own : freshOf(f.nw)) : freshOf(c.nw);
      return { h: fr ? who(fr, fr) : who(at(f.to), at(f.to)), m: [fr && !NOT_MAIN.test(fr) ? left(f.to) : "", c.v].filter(Boolean), e: z("看看它还差哪几步。", "See what it still has to do.") };
    }
    /* any other event: its own plain sentence (the data's `news`) when the chain's newest news is this event, else where the chain stands */
    /* the event's own sourced title, when it is short enough to read at a glance, is the plain sentence where the data has no `news` for it */
    const tx0 = f.tx && f.tx[isZh() ? "zh" : "en"], tx = tx0 && sents(tx0)[0], own = tx && tx.length <= (isZh() ? 75 : 150) && !/[「」『』【】"“”]/.test(tx) ? z(`${d}，${n}：${tx.replace(/[。.]$/, "")}。`, `On ${d}, ${n}: ${tx.replace(/[。.]$/, "")}.`) : "";
    const fr = f.nw ? freshOf(f.nw) : c.nw && c.nw.d === f.d ? freshOf(c.nw) : own;
    return { h: fr ? who(fr, fr) : who(`${at(c.s)}${d}有更新。`, `${at(c.s)} Update dated ${d}.`), m: [fr && !(c.s < 4 && NOT_MAIN.test(fr)) ? left(Math.min(c.s, 4)) : "", c.v].filter(Boolean), e: z("看看说了什么、出处在哪。", "See what it says and where it comes from.") };
  });
  /* every other page type: the first sentence of its conclusion is the hook, the rest is the value, and the end says what the link shows */
  const ENDS = {
    view: ["你的币在这张名单里吗？看看是哪几条。", "Is your coin on this list? See which ones."], views: ["你的币在哪一组？找找看。", "Which group is your coin in? Find it."],
    list: ["你的币在这张名单里吗？看看是哪几条。", "Is your coin on this list? See which ones."], group: ["你的币在这一组吗？看看是哪几条。", "Is your coin in this group? See which ones."],
    des: ["哪些方案走得最远？看看各自走到哪一步。", "Which designs got furthest? See how far each one got."], ms: ["谁最早、谁最新？看看时间线。", "Who got there first, and who is newest? See the timeline."],
    ch: ["是哪几条、各做了什么？看看名单。", "Which chains, and what did they do? See the list."], chm: ["是哪几条、各做了什么？看看名单。", "Which chains, and what did they do? See the list."],
    dzs: ["是谁设计的？看看每个人和他们的方案。", "Who designed them? See each person and their schemes."], x: ["你的币的团队说过什么？看看他们的原话。", "What has your coin's team said? See their own posts."],
    topics: ["你想先看哪个问题？点进去有出处。", "Which question is yours? Each one leads to its sources."],
    questions: ["你也有这个疑问吗？先看第一个问题。", "Got the same question? Start with the first."], "edge-cases": ["Kaspa、Solana 这些链算到哪一步？一行一条。", "Where do Kaspa and Solana stand? One row each."],
    use: ["想用我们的数据？看看怎么引用、怎么接入。", "Want to use our data? See how to cite it or plug it in."], method: ["每一步要什么证据？看看判定方法。", "What does each step need? See the evidence required."],
    about: ["谁在做、守什么规矩？往下看。", "Who runs this, and by what rules? Read on."], disclaimer: ["这些结论能说明什么、不能说明什么？看看说明。", "What do these results mean, and what don't they? See the limits."],
    data: ["想要原始数据？看看表格和下载。", "Want the raw numbers? See the tables and downloads."], verify: ["这张图是真的吗？输入图上的编号核对。", "Is this image real? Enter its ID to check."],
    archive: ["之后数据变了什么？看看和现在的差别。", "What has changed since? See how it differs from today's data."], make: ["想要一张你的币的图？选一条链，做一张。", "Want an image of your own coin? Pick a chain and make one."],
    "quantum-address-check": ["你的地址呢？粘贴就能查。", "What about yours? Paste it and see."],
    fix: ["在这里提交就行。", "Found one? Send it here."], "quantum-resistant-blockchains": ["你的币在这张名单里吗？看看是哪几条。", "Is your coin on this list? See which ones."],
    "ml-dsa": ["你的币用的是哪组参数？看看名单和出处。", "Which parameter set does your coin use? See the list and sources."], "quantum-threat": ["你的币暴露了吗？看看今天能做什么。", "Are your coins exposed? See what you can do today."], "did-ai-break-bitcoin": ["你的币用的是哪条曲线？看看各条链在做什么。", "Which curve does your coin use? See what each chain is doing."], "ethereum-layer-2": ["你的币在哪条 layer 2 上？看看它怎么说。", "Which layer 2 do you use? See what it says."], "quantum-resistant-privacy-coins": ["你用的是哪个隐私币？看看它的两个答案。", "Which privacy coin do you use? See both answers for it."], listing: ["你的项目够格吗？看看要过哪三项检验。", "Does your project qualify? See the three tests."], expo: ["你的在不在里面？看看哪些地址已经公开。", "Are yours among them? See which addresses are exposed."], eco: ["你的链在图里哪个位置？看看整张图。", "Where does your chain sit on the map? See the whole picture."], attc: ["每个高峰背后是什么？看看发生了什么。", "What was behind each peak? See what happened."],
    scatter: ["点开看你的币落在哪。", "See where your coin sits."], bubble: ["是哪几条？打开名单。", "Which ones? Open the list."],
  };
  const endOf = (k) => z(ENDS[k][0], ENDS[k][1]);
  for (const k of Object.keys(ENDS)) if (PAGE[k]) withPl(k, (f, o) => { const ts = sents(o.t); return { h: ts[0] || o.t, m: ts.slice(1), e: f.n === 1 && k === "list" && f.c ? z("看看它走到哪一步、还差什么。", "See how far it has got and what is left.") : f.n === 1 && /^(view|list|group)$/.test(k) ? z("看看是哪一条。", "See which one.") : endOf(k) }; }); /* 0.7.36: one chain is not "which ones" */
  const POST_ROOM = 280 - 23 - 1 - 6;
  /* the board: which chains stand on which step, from the furthest */
  withPl("board", (f) => ({ h: z(`市值最大的 ${f.rows.length} 条链，抗量子各做到哪一步了？截至 ${date(f.d)}。`, `How far along are the ${f.rows.length} largest blockchains with quantum resistance? As of ${date(f.d)}.`),
    m: [...new Set(f.rows.map((r) => r.s))].sort((a, b) => b - a).map((s) => z(`${STEPS()[s]}：${join(f.rows.filter((r) => r.s === s).map((r) => r.n))}。`, `${STEPS()[s]}: ${join(f.rows.filter((r) => r.s === s).map((r) => r.n))}.`)),
    e: z("你的币呢？看看它最近一步和下一个日期。", "And your coin? See its latest step and next date.") }));
  /* 0.7.37: the count, then the first pair in full where it fits; for the time axis, the dates that have been published */
  withPl("said", (f, o) => { const e = z("这条链的时间线和出处都在这里。", "See the timeline and its sources."), pairs = f.rows.map(([, a, , b]) => z(`它说的大意：${a}我们查到：${b}`, `In short, it said: ${a} We found: ${b}`));
    const m = pairs.find((p) => xlen(o.t) + xlen(p) + xlen(e) <= POST_ROOM); return { h: o.t, m: m ? [m] : [], e }; }); /* the first pair that fits a post whole */
  /* 0.7.39: every date says what is due on it, in the data's own words (data/steps.json targets, scripts/said.py time_of), and "not decided"
     where nobody has decided it. Too long for a post: the first clause of each, then as many chains as fit, the rest named as being in the picture */
  const COMMON = /^(?:A|Account|Active|All|Contracts|Core protocol|Cryptographic|Draft|Full|Fully|Hard|Hash-based|Hybrid|Main|Minimum|New|No|Post-quantum|Public|Roadmap|Technical|Upgrade|Validators|Validator)(?= |$)/;
  const dueOn = (w) => (/^\d{1,2} to /.test(w) ? `from ${w}` : /^\d{1,2} [A-Z]/.test(w) ? `on ${w}` : /^(?:By|Around|Before)\b/.test(w) ? w[0].toLowerCase() + w.slice(1) : /^End\b/.test(w) ? `at the e${w.slice(1)}` : /^Week\b/.test(w) ? `in the w${w.slice(1)}` : `in ${w.replace(/^(?:Early|Mid|Late)\b/, (m) => m.toLowerCase())}`);
  function dueLine(c, g, short) {
    const s = short ? g.s.split(isZh() ? /[，；]/ : /[,;] /)[0] : g.s;
    return isZh() ? `${nm(c)} ${g.w.replace(/(\d{4})-(\d\d)-(\d\d) ?/, (m, y, a, b) => `${y} 年 ${+a} 月 ${+b} 日`)}，${s}${g.u ? "（还没定）" : ""}`
      : `${nm(c)}: ${s.replace(COMMON, (m) => m.toLowerCase())}${/[,;] /.test(s) ? "," : ""} ${dueOn(g.w)}${g.u ? " (not decided)" : ""}`;
  }
  withPl("tl", (f, o) => { const g = f.cs.map((c) => [c, (f.tl[c.id] || {}).g]).filter(([, x]) => x && x.a && !x.p), e = z("每一步的日期和出处都在这里。", "See the date and source of each step."), e2 = z("出处都在这里：", "With sources:");
    if (!g.length) return { h: o.t2, m: [], e };
    const line = (lead, short, k) => `${lead}${g.slice(0, k).map(([c, x]) => dueLine(c, x, short)).join(z("；", "; "))}${k < g.length ? z("；其余见图", "; the rest are in the picture") : ""}${z("。", ".")}`, L = z("公开提过的目标：", "Announced targets: "), L2 = z("目标：", "Targets: ");
    const fits = ([m, end]) => xlen(isZh() ? cj(o.t2 + m + end) : o.t2 + m + end) <= POST_ROOM, all = [[line(L, false, g.length), e], [line(L, true, g.length), e], [line(L2, true, g.length), e], ...g.map((_, i) => [line(L2, true, g.length - i), e2])];
    const [m, end] = all.find(fits) || all[all.length - 1]; return { h: o.t2, m: [m, z("目标可能会变。", "Targets can change.")], e: end }; });
  withPl("cmp0", (f, o) => ({ h: o.t.split(isZh() ? "。" : ". ")[0].replace(/[.。]$/, "") + z("。", "."), m: [], e: z("你的币呢？加进来比一比。", "And your coin? Add it and compare.") }));

  /* ---------- the charts on the home and milestones pages ---------- */
  const CHART_END = { "fig-stages": ["你的币是哪一条？看看每条链走到哪一步了。", "Which one is your coin? See where each chain stands."], "fig-since": ["谁运行得最久？看看谁最早、谁最新。", "Who has run the longest? See who was first and who is newest."],
    "fig-years": ["你的链是哪一年来的？看看每一年有谁。", "Which year did your chain arrive? See who came each year."],
    "fig-months": (o) => [`最近有动静的是哪几条？看看${{ all: "哪一年", y2: "哪几个月", m3: "哪几周" }[o.r]}动作最多。`, `Which chains moved lately? See which ${{ all: "year was", y2: "months were", m3: "weeks were" }[o.r]} busiest.`], "fig-algo": ["你的链选了哪一种？看看各家选了什么。", "Which kind did your chain choose? See what each one picked."] };
  /* line 2 of a chart's post: what the number means for the reader, from the chart's own numbers */
  const CHART_MID = { "fig-stages": (o) => o.k && o.n > o.k ? [z(`这 ${o.n} 条里其余 ${o.n - o.k} 条，现在还用不上。`, `On the other ${o.n - o.k} of these, you cannot use them yet.`)] : [],
    "fig-since": (o) => [z("只有已经在主网上线的才算，没上线的不计入。", "Only chains that are live count here; a plan alone does not.")], "fig-years": () => [],
    "fig-months": () => [], "fig-algo": () => [] };
  const CHART = {
    /* A3: the count says which chains it counts: the major ones that launched with ordinary signatures (native chains apart) */
    "fig-stages": (o) => ({ t: o.k ? z(`需要升级的 ${o.n} 条主流区块链里，只有 ${o.k} 条的主网支持抗量子签名。`, `Only ${o.k} of the ${o.n} major blockchains that need upgrading support${o.k === 1 ? "s" : ""} quantum-resistant signatures on mainnet.`) : z(`需要升级的 ${o.n} 条主流区块链里，还没有一条支持抗量子签名。`, `None of the ${o.n} major blockchains that need upgrading supports quantum-resistant signatures yet.`), q: z("你的币走到哪一步了：", "Where your coin stands:") }),
    "fig-since": (o) => ({ t: z(`${o.n} 条区块链的主网已经支持抗量子签名，其中 ${o.k} 条是 ${o.y} 年才有的。`, `${o.n} blockchains support quantum-resistant signatures on mainnet, ${o.k} of them since the start of ${o.y}.`), q: z("谁最早、谁最新：", "Who was first, who is newest:") }),
    "fig-years": (o) => ({ t: z(`${o.y0} 年第一条链用上抗量子签名，${o.y} 年最多，一年来了 ${o.k} 条。`, `The first blockchain got quantum-resistant signatures in ${o.y0}. The busiest year was ${o.y}, with ${o.k}.`), q: z("每一年都有谁：", "Who arrived each year:") }),
    /* 0.7.60: the range and its unit are those on the screen */
    "fig-months": (o) => { const zr = { all: [`从 ${o.y} 年起，`, "逐年"], y2: ["近两年，", "逐月"], m3: ["近三个月，", "逐周"] }[o.r], er = { all: [` since ${o.y}`, "year by year"], y2: [" in the last two years", "month by month"], m3: [" in the last three months", "week by week"] }[o.r];
      return { t: z(`${zr[0]}${o.n} 条区块链的抗量子进展，${zr[1]}画在一张图上，一共 ${o.k} 件。`, `${o.k} steps toward quantum resistance by ${o.n} blockchains${er[0]}, ${er[1]} in one chart.`), q: z(`${{ all: "哪一年", y2: "哪几个月", m3: "哪几周" }[o.r]}动作最多：`, `Which ${{ all: "year was", y2: "months were", m3: "weeks were" }[o.r]} the busiest:`) }; },
    "fig-algo": (o) => ({ t: z(`${o.n} 条区块链在用、在试或提议了抗量子方案，${o.k} 条是${o.f}签名。`, `Of the ${o.n} blockchains that use, test or propose a quantum-resistant scheme, ${o.k} have ${o.f.toLowerCase()} signatures.`), q: z("你的链是哪一种：", "Which kind yours has:") }),
  };

  /* ---------- the text to post ---------- */
  /* X's own count (twitter-text): these code points count 1, everything else 2, a link 23 whatever its length */
  const X_MAX = 280, X_LINK = 23;
  const xlen = (s) => [...s].reduce((n, ch) => { const c = ch.codePointAt(0); return n + (c <= 4351 || (c >= 8192 && c <= 8205) || (c >= 8208 && c <= 8223) || (c >= 8242 && c <= 8247) ? 1 : 2); }, 0);
  /* the post without its link; with the link after it (one space or line break) it fits one post on X. The line that leads
     to the page is shortened first; a comparison of long names then says its headline (t2): never a cut sentence */
  /* "today" is for the day something happened; a state is "now" (it stays true tomorrow) */
  const now = (s) => (isZh() ? s.replace(/今天/g, "现在") : s.replace(/\btoday\b(?!['’])/g, "now"));
  /* 0.7.36: the space between Chinese and Latin goes in last, over the joined lines ("BNB Chain还在提案") */
  function post(o) { return isZh() ? cj(now(post0(o))) : now(post0(o)); }
  function post0(o) {
    const fits = (s) => xlen(isZh() ? cj(now(s)) : now(s)) + 1 + X_LINK <= X_MAX; /* 0.7.46: measured as it goes out: the spaces cj() adds made three comparisons one character too long */
    if (o.pl) { /* hook, value, reason to click, then the pointing finger and the link: the value lines go first when it is too long, never the hook, the reason or the link */
      const make = (m, e, h = o.pl.h) => `${h}\n\n${m.length ? m.join(isZh() ? "" : " ") + "\n\n" : ""}${e}\n👉`;
      /* what the reader needs comes first: meaning, then number or action, then the news. The news goes in as line 2 where it fits, else it
         becomes the hook; where neither fits, it is dropped and the value lines shrink before the hook or the closing line do */
      const tries = []; if (o.pl.n) { tries.push([o.pl.na ? [...o.pl.m, o.pl.n] : [o.pl.n, ...o.pl.m], o.pl.h]); if (o.pl.hn) { const hm = o.pl.hm || o.pl.m; for (let k = hm.length; k >= 1; k--) tries.push([hm.slice(0, k), o.pl.hn]); } }
      for (let k = o.pl.m.length; k >= 0; k--) tries.push([o.pl.m.slice(0, k), o.pl.h]);
      for (const [m, h] of tries) { const t = make(m, o.pl.e, h); if (fits(t)) return t; }
      return make([], o.pl.e);
    }
    const all = [o.t, o.t2].filter(Boolean).flatMap((t) => [`${t}\n\n${o.q}`, `${t}\n\n${z("看详情：", "See more:")}`]);
    return all.find(fits) || all[all.length - 1]; /* faults() reports one that still does not fit */
  }
  /* what is wrong with a share text, for the checks: over X's limit, words of ours, no conclusion in its first line, or no
     line that leads to the page */
  function faults(o) {
    const p = o.post, first = p.split("\n")[0], out = [], hook = o.pl ? o.pl.h : o.t, hookN = o.pl && o.pl.hn;
    if (xlen(p) + 1 + X_LINK > X_MAX) out.push(`${xlen(p) + 1 + X_LINK} of ${X_MAX} characters`);
    if (JARGON.test(p) || JARGON.test([o.h, ...[].concat(o.sub || "")].join(" "))) out.push(`site wording in "${p}"`);
    if (first !== now(hook) && first !== (hookN && now(hookN)) && first !== now(o.t) && first !== now(o.t2) && first !== hook && first !== o.t && first !== o.t2) out.push(`it does not start with the conclusion: "${first}"`);
    if (/undefined|NaN|\[object|\{\}|null/.test(p)) out.push(`a gap in "${p}"`);
    if (!/[.。?？]$/.test(first)) out.push(`its first line is not a whole sentence: "${first}"`);
    if (!/[:：]$|👉$/.test(p)) out.push("no line that leads to the link");
    return out;
  }
  /* the words on the picture follow the same rule as the post: a state is "now", not "today" */
  const nowAll = (v) => (typeof v === "string" ? now(v) : Array.isArray(v) ? v.map(nowAll) : v);
  const of = (f) => { const o = PAGE[f.t](f); const fr = f.lt && o.pl ? freshOf(f.lt) : ""; if (fr) o.pl = { ...o.pl, n: fr, na: 1 }; /* a list's numbers come first and the news after them: "the other 7" keeps what it refers to */ return { ...o, ...(o.asis ? {} : { h: nowAll(o.h), sub: nowAll(o.sub) }), post: post(o) }; }; /* asis: a headline that names our steps as the staircase under it does */
  return { of, desFacts, ECO_KEYS, FEATURED_NATIVE, shownIds, dzTop, faults, onSteps, chart: (id, o) => { const c = CHART[id](o), ts = sents(c.t), end = typeof CHART_END[id] === "function" ? CHART_END[id](o) : CHART_END[id]; return post({ ...c, pl: { h: ts[0] || c.t, m: [...ts.slice(1), ...(CHART_MID[id] ? CHART_MID[id](o) : [])], e: z(end[0], end[1]) } }); }, post, xlen, X_MAX, X_LINK, JARGON, STEPS, contractLine, moreOf, plain, viewOf, can, half };
})();
