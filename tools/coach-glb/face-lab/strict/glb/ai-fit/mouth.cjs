const fs = require("fs"),
  W = 840,
  H = 1510,
  teal = "#00625e",
  ink = "#11373e",
  gold = "#b3590e",
  purple = "#703e75",
  white = "#fff";
let s =
  '<svg xmlns="http://www.w3.org/2000/svg" width="2520" height="1510" viewBox="0 0 2520 1510" style="font-family:PingFang TC,sans-serif"><rect width="2520" height="1510" fill="#f8f6f0"/>';
function txt(x, y, z, n = 28, c = ink) {
  s +=
    '<text x="' +
    x +
    '" y="' +
    y +
    '" text-anchor="middle" font-size="' +
    n +
    '" font-weight="600" fill="' +
    c +
    '">' +
    z +
    "</text>";
}
function rect(x, y, w, h, c, r = 0) {
  s +=
    '<rect x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" rx="' +
    r +
    '" fill="' +
    c +
    '"/>';
}
function label(x, y, z, w, c = ink, n = 24) {
  rect(x - w / 2, y - 22, w, 44, c, 10);
  txt(x, y + 8, z, n, white);
}
function line(x, y, X, Y, c, d = "", w = 2.5) {
  s +=
    '<path d="M' +
    x +
    " " +
    y +
    "L" +
    X +
    " " +
    Y +
    '" fill="none" stroke="' +
    c +
    '" stroke-width="' +
    w +
    '" stroke-dasharray="' +
    d +
    '"/>';
}
const a = require("./mouth.json");
for (let [i, k] of ["before", "fit", "ref"].entries()) {
  let b = a[k],
    p = b.landmarks,
    img = ["../front.png", "front.png", "../Luna-AI.png"][i],
    w = i === 2 ? 1086 : 900,
    h = (w * 4) / 3,
    r = 708 / (p[152][1] - p[2][1]),
    cx = (p[61][0] + p[291][0]) / 2,
    X = (j) => 420 + r * (p[j][0] - cx),
    Y = (j) => 361 + r * (p[j][1] - p[2][1]);
  s += '<g transform="translate(' + 840 * i + ' 0)">';
  rect(4, 0, 832, 104, ink);
  txt(420, 65, ["校正前 GLB", "校正後 GLB", "AI 基準照"][i], 39, white);
  s +=
    '<svg x="4" y="104" width="832" height="1040"><image x="' +
    (416 - r * cx) +
    '" y="' +
    (257 - r * p[2][1]) +
    '" width="' +
    w * r +
    '" height="' +
    h * r +
    '" href="data:image/png;base64,' +
    fs.readFileSync(img).toString("base64") +
    '"/></svg>';
  for (let j of [2, 152]) line(60, Y(j), 780, Y(j), teal);
  line(60, 597, 780, 597, "#f4d06f", "10 6", 5);
  for (let j of [61, 291]) line(X(j), 450, X(j), 750, teal);
  for (let j of [0, 13, 14, 17]) line(317, Y(j), 523, Y(j), "#742149", "", 3);
  for (let j of [0, 13, 14, 17, 61, 291])
    s +=
      '<circle cx="' +
      X(j) +
      '" cy="' +
      Y(j) +
      '" r="6" fill="white" stroke="#103c42" stroke-width="2"/>';
  label(100, 361, "鼻底", 125);
  label(100, 1069, "下巴", 125);
  label(420, 804, "嘴寬占臉寬 " + b.width_pct_face.toFixed(1) + "%", 338);
  txt(
    420,
    1215,
    "鼻底至唇縫占下庭 " + b.nose_to_slit_pct_lower.toFixed(1) + "%",
    32,
  );
  txt(420, 1287, "上唇厚 ÷ 下唇厚  " + b.upper_to_lower.toFixed(2), 34);
  s += "</g>";
}
rect(0, 1360, 2520, 150, ink);
txt(
  1260,
  1420,
  "金色虛線　下庭上方三分之一　　綠線　鼻底、下巴與嘴角　　紫線　唇中央厚度",
  30,
  white,
);
txt(
  1260,
  1474,
  "下庭等高顯示。白點為正面影像定位，唇色、光影與表情會影響估值。",
  26,
  "#cfebe4",
);
fs.writeFileSync("mouth.svg", s + "</svg>");
