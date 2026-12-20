import { lesson, rise, BASE, DOWN, symmetric } from '../kit.js?v=0.19.80';
import { sourced } from '../references.js?v=0.19.80';

export default lesson({
  id: 'star', name: '星星式', english: 'Star pose', duration: 20,
  ...sourced('star'),
  description: '雙腳向兩側打開，雙臂斜上舉成 V 字，像一顆星星，停留後收回。',
  holds: [[5, 15, 'star-hold']],
  motion(t) {
    const amount = rise(t, 5, 15, 20), a = DOWN + (Math.PI * .75 - DOWN) * amount;
    return { ...BASE, armAngle: a, legSpread: .26 * amount, ...symmetric(a) };
  },
  cue(t) {
    if (t < 5) return { label: '打開成星星', cue: '雙腳向兩側踏開，雙臂斜上舉成 V 字。' };
    if (t < 15) return { label: '星星停留', cue: '雙腳踩穩，手指往外延伸，自然呼吸。' };
    return { label: '慢慢收回', cue: '雙臂放下，雙腳收回併攏站好。' };
  },
  // What the camera checks in a hold (pose-rules.js gives the measured body:
  // points are MediaPipe landmarks; 15/16 are the person's own left/right wrist).
  // Wrists above the shoulders and wide apart, ankles wider than the shoulders.
  observe(hold, { points, shoulder, ratio, width, seen, hint }) {
    const arms = points[15].y < shoulder.y && points[16].y < shoulder.y && Math.abs(points[15].x - points[16].x) * ratio > width * 1.5;
    const feet = Math.abs(points[27].x - points[28].x) * ratio > width * 1.1;
    if (!feet) return hint('star-feet', '雙腳可以再向兩側踏開一點，站穩就好。');
    return arms
      ? seen('star-seen', '目前觀察到雙腳打開、雙臂斜上舉。')
      : hint('star-arms', '雙臂可以斜上舉，像 V 字。');
  },
  breath: '吸氣手腳往外延伸，吐氣站穩',
  tip: '雙腳向兩側踏開、踩穩，雙臂斜上舉成 V 字。站不穩時腳可以收小一點。有疼痛就馬上停。',
  guidance: [
    [0, '星星式，雙腳打開，雙手斜上舉。'],
    [5, '雙腳踩穩，手指往外延伸。'],
    [10, '保持自然呼吸，不要憋氣。'],
    [15, '雙手放下，雙腳收回。'],
  ],
});
