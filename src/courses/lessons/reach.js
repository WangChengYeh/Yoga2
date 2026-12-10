import { lesson, BASE, symmetric, NO_LOWER, NO_RAISE } from '../kit.js?v=0.12.2';
import { armAngleAt, phaseAt } from '../../motion.js?v=0.12.2';

export default lesson({
  id: 'reach', name: '站姿上舉伸展', english: 'Standing arm stretch', duration: 16,
  description: '雙臂從身側緩緩上舉，停留，再慢慢放下。',
  holds: [[6, 10, 'reach-hold']],
  motion(t) { const a = armAngleAt(t); return { ...BASE, armAngle: a, ...symmetric(a) }; },
  cue: (t) => phaseAt(t),
  tip: '雙腳站穩，手臂慢慢上舉。肩膀放鬆，保持自然呼吸，不必勉強舉到最高。',
  // [time, the spoken cue, what an AI rewrite must say (need), may move (allow) and must not say (ban)]
  guidance: [
    [0, '站姿上舉伸展，雙手慢慢舉高。', { need: /上舉|舉高|抬高|舉起|往上/, allow: ['raise'], ban: NO_LOWER }],
    [6, '肩膀放鬆，保持自然呼吸。', { need: /呼吸/ }],
    [10, '慢慢放下，回到身側。', { need: /放下|放回|收回/, allow: ['lower', 'center'], ban: NO_RAISE }],
  ],
});
