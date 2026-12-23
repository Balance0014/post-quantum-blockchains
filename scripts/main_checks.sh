#!/usr/bin/env bash
# The offline checks every pull request runs (.github/workflows/data-checks.yml, job "validate"), in one place, so the
# daily patrol runs exactly the same before it publishes its data to main: what passes here passes on main the next
# day. tests/test_main_checks.py fails when a check is added to the pull-request workflow and not here.
# Before this runs the patrol regenerates what is made from the data (scripts/export.py, the share image); this then
# checks it. Exit status: 0 when every check passes.
#
#   bash scripts/main_checks.sh
set -euo pipefail
cd "$(dirname "$0")/.."
set -x
python3 -B scripts/validate.py
python3 -B tests/test_x_dates.py
python3 -B scripts/golden.py
python3 -B -m py_compile scripts/triage.py scripts/patrol.py scripts/rank.py scripts/check_links.py scripts/og_image.py scripts/indexnow.py scripts/golden.py scripts/pr_drift.py scripts/release_dates.py scripts/source_change.py scripts/new_proposals.py
python3 -B scripts/rank.py --check
rm -rf _site
python3 -B scripts/build_site.py --out _site
# 0.7.30: the day each page's own words last changed (the sitemap's lastmod); the patrol's data may change some pages, so it
# records them before tests/test_page_dates.py checks that every page has its day
if [ -n "${OG_RECORD:-}" ]; then python3 -B scripts/page_dates.py --record _site; fi
python3 -B scripts/validate.py --site _site
python3 -B tests/test_notes_withdrawn.py
# This limit holds the words we write. What the daily patrol adds is data (a new block explorer row, a release), so the patrol
# records the new counts and goes on: on 23 December 2026 two more links on the Ethereum page held back every chain's data
if [ -n "${OG_RECORD:-}" ]; then
  python3 -B scripts/density.py --site _site --all --write-baseline tests/density_baseline.json
else
  python3 -B scripts/density.py --site _site --all --baseline tests/density_baseline.json
fi
python3 -B tests/test_density.py
python3 -B scripts/run_tests.py
python3 -B tests/test_release_dates.py
python3 -B tests/test_timeline_rules.py
python3 -B tests/test_changes_page.py
python3 -B tests/test_attention_merge.py
python3 -B tests/test_seo_head.py
python3 -B scripts/lang_purity.py --site _site
python3 -B scripts/credit_check.py --site _site
python3 -B scripts/attention.py --check
python3 -B scripts/og_image.py --check
python3 -B scripts/archive.py --check
python3 -B scripts/archive.py --release-check _site
# every link-preview card address ever published is drawn or copied by this build (12-10); the daily patrol runs this
# with OG_RECORD=1 to add the build's new card addresses to data/og-published.json first
if [ -n "${OG_RECORD:-}" ]; then python3 -B scripts/og_published.py --record _site; fi
python3 -B scripts/og_published.py --check _site
# the generated files match the data: running scripts/export.py again changes none of them
python3 -B - <<'PY'
import subprocess, sys
from pathlib import Path
sys.path.insert(0, 'scripts')
import export
def read():
    return {p: Path(p).read_bytes() if Path(p).exists() else None for p in export.outputs()}
before = read()
subprocess.run([sys.executable, '-B', 'scripts/export.py'], check=True, stdout=subprocess.DEVNULL)
stale = [p for p, b in read().items() if b != before[p]]
if stale:
    sys.exit('out of date (run scripts/export.py and commit them): ' + ', '.join(stale))
PY
rm -rf _site
