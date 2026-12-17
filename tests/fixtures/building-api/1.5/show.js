import { play, at } from '../show-kit/play.js?v=0.17.103';

const camera = { at: [.8, 1.5, 4.8], tall: [.6, 1.7, 5.6], look: [0, .6, 0], push: .6, sway: .3 };
export default play({
  id: 'api-example', venue: 'api-example', name: '介面範例',
  meters: { one: { name: '一', start: 2, min: -3, max: 9, low: { at: 0, text: '一快沒有了' } }, two: { name: '二', start: 3, max: 9 } },
  opening: { act: 'wave', mood: 'sad', tells: '很久以前，Luna 來了。', say: '你好' },
  rounds: [
    { ask: '第一題', choices: [{ text: '先苦', act: 'lift', cost: { two: 2 }, gives: { one: -3 }, sets: ['done', 'work'], tells: '她做了一件事。還沒完。', say: '辛苦了', later: { after: 2, gives: { one: 5 }, sets: 'a', tells: '好事來了。' } }, { text: '做瑜伽', act: 'lift', lesson: true, again: true, gives: { one: 4, two: -1 }, sets: 'yoga', mood: 'sad', tells: '她鋪開墊子。', say: '先動一動', back: { mood: 'joy', tells: '她做完了。', say: '身體熱了' } }] },
    { ask: '第二題', choices: [{ text: '其中一樣', act: 'wave', when: { any: ['done', 'yoga'] }, sets: 'work', clears: 'done' }, { text: '不多', act: 'lift', when: { one: { most: 4 } }, later: [{ after: 1, gives: { two: 1 }, tells: '馬上就來。' }] }, { text: '也好', act: 'wave' }] },
    { ask: '最後一題', choices: [{ text: '左', act: 'wave', gives: { one: -9 } }, { text: '右', act: 'lift', sets: 'work' }] },
  ],
  always: [{ text: '再做瑜伽', act: 'wave', lesson: true, again: true, when: { one: { most: 0 } }, gives: { one: 3 }, sets: 'yoga' }],
  each: [{ when: { one: { least: -1, most: 2 } }, gives: { one: -1 } }, { when: { yoga: 2 }, sets: 'b' }],
  score: { one: 2, two: .5, yoga: 3 },
  rests: [{ act: 'low', when: { one: { most: 1 } } }],
  badges: [{ icon: '⭐', name: '做了兩次', hint: '做兩件事', when: { work: 2 } }, { icon: '🌙', name: '走到一半', hint: '過了兩題', when: ['a', { round: 2 }] }, { icon: '🎈', name: '見底', hint: '一用完了', ending: '提早結束' }],
  acts: {
    low: { camera, keys: [at(0, 'stand'), at(1, 'crouch'), at(2, 'stand')] },
    wave: { caption: '揮手', camera, keys: [at(0, 'stand'), at(.6, 'wave'), at(1.2, 'wave2'), at(2, 'stand')] },
    lift: { caption: '舉起來', camera, keys: [at(0, 'stand'), at(1, 'over'), at(2, 'over'), at(3, 'stand')] },
  },
  endings: [{ title: '提早結束', text: '一用完了', act: 'wave', now: true, when: { one: { most: -3 } } }, { title: '很多分', text: '收集了很多', act: 'lift', when: { score: 12 } }, { title: '其他', text: '下次再來', act: 'wave' }],
  props({ THREE, group, hand }) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.14, 24, 16), new THREE.MeshStandardMaterial({ color: 0xf2c14e })); group.add(ball);
    return { update(second, { act, at: t, has, meter, mood, part }) { ball.visible = act === 'lift' || has('done'); ball.position.copy(hand()).y += t * .01 + meter('one') * .01 + (mood === 'joy' ? part || 0 : 0) * .1; } };
  },
  gaze: 'pose', music: false,
});
