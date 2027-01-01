// What scripts/screen-pictures.mjs can say by itself of what the page saw (in-page.js look()); the rest is for Claude's eyes.
const HER = { Head: '頭', Spine2: '胸口', Hips: '骨盆', LeftHand: '左手', RightHand: '右手', LeftLeg: '左膝', RightLeg: '右膝', LeftFoot: '左腳', RightFoot: '右腳' };
/** More of the mat than this behind something solid is a fault (a corner behind a pet's bowl is not). */
export const MAT_HIDDEN = .1;
const list = names => [...new Set(names)].join('、');

/** Something solid between the camera and the coach, or the mat. look: { her: [{ part, at: [x, y], by }], mat: [{ by }] }, by: what stands before that point, or null. */
export function inFront(look) {
  const out = [], her = (look.her || []).filter(p => p.by), mat = (look.mat || []).filter(p => p.by);
  if (her.length) out.push(`${list(her.map(p => p.by))} 擋住教練的${list(her.map(p => HER[p.part] || p.part))}`);
  if (look.mat?.length && mat.length / look.mat.length > MAT_HIDDEN) out.push(`${list(mat.map(p => p.by))} 擋住瑜伽墊的 ${Math.round(mat.length / look.mat.length * 100)}%`);
  return out;
}
/** In a show: something of the place between the camera and her: over her head or chest and one part more, or over half of the nine parts looked at. Legs behind a kitchen counter as she shows
 *  the house are the place being a place. Not what the show itself brings either (Yoga2ShowThings: a bar in her hands, a ball). */
export function inShot(look) {
  if (!look.her?.length) return ['量不到教練在哪裡'];
  const her = look.her.filter(p => p.by && !/Yoga2Show/.test(p.by)), much = her.length > 4 || (her.length > 1 && her.some(p => p.part === 'Head' || p.part === 'Spine2'));
  return much ? [`${list(her.map(p => p.by))} 擋住教練的${list(her.map(p => HER[p.part] || p.part))}`] : [];
}
/** Parts of the coach outside the picture (at: −1 to 1 across it and up it). Nothing seen of the coach at all is a fault too: then nothing was checked. */
export function outside(look) {
  if (!look.her?.length) return ['量不到教練在哪裡'];
  const gone = look.her.filter(p => Math.abs(p.at[0]) > 1 || Math.abs(p.at[1]) > 1);
  return gone.length ? [`教練的${list(gone.map(p => HER[p.part] || p.part))}在畫面外`] : [];
}
