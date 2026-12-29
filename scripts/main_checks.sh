#!/usr/bin/env bash
# The offline pull-request checks. The patrol runs them after requesting deployment and reports every failure.
set -euo pipefail
cd "$(dirname "$0")/.."
failed=0
check() {
  if "$@"; then
    return
  else
    code=$?
    printf 'AUDIT FAILED (%s): %s\n' "$code" "$*"
    failed=1
    if [ "$mode" != --report ]; then exit "$code"; fi
  fi
}
mode="${1-}"
set -x
check python3 -B scripts/validate.py
check python3 -B scripts/golden.py
check python3 -B -m py_compile scripts/triage.py scripts/patrol.py scripts/rank.py scripts/check_links.py scripts/og_image.py scripts/indexnow.py scripts/golden.py scripts/pr_drift.py scripts/release_dates.py scripts/source_change.py scripts/new_proposals.py
check python3 -B scripts/rank.py --check
rm -rf _site
check python3 -B scripts/build_site.py --out _site
check python3 -B scripts/validate.py --site _site
check python3 -B scripts/density.py --site _site --all --baseline tests/density_baseline.json
check python3 -B scripts/run_tests.py
check python3 -B scripts/lang_purity.py --site _site
check python3 -B scripts/credit_check.py --site _site
check python3 -B scripts/attention.py --check
check python3 -B scripts/og_image.py --check
check python3 -B scripts/archive.py --check
check python3 -B scripts/archive.py --release-check _site
check python3 -B scripts/og_published.py --check _site
# the generated files match the data: running scripts/export.py again changes none of them
check python3 -B - <<'PY'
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
exit "$failed"
