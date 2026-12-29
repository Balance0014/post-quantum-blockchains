#!/usr/bin/env bash
# What the daily patrol runs after it has asked for the site to be published: the same list as a pull request (scripts/checks.py), and
# whether the share pictures' record matches the site. Everything runs; the end names what failed.
cd "$(dirname "$0")/.." || exit 1
rm -rf _site
failed=0
python3 -B scripts/checks.py data site tests --site _site || failed=1
python3 -B scripts/og_published.py --check _site || { echo 'AUDIT FAILED: scripts/og_published.py --check _site'; failed=1; }
rm -rf _site
exit "$failed"
