"""Lay out two sets of GLB renders with the same scale and crop."""

from pathlib import Path
from tempfile import TemporaryDirectory
import sys, os, subprocess

root = Path(sys.argv[1]).resolve()
chrome = os.getenv(
    "CHROMIUM_BIN", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
)
text = """<!doctype html><meta charset=utf-8><style>
body{padding:10px;margin:0;font:22px "PingFang TC",sans-serif;background:#eff2f4}
section{display:grid;gap:6px;grid-template-columns:130px 475px 475px 475px}
b{display:grid;place-items:center;min-height:52px;background:#203f53;color:white}
b:nth-of-type(6){background:#007a70}div{position:relative;overflow:hidden;width:475px;height:470px}
img{position:absolute;width:900px;top:-640px}</style>
<section><b>LUNA</b><b>45°</b><b>正面</b><b>−45°</b>"""
detail = "--detail" in sys.argv
name = "details" if detail else "face"
crops = [
    ("deg45", -280, -640, 900),
    ("front", -210, -640, 900),
    ("deg315", -140, -640, 900),
]
if detail:
    crops = [
        ("deg45", -850, -1350, 1800),
        ("front", -660, -1730, 1800),
        ("near-39", -1740, -2310, 3000),
    ]
    text = (
        text.split("<b>45°")[0]
        + "<b>右眼下方 45°</b><b>下顎正面</b><b>左側臉頰 39°</b>"
    )
for folder, label in [("rest-before", "修正前"), ("rest-new", "修正後")]:
    text += f"<b>{label}</b>"
    for f, x, y, width in crops:
        file = root / folder / (f + ".png")
        if not file.is_file():
            raise FileNotFoundError(file)
        text += f'<div><img style="left:{x}px;top:{y}px;width:{width}px" src="{file.as_uri()}"></div>'
page = root / f"{name}.html"
page.write_text(text + "</section>")
with TemporaryDirectory() as profile:
    subprocess.run(
        [
            chrome,
            "--headless",
            "--no-first-run",
            "--hide-scrollbars",
            "--user-data-dir=" + profile,
            "--window-size=1593,1024",
            "--screenshot=" + str(root / f"{name}.png"),
            page.as_uri(),
        ],
        check=True,
    )
