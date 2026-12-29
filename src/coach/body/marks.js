// 受力點和用力的肌肉畫在她身上 (the person, 2026-12-23: 「我們的body simulator, 可以指出受力點？」「要」「有施力肌肉？」「文字遠遠看不到！」).
// What the body simulator (simulator.js) worked out for the pose, seen from across the mat, no words:
//   著力點: a blue circle with a white rim at each hand, foot, knee, … that rests on the mat; its AREA is its share of her weight.
//   用力的肌肉: her skin glows there, 輕 yellow, 中 orange, 重 deep red, and the harder it works the larger and the more solid the
//     patch is, so it reads without telling red from green. A muscle on her far side shows through her, dim.
// It is Luna in this pose, held still; it measures nobody. Marks on her body, not a card over the picture (docs/MODULES.md 「畫面的原則」).
import * as THREE from 'three';
import { bonesOf } from '../../show-kit/bones.js?v=0.20.140';

// ---- what is shown (no 3D: tests/body-marks.test.js) ----
/** The parts of one limb are one circle, where their loads' middle is. */
export const LIMBS = Object.freeze({ LeftHand: 'LeftHand', LeftHandMiddle1: 'LeftHand', RightHand: 'RightHand', RightHandMiddle1: 'RightHand', LeftFoot: 'LeftFoot', LeftToeBase: 'LeftFoot',
  RightFoot: 'RightFoot', RightToeBase: 'RightFoot', LeftLeg: 'LeftLeg', RightLeg: 'RightLeg', Hips: 'Hips', Spine2: 'Spine2', Head: 'Head' });
/** A circle's radius (m) when it carries all of her; one carrying less than LOAD_AT % is not drawn. */
export const LOAD_RADIUS = .175, LOAD_AT = 3, MUSCLE_AT = 11, MUSCLE_GONE = 5, SAME_SIDES = 3 /* percent: left and right this near each other do the same */;
export const radiusOf = (percent) => LOAD_RADIUS * Math.sqrt(Math.max(0, percent) / 100);
/** { limb: { at, percent } } from a result of simulate(); none while she lies folded on her own legs (simulator.js simulate). */
export function loadPoints(result) {
  const out = {}; if (result?.folded) return out;
  for (const c of result?.contacts || []) {
    const l = out[LIMBS[c.bone]] ||= { at: [0, 0, 0], percent: 0 }, all = l.percent + c.percent;
    if (all > 0) l.at = l.at.map((v, i) => (v * l.percent + c.at[i] * c.percent) / all); l.percent = all;
  }
  for (const k of Object.keys(out)) if (out[k].percent < LOAD_AT) delete out[k];
  return out;
}
/** { 'Left 股四頭肌': percent } from a result of simulate(): the trunk's muscles are both sides', but one side's where the joint names it (左腰: a side bend).
 *  lit(key): it glows already. One begins at MUSCLE_AT and stays until it is under MUSCLE_GONE: her breathing moves many between 5 and 10 %, and at one limit they came and went by themselves. */
export function workingMuscles(result, lit = () => false) {
  const out = {};
  for (const m of result?.muscles || []) {
    if (m.percent < MUSCLE_GONE || !REGIONS[m.muscle]) continue;
    for (const side of m.joint.startsWith('左') ? ['Left'] : m.joint.startsWith('右') ? ['Right'] : ['Left', 'Right']) { const k = `${side} ${m.muscle}`; if (m.percent >= (m.muscle === '脛前肌' ? 24 : MUSCLE_AT) || lit(k)) out[k] = Math.max(out[k] || 0, Math.min(100, m.percent)); }
  }
  // Both sides do the same and one alone would glow: from before (a step out of the show had loaded that leg) it goes out, and one that reaches MUSCLE_AT lights the other with it.
  const now = k => (result?.muscles || []).reduce((most, m) => (k.endsWith(` ${m.muscle}`) && (k.startsWith('Left') ? !m.joint.startsWith('右') : !m.joint.startsWith('左')) ? Math.max(most, m.percent) : most), 0);
  for (const k of Object.keys(out)) { const other = k.startsWith('Left') ? k.replace('Left', 'Right') : k.replace('Right', 'Left'); if (other in out || out[k] - now(other) >= SAME_SIDES) continue; if (out[k] < MUSCLE_AT) delete out[k]; else if (now(other) >= MUSCLE_GONE) out[other] = Math.min(100, now(other)); }
  return out;
}

// ---- where each muscle lies ----
// An oval from one joint to another, as the file's own pose has her: from, to: its ends (0 the first joint, 1 the second); face: which
// way it looks (front, back, out from her middle, in, or a mix), round: how far round the limb it goes to each side (degrees);
// on: the bones whose skin it can be. Worked out from the bones, so any coach has them, and nothing is written into a GLB.
const leg = (from, to, face, round = 85, on = ['UpLeg', 'Leg']) => ({ a: 'UpLeg', b: 'Leg', from, to, face, round, on }), shin = (from, to, face, round = 80) => ({ a: 'Leg', b: 'Foot', from, to, face, round, on: ['Leg'] });
const arm = (from, to, face, round = 85, on = ['Arm']) => ({ a: 'Arm', b: 'ForeArm', from, to, face, round, on }), fore = (face) => ({ a: 'ForeArm', b: 'Hand', from: -.05, to: .85, face, round: 90, on: ['ForeArm'] });
const trunk = (from, to, face, near, far, on = ['Hips', 'Spine', 'Spine1', 'Spine2']) => ({ a: 'Hips', b: 'Neck', from, to, face, near, far, on }); // near, far: across, 0 her middle, 1 her shoulder's joint
const HIP = ['UpLeg', 'Hips'], SHOULDER = ['Arm', 'Shoulder'];
export const REGIONS = Object.freeze({
  股四頭肌: leg(.02, 1.04, { front: 1, out: .25 }), 腿後肌群: leg(.08, 1.04, { back: 1 }), 內收肌: leg(-.04, .72, { in: 1, front: .35 }, 70),
  臀大肌: leg(-.42, .3, { back: 1, out: .15 }, 85, HIP), 臀中肌: leg(-.5, .2, { out: 1, back: .1 }, 75, HIP), 髂腰肌: leg(-.36, .24, { front: 1 }, 65, HIP),
  小腿後側: shin(-.03, .78, { back: 1 }, 90), 脛前肌: shin(0, .88, { front: 1, out: .5 }, 65),
  三角肌前束: arm(-.22, .72, { front: 1, out: .4 }, 90, SHOULDER), 三角肌中束: arm(-.22, .74, { out: 1, front: .3 }, 110, SHOULDER), 肱二頭肌: arm(.1, 1.05, { front: 1 }), 肱三頭肌: arm(.05, 1.05, { back: 1 }),
  前臂屈肌: fore({ palm: 1 }), 前臂伸肌: fore({ palm: -1 }),
  豎脊肌: trunk(-.05, 1, { back: 1 }, -.04, .46), 腹直肌: trunk(-.05, .64, { front: 1 }, -.08, .44), 腹斜肌: trunk(.02, .62, { out: 1, front: .55 }, .22, 1.25),
  背闊肌: trunk(.22, .88, { back: 1, out: .5 }, .2, 1.25), 胸大肌: trunk(.56, .97, { front: 1 }, 0, 1.05, ['Spine1', 'Spine2', 'Shoulder']),
  頸後肌群: { a: 'Neck', b: 'Head', from: -.5, to: 1.6, face: { back: 1 }, round: 90, on: ['Neck'] }, 頸前肌群: { a: 'Neck', b: 'Head', from: -.4, to: 1.3, face: { front: 1 }, round: 90, on: ['Neck'] },
});
const PLACES = ['Left', 'Right'].flatMap((side) => Object.entries(REGIONS).map(([muscle, r]) => ({ key: `${side} ${muscle}`, side, ...r })));
/** Every place a muscle can glow, 'Left 股四頭肌' and so on: the shader's order. */
export const MUSCLES = Object.freeze(PLACES.map((p) => p.key));
const step = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b);

/** For each point of a skinned mesh the (at most four) muscles under it: { index, share } as four each, or null: none of her body is in it. */
export function musclesUnder(mesh, names) {
  const { bones, boneInverses } = mesh.skeleton, m = new THREE.Matrix4(), J = {};
  bones.forEach((b, i) => { const n = names.get(b); if (n) J[n] = new THREE.Vector3().setFromMatrixPosition(m.copy(boneInverses[i]).invert()); });
  if (!['Hips', 'Neck', 'Head', 'LeftArm', 'RightArm', 'LeftUpLeg', 'RightUpLeg', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'].every((n) => J[n])) return null;
  const up = J.Neck.clone().sub(J.Hips).normalize(), left = J.LeftArm.clone().sub(J.RightArm); left.addScaledVector(up, -left.dot(up)); const wide = left.length() / 2; left.normalize();
  const front = new THREE.Vector3().crossVectors(left, up), hips = J.LeftUpLeg.clone().add(J.RightUpLeg).multiplyScalar(.5);
  // The rig's own helpers ('LeftArmSlim', 'LeftLegHalf', coach/lesson/rig.js) count as the bone they are named after.
  const places = PLACES.map((p, index) => {
    const of = (n) => J[p.side + n] || J[n], A = of(p.a), B = of(p.b); if (!A || !B) return null;
    const way = B.clone().sub(A), long = way.length(); way.normalize(); const k = p.side === 'Left' ? 1 : -1, limb = p.a === 'Arm' || p.a === 'ForeArm';
    // Out of an arm is up its top (it hangs or it is held out: away from her middle, square to the arm); a palm's way is its own bones'.
    const out = left.clone().multiplyScalar(k); if (limb) out.add(up); out.addScaledVector(way, -out.dot(way)).normalize();
    const face = new THREE.Vector3(), { front: f = 0, back = 0, out: o = 0, in: inner = 0, palm = 0 } = p.face; face.addScaledVector(front, f - back).addScaledVector(out, o - inner);
    if (palm) { const H = J[`${p.side}Hand`], i = J[`${p.side}HandIndex1`], q = J[`${p.side}HandPinky1`]; face.copy(i && q ? i.clone().sub(H).cross(q.clone().sub(H)).multiplyScalar(k) : front).multiplyScalar(palm); }
    face.addScaledVector(way, -face.dot(way)).normalize();
    return { ...p, index, A, way, long, face, k, bones: new Set(bones.flatMap((b, i) => { const n = names.get(b)?.replace(/Slim$|Half$|Inner$/, ''); return n && p.on.some((x) => n === p.side + x || n === x) ? [i] : []; })) };
  }).filter(Boolean);
  const { position, normal, skinIndex, skinWeight } = mesh.geometry.attributes, index = new Float32Array(position.count * 4), share = new Float32Array(position.count * 4);
  const v = new THREE.Vector3(), x = new THREE.Vector3(), n = new THREE.Vector3(), turn = new THREE.Matrix3().setFromMatrix4(mesh.bindMatrix); let any = false;
  // Which places each bone's skin can be, looked up once: asked point by point and place by place it was a third of a second on the phone (issue 2148).
  const mine = bones.map((b, i) => places.filter((p) => p.bones.has(i))), none = [], at = [0, 0, 0, 0], held4 = [0, 0, 0, 0];
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix); if (x.copy(v).sub(hips).dot(front) < -wide) continue; // that far behind her: a tail (阿橘), no muscle of a person's
    let top = 0, main = 0, all = 0; for (let j = 0; j < 4; j++) { at[j] = skinIndex.getComponent(i, j); held4[j] = skinWeight.getComponent(i, j); all += held4[j]; if (held4[j] > top) { top = held4[j]; main = j; } }
    // One bone holds nearly all of a point: only its places can hold .3 of it.
    const those = all - top < .29 ? mine[at[main]] || none : places; if (!those.length) continue;
    n.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize(); const found = [];
    for (const p of those) {
      let held = 0; for (let j = 0; j < 4; j++) if (held4[j] && p.bones.has(at[j])) held += held4[j]; if (held < .3) continue;
      x.copy(v).sub(p.A); const t = x.dot(p.way) / p.long; if (t < p.from || t > p.to) continue;
      // 1 in the oval's middle, 0 at its edge: along it, and round the limb; the trunk is no tube: across it, where the skin looks its way.
      const flat = p.far !== undefined, along = (2 * t - p.from - p.to) / (p.to - p.from);
      const round = flat ? (2 * p.k * x.dot(left) / wide - p.near - p.far) / (p.far - p.near) : Math.acos(THREE.MathUtils.clamp(x.addScaledVector(p.way, -t * p.long).normalize().dot(p.face), -1, 1)) * THREE.MathUtils.RAD2DEG / p.round;
      const w = (1 - (Math.abs(along) ** 2.4 + Math.abs(round) ** 2.4) ** (1 / 2.4)) * step(held, .3, .6) * (flat ? step(n.dot(p.face), -.05, .3) : 1); if (w > .02) found.push([w, p.index]);
    }
    found.sort((a, b) => b[0] - a[0]).slice(0, 4).forEach(([w, at], j) => { index[i * 4 + j] = at; share[i * 4 + j] = w; any = true; });
  }
  return any ? { index, share } : null;
}

// ---- drawing ----
const GLOW = {
  vertex: `#include <common>\n#include <skinning_pars_vertex>
attribute vec4 muscleAt, muscleShare; uniform float work[${MUSCLES.length}]; uniform float lift; varying float vGlow; varying float vWork;
void main() {
  #include <skinbase_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  // The hardest one here counts. Harder: its oval is larger.
  vec4 w = vec4(work[int(muscleAt.x)], work[int(muscleAt.y)], work[int(muscleAt.z)], work[int(muscleAt.w)]);
  vec4 edge = .2 * (1. - smoothstep(vec4(.08), vec4(.45), w)); vec4 g = smoothstep(edge, edge + .16, muscleShare) * step(.001, w), h = g * (w + .001);
  float top = max(max(h.x, h.y), max(h.z, h.w)); vGlow = max(max(g.x, g.y), max(g.z, g.w)); vWork = top / max(vGlow, .001);
  vec4 mv = modelViewMatrix * vec4(transformed, 1.); gl_Position = projectionMatrix * mv;
  mv.z += lift; vec4 near = projectionMatrix * mv; gl_Position.z = near.z / near.w * gl_Position.w; // over her clothes, not in them
}`,
  fragment: `uniform float strength, behind; varying float vGlow; varying float vWork;
void main() {
  // 輕 under .2, 中 to .4, 重 above (simulator.js level): yellow, orange, deep red, each darker than the last.
  vec3 c = mix(vec3(1., .80, .10), vec3(1., .42, .0), smoothstep(.14, .26, vWork)); c = mix(c, vec3(.80, .04, .05), smoothstep(.32, .46, vWork));
  float a = vGlow * strength * mix(.72, .92, smoothstep(.1, .4, vWork));
  // On her far side: stripes, seen through her.
  if (behind > .5) a *= smoothstep(-.35, .05, sin((gl_FragCoord.x + gl_FragCoord.y) * 6.2832 / behind)); if (a < .01) discard;
  gl_FragColor = vec4(c, a);
}`,
};
const LOAD = {
  vertex: `attribute float ring; varying vec2 vAt; varying float vRing;
void main() { vAt = position.xy; vRing = ring; vec4 c = modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.); float r = length(instanceMatrix[0].xyz);
  c.xy += position.xy * r; gl_Position = projectionMatrix * c; }`,
  fragment: `varying vec2 vAt; varying float vRing;
void main() {
  float d = length(vAt), r = 1. - d, soft = fwidth(d) * 1.2, rim = vRing; if (r < 0.) discard;
  float white = smoothstep(0., soft, r) , blue = smoothstep(rim * .45, rim * .45 + soft, r), inside = rim > .38 ? 0. : smoothstep(rim * 1.5, rim * 1.5 + soft, r); // a small one is a full dot
  vec3 c = mix(vec3(1.), vec3(.0, .32, .95), blue); float a = white * mix(.95, .3, inside); gl_FragColor = vec4(c, a);
}`,
};
const LIMB_NAMES = Object.freeze([...new Set(Object.values(LIMBS))]);
/** How long (s) a mark takes to come most of the way to what was worked out. */
export const EASE_S = .22;

/** stage: her stage; model: the coach. update(result, seconds): what simulate() gave (null: nothing shown, at once), once a frame, and the clock. */
export function createBodyMarks({ stage, model }) {
  const group = new THREE.Group(); group.name = 'Yoga2BodyMarks'; group.visible = false; stage.add(group);
  // through: what shows through her from her far side. Not the back of her neck: from the front its stripes lay on her chin.
  const work = { value: new Float32Array(MUSCLES.length) }, through = { value: new Float32Array(MUSCLES.length) }, stripe = { value: 14 }, owned = [];
  const glow = (far) => { const m = new THREE.ShaderMaterial({ uniforms: { work: far ? through : work, strength: { value: far ? .6 : 1 }, behind: far ? stripe : { value: 0 }, lift: { value: far ? 0 : .03 } }, vertexShader: GLOW.vertex, fragmentShader: GLOW.fragment,
    transparent: true, depthWrite: false, toneMapped: false, side: far ? THREE.DoubleSide : THREE.FrontSide, depthFunc: far ? THREE.GreaterDepth : THREE.LessEqualDepth }); owned.push(m); return m; };
  const nearSide = glow(false), farSide = glow(true), names = new Map(Object.entries(bonesOf(model)).map(([n, b]) => [b, n])), skins = [];
  model.traverse((o) => { if (o.isSkinnedMesh && !/lash|brow|eye|hair|teeth|gum|tongue|lip/i.test([o.material].flat()[0]?.name || '')) skins.push(o); });
  for (const skin of skins) {
    const under = musclesUnder(skin, names); if (!under) continue;
    // Her own points and her own skeleton, only the triangles with a muscle under them: nothing of hers is changed or copied.
    const src = skin.geometry, g = new THREE.BufferGeometry(), ids = [], at = src.index ? (i) => src.index.getX(i) : (i) => i, n = src.index ? src.index.count : src.attributes.position.count;
    for (let i = 0; i < n; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2); if (under.share[a * 4] > 0 || under.share[b * 4] > 0 || under.share[c * 4] > 0) ids.push(a, b, c); }
    for (const k of ['position', 'skinIndex', 'skinWeight']) g.setAttribute(k, src.attributes[k]);
    g.setAttribute('muscleAt', new THREE.BufferAttribute(under.index, 4)); g.setAttribute('muscleShare', new THREE.BufferAttribute(under.share, 4)); g.setIndex(ids); owned.push(g);
    for (const [material, order] of [[farSide, 18], [nearSide, 19]]) { const mesh = new THREE.SkinnedMesh(g, material); mesh.bind(skin.skeleton, skin.bindMatrix); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.name = 'Yoga2Muscles'; mesh.userData.on = skin; group.add(mesh); }
  }
  const quad = new THREE.PlaneGeometry(2, 2), ring = new THREE.InstancedBufferAttribute(new Float32Array(LIMB_NAMES.length), 1); quad.setAttribute('ring', ring);
  const circle = new THREE.ShaderMaterial({ vertexShader: LOAD.vertex, fragmentShader: LOAD.fragment, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  const loads = new THREE.InstancedMesh(quad, circle, LIMB_NAMES.length); loads.count = 0; loads.frustumCulled = false; loads.renderOrder = 21; loads.name = 'Yoga2Loads'; group.add(loads); owned.push(quad, circle, loads);
  const shown = LIMB_NAMES.map(() => ({ at: null, percent: 0 })), m = new THREE.Matrix4(); let disposed = false, last = null, lit = {}, worked = null;
  // Worked out twice a second; between, each circle goes with its limb: its place is kept from her bone, along the mat. Down to the mat her feet go half a metre in a second, and their circles stayed behind on the bare mat.
  const bones = bonesOf(model), under = new THREE.Vector3(), bone = (n) => { if (!bones[n]) return [0, 0, 0]; const { x, z } = stage.worldToLocal(bones[n].getWorldPosition(under)); return [x, 0, z]; };
  return {
    group, loads,
    /** What is drawn now (checks): { loads: { limb: percent }, muscles: { key: 0–1 } }. */
    get shown() { return { loads: Object.fromEntries(LIMB_NAMES.map((n, i) => [n, shown[i].percent]).filter(([, p]) => p > .5)), muscles: Object.fromEntries(MUSCLES.map((n, i) => [n, work.value[i]]).filter(([, p]) => p > .005)) }; },
    update(result, seconds) {
      if (disposed) return; const dt = last === null ? 0 : Math.max(0, seconds - last), k = 1 - Math.exp(-dt / EASE_S); last = seconds;
      if (!result) { if (group.visible) { group.visible = false; lit = {}; work.value.fill(0); for (const s of shown) s.percent = 0; } return; }
      const points = loadPoints(result), muscles = lit = workingMuscles(result, (k) => k in lit), fresh = result.contacts !== worked; let count = 0, any = false; worked = result.contacts;
      shown.forEach((s, i) => {
        const to = points[LIMB_NAMES[i]], b = to || s.by ? bone(LIMB_NAMES[i]) : null; if (to && (fresh || !s.to)) s.to = to.at.map((v, j) => v - b[j]);
        if (to) s.by = s.by && s.percent > .5 ? s.by.map((v, j) => v + (s.to[j] - v) * k) : [...s.to]; if (s.by) s.at = s.by.map((v, j) => v + b[j]);
        s.percent += ((to?.percent || 0) - s.percent) * k; if (s.percent <= .5 || !s.at) return;
        const r = radiusOf(s.percent); m.makeScale(r, r, r).setPosition(s.at[0], s.at[1], s.at[2]); loads.setMatrixAt(count, m); ring.setX(count++, Math.min(.5, .022 / r));
      });
      loads.count = count; loads.instanceMatrix.needsUpdate = ring.needsUpdate = true;
      MUSCLES.forEach((n, i) => { const v = work.value[i] + ((muscles[n] || 0) / 100 - work.value[i]) * k; work.value[i] = v < .005 ? 0 : v; any ||= v >= .005; through.value[i] = /頸後肌群/.test(n) ? 0 : work.value[i]; });
      for (const c of group.children) if (c !== loads) c.visible = any && c.userData.on.visible;
      group.visible = any || count > 0;
    },
    /** The circles' edges in the world, for the framing: a circle is not cut off by the screen's edge. */
    points() {
      if (!group.visible) return []; const out = [];
      for (const s of shown) if (s.percent > .5) { const r = radiusOf(s.percent) + .01; for (const [x, y, z] of [[r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r]]) out.push(stage.localToWorld(new THREE.Vector3(s.at[0] + x, s.at[1] + y, s.at[2] + z))); }
      return out;
    },
    dispose() { if (disposed) return; disposed = true; group.removeFromParent(); for (const o of owned) o.dispose(); },
  };
}

export const MARKS_KEY = 'yoga2.bodyMarks';
/** 「受力點和肌肉」 in the menu: on until the person turns it off, and remembered. */
export function rememberSwitch(input, storage) {
  if (!input) return () => true;
  let store = storage; try { store ??= globalThis.localStorage; if (store?.getItem(MARKS_KEY) === 'off') input.checked = false; } catch { /* blocked: on, until the page closes */ }
  input.addEventListener('change', () => { try { store?.setItem(MARKS_KEY, input.checked ? 'on' : 'off'); } catch { /* blocked */ } });
  return () => input.checked;
}
