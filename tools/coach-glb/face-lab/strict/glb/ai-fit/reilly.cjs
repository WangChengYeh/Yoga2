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
    K = 528 / (p[5][0] - p[0][0]),
    cx = (p[0][0] + p[5][0]) / 2,
    cy = p.slice(1, 5).reduce((v, t) => v + t[1], 0) / 4;
  const X = (x) => 420 + (x - cx) * K,
    Y = (y) => 562 + (y - cy) * K;
  return {
    X,
    Y,
    K,
    a,
    lines: a.levels.map(Y),
    d: "M" + a.jaw.map(([x, y]) => [X(x), Y(y)].join(" ")).join(" L"),
  };
}
const colors = ["#334b83", "#00635c", "#aa3c25", "#802c69"],
  names = ["前額、眉弓與眼眶", "顴弓與頰部", "鼻樑與口周", "顳側、下顎與下巴"];
for (let [i, [title, file, key]] of data.entries()) {
  const { X, Y, K, lines, d } = view(key),
    p = require("./reilly-points.json")[key].map(([x, y]) => [X(x), Y(y)]);
  let [hair, b, n, ch] = lines,
    eye = 562,
    mid = p[168][0],
    m = (p[13][1] + p[14][1]) / 2,
    C = p[152][0],
    u = (ch - n) / 3;
  s += '<g transform="translate(' + i * 840 + ' 0)">';
  rect(4, 0, 832, 98, ink);
  txt(420, 63, title, 40, white);
  s +=
    '<svg x="4" y="98" width="832" height="1066"><image x="' +
    (X(0) - 4) +
    '" y="' +
    (Y(0) - 98) +
    '" width="' +
    K * (i === 2 ? 1086 : 900) +
    '" height="' +
    K * (i === 2 ? 1448 : 1200) +
    '" href="data:image/png;base64,' +
    fs.readFileSync(file).toString("base64") +
    '"/></svg>';
  function stroke(j, dash, path, w = 3.3) {
    s +=
      '<g class="g' +
      j +
      '"><path d="' +
      path +
      '" fill="none" stroke="' +
      colors[j] +
      '" stroke-width="' +
      w +
      '" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="' +
      dash +
      '"/></g>';
  }
  function arc(j, path) {
    stroke(j, "", path);
  }
  const M = ([x, y]) => x + " " + y;
  const Q = (x, y) => x + " " + y;
  const loop = (j, x, y, r, h) =>
    arc(
      j,
      "M" +
        Q(x, y - h) +
        "a" +
        r +
        " " +
        h +
        " 0 1 1 0 " +
        2 * h +
        "a" +
        r +
        " " +
        h +
        " 0 1 1 0 " +
        -2 * h,
    );
  s += '<g class="g4">';
  line(mid, hair - 45, C, ch + 35, ink, "8 7", 2);
  for (const v of [hair, b, eye, n, m, ch])
    line(95, v, 745, v, ink, "6 8", 1.6);
  s += "</g>";
  stroke(
    0,
    "9 6",
    "M" +
      Q(mid, hair) +
      "a" +
      (eye - hair) / 2 +
      " " +
      (eye - hair) / 2 +
      " 0 1 1 0 " +
      (eye - hair) +
      "a" +
      (eye - hair) / 2 +
      " " +
      (eye - hair) / 2 +
      " 0 1 1 0 " +
      (hair - eye),
    2.4,
  );
  arc(
    0,
    "M" + M(p[70]) + " Q" + Q(mid, b - (b - hair) * 0.56) + " " + M(p[300]),
  );
  arc(
    0,
    "M" + M(p[33]) + " Q" + Q(mid, eye - (eye - b) * 1.34) + " " + M(p[263]),
  );
  const outer = (p[291][0] - p[61][0]) * 0.76;
  loop(2, mid, (eye + ch) / 2, outer, (ch - eye) / 2);
  const top = n - u * 0.43,
    bot = n + 2 * u;
  loop(
    2,
    p[13][0],
    (top + bot) / 2,
    (p[291][0] - p[61][0]) * 0.51,
    (bot - top) / 2,
  );
  loop(3, C, ch - 0.59 * u, (p[377][0] - p[148][0]) * 0.93, 0.59 * u);
  arc(
    2,
    "M" +
      M(p[98]) +
      " Q" +
      Q(mid, n - u * 0.56) +
      " " +
      M(p[327]) +
      " Q" +
      Q(mid, n + u * 0.15) +
      " " +
      M(p[98]),
  );
  for (let [
    sign,
    tem,
    edge,
    brow,
    inner,
    oc,
    ic,
    wing,
    lip,
    angle,
    base,
    cheek,
  ] of [
    [-1, 162, 127, 70, 107, 33, 133, 98, 61, 172, 176, 117],
    [1, 389, 356, 300, 336, 263, 362, 327, 291, 397, 377, 346],
  ]) {
    let z = p[edge][0],
      ex = p[oc][0],
      ix = p[ic][0],
      r = Math.abs(ex - ix) / 2;
    stroke(
      0,
      "5 5",
      "M" +
        Q((ex + ix) / 2, eye - r) +
        "a" +
        r +
        " " +
        r +
        " 0 1 1 0 " +
        2 * r +
        "a" +
        r +
        " " +
        r +
        " 0 1 1 0 " +
        -2 * r,
      2.1,
    );
    arc(0, "M" + M(p[brow]) + " Q" + Q(ix, b - 66) + " " + M(p[ic]));
    arc(
      0,
      "M" +
        M(p[inner]) +
        " Q" +
        Q(ix + sign * 25, hair + 65) +
        " " +
        Q(mid + sign * 190, hair - 18),
    );
    arc(
      2,
      "M" +
        M(p[inner]) +
        " C" +
        Q(mid + sign * 10, eye - 12) +
        " " +
        Q(mid + sign * 17, n - 98) +
        " " +
        Q(mid + sign * 33, n - 28),
    );
    arc(
      2,
      "M" +
        Q(mid + sign * 25, eye) +
        " Q" +
        Q(mid + sign * 37, n - 45) +
        " " +
        M(p[wing]),
    );
    arc(
      1,
      "M" +
        Q(z + sign * 24, b - 11) +
        " Q" +
        Q(z, b + 88) +
        " " +
        Q((ix + ex) / 2, eye + r) +
        " Q" +
        Q(mid + sign * outer, eye + r + 5) +
        " " +
        Q(mid + sign * outer, (eye + ch) / 2),
    );
    arc(
      1,
      "M" + M(p[edge]) + " Q" + Q(z - sign * 30, m - 45) + " " + M(p[lip]),
    );
    arc(
      1,
      "M" +
        M(p[edge]) +
        " C" +
        M(p[cheek]) +
        " " +
        Q(mid + sign * 80, n - 80) +
        " " +
        M(p[wing]) +
        " Q" +
        Q(mid + sign * 46, m - 27) +
        " " +
        M(p[lip]),
    );
    arc(
      3,
      "M" +
        M(p[tem]) +
        " Q" +
        Q(ex + sign * 8, b - 12) +
        " " +
        M(p[oc]) +
        " C" +
        Q(ex - sign * 18, eye + 100) +
        " " +
        Q(p[angle][0], m + 29) +
        " " +
        M(p[base]),
    );
  }
  stroke(3, "", d, 4);
  s += "</g>";
}
rect(0, 1164, 2520, 346, "#f8f6f0");
txt(1260, 1238, "REILLY　｜　正面節奏線", 42);
for (let j = 0; j < 4; j++) {
  let x = 335 + j * 610;
  rect(x - 246, 1295, 66, 9, colors[j], 4);
  txt(x + 20, 1311, names[j], 33, colors[j]);
}
txt(
  1260,
  1400,
  "中央虛線與水平線用於對齊。由眼下沿綠線看向鼻翼、嘴角，再沿紫線比較下顎如何收向下巴。",
  31,
);
txt(
  1260,
  1460,
  "三張以相同臉頰寬度與眼線高度展示。曲線依各圖定位點推繪，僅作繪畫結構參考。",
  27,
  "#506369",
);
s += "</svg>";
fs.writeFileSync("Luna-Reilly.svg", s);
fs.writeFileSync(
  "Luna-Reilly.html",
  '<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Luna｜Reilly 節奏線</title><style>body{background:#11373e;color:white;margin:0;text-align:center;font:17px sans-serif}label{padding:12px;display:inline-block}body>svg{width:100%;height:auto}input{accent-color:#51cfbe}' +
    [0, 1, 2, 3, 4]
      .map(
        (i) => "body:has(#c" + i + ":not(:checked)) .g" + i + "{display:none}",
      )
      .join("") +
    "</style><body>" +
    [...names, "中線與水平線"]
      .map(
        (n, i) =>
          "<label><input type=checkbox checked id=c" + i + ">" + n + "</label>",
      )
      .join("") +
    s +
    "</body></html>",
);
