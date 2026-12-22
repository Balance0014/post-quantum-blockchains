"""Every GitHub Actions workflow file parses and has the shape GitHub needs, so a file GitHub cannot read ("workflow file
issue", where none of its checks run) is caught before it is pushed. A job that runs only for one schedule
(`github.event.schedule == '<cron>'`) must name a cron line the file has: 12-22 the patrol's cron moved and its two
jobs still named the old lines, so every scheduled run would have skipped them, with nothing red.

A broken workflow cannot report on itself, so this runs from other workflows (lint.yml and e2e.yml) and before each local
push. Usage: python3 -B scripts/workflow_check.py [files...]  (default: .github/workflows/*.yml)"""
import glob
import re
import sys

import yaml


def problems(path):
    try:
        doc = yaml.safe_load(open(path, encoding='utf-8'))
    except yaml.YAMLError as e:
        return [f'not valid YAML: {str(e).splitlines()[0]} ({getattr(e, "problem_mark", "")})'.strip()]
    if not isinstance(doc, dict):
        return ['the file is not a mapping']
    out = []
    if 'on' not in doc and True not in doc:  # PyYAML reads a bare "on" key as True
        out.append('no "on" trigger')
    jobs = doc.get('jobs')
    if not isinstance(jobs, dict) or not jobs:
        return out + ['no jobs']
    on = doc.get('on', doc.get(True)) or {}
    crons = {c.get('cron') for c in (on.get('schedule') or []) if isinstance(c, dict)} if isinstance(on, dict) else set()
    for jid, job in jobs.items():
        cond = job.get('if', '') if isinstance(job, dict) else ''
        for want in re.findall(r"github\.event\.schedule\s*==\s*'([^']*)'", str(cond)):
            if want not in crons:
                out.append(f'job {jid} runs only for schedule {want!r}, which is not one of the file\'s cron lines {sorted(crons)}')
    for jid, job in jobs.items():
        if not isinstance(job, dict):
            out.append(f'job {jid} is not a mapping'); continue
        if 'uses' in job:
            continue
        if 'runs-on' not in job:
            out.append(f'job {jid} has no runs-on')
        for i, st in enumerate(job.get('steps') or []):
            if not isinstance(st, dict):
                out.append(f'job {jid} step {i + 1} is not a mapping'); continue
            if 'name' in st and not isinstance(st['name'], str):
                out.append(f'job {jid} step {i + 1}: name is not plain text (quote it)')
            if not ('run' in st or 'uses' in st):
                out.append(f'job {jid} step {i + 1} ({st.get("name", "")[:40]}) has neither run nor uses')
    return out


def main(files):
    files = files or sorted(glob.glob('.github/workflows/*.yml') + glob.glob('.github/workflows/*.yaml'))
    bad = 0
    for f in files:
        p = problems(f)
        bad += bool(p)
        for x in p:
            print(f'{f}: {x}')
    print(f'{len(files)} workflow files, {bad} with problems')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
