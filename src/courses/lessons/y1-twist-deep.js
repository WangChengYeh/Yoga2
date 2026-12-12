// From Yoga 1: 13_bilateral_twist_advanced.flow.json (advanced). Cues as there, standing only.
import { flowLesson } from '../kit.js?v=0.16.0';

export default flowLesson({
  id: 'y1-twist-deep', name: '進階左右扭轉', english: 'Twist both sides, deeper',
  description: '先向左、再向右扭轉，停留更久，旋轉集中在胸椎。',
  tip: "先向左、再向右扭轉，停留更久，旋轉集中在胸椎。",
  steps: [
    ["SETUP", 3, "stand", "先建立穩定基底，骨盆與脊椎回到正中。", "骨盆與脊椎回正中。"],
    ["MOVEMENT", 4, "twist-left", "吸氣拉長，吐氣向左開始扭轉，動作從核心發動。", "吐氣，向左開始扭轉。"],
    ["HOLD", 12, "twist-left", "維持左側扭轉，吸氣延伸、吐氣加深，保持肩頸放鬆。", "維持左轉，肩頸放鬆。"],
    ["MOVEMENT", 4, "stand", "慢慢回到正中間，讓脊椎中立。", "慢慢回到正中間。"],
    ["MOVEMENT", 4, "twist-right", "再次吸氣拉長，吐氣向右開始扭轉，維持下盤穩定。", "吐氣，向右開始扭轉。"],
    ["HOLD", 12, "twist-right", "維持右側扭轉，呼吸均勻，把旋轉集中在胸椎。", "維持右轉，呼吸均勻。"],
    ["TRANSITION", 3, "stand", "控制速度回正，感受左右兩側都被充分喚醒。", "控制速度回正。"],
  ],
});
