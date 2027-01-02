import { SPORT_BIND } from './sport01-bind.js?v=0.21.37';
import * as THREE from 'three';
import { LUNA_BEND } from './luna-bend-data.js?v=0.21.37';

// Luna's legs as they bend (issue 2949). Her model is the shape she stands in; bent, her seat, her knees and the inside of her thighs have shapes of
// their own, made by ChatGPT (tools/coach-glb/body-lab/c5: standing.mjs and c5.mjs, packed by scripts/luna-bend.mjs). This is the same working as
// there, in the App: how far her legs bend and open says how much of each. In 樹式, 深蹲 and 嬰兒式, where skin lies on skin, there is more, by the lesson.
// The points themselves are moved, a few thousand of them, and not morph targets: the tree alone would have needed 22 (issue 2940, a phone's memory).
const DEG = 180 / Math.PI, SIDES = ['Left', 'Right'], SQUAT = new Set(['y1-squat', 'y1-power-squat', 'y1-squat-strength']);
/** The knee's degrees at which skin lies on skin in full; it begins this many before. */
const MEETS = { 'y1-squat': 110, 'y1-child': 159, 'y1-tree': 163 }, BEFORE = 40, TREE_FROM = 70;
const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

let kept = null;
function data() {
  if (kept) return kept;
  const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer, points = (t) => new Uint16Array(bytes(t)), floats = (t) => new Float32Array(bytes(t)), mm = (t) => Float32Array.from(new Int16Array(bytes(t)), (n) => n / LUNA_BEND.unit / 1000);
  const whole = (o) => ({ at: points(o.at), to: floats(o.to) }), sides = (o, one) => SIDES.map((s) => one(o[s]));
  return kept = { position: whole(LUNA_BEND.position), normal: whole(LUNA_BEND.normal), bent: whole(LUNA_BEND.bent),
    contact: Object.fromEntries(Object.entries(LUNA_BEND.contact).map(([id, o]) => [id, sides(o, (c) => ({ at: points(c.at), by: mm(c.by) }))])),
    tree: sides(LUNA_BEND.tree, (t) => ({ at: points(t.at), degrees: t.degrees, by: t.by.map(mm) })) };
}

/** The mesh these shapes were made for, by the points they move: any other coach, an older Luna or a changed body has none. */
// #3088. Keep the local corrections in the restore set, including the UV splits.
const CREASE = [4642,4644,11604,11606,11471,4504,11481,4513,11462,4490];
const NEW_BODY = '4206ea8d';
const isSport = hash => hash === 'a9a4c40f' || hash === NEW_BODY;
const isC9 = hash => hash === 'f97d2f33' || isSport(hash);
const POINTS = 18606, PRINT = '69967b9a';
export function print(position) { let h = 0x811c9dc5; const words = new Uint32Array(position.array.buffer, position.array.byteOffset, position.array.length); for (const i of data().position.at) for (let c = 0; c < 3; c++) h = Math.imul(h ^ words[i * 3 + c], 0x01000193); return (h >>> 0).toString(16); }
function bodyOf(model) {
  let body = null; model.traverse((o) => { if (!body && o.isSkinnedMesh && [o.material].flat()[0]?.name === 'Body') body = o; });
  const p = body?.geometry.attributes.position; if (!p || p.count !== POINTS || p.itemSize !== 3 || p.isInterleavedBufferAttribute || !(p.array instanceof Float32Array)) return null;
  return body.geometry.userData.lunaBend || (print(p) === PRINT || isC9(print(p))) ? body : null;
}

/** What is needed of the mesh as loaded, once; a copy of her geometry (show-kit/twin.js) carries it along. */
function measured(geometry) {
  if (geometry.userData.lunaBend) return geometry.userData.lunaBend;
  const { position, normal, bent, contact, tree } = data(), P = geometry.attributes.position.array, N = geometry.attributes.normal.array;
  const own = (at, a) => { const o = new Float32Array(at.length * 3); at.forEach((i, k) => { for (let c = 0; c < 3; c++) o[k * 3 + c] = a[i * 3 + c]; }); return o; };
  // base: her points before any of the shapes, which were made on it; stands: from there to the shape she stands in, her model's own
  const p = P.slice(), n = N.slice(); put(p, position.at, position.to); put(n, normal.at, normal.to);
  const less = (a, b) => a.map((v, i) => v - b[i]), stands = { position: less(own(position.at, P), position.to), normal: less(own(normal.at, N), normal.to) };
  // Keep the outfit changes active even when the standing correction fades.
  geometry.userData.local3088 = print(geometry.attributes.position) === NEW_BODY;
  geometry.userData.sport01 = isSport(print(geometry.attributes.position));
  if (geometry.userData.sport01) {
    for (const [key, ref, live, neutral] of [['position',position,P,p],['normal',normal,N,n]]) {
      for (const [vertex,...old] of SPORT_BIND[key]) {
        const k = ref.at.indexOf(vertex);
        for (let c = 0; c < 3; c++) {
          const j = 3*vertex+c;
          stands[key][3*k+c] = old[c] - ref.to[3*k+c];
          neutral[j] += live[j] - old[c];
        }
      }
    }
  }
  const every = (lists) => Uint16Array.from(new Set(lists.flatMap((l) => [...l]))).sort(), at = every([position.at, bent.at, ...Object.values(contact).flat().map((c) => c.at), ...tree.map((t) => t.at)]), turned = every([normal.at, bent.at]);
  // C8 corrections are offsets from the unmodified C7 standing shape.
  const c8 = geometry.userData.lunaC8 || [];
  // Smooth the back of each raised shorts hem in bind space. Blend into
  // neighbouring vertices on both sides of the painted boundary.
  const hem = [[], []];
  if (c8.length) for (let i = 0; i < P.length; i += 3) {
    const x = P[i] * 1000, y = P[i+1] * 1000, z = P[i+2] * 1000;
    if (y < 600 || y > 754 || z > 0) continue;
    const right = x < 0;
    const d = Math.hypot((x - (right ? -48 : 36)) / 10, (y - 674) / 34, (z + (right ? 75 : 64)) / 10);
    const w = Math.exp(-.5*d*d);
    if (w > .01) hem[+right].push([i/3,w,...(right ? [-.38,-.72,.12] : [-.07,.75,.33])]);
  }
  const thighPad = [[], []];
  if (c8.length) for (let i = 0; i < P.length; i += 3) {
    const x = P[i] * 1000, y = P[i+1] * 1000, z = P[i+2] * 1000;
    const w = Math.exp(-.5 * (((Math.abs(x)-104)/25)**2 + ((y-525)/18)**2 + ((z+88)/20)**2));
    if (w > .01) thighPad[+(x<0)].push([i/3, w]);
  }
  const extra = [...c8, ...hem.flat(), ...thighPad.flat()].map(row => row[0]);
  if (geometry.userData.local3088) extra.push(...CREASE);
  const base = { position: { at: every([at,extra]), to: own(every([at,extra]), p) }, normal: { at: every([turned,extra]), to: own(every([turned,extra]), n) } };
  const size = bent.at.length, seat = new Float32Array(size), cap = new Float32Array(size), open = new Float32Array(size), side = new Uint8Array(size), move = new Float32Array(size * 6);
  for (let k = 0; k < size; k++) {
    const i = bent.at[k] * 3, [x, y, z] = bent.to.subarray(k * 6, k * 6 + 3), width = smooth((y - .48) / .1);
    seat[k] = smooth((-.043 - z) / .052) * smooth((y - .62) / .1) * smooth((.955 - y) / .084);
    cap[k] = smooth((y - .38) / .05) * smooth((.61 - y) / .07) * smooth((z + .06) / .055);
    open[k] = Math.max(smooth((Math.abs(x) - .04) / .05) * smooth((y - .54) / .12) * smooth((.945 - y) / .09), smooth((y - .395) / .06) * smooth((.816 - y) / .1) * smooth((.085 - Math.abs(x)) / .05));
    side[k] = x < 0 ? 1 : 0; for (let c = 0; c < 3; c++) { move[k * 6 + c] = (bent.to[k * 6 + c] - p[i + c]) * (c ? 1 : width); move[k * 6 + 3 + c] = bent.to[k * 6 + 3 + c] - n[i + c]; }
  }
  return geometry.userData.lunaBend = { thighPad, hem, c7: isC9(print(geometry.attributes.position)), base, stands, standAt: { position: position.at, normal: normal.at }, seat, cap, open, side, move };
}

function put(array, at, values) { for (let k = 0, j = 0; k < at.length; k++) { const i = at[k] * 3; array[i] = values[j++]; array[i + 1] = values[j++]; array[i + 2] = values[j++]; } }
function add(array, at, by, gain) { if (!gain) return; for (let k = 0, j = 0; k < at.length; k++) { const i = at[k] * 3; array[i] += by[j++] * gain; array[i + 1] += by[j++] * gain; array[i + 2] += by[j++] * gain; } }

const bodies = new WeakMap(), down = new THREE.Vector3(), turned = new THREE.Quaternion();
function partsOf(model) {
  if (bodies.has(model)) return bodies.get(model);
  const body = bodyOf(model), bones = {}; if (body) model.traverse((o) => { if (o.isBone) bones[o.name] ??= o; });
  const legs = SIDES.map((s) => ({ thigh: bones[`${s}UpLeg`], shin: bones[`${s}Leg`], foot: bones[`${s}Foot`], way: new THREE.Vector3(), low: new THREE.Vector3(), bend: 0, cap: 0 }));
  const parts = body && bones.Spine && legs.every((l) => l.thigh && l.shin && l.foot) ? { body, bones, legs, last: '' } : null;
  if (parts) measured(body.geometry); bodies.set(model, parts); return parts;
}

/** Her skin for the pose her bones stand in. lesson: its id; none in a show. bare: her points are the plain ones just now (withLunaBend). */
export function bendSkin(model, lesson = '', bare = false) {
  const parts = partsOf(model); if (!parts) return;
  const { legs, body, bones } = parts, { base, stands, seat, cap, open, side, move } = measured(body.geometry), { position, normal, bent, contact, tree } = data();
  // all in the frame of the pelvis, which both thighs and the spine hang from
  down.copy(bones.Spine.position).negate(); let lift = 0;
  for (const l of legs) {
    l.way.copy(l.shin.position).applyQuaternion(l.thigh.quaternion); l.low.copy(l.foot.position).applyQuaternion(turned.copy(l.thigh.quaternion).multiply(l.shin.quaternion));
    lift = Math.max(lift, l.way.angleTo(down) * DEG); l.bend = l.way.angleTo(l.low) * DEG; l.cap = smooth((l.bend - 25) / 34) * (1 - smooth((l.bend - 89) / 19));
  }
  const c7 = measured(body.geometry).c7; const sits = smooth((lift - 20) / 62), wide = smooth((legs[0].way.angleTo(legs[1].way) * DEG - 45) / 16), stood = (1 - wide) * (1 - smooth((Math.max(legs[0].bend, legs[1].bend, lift) - (c7 ? 33 : 16)) / (c7 ? 27 : 32)));
  const id = SQUAT.has(lesson) ? 'y1-squat' : lesson, meets = legs.map((l) => (contact[id] ? smooth((l.bend - MEETS[id] + BEFORE) / BEFORE) : 0)), folds = legs.map((l) => (id === 'y1-tree' && l.bend > TREE_FROM ? l.bend : 0));
  const gain = legs.map(l => smooth((l.bend - 15) / 7) * (1 - smooth((l.bend - 25) / 20)));
  const crease = id === 'y1-fold' ? smooth((lift - 50) / 40) : 0;
  const now = [crease, ...gain, sits, wide, stood, legs[0].cap, legs[1].cap, contact[id] ? id : '', ...meets, ...folds].join(), same = now === parts.last; if (same && !bare) return; parts.last = now;
  const P = body.geometry.attributes.position, N = body.geometry.attributes.normal, p = P.array, n = N.array;
  put(p, base.position.at, base.position.to); put(n, base.normal.at, base.normal.to);
  if (sits || wide || legs[0].cap || legs[1].cap) for (let k = 0; k < bent.at.length; k++) {
    const much = Math.max(seat[k] * sits, cap[k] * legs[side[k]].cap, open[k] * wide); if (!much) continue; const i = bent.at[k] * 3, j = k * 6; // the most of the three, never their sum
    for (let c = 0; c < 3; c++) { p[i + c] += much * move[j + c]; n[i + c] += much * move[j + 3 + c]; }
  }
  legs.forEach((l, s) => {
    if (meets[s]) add(p, contact[id][s].at, contact[id][s].by, meets[s]);
    // Separate the two medial calf faces as the left knee closes.
    if (id === "y1-child" && s === 0 && body.geometry.userData.lunaC8) p[11904 * 3 + 2] -= .0007 * meets[s];
    if (id === 'y1-squat' && meets[s]) for (const [i,w] of measured(body.geometry).thighPad[s]) {
      const f = w * meets[s] * (1 - smooth((l.bend - 111)/8));
      p[3*i+2] -= f * .0055;
    }
    if (folds[s]) for (const [i,w,x,y,z] of measured(body.geometry).hem[s]) {
      const f = .0016 * w * smooth((l.bend - 90) / 65);
      p[i*3] += f*x; p[i*3+1] += f*y; p[i*3+2] += f*z;
    }
    if (folds[s]) { const t = tree[s], angle = Math.min(l.bend, t.degrees.at(-1)), k = t.degrees.findIndex((d) => d >= angle), low = k ? t.degrees[k - 1] : TREE_FROM, share = (angle - low) / (t.degrees[k] - low); if (k) add(p, t.at, t.by[k - 1], 1 - share); add(p, t.at, t.by[k], share); }
  });
  add(p, position.at, stands.position, stood); add(n, normal.at, stands.normal, stood);
  if (body.geometry.userData.lunaC8) {
    for (const row of body.geometry.userData.lunaC8) {
      const weight = gain[row[1]];
      if (!weight) continue;
      const i = row[0] * 3;
      for (let a=0; a<3; a++) {
        p[i+a] += row[a+2]*weight;
        n[i+a] += row[a+5]*weight;
      }
      const len = Math.hypot(n[i],n[i+1],n[i+2]) || 1;
      for (let a=0; a<3; a++) n[i+a] /= len;
    }
  }
  if (body.geometry.userData.local3088) {
    // Pull the two corners of the painted edge together on the raised leg.
    for (let s=0;s<2;s++) if (folds[s]) {
      const w = smooth((folds[s]-100)/55);
      p[(s?4642:11604)*3+1] += .003*w;
      p[(s?4642:11604)*3+2] -= .008*w;
      const j=(s?4644:11606)*3;
      p[j] += (s?1:-1)*.006*w;
      p[j+1] += .001*w;
      p[j+2] -= .002*w;
    }
    if (crease) for (let i=4;i<CREASE.length;i++) {
      const k=3*CREASE[i], w=crease*(i<6 ? 1 : .45);
      // Feather the specular edge where the thigh meets the folded trunk.
      n[k] += (i%2 ? -1 : 1)*w*.21;
      n[k+1] += w*.12;
      const len=Math.hypot(n[k],n[k+1],n[k+2]);
      for(let c=0;c<3;c++) n[k+c] /= len;
    }
  }
  if (!same) P.needsUpdate = N.needsUpdate = true; // she holds still: nothing goes to the graphics card
}

/** 三角式: how far her lower arm goes out, radians. standing.mjs has .09: it held the hand 1.5 cm off the shin, which is to be under 1.2 (tests/pose-knowledge.test.js); at .06 it is on the shin, no point of it in the leg. */
const TRIANGLE = .06, ARMS = new Set(['y1-fold', 'y1-triangle', 'y1-cobra']);
const ease = smooth, axis = new THREE.Vector3(), all = new THREE.Quaternion(), own = new THREE.Quaternion();
/** Her arms where her new legs are: off the shin in 前彎 and 三角式, the elbows low in 眼鏡蛇式. Laid on the pose last. */
function bendArms(model, bones, lesson, motion) {
  if (!ARMS.has(lesson) || motion?.dance) return;
  const at = (o) => model.worldToLocal(o.getWorldPosition(new THREE.Vector3())), about = (o, x, y, z, by) => {
    model.getWorldQuaternion(all); o.parent.getWorldQuaternion(own).invert().multiply(all); o.quaternion.premultiply(all.setFromAxisAngle(axis.set(x, y, z).applyQuaternion(own), by)); o.updateMatrixWorld(true); };
  // In low cobra the palms settle first, then the chest rises and the elbows open.
  const cobra = lesson === 'y1-cobra';
  const handZ = () => (at(bones.LeftHand).z + at(bones.RightHand).z) / 2;
  const anchor = cobra ? handZ() : 0;
  const low = cobra ? ease((.245 - at(bones.LeftArm).y) / .05) : 0;
  const lift = cobra ? ease((.44 - at(bones.LeftArm).y) / .133) * ease((at(bones.LeftArm).y - .205) / .077) : 0;
  if (low || lift) about(bones.Spine, 1, 0, 0, .004 * low - .18 * lift);
  for (const side of ['Right', 'Left']) {
    const upper = bones[`${side}Arm`], lower = bones[`${side}ForeArm`], wrist = bones[`${side}Hand`], shoulder = at(upper), elbow = at(lower), hand = at(wrist), hip = at(bones[`${side}UpLeg`]);
    if (lesson === 'y1-fold') about(lower, 1, 0, 0, -.156 * (ease((hip.y + .15 - hand.y) / .19) * ease((hand.y - hip.y + .59) / .16) + .38 * ease((hip.y - hand.y - .46) / .12)));
    else if (lesson === 'y1-triangle') about(upper, 1, 0, 0, -TRIANGLE * ease((hip.y + .11 - hand.y) / .16) * ease((hand.y - hip.y + .33) / .16));
    else {
      const across = elbow.clone().sub(shoulder).normalize().cross(new THREE.Vector3(side === 'Left' ? 1 : -1, 0, 0)).normalize(); about(upper, across.x, across.y, across.z, .28 * ease((.33 - shoulder.y) / .105));
      const now = at(lower), before = at(wrist).sub(now).normalize(), to = hand.sub(now).normalize(), round = before.clone().cross(to); if (round.lengthSq() > 1e-10) { round.normalize(); about(lower, round.x, round.y, round.z, before.angleTo(to) * .72); }
      if (lift) about(upper, 1, 0, 0, .067 * lift);
      if (low || lift) about(lower, 1, 0, 0, .058 * low * ease((.174 - shoulder.y) / .017) + .245 * lift);
      if (lift) about(wrist, 1, 0, 0, -.13 * lift);
    }
  }
  // floorPose plants both hands before the elbow correction. Restore that
  // support point along the mat while the palms carry the body.
  if (cobra && motion?.floor?.on) {
    const hip = bones.Hips, shift = (anchor - handZ()) * ease(motion.floor.on);
    const target = at(hip); target.z += shift;
    hip.position.copy(hip.parent.worldToLocal(model.localToWorld(target)));
    hip.updateMatrixWorld(true);
  }
}

// A vertex shared by both legs used to give the first thigh in its skin
// slots the pelvis's share first. A switch of slot order across the seam
// pulled two neighbours 29 mm apart in tree. Average the four influences
// in bind space so UV duplicates receive the same answer.
export function joinSeams(mesh) {
  if (!mesh.geometry.userData.lunaBend) return;
  const {position:p, skinWeight:w, skinIndex:k} = mesh.geometry.attributes;
  const collect = (inside, radius) => {
    const points = [];
    for (let i=0;i<p.count;i++) {
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      if (inside(x,y,z,radius*3)) points.push({i,x,y,z});
    }
    const updates=[];
    for (const {i,x,y,z} of points) {
      const mix=inside(x,y,z,0);
      if (!mix) continue;
      const weights=new Map();
      for (const q of points) {
        const dist=((q.x-x)**2+(q.y-y)**2+(q.z-z)**2)/(radius*radius);
        if (dist>9) continue;
        const f=Math.exp(-.5*dist);
        for (let l=0;l<4;l++) {
          const bone=k.getComponent(q.i,l);
          weights.set(bone,(weights.get(bone)||0)+f*w.getComponent(q.i,l));
        }
      }
      const sum=[...weights.values()].reduce((a,b)=>a+b);
      for (const [bone,value] of weights) weights.set(bone,mix*value/sum);
      for (let l=0;l<4;l++) {
        const bone=k.getComponent(i,l);
        weights.set(bone,weights.get(bone)+(1-mix)*w.getComponent(i,l));
      }
      const top=[...weights].sort((a,b)=>b[1]-a[1]).slice(0,4);
      updates.push([i,top]);
    }
    for (const [i,top] of updates) {
      const sum=top.reduce((s,t)=>s+t[1],0);
      for (let l=0;l<4;l++){
        k.setComponent(i,l,top[l]?.[0]??0);
        w.setComponent(i,l,(top[l]?.[1]??0)/sum);
      }
    }
  };
  const taper=(d,r)=>1-smooth(d/r);
  // Front of the neck and folds at the armpits, away from the head seam.
  collect((x,y,z,m)=>taper(Math.hypot(Math.abs(x)-.010,y-1.386,z-.016)-.003-m,.010),.004);
  collect((x,y,z,m)=>taper(Math.hypot(Math.abs(x)-.152,y-1.207,z-.023)-.010-m,.025),.006);
  // Shorts inseam, then the band below the chest.
  collect((x,y,z,m)=>taper(Math.abs(x)-.010-m,.037)*taper(Math.abs(y-.808)-.013-m,.026)*taper(Math.abs(z+.029)-.115-m,.029)*taper(-z-.125-m-.010*taper(Math.abs(x)-.018,.008),.035),.010);
  collect((x,y,z,m)=>taper(Math.abs(Math.abs(x)-.079)-.006-m,.033)*taper(Math.abs(y-1.11)-.005-m,.020)*taper(Math.abs(z-.096)-.006-m,.018),.003);
}

// Taper the rear deltoid into the triceps when the arm folds (City Flow).
// The envelope starts beyond the elbow's own 110 mm correction.
function upperArm(body, joint, axis) {
  const {position, normal} = body.geometry.attributes, rows = [], v = new THREE.Vector3();
  function amount(offset) {
    const t = offset.dot(axis), r = offset.clone().addScaledVector(axis, -t);
    return .25 * Math.exp(-.5 * ((t - .178) / .032) ** 2) * smooth((.010 - r.z) / .044)
      * smooth((.100 - r.length()) / .026) * smooth((t - .110) / .025) * smooth((.244 - t) / .036);
  }
  for (let i = 0; i < position.count; i++) {
    const at = new THREE.Vector3().fromBufferAttribute(position, i);
    v.copy(at).sub(joint);
    const t = v.dot(axis);
    if (t <= .110 || t >= .244) continue;
    const scale = amount(v);
    if (scale < .0001) continue;
    const radial = v.clone().addScaledVector(axis, -t), gradient = new THREE.Vector3();
    for (const c of ['x','y','z']) {
      const a = v.clone(), b = v.clone();
      a[c] += .00001; b[c] -= .00001;
      gradient[c] = (amount(a) - amount(b)) / .00002;
    }
    rows.push({ i, at, radial, scale, gradient, n:new THREE.Vector3().fromBufferAttribute(normal, i) });
  }
  let last = 0;
  return angle => {
    const gain = smooth((angle - 55) / 78);
    if (gain === last) return false;
    last = gain;
    for (const { i, at, radial, scale, gradient, n } of rows) {
      const k = gain * scale;
      v.copy(at).addScaledVector(radial, -k);
      position.setXYZ(i, v.x, v.y, v.z);
      // Inverse transpose for x' = x - k(x) radial(x).
      v.copy(n);
      if (gain) {
        v.addScaledVector(gradient, gain * n.dot(radial) / (1 - k - gain * gradient.dot(radial)));
        v.addScaledVector(axis, -k * v.dot(axis)).normalize();
      }
      normal.setXYZ(i, v.x, v.y, v.z);
    }
    return true;
  };
}

// Forearm flare and the hollow just above it, in the transverse direction.
// Keep this strip off the inner contact fold and the biceps correction.
function elbowSides(body, joint, axis) {
  const { position, normal } = body.geometry.attributes, v = new THREE.Vector3(), rows = [];
  const bell = (x, width) => Math.exp(-.5 * (x / width) ** 2);
  function amount(offset) {
    const t = offset.dot(axis), y = offset.y - axis.y*t, z = offset.z - axis.z*t;
    const strip = smooth((.008-z)/.014) * smooth((t+.098)/.044) * smooth((.109-t)/.025);
    return strip * (smooth((y-.007)/.022) * (.0035*bell(t-.054,.022) - .004*bell(t+.004,.024))
      + smooth((-y-.016)/.023) * .003*bell(t-.087,.027));
  }
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position,i).sub(joint);
    if (v.lengthSq() > .016) continue;
    const by = amount(v);
    if (Math.abs(by)<.00001) continue;
    const gradient=new THREE.Vector3();
    for (const c of ['x','y','z']) {
      const a = v.clone(), b = v.clone();
      a[c] += .00001; b[c] -= .00001;
      gradient[c] = (amount(a) - amount(b)) / .00002;
    }
    rows.push({i,by,y:position.getY(i),gradient,n:new THREE.Vector3().fromBufferAttribute(normal,i)});
  }
  let last=0;
  return angle=>{
    const gain=smooth((angle-14)/33)*(1-smooth((angle-54)/15));
    if(gain===last)return false;
    last=gain;
    for(const {i,by,y,gradient,n} of rows){
      position.setY(i,y+gain*by);
      v.copy(n);
      if (gain) v.addScaledVector(gradient,-gain*n.y/(1+gain*gradient.y)).normalize();
      normal.setXYZ(i,v.x,v.y,v.z);
    }
    return true;
  };
}

// Ease the corner where the back of the neck meets the trapezius during
// overhead reaches. Fade to zero before the hairline and the head seam.
function nape(body, bones) {
  const {position:p, normal:n}=body.geometry.attributes, rows=[];
  const depth=(x,y,z)=>.0033 * Math.exp(-.5*((x/.029)**2+((y-1.346)/.022)**2))
    * smooth((-z-.038)/.029)*smooth((1.389-y)/.021);
  const h=.00001, v=new THREE.Vector3();
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i), d=depth(x,y,z);
    if(d<.000005)continue;
    const gradient=new THREE.Vector3(depth(x+h,y,z)-depth(x-h,y,z),
      depth(x,y+h,z)-depth(x,y-h,z),depth(x,y,z+h)-depth(x,y,z-h)).divideScalar(2*h);
    rows.push({i,z,d,gradient,normal:new THREE.Vector3().fromBufferAttribute(n,i)});
  }
  let last=0;
  const height=side=>bones[side+'ForeArm'].matrixWorld.elements[13]-bones[side+'Arm'].matrixWorld.elements[13];
  return dancing=>{
    const gain=dancing?smooth((Math.max(height('Left'),height('Right'))-.045)/.14):0;
    if(last===gain)return false;
    last=gain;
    for(const {i,z,d,gradient,normal} of rows){
      p.setZ(i,z-gain*d);
      v.copy(normal);
      if(gain)v.addScaledVector(gradient,gain*normal.z/(1-gain*gradient.z)).normalize();
      n.setXYZ(i,v.x,v.y,v.z);
    }
    return true;
  };
}

// Street Crown, 80.4 s. The front of the biceps stood out where the elbow's
// half-joint stops. Taper that ridge in the bind frame, in metres, on both arms.
// Keep the normal in step with z' = z - gain * depth (inverse transpose).
function elbowPatch(body, bones, side) {
  const fore = bones[side + 'ForeArm'], hand = bones[side + 'Hand'], arm = bones[side + 'Arm'];
  const bind = bone => body.skeleton.boneInverses[body.skeleton.bones.indexOf(bone)]?.clone().invert();
  const a = bind(arm), f = bind(fore);
  if (!a || !f || !hand) return () => false;
  const joint = new THREE.Vector3().setFromMatrixPosition(f);
  const axis = new THREE.Vector3().setFromMatrixPosition(a).sub(joint).normalize();
  const upper = upperArm(body,joint,axis), sides=elbowSides(body,joint,axis);
  const { position, normal } = body.geometry.attributes, v = new THREE.Vector3(), rows = [];
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).sub(joint);
    const t = v.dot(axis), front = v.z - t * axis.z;
    if (v.lengthSq() > .012 || front <= .008) continue;
    const u = Math.min(1, (front - .008) / .036);
    const sigma = t < .038 ? .0105 : .020;
    const bell = .0085 * Math.exp(-.5 * ((t - .038) / sigma) ** 2);
    const depth = bell * smooth(u);
    if (depth < .00001) continue;
    const dz = bell * 6 * u * (1 - u) / .036;
    const slope = -depth * (t - .038) / (sigma * sigma) - dz * axis.z;
    rows.push({ i, z: position.getZ(i), n: new THREE.Vector3().fromBufferAttribute(normal, i), depth,
      gradient: axis.clone().multiplyScalar(slope).addScaledVector(new THREE.Vector3(0, 0, 1), dz) });
  }
  let last = 0;
  return dancing => {
    const angle = dancing ? fore.position.angleTo(v.copy(hand.position).applyQuaternion(fore.quaternion)) * DEG : 0;
    // Leave straight arms and the contact fold of a deeply bent elbow alone.
    const gain = smooth((angle - 10) / 35) * (1 - smooth((angle - 45) / 24));
    const changed=upper(angle), rounded=sides(angle);
    if (gain === last) return changed || rounded;
    last = gain;
    for (const { i, z, n, depth, gradient } of rows) {
      position.setZ(i, z - gain * depth);
      v.copy(n);
      if (gain) v.addScaledVector(gradient, gain * n.z / (1 - gain * gradient.z)).normalize();
      normal.setXYZ(i, v.x, v.y, v.z);
    }
    return true;
  };
}

/** prepare() makes her pose function (rig.js). Hers with these shapes; any other coach's as it is. */
export function withLunaBend(model, prepare) {
  const parts = partsOf(model); if (!parts) return prepare();
  const { base } = measured(parts.body.geometry), { bent } = data(), g = parts.body.geometry, p = g.attributes.position.array, n = g.attributes.normal.array;
  const plain = () => { put(p, base.position.at, base.position.to); put(n, base.normal.at, base.normal.to); };
  for (const a of [g.attributes.position, g.attributes.normal]) a.setUsage(THREE.DynamicDrawUsage);
  // what rig.js works out once (the skin at the hips, the knees' weights, her size) was measured by ChatGPT on the bent surface
  plain(); prepareSkin(p);
  let pose; try { pose = prepare(); } finally { plain(); parts.last = ''; bendSkin(model); }
  const patches = [...SIDES.map(side => elbowPatch(parts.body, parts.bones, side)), nape(parts.body, parts.bones)];
  const bending = (time, lesson = 'reach', motion = null) => {
    plain(); // rig.js reads her skin as it poses her: without the shapes of the frame before
    pose(time, lesson, motion); model.updateMatrixWorld(true); bendSkin(model, lesson, true); bendArms(model, parts.bones, lesson, motion);
    for (const patch of patches) if (patch(motion?.dance)) g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  };
  return Object.assign(bending, pose);
}
/** The same arms for her frame (watch/luna-frame.js), which has her bones and not her skin. */
export function lunaArms(root) { const bones = {}; root.traverse((o) => { if (o.isBone) bones[o.name] ??= o; }); return (lesson, motion) => { root.updateMatrixWorld(true); bendArms(root, bones, lesson, motion); }; }

// Use the same calibration surface when constructing the compact comparison rig.
function prepareSkin(p) {
  const { bent } = data();
  for (let k = 0; k < bent.at.length; k++) {
    if (bent.to[k * 6 + 1] < .97) p.set(bent.to.subarray(k * 6, k * 6 + 3), bent.at[k] * 3);
  }
}
export function calibrationPosition(geometry) {
  const p = geometry.attributes.position;
  if (!geometry.userData.lunaC8 || p.count !== POINTS || !isC9(print(p))) return p;
  const copy = p.clone(), { position } = data();
  put(copy.array, position.at, position.to);
  prepareSkin(copy.array);
  return copy;
}
