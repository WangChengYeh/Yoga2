import { lesson, BASE, symmetric } from '../kit.js?v=0.20.92';
import { sourced } from '../references.js?v=0.20.92';
import { armAngleAt, phaseAt } from '../../coach/lesson/motion.js?v=0.20.92';

export default lesson({
  id: 'reach', name: '站姿上舉伸展', english: 'Standing arm stretch', duration: 16,
  ...sourced('reach'),
  description: '雙臂從身側緩緩上舉，停留，再慢慢放下。',
  holds: [[6, 10, 'reach-hold']],
  motion(t) { const a = armAngleAt(t); return { ...BASE, armAngle: a, ...symmetric(a) }; },
  cue: (t) => phaseAt(t),
  // What the camera checks in a hold (pose-rules.js gives the measured body:
  // points are MediaPipe landmarks; 15/16 are the person's own left/right wrist).
  observe: (hold, b) => b.handsUp
    ? b.seen('reach-seen', '目前觀察到雙手高於頭部。')
    : b.hint('reach-hands', '雙手還沒出現在頭部上方；請以舒適幅度跟隨教練。'),
  caution: '肩、頸有傷，雙手不要舉過頭；高血壓雙手不要高舉，放胸前。',
  muscle: '三角肌、斜方肌、側腰伸展',
  breath: '吸氣雙手上舉，吐氣慢慢放下',
  tip: '雙腳站穩，手臂慢慢上舉。手舉過肩膀時，上臂往外轉，掌心先朝前、再朝內。肩膀放鬆，保持自然呼吸，不必勉強舉到最高。肩、頸有傷，不要舉過頭；手臂痛或頭暈，就把手放下。有疼痛就馬上停。',
  // [time, the spoken cue, what an AI rewrite must say (need), may move (allow) and must not say (ban)]
  guidance: [
    [0, '站姿上舉伸展，雙手慢慢舉高。'],
    [6, '肩膀放鬆，保持自然呼吸。'],
    [10, '慢慢放下，回到身側。'],
  ],
});
