import { lesson, ease, BASE, DOWN, symmetric } from '../kit.js?v=0.20.95';
import { sourced } from '../references.js?v=0.20.95';

// Three slow breaths on each side (issue 2691: 2 to 6 breaths, Yoga Basics; at 4 s she came up as the side began to stretch).
const STEP = 4, HOLD = 15, RIGHT = 2 * STEP, BACK = RIGHT + HOLD, OVER = BACK + STEP, LEFT = OVER + STEP, UP = LEFT + HOLD, DOWNWARD = UP + STEP;
export default lesson({
  id: 'side', name: '左右側伸展', english: 'Standing side stretch', duration: DOWNWARD + STEP,
  ...sourced('side'),
  description: '雙臂上舉，依序向兩側輕輕伸展，再回到站姿。',
  holds: [[RIGHT, BACK, 'side-right'], [LEFT, UP, 'side-left']],
  motion(t) {
    const raised = t < STEP ? ease(t / STEP) : t < DOWNWARD ? 1 : 1 - ease((t - DOWNWARD) / STEP);
    // A standing side bend (the person, 2026-12-12: 「研究一下这符合人体工学吗」): the arms stay almost
    // parallel over the head, about 1° out each, and the bend is the trunk's, from the waist, with the arms
    // carried along its line. Before, a wide V (21° out each) swung over a 16° bend: one arm went straight
    // up, the other stuck out, and the trunk looked straight. 29° of lean leaves the trunk about 16° (hips to neck); more pulls the waist mesh past the 6 cm check.
    const bent = (from, to) => t < from - STEP ? 0 : t < from ? ease((t - from + STEP) / STEP) : t < to ? 1 : t < to + STEP ? 1 - ease((t - to) / STEP) : 0;
    const L = .5, lean = L * (bent(RIGHT, BACK) - bent(LEFT, UP));
    const a = DOWN + (Math.PI - .14) * raised;
    return { ...BASE, armAngle: a, lean: lean || 0, ...symmetric(a) };
  },
  cue(t) {
    if (t < STEP) return { label: '雙臂上舉', cue: '先回到直立，再將雙臂慢慢上舉。' };
    if (t < BACK) return { label: '右側伸展', cue: '像照鏡子，吐氣，向你的右側輕輕彎身；骨盆不往旁邊推，雙腳踩穩。' };
    if (t < OVER) return { label: '回到中間', cue: '吸氣，慢慢回正，準備換另一側。' };
    if (t < UP) return { label: '左側伸展', cue: '吐氣，換到你的左側；兩邊的腰都拉長，胸口朝前，自然呼吸。' };
    if (t < DOWNWARD) return { label: '回到中間', cue: '上半身回正，準備放下雙臂。' };
    return { label: '回到站姿', cue: '雙臂慢慢回到身側。' };
  },
  // What the camera checks in a hold (pose-rules.js gives the measured body:
  // points are MediaPipe landmarks; 15/16 are the person's own left/right wrist).
  observe(hold, b) {
    if (!b.handsUp) return b.hint('side-hands', '先觀察雙手是否在頭部上方，再跟隨側伸展。');
    // Anatomical right is inferred from labelled shoulders. Mirroring the
    // preview or the input does not swap the expected anatomical direction.
    const { points, shoulder, hip, torso, ratio } = b, rightSign = Math.sign(points[12].x - points[11].x);
    const degrees = Math.atan2((shoulder.x - hip.x) * ratio * rightSign, torso) * 180 / Math.PI;
    const expected = hold === 'side-right' ? 1 : -1, side = expected === 1 ? '右' : '左';
    if (Math.abs(degrees) > 30) return b.hint('side-range', '畫面中的側傾幅度較大，先回到較小、舒適的幅度。');
    if (degrees * expected >= 6) return b.seen('side-seen', `目前觀察到上半身向你的${side}側傾斜。`);
    return b.hint('side-direction', `像照鏡子一樣跟著教練：向你的${side}側彎（和教練在畫面的同一邊）。`);
  },
  caution: '肩頸傷、高血壓：手放胸前；背有傷先不要做，有疑問先諮詢專業人員；也可以手只舉到肩膀高。',
  muscle: '腹斜肌、腰方肌、側腰伸展',
  breath: '吸氣拉長身體，吐氣往旁邊彎',
  tip: '先站穩，雙臂上舉，手過肩膀時上臂往外轉，掌心轉到朝內，再跟教練輕輕側彎。胸口朝前，不要往前倒，也不要憋氣；回到中間後再換邊。有疼痛就馬上停。',
  guidance: [
    [0, '左右側伸展；高血壓手放胸前。'],
    [STEP, '跟教練側彎，雙腳穩住。'],
    [RIGHT, '腰側拉長，保持自然呼吸。'],
    [RIGHT + 7, '不要憋氣，肩膀放鬆。'],
    [BACK, '慢慢回到中間。'],
    [OVER, '換邊，輕輕側彎。'],
    [LEFT, '胸口朝前，不要憋氣。'],
    [LEFT + 7, '慢慢呼吸，腰側拉長。'],
    [UP, '慢慢回到中間。'],
    [DOWNWARD, '雙手放下，回到站姿。'],
  ],
});
