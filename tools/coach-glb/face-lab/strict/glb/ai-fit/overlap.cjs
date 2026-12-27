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
const a = require("./overlap.json");
txt(1260, 80, "Luna　｜　正面下臉輪廓與 AI 基準的貼合程度", 46);
txt(
  1260,
  147,
  "綠色實線為 GLB　　紅色虛線為 AI 基準　　金色圓圈標出最大偏差處",
  31,
);
for (let [i, key] of ["before", "fit"].entries()) {
  const v = a[key],
    X = (x) => 630 + i * 1260 + 2.52 * x,
    Y = (y) => 287 + 2.52 * (y - 50),
    cx = X(0);
  rect(cx - 596, 200, 1192, 1100, "#ffffff", 28);
  txt(cx, 255, i ? "校正後 GLB" : "校正前 GLB", 36);
  for (let [curve, col, dash, w] of [
    [v.curve, teal, "", 8],
    [a.reference, "#c23856", "15 11", 4],
  ]) {
    let path = "M" + curve.map(([x, y]) => [X(x), Y(y)].join(" ")).join(" L");
    s +=
      '<path d="' +
      path +
      '" fill="' +
      (dash ? "none" : "#e7f2ef") +
      '" stroke="' +
      col +
      '" stroke-width="' +
      w +
      '" stroke-dasharray="' +
      dash +
      '"/>';
  }
  line(X(-200), Y(50), X(200), Y(50), ink, "6 7");
  txt(cx, 475, "下臉面積重疊率", 34);
  txt(cx, 611, v.iou.toFixed(2) + "%", 114, teal);
  txt(cx, 700, "平均邊線距離　" + v.mean.toFixed(2) + " px", 34);
  let [x, y] = v.worst;
  s +=
    '<circle cx="' +
    X(x) +
    '" cy="' +
    Y(y) +
    '" r="22" stroke="#dc8b11" stroke-width="6" fill="none"/>';
  txt(cx, 1170, "最大偏差　" + v.maximum.toFixed(2) + " px", 38, gold);
  txt(cx, 1240, i ? "畫面右側下顎轉折" : "下巴底部", 31);
}
rect(0, 1340, 2520, 170, ink);
txt(
  1260,
  1407,
  "依眼線與臉頰中心對齊，臉寬統一為 400 px。比較眼線下方 50 px 起至下巴的輪廓。",
  32,
  white,
);
txt(
  1260,
  1466,
  "重疊率為交集面積除以聯集面積。輪廓由 21 個定位點連成，未評估五官、膚質或側面深度。",
  28,
  "#c3e9e3",
);
fs.writeFileSync("overlap.svg", s + "</svg>");
