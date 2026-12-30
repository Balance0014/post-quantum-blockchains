#!/usr/bin/env python3
"""The one list of the offline checks of this repository. Pull requests (.github/workflows/data-checks.yml, lint.yml), the daily patrol and a
check before a push on somebody's own computer all run this file, so what passes in one place passes in the others (0.7.56: three
lists had been kept by hand, and eight versions went back because one of them was behind).

  python3 -B scripts/checks.py code                 the scripts and the workflow files
  python3 -B scripts/checks.py data                 the data, the pictures, the archive, the generated files
  python3 -B scripts/checks.py site --site DIR      the built website (built into DIR first when it is not there)
  python3 -B scripts/checks.py tests [--part 1/2]   every unit test
  python3 -B scripts/checks.py                      all of them (the site goes to _site, unless --site says otherwise)

Every check runs even when an earlier one fails, and the end names each that failed: exit status 1. A check that writes says so by its place:
"generated files" runs last in its group."""
import os
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PY = [sys.executable, '-B']
OXLINT, RUFF = 'oxlint@1.99.0', 'ruff==0.15.0'  # lint.yml installs this ruff; .oxlintrc.json says which rules of oxlint


def ruff():
    return [os.environ['RUFF']] if os.environ.get('RUFF') else [sys.executable, '-m', 'ruff']


def py(*a):
    return PY + ['scripts/' + a[0], *a[1:]]


def groups(site='_site', part=None):
    """{group: [(what holds when it passes, command)]}"""
    return {
        'code': [
            ('Every workflow file parses, and its outside tools are pinned', py('workflow_check.py')),
            ('No undefined name, repeated key, unreachable line, always-true test or unused variable in the scripts', ['npx', '--yes', OXLINT, 'scripts', 'tests']),
            ('No syntax error, undefined name or unused import in the Python', ruff() + ['check', '--no-cache', '--select', 'E9,F', '.']),
        ],
        'data': [
            ('The data holds together', py('validate.py')),
            ('Ten hand-checked facts are still stated in the data (data/golden.json)', py('golden.py')),
            ('Every script can be read by this Python', PY + ['-m', 'compileall', '-q', '-f', 'scripts']),
            ('Every coin in the market-cap top (scripts/rank.py, TOP_N) is tracked or left out with a reason', py('rank.py', '--check')),
            ('The weekly attention table matches the daily X counts', py('attention.py', '--check')),
            ('The share image shows the current chain count and review date', py('og_image.py', '--check')),
            ('The archived files match the data version, never changed once published', py('archive.py', '--check')),
            ('Generated charts, tables, documents and README summaries match the data', py('checks.py', '--generated')),
        ],
        'site': [
            ('The built pages keep the rules of the site (withdrawn pages, page descriptions)', py('validate.py', '--site', site)),
            ('No link, form or picture names an empty address', py('empty_attrs.py', site)),
            ('No page got denser than the recorded baseline', py('density.py', '--site', site, '--all', '--baseline', 'tests/density_baseline.json')),
            ('English pages have no Chinese; Chinese pages use Latin script only for names', py('lang_purity.py', '--site', site)),
            ('Every outlet names the repository and @balance0014', py('credit_check.py', '--site', site)),
            ('On a release branch, the archived data are the data being released', py('archive.py', '--release-check', site)),
        ],
        'tests': [('Every unit test in tests/', py('run_tests.py', *(['--part', part] if part else [])))],
    }


def generated():
    """Running scripts/export.py again changes none of the files it writes."""
    sys.path.insert(0, str(ROOT / 'scripts'))
    import export
    read = lambda: {p: Path(p).read_bytes() if Path(p).exists() else None for p in export.outputs()}  # noqa: E731
    os.chdir(ROOT)
    before = read()
    subprocess.run(py('export.py'), check=True, stdout=subprocess.DEVNULL)
    stale = [str(p) for p, b in read().items() if b != before.get(p)]
    if stale:
        print('out of date (run scripts/export.py and commit them): ' + ', '.join(stale))
    return 1 if stale else 0


def one(job):
    name, cmd = job
    start = time.time()
    try:
        p = subprocess.run(cmd, cwd=str(ROOT), stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        code, out = p.returncode, p.stdout.decode('utf-8', 'replace')
    except OSError as e:
        code, out = 127, str(e)
    print('%s %4.0fs  %s' % ('ok    ' if code == 0 else 'FAILED', time.time() - start, name), flush=True)
    return name, cmd, code, out


def main(argv):
    if '--generated' in argv:
        return generated()
    opt = lambda k, d=None: argv[argv.index(k) + 1] if k in argv else d  # noqa: E731
    site, part = opt('--site', '_site'), opt('--part')
    every = groups(site, part)
    want = [a for i, a in enumerate(argv) if not a.startswith('--') and (i == 0 or argv[i - 1] not in ('--site', '--part'))]
    unknown = [w for w in want if w not in every]
    if unknown:
        sys.exit(f'no such group: {", ".join(unknown)} (there are {", ".join(every)})')
    bad = []
    for g in want or list(every):
        jobs = every[g]
        if g == 'site' and not (ROOT / site / 'index.html').is_file():
            built = one(('The website builds; punctuation, words and internal links hold', py('build_site.py', '--out', site)))
            if built[2]:
                bad.append(built)
                continue
        last = [j for j in jobs if '--generated' in j[1]]  # it writes: after the others have read
        with ThreadPoolExecutor(2) as ex:
            done = list(ex.map(one, [j for j in jobs if j not in last]))
        bad += [d for d in done + [one(j) for j in last] if d[2]]
    for name, cmd, code, out in bad:
        print(f'\n===== FAILED ({code}): {name}\n{" ".join(cmd[2:] if cmd[:2] == PY else cmd)}\n' + '\n'.join(out.splitlines()[-90:]))
    print(f'\n{len(bad)} failed' + ''.join(f'\n- {b[0]}' for b in bad) if bad else '\nall passed')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
