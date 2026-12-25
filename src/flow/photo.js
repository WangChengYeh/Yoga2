// 流程層・關卡 (docs/MODULES.md): the photo from the tower (issues 925 and 935, 「哪裡有照片」; 「鐵塔要可以拍整個城市的照片」): the whole
// city, and the coach as she stands up there in a small print on it. It is taken from the 3D itself, laid out here, shown
// in the middle of the screen and kept by the phone when the person says so. Nothing is sent anywhere.
import * as THREE from 'three';
import { bonesOf } from '../show-kit/bones.js?v=0.20.72';
import { coachName } from '../show-kit/name.js?v=0.20.72';
import { saveFile, savedMessage } from '../devices/platform/save-file.js?v=0.20.72';

const WIDE = 1200, HIGH = 1600, PRINT = { x: 60, y: 64, w: 400, h: 500, edge: 22, foot: 62, turn: -.07 };

/** The part w : h of a canvas cw × ch, from its middle, as large as it can be; and the lens (degrees) the whole canvas needs so that the part sees `fov`. */
export function cutFrom(cw, ch, ratio, fov) {
  const w = Math.min(cw, ch * ratio), h = w / ratio;
  return { x: (cw - w) / 2, y: (ch - h) / 2, w, h, fov: 2 * Math.atan(Math.tan(fov * Math.PI / 360) * ch / h) * 180 / Math.PI };
}
/** From before her and above, so that the city lies behind and under her. at: her feet; ahead: the way she faces. */
export const ofHer = (at, ahead) => ({ pos: [at.x + ahead.x * 2.5, at.y + 2.75, at.z + ahead.z * 2.5], look: [at.x, at.y + .92, at.z], fov: 44 });
const two = n => String(n).padStart(2, '0');
export const photoName = (d = new Date()) => `yoga-city-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}.jpg`;

/** city() → { pos, look, fov }, the whole town from the tower (flow/overlook.js), or null; near() → what stands round the camera there and is not in that picture; coach() → { model }; up(): she is up there, and a photo
 *  may be taken now; changed(): draw the bar again. */
export function createPhoto({ document, scene, picture, city, near = () => [], coach: who = () => null, up = () => false, changed = () => {}, onRuntime = () => {}, onFailure = () => {}, save = saveFile }) {
  let kept = null, shown = null, taking = 0, said = '', timer = 0, turn = 0, could = false, byItself = null; // taking: being made; kept: { blob, url, name }; byItself: the show that has taken its own
  // One picture of the scene, drawn on the screen's own canvas and copied off it at once: the next frame draws over it.
  function snap(shot, g, x, y, w, h) {
    const canvas = picture.canvas, part = cutFrom(canvas.width, canvas.height, w / h, shot.fov), eye = new THREE.PerspectiveCamera(part.fov, canvas.width / canvas.height, .05, 400);
    eye.position.set(...shot.pos); eye.lookAt(...shot.look); eye.updateMatrixWorld(true); picture.draw(scene, eye);
    g.drawImage(canvas, part.x, part.y, part.w, part.h, x, y, w, h);
  }
  function her() {
    const model = who()?.model, hips = model && bonesOf(model).Hips; if (!hips) return null; const at = hips.getWorldPosition(new THREE.Vector3()); at.y = model.getWorldPosition(new THREE.Vector3()).y; // her feet where she stands: up on the tower's deck, not the ground under it (issue 1377, 「Luna 人呢？」)
    return { at, ahead: new THREE.Vector3(0, 0, 1).applyQuaternion(hips.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize() };
  }
  function lay() {
    const view = city(), coach = her(); if (!view) return null;
    const sheet = document.createElement('canvas'); sheet.width = WIDE; sheet.height = HIGH; const g = sheet.getContext('2d'), { x, y, w, h, edge, foot, turn: lean } = PRINT, font = '"PingFang TC", "Noto Sans TC", sans-serif', now = new Date();
    // Only what is drawn is put away: the place's lights stay on.
    const away = []; for (const o of near()) o?.traverse(m => { if (m.isMesh && m.visible) { m.visible = false; away.push(m); } });
    try { snap(view, g, 0, 0, WIDE, HIGH); } finally { for (const m of away) m.visible = true; }
    g.textBaseline = 'middle'; g.textAlign = 'right'; g.shadowColor = 'rgba(10,30,40,.6)'; g.shadowBlur = 14; g.fillStyle = '#fff'; g.font = `700 46px ${font}`; g.fillText('Yoga Avatar 3D City', WIDE - 52, HIGH - 108); g.font = `500 34px ${font}`; g.fillText(`瞭望鐵塔　${now.getFullYear()}.${two(now.getMonth() + 1)}.${two(now.getDate())}`, WIDE - 52, HIGH - 56);
    if (coach) {
      g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(lean); g.shadowColor = 'rgba(10,20,30,.45)'; g.shadowBlur = 34; g.shadowOffsetY = 12; g.fillStyle = '#fffdf7'; g.fillRect(-w / 2, -h / 2, w, h); g.shadowColor = 'transparent';
      const { model } = who(), was = model.visible; model.visible = true; // from her own eyes she is not drawn (app.js); in her own print she is
      try { snap(ofHer(coach.at, coach.ahead), g, -w / 2 + edge, -h / 2 + edge, w - 2 * edge, h - edge - foot); } finally { model.visible = was; }
      g.fillStyle = '#2b3a36'; g.textAlign = 'center'; g.font = `600 32px ${font}`; g.fillText(coachName(), 0, h / 2 - foot / 2); g.restore();
    }
    picture.wiped(2); return sheet;
  }
  function hide() { clearTimeout(timer); shown?.remove(); shown = null; said = ''; changed(); }
  function put() {
    shown?.remove(); shown = document.createElement('img'); shown.className = 'city-photo'; shown.alt = '從瞭望鐵塔拍的整個城市'; shown.src = kept.url; shown.addEventListener('click', hide);
    picture.canvas.parentElement.append(shown);
  }
  const photo = {
    /** For the bottom bar (level-panel.js). */
    // Only up there (the same answer as the button's): in the lesson there is none, also in the frame it begins (the panel asked before update() put it away).
    get view() { const can = up(); return { can, open: can && Boolean(shown), said }; },
    press: what => (what === 'take' ? photo.take() : what === 'save' ? photo.save() : hide()),
    /** Each frame in a level; show and time while a show plays: it takes one at its photoAt. */
    step({ show = null, time = 0 } = {}) {
      if (could !== up()) { could = !could; if (!could && shown) hide(); else changed(); } // up there now: the button comes; in the lesson there is none, so no photo lies over her either
      if (show?.photoAt && byItself !== show && time >= show.photoAt) { byItself = show; if (!shown && !taking) void photo.take({ seconds: 7 }); } // not in the place of one the person took
    },
    get open() { return Boolean(shown); }, get kept() { return Boolean(kept); }, get said() { return said; },
    /** Takes one and shows it; seconds: then it goes away by itself, unless it is being saved. */
    async take({ seconds = 0 } = {}) {
      const my = ++turn; clearTimeout(timer); taking++;
      try {
        const sheet = lay(); if (!sheet) return false;
        const blob = await new Promise((done, no) => sheet.toBlob(b => (b ? done(b) : no(new Error('no picture'))), 'image/jpeg', .9)); if (my !== turn) return false;
        if (kept) URL.revokeObjectURL(kept.url); kept = { blob, url: URL.createObjectURL(blob), name: photoName() }; said = '拍好了'; put(); changed();
        if (seconds) timer = setTimeout(hide, seconds * 1000); onRuntime('photo', { phase: 'taken', code: `${Math.round(blob.size / 1000)} kB` }); return true;
      } catch (error) { picture.wiped(2); onFailure('levels', 'PHOTO_FAILED', { stage: 'take', error }); return false; } finally { taking--; }
    },
    /** The last one once more. */
    show() { if (!kept) return false; clearTimeout(timer); said = ''; put(); changed(); return true; },
    async save() {
      if (!kept || kept.saving) return; clearTimeout(timer); const one = kept; one.saving = true; // tapped twice: one photo, one share sheet
      try { const result = await save(kept.blob, kept.name, { share: true }); said = savedMessage(result, '照片') || '照片在「下載」裡'; onRuntime('photo', { phase: 'saved', code: result || 'failed' }); }
      catch (error) { said = savedMessage('', '照片'); onFailure('levels', 'PHOTO_FAILED', { stage: 'save', error }); }
      setTimeout(() => { one.saving = false; }, 1000);
      changed();
    },
    hide,
    /** Out of the level: nothing of it stays. */
    leave() { turn++; if (shown) hide(); if (kept) URL.revokeObjectURL(kept.url); kept = byItself = null; could = false; },
  };
  return photo;
}
