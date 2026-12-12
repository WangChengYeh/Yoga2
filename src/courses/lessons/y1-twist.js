// From Yoga 1: 03_twist_cooldown.flow.json (beginner). Cues as there, standing only.
import { flowLesson } from '../kit.js?v=0.16.0';

export default flowLesson({
  id: 'y1-twist', name: '站姿扭轉', english: 'Standing twist',
  description: '從脊椎帶動，慢慢扭轉再回到中間。',
  tip: "從脊椎帶動，慢慢扭轉再回到中間。",
  steps: [
    ["SETUP", 4, "stand", "站穩，身體回到正中間。", "站穩，回到正中間。"],
    ["MOVEMENT", 5, "twist-right", "慢慢開始扭轉，從脊椎帶動。", "慢慢從脊椎扭轉。"],
    ["HOLD", 8, "twist-right", "維持扭轉，保持呼吸。", "維持扭轉，保持呼吸。"],
    ["TRANSITION", 4, "stand", "慢慢回到中間。", "慢慢回到中間。"],
  ],
});
