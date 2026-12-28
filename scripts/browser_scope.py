"""Print small only for bounded prose edits of a few chains, and the bookkeeping a release adds to them, in a verified PR merge.

A release that only corrects sentences also changes the version number, the change log, the README summaries, the days pages changed
and adds its archive; none of that can move anything in a browser. Everything else, and everything unclear, runs the whole matrix."""
from datetime import date
import json
import re
import subprocess
import sys


FILES = {'data/chains.json', 'data/holders.json', 'data/page-dates.json', 'data/release.json', 'data/openapi.json'}
BOOKS = {'CHANGELOG.md', 'CITATION.cff', 'README.md', 'README.zh-CN.md'}  # not on the website
ARCHIVE = re.compile(r'archive/v/\d+\.\d+\.\d+/[\w./-]+')
VERSION = {'data/release.json': ('version', 'published_on'), 'data/openapi.json': ('version',)}  # openapi names it again in an example
FIELDS = {'note', 'holder_can_use_today', 'stage_basis', 'migration', 'four', 'latest_step', 'milestones'}  # of data/chains.json
CHAINS = 10  # a release of corrected sentences; more is not a small one
PLAIN = re.compile(r"[\w .,'’()\-–，。、“”‘’（）：；！？·]+")
PAGE = re.compile(r'(?:[a-z0-9.-]+/)*')


def git(*args):
    return subprocess.check_output(['git', *args])


def unique_keys(pairs):
    out = dict(pairs)
    if len(out) != len(pairs):
        raise ValueError('duplicate JSON key')
    return out


def deltas(old, new, path=()):
    if type(old) is not type(new):
        yield path, old, new
    elif isinstance(old, dict) and list(old) == list(new):
        for key in old:
            yield from deltas(old[key], new[key], (*path, key))
    elif isinstance(old, list) and len(old) == len(new):
        for i, (before, after) in enumerate(zip(old, new)):
            yield from deltas(before, after, (*path, i))
    elif isinstance(old, dict) or old != new:
        yield path, old, new


def prose(old, new):
    return (isinstance(old, str) and isinstance(new, str)
            and old.strip() and new.strip() and abs(len(new) - len(old)) <= 40
            and PLAIN.fullmatch(old) and PLAIN.fullmatch(new))


def page_day(path, old, new):
    if len(path) != 3 or path[0] != 'pages' or path[2] not in (0, 1):
        return False
    page = PAGE.fullmatch(path[1])
    pattern = r'\d{4}-\d{2}-\d{2}' if path[2] == 0 else r'[a-f0-9]{16}'
    if not page or not all(isinstance(v, str) and re.fullmatch(pattern, v) for v in (old, new)):
        return False
    if path[2] == 0:
        date.fromisoformat(old)
        date.fromisoformat(new)
    return True


def changed_chain(file, path, old, new, doc):
    """The chain whose sentence this is; '' for bookkeeping; None for anything else."""
    if file == 'data/page-dates.json':
        return '' if page_day(path, old, new) else None
    if file in VERSION:
        return '' if path[-1] in VERSION[file] and re.fullmatch(r'[\d.-]{5,10}', str(new)) else None
    if not path or path[-1] not in ('en', 'zh') or not prose(old, new):
        return None
    if (file == 'data/chains.json' and len(path) >= 4 and path[0] == 'chains' and isinstance(path[1], int)
            and path[2] in FIELDS):
        return doc['chains'][path[1]]['id']
    if file == 'data/holders.json' and len(path) == 3 and path[1] in ('today', 'signal', 'action'):
        return path[0]
    return None


def small(base, head):
    if not all(re.fullmatch(r'[0-9a-f]{40}', sha) for sha in (base, head)):
        return False
    merge, *parents = git('rev-list', '--parents', '-n', '1', 'HEAD').decode().split()
    if parents != [base, head]:
        return False
    diff = git('diff', '--raw', '--no-abbrev', '--no-renames', '-z', base, merge, '--').decode()
    entries = diff.rstrip('\0').split('\0') if diff else []
    chains = set()
    for meta, file in zip(entries[::2], entries[1::2]):
        old_mode, new_mode, before, after, status = meta.split()
        if ARCHIVE.fullmatch(file) and (old_mode, new_mode, status) == (':000000', '100644', 'A') or file in BOOKS and (old_mode, new_mode, status) == (':100644', '100644', 'M'):
            continue
        if file not in FILES or (old_mode, new_mode, status) != (':100644', '100644', 'M'):
            return False
        old, new = (json.loads(git('cat-file', 'blob', oid), object_pairs_hook=unique_keys) for oid in (before, after))
        for path, before, after in deltas(old, new):
            chain = changed_chain(file, path, before, after, new)
            if chain is None:
                return False
            chains |= {chain} - {''}
    return len(entries) % 2 == 0 and 0 < len(chains) <= CHAINS


if __name__ == '__main__':
    try:
        result = len(sys.argv) == 3 and small(*sys.argv[1:])
    except (OSError, subprocess.CalledProcessError, ValueError, KeyError, TypeError) as exc:
        print(f'Cannot classify PR: {exc}', file=sys.stderr)
        result = False
    print('small' if result else 'full')
