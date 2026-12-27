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
const C = data.map(([title, file, key]) => {
  const { points: p, jaw } = require("./" + key + ".json"),
    cx = (p[0][0] + p[5][0]) / 2,
    cy = p.slice(1, 5).reduce((t, q) => t + q[1], 0) / 4,
    k = 400 / (p[5][0] - p[0][0]);
  return {
    title,
    file,
    key,
    cx,
    cy,
    k,
    q: jaw.map(([x, y]) => [(x - cx) * k, (y - cy) * k]),
  };
});
const stats = {};
for (let [j, { title, file, key, cx, cy, k, q }] of C.entries()) {
  const K = 1.38,
    X = (x) => 420 + K * x,
    Y = (y) => 507 + K * y,
    R = C[2].q;
  s += '<g transform="translate(' + 840 * j + ' 0)">';
  rect(4, 0, 832, 102, ink);
  txt(420, 65, title, 41, white);
  s +=
    '<svg x="4" y="102" width="832" height="1000"><image x="' +
    (X(-cx * k) - 4) +
    '" y="' +
    (Y(-cy * k) - 102) +
    '" width="' +
    K * k * (j == 2 ? 1086 : 900) +
    '" height="' +
    K * k * (j == 2 ? 1448 : 1200) +
    '" href="data:image/png;base64,' +
    fs.readFileSync(file).toString("base64") +
    '"/></svg>';
  const curve = (a, c, d, w) => {
    s +=
      '<path d="M' +
      a.map(([x, y]) => [X(x), Y(y)].join(" ")).join(" L") +
      '" fill="none" stroke="' +
      c +
      '" stroke-width="' +
      w +
      '" stroke-dasharray="' +
      d +
      '"/>';
  };
  line(420, 235, 420, 1050, ink, "7 6", 2);
  if (j < 2) curve(q, teal, "", 6);
  curve(R, "#bf2453", j < 2 ? "11 7" : "", 4);
  const dist = q.map(([x, y], i) => Math.hypot(x - R[i][0], y - R[i][1])),
    mean = (x) => x.reduce((a, b) => a + b, 0) / x.length;
  const e = [0, 4, 7].map((n, i) =>
    mean(
      dist.filter(
        (v, l) =>
          Math.abs(10 - l) <= 10 - n && Math.abs(10 - l) > [6, 3, -1][i],
      ),
    ),
  );
  const widths = [0, 4, 7].map((n) => (q[20 - n][0] - q[n][0]) / 4);
  for (let [i, n] of [0, 4, 7].entries()) {
    let [u, v] = q[n],
      [x, y] = q[20 - n];
    line(X(u), Y(v), X(x), Y(y), ink, "5 5", 2);
    label(
      i === 0 ? 420 : 134,
      Y(v),
      ["臉頰", "下顎轉折", "近下巴"][i] + "  " + widths[i].toFixed(1) + "%",
      228,
      ink,
      25,
    );
  }
  for (let [x, y] of q)
    s +=
      '<circle cx="' +
      X(x) +
      '" cy="' +
      Y(y) +
      '" r="5" fill="white" stroke="' +
      (j === 2 ? "#bf2453" : teal) +
      '" stroke-width="2"/>';
  txt(
    420,
    1170,
    j < 2 ? "平均偏差 " + mean(dist).toFixed(2) + " px" : "AI 輪廓基準",
    36,
  );
  txt(420, 1234, "臉頰　／　下顎轉折　／　下巴", 28);
  txt(
    420,
    1298,
    j < 2
      ? e.map((v) => v.toFixed(2)).join("　　／　　") + " px"
      : "0　　　／　　　0　　　／　　　0",
    30,
  );
  stats[key] = { widths, mean: mean(dist), regions: e };
  s += "</g>";
}
rect(0, 1360, 2520, 150, ink);
txt(
  1260,
  1420,
  "綠線　模型輪廓　　紅線　AI 輪廓　　白點　21 個臉側與下顎定位點　　橫線　各段寬度占臉頰寬的比例",
  30,
  white,
);
txt(
  1260,
  1476,
  "以眼線與臉頰中點對齊，統一換算成臉頰寬 400 px。偏差為對應點的平均平面距離；區域依定位點分組。",
  25,
  "#cfebe4",
);
fs.writeFileSync("contour.svg", s + "</svg>");
fs.writeFileSync("contour.json", JSON.stringify(stats, null, 2));
require("node:console").log(stats);
