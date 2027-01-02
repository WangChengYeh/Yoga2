// Course packs: courses written as text (JSON), so a coach can make or change them without code
// (the person, 2026-12-12: 「要做成可以擴充的…做一個擴充包，然後上傳上去，然後瑜伽教練就會照做」
// 「真的教練…拿著這個 file…用 AI 去做修改，修改完之後就上載上來」). A pack is only data: it is
// checked here, numbers are kept in safe ranges, and nothing in it runs as code.
// The format is in src/courses/README.md (課程包).
import { flowLesson, POSES, stand, arms, FLOOR_STAND } from './kit.js?v=0.21.39';
import { wrongAdjust, MOST } from '../coach/lesson/adjust.js?v=0.21.39';
import { MEASURES } from '../coach/watch/pose-measure.js?v=0.21.39';

export const PACK_FORMAT = 'yoga2-course-pack/1';
export const PACK_MAX_BYTES = 200 * 1024;
const STATES = ['SETUP', 'MOVEMENT', 'HOLD', 'TRANSITION'];
export class PackError extends Error {}
const fail = (message) => { throw new PackError(message); };
const text = (value, max, what) => { if (typeof value !== 'string' || !value.trim()) fail(`${what}：要有文字。`); const most = /[\u3400-\u9fff]/.test(value) ? max : max * (/name$|名稱$/.test(what) ? 2 : 5) /* letters: an English sentence has about four for each Chinese character */; if (value.length > most) fail(`${what}：最多 ${most} 個字。`); return value.trim(); };
const id = (value, what) => { if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9-]{0,39}$/.test(value)) fail(`${what}：id 只能用小寫英文、數字和 -（例如 warrior-1）。`); return value; };
// Other names a lesson is called by, heard as its name is.
const also = (list, where) => (Array.isArray(list) && list.length <= 10 ? Object.freeze(list.map((n) => text(n, 20, `${where} also`))) : fail(`${where} also：要列出 0 到 10 個別的叫法。`));
const deg = Math.PI / 180;
// Degrees in, radians out, inside the range the coach can show.
const angle = (value, low, high, what) => { if (value === undefined) return undefined; if (!Number.isFinite(value)) fail(`${what}：要是數字（度）。`); return Math.max(low, Math.min(high, value)) * deg; };
const amount = (value, low, high, what) => { if (value === undefined) return undefined; if (!Number.isFinite(value)) fail(`${what}：要是數字。`); return Math.max(low, Math.min(high, value)); };

// A pose written in a pack, in degrees: { from, fold, twist, knee, shin, lean, tilt, tree, legs, arms, forward,
// left: {arm, forearm, forward, forearmForward}, right: {…}, lunge: {front, stride, wide}, sideSquat: {leg, down, heel} }.
function readPose(spec, named, what) {
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) fail(`${what}：姿勢要寫成 { … }。`);
  const base = spec.from === undefined ? stand : named(spec.from, what);
  const pose = structuredClone(base);
  const set = (key, value) => { if (value !== undefined) pose[key] = value; };
  set('fold', angle(spec.fold, 0, 160, `${what} fold`)); set('twist', angle(spec.twist, -70, 70, `${what} twist`));
  set('knee', angle(spec.knee, 0, 100, `${what} knee`)); set('shin', angle(spec.shin, 0, 60, `${what} shin`));
  set('lean', angle(spec.lean, -35, 35, `${what} lean`)); if (spec.palms !== undefined) pose.palm = angle(spec.palms, -90, 90, `${what} palms`) / (Math.PI / 2); set('chest', angle(spec.chest, 0, 20, `${what} chest`)); set('tilt', angle(spec.tilt, -80, 80, `${what} tilt`));
  if (spec.floor !== undefined) {
    const f = spec.floor; if (!f || typeof f !== 'object' || Array.isArray(f)) fail(`${what} floor：要寫成 { trunk, thigh, … }（度）。`);
    pose.floor = { ...FLOOR_STAND, on: 1 };
    for (const key of Object.keys(FLOOR_STAND)) if (key !== 'on' && f[key] !== undefined) { if (!Number.isFinite(f[key])) fail(`${what} floor.${key}：要是數字（度）。`); pose.floor[key] = Math.max(-270, Math.min(270, f[key])); }
  }
  if (spec.tree !== undefined) { if (!['left', 'right'].includes(spec.tree)) fail(`${what} tree：要是 left 或 right（抬起的那隻腳）。`); pose.tree = { left: spec.tree === 'left' ? 1 : 0, right: spec.tree === 'right' ? 1 : 0 }; } set('legSpread', angle(spec.legs, 0, 35, `${what} legs`));
  if (spec.arms !== undefined || spec.forward !== undefined) {
    const a = angle(spec.arms ?? (pose.armAngle / deg), 0, 180, `${what} arms`), f = amount(spec.forward, -1, 12, `${what} forward`) ?? pose.left.depth;
    Object.assign(pose, arms(a, f));
  }
  if (spec.forearm !== undefined || spec.forearmForward !== undefined) for (const side of ['left', 'right']) {
    const now = pose[side];
    pose[side] = { ...now, forearm: angle(spec.forearm, 0, 180, `${what} forearm`) ?? now.forearm, forearmDepth: amount(spec.forearmForward, -1, 12, `${what} forearmForward`) ?? now.forearmDepth };
  }
  for (const side of ['left', 'right']) if (spec[side] !== undefined) {
    const s = spec[side], now = pose[side];
    if (!s || typeof s !== 'object') fail(`${what} ${side}：要寫成 { arm, forearm }。`);
    pose[side] = { arm: angle(s.arm, 0, 180, `${what} ${side}.arm`) ?? now.arm, forearm: angle(s.forearm ?? s.arm, -130, 330, `${what} ${side}.forearm`) ?? now.forearm,
      depth: amount(s.forward, -1, 12, `${what} ${side}.forward`) ?? now.depth, forearmDepth: amount(s.forearmForward ?? s.forward, -1, 12, `${what} ${side}.forearmForward`) ?? now.forearmDepth };
  }
  if (spec.feet !== undefined) {
    const f = spec.feet; if (!f || typeof f !== 'object' || Array.isArray(f)) fail(`${what} feet：要寫成 { left, right }（腳尖往外轉幾度，往內是負的）。`);
    pose.feet = { left: angle(f.left ?? 0, -45, 100, `${what} feet.left`), right: angle(f.right ?? 0, -45, 100, `${what} feet.right`) };
  }
  if (spec.behind !== undefined) { const b = spec.behind; if (!b || typeof b !== 'object' || Array.isArray(b)) fail(`${what} behind：要寫成 { left, right }（手到背後，1 從肩膀上方，-1 從下面）。`); pose.behind = { left: amount(b.left ?? 0, -1, 1, `${what} behind.left`), right: amount(b.right ?? 0, -1, 1, `${what} behind.right`) }; }
  if (spec.adjust !== undefined) {
    if (!Array.isArray(spec.adjust)) fail(`${what} adjust：要寫成 [{ joint, toward, degrees }, …]。`); const all = [...(pose.adjust || []), ...spec.adjust]; if (all.length > MOST) fail(`${what} adjust：最多 ${MOST} 步。`);
    spec.adjust.forEach((a, i) => { const wrong = wrongAdjust(a); if (wrong) fail(`${what} adjust 第 ${i + 1} 步：${wrong}。`); }); pose.adjust = all.map(({ joint, toward, degrees }) => ({ joint, toward, degrees }));
  }
  if (spec.raise !== undefined) {
    const r = spec.raise; if (!r || !['left', 'right'].includes(r.leg)) fail(`${what} raise：leg 要是 left 或 right（抬起的那隻腳）。`); const none = { thigh: 0, knee: 0 };
    pose.raise = { left: none, right: none, [r.leg]: { thigh: angle(r.thigh ?? 80, 0, 110, `${what} raise.thigh`), knee: angle(r.knee ?? 80, 0, 130, `${what} raise.knee`) } };
  }
  if (spec.sideSquat !== undefined) {
    const q = spec.sideSquat; if (!q || !['left', 'right'].includes(q.leg)) fail(`${what} sideSquat：leg 要是 left 或 right（彎的那隻腳）。`);
    pose.sideSquat = { left: 0, right: 0, toes: q.heel ? 1 : 0, [q.leg]: angle(q.down ?? 20, 0, 45, `${what} sideSquat.down`) };
  }
  if (spec.lunge !== undefined) {
    const l = spec.lunge;
    if (!l || !['left', 'right'].includes(l.front)) fail(`${what} lunge：front 要是 left 或 right。`);
    pose.lunge = { front: l.front, stride: angle(l.stride ?? 30, 0, 60, `${what} lunge.stride`), wide: l.wide ? 1 : 0, back: l.wide ? 0 : angle(l.back ?? 0, 0, 90, `${what} lunge.back`) };
  }
  return Object.freeze(pose);
}

// The photo a lesson's pose was compared with (src/courses/README.md「姿勢對照」; the person, 2026-12-21: 「你每個姿勢都要
// chrome 去查正確的姿勢，找到圖，比對，手腳的角度都要對」「開發比對用的，課程json 要有link」): image (the photo's address),
// page (where it is shown), drive (the copy kept on the person's Google Drive, yoga2/pose-photos: 「抓下來的圖要放在Google drive」「使用drive photo 做比對」) and file (its name there), view (front, side, front45: the angle it was taken from), checked (the day it was compared)
// and result: hands, feet, arms, legs, trunk, head, each what was found (60 characters). The repo only links it.
export const PHOTO_VIEWS = Object.freeze(['front', 'side', 'front45', 'back']), PHOTO_PARTS = Object.freeze(['hands', 'feet', 'arms', 'legs', 'trunk', 'head']);
export function readPhoto(p, what) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) fail(`${what}：要寫成 { image, page, drive, file, view, checked, result }。`);
  const url = (v, k) => typeof v === 'string' && /^https:\/\/[^\s]{4,400}$/.test(v) ? v : fail(`${what} ${k}：要是 https 網址。`);
  if (!PHOTO_VIEWS.includes(p.view)) fail(`${what} view：要是 ${PHOTO_VIEWS.join('、')} 其中一個。`);
  if (typeof p.checked !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(p.checked)) fail(`${what} checked：要寫比對的日期，例如 2026-12-21。`);
  const r = p.result; if (!r || typeof r !== 'object') fail(`${what} result：要寫 ${PHOTO_PARTS.join('、')} 各比對到什麼。`);
  return Object.freeze({ image: url(p.image, 'image'), page: url(p.page, 'page'), drive: url(p.drive, 'drive'), file: typeof p.file === 'string' && /^[a-z0-9-]{1,60}\.(jpe?g|png|gif|webp)$/.test(p.file) ? p.file : fail(`${what} file：要寫 Drive yoga2/pose-photos 裡的檔名，例如 yj-warrior-2.jpeg。`), view: p.view, checked: p.checked,
    result: Object.freeze(Object.fromEntries(PHOTO_PARTS.map((k) => [k, text(r[k], 60, `${what} result.${k}`)]))) });
}

// Sources (the person, 2026-12-12: 「每一個動作…引用的來源…都需要把它列成 reference」): the pack lists
// them once, references: { key: { title, url, kind } }; a lesson names the ones it follows and may add
// checks [{ measure, min, max, say, ref, hold }] that the coach's pose is measured against (hold: only in that hold, from 1).
const KINDS = ['article', 'video', 'pdf', 'book', 'course', 'teacher'];
function readReferences(list) {
  if (list === undefined) return {};
  if (!list || typeof list !== 'object' || Array.isArray(list) || Object.keys(list).length > 100) fail('references：要寫成 { key: { title, url, kind } }，最多 100 個。');
  const out = {};
  for (const [key, r] of Object.entries(list)) {
    const what = `reference「${key}」`; id(key, what);
    if (!r || typeof r !== 'object') fail(`${what}：要寫成 { title, url, kind }。`);
    const url = text(r.url, 300, `${what} url`);
    if (!/^https:\/\/[^\s]+$/.test(url)) fail(`${what}：url 要是 https:// 開頭的網址。`);
    if (!KINDS.includes(r.kind)) fail(`${what}：kind 要是 ${KINDS.join('、')} 其中一個。`);
    out[key] = Object.freeze({ key, title: text(r.title, 100, `${what} title`), url, kind: r.kind });
  }
  return out;
}
function readChecks(l, refs, where) {
  const keys = l.references ?? [];
  if (!Array.isArray(keys) || keys.length > 20) fail(`${where} references：要列出 0 到 20 個 reference 的 key。`);
  const references = keys.map((k) => refs[k] || fail(`${where}：references 裡的「${k}」不在課程包的 references 裡。`));
  const list = l.checks ?? [];
  if (!Array.isArray(list) || list.length > 20) fail(`${where} checks：最多 20 個。`);
  const checks = list.map((c, n) => {
    const at = `${where} 第 ${n + 1} 個 check`;
    if (!c || !Object.hasOwn(MEASURES, c.measure)) fail(`${at}：measure 要是 ${Object.keys(MEASURES).join('、')} 其中一個。`);
    for (const k of ['min', 'max']) if (c[k] !== undefined && !Number.isFinite(c[k])) fail(`${at}：${k} 要是數字。`);
    if (c.min === undefined && c.max === undefined) fail(`${at}：要有 min 或 max。`);
    if (!keys.includes(c.ref)) fail(`${at}：ref 要是這個動作 references 裡的一個。`);
    return { measure: c.measure, ...(c.min !== undefined && { min: c.min }), ...(c.max !== undefined && { max: c.max }), say: text(c.say, 60, `${at} say`), ref: c.ref, ...(c.hold !== undefined && { hold: Number.isInteger(c.hold) && c.hold >= 1 && c.hold <= 60 ? c.hold : fail(`${at}：hold 要是第幾次停留（1 開始）。`) }) };
  });
  return { references, checks };
}

/** The text of a pack as data. The browser's own words for a broken one are English, and different in each browser. */
export function parsePack(input) { try { return JSON.parse(input); } catch { return fail('這不是完整的 JSON，看看是不是少了逗號、引號或括號。'); } }

// Checks a pack (text or parsed) and builds its lessons and courses. Ids become "<pack>-<id>".
// taken: names and ids already used (built-in courses, other packs), so voice commands stay clear.
export function readPack(input, { taken = { ids: new Set(), names: new Set() } } = {}) {
  let pack = input;
  if (typeof input === 'string') {
    if (new TextEncoder().encode(input).length > PACK_MAX_BYTES) fail('課程包太大：最多 200 KB。');
    pack = parsePack(input);
  }
  if (!pack || typeof pack !== 'object' || pack.format !== PACK_FORMAT) fail(`這不是課程包：format 要是 "${PACK_FORMAT}"。`);
  const packId = id(pack.id, '課程包'), packName = text(pack.name, 40, '課程包名稱');
  if (!Array.isArray(pack.lessons) || !pack.lessons.length || pack.lessons.length > 60) fail('lessons：要有 1 到 60 個動作。');
  if (!Array.isArray(pack.courses) || !pack.courses.length || pack.courses.length > 20) fail('courses：要有 1 到 20 個課程。');
  const own = {};
  const named = (name, what) => { if (typeof name !== 'string') fail(`${what}：姿勢要寫名字或 { … }。`); const p = own[name] || POSES[name]; if (!p) fail(`${what}：沒有叫「${name}」的姿勢。可以用的：${[...Object.keys(POSES), ...Object.keys(own)].join('、')}。`); return p; };
  const poses = pack.poses ?? {};
  if (typeof poses !== 'object' || Array.isArray(poses) || Object.keys(poses).length > 60) fail('poses：要寫成 { 名字: { … } }，最多 60 個。');
  for (const [name, spec] of Object.entries(poses)) { id(name, `姿勢「${name}」`); own[name] = readPose(spec, named, `姿勢「${name}」`); }
  const refs = readReferences(pack.references);
  const lessons = pack.lessons.map((l, i) => {
    const where = `第 ${i + 1} 個動作`, lessonId = id(l?.id, where);
    if (!Array.isArray(l.steps) || !l.steps.length || l.steps.length > 60) fail(`${where}（${lessonId}）：steps 要有 1 到 60 步。`);
    const steps = l.steps.map((s, n) => {
      const at = `${lessonId} 第 ${n + 1} 步`;
      if (!STATES.includes(s?.state)) fail(`${at}：state 要是 ${STATES.join('、')} 其中一個。`);
      if (!Number.isFinite(s.seconds) || s.seconds < 1 || s.seconds > 120) fail(`${at}：seconds 要是 1 到 120 秒。`);
      const pose = [].concat(s.pose ?? 'stand').map((p) => typeof p === 'string' ? named(p, at) : readPose(p, named, at));
      if (pose.length > 2) fail(`${at}：pose 最多兩個。`);
      return [s.state, s.seconds, pose.length === 1 ? pose[0] : pose, text(s.show, 120, `${at} show`), text(s.say ?? s.show, 20, `${at} say`)];
    });
    return flowLesson({ id: `${packId}-${lessonId}`, name: text(l.name, 20, `${where} name`), ...(l.also !== undefined && { also: also(l.also, where) }), english: typeof l.english === 'string' ? l.english.slice(0, 60) : '',
      description: text(l.description ?? l.name, 80, `${where} description`), tip: text(l.tip ?? l.description ?? l.name, 200, `${where} tip`), ...(l.breath !== undefined && { breath: text(l.breath, 30, `${where} breath`) }),
      ...(l.anyDepth !== undefined && { anyDepth: typeof l.anyDepth === 'boolean' ? l.anyDepth : fail(`${where} anyDepth：要是 true 或 false。`) }),
      ...(l.hold !== undefined && { hold: Number.isFinite(l.hold) && l.hold >= 1 && l.hold <= 600 ? Math.round(l.hold) : fail(`${where} hold：要是 1 到 600 秒。`) }),
      ...(l.muscle !== undefined && { muscle: text(l.muscle, 30, `${where} muscle`) }), ...(l.caution !== undefined && { caution: text(l.caution, 80, `${where} caution`) }), ...(l.poseCue !== undefined && { poseCue: text(l.poseCue, 40, `${where} poseCue`) }), ...(l.photo !== undefined && { photo: readPhoto(l.photo, `${where} photo`) }), steps,
      ...readChecks(l, refs, `${where}（${lessonId}）`) });
  });
  const byId = new Map(lessons.map((l) => [l.id.slice(packId.length + 1), l.id]));
  if (byId.size !== lessons.length) fail('lessons：有兩個動作用了同一個 id。');
  const used = lessons.find((l) => taken.lessons?.has(l.id)); // pack 「reach」 with 「behind」 is the built-in reach-behind
  if (used) fail(`動作的 id「${used.id}」已經有了：課程包的 id 或動作的 id 換一個。`);
  const seen = new Set();   // course ids of this pack (issue 688: two courses with one id were both taken)
  const courses = pack.courses.map((c, i) => {
    const where = `第 ${i + 1} 個課程`, courseId = `${packId}-${id(c?.id, where)}`, name = text(c.name, 20, `${where} name`);
    if (!Array.isArray(c.lessons) || !c.lessons.length) fail(`${where}（${name}）：lessons 要列出動作的 id。`);
    if (seen.has(courseId)) fail(`${where}：id「${c.id}」這個包裡已經有一個課程用了，換一個。`);
    seen.add(courseId);
    if (taken.ids.has(courseId)) fail(`${where}：id「${courseId}」已經有了，換一個。`);
    if (taken.names.has(name)) fail(`${where}：「${name}」這個名字已經有課程用了，換一個（語音要分得出來）。`);
    return Object.freeze({ id: courseId, name, pack: packId, lessons: Object.freeze(c.lessons.map((l) => byId.get(l) || fail(`${where}（${name}）：沒有叫「${l}」的動作。`))) });
  });
  if (new Set(courses.map((c) => c.name)).size !== courses.length) fail('courses：有兩個課程同名。');
  return { id: packId, name: packName, lessons, courses };
}

// Packs a person added are kept in this browser (localStorage, read when the page starts, so the
// courses are there before anything else; changing them reloads the page like changing course).
const KEY = 'yoga2.coursePacks';
export function savedPacks(storage = globalThis.localStorage) {
  try { const list = JSON.parse(storage?.getItem(KEY) || '[]'); return Array.isArray(list) ? list.filter((p) => typeof p === 'string') : []; } catch { return []; }
}
export function keepPack(textOfPack, packId, storage = globalThis.localStorage) {
  readPack(textOfPack);   // only a pack that reads is kept (issue 688): the store never holds a bad one
  remember(packId, storage);
  const list = savedPacks(storage).filter((t) => { try { return JSON.parse(t).id !== packId; } catch { return false; } });
  storage.setItem(KEY, JSON.stringify([...list, textOfPack]));
}
// The one before (ChengYeh, 2026-12-26: a course changed for the worse goes back): what a pack replaced is kept, one of each id. Going back keeps what was
// there in its turn, so that going back again undoes it, and nothing is lost by it.
const BEFORE = 'yoga2.coursePacks.before';
const befores = (storage) => { try { const all = JSON.parse(storage?.getItem(BEFORE) || '{}'); return all && typeof all === 'object' && !Array.isArray(all) ? all : {}; } catch { return {}; } };
const savedPack = (packId, storage) => savedPacks(storage).find((t) => { try { return JSON.parse(t).id === packId; } catch { return false; } }) ?? null;
function remember(packId, storage) { const now = savedPack(packId, storage); try { storage.setItem(BEFORE, JSON.stringify({ ...befores(storage), [packId]: now })); } catch { /* no room: the pack itself goes first */ } }
/** Is there one to go back to? builtIn: the app has one of its own by this id. */
export const canGoBack = (packId, builtIn, storage = globalThis.localStorage) => { const was = befores(storage)[packId]; return Boolean(was) || (was === null || was === undefined) && builtIn && savedPack(packId, storage) !== null; };
/** The one before again (the app's own, where none of the person's was before). false: there is none. */
export function goBack(packId, builtIn, storage = globalThis.localStorage) {
  if (!canGoBack(packId, builtIn, storage)) return false; const was = befores(storage)[packId] ?? null, now = savedPack(packId, storage);
  dropPack(packId, storage); if (was) storage.setItem(KEY, JSON.stringify([...savedPacks(storage), was]));
  try { storage.setItem(BEFORE, JSON.stringify({ ...befores(storage), [packId]: now })); } catch { /* no room */ }
  return true;
}
export function dropPack(packId, storage = globalThis.localStorage) {
  remember(packId, storage); // taken off the list, it can come back too
  storage.setItem(KEY, JSON.stringify(savedPacks(storage).filter((t) => { try { return JSON.parse(t).id !== packId; } catch { return false; } })));
}
