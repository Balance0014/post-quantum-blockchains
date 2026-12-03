#!/usr/bin/env python3
"""A second build of the website for the browser tests: today's issues plus a patrol issue dated the same day as the
newest issue, as the daily patrol writes it when that day already has a corrections issue (data/changes/<date>-patrol.json).
It is served next to the main build, at /pqb-same-day/, so pages.spec.js can check that /changes/ stays "Latest
milestones" and that both issues open at their own addresses. The real data/changes/ folder is not touched.

  python3 -B tests/e2e/same_day_build.py <serve dir>     (the folder that holds post-quantum-blockchains/)
"""
import json
import shutil
import subprocess
import sys
import tempfile
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def main():
    serve = Path(sys.argv[1]).resolve()
    with tempfile.TemporaryDirectory() as tmp:
        ch = Path(tmp) / 'changes'
        shutil.copytree(ROOT / 'data/changes', ch)
        day = max(json.loads(p.read_text(encoding='utf-8'))['date'] for p in ch.glob('*.json'))
        out = ch / f'{day}-patrol.json'
        if out.exists():
            sys.exit(f'{out.name} already exists in data/changes/; this build adds its own')
        start = (date.fromisoformat(day) - timedelta(days=1)).isoformat()
        issue = {'date': day, 'range': {'from': start, 'to': day}, 'source': 'browser-test fixture', 'items': [
            {'date': day, 'chain': 'bitcoin', 'type': 'code', 'stage': None, 'en': 'Fixture patrol change for the browser test.',
             'zh': '浏览器测试用的巡查变化。', 'url': 'https://github.com/Balance0014/post-quantum-blockchains'}]}
        out.write_text(json.dumps(issue, ensure_ascii=False), encoding='utf-8')
        subprocess.run([sys.executable, '-B', str(ROOT / 'scripts/build_site.py'), '--out', str(serve / 'pqb-same-day'),
                        '--base', '/pqb-same-day/', '--changes', str(ch)], check=True, cwd=ROOT, stdout=subprocess.DEVNULL)


if __name__ == '__main__':
    main()
