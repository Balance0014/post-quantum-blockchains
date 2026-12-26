#!/usr/bin/env python3
"""Which of the patrol's earlier "for a person to check" issues may be closed when a new one opens: those the owner of the repository has
commented on. One nobody has looked at stays open, and the new issue names it.

Until 12-26 every earlier issue was closed; within ten days six had been replaced before anybody had read them.

  python3 scripts/old_issues.py OPEN.json OWNER BODY.md     prints the numbers to close, one on a line, and adds a paragraph to BODY.md
OPEN.json is what `gh issue list --json number,title,comments` prints.
"""
import json
import re
import sys

TITLE = re.compile(r'^Patrol [0-9-]+: for a person to check$')


def split(issues, owner):
    """(looked at, not yet), oldest first; a comment by the patrol itself or by another reader is not a look"""
    mine = sorted((i for i in issues if TITLE.match(i.get('title') or '')), key=lambda i: i['number'])
    seen = [i['number'] for i in mine if any((c.get('author') or {}).get('login') == owner for c in i.get('comments') or [])]
    return seen, [i['number'] for i in mine if i['number'] not in seen]


def says(seen, unread):
    out, names = [], lambda ns: ', '.join(f'#{n}' for n in ns)
    if unread:
        one = len(unread) == 1
        out.append(f"**Not looked at yet: {names(unread)}.** {'It stays' if one else 'They stay'} open: a change that lasted one day is listed only there, so read "
                   f"{'it' if one else 'them'} as well. The next patrol closes an issue once the owner has commented on it.")
    if seen:
        out.append(f"Replaces {names(seen)} (looked at, closed). Problems that are still there, such as a broken link or an unclassified coin, are listed again above.")
    return '\n\n'.join(out)


def main(argv):
    path, owner, body = argv
    with open(path, encoding='utf-8') as f:
        seen, unread = split(json.load(f), owner)
    text = says(seen, unread)
    if text:
        with open(body, 'a', encoding='utf-8') as f:
            f.write('\n' + text + '\n')
    for n in seen:
        print(n)


if __name__ == '__main__':
    main(sys.argv[1:])
