#!/usr/bin/env python3
"""Which steps of the daily patrol did not finish today (12-30: the check of the source links hung for over two hours and nothing said so).
Most steps of patrol.yml may fail without stopping the day's data. That keeps the main road open, but a step that failed must be seen:
this writes one line for each into the day's issue, and the patrol's last step turns the run red, which opens the "ops" alert.
Reads STEPS (toJSON(steps) of the run) and the names in patrol.yml. A step that ran to its end and found something is not in the list:
those end with 0, except the source links, which leave their report behind.
    STEPS='{...}' python3 scripts/patrol_unfinished.py "$RUNNER_TEMP" > unfinished.md"""
import json
import os
import re
import sys
from pathlib import Path

FLOW = Path(__file__).resolve().parent.parent / '.github/workflows/patrol.yml'
LEAVES = {'links': 'links.md'}  # exit 1 with this file: it ran to its end and lists broken links
OWN = ('audit',)  # has an issue of its own when it is red


def names(text):
    """id -> name of every step of the job named patrol."""
    job = text.split('\n  patrol:\n')[1].split('\n  pr-status:\n')[0]
    out = {}
    for block in job.split('      - name: ')[1:]:
        m = re.search(r'^        id: (\S+)$', block, re.M)
        if m:
            out[m[1]] = block.split('\n')[0]
    return out


def unfinished(steps, known, temp):
    bad = []
    for k, name in known.items():
        got = (steps.get(k) or {}).get('outcome', 'did not start')
        if got == 'success' or k in OWN or (k in LEAVES and (Path(temp) / LEAVES[k]).exists()):
            continue
        bad.append((name, got))
    return bad


def main():
    bad = unfinished(json.loads(os.environ['STEPS']), names(FLOW.read_text(encoding='utf-8')), sys.argv[1])
    if bad:
        print("## Steps of today's patrol that did not finish\n\nWhat they check was not checked today. Read the run log, fix the cause and run the patrol again.\n")
        print('\n'.join(f'- {n} ({o})' for n, o in bad))


if __name__ == '__main__':
    main()
