// __NAME__'s show asks the person what to do next (src/show-kit/play.js says what each part means; the guide:
// src/buildings/README.md 「互動表演」). An act is written like a story's keys, from 0, and starts and ends standing at 0, 0.
import { play, at } from '../show-kit/play.js?v=0.0.0';

const camera = { at: [.8, 1.5, 4.8], look: [0, .6, 0] }; // she is above the choices
export default play({
  id: '__ID__', venue: '__ID__', name: '__NAME__',
  meters: { joy: { name: '開心', start: 4, max: 10, empty: '有點累，先歇一下' } },
  rounds: [
    { ask: '歡迎來到__NAME__，先做什麼？', choices: [
      { text: '打招呼', act: 'hello', gives: { joy: 1 } },
      { text: '找那顆球', act: 'find', cost: { joy: 1 }, sets: 'ball' } ] },
    { ask: '找到球了！要怎麼玩？', when: 'ball', choices: [
      { text: '高高舉起來', act: 'lift', gives: { joy: 3 } },
      { text: '先放著', act: 'hello' } ] },
    { ask: '身體有點緊，動一動？', choices: [
      { text: '做瑜伽', lesson: true, act: 'lift', gives: { joy: 4 }, caption: '身體鬆開了' },
      { text: '跳兩下', act: 'jump', cost: { joy: 1 } } ] },
  ],
  acts: {
    hello: { caption: '大家好！', say: '大家好', camera, keys: [at(0, 'stand'), at(.5, 'wave'), at(1, 'wave2'), at(1.5, 'wave'), at(2, 'wave2'), at(2.8, 'stand')] },
    find: { caption: '在這裡！', say: '找到了', camera, keys: [at(0, 'stand'), at(.7, 'reachDown'), at(1.5, 'reachDown'), at(2.3, 'hold'), at(3, 'stand')] },
    lift: { caption: '好開心', camera, keys: [at(0, 'stand'), at(.7, 'over'), at(1.9, 'cheer'), at(2.6, 'cheer'), at(3.2, 'stand')] },
    jump: { caption: '跳！', camera, keys: [at(0, 'stand'), at(.4, 'crouch'), at(1, 'land', { jump: true }), at(1.4, 'crouch'), at(2, 'land', { jump: true }), at(2.6, 'stand')] },
  },
  endings: [
    { title: '有球的一天', text: '帶著球，笑著回家。', when: ['ball', { joy: 6 }], act: 'lift' },
    { title: '舒服的一天', text: '身體鬆鬆的，真好。', act: 'hello' },
  ],
  // What she uses. second: the clock; now.act, now.at: the act she is doing and where in it she is; now.has('ball'): it has happened.
  props({ THREE, group, hand }) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.14, 24, 16), new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: .4 })); ball.castShadow = true; group.add(ball);
    return { update(second, now) { const held = (now.act === 'find' && now.at > 1.2) || (now.act === 'lift' && now.has('ball')); if (held) ball.position.copy(hand()); else ball.position.set(-.65, .14, .4); } };
  },
  // The music goes round for as long as it takes: a mood only, no sounds at set moments.
  music: { mood: 'bright' },
});
