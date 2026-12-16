import { play, at } from '../show-kit/play.js?v=0.17.100';
import { POSES } from '../show-kit/poses.js?v=0.17.100';

const camera = { at: [.8, 1.5, 4.8], look: [0, .6, 0] };
export default play({
  id: 'api-example', venue: 'api-example', name: '介面範例',
  poses: { still: { ...POSES.stand } },
  meters: { one: { name: '一', start: 2, max: 9, empty: '歇一下' }, two: { name: '二', start: 3, max: 9 } },
  rounds: [
    { ask: '第一題', choices: [{ text: '付一點', act: 'lift', cost: { two: 2 }, gives: { one: 3 }, sets: 'done' }, { text: '用完它', act: 'wave', cost: { one: 2 }, say: '換一句話', caption: '換一個字幕' }, { text: '做瑜伽', act: 'lift', lesson: true, gives: { one: 4 } }] },
    { ask: '做過才問', when: 'done', choices: [{ text: '好', act: 'wave' }, { text: '夠多才有', act: 'lift', when: { one: 5 }, sets: ['a', 'b'] }, { text: '太貴', act: 'wave', cost: { two: 9 } }] },
    { ask: '沒做過才問', unless: 'done', choices: [{ text: '好', act: 'wave' }, { text: '也好', act: 'lift', gives: { two: 1 } }, { text: '再做瑜伽', act: 'wave', lesson: true, gives: { two: 2 } }] },
    { ask: '最後一題', choices: [{ text: '左', act: 'wave' }, { text: '右', act: 'lift', unless: ['a', 'b'] }] },
  ],
  acts: {
    rest: { camera, keys: [at(0, 'stand'), at(1, 'still'), at(2, 'stand')] },
    wave: { caption: '揮手', say: '你好', camera, keys: [at(0, 'stand'), at(.6, 'wave'), at(1.2, 'wave2'), at(2, 'stand')] },
    lift: { caption: '舉起來', camera: { at: [-.8, 1.5, 4.8], look: 'her' }, keys: [at(0, 'stand'), at(1, 'over'), at(2, 'over'), at(3, 'stand')] },
  },
  endings: [{ title: '都有', text: '兩個都做到了', act: 'lift', when: ['a', 'b'] }, { title: '很多', text: '收集了很多', act: 'lift', when: { one: 6 } }, { title: '平安', text: '平平安安的一天', act: 'wave', unless: { two: 4 } }, { title: '其他', text: '下次再來', act: 'wave' }],
  props({ THREE, group, hand }) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.14, 24, 16), new THREE.MeshStandardMaterial({ color: 0xf2c14e })); group.add(ball);
    return { update(second, { act, at: t, has, meter }) { if (act === 'lift' && t > .5) ball.position.copy(hand()); else ball.position.set(-1, has('done') ? 1 : .2, meter('one') * .1); } };
  },
  music: { mood: 'calm' },
});
