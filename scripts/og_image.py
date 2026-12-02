#!/usr/bin/env python3
"""Render the 1200x630 Open Graph images with headless Chrome, one per language: scripts/site/og.png (English pages)
and scripts/site/og-zh.png (Chinese pages), so a shared link's card is in the language of the page it points to.

Usage:
  python3 scripts/og_image.py           render og.png, og-zh.png and og.json
  python3 scripts/og_image.py --check   exit 1 if og.json is out of date (no Chrome needed)
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DATA = os.path.join(ROOT, "data", "chains.json")
OUT_DIR = os.path.join(HERE, "site")
OUT_PNG = {"en": os.path.join(OUT_DIR, "og.png"), "zh": os.path.join(OUT_DIR, "og-zh.png")}
OUT_JSON = os.path.join(OUT_DIR, "og.json")
W, H = 1200, 630
CHROME = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
MONTHS = ["January", "February", "March", "April", "May", "June", "July",
          "August", "September", "October", "November", "December"]
# the words on the card, in each language (the site's own wording: scripts/site/app.js)
WORDS = {
    "en": {"brand": "POST-QUANTUM BLOCKCHAINS", "by": "by @balance0014 · github.com/Balance0014/post-quantum-blockchains",
           "h1": "Which blockchains can sign with <em>post-quantum keys</em> today?",
           "cap": "The %d chains in the CoinGecko top %d that need upgrading, by stage 0 to 5",
           "stages": ["Nothing public", "Research", "Formal proposal", "Testnet", "Mainnet opt-in", "Default"],
           "k_lead": "of them offer it on mainnet", "k_all": "post-quantum native chains", "k_date": "data as of"},
    "zh": {"brand": "抗量子区块链进度表", "by": "作者 @balance0014 · github.com/Balance0014/post-quantum-blockchains",
           "h1": "哪些区块链今天已能用<em>抗量子签名</em>？",
           "cap": "CoinGecko 前 %2$d 里需要升级的 %1$d 条，按 0 到 5 档",
           "stages": ["无公开进展", "仅有研究", "已有正式提案", "仅限测试网", "主网可选用", "默认抗量子"],
           "k_lead": "条主网已能用", "k_all": "条原生抗量子链", "k_date": "数据截至"},
}


def load():
    """The card's numbers, read the way the website reads them (scripts/build_site.py), so card and page agree:
    the same "largest chains" cut-off (data/market_cap.json "top") and the same single "data as of" date."""
    import build_site as B
    data, mc, mcap_date, checked, views = B.site_views()
    top = [v for v in views if v['rank'] is not None and v['category'] == 'needs_upgrade']
    return {"chains": len(views), "reviewed": B.data_as_of(views, checked), "top_n": B.TOP_N,
            "native": sum(1 for v in views if v['category'] == 'native'),
            "by_stage": [sum(1 for v in views if v["stage"] == s) for s in range(6)],
            "top_by_stage": [sum(1 for v in top if v["stage"] == s) for s in range(6)]}


def cap(fmt, n, top_n):
    """The caption over the bar: how many chains it counts and the market-cap cut-off (TOP_N in scripts/rank.py)."""
    return fmt.replace("%2$d", str(top_n)).replace("%1$d", str(n)) if "%2$d" in fmt else fmt % (n, top_n)


def pretty(iso, lang="en"):
    if lang == "zh":
        return iso
    y, m, d = (int(x) for x in iso.split("-"))
    return "%d %s %d" % (d, MONTHS[m - 1][:3], y)


# The site's dark-theme stage colours (scripts/site/style.css) and the text colour that reads on each.
STAGE_BG = ["#3d4045", "#535075", "#6b61a9", "#8f84dd", "#b4adf4", "#dcd9fe"]
STAGE_FG = ["#eeecf6", "#eeecf6", "#eeecf6", "#0f0e18", "#0f0e18", "#0f0e18"]


def html(info, lang="en"):
    w = WORDS[lang]
    top = info["top_by_stage"]
    n_top = sum(top)
    usable = top[4] + top[5]
    segs = "".join(
        '<div class="seg" style="flex:%d 1 0;background:%s;color:%s"><i>%d</i><b>%d</b></div>' % (n, STAGE_BG[s], STAGE_FG[s], s, n)
        for s, n in enumerate(top) if n)
    # only stages that have a segment in the bar; native chains (always stage 5) are counted apart, in the figures below
    legend = "".join('<span><i style="background:%s"></i>%d %s</span>' % (STAGE_BG[s], s, label) for s, label in enumerate(w["stages"]) if top[s])
    from build_site import LOGO_SVG  # the site's own mark, so the share image and the site carry the same logo
    glyph = LOGO_SVG
    return """<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@500;600&family=Space+Grotesk:wght@600&display=block">
<style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:%dpx;height:%dpx;overflow:hidden}
body{font-family:Inter,"Helvetica Neue","PingFang SC","Noto Sans SC",sans-serif;color:#eeeef5;background:radial-gradient(900px 500px at 100%% 0%%,#2a2160 0%%,transparent 60%%),#0f0e18;padding:56px 64px;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:14px;font:600 21px/1 "JetBrains Mono",Menlo,"PingFang SC",monospace;letter-spacing:.08em;color:#c3bdff}
.glyph{display:flex}.glyph svg{width:36px;height:36px;display:block}
h1{margin-top:30px;font:600 58px/1.08 "Space Grotesk","Avenir Next","PingFang SC","Noto Sans SC",sans-serif;letter-spacing:-.02em;max-width:1000px}
h1 em{font-style:normal;color:#b0a8fc}
.cap{margin-top:34px;font:500 18px/1 "JetBrains Mono",Menlo,"PingFang SC",monospace;color:#9796a6;letter-spacing:.02em}
.bar{margin-top:14px;display:flex;gap:4px;height:64px}
.seg{border-radius:10px;display:flex;align-items:center;justify-content:center;gap:10px;min-width:70px;font:600 26px/1 "JetBrains Mono",Menlo,monospace}
.seg i{font-style:normal;display:grid;place-items:center;width:28px;height:28px;border-radius:50%%;background:rgba(255,255,255,.16);font-size:15px}
.legend{margin-top:14px;display:flex;gap:26px;font:500 17px/1 Inter,"PingFang SC","Noto Sans SC",sans-serif;color:#bdbccc}
.legend span{display:flex;align-items:center;gap:8px}.legend i{width:14px;height:14px;border-radius:4px}
.kpis{margin-top:auto;display:flex;gap:64px;align-items:flex-end;border-top:2px solid #292934;padding-top:22px}
.k b{display:block;font:600 40px/1 "JetBrains Mono",Menlo,monospace;color:#eeeef5}.k b small{font-size:22px;color:#9796a6}
.k{flex:none;white-space:nowrap}.k span{display:block;margin-top:8px;font:500 17px/1.25 Inter,"PingFang SC","Noto Sans SC",sans-serif;color:#bdbccc}
.k.lead b{color:#b0a8fc}
.zh .cap,.zh .by{font-family:"PingFang SC","Noto Sans SC",Inter,sans-serif;letter-spacing:0}.zh h1{font-size:64px;line-height:1.15;margin-top:52px;max-width:none;white-space:nowrap}.zh .cap{margin-top:64px;font-size:20px}.zh .bar{margin-top:18px}.zh .legend{margin-top:20px;font-size:18px}.head{display:flex;justify-content:space-between;align-items:center}.sign{text-align:right;white-space:nowrap;font:500 15px/1.55 "JetBrains Mono",Menlo,monospace;color:#9796a6}
</style>
<body class="%s">
<div class="head"><div class="brand"><span class="glyph">%s</span>%s</div><div class="sign">balance0014.github.io/post-quantum-blockchains%s<br><span class="by">%s</span></div></div>
<h1>%s</h1>
<div class="cap">%s</div>
<div class="bar">%s</div>
<div class="legend">%s</div>
<div class="kpis"><div class="k lead"><b>%d<small>/%d</small></b><span>%s</span></div>
<div class="k"><b>%d</b><span>%s</span></div><div class="k"><b>%s</b><span>%s</span></div></div>
""" % (W, H, lang, glyph, w["brand"], "/zh" if lang == "zh" else "", w["by"], w["h1"], cap(w["cap"], n_top, info["top_n"]), segs, legend,
       usable, n_top, w["k_lead"], info["native"], w["k_all"], pretty(info["reviewed"], lang), w["k_date"])


def check(info):
    try:
        with open(OUT_JSON, encoding="utf-8") as f:
            old = json.load(f)
    except (OSError, ValueError):
        old = {}
    missing = [os.path.basename(p) for p in OUT_PNG.values() if not os.path.exists(p)]
    if missing or old.get("langs") != sorted(OUT_PNG) or any(old.get(k) != info.get(k) for k in ("chains", "reviewed", "by_stage", "top_by_stage", "native", "top_n")):
        print("og image is out of date (have %s/%s, data says %s/%s). Run: python3 scripts/og_image.py"
              % (old.get("chains"), old.get("reviewed"), info["chains"], info["reviewed"]))
        return 1
    print("og image is current")
    return 0


def shoot(info, lang, png):
    with tempfile.TemporaryDirectory() as tmp:
        src = os.path.join(tmp, "og.html")
        with open(src, "w", encoding="utf-8") as f:
            f.write(html(info, lang))
        subprocess.run([CHROME, "--headless=new", "--user-data-dir=" + os.path.join(tmp, "prof"),
                        "--hide-scrollbars", "--force-device-scale-factor=1",
                        "--virtual-time-budget=8000", "--window-size=%d,%d" % (W, H), "--screenshot=" + png, "file://" + src],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=60)
    for tool, args in (("pngquant", ["--force", "--output", png, "--", png]),
                       ("oxipng", ["-o", "4", "--strip", "safe", png])):
        if shutil.which(tool):
            subprocess.run([tool] + args, check=False)
            break
    with open(png, "rb") as f:
        head = f.read(24)
    w, h = int.from_bytes(head[16:20], "big"), int.from_bytes(head[20:24], "big")
    if (w, h) != (W, H):
        sys.exit("unexpected image size %dx%d" % (w, h))
    print("%s (%d KB)" % (png, os.path.getsize(png) // 1024))


def render(info):
    os.makedirs(OUT_DIR, exist_ok=True)
    for lang, png in OUT_PNG.items():
        shoot(info, lang, png)
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump({"chains": info["chains"], "reviewed": info["reviewed"], "by_stage": info["by_stage"],
                   "top_by_stage": info["top_by_stage"], "native": info["native"], "top_n": info["top_n"], "langs": sorted(OUT_PNG), "width": W, "height": H}, f)
        f.write("\n")


def main():
    info = load()
    if "--check" in sys.argv[1:]:
        sys.exit(check(info))
    render(info)


if __name__ == "__main__":
    main()
