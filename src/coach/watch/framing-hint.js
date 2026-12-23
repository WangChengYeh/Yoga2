// 觀察／站位提示 (the person, 2026-12-16, report 695: 「相機哪裡看不清楚？手機要怎麼移？遠一點、右移、左移」;
// 「是手機往右還是身體往右」→「身體往哪邊移」): when the camera does not see the whole body, which part it misses and
// where the person steps (the body moves, the phone stays): back, forward, or to their own left or right hand.
// The one place that says this; pose-rules.js asks it.
//
// The pose model still places a joint it cannot see (it guesses), so where a missing joint lies tells why: past the
// top or bottom edge → step back; past a side edge → step sideways toward the middle; inside the picture → it is too
// dark or something covers it. Left and right are the person's own: told by their shoulders (left shoulder minus
// right shoulder, in the picture), so a mirrored picture or not makes no difference.
const PARTS = [['頭', [0]], ['左手', [13, 15]], ['右手', [14, 16]], ['肩膀', [11, 12]], ['髖部', [23, 24]], ['膝蓋', [25, 26]], ['雙腳', [27, 28, 31, 32]]];
export const EDGE = 0.025;
const placed = p => p && Number.isFinite(p.x) && Number.isFinite(p.y);

/** At the picture's edge: about to be cut off, so not judged. */
export const atEdge = p => p.x < EDGE || p.x > 1 - EDGE || p.y < EDGE || p.y > 1 - EDGE;

/** Which body parts (in words) have a joint among `missing` (landmark indices). */
export function partNames(missing) {
  const set = new Set(missing);
  return PARTS.filter(([, ids]) => ids.some(i => set.has(i))).map(([name]) => name);
}

/** +1 when the person's own left is toward larger x in the picture, −1 when toward smaller x. */
export function leftward(points) {
  for (const [l, r] of [[11, 12], [23, 24]]) if (placed(points[l]) && placed(points[r]) && Math.abs(points[l].x - points[r].x) > 0.01) return Math.sign(points[l].x - points[r].x);
  return 1;   // the front camera's picture, not mirrored: the person's left is on the right of the picture
}

/** Along the mat (or on hands and feet), not standing or kneeling up beside it: head and hips apart across the picture. */
const lying = p => Math.abs(p[0].x - (p[23].x + p[24].x) / 2) > .25 * Math.abs(p[0].y - (p[23].y + p[24].y) / 2);

/**
 * points: the 33 landmarks; required: the joints the check needs; seen(point): whether one counts as seen.
 * side: a floor lesson, filmed from the side: her length lies across the picture, so she moves along the mat, toward her
 * head or her feet (told by the head and the hips), and back is away from the phone.
 * Returns { parts, step, message } — step: 'back' | 'forward' | 'left' | 'right' | 'head' | 'feet' | 'light' | null.
 */
export function framingHint(points, required, seen, side = false) {
  const missing = required.filter(i => !seen(points?.[i])), parts = partNames(missing);
  const out = (step, text) => ({ parts, step, message: text });
  const said = parts.length ? `看不到${parts.join('、')}` : '';
  const where = missing.map(i => points?.[i]).filter(placed);
  const top = where.some(p => p.y < EDGE), bottom = where.some(p => p.y > 1 - EDGE);
  const low = where.some(p => p.x < EDGE), high = where.some(p => p.x > 1 - EDGE);
  if (top || bottom || (low && high)) return out('back', `${said || '身體超出畫面'}：${side ? '離手機遠一點' : '往後退一步'}，讓頭到腳都在畫面裡；暫停動作判斷。`);
  if (low || high) {
    // Out past one side: step toward the middle of the picture, said as the person's own hand.
    const toward = low ? 1 : -1;
    if (side && lying(points)) { const step = toward === (Math.sign(points[0].x - (points[23].x + points[24].x) / 2) || 1) ? 'head' : 'feet'; return out(step, `${said || '身體超出畫面'}：往${step === 'head' ? '頭' : '腳'}的方向移一點；暫停動作判斷。`); }
    const step = toward === leftward(points) ? 'left' : 'right';
    return out(step, `${said || '身體超出畫面'}：往你的${step === 'left' ? '左' : '右'}手邊走一步；暫停動作判斷。`);
  }
  if (missing.length) return out('light', `${said.replace('看不到', '')}看不清楚：開燈或面向光，別讓東西擋住；暫停動作判斷。`);
  return out(null, '');
}

/** Every joint is seen but some are at the edge: which way to step (same rules, the edge joints taken as missing). */
export function edgeHint(points, required, side = false) {
  return framingHint(points, required, p => !(placed(p) && atEdge(p)), side);
}

/**
 * What the words under the camera say about framing (#1505, the person's phone 2026-12-21: 在鏡頭 5 — both shoulders
 * seen — and under it 「看不到…肩膀…」). The number is this frame's; the hint went through the steadying of pose
 * corrections and lagged frames behind. A framing hint (who is not seen, where to step) is this frame's too, never held:
 * `shown` is the steadied observation, `raw` this frame's. Either one about framing → this frame's words.
 */
const FRAMING = new Set(['uncertain', 'cropped', 'small', 'missing', 'multiple']);
export function framingNow(shown, raw) {
  if (!raw || !(FRAMING.has(shown?.code) || FRAMING.has(raw.code))) return shown;
  return { ...shown, code: raw.code, message: raw.message, kind: raw.kind, step: raw.step, parts: raw.parts, status: raw.status ?? shown?.status };
}
