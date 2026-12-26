import { lesson, ease, BASE, DOWN, symmetric } from '../kit.js?v=0.20.95';
import { sourced } from '../references.js?v=0.20.95';

export default lesson({
  id: 'side', name: '左右側伸展', english: 'Standing side stretch', duration: 32,
  ...sourced('side'),
  description: '雙臂上舉，依序向兩側輕輕伸展，再回到站姿。',
  holds: [[8, 12, 'side-right'], [20, 24, 'side-left']],
  motion(t) {
    const raised = t < 4 ? ease(t / 4) : t < 28 ? 1 : 1 - ease((t - 28) / 4);
    // A standing side bend (the person, 2026-12-12: 「研究一下这符合人体工学吗」): the arms stay almost
    // parallel over the head, about 1° out each, and the bend is the trunk's, from the waist, with the arms
    // carried along its line. Before, a wide V (21° out each) swung over a 16° bend: one arm went straight
    // up, the other stuck out, and the trunk looked straight. 29° of lean leaves the trunk about 16° (hips to neck); more pulls the waist mesh past the 6 cm check.
    const L = .5;
    let lean = 0;
    if (t >= 4 && t < 8) lean = L * ease((t - 4) / 4);
    else if (t < 12 && t >= 8) lean = L;
    else if (t < 16 && t >= 12) lean = L * (1 - ease((t - 12) / 4));
    else if (t < 20 && t >= 16) lean = -L * ease((t - 16) / 4);
    else if (t < 24 && t >= 20) lean = -L;
    else if (t < 28 && t >= 24) lean = -L * (1 - ease((t - 24) / 4));
    const a = DOWN + (Math.PI - .14) * raised;
    return { ...BASE, armAngle: a, lean: lean || 0, ...symmetric(a) };
  },
  cue(t) {
    if (t < 4) return { label: '雙臂上舉', cue: '先回到直立，再將雙臂慢慢上舉。' };
    if (t < 12) return { label: '右側伸展', cue: '像照鏡子，吐氣，向你的右側輕輕彎身；骨盆不往旁邊推，雙腳踩穩。' };
    if (t < 16) return { label: '回到中間', cue: '吸氣，慢慢回正，準備換另一側。' };
    if (t < 24) return { label: '左側伸展', cue: '吐氣，換到你的左側；兩邊的腰都拉長，胸口朝前，自然呼吸。' };
    if (t < 28) return { label: '回到中間', cue: '上半身回正，準備放下雙臂。' };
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
  caution: '肩頸傷、高血壓：手放胸前；背有傷先不要做；肩頸傷也可以手只舉到肩膀高；有疑問先諮詢專業人員。',
  muscle: '腹斜肌、腰方肌、側腰伸展',
  breath: '吸氣拉長身體，吐氣往旁邊彎',
  tip: '先站穩，雙臂上舉，手過肩膀時上臂往外轉，掌心轉到朝內，再跟教練輕輕側彎。胸口朝前，不要往前倒，也不要憋氣；回到中間後再換邊。有疼痛就馬上停。',
  guidance: [
    [0, '左右側伸展；高血壓手放胸前。'],
    [4, '跟教練側彎，雙腳穩住。'],
    [8, '腰側拉長，保持自然呼吸。'],
    [12, '慢慢回到中間。'],
    [16, '換邊，輕輕側彎。'],
    [20, '胸口朝前，不要憋氣。'],
    [24, '慢慢回到中間。'],
    [28, '雙手放下，回到站姿。'],
  ],
});
