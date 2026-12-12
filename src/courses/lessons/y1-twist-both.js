// From Yoga 1: 07_twist_bilateral.flow.json (beginner). Cues as there, standing only.
import { flowLesson } from '../kit.js?v=0.16.0';

export default flowLesson({
  id: 'y1-twist-both', name: '左右扭轉', english: 'Twist both sides',
  description: '先向右、再向左扭轉，力量來自核心。',
  tip: "先讓身體完全回到正中，確認兩邊肩膀一樣高。；轉動的力量來自核心，不是用肩膀硬拉。；如果背部彎了，先把脊椎拉直，再保持扭轉。；不要快速轉回來，慢慢讓扭轉消退。；讓身體完全放鬆回到中心。；換到左邊，力量同樣來自核心不是肩膀。；保持脊椎直立，不要讓腰往前彎。；慢慢轉回，不要急。",
  steps: [
    ["SETUP", 4, "stand", "站穩，脊椎回到正中，肩膀放鬆，準備開始側邊扭轉。", "站穩，脊椎回正中。"],
    ["MOVEMENT", 5, "twist-right", "吸氣，脊椎往上拉長。吐氣，從肚臍開始往右轉，肩膀跟著帶動。", "吐氣，從肚臍往右轉。"],
    ["HOLD", 8, "twist-right", "維持向右扭轉，每次吸氣脊椎往上長，吐氣再多轉一點點。", "維持右轉，吐氣多一點。"],
    ["TRANSITION", 4, "stand", "慢慢把身體帶回正中間，讓脊椎回到中立位置，放鬆一下。", "慢慢回到正中間。"],
    ["SETUP", 3, "stand", "回到正中間，感受一下兩邊的差異，準備換左邊。", "回正中，準備換左邊。"],
    ["MOVEMENT", 5, "twist-left", "吸氣，脊椎往上拉長。吐氣，從肚臍開始往左轉，肩膀跟著帶動。", "吐氣，從肚臍往左轉。"],
    ["HOLD", 8, "twist-left", "維持向左扭轉，呼吸均勻，感受脊椎的旋轉。", "維持左轉，呼吸均勻。"],
    ["TRANSITION", 4, "stand", "慢慢回到正中。全身放鬆，感受脊椎兩側都得到了伸展。", "慢慢回正，全身放鬆。"],
  ],
});
