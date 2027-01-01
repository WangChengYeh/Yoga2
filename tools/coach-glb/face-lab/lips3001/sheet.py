"""Lay out matching Three.js renders and measurements at identical scale."""

import csv, json, sys, hashlib, base64
from pathlib import Path
from measure import Glb, surface, measure

root = Path(sys.argv[1])
html = """<!doctype html><meta charset=utf-8><style>
*{box-sizing:border-box}body{width:1500px;margin:0;background:#f0f3f5;color:#173140;font:25px 'PingFang TC',sans-serif;padding:30px}
header{height:84px;display:flex;align-items:center;justify-content:space-between}strong{font-size:40px}
main{display:grid;grid-template-columns:116px 1fr 1fr;gap:10px}
b,aside{background:#203f53;color:white;text-align:center;line-height:56px}
b:last-of-type{background:#007a70}aside{font-size:34px;display:grid;place-items:center}
article{background:white;text-align:center;font-variant-numeric:tabular-nums;line-height:54px}
img{display:block;width:650px;height:325px}footer{line-height:62px;color:#516977}
</style><header><strong>LUNA　/　V6　嘴型近拍</strong>正面同尺度　 ·　 開口寬 × 高　 /　 唇周長　（mm）</header>
<main><b>發音</b><b>修正前　 J3b</b><b>修正後　 J4 ＋ 新控制參數</b>"""
data = []
for version, model, weights, folder in [
    ("J3b", "base.glb", "w.json", "before"),
    ("J4", "test.glb", "weights", "test"),
]:
    assert (
        hashlib.sha256((root / model).read_bytes()).hexdigest()
        == json.loads((root / folder / "glb.json").read_text())["sha256"]
    )
    data.append(
        (
            version,
            surface(Glb(root / model)),
            json.loads((root / weights).read_text())["rows"],
            root / folder,
        )
    )
with (root / "measurements.csv").open("w", encoding="utf-8-sig") as f:
    writer = csv.writer(f, lineterminator="\n")
    writer.writerow(
        "嘴型 版本 周長mm 寬mm 高mm 左嘴角mm 右嘴角mm 中央深度mm 最小間距mm".split()
    )
    for key, name in zip(
        "rest aa oh ou ee accent".split(), ["閉嘴", "啊", "喔", "嗚", "咿", "重音"]
    ):
        html += f"<aside>{name}</aside>"
        for version, a, rows, folder in data:
            vals = measure(a, rows[key])[0]
            writer.writerow([name, version, *vals.round(4)])
            length, width, height = vals[:3]
            img = base64.b64encode((folder / (key + ".png")).read_bytes()).decode()
            html += f'<article><img src="data:image/png;base64,{img}">{width:.2f} × {height:.2f}　 ·　 周長 {length:.2f}</article>'
html += "</main><footer>內唇緣第 10、11 列各取第 10–90 點　 ·　 周長目標 107.10 ± 1.07 mm　 ·　 Three.js 模型實拍</footer>"
(root / "compare.html").write_text(html)
