"""The rules in one place: data/rules.json (0.7.54). A rule used to be written by hand on the method page, the listing page, the questions, the
forms, the README and docs/, and one was changed without the others.

  data/rules.json   "numbers": a number a rule rests on; "texts": a sentence in English and Chinese, which may hold a number as {name}
  scripts/site/app.js, data/pages/*.json, scripts/*.py   hold a place: {{id.en}}, {{id.zh}}, {{id}} (the language of the key it sits under) or
                                       {{number}}; the build and the scripts put the words in
  docs/*.md, .github forms             are read on GitHub as they are, so scripts/export.py writes the words between
                                       <!--r:id.en--> and <!--/r-->; scripts/validate.py fails on a copy that was edited by hand
                                       (a line that starts with a mark is shown as it is: no links or code after it on that line)
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FILE = ROOT / 'data/rules.json'
RULES = json.loads(FILE.read_text(encoding='utf-8'))
PLACE = re.compile(r'\{\{([a-z][a-z0-9_-]*)(?:\.(en|zh))?\}\}')
MARK = re.compile(r'(<!--r:([a-z][a-z0-9_-]*)(?:\.(en|zh))?-->)(.*?)(<!--/r-->)', re.S)
DOCS = ('docs/stages.md', 'docs/methodology.md', 'docs/replies.md',
        '.github/ISSUE_TEMPLATE/new-project.yml', '.github/ISSUE_TEMPLATE/new-project-zh.yml')


def words(name, lang=None, rules=None):
    """The words of a rule, or a number of one. An unknown name, or a sentence asked for without its language, stops the build."""
    r = rules or RULES
    if name in r['numbers']:
        return str(r['numbers'][name])
    if name not in r['texts'] or lang not in ('en', 'zh'):
        raise SystemExit(f'data/rules.json has no "{name}"' + ('' if lang else ' that can be used without a language'))
    def number(m):
        if m.group(1) not in r['numbers']:  # 0.7.54: left as it was, "{top_n}" stood on the method page where the 200 belongs
            raise SystemExit(f'data/rules.json: "{name}" names {m.group(0)}, which is not in "numbers"')
        return str(r['numbers'][m.group(1)])
    return re.sub(r'\{([a-z_]+)\}', number, r['texts'][name][lang])


def fill(text, lang=None, rules=None):
    return PLACE.sub(lambda m: words(m.group(1), m.group(2) or lang, rules), text)


def fill_js(text, rules=None):
    """In a program the words land inside a string of any of the three quotes."""
    esc = lambda s: json.dumps(s, ensure_ascii=False)[1:-1].replace('`', '\\`').replace('${', '\\${')
    return PLACE.sub(lambda m: esc(words(m.group(1), m.group(2), rules)), text)


def fill_doc(o, lang=None, rules=None):
    """A page of data/pages/*.json or a table of strings: a sentence takes the language of the key above it."""
    if isinstance(o, dict):
        return {k: fill_doc(v, k if k in ('en', 'zh') else lang, rules) for k, v in o.items()}
    if isinstance(o, list):
        return [fill_doc(v, lang, rules) for v in o]
    return fill(o, lang, rules) if isinstance(o, str) else o


def fill_md(text, rules=None):
    return MARK.sub(lambda m: m.group(1) + words(m.group(2), m.group(3), rules) + m.group(5), text)


def outputs(rules=None):
    """The files read on GitHub, with the words of today."""
    return {f: fill_md((ROOT / f).read_text(encoding='utf-8'), rules) for f in DOCS}
