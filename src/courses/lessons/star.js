import { lesson, rise, BASE, DOWN, symmetric } from '../kit.js?v=0.20.103';
import { sourced } from '../references.js?v=0.20.103';

export default lesson({
  id: 'star', name: '星星式', english: 'Star pose', duration: 20,
  ...sourced('star'),
  description: '雙腳向兩側打開、腳尖斜朝外，雙臂舉到和肩同高、手心朝下，像一顆五角星，停留後收回。',
  holds: [[5, 15, 'star-hold']],
  motion(t) {
    // WorkoutLabs, Five Pointed Star: toes turned diagonally out, arms up to shoulder height, palms down (#1496).
    const amount = rise(t, 5, 15, 20), a = DOWN + (Math.PI / 2 - DOWN) * amount, out = .5 * amount;
    return { ...BASE, armAngle: a, legSpread: .46 * amount, feet: { left: out, right: out }, ...symmetric(a) };
  },
  cue(t) {
    if (t < 5) return { label: '打開成星星', cue: '雙腳向兩側踏開，雙臂舉到和肩同高。' };
    if (t < 15) return { label: '星星停留', cue: '雙腳踩穩，膝蓋不鎖死，肩膀放鬆，手指往外延伸，自然呼吸。' };
    return { label: '慢慢收回', cue: '雙臂放下，雙腳收回併攏站好。' };
  },
  // What the camera checks in a hold (pose-rules.js gives the measured body:
  // points are MediaPipe landmarks; 15/16 are the person's own left/right wrist).
  // Wrists at shoulder height and wide apart, ankles wider than the shoulders.
  observe(hold, { points, shoulder, ratio, width, seen, hint }) {
    const level = (p) => Math.abs(p.y - shoulder.y) * ratio < width * .35;
    const arms = level(points[15]) && level(points[16]) && Math.abs(points[15].x - points[16].x) * ratio > width * 1.5;
    const feet = Math.abs(points[27].x - points[28].x) * ratio > width * 1.1;
    if (!feet) return hint('star-feet', '雙腳可以再向兩側踏開一點，站穩就好。');
    return arms
      ? seen('star-seen', '目前觀察到雙腳打開、雙臂和肩同高。')
      : hint('star-arms', '雙臂舉到和肩同高，手心朝下。');
  },
  muscle: '背部、核心、大腿、胸口開展',
  breath: '吸氣手腳往外延伸，吐氣站穩',
  tip: '雙腳向兩側踏開、腳尖斜朝外，雙臂舉到和肩同高、手心朝下。站不穩時腳可以收小一點。有疼痛就馬上停。',
  guidance: [
    [0, '星星式，雙腳打開，雙手平舉。'],
    [5, '雙腳踩穩，手指往外延伸。'],
    [10, '保持自然呼吸，不要憋氣。'],
    [15, '雙手放下，雙腳收回。'],
  ],
});
