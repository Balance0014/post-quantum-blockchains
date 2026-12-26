# How to roll back the live site

The site at <https://balance0014.github.io/post-quantum-blockchains/> is built from this repository and published by GitHub Pages
through GitHub Actions (`.github/workflows/pages.yml`, workflow name **Website**). Since 12-10 a push to `main` does not
deploy: Website runs for a release's version tag (`release.yml` starts it), after the daily patrol publishes its data, or by
hand (**Run workflow**, from `main`, with `ref` set to a tag or commit on `main`). It builds `_site` from that commit and
deploys it; the `github-pages` environment keeps one deployment per run. Nothing else serves the site, so going back means
publishing an older build.

Three ways back, fastest first. Use the first when the problem is the last deploy and the earlier build was good; use the second
when the earlier build is no longer the right one to restore, or the first is not available.

## A. Re-run the last good deployment (fastest, no new commit)

1. Open **Actions → Website** and find the last run that has a green check **before** the bad one.
2. Open that run and choose **Re-run all jobs**. The run builds the commit it was started from (not today's `main`), uploads that
   `_site` and deploys it, so the live site returns to exactly that version.
3. Wait for the **deploy** job to finish (about two to three minutes), then check the live site (see "Check afterwards").
4. Leave `main` as it is for now. A merge no longer deploys, but the next daily patrol publishes the newest `main` with its data
   (scheduled for 01:47 and 03:13 UTC; GitHub often starts it hours later), so revert on `main` (way B) before then.

Notes: a re-run uses the actions and the build script as they were in that run, and its **Re-run** button disappears after
GitHub's retention window for runs (90 days by default). The `concurrency: pages` group makes it queue behind a deploy in progress.

## A2. Publish the previous release by its tag (when its run is gone or not on this list)

**Actions → Website → Run workflow**, branch `main`, `ref` = the last good tag (for example `v0.7.7`); or
`gh workflow run pages.yml --ref main -f ref=v0.7.7`. Website builds that tagged commit with the scripts it had and deploys
it. Then do way B so `main` agrees, and tag the fix as the next release.

## B. Revert the merge commit on `main` (the repository then agrees with the live site)

1. Find the commit that introduced the problem on `main` (`git log --first-parent main`, or the merged pull request page).
2. Create a branch, revert it, and open a pull request:

   ```
   git switch -c revert-<short-name> origin/main
   git revert -m 1 <merge-commit>     # a merge commit needs -m 1; a plain commit does not
   git push origin revert-<short-name>
   ```

3. Merge the pull request, then tag the merge commit as the next version (`git tag v<next> <commit> && git push origin v<next>`):
   the tag starts **Website** and Pages rebuilds from the reverted tree. (A merge alone does not deploy.)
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

Run on 2026-12-02 (UTC), just after 0.7.0 went live: way A back to 0.6.0, then way A again forward to 0.7.0. Nothing was
pushed to `main`. Times are UTC. "Live" means `smoke_live.py` passed with the expected version; the first check after each deploy
already passed, so the ten-minute Pages cache did not delay either step.

| Step | Back to 0.6.0 (run 46878703639, `d2c55f1`) | Forward to 0.7.0 (run 46986532486, `3846588`) |
|---|---|---|
| Decision, last good run already known | 22:39:32 | 22:40:46 |
| Re-run requested (`gh run rerun <run id>`) | 22:39:35 | 22:40:50 |
| Build job | 22:39:41 to 22:40:08 (27 s) | 22:40:55 to 22:41:21 (26 s) |
| Deploy job | 22:40:13 to 22:40:24 (11 s) | 22:41:26 to 22:41:43 (17 s) |
| `smoke_live.py` passes with the expected version | 22:40:46 | 22:42:00 |
| **Whole step, decision to passing check** | **74 s** | **74 s** |

The same commands, for next time:

```
gh run list --workflow pages.yml -L 10                      # find the run of the version to restore
gh run rerun <run id>                                       # same as "Re-run all jobs"
gh run watch <run id> --exit-status
python3 -B scripts/smoke_live.py --version <version>
```

To go forward again, re-run the latest `main` run the same way (or start **Website** with "Run workflow" on `main`).

Way B was not drilled: it needs a revert merged into `main`, and way A covered both directions. Expect it to take the review and
merge time plus about the same one to two minutes of build and deploy.

If `smoke_live.py` reports `FAIL 0` for every address on a Mac, Python cannot find its root certificates; run it with
`SSL_CERT_FILE=/etc/ssl/cert.pem` in front.
