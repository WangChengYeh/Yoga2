"""Build a portable visual comparison of the two three.js render sets."""

from pathlib import Path
import sys, json
from report import embed

out = Path(sys.argv[1])
a, b = [json.loads((out / x / "body.json").read_text()) for x in ["original", "after"]]
old, new = [
    json.loads((out / x / "holds.json").read_text()) for x in ["before", "trial"]
]
assert old.keys() == new.keys() and len(old) == 20
for k, p in old.items():
    q = new[k]
    for field in ["yaw", "time", "id", "side", "w", "h", "pixelsPerMetre"]:
        assert p[field] == q[field]
    # The renderer recentres each GLB. Check relative joint locations and
    # projected positions separately so a global translation cannot mask drift.
    shift = [
        x - y
        for x, y in zip(p["joints"]["LeftLeg"]["mm"], q["joints"]["LeftLeg"]["mm"])
    ]
    for joint, t in p["joints"].items():
        assert (
            max(
                abs(x - y - d)
                for x, y, d in zip(t["mm"], q["joints"][joint]["mm"], shift)
            )
            < 1e-4
        )
        assert max(abs(x - y) for x, y in zip(t["px"], q["joints"][joint]["px"])) < 0.01
for name in [
    "腰",
    "臀峰",
    "腹部",
    "左大腿",
    "右大腿",
    "左前臂",
    "右前臂",
    "左上臂",
    "右上臂",
]:
    assert a["cuts"][name] == b["cuts"][name], name

html = """<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Luna V6 • Pageant + Fitness</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f5f4ee;color:#153b3c;font:16px/1.5 system-ui,'PingFang TC';font-variant-numeric:tabular-nums}main{max-width:1400px;padding:32px;margin:auto}header,.row{display:flex;align-items:center;justify-content:space-between;gap:8px}header{font-size:13px;letter-spacing:.14em;border-bottom:1px solid #a8bcb4;padding-bottom:14px}h1{font-size:42px;line-height:1.12;margin:22px 0}h2{margin:18px 0 8px;font-size:24px}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.card{background:#134949;color:#fcfbf5;border-radius:12px;padding:13px 20px}strong{font-size:29px;font-weight:530;display:block}.pair{display:grid;grid-template-columns:1fr 1fr;background:#e3e4e2;border-radius:12px;overflow:hidden}.label{display:flex;justify-content:space-around;background:white;padding:8px;font-size:14px;grid-column:1/3}.label b,b{color:#006d63}.pair img{width:100%;display:block}.standing img{width:130%;margin-left:-15%}.cell{overflow:hidden}.cell+.cell{border-left:1px solid #faf9f6}.note{font-size:15px;color:#426463;margin:16px 0 20px}section{margin-top:26px;padding:20px 0;border-top:1px solid #a6bcb4}.plots{display:grid;grid-template-columns:1fr 1fr;gap:12px}.plots article{background:white;padding:18px;border-radius:12px}svg{width:100%}button{color:#124642;background:#dce8e2;border:none;border-radius:18px;padding:7px 15px;font:inherit;cursor:pointer}button.active{background:#134949;color:white}#poses{display:grid;grid-template-columns:1fr 1fr;gap:12px}small{color:#456b65}#actions{display:flex;flex-wrap:wrap;gap:8px;margin:15px 0}
@media(max-width:830px){main{padding:14px}.grid,.plots,#poses{grid-template-columns:1fr}h1{font-size:30px}.card{display:flex;justify-content:space-between;align-items:center}strong{font-size:23px}}
</style><main><header><b>YOGA2　 /　 BODY LAB</b><span>LUNA V6　·　01</span></header><h1>Pageant + Fitness　身型試作</h1><div class="grid">"""


def value(d, key):
    c = d["cuts"]
    return (
        c[key]["girth"]
        if key in c
        else (c["左小腿"]["girth"] + c["右小腿"]["girth"]) / 2
    ) / 10


for name, key in [("胸圍", "胸點"), ("小腿圍 · 左右平均", "小腿"), ("腰圍", "腰")]:
    html += f'<div class="card">{name}<strong>{value(a, key):.1f} → {value(b, key):.1f} cm</strong></div>'
html += '</div><div class="grid standing">'


def pair(name):
    return (
        '<div class="pair"><div class="label"><span>原版 V6</span><b>試作 V1</b></div>'
        + "".join(
            f'<div class="cell"><img src="{embed(out / x / (name + ".png"))}"></div>'
            for x in ["before", "trial"]
        )
        + "</div>"
    )


for name, title in [("front", "正面"), ("side", "側面"), ("back", "背面")]:
    html += f"<div><h2>{title}</h2>{pair(name)}</div>"
html += '</div><p class="note">同一正交鏡頭與站姿。胸前峰點向內收 7 mm，膝踝位置保持不變。臀圍 93.6 cm，腰臀比 0.681，兩版相同。</p><div class="row"><h2>橫截面比較</h2><span style="color:#b75d2f">┄ 原版　 <b>━ 試作</b></span></div><div class="plots">'
for name, span, offset in [("胸點", 380, 20), ("左小腿", 220, -22)]:
    html += f'<article><b>{name}</b>　<small>上方為前側 · 每格 {span / 10:.0f} mm</small><svg viewBox="0 0 500 340">'
    for i in range(11):
        html += (
            f'<path stroke="#e5ece8" d="M{i * 50} 0v340 M0 {170 + (i - 5) * 50}h500"/>'
        )
    for data, color, dash in [(a, "#b75d2f", "7 4"), (b, "#006d63", "none")]:
        path = " L".join(
            f"{250 + x * 500 / span:.2f} {170 - (z - offset) * 500 / span:.2f}"
            for x, z in data["cuts"][name]["curve"]
        )
        html += f'<path d="M{path}Z" fill="none" stroke="{color}" stroke-dasharray="{dash}" stroke-width="2.5"/>'
    html += "</svg></article>"
html += '</div><section><h2>動作檢查</h2><small>左欄原版，右欄試作。每次切換顯示兩側定格與膝部近景。</small><div id="actions"></div><div id="poses"></div></section>'
for name, title in [
    ("squat", "深蹲"),
    ("warrior", "戰士二式"),
    ("lunge", "弓步"),
    ("tree", "樹式"),
    ("fold", "前彎"),
]:
    html += (
        f'<template data-name="{title}">'
        + "".join(
            pair(name + "-" + side + s)
            for side in ["left", "right"]
            for s in ["", "-knee"]
        )
        + "</template>"
    )
html += """
<script>
const nav=document.querySelector('#actions'),screenPane=document.querySelector('#poses');
for(const el of document.querySelectorAll('template')){
 const button=document.createElement('button');nav.append(button);button.textContent=el.dataset.name;
 button.onclick=()=>{for(const btn of nav.children)btn.classList.toggle('active',btn===button);screenPane.replaceChildren(el.content.cloneNode(true))};
}
nav.firstChild.click();
</script></main></html>"""
(out / "compare.html").write_text(html)
