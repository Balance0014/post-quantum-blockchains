#!/usr/bin/env python3
"""Does the browser suite notice when a behaviour breaks?  (Run by hand; not part of CI.)

For each entry in MUTATIONS, one behaviour is broken in a copy of the built assets/app.js, the spec that should notice
runs in one browser project, and the result is printed. A breakage that no test fails on is MISSED, which means the
spec needs a stronger check for it. The unbroken copy is run first: a test that already fails there (the local build
has no og/*.png share images) is not counted as noticing anything.

  python3 -B scripts/build_site.py --out /tmp/site/post-quantum-blockchains
  python3 tests/mutation_check.py /tmp/site                (the folder that holds post-quantum-blockchains/)
  python3 tests/mutation_check.py /tmp/site --only theme   (names containing "theme")

Needs node_modules in tests/e2e (link it in, as for any local run). Ports 8311-8319 only. Python 3.9+, standard library.
Exit 0 when every breakage was noticed; 1 when any was missed; 2 when a replacement text was not found.
"""
import argparse, json, os, shutil, subprocess, sys, tempfile, time

HERE = os.path.dirname(os.path.abspath(__file__))
E2E = os.path.join(HERE, "e2e")
APP = os.path.join("post-quantum-blockchains", "assets", "app.js")

# (name, what it breaks, text in app.js, its replacement, times it occurs, spec names that should notice; "-g", "words" narrows them to tests with those words)
MUTATIONS = [
    ("linked", "link scroll fix: a link to #chains? forgets it was clicked, so it looks like Back",
     'else linked = a.hash;', 'else linked = "";', 1, ["answers-on-screen", "back-rule"]),
    ("hover-delay", "hover card opens at once instead of after about 300 ms",
     'hcWant(el, 300)', 'hcWant(el, 0)', 1, ["hover-card"]),
    ("filter-counts", "each filter button's count is one too many",
     'const n = countWith(k, v), on = state[k] === v;', 'const n = countWith(k, v) + 1, on = state[k] === v;', 2, ["table"]),
    ("sort-order", "'oldest first' and 'newest first' swap",
     'else if (s === "since_d") rows.sort((a, b) => und(a) - und(b) || sd(b, a)',
     'else if (s === "since_d") rows.sort((a, b) => und(a) - und(b) || sd(a, b)', 1, ["sort-rules"]),
    ("back", "Back to a plain #chains address keeps the filters",
     '{ Object.assign(state, DEFAULT); expanded = false; }', '{ expanded = false; }', 1, ["back-rule"]),
    ("share-text", "the shared text and its link run together with no space",
     ': `${t} ${u}`;', ': `${t}${u}`;', 1, ["share"]),
    ("language-switch", "the other language's link drops the address's query",
     '+ qs + TIP.pos();', '+ TIP.pos();', 1, ["navigation", "place"]),
    ("copy-button", "a copy that worked says it was refused, and a refused one says it worked",
     '.then(ok, pick)', '.then(pick, ok)', 1, ["copy-refused", "share"]),
    ("search-order", "search lists the worst match first",
     'a.tier - b.tier || a.d - b.d', 'b.tier - a.tier || a.d - b.d', 1, ["search", "find-dialog"]),
    ("theme-toggle", "the theme button goes to the theme already on",
     'const next = isDark() ? "light" : "dark"', 'const next = isDark() ? "dark" : "light"', 1, ["home", "-g", "theme switch"]),
    ("compare-remove", "removing a chain from a comparison removes all the others",
     'const next = ids.filter((x) => x !== b.dataset.rm)', 'const next = ids.filter((x) => x === b.dataset.rm)', 1, ["compare-bar", "compare-example"]),
    ("compare-add", "a comparison stops taking a third chain",
     'ids.length < 4) go([...ids, c.id])', 'ids.length < 3) go([...ids, c.id])', 1, ["compare-bar", "compare-example"]),
    ("date-window", "the chart's shortest window grows by a day",
     'if (b - a < MINW) { b = Math.min(N1d, a + MINW)', 'if (b - a < MINW) { b = Math.min(N1d, a + MINW + 1)', 1, ["attention-window", "attention-dates"]),
]


def run_specs(site, specs, port, project, workers=1):
    """Run the specs; return the set of failing test titles (file + title + project)."""
    out = os.path.join(tempfile.gettempdir(), "mutation-%d.json" % port)
    env = dict(os.environ, SERVE_DIR=site, E2E_PORT=str(port), PLAYWRIGHT_JSON_OUTPUT_NAME=out)
    cmd = ["npx", "playwright", "test"] + specs + ["--project=" + project, "--workers=" + str(workers), "--reporter=json"]
    r = subprocess.run(cmd, cwd=E2E, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, universal_newlines=True)
    if not os.path.exists(out):
        sys.exit("playwright produced no report (exit %s):\n%s" % (r.returncode, r.stderr[-1500:]))
    with open(out) as f:
        rep = json.load(f)
    os.remove(out)
    failed, total = set(), [0]

    def walk(s, file=""):
        file = s.get("file") or file
        for sp in s.get("specs", []):
            for t in sp.get("tests", []):
                total[0] += 1
                if any(x.get("status") not in ("passed", "skipped") for x in t.get("results", [])) and t.get("status") != "skipped":
                    failed.add("%s :: %s" % (sp.get("file") or file, sp["title"]))
        for c in s.get("suites", []):
            walk(c, file)
    for s in rep.get("suites", []):
        walk(s)
    if not total[0]:
        sys.exit("no test ran for %s: a spec name that matches nothing would pass every breakage" % specs)
    return failed


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("site", help="folder that holds the built post-quantum-blockchains/ folder")
    ap.add_argument("--only", help="run only the breakages whose name contains one of these (comma-separated)")
    ap.add_argument("--project", default="en-desktop")
    ap.add_argument("--port", type=int, default=8311)
    ap.add_argument("--workers", type=int, default=1, help="browsers at once (each takes memory; 1 is gentle)")
    a = ap.parse_args()
    if not 8311 <= a.port <= 8319:
        sys.exit("ports 8311-8319 only")
    if not os.path.isdir(os.path.join(E2E, "node_modules")):
        sys.exit("tests/e2e/node_modules is missing: link it in first")
    src = os.path.join(a.site, APP)
    if not os.path.isfile(src):
        sys.exit("not a built site: %s is missing" % src)
    with open(src, encoding="utf-8") as f:
        original = f.read()
    # every replacement text must be there, the stated number of times, before anything runs
    bad = [m[0] for m in MUTATIONS if original.count(m[2]) != m[4]]
    if bad:
        for m in MUTATIONS:
            if m[0] in bad:
                print("TEXT NOT FOUND the expected %d time(s) in app.js (found %d): %s\n    %s" % (m[4], original.count(m[2]), m[0], m[2]))
        sys.exit(2)
    work = tempfile.mkdtemp(prefix="mutation-site-")
    t0 = time.time()
    try:
        site = os.path.join(work, "site")
        shutil.copytree(a.site, site)  # the built site is never touched
        target = os.path.join(site, APP)
        todo = [m for m in MUTATIONS if not a.only or any(o in m[0] for o in a.only.split(","))]
        base = {}
        for specs in sorted({tuple(m[5]) for m in todo}):
            base[specs] = run_specs(site, list(specs), a.port, a.project, a.workers)
        rows = []
        for name, what, old, new, n, specs in todo:
            with open(target, "w", encoding="utf-8") as f:
                f.write(original.replace(old, new))
            failed = run_specs(site, specs, a.port, a.project, a.workers) - base[tuple(specs)]
            rows.append((name, what, specs, sorted(failed)))
            print("%-16s %s" % (name, ("caught by %d test(s), e.g. %s" % (len(failed), sorted(failed)[0].split(" :: ")[0] + " :: " + sorted(failed)[0].split(" :: ")[1][:70])) if failed else "MISSED by " + " ".join(specs)), flush=True)
        with open(target, "w", encoding="utf-8") as f:
            f.write(original)
    finally:
        shutil.rmtree(work, ignore_errors=True)
    missed = [r for r in rows if not r[3]]
    print("\n%d breakages, %d caught, %d missed (%.0f s, project %s)" % (len(rows), len(rows) - len(missed), len(missed), time.time() - t0, a.project))
    for r in missed:
        print("  MISSED: %s -- %s (specs run: %s)" % (r[0], r[1], " ".join(r[2])))
    sys.exit(1 if missed else 0)


if __name__ == "__main__":
    main()
