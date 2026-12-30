#!/usr/bin/env python3
"""A row of a chain's timeline says a thing once (0.7.61).

The sentence of a row names the event. What opens under it is the kind of step, its state and the technical wording, and it used to give the
same announcement a second time. rest() keeps of these what the sentence does not say; with nothing left there is nothing to open.
said_by() tells whether the sentence itself names who says it ("QRL says ...", "Dash published a plan ..."): only a row that does not gets
"(Project statement)" at its end. rest() answers once for the two languages, so an English and a Chinese page fold the same rows.

A post on X stands beside the name and the role of who wrote it: bare() takes them off the front of its sentence ("Adam Back, CEO of Blockstream, says ..."
becomes "Says ...")."""
import re

NAME = re.compile(r'#?\d[\w.,\-]*|[A-Za-z]*[A-Z0-9][A-Za-z0-9]*(?:[-/.][A-Za-z0-9]+)*')
# words that carry no fact of their own in a row: grammar, and the plain verbs of an announcement
PLAIN = set('about after again all also among and any are been before being both but can could does each first for from had has have her his how into its itself '
            'may more most must new not now off one only other our out over own per same she should such than that the their them then there these they this those '
            'through under until use used uses using very was were what when where which while who will with would yet you says said announces announced announce '
            'adds launch launches launched live starts started begins genesis post quantum resistant announcements channel publishes published enterprise pairing includes component'.split())
# a state that only repeats the kind of step
SAME = re.compile(r'(?:code:(?:merged|released|public)|mainnet:(?:live|live on mainnet|released)|testnet:(?:testnet|live on testnet|running)|proposal:published|wallet:released)', re.I)
OWN_WORD = {'en': 'project statement', 'zh': '项目自述'}
FEW = 1  # new plain words a repeated English sentence may still have; a new name, number or network is never "repeated"
NET = re.compile(r'mainnet|testnet|devnet|主网|测试网|开发网')

SPEAKS = {'en': re.compile(r'\b(?:says?|said|saying|writes?|wrote|according to|by its own account)\b'),
          # not a name (现称, 名称), nor what somebody's papers call a thing in passing (把文…称抗量子的测试网转为只读)
          'zh': re.compile(r'(?<![现名])(?<!把文.)称|表示|说(?!明)|写明|写道|据[^，；。]{1,20}(?:文档|白皮书)')}
PLANS = {'en': re.compile(r'\b(?:announced|pledged|published|plans?|planned|roadmap|targets?|targeted|propos\w+|set out|laid out|outlined|recommended|estimates|aims?|asked|described|explained|reported|restated|presented)\b'),
         'zh': re.compile(r'公布|宣布|承诺|计划(?!中)|路线图|目标|提出|提议|建议|估计|介绍|阐述|说明|报告|论文|发文|通报|请')}
CLAUSE = {'en': re.compile(r'; '), 'zh': re.compile('；')}
STOP = {'en': re.compile(r'(?<=[a-z0-9)”"])\. (?=[A-Z])'), 'zh': re.compile('。')}


def said_by(news):
    """The languages in which the row's sentence names the one who says it: it has a verb of saying, or both sentences open with a plan, a promise or an announcement."""
    news = news or {}
    both = all(news.get(k) and (SPEAKS[k].search(news[k]) or PLANS[k].search(CLAUSE[k].split(news[k])[0])) for k in ('en', 'zh'))
    return [k for k in ('en', 'zh') if news.get(k) and (both or SPEAKS[k].search(news[k]))]


def adds(text, said, lang):
    """What `text` has that `said` has not: names and numbers, and plain words."""
    low = said.lower()
    # a capital letter makes a name, except where English begins a sentence with it
    names = [x[0] for x in NAME.finditer(text) if x[0].lower().rstrip('.,-') not in low and not re.fullmatch(r'[a-z]*', x[0])
             and not (lang == 'en' and re.fullmatch(r'[A-Z][a-z]*', x[0]) and re.search(r'(?:^|[.:;] )$', text[:x.start()]))]
    names += [x for x in NET.findall(text.lower()) if x not in low]
    if lang == 'en':
        have = {w[:5] for w in re.findall(r'[a-z]+', low)}
        return names, sorted({w for w in re.findall(r'[a-z]{3,}', text.lower()) if w not in PLAIN and w[:5] not in have})
    names += [x for x in re.findall(r'[a-z][a-z-]{2,}', text.lower()) if x not in low]  # in a Chinese sentence every word in Latin letters is a name
    pairs = lambda s: [r[i:i + 2] for r in re.findall(r'[\u4e00-\u9fff]+', s) for i in range(max(1, len(r) - 1))]
    have = set(pairs(said))
    return names, [p for p in pairs(text) if p not in have and p not in low]


def repeats(text, said):
    """A sentence, given in both languages, tells nothing the row has not said."""
    en, zh = adds(text['en'], said['en'], 'en'), adds(text['zh'], said['zh'], 'zh')
    return not en[0] and not zh[0] and len(en[1]) <= FEW and len(zh[1]) <= max(3, len(re.findall(r'[\u4e00-\u9fff]', text['zh'])) * 0.55)


def rest(m):
    """What opens under a row beside its kind: {status: {en, zh} or None, tech: True (its wording as it stands) | False (it repeats the row) | {en, zh}
    (without a last sentence that does)}. `m`: type, en, zh, news, status, grade, as the page's timeline has them."""
    news, status = m.get('news') or {}, m.get('status') or {}
    wording = {k: (m.get(k) or m['en']).strip() for k in ('en', 'zh')}
    said = {k: news.get(k) or wording[k] for k in ('en', 'zh')}
    nothing = lambda en, zh, where: not any(sum((list(adds(t, where[k], k)) for k, t in (('en', en), ('zh', zh))), []))
    tech = True
    if not news.get('en') or repeats(wording, said):
        tech = False
    else:  # a last sentence that only repeats the row goes ("Nothing is decided.")
        en, zh = STOP['en'].split(wording['en']), STOP['zh'].split(wording['zh'].rstrip('。'))
        while len(en) == len(zh) > 1 and nothing(en[-1], zh[-1], said):
            en, zh = en[:-1], zh[:-1]
            tech = {'en': '. '.join(en).rstrip('.') + '.', 'zh': '。'.join(zh) + '。'}
    left = []
    if status.get('en'):
        en, zh = [[x.strip() for x in CLAUSE[k].split(status.get(k) or status['en'])] for k in ('en', 'zh')]
        if len(en) != len(zh):
            en, zh = [status['en']], [status.get('zh') or status['en']]
        full = {k: f"{said[k]} {'' if tech is False else (wording if tech is True else tech)[k]}" for k in ('en', 'zh')}
        own = lambda a, b: m.get('grade') == 'official' and (a.lower() == OWN_WORD['en'] or b == OWN_WORD['zh'])  # the row's end or its sentence says so
        left = [(a, b) for a, b in zip(en, zh) if not (SAME.fullmatch(f"{m['type']}:{a}") or own(a, b) or nothing(a, b, full))]
    if not left:
        return {'status': None, 'tech': tech}
    en = '; '.join(a for a, _ in left)
    return {'status': {'en': en[:1].upper() + en[1:] if re.match(r'[a-z]+ ', en) else en, 'zh': '；'.join(b for _, b in left)}, 'tech': tech}


# the first verb of a post's sentence: what stands before it is who posts, when it is nothing but the names and the role shown beside the post
POSTS = {'en': re.compile(r'\b(?:says|warns|releases|updates|publishes|shares|argues|describes|previews|shows|invites|introduces|unveiled|discusses|points to|posts)\b'),
         'zh': re.compile(r'称|认为|提醒|发布|公布|宣布|更新|分享|介绍|预览|展示|邀请|推出|讨论|谈|提到|计划(?=：)')}
LINK = {'en': set('a an the of at in on for and who s'.split()), 'zh': re.compile(r'官方(?:账号|号)?|的')}


def bare(post, names, who=True):
    """A post's sentence, {en, zh}, without the names and the role it begins with. `names`: what the chain beside it is called; `who`: whether the author and the
    role stand beside it too. A front that says anything more ("Cosmos Hub weekly update lists", "easyBTX, a separate team") stays."""
    out = {}
    for lang in ('en', 'zh'):
        t = post['summary'].get(lang) or post['summary']['en']
        known = ' '.join([*names, *([post['who'], *(post.get('relation') or {}).values()] if who else [])])
        words, v = {w.lower() for w in re.findall(r"[A-Za-z0-9]+", known)}, POSTS[lang].search(t)
        head = t[:v.start()] if v else ''
        if lang == 'zh':
            head = LINK['zh'].sub(' ', head)
        left = [w for w in re.findall(r'[A-Za-z0-9]+', head) if w.lower() not in words | (LINK['en'] if lang == 'en' else set())]
        left += [w for w in re.findall(r'[\u4e00-\u9fff]+', head) if w not in known]
        if not v or not v.start() or left or re.search('[：:。；;]', head):
            out[lang] = t
            continue
        rest = t[v.start():]
        out[lang] = rest[:1].upper() + rest[1:] if lang == 'en' else re.sub(r'^称，?\s*(?=[A-Za-z0-9])', '称 ', re.sub(r'^称，', '称', rest))
    return out
