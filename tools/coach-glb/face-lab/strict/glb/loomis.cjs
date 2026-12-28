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
  const B = L[1],
    R = (220 * 3) / Math.sqrt(5),
    U = (R * 2) / 3,
    T = [B - U, B, B + U, B + 2 * U],
    blue = "#03656b",
    red = "#a23558",
    orange = "#b0580f";
  function path(d, c, width = 3, dash = "") {
    s +=
      '<path d="' +
      d +
      '" fill="none" stroke="' +
      c +
      '" stroke-width="' +
      width +
      '" stroke-linejoin="round" stroke-dasharray="' +
      dash +
      '"/>';
  }
  function dot(x, y, c, r = 6) {
    s +=
      '<circle cx="' +
      x +
      '" cy="' +
      y +
      '" r="' +
      r +
      '" fill="' +
      c +
      '" stroke="white" stroke-width="2"/>';
  }
  s += '<g class="five">';
  s +=
    '<circle cx="420" cy="' +
    B +
    '" r="' +
    R +
    '" fill="none" stroke="#365367" stroke-width="2.8" stroke-dasharray="10 7"/>';
  path(
    "M200 " + T[0] + " A" + R + " " + R + " 0 0 1 640 " + T[0],
    "#ffdd8a",
    4,
  );
  for (let x of [200, 640]) {
    let k = x < 420 ? 1 : -1;
    s +=
      '<ellipse cx="' +
      x +
      '" cy="' +
      B +
      '" rx="18" ry="' +
      U +
      '" fill="#0c7579" fill-opacity=".12" stroke="#007778" stroke-width="3"/>';
    line(x, B - U, x, B + U, blue);
    if (k === 1) {
      label(72, B - 92, "側切面", 117, blue);
      line(130, B - 92, 184, B - 92, blue);
    }
  }
  label(420, 191, "Loomis 頭球", 198);
  line(420, 213, 420, B - R, "#ffdd8a");
  s += '</g><g class="thirds">';
  line(420, B - R, 420, Math.max(T[3], L[3]) + 24, ink, "9 6");
  for (let i = 0; i < 4; i++) {
    let y = T[i];
    line(143, y, 693, y, blue, "", 3);
    label(81, y, ["髮際", "眉線", "鼻底", "下巴"][i], 111, blue);
    if (i !== 1) {
      line(220, L[i], 675, L[i], red, "7 6", 3);
      dot(420, L[i], red);
    }
    if (i < 3) {
      let u = y + U / 2;
      line(704, y + 3, 704, y + U - 3, blue);
      label(744, u, ["上庭", "中庭", "下庭"][i], 100, ink);
    }
  }
  dot(420, B, blue);
  s += '</g><g class="ratio">';
  path(
    "M200 " +
      B +
      "L200 " +
      T[2] +
      " L244 " +
      (T[2] + 0.46 * U) +
      " L371 " +
      T[3] +
      " H469 L596 " +
      (T[2] + 0.46 * U) +
      " L640 " +
      T[2] +
      "V" +
      B,
    blue,
    4,
  );
  let jaw = require("./jaw.json")[j].map(([x, y]) => [X(x), Y(y)]);
  path("M" + jaw.map((a) => a.join(" ")).join(" L"), red, 3.4, "7 4");
  for (let i of [0, 4, 10, 16, 20]) dot(...jaw[i], red);
  label(420, 1160, "下顎輪廓", 171, red);
  s += "</g></g>";
  let delta = ((L[3] - B) / (2 * U)) * 100 - 100;
  txt(
    420 + j * 840,
    1285,
    "眉線至下巴　" +
      (delta < 0 ? "短 " : "長 ") +
      Math.abs(delta).toFixed(1) +
      "%",
    33,
  );
  txt(420 + j * 840, 1332, "相對同寬頭球的推算位置", 25);
}
rect(0, 1370, 2520, 140, ink);
txt(
  1260,
  1425,
  "藍綠線  Loomis 構圖　　灰虛線  完整頭球　　金弧  切面間的顱頂　　紅點與紅虛線  圖像定位",
  32,
  white,
);
txt(
  1260,
  1479,
  "以眉線為球心高度，臉頰寬近似兩側切面間距。側切面高度為球直徑的 2/3。頭球與下顎折線為繪畫參考，並非骨骼實測。",
  26,
  "#cfebe4",
);
s += "</svg>";
fs.writeFileSync("Luna-Loomis.svg", s);
fs.writeFileSync(
  "Luna-Loomis.html",
  '<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Luna Loomis</title><style>body{margin:0;background:#11373e;color:white;font:18px sans-serif;text-align:center}label{display:inline-block;padding:14px}input{accent-color:#54c5b8}body>svg{max-width:100%;height:auto}body:has(#a:not(:checked)) .thirds,body:has(#b:not(:checked)) .five,body:has(#c:not(:checked)) .ratio{display:none}</style><body><label><input checked type=checkbox id=a>中線與分庭</label><label><input checked type=checkbox id=b>頭球與側切面</label><label><input checked type=checkbox id=c>下顎比較</label>' +
    s +
    "</body></html>",
);
