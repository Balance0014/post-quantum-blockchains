# How to roll back the live site

The site at <https://balance0014.github.io/post-quantum-blockchains/> is built from this repository and published by GitHub Pages
through GitHub Actions (`.github/workflows/pages.yml`, workflow name **Website**). Every push to `main` builds `_site` and
deploys it; the `github-pages` environment keeps one deployment per run. Nothing else serves the site, so going back means
publishing an older build.

Two ways back, fastest first. Use the first when the problem is the last deploy and the earlier build was good; use the second
when the earlier build is no longer the right one to restore, or the first is not available.

## A. Re-run the last good deployment (fastest, no new commit)

1. Open **Actions → Website** and find the last run that has a green check **before** the bad one.
2. Open that run and choose **Re-run all jobs**. The run builds the commit it was started from (not today's `main`), uploads that
   `_site` and deploys it, so the live site returns to exactly that version.
3. Wait for the **deploy** job to finish (about two to three minutes), then check the live site (see "Check afterwards").
4. Leave `main` as it is for now, but do not push anything else to `main` until the cause is fixed: the next push would deploy over
   the restored version. If a push is unavoidable, revert first (way B).

Notes: a re-run uses the actions and the build script as they were in that run, and its **Re-run** button disappears after
GitHub's retention window for runs (90 days by default). The `concurrency: pages` group makes it queue behind a deploy in progress.

## B. Revert the merge commit on `main` (the repository then agrees with the live site)

1. Find the commit that introduced the problem on `main` (`git log --first-parent main`, or the merged pull request page).
2. Create a branch, revert it, and open a pull request:

   ```
   git switch -c revert-<short-name> origin/main
   git revert -m 1 <merge-commit>     # a merge commit needs -m 1; a plain commit does not
   git push origin revert-<short-name>
   ```

3. Merge the pull request. The push to `main` starts **Website** and Pages rebuilds from the reverted tree.
4. If `main` is protected and nobody can merge for the moment, start with way A to restore the site, then do this.
5. After the deploy, check the live site (below). The data files and the pages come from the same build, so a revert also returns
   `data/*.json` and the downloads to the older version.

Do not force-push `main` and do not delete the bad commit: the history is the record of what was live.

## Check afterwards

Run the smoke check from the repository root, with the data version you expect to be live (the `version` in `data/chains.json` of the
commit you restored):

```
python3 -B scripts/smoke_live.py --version 0.6.0
```

It checks that the home page, a chain page (`/chains/bitcoin/`), `/attention/`, `data/chains.json` and the Chinese copies answer 200,
that the pages and `data/chains.json` carry the same data version (a mix means two builds are being served), and that the version is
the expected one. Pages caches files for ten minutes, so if a check still shows the old version, wait and run it again, or add
`?x=1` to an address when looking in a browser.

Then open the home page once in each language, run "Check a coin" with `bitcoin`, and open one chart's citation. The daily live check
(`.github/workflows/live-smoke.yml`) repeats the same in a browser; its next run should be green.

## Drill: how long does it take?

The owner runs this once, on a quiet day, with the earlier good run known in advance. Fill in the times; nothing here is filled in yet.

| Step | Way | Started (hh:mm:ss) | Finished (hh:mm:ss) | Seconds | Notes |
|---|---|---|---|---|---|
| Find the last good run in Actions | A | | | | |
| Click Re-run all jobs | A | | | | |
| Build job finished | A | | | | |
| Deploy job finished | A | | | | |
| `smoke_live.py` passes with the old version | A | | | | |
| Revert commit pushed, pull request opened | B | | | | |
| Pull request merged | B | | | | |
| Website run (build and deploy) finished | B | | | | |
| `smoke_live.py` passes with the old version | B | | | | |
| Whole way A, from decision to a passing check | A | | | | |
| Whole way B, from decision to a passing check | B | | | | |
