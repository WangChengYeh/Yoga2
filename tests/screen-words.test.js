// The picture in words, for an AI that is let in (issue 2477): flow/screen-words.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { thingsOn, screenWords, facingWords, whereOn } from '../src/flow/screen-words.js';

const camera = new THREE.PerspectiveCamera(35, .6, .1, 100); camera.position.set(0, 1.5, 9); camera.lookAt(0, 1.2, 0); camera.updateMatrixWorld(true);
const thing = (x, z, h, data = {}, name = '') => { const m = new THREE.Mesh(new THREE.BoxGeometry(.6, h, .1)); m.position.set(x, 1, z); Object.assign(m.userData, data); m.name = name; m.updateMatrixWorld(true); return m; };

test('issue 2477: what has a name and stands in the picture is told, left and right as who looks at the screen sees them; what is hidden, outside or tiny is not', () => {
  const scene = new THREE.Scene(), hidden = thing(0, 0, 1, { sign: '看不到' }), closed = new THREE.Group(); hidden.visible = false; closed.visible = false; closed.add(thing(0, 0, 1, { says: '關著的' }));
  scene.add(thing(-1, 0, 1.7, { says: '阿橘' }), thing(1, 0, 1.7, { says: '阿中' }), thing(0, -2, .3, { sign: 'Cosplay 館' }), thing(0, 0, 1, {}, 'Yoga2ShowDouble'), hidden, closed, thing(9, 0, 2, { says: '外面' }), thing(0, 20, 2, { says: '後面' }), thing(0, -60, .3, { says: '太小' }), thing(0, 0, 1)); scene.updateMatrixWorld(true);
  const things = thingsOn({ scene, camera, extra: [{ name: '貓', at: [1, .3, 0], high: .4 }] }), where = Object.fromEntries(things.map(t => [t.name, whereOn(t.x)]));
  assert.deepEqual(where, { 阿橘: '左邊', 阿中: '右邊', 教練的分身: '中間', '牌子「Cosplay 館」': '中間', 貓: '右邊' }); assert.equal(things[0].high, Math.max(...things.map(t => t.high)));
  const words = screenWords({ place: '第 8 關：Cosplay 館。', coach: { name: 'Luna', on: true, x: 0, turn: 0, high: .4 }, things, question: { ask: '想讓誰當教練？', options: [{ number: 1, text: 'Luna', why_not: '現在的教練' }, { number: 2, text: '阿中' }] } });
  assert.match(words, /教練Luna在中間，面向畫面。/); assert.match(words, /左邊：阿橘。/); assert.match(words, /右邊：.*阿中/); assert.match(words, /想讓誰當教練？ 選項：1 Luna（現在的教練），2 阿中。/);
  assert.match(screenWords({ place: '小鎮。', coach: { name: 'Luna', on: false } }), /不在畫面裡/); assert.match(screenWords({ place: '館裡。', coach: { name: 'Luna', on: true, x: .5, turn: 180, high: 2 }, menuOpen: true, bar: '自然呼吸' }), /選單開著[\s\S]*右邊，背對畫面，是臉部特寫[\s\S]*下面寫著：自然呼吸/);
});

test('issue 2477: which side of her is seen: the camera at her left sees her look to the left of the picture', () => {
  assert.equal(facingWords(0), '面向畫面'); assert.equal(facingWords(-179), '背對畫面'); assert.equal(facingWords(90), '側面，臉朝左'); assert.equal(facingWords(-90), '側面，臉朝右'); assert.match(facingWords(50), /面向畫面，朝左/);
});

test('issue 2150: the boards over the houses keep their words in the town as it is put up, so they are told', async () => {
  const { createGates } = await import('../src/flow/level-gates.js'), { levelOrder, chapterMap } = await import('../src/coach/roam/level-layout.js'), { LEVELS } = await import('../src/levels/index.js'), { CHAPTERS } = await import('../src/levels/chapters.js');
  const gates = createGates(), signs = []; gates.show(chapterMap(levelOrder(LEVELS, CHAPTERS), CHAPTERS[0].id, {}, { all: true })); gates.group.traverse(o => { if (o.name === 'Yoga2RoofBoard') signs.push(o.userData.sign); });
  assert.ok(signs.length > 5); for (const s of signs) assert.match(s ?? '', /\S/); assert.ok(signs.some(s => /第 1 關 瑜伽館/.test(s)), signs.join('、'));
});

test('issue 2844: the picture in words is English altogether when the app is: the signs of the levels, and how large she stands', async t => {
  const { learn, trLines } = await import('../src/devices/language/index.js'), { books } = await import('../scripts/english-check.mjs');
  learn(Object.assign({}, ...Object.values(await books()))); t.after(() => learn(null));
  const names = ['瑜伽館', '沙灘排球', 'Cosplay 館', '建築公司', '寵物店', '哲學課堂', '機器人訓練館', '海洋生物館'], things = names.map((n, i) => ({ name: `牌子「第 ${i + 1} 關 ${n}」`, x: [-.6, 0, .6][i % 3], high: .1 }));
  for (const [high, turn] of [[.05, 0], [.4, 40], [1.2, 90], [2, 180]]) { const said = trLines(screenWords({ place: '外面的小鎮。', coach: { name: 'Luna', on: true, x: 0, turn, high }, things })); assert.doesNotMatch(said, /[\u3400-\u9fff]/, said); }
});

test('issue 2844: what is asked below, and what can be chosen, in English', async t => {
  const { learn, trLines } = await import('../src/devices/language/index.js'), { books } = await import('../scripts/english-check.mjs'); learn(Object.assign({}, ...await books())); t.after(() => learn(null));
  const said = trLines(screenWords({ place: '哲學課堂。', question: { ask: '第二站：老人克法洛斯說，正義就是說實話、欠的要還。朋友借你一把刀，後來他發瘋了來要回去，你還嗎？', options: [{ number: 1, text: '還給他，欠的要還' }, { number: 2, text: 'Luna', why_not: '現在的教練' }] } }));
  assert.doesNotMatch(said, /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/, said); assert.match(said, /Options: 1 Return it/);
});
