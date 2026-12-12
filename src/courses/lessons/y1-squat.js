// From Yoga 1: 04_squat.flow.json (beginner). Cues as there, standing only.
import { flowLesson } from '../kit.js?v=0.16.0';

export default flowLesson({
  id: 'y1-squat', name: '深蹲', english: 'Squat',
  description: '站穩，慢慢下蹲，停留，再站起來。',
  tip: "站穩，慢慢下蹲，停留，再站起來。",
  steps: [
    ["SETUP", 4, "stand", "站穩，雙腳與肩同寬。", "站穩，雙腳與肩同寬。"],
    ["MOVEMENT", 5, "squat", "慢慢下蹲。", "慢慢下蹲。"],
    ["HOLD", 8, "squat", "維持深蹲。", "維持深蹲。"],
    ["TRANSITION", 4, "stand", "慢慢站起來。", "慢慢站起來。"],
  ],
});
