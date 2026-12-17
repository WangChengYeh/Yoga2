// The coaches that come with the app (the Cosplay 館 shows them, flow/wardrobe.js). One line each: its name, its picture
// (scripts/coach/figure.mjs) and its GLB, both in public/coaches/; no file: Luna, who is always here; ready false: still
// being made. was: the name before, under which a phone may still keep it. sha: the start of the file's SHA-256: the address carries it, so a phone downloads it once, not at every
// version. Every GLB here was seen and agreed to by the person first (coaches/README.md).
import { versioned } from '../../versioned.js?v=0.18.10';
export const COACHES = Object.freeze([
  Object.freeze({ id: 'luna', name: 'Luna', picture: 'luna.webp', ready: true }),
  Object.freeze({ id: 'orange', name: '阿橘', was: '橘子', picture: 'orange.webp', ready: true, file: 'orange.glb', sha: 'dfed0def1e2b', bytes: 6680056 }),
  Object.freeze({ id: 'man', name: '男教練', picture: 'man.webp', ready: true, file: 'man.glb', sha: '0085beabf4c2', bytes: 6688396 }),
]);
/** Luna's sporty outfit: the picture on her body (outfit.js), in public/coaches/ too. */
export const SPORTY = Object.freeze({ file: 'luna-sporty.jpg', sha: '739353c90e3d', bytes: 330019 });
/** Where public/coaches/ is: beside the models, on the website and in the apps. */
export const coachFile = (file, sha = null, document = globalThis.document) => versioned(new URL(`../coaches/${file}`, new URL(document?.documentElement?.dataset?.modelUrl || './models/luna-v2.glb', globalThis.location?.href || 'http://localhost/')).href, ...(sha ? [`h-${sha}`] : []));
/** Which of them is the coach now: by the name the GLB was kept under; null: the person's own file. */
export const coachNow = name => (name ? COACHES.find(c => c.file && (c.name === name || c.was === name)) || null : COACHES[0]);
