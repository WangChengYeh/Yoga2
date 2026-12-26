// 會受傷的提醒畫在她身上 (the person, 2026-12-23: 「膝蓋內扣和樹式踩膝蓋的提醒沒顯示, 有沒有辦法圖示？」「提醒有沒有辦法在Luna 身上圖示」
// 「文字遠遠看不到！」). When the camera finds what can hurt (pose-body.js warningOf; which one holds now is pose-compare.js's
// createWarningHold), it is shown on her, at the same place, no words, to be read from across the mat:
//   ✕ on the joint that is wrong, and a thick arrow with a white edge to where it goes.
//   knees-in: both knees out, over the toes. front-knee-in: the front knee out, toward the little toe's side of its foot, until it is over the second toe:
//   in 戰士二式 that foot points to the side, so out is not along it (past the ankle) but behind her, and she turns her front foot toward the phone to show it.
//   tree-foot-knee: a foot's print and ✕ at the standing knee, one arrow up to the thigh, one down to the calf: either is right.
// By its shape it is neither a load (a circle) nor a muscle (a glow on her skin), whatever colours one can tell apart (marks.js).
// Safety comes before the switch 「受力點和肌肉」: it is drawn with it off too.
import * as THREE from 'three';
import { stageBones } from './effort.js?v=0.20.107';
import { reducedMotion } from '../../devices/display/motion.js?v=0.20.107';

// ---- what is shown (no 3D: tests/warning-marks.test.js) ----
/** Metres on her: an arrow's length (across; along a leg it is shorter, to end on the thigh or the calf), its half width at the head, a ✕'s half size, the gap between, half a foot's print. */
export const ARROW = .31, SHORT = .26, HEAD = .11, CROSS = .09, GAP = .03, SOLE = .175;
const add = (a, b, k) => a.map((v, i) => v + b[i] * k), unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
/** Across a foot, level, to its little toe's side. */
const outOf = (limb, at) => { const a = at(`${limb}Foot`), b = at(`${limb}ToeBase`), k = limb === 'Left' ? 1 : -1; return unit([(b[2] - a[2]) * k, 0, (a[0] - b[0]) * k]); };
/** Her turn (radians) that shows the warning's arrows across the screen: none while the feet point ahead; a front foot that points to the side, most of the way to the phone. */
export function turnFor(warning, at) {
  if (warning?.key !== 'front-knee-in') return 0;
  const [x, , z] = at(`${warning.sides[0]}ToeBase`).map((v, i) => v - at(`${warning.sides[0]}Foot`)[i]), yaw = Math.atan2(x, z);
  return Math.abs(yaw) > Math.PI / 4 ? -Math.sign(yaw) * FOOT_AHEAD : 0;
}
const FOOT_AHEAD = 65 * Math.PI / 180;
/** [{ kind: 'arrow' | 'cross' | 'sole', limb, at: its middle, way, long: its half length }] in her stage. warning: { key, sides: her own limbs,
 *  'Left', 'Right' (in the tree the standing one) }; at(name): her bone there (effort.js stageBones). */
export function drawingOf(warning, at) {
  if (!warning) return [];
  const across = at('LeftUpLeg').map((v, i) => v - at('RightUpLeg')[i]); across[1] = 0;
  return warning.sides.flatMap((limb) => {
    // Out: level, to the little toe's side of the foot the knee belongs over; both knees or the standing one, away from her middle, whichever way she stands.
    const knee = at(`${limb}Leg`), out = warning.key === 'front-knee-in' ? outOf(limb, at) : unit(across.map((v) => (limb === 'Left' ? v : -v)));
    const arrow = (way, whole, gap = GAP) => ({ kind: 'arrow', limb, at: add(knee, way, CROSS + gap + whole / 2), way, long: whole / 2 }), cross = { kind: 'cross', limb, at: knee, way: [0, 1, 0], long: CROSS };
    // The foot beside that knee, on the side it comes from; the arrows along her leg.
    if (warning.key === 'tree-foot-knee') return [{ kind: 'sole', limb, at: add(knee, out, -.19), way: [0, -1, 0], long: SOLE }, ...['UpLeg', 'Foot'].map((end) => arrow(unit(at(limb + end).map((v, i) => v - knee[i])), SHORT, 0)), cross];
    return [arrow(out, ARROW), cross];
  });
}
/** Without the muscles of the legs warned about, so their glow does not swallow the arrow; every other muscle and every load as it was. */
export function stepBack(result, warning) {
  if (!result?.muscles || !warning) return result;
  const legs = warning.sides.flatMap((s) => ['髖', '膝', '踝'].map((j) => (s === 'Left' ? '左' : '右') + j));
  return { ...result, muscles: result.muscles.filter((m) => !legs.includes(m.joint)) };
}

// ---- drawing ----
/** Seconds: coming and going, one slow push along the arrow, her turning to the front; and how far (m) an arrow moves. */
export const FADE_S = .18, PUSH_S = 1.4, PUSH = .045, TURN_S = .5;
const MOST = 4, WHITE = .026; // the most marks at once; the white edge
const LOOK = {
  vertex: `attribute vec3 way; attribute vec3 what; varying vec2 vAt; varying vec3 vWhat; uniform float push;
void main() {
  vWhat = what; vec2 room = vec2(what.z, what.x < .5 ? ${HEAD.toFixed(3)} : what.z) + ${(WHITE * 1.5).toFixed(3)};
  // Flat to the phone, turned the way it points as it is seen.
  vec4 c = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.); vec2 d = normalize((modelViewMatrix * vec4(way, 0.)).xy + vec2(1e-5, 0.));
  vAt = position.xy * room; c.xy += d * (vAt.x + (what.x < .5 ? push : 0.)) + vec2(-d.y, d.x) * vAt.y; gl_Position = projectionMatrix * c; }`,
  fragment: `varying vec2 vAt; varying vec3 vWhat;
float bar(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
float arrow(vec2 p, float L) {
  const float W = ${HEAD.toFixed(3)}, H = ${(HEAD * 1.3).toFixed(4)}; p.y = abs(p.y);
  vec2 n = normalize(vec2(W, H)); return min(bar(p + vec2(H / 2., 0.), vec2(L - H / 2., W * .5)), max(dot(p - vec2(L, 0.), n), L - H - p.x)); }
float cross2(vec2 p) { vec2 r = vec2(p.x + p.y, p.x - p.y) * .70711, b = vec2(${(CROSS * 1.2).toFixed(3)}, .027); return min(bar(r, b), bar(r, b.yx)); }
float sole(vec2 p) { p /= ${(SOLE / .108).toFixed(3)};
  float a = length(p - vec2(-.075, 0.)) - .034, b = length(p - vec2(.025, 0.)) - .046, h = clamp(.5 + .5 * (a - b) / .07, 0., 1.), d = mix(a, b, h) - .07 * h * (1. - h);
  for (int i = 0; i < 4; i++) { float k = float(i) - 1.5; d = min(d, length(p - vec2(.092 - k * k * .006, k * .027)) - .0125); } return d * ${(SOLE / .108).toFixed(3)}; }
void main() {
  float d = vWhat.x < .5 ? arrow(vAt, vWhat.z) : vWhat.x < 1.5 ? cross2(vAt) : sole(vAt), soft = max(fwidth(d), 1e-5);
  float edge = 1. - smoothstep(${WHITE} - soft, ${WHITE}, d); if (edge < .01) discard;
  gl_FragColor = vec4(mix(vec3(1.), vWhat.x > 1.5 ? vec3(.17, .12, .22) : vec3(.80, .0, .36), 1. - smoothstep(-soft, 0., d)), edge * vWhat.y);
}`,
};
/** stage: her stage; model: the coach. update(warning, seconds, on): the warning that holds now (null: none), once a frame, the clock, and whether she is in a lesson (else it is gone at once). */
export function createWarningMarks({ stage, model, still = reducedMotion }) {
  const quad = new THREE.PlaneGeometry(2, 2), way = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3), what = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3);
  quad.setAttribute('way', way); quad.setAttribute('what', what);
  // Nothing of hers hides it: a knee pushed back is behind her other leg.
  const look = new THREE.ShaderMaterial({ uniforms: { push: { value: 0 } }, vertexShader: LOOK.vertex, fragmentShader: LOOK.fragment, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  const marks = new THREE.InstancedMesh(quad, look, MOST); marks.count = 0; marks.visible = false; marks.frustumCulled = false; marks.renderOrder = 23; marks.name = 'Yoga2Warning'; stage.add(marks);
  const at = stageBones(model, stage), m = new THREE.Matrix4(); let now = null, shown = 0, front = 0, last = null, drawn = [], turned = 0, disposed = false;
  return {
    marks,
    /** What is drawn now (checks). */
    get shown() { return drawn.map(({ kind, limb, way: w }) => ({ kind, limb, way: w })); },
    /** Her turn (radians) while it shows: to where the arrow goes across the screen; from her side out over the toes is depth, not seen. */
    facing: (turn) => { const k = front * front * (3 - 2 * front); return turn * (1 - k) + turned * k; },
    update(warning, seconds, on = true) {
      if (disposed) return; if (!on) { warning = now = null; shown = front = 0; } const dt = last === null ? 0 : Math.max(0, seconds - last); last = seconds;
      if (warning) { now = warning; const to = turnFor(warning, at), most = FOOT_AHEAD * dt / TURN_S; turned = front ? turned + Math.max(-most, Math.min(most, to - turned)) : to; } shown = Math.min(1, Math.max(0, shown + (warning ? dt : -dt) / FADE_S)); front = Math.min(1, Math.max(0, front + (warning ? dt : -dt) / TURN_S)); if (!shown && !warning) now = null;
      drawn = shown ? drawingOf(now, at) : []; marks.visible = drawn.length > 0; marks.count = drawn.length; if (!drawn.length) return;
      drawn.forEach((d, i) => { marks.setMatrixAt(i, m.makeTranslation(...d.at)); way.setXYZ(i, ...d.way); what.setXYZ(i, d.kind === 'cross' ? 1 : d.kind === 'sole' ? 2 : 0, shown, d.long); });
      marks.instanceMatrix.needsUpdate = way.needsUpdate = what.needsUpdate = true;
      look.uniforms.push.value = still() ? 0 : PUSH * (.5 - .5 * Math.cos(seconds / PUSH_S * 2 * Math.PI));
    },
    /** Its edges in the world, for the framing: not cut off by the screen's edge. */
    points() { return drawn.flatMap((d) => [-1, 1].map((k) => stage.localToWorld(new THREE.Vector3(...add(d.at, d.way, k * (d.long + (d.kind === 'arrow' ? PUSH : 0) + WHITE * 1.5)))))); },
    dispose() { if (disposed) return; disposed = true; marks.removeFromParent(); quad.dispose(); look.dispose(); marks.dispose(); },
  };
}
