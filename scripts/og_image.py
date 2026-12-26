#!/usr/bin/env python3
"""Render the site's own share images with headless Chrome, one per language: scripts/site/og.png (English) and
scripts/site/og-zh.png (Chinese), 1200x630, and on request the GitHub repository's social preview (1280x640). They show
the home page's card: the same words (scripts/site/say.js) and the same drawing code (scripts/site/cards.js) as the link
previews that scripts/og_cards.py draws at deploy time, without Node (the daily patrol runs this).

Usage:
  python3 scripts/og_image.py                  render og.png, og-zh.png and og.json
  python3 scripts/og_image.py --check          exit 1 if og.json is out of date (no Chrome needed)
  python3 scripts/og_image.py --social <file>  render the GitHub social preview, uploaded by hand in the repository settings
"""
import functools
import http.server
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT_DIR = os.path.join(HERE, "site")
OUT_PNG = {"en": os.path.join(OUT_DIR, "og.png"), "zh": os.path.join(OUT_DIR, "og-zh.png")}
OUT_JSON = os.path.join(OUT_DIR, "og.json")
W, H = 1200, 630
CHROME = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")


def load():
    """What the card shows, read the way the website reads it: the largest chains and the ones whose holders can use
    quantum-resistant signatures today (scripts/share.py)."""
    import build_site as B
    import share as S
    views = B.site_views()[4]
    top = S.majors(views)
    return {"top": [v['id'] for v in top], "can": [v['id'] for v in top if v['stage'] >= 4],
            "half": [v['id'] for v in top if S.use_of(v) in ('nowallet', 'notool', 'sdk')],  # live, but no official wallet or tool: the card says so
            "chains": {lang: [dict(S.mini(v, lang), ticker=v.get('ticker')) for v in top] for lang in OUT_PNG}}


PAGE = """<!doctype html><meta charset="utf-8"><style>*{margin:0}html,body{overflow:hidden;background:#0d0c15}canvas{display:block}</style>
<canvas id="c"></canvas><script>const lang = %s, D = %s; window.PQ = D;</script>
<script src="say.js"></script><script src="cards.js"></script>
<script>PQCards.fontWait = 120000; PQCards.SIZES.gh = [1280, 640];
PQCards.draw(%s, document.getElementById("c")).then(() => { if (PQCards.cuts.length) document.body.innerHTML = ""; });</script>
"""


def html(info, lang, size):
    chains = info["chains"][lang]
    data = {"base": "", "public_root": "https://balance0014.github.io/post-quantum-blockchains/",
            "chains": [{"id": c["id"], "name": c["n"], "ticker": c["ticker"], "icon": os.path.exists(os.path.join(OUT_DIR, "icons", c["id"] + ".png"))} for c in chains]}
    can = [{k: v for k, v in c.items() if k != "ticker"} for c in chains if c["id"] in info["can"]]
    job = {"size": size, "path": "", "f": {"t": "home", "maj": 1, "n": len(chains), "can": can, "ids": info["top"]}}
    return PAGE % tuple(json.dumps(x, ensure_ascii=False) for x in (lang, data, job))


def check(info):
    try:
        with open(OUT_JSON, encoding="utf-8") as f:
            old = json.load(f)
    except (OSError, ValueError):
        old = {}
    missing = [os.path.basename(p) for p in OUT_PNG.values() if not os.path.exists(p)]
    # which chains are on the card, not their order: a day's price moves do not call for a new image
    if missing or any(sorted(old.get(k) or []) != sorted(info[k]) for k in ("top", "can", "half")):
        print("og image is out of date (it shows %s, the data says %s). Run: python3 scripts/og_image.py"
              % (", ".join(old.get("can") or ["nothing"]), ", ".join(info["can"]) or "none"))
        return 1
    print("og image is current")
    return 0


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def shoot(info, lang, png, size="og", wh=(W, H)):
    with tempfile.TemporaryDirectory() as tmp:
        site = os.path.join(tmp, "site")
        os.makedirs(os.path.join(site, "assets"))
        shutil.copytree(os.path.join(OUT_DIR, "icons"), os.path.join(site, "assets", "icons"))
        for f in ("say.js", "cards.js"):
            shutil.copy(os.path.join(OUT_DIR, f), site)
        with open(os.path.join(site, "index.html"), "w", encoding="utf-8") as f:
            f.write(html(info, lang, size))
        srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=site))
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        try:
            subprocess.run([CHROME, "--headless=new", "--user-data-dir=" + os.path.join(tmp, "prof"),
                            "--hide-scrollbars", "--force-device-scale-factor=1", "--virtual-time-budget=15000",
                            "--window-size=%d,%d" % wh, "--screenshot=" + os.path.abspath(png), "http://127.0.0.1:%d/" % srv.server_port],
                           check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90)
        finally:
            srv.shutdown()
    for tool, args in (("pngquant", ["--force", "--output", png, "--", png]),
                       ("oxipng", ["-o", "4", "--strip", "safe", png])):
        if shutil.which(tool):
            subprocess.run([tool] + args, check=False)
            break
    with open(png, "rb") as f:
        head = f.read(24)
    w, h = int.from_bytes(head[16:20], "big"), int.from_bytes(head[20:24], "big")
    if (w, h) != wh:
        sys.exit("unexpected image size %dx%d" % (w, h))
    if os.path.getsize(png) < 15000:  # an empty page: the card did not draw, a text did not fit whole, or two texts met (cards.js, meet)
        sys.exit("%s came out empty" % png)
    print("%s (%d KB)" % (png, os.path.getsize(png) // 1024))


def render(info):
    for lang, png in OUT_PNG.items():
        shoot(info, lang, png)
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump({"top": info["top"], "can": info["can"], "half": info["half"], "langs": sorted(OUT_PNG), "width": W, "height": H}, f)
        f.write("\n")


def main():
    info = load()
    if "--check" in sys.argv[1:]:
        sys.exit(check(info))
    if "--social" in sys.argv[1:]:
        return shoot(info, "en", sys.argv[sys.argv.index("--social") + 1], "gh", (1280, 640))
    render(info)


if __name__ == "__main__":
    main()
