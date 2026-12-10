import { lesson, rise, BASE, DOWN, symmetric, NO_LOWER, NO_RAISE } from '../kit.js?v=0.12.2';

export default lesson({
  id: 'cactus', name: '仙人掌手臂', english: 'Cactus arms', duration: 18,
  description: '雙臂打開到肩膀高度，手肘彎成直角、前臂朝上，停留後放下。',
  holds: [[5, 13, 'cactus-hold']],
  // Upper arms to shoulder height while the elbows bend; forearms end pointing up.
  motion(t) {
    const amount = rise(t, 5, 13, 18), arm = DOWN + (Math.PI / 2 - DOWN) * amount, forearm = arm + (Math.PI / 2) * amount;
    return { ...BASE, armAngle: arm, ...symmetric(arm, forearm) };
  },
  cue(t) {
    if (t < 5) return { label: '打開手臂', cue: '上臂抬到肩膀高度，手肘彎成直角，前臂朝上。' };
    if (t < 13) return { label: '仙人掌停留', cue: '肩膀放鬆往下，手肘保持在肩膀高度，自然呼吸。' };
    return { label: '慢慢放下', cue: '手肘伸直，雙臂回到身側。' };
  },
  tip: '上臂抬到肩膀高度，手肘彎成直角、前臂朝上，像仙人掌。肩膀放鬆往下，不要聳肩。',
  guidance: [
    [0, '仙人掌手臂，手肘抬到肩膀高。', { need: /手肘|仙人掌|肩膀高/, allow: ['raise', 'open'], ban: NO_LOWER }],
    [5, '手肘彎成直角，前臂朝上。', { need: /手肘|直角|前臂/ }],
    [9, '肩膀放鬆，保持自然呼吸。', { need: /呼吸|聳肩|放鬆/ }],
    [13, '手臂伸直，慢慢放下。', { need: /放下|放回|收回|伸直/, allow: ['lower'], ban: NO_RAISE }],
  ],
});
