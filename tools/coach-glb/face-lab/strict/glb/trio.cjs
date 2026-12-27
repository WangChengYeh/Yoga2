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
  [
    "原始 Luna",
    "../../front.png",
    "original-check",
    [200, 307, 408, 512, 609, 710],
  ],
  ["新版 GLB", "front.png", "front", [210, 307, 404, 499, 593, 689]],
  ["AI 生成照", "Luna-AI.png", "Luna-AI", [247, 373, 491, 613, 732, 853]],
];
for (const [j, [title, file, key, xs]] of data.entries()) {
  const a = require("./" + key + ".json"),
    p = a.points,
    K = 440 / (p[5][0] - p[0][0]),
    cx = (p[0][0] + p[5][0]) / 2,
    cy = p.slice(1, 5).reduce((v, t) => v + t[1], 0) / 4;
  const X = (x) => 420 + (x - cx) * K,
    Y = (y) => 675 + (y - cy) * K,
    L = a.levels.map(Y),
    F = L[0] + 440 * 1.618,
    avg = (xs[2] - xs[1] + xs[4] - xs[3]) / 2;
  s += '<g transform="translate(' + j * W + ' 0)">';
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
  s += '<g class="five">';
  label(420, 166, "五眼　／　平均單眼寬 = 1", 340, purple);
  for (let i = 0; i < 6; i++) {
    let x = X(xs[i]),
      eq = X(xs[0] + (i * (xs[5] - xs[0])) / 5);
    line(x, 247, x, 756, purple, "", 2.3);
    if (i > 0 && i < 5) line(eq, 247, eq, 756, "#ffffff", "6 5", 2.4);
    if (i < 5)
      label(
        (x + X(xs[i + 1])) / 2,
        222,
        ((xs[i + 1] - xs[i]) / avg).toFixed(2),
        85,
        purple,
        26,
      );
  }
  s += '</g><g class="thirds">';
  L.forEach((v, i) => {
    line(104, v, 719, v, teal);
    label(74, v, ["髮際", "眉頭", "鼻底", "下巴"][i], 106, teal);
    if (i < 3)
      label(
        742,
        (v + L[i + 1]) / 2,
        ["上", "中", "下"][i] + " " + a.thirds[i].toFixed(2) + "%",
        170,
        teal,
      );
  });
  s += '</g><g class="ratio">';
  line(142, L[0], 142, L[3], teal, "", 3);
  s +=
    '<path d="M142 ' +
    L[0] +
    "l-8 17h16Z M142 " +
    L[3] +
    'l-8 -17h16Z" fill="' +
    teal +
    '"/><g transform="translate(142 ' +
    (L[0] + L[3]) / 2 +
    ') rotate(-90)">';
  label(0, 0, "臉長", 92, teal);
  s += "</g>";
  for (let q of [200, 640])
    line(q, Y(p[0][1]), q, j ? 1171 : 1093, ink, "6 5", 2);
  line(200, j ? 1168 : 1090, 640, j ? 1168 : 1090, ink);
  label(420, j ? 1168 : 1090, "臉頰寬 = 1", 184);
  line(183, F, 728, F, gold, "12 8", 4);
  label(737, F, "1.618", 114, gold);
  s += "</g>";
  txt(420, 1284, "臉長 ÷ 臉頰寬　" + a.ratio.toFixed(3), 37);
  txt(
    420,
    1333,
    "眼距 " + ((xs[3] - xs[2]) / avg).toFixed(2) + " 個眼寬",
    28,
    purple,
  );
  s += "</g>";
}
rect(0, 1370, 2520, 140, ink);
txt(
  1260,
  1426,
  "綠線  三庭與臉長　　紫線  眼角與耳廓估位　　白虛線  五眼等分　　橘虛線  固定髮際與臉頰寬，長寬比 1.618 的下巴位置",
  31,
  white,
);
txt(
  1260,
  1479,
  "三張以相同臉頰寬度及眼線高度展示，保留原比例。髮際受髮絲遮擋，眼角與耳廓由人工估位。",
  27,
  "#bce3dd",
);
s += "</svg>";
fs.writeFileSync("Luna-trio.svg", s);
fs.writeFileSync(
  "Luna-trio.html",
  '<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Luna 比例對照</title><style>body{margin:0;background:#11373e;color:white;font:18px sans-serif;text-align:center}label{display:inline-block;padding:14px}input{accent-color:#54c5b8}body>svg{max-width:100%;height:auto}body:has(#a:not(:checked)) .thirds,body:has(#b:not(:checked)) .five,body:has(#c:not(:checked)) .ratio{display:none}</style><body><label><input checked type=checkbox id=a>三庭</label><label><input checked type=checkbox id=b>五眼</label><label><input checked type=checkbox id=c>黃金比例</label>' +
    s +
    "</body></html>",
);
