// From Yoga 1: 16_warrior_1.flow.json (intermediate). Cues as there, standing only.
import { flowLesson } from '../kit.js?v=0.16.0';

export default flowLesson({
  id: 'y1-warrior-1', name: '戰士一式', english: 'Warrior I',
  description: '雙腳前後站，前膝彎曲，雙手向上延伸。',
  tip: "前膝對齊腳尖方向，後腳腳跟踩穩地面。；避免聳肩與腰椎過度壓迫，核心微收。；前膝不要內夾，後腿膝蓋保持伸直。；重心平均回到雙腳，放鬆肩頸。",
  steps: [
    ["SETUP", 3, "stand", "雙腳前後站穩，前腳朝前、後腳微外開，骨盆朝向前方。", "雙腳前後站穩。"],
    ["MOVEMENT", 4, "warrior-1", "吸氣時雙手向上延伸，吐氣彎曲前膝，進入戰士一式。", "雙手上舉，彎曲前膝。"],
    ["HOLD", 8, "warrior-1", "保持胸口向前提起，後腿持續發力，穩定呼吸。", "胸口提起，穩定呼吸。"],
    ["TRANSITION", 3, "stand", "吸氣伸直前膝，手臂放下，回到中立站姿。", "伸直前膝，手臂放下。"],
  ],
});
