#include <algorithm>
#include <cmath>
using namespace std;
float r(float a, float b, float x) {
  float t = clamp((x - a) / (b - a), 0.f, 1.f);
  return t * t * (3 - 2 * t);
}
extern "C" void bake(int count, float *v, int *f, unsigned char *tex,
                     unsigned char *src, float *score, unsigned char *orig,
                     int W, unsigned char *side) {
  while (count--) {
    float *a = v + 5 * (*f++), *b = v + 5 * (*f++), *c = v + 5 * (*f++);
    float x = b[0] - a[0], y = b[1] - a[1], p = c[0] - a[0], q = c[1] - a[1],
          D = x * q - p * y;
    if (abs(D) < .0001 || max({a[4], b[4], c[4]}) < -140)
      continue;
    for (int j = max(0, int(min({a[1], b[1], c[1]})) - 5);
         j <= min(W - 1, int(max({a[1], b[1], c[1]})) + 5); j++)
      for (int i = max(0, int(min({a[0], b[0], c[0]})) - 5);
           i <= min(W - 1, int(max({a[0], b[0], c[0]})) + 5); i++) {
        float B = ((i - a[0]) * q - (j - a[1]) * p) / D,
              C = ((j - a[1]) * x - (i - a[0]) * y) / D, A = 1 - B - C;
        float loss = max({0.f, -A * hypotf(p - x, q - y), -B * hypotf(p, q),
                          -C * hypotf(x, y)});
        int s = j * W + i;
        if (loss >= score[s] || loss > 4)
          continue;
        auto t = [&](int k) { return A * a[k] + B * b[k] + C * c[k]; };
        float X = t(2) - 3, Y = t(3) - 1500, Z = t(4), R = abs(X);
        float U = 640 + X * (5.12 + .46 * r(-42, -67, Y) + .12 * r(36, 64, R));
        float V = 610 - Y * 5.52;
        // Restore charcoal fabric at the waist and inseam, keeping the site's
        // palette.
        if (Y < -455 && Y > -820) {
          float H = Y + 1500;
          if (H > 698 && H < 979.5) {
            float band = r(936, 944, H + 7 * r(12, 137, R));
            float seam = r(2, 0, abs(H + 7 * r(12, 137, R) - 940));
            float weave = 0.75 * sin(H * 3 + X * .35) + .6 * cos(X * 2.5 + Z);
            for (int l = 0; l < 3; l++)
              tex[4 * s + l] = (l == 2 ? 72 : 58) + band * 4 - seam * 5 + weave;
          } else if (H >= 979.5 && H < 987 &&
                     orig[4 * s + 1] - orig[4 * s + 2] > 29) {
            for (int l = 0; l < 3; l++)
              tex[4 * s + l] = l == 0 ? 222 : l == 1 ? 179 : 156;
          }
          score[s] = loss;
          continue;
        }
        if (Y < -102)
          continue;
        float alpha = r(23, 53, Z) * r(69, 54, R) * r(110, 83, Y) *
                      r(-104, -85, Y) * r(87, 70, R - Y * .52f);
        alpha *= 1 - r(-57, -64, Y) * r(-80, -71, Y) * r(28, 19, R) *
                         r(81, 75, Z + .015 * R * R);
        float sx = 656 + 4.52 * Z, sy = 604 - 4.33 * Y;
        float sh =
            r(55, 29, Z - .42 * max(Y, 0.f)) * r(-107, -78, Y) * r(39, 61, R);
        sh = max(sh, r(70, 100, Y) * r(5, 50, R));
        sh = max(sh, r(-47, -79, Z) * r(-93, -64, Y));
        sh = max(sh, r(100, 124, Y));
        sh *= r(-111, -84, Y);

        auto sample = [](unsigned char *p, float x, float y, int l) {
          x = clamp(x, 0.f, 1252.f);
          y = clamp(y, 0.f, 1252.f);
          int i = x, j = y;
          float a = x - i, b = y - j;
          auto S = [&](int u, int v) {
            return p[4 * ((j + v) * 1254 + i + u) + l];
          };
          return ((1 - a) * S(0, 0) + a * S(1, 0)) * (1 - b) +
                 ((1 - a) * S(0, 1) + a * S(1, 1)) * b;
        };
        float mask =
            r(34, 55, R) * r(-98, -66, Y) * r(-12, -37, Y) * r(48, 32, Z);
        float sideU = sx + 15 * r(30, 56, Z) * r(43, 0, Y);
        float cov = max(sh, mask);
        float protect = r(-37, -59, Y) * r(45, 30, R);
        alpha *= 1 - protect;
        cov *= 1 - protect;
        cov *= 1 - r(922, 979, sideU) * r(61, 32, Y);
        cov = max(cov, r(72, 103, Y) * r(56, 15, Z));
        // Preserve the original ear and chignon texture. Shift the crown sample
        // towards the centre of the source so background cannot leak into the
        // mesh.
        cov *= 1 - r(438, 501, sx) * r(735, 685, sx) * r(520, 581, sy) *
                       r(883, 802, sy);
        cov *= r(-108, -76, Z);
        float crown = r(62, 120, Y);
        float uSide = sideU * (1 - crown) + (565 + 2.7 * Z + .72 * X) * crown;
        float vSide =
            sy * (1 - crown) + (204 - 1.24 * (Y - 80) + .55 * X) * crown;
        float avoidBg = max(r(38, 73, Y), r(-50, -72, Z));
        cov *= 1 - avoidBg * r(105, 169, sample(side, uSide, vSide, 0));
        cov *= 1 - .74 * r(88, 137, Y);
        for (int l = 0; l < 3; l++) {
          float front = sample(src, U, V, l);
          float base = orig[s * 4 + l] * (1 - alpha) + front * alpha;
          float lip = r(-56, -66, Y) * r(-89, -80, Y) * r(32, 19, R) *
                      r(77, 86, Z) * r(40, 64, orig[s * 4] - orig[s * 4 + 1]);
          base += lip * (l == 0 ? 7 : l == 1 ? -4 : 0);
          float lateral = sample(side, uSide, vSide, l);
          tex[s * 4 + l] = clamp(base * (1 - cov) + lateral * cov, 0.f, 255.f);
        }
        score[s] = loss;
      }
  }
}
