#!/usr/bin/env bash
# Prepare the deployable snapshot. The same gate runs before the first push and on a newer main.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 -B scripts/patrol_check.py
python3 -B scripts/export.py > /dev/null
if ! python3 -B scripts/og_image.py --check; then
  sudo apt-get install -y -qq fonts-noto-cjk fonts-inter > /dev/null
  CHROME="$(command -v google-chrome || command -v chromium)" python3 -B scripts/og_image.py
fi
site="$(mktemp -d)"
trap 'rm -rf "$site"' EXIT
python3 -B scripts/build_site.py --warn-page-checks --out "$site"
python3 -B scripts/page_dates.py --record "$site"
python3 -B scripts/og_published.py --record "$site"
python3 -B scripts/patrol_check.py
