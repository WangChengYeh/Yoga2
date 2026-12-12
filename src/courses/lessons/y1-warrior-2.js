// From Yoga 1: 17_warrior_2.flow.json (intermediate). Cues as there, standing only.
import { flowLesson } from '../kit.js?v=0.16.0';

export default flowLesson({
  id: 'y1-warrior-2', name: '戰士二式', english: 'Warrior II',
  description: '雙腳打開一大步，前膝彎曲，雙手平舉成一直線。',
  tip: "雙腳外側壓穩地板，骨盆不要前後傾斜過大。；前膝保持在腳踝上方，不要超過腳尖。；肩膀遠離耳朵，後腿持續踩穩。；回正時保持核心穩定，避免身體晃動。",
  steps: [
    ["SETUP", 3, "stand", "雙腳打開一大步，前腳朝前、後腳外開，軀幹保持直立。", "雙腳打開一大步。"],
    ["MOVEMENT", 4, "warrior-2", "彎曲前膝至小腿垂直地面，雙手平舉展開成一直線。", "彎曲前膝，雙手平舉。"],
    ["HOLD", 8, "warrior-2", "眼睛看向前手指尖，胸口打開，持續穩定呼吸。", "看向前手，胸口打開。"],
    ["TRANSITION", 3, "stand", "吸氣伸直前膝，雙手放下，回到站姿準備換邊。", "伸直前膝，雙手放下。"],
  ],
});
