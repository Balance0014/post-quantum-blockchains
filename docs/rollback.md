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
   git fetch origin
   git switch -c revert-<short-name> origin/main   # make the branch first: git will not switch in the middle of a revert
   git revert -m 1 <merge-commit>     # a merge commit needs -m 1; a plain commit does not
   git push origin revert-<short-name>
   ```

3. Merge the pull request, then publish the new commit on `main` by its number (a merge alone does not deploy):

   ```
   gh workflow run pages.yml --ref main -f ref=<the new merge commit>
   ```

   No new tag is needed to go back. Tag the next version when the fix is ready.

   When the tree after the revert is the one that was live before (`git diff --quiet <last good commit on main> HEAD`), its checks have
   already passed, so do not wait for them again.
4. **At once, stop the checks still running for that pull request.** GitHub runs about 20 jobs at a time for this account and the browser
   tests alone take 18, so the deploy job waits behind them. The pull request is merged; their result is no longer needed.

   ```
   gh run list --branch revert-<short-name>       # everything still running for that branch
   gh run cancel <run id>                         # each of them
   ```

5. If `main` is protected and nobody can merge for the moment, start with way A to restore the site, then do this.
6. After the deploy, check the live site (below). The data files and the pages come from the same build, so a revert also returns
   `data/*.json` and the downloads to the older version.

To bring the version back later, revert the revert the same way: `git revert -m 1 <the merge commit of the revert>`.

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

### Way B, run on 2026-12-29 (UTC)

0.7.54 was reverted on `main` ([#229](https://github.com/Balance0014/post-quantum-blockchains/pull/229)), then the revert was reverted
([#230](https://github.com/Balance0014/post-quantum-blockchains/pull/230)). No tag, no force-push. "Live" again means `smoke_live.py` passed with the
expected version. The site served 0.7.53 from about 14:40 to 14:57.

| Step | Back to 0.7.53 (run 52540264763, `be26cda`) | Forward to 0.7.54 (run 52545001626, `cde8ec9`) |
|---|---|---|
| Merged into `main` | 14:21:51 | 14:47:46 |
| Website requested | 14:21:54 | 14:47:49 |
| Checks of the merged pull request cancelled | 14:39:22 (too late to help) | 14:48:11 |
| Build job | 14:21:58 to 14:30:59 (9 min 1 s) | 14:48:11 to 14:55:26 (7 min 15 s) |
| Deploy job waiting for a machine | 14:30:59 to 14:38:56 (**7 min 57 s lost**) | 4 s |
| Deploy job | 14:38:56 to 14:39:42 (46 s) | 14:55:30 to 14:56:45 (1 min 15 s) |
| `smoke_live.py` passes with the expected version | 14:40:21 | 14:56:59 |
| **Merge to passing check** | **18 min 30 s** | **9 min 13 s** |

What it showed:

- Going back, the deploy waited while the checks of the merged pull request held the machines, until one came free. Going forward, those
  checks were cancelled right after the merge: the build started in the same second and the deploy waited 4 seconds (step 4 above).
- The build now takes 7 to 9 minutes; it took under 30 seconds in the drill of 2026-12-02. Way A builds the site again too, so do not
  count on its 74 seconds any more.
- After way B, `main` itself holds the older version, so what the patrol publishes is the older version with the day's data. While `main` was
  reverted, the patrol's own publish command (`gh workflow run pages.yml --ref main -f ref=<head of main> -f patrol=true`, run 52543362499) was
  sent by hand: the site still served 0.7.53 afterwards. The reverted tree was identical to `1cc7de9`, the commit the patrol itself had made and
  published that day. A whole patrol was not run inside the window: it takes about 100 minutes to reach its publish step.
- Not tested: a patrol that starts before the revert and publishes after it. Before going back, look for one with
  `gh run list --workflow patrol.yml -L 3`; if one is running, check the live version again after it ends.
- The day's data stayed: `data/network.json` carried the same reading time before, during and after. Pages that only the newer version has
  (three chain pages here) answered 404 while the older one was live.

If `smoke_live.py` reports `FAIL 0` for every address on a Mac, Python cannot find its root certificates; run it with
`SSL_CERT_FILE=/etc/ssl/cert.pem` in front.
