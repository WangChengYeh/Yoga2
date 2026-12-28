// 流程層・現在的畫面，用文字說 (docs/REMOTE.md, issue 2477; ChengYeh, 2026-12-26: 「现在画面上是什么，左边有一个什么，右边有一个什么」): what an AI without eyes on
// the phone is told of the picture. Worked out of what really stands in the 3D picture now: the coach, whoever and whatever has a name there (a sign's words, a kitten,
// a taxi, a double), each by its place on the screen. Left and right are those of who looks at the screen. What stands behind something else may be named too.
import * as THREE from 'three';
import { tr } from '../devices/language/index.js?v=0.20.137';

/** Things known by the name their maker gave them. */
const NAMES = Object.freeze({ Yoga2ShowDouble: '教練的分身', Yoga2ShowFoe: '對手', Yoga2Pet: '教練的寵物', Yoga2Car: '計程車', Yoga2Kettlebell: '壺鈴', Yoga2Penguin: '企鵝', Yoga2SeaLion: '海獅', Yoga2WhaleShark: '鯨鯊', Yoga2Turtle: '海龜', Yoga2Telescope: '望遠鏡' });
const MOST = 14, SMALL = .015; // things told, the largest first; smaller than this of the picture's height is not seen
export const whereOn = x => (x < -.33 ? '左邊' : x > .33 ? '右邊' : '中間');
/** Which side of her is seen, from where the camera is round her (stageCamera.round). */
export const facingWords = turn => { const a = Math.abs(turn); return a <= 35 ? '面向畫面' : a >= 145 ? '背對畫面' : a < 65 || a > 115 ? `斜斜地${a < 90 ? '面向' : '背對'}畫面，朝${turn > 0 ? '左' : '右'}` : `側面，臉朝${turn > 0 ? '左' : '右'}`; };

const box = new THREE.Box3(), v = new THREE.Vector3(), size = new THREE.Vector3(), seen = object => { for (let o = object; o; o = o.parent) if (!o.visible) return false; return true; };
/** → [{ name, x, y (−1…1 from left to right, from the bottom up), high (of the picture's height), far (m) }], the largest first. extra: [{ name, at: [x, y, z], high (m) }] */
export function thingsOn({ scene, camera, extra = [] }) {
  const out = [], half = Math.tan(camera.fov * Math.PI / 360) / (camera.zoom || 1);
  const put = (name, at, high, least = 0) => { const far = at.distanceTo(camera.position), p = at.clone().project(camera); if (p.z > 1 || p.z < -1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return; const share = Math.max(least, high / (2 * far * half)); if (share >= SMALL) out.push({ name, x: +p.x.toFixed(2), y: +p.y.toFixed(2), high: +Math.min(1, share).toFixed(2), far: +far.toFixed(1) }); };
  scene.traverse(o => {
    const { says, sign } = o.userData, name = says || (sign ? `牌子「${sign}」` : NAMES[o.name]); if (!name || !seen(o)) return;
    box.setFromObject(o); if (box.isEmpty()) return; put(name, box.getCenter(v).clone(), Math.max(box.getSize(size).y, Math.max(size.x, size.z) / 2), o.name === 'Yoga2RoofBoard' ? .04 : 0); /* drawn larger the farther it is (flow/level-gates.js) */ // a board lies flat for who looks from high up
  });
  for (const { name, at, high } of extra) put(name, new THREE.Vector3(...at), high);
  return out.sort((a, b) => b.high - a.high);
}
/** The same in words, a sentence for each part of the screen. */
export function screenWords({ place, coach, things = [], doing = '', bar = '', question = null, menuOpen = false, person = false }) {
  const lines = [place]; if (menuOpen) lines.push('⋯ 選單開著，蓋住 3D 畫面。');
  if (coach) lines.push(coach.on ? `教練${coach.name}在${whereOn(coach.x)}，${facingWords(coach.turn)}${coach.high >= 1.6 ? '，是臉部特寫' : coach.high >= 1.05 ? '，只看得到一部分身體' : coach.high < .12 ? '，很小' : ''}。` : `教練${coach.name}不在畫面裡。`);
  if (doing) lines.push(doing); const told = things.slice(0, MOST);
  for (const where of ['左邊', '中間', '右邊']) { const count = new Map(); for (const t of told) if (whereOn(t.x) === where) count.set(tr(t.name), (count.get(tr(t.name)) || 0) + 1); if (count.size) lines.push(`${where}：${[...count].map(([name, n]) => (n > 1 ? `${name}（${n} 個）` : name)).join('、')}。`); }
  if (person) lines.push('畫面上也有使用者的相機畫面和骨架。');
  if (question && (question.ask || question.options.length)) lines.push(`下面在問：${tr(question.ask || '（教練正在演）')}${question.options.length ? ` 選項：${question.options.map(o => `${o.number} ${tr(o.text)}${o.why_not ? `（${tr(o.why_not)}）` : ''}`).join('，')}。` : ''}`); else if (bar) lines.push(`下面寫著：${bar}`);
  return lines.join('\n');
}
