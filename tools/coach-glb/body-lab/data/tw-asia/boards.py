from measure_tw import rows
from pathlib import Path
import json

data = json.loads(Path("comparison.json").read_text())


def picture(f, w, h, box, cuts):
    x, y, r, b = box
    lines = "".join(
        f'<path d="M{a} {v}H{z}" stroke="{color}" stroke-width="{(b-y)/340}" />'
        for c, color in zip(
            cuts, ["#04d6ea", "#ff9f14", "#f84f7f", "#483ccd", "#079e64"]
        )
        if c
        for a, z, v in [c]
    )
    return f'<svg width="317" height="702" viewBox="{x} {y} {r-x} {b-y}" style="overflow:hidden"><image href="{f}" width="{w}" height="{h}" preserveAspectRatio="none"/>{lines}</svg>'


for dest, keys, title, credit in [
    (
        "taiwan",
        ["tw02", "tw07", "tw08"],
        "台灣小姐  ／  泳裝站姿",
        "Newtalk 孫家銘攝　2025.05.18、2023.09.25　｜　02 號有轉身，07 號雙腿交疊，輪廓判讀誤差較大。",
    ),
    (
        "asia",
        ["tz", "rose", "ji"],
        "亞洲入選者  ／  舞台與時裝站姿",
        "TC Candler 2025 臉孔榜，非身材排名　｜　周子瑜　On the street · CC BY 3.0（裁切、縮放）　｜　Rosé、Jisoo　ELLE / Getty Images",
    ),
]:
    page = """<meta charset=utf-8><style>body{background:#f2f5f5;color:#142f40;font:22px 'PingFang TC',sans-serif;margin:22px}header{font-size:34px;font-weight:bold;margin:0 0 12px}main{display:flex;gap:14px}section{background:white;width:646px;text-align:center}h3{background:#183c4c;color:white;margin:0;padding:9px}article{display:flex;justify-content:space-around;margin:5px}table{font:22px Arial,'PingFang TC';width:100%;text-align:center;line-height:1.42;border-collapse:collapse}tr:nth-child(odd){background:#e8f1f2}td:first-child{text-align:left;padding-left:20px;width:39%}footer{margin:12px 0;font-size:20px}</style>"""
    page += f"<header>LUNA　/　{title}　　　全身投影比較　·　E3</header><main>"
    for key in keys:
        f, label, w, h, box, *_ = rows[key]
        p, g, v = data[key]
        page += f"<section><h3>{label}</h3><article><span>真人</span><span>Luna　近似姿勢</span></article>"
        page += picture(f, w, h, box, p) + picture(
            "rendered/" + key + ".png", 1100, 1760, [175, 55, 925, 1715], g
        )
        page += "<table><tr><td>投影寬度指數</td><td>真人</td><td>Luna</td><td>差值</td></tr>"
        for name, (_, __, a, b, c), color in zip(
            ["大腿 50%", "大腿 70%", "大腿 90%", "膝部", "小腿 30%", "小腿 ÷ 膝 × 100"],
            v,
            ["#04d6ea", "#ff9f14", "#f84f7f", "#483ccd", "#079e64", "#142f40"],
        ):
            page += (
                f'<tr><td><b style="color:{color}">━</b> {name}</td>'
                + "".join(
                    "<td>" + ("—" if val is None else f"{val:.1f}") + "</td>"
                    for val in (a, b, c)
                )
                + "</tr>"
            )
        page += "</table></section>"
    page += (
        "</main><footer>前五列以各自大腿中段為 100。差值為 Luna 減真人，遮擋或缺少基準記為 — 。照片手動取點，投影寬度不能直接換算成腿圍。<br>"
        + credit
        + "</footer>"
    )
    Path(dest + ".html").write_text(page)
