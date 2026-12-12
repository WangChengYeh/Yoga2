// From Yoga 1: 14_power_squat.flow.json (intermediate). Cues as there, standing only.
import { flowLesson } from '../kit.js?v=0.16.0';

export default flowLesson({
  id: 'y1-power-squat', name: '力量深蹲', english: 'Power squat',
  description: '控制下降、停留、推地起身，再下降一次。',
  tip: "控制下降、停留、推地起身，再下降一次。",
  steps: [
    ["SETUP", 3, "stand", "站穩，雙腳略寬於髖，核心收緊，準備輸出力量。", "站穩，核心收緊。"],
    ["MOVEMENT", 4, "squat", "吸氣臀部向後坐，控制下降速度，膝蓋對齊腳尖方向。", "吸氣，臀部向後坐。"],
    ["HOLD", 10, "squat", "維持深蹲位置，穩定呼吸，感受大腿與臀部持續出力。", "維持深蹲，穩定呼吸。"],
    ["MOVEMENT", 4, "stand", "吐氣推地起身，保持軀幹穩定回到高位。", "吐氣，推地起身。"],
    ["TRANSITION", 3, ["squat", "stand"], "第二次下降，維持同樣控制與力量輸出，再慢慢起身。", "第二次下降，再起身。"],
  ],
});
