// The coaches that come with the app (the Cosplay 館 shows them, flow/wardrobe.js). One line each: its name, its picture
// (scripts/coach/figure.mjs) and its GLB, both in public/coaches/; no file: Luna, who is always here; ready false: still
// being made. was: the name before, under which a phone may still keep it. sha: the start of the file's SHA-256: the address carries it, so a phone downloads it once, not at every
// version. Every GLB here was seen and agreed to by the person first (coaches/README.md).
import { versioned } from '../../versioned.js?v=0.21.32';
import { shared } from '../../show-kit/shared.js?v=0.21.32';
export const COACHES = Object.freeze([
  Object.freeze({ id: 'luna', name: 'Luna', picture: 'luna.webp', ready: true }),
  Object.freeze({ id: 'orange', name: '阿橘', was: '橘子', picture: 'orange.webp', ready: true, file: 'orange.glb', sha: 'ab39a7a3241a', bytes: 6187628 }),
  Object.freeze({ id: 'man', name: '阿中', was: '男教練', picture: 'man.webp', ready: true, file: 'man.glb', sha: 'e7784fe1129f', bytes: 6892884 }),
  Object.freeze({ id: 'da-fei-yu', name: '大肥魚', picture: 'da-fei-yu.webp', ready: true, file: 'da-fei-yu.glb', sha: '1f3e3f34ea5a', bytes: 7237772 }),
]);
/** Luna's sporty outfit: the picture on her body (outfit.js), in public/coaches/ too. */
// The Body JPEG and changed mesh rows from Luna-Petal.glb (tools/coach-glb/luna_petal.py).
export const PETAL = Object.freeze({ id: 'luna-petal', name: '01 花瓣胸貼', kind: 'top', file: 'luna-petal.jpg', sha: '83fe2f446366', bytes: 1563214, shape: Object.freeze({ file: 'luna-petal.json', sha: '8e38a2b78996', bytes: 127965 }) });
// Rebuild the exact 05 fitting from these assets with tools/coach-glb/luna_curve.py.
export const CURVE = Object.freeze({ id: 'luna-curve', name: '05 沙灘排球', kind: 'top', file: 'luna-curve.jpg', sha: '489cdf885a73', bytes: 1570807, shape: Object.freeze({ file: 'luna-curve.json', sha: 'e2cfb96d5933', bytes: 447675 }) });
export const LUNA_LOOKS = Object.freeze([PETAL, CURVE]);
export const SPORTY = Object.freeze({ id: 'sporty', file: 'luna-sporty.jpg', sha: '739353c90e3d', bytes: 330019 });
/** Where public/coaches/ is: beside the models, on the website and in the apps. */
export const coachFile = (file, sha = null, document = globalThis.document) => versioned(new URL(`../coaches/${file}`, new URL(document?.documentElement?.dataset?.modelUrl || './models/luna-v2.glb', globalThis.location?.href || 'http://localhost/')).href, ...(sha ? [`h-${sha}`] : []));
/** A coach in clothes of the person's own (flow/my-outfit.js) is kept under the coach's name and this. */
export const MINE = '・我的造型';
/** One edited in 「造型編輯」 (flow/look-editor.js): under the coach's name and this. */
export const EDITED = '・造型編輯';
export const isEdited = name => String(name || '').endsWith(EDITED);
/** Which of them is the coach now: by the name the GLB was kept under; null: the person's own file. */
export const coachNow = name => (name ? COACHES.find(c => c.file && (c.name === name || c.was === name)) || null : COACHES[0]);
/** The coach one in clothes of the person's own was made of, or null. */
export const coachUnder = name => { const of = [MINE, EDITED].find(end => String(name || '').endsWith(end)); return (of && COACHES.find(c => c.name === String(name).slice(0, -of.length))) || null; };
// What the coach is called in what is said and written: the greeting said 「我是 Luna」 with 阿橘 on the mat. The person's
// own GLB has only a file's name: that is 教練.
const now = shared('coach', () => ({ called: COACHES[0].name })); // a show's signs ask it too
/** app.js, when her GLB is there: the name it was kept under, or null for Luna. */
export const callCoach = kept => { const c = coachNow(kept) || coachUnder(kept); return (now.called = c ? c.name : '教練'); };
export const coachCalled = () => now.called;
/** 「我是 Luna」, 「我是阿橘」, 「我是你的教練」; and a name within a Chinese sentence. */
export const coachIs = () => (now.called === '教練' ? '我是你的教練' : `我是${spaced(now.called)}`.trimEnd());
export const spaced = name => (/^[\x20-\x7e]+$/.test(name) ? ` ${name} ` : name);
