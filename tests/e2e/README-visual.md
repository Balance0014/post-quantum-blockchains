# Screenshot regression (visual.spec.js)

Full-page pictures of the home page, `/chains/bitcoin/` and `/attention/`, in the dark and light theme, in English and Chinese, at
desktop (1280 x 800) and phone (Pixel 7) size: 3 pages x 2 themes x 4 projects = 24 pictures. A picture passes when at most 1% of
its pixels differ (`maxDiffPixelRatio: 0.01`).

## Why no pictures are in the repository

Fonts and anti-aliasing differ between macOS and Linux, so a picture made on one never matches the other. The normal browser tests run
on Ubuntu in CI, so pictures made on a Mac would fail there, and pictures made on Ubuntu cannot be made locally. Instead of storing
pictures, the comparison makes its own baseline on the same machine, from the code you are comparing against:

1. Build the site from the base commit (for example `main`) and from your branch.
2. Run once against the base build with `--update-snapshots`: this writes the baseline pictures to `tests/e2e/__screenshots__/`
   (ignored by git).
3. Run again against your branch's build: any page that changed by more than 1% fails, and the report shows the old picture, the new
   one and the difference.

The "Visual check" workflow (Actions, run manually) does exactly this on `ubuntu-24.04` and uploads the report.

## By hand

```
# from the repository root, on the branch to test
git worktree add ../pq-base main                          # any commit to compare against
(cd ../pq-base && python3 -B scripts/build_site.py --out /tmp/serve-base/post-quantum-blockchains)
python3 -B scripts/build_site.py --out /tmp/serve-head/post-quantum-blockchains
cd tests/e2e
VISUAL=1 SERVE_DIR=/tmp/serve-base npx playwright test visual.spec.js --update-snapshots --reporter=dot   # baseline
VISUAL=1 SERVE_DIR=/tmp/serve-head npx playwright test visual.spec.js --reporter=dot                      # compare
```

Use the same machine for both runs. An expected change (a redesign) is accepted by running the first command again from the new build.
