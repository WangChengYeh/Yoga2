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
const data = [
  ["調整前  GLB", "../front.png", "before"],
  ["校正後  GLB", "front.png", "fit"],
  ["AI 基準照", "../Luna-AI.png", "ref"],
];
function view(key) {
  const a = require("./" + key + ".json"),
    p = a.points,
    K = 440 / (p[5][0] - p[0][0]),
    cx = (p[0][0] + p[5][0]) / 2,
    cy = p.slice(1, 5).reduce((v, t) => v + t[1], 0) / 4;
  const X = (x) => 420 + (x - cx) * K,
    Y = (y) => 675 + (y - cy) * K;
  return {
    X,
    Y,
    K,
    a,
    lines: a.levels.map(Y),
    d: "M" + a.jaw.map(([x, y]) => [X(x), Y(y)].join(" ")).join(" L"),
  };
}
const ref = view("ref");
for (const [j, [title, file, key]] of data.entries()) {
  const { X, Y, K, a, lines, d } = view(key);
  s += '<g transform="translate(' + j * 840 + ' 0)">';
  rect(4, 0, 832, 102, ink);
  txt(420, 65, title, 41, white);
  s +=
    '<svg x="4" y="102" width="832" height="1120"><image x="' +
    (X(0) - 4) +
    '" y="' +
    (Y(0) - 102) +
    '" width="' +
    K * (j == 2 ? 1086 : 900) +
    '" height="' +
    K * (j == 2 ? 1448 : 1200) +
    '" href="data:image/png;base64,' +
    fs.readFileSync(file).toString("base64") +
    '"/></svg>';
  s += '<g class="overlay">';
  if (j < 2)
    s += '<path d="' + d + '" fill="none" stroke="#006960" stroke-width="5"/>';
  s +=
    '<path d="' +
    ref.d +
    '" fill="none" stroke="#ad315a" stroke-width="4" stroke-dasharray="9 6"/>';
  lines.forEach((y, i) => {
    if (j < 2) line(142, y, 675, y, teal);
    line(142, ref.lines[i], 675, ref.lines[i], "#ad315a", "9 6", 3);
    label(84, ref.lines[i], ["髮際", "眉頭", "鼻底", "下巴"][i], 114, ink);
    if (i < 3)
      label(
        737,
        (y + lines[i + 1]) / 2,
        a.thirds[i].toFixed(2) + "%",
        145,
        ink,
      );
  });
  s += "</g>";
  txt(420, 1280, "臉長 ÷ 臉頰寬　" + a.ratio.toFixed(3), 37);
  txt(
    420,
    1331,
    ["下顎平均差距 6.76 px", "下顎平均差距 1.65 px", "比對基準"][j],
    28,
  );
  s += "</g>";
}
rect(0, 1370, 2520, 140, ink);
txt(
  1260,
  1424,
  "綠色實線　GLB 定位　　　紅色虛線　AI 基準　　　兩線越靠近，該處越接近參考照",
  31,
  white,
);
txt(
  1260,
  1476,
  "依眼線高度與臉頰寬對齊。差距以臉寬 400 px 換算，取 21 個臉側至下巴定位點的平均距離。髮際為估值。",
  26,
  "#cfebe4",
);
s += "</svg>";
fs.writeFileSync("compare.svg", s);
fs.writeFileSync(
  "compare.html",
  '<!doctype html><meta charset="utf-8"><title>Luna AI 校正</title><style>body{background:#11373e;color:white;text-align:center;margin:0;font:18px sans-serif}label{display:block;padding:12px}body>svg{width:100%;height:auto}body:has(input:not(:checked)) .overlay{display:none}</style><body><label><input type="checkbox" checked> 顯示 AI 基準與模型輪廓</label>' +
    s +
    "</body>",
);
