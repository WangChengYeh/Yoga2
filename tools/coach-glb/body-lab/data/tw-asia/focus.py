from boards import picture, data
from read02 import calc
import csv
from pathlib import Path

out = "<meta charset=utf-8><style>body{background:#f2f5f5;font:22px PingFang TC;color:#18374b;margin:15px}header{font-size:31px;font-weight:bold;margin:6px}article{display:flex;gap:7px}section{background:white;text-align:center;width:400px}h3{margin:0;background:#254455;color:white;padding:7px}section:last-child h3{background:#08776c}p{margin:6px 0}svg{display:block;margin:auto}</style><header>LUNA　/　02 號站姿　　大腿至小腿的投影寬度</header><article>"
with open("focus.csv", "w") as f:
    w = csv.writer(f, lineterminator="\n")
    w.writerow(["source", "mid", "thigh70", "thigh90", "knee", "calf30"])
    for name, d in [
        ("台灣小姐　02 號", None),
        ("E3　調整前", "tE3"),
        ("B1　第一輪", "tB1"),
        ("C1　依 02 號調整", "tC1"),
    ]:
        if d:
            c, v = calc(d)
            c = [c[i] for i in [0, 2, 4, 5, 6]]
            v = [v[i] for i in [0, 2, 4, 5, 6]]
            svg = picture(d + "/tw02.png", 1100, 1760, [135, 62, 965, 1720], c)
        else:
            c, _, vals = data["tw02"]
            v = [round(x[2], 1) for x in vals[:5]]
            svg = picture("16-4.jpg", 1200, 735, [564, 5, 898, 730], c)
        w.writerow([d or "TW02", *v])
        out += (
            "<section><h3>"
            + name
            + "</h3>"
            + svg.replace('317" height="702', '398" height="810')
        )
        for n, a, col in zip(
            ["大腿中段", "大腿 70%", "大腿 90%", "膝部", "小腿 30%"],
            v,
            ["#04d6ea", "#ff9f14", "#f84f7f", "#483ccd", "#079e64"],
        ):
            out += f'<p><b style="color:{col}">━</b>　{n}　<b>{a:.1f}</b></p>'
        out += "</section>"
Path("focus.html").write_text(
    out
    + "</article><p>各自大腿中段為 100。三個模型使用相同鏡頭和轉身角度。照片由人工定位，鞋跟、姿勢和透視不同，數值為估算。</p><p>照片　Newtalk 孫家銘攝，2025.05.18　　／　　Luna 肩寬比 1.90　　胸、腰、臀圍 90、61、90 cm</p>"
)
