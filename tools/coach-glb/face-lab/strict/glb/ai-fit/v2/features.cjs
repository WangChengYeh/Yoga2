const process = require("node:process");
if (process.argv[2]) process.chdir(process.argv[2]);
const fs = require("fs"),
  a = JSON.parse(fs.readFileSync("features.json", "utf8")),
  ink = "#14353c",
  green = "#005c54",
  red = "#ae1544";
let s =
  '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="2100" height="1910" viewBox="0 0 2100 1910" style="font-family:PingFang TC,sans-serif"><rect width="2100" height="1910" fill="#f7f4ef"/><defs>';
for (let [k, path, w, h] of [
  ["before", "../front.png", 900, 1200],
  ["fit", "front.png", 900, 1200],
  ["ref", "../../Luna-AI.png", 1086, 1448],
]) {
  if (process.argv[2]) {
    path = k + ".png";
    const buf = fs.readFileSync(path);
    w = buf.readUInt32BE(16);
    h = buf.readUInt32BE(20);
  }
  s +=
    '<image id="im' +
    k +
    '" width="' +
    w +
    '" height="' +
    h +
    '" xlink:href="data:image/png;base64,' +
    fs.readFileSync(path).toString("base64") +
    '"/>';
}
s += "</defs>";
function text(x, y, v, n = 32, c = ink) {
  s +=
    '<text text-anchor="middle" x="' +
    x +
    '" y="' +
    y +
    '" font-size="' +
    n +
    '" font-weight="600" fill="' +
    c +
    '">' +
    v +
    "</text>";
}
function rect(x, y, w, h, c) {
  s +=
    '<rect x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" fill="' +
    c +
    '"/>';
}
rect(0, 0, 2100, 160, ink);
text(1050, 65, "Luna　｜　五官輪廓與 AI 基準照的重疊率", 46, "white");
text(
  1050,
  123,
  "綠色實線　GLB 輪廓　　　紅色虛線　AI 基準輪廓　　　百分比　交集面積 ÷ 聯集面積",
  30,
  "#d5ece5",
);
for (let [j, k] of ["before", "fit"].entries()) {
  let x = 540 + 1020 * j,
    b = a[k],
    m = b.metrics;
  text(x, 225, j ? "微調後 GLB" : "微調前 GLB", 40);
  for (let [i, [y, h, z, cy, parts]] of [
    [255, 315, 3.12, -7, ["left", "right"]],
    [690, 540, 3.05, 73, ["nose"]],
    [1330, 340, 3.35, 225, ["lips"]],
  ].entries()) {
    s +=
      '<svg x="' +
      (x - 495) +
      '" y="' +
      y +
      '" width="990" height="' +
      h +
      '">';
    for (let v of [k, "ref"]) {
      let r = a[v],
        X = 495 - z * r.scale * r.center[0],
        Y = h / 2 - z * (cy + r.scale * r.center[1]);
      s +=
        '<use class="' +
        (v === "ref" ? "photo" : "model") +
        '" xlink:href="#im' +
        v +
        '" transform="translate(' +
        X +
        " " +
        Y +
        ") scale(" +
        z * r.scale +
        ')" ' +
        (v === "ref" ? 'visibility="hidden"' : "") +
        "/>";
    }
    for (let v of [k, "ref"])
      for (let part of parts) {
        let pts = a[v].polys[part]
          .map(([u, t]) => [495 + u * z, h / 2 + (t - cy) * z].join(","))
          .join(" ");
        s +=
          '<polygon class="' +
          (v === "ref" ? "red" : "green") +
          '" points="' +
          pts +
          '" stroke-linejoin="round" fill="none" stroke="' +
          (v === "ref" ? red : green) +
          '" stroke-width="' +
          (v === "ref" ? 4 : 5) +
          '" stroke-dasharray="' +
          (v === "ref" ? "12 7" : "none") +
          '"/>';
      }
    s += "</svg>";
    if (i === 0) {
      text(x - 300, 620, "畫面左眼 " + m.left.iou.toFixed(2) + "%", 30);
      text(x + 300, 620, "畫面右眼 " + m.right.iou.toFixed(2) + "%", 30);
      text(x, 664, "雙眼合計 " + m.both_eyes_iou.toFixed(2) + "%", 32, green);
    } else {
      let f = m[parts[0]];
      text(
        x,
        y + h + 59,
        (i === 1 ? "鼻部" : "外唇") +
          "  " +
          f.iou.toFixed(2) +
          "%　　 平均邊界距離 " +
          f.mean.toFixed(2) +
          " px",
        33,
        green,
      );
    }
  }
}
rect(0, 1770, 2100, 140, ink);
text(
  1050,
  1824,
  "依整張臉的眼線高度和臉頰中點對齊，臉寬換算為 400 px。各列放大倍率不同，同一列左右相同。",
  29,
  "white",
);
text(
  1050,
  1876,
  "以眼瞼開口、鼻根至鼻翼與鼻底的定位點範圍、外唇輪廓計算。鼻部為正面估算，無法反映鼻尖突出程度。",
  27,
  "#c9e8df",
);
s += "</svg>";
fs.writeFileSync("Luna-v2-features.svg", s);
fs.writeFileSync(
  "Luna-v2-features.html",
  '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Luna 五官輪廓</title><style>body{margin:0;background:#14353c;color:white;text-align:center;font:17px sans-serif}nav{position:sticky;top:0;background:#14353c;padding:12px}label{display:inline-block;padding:6px 16px}body>svg{width:100%;height:auto}body:has(#m:not(:checked)) .green,body:has(#r:not(:checked)) .red,body:has(#p:checked) .model{display:none}body:has(#p:checked) .photo{visibility:visible}</style><body><nav><label><input type="checkbox" checked id="m">模型輪廓</label><label><input type="checkbox" checked id="r">AI 輪廓</label><label><input type="checkbox" id="p">改用 AI 照片當底圖</label></nav>' +
    s +
    "</body>",
);
