// 穿衣服 (docs/MODULES.md; the person, 2026-12-18: 「Cosplay 館需要換衣服換褲子，…builder 可以拿一張照片，就可以換裝」): a garment is a
// picture of its cloth and a few lengths (src/outfits/), and it is put on whichever coach stands there. Her body is measured once:
// for every point how high it is, how far down the arm, left or right, front or back; a garment lies where its lengths say, over
// whatever is painted or modelled there, a little off the skin. So a top and trousers are changed each for itself, and nobody
// makes a picture for each coach. This module owns what the coach's cloth looks like; who wears what is outfit.js's.
import * as THREE from 'three';
import { bonesOf } from '../../show-kit/bones.js?v=0.20.115';

// Heights: 1 at the neck's joint, 0 at the hips' joints, −1 at the ankles. Along an arm: 0 at the shoulder, 1 at the wrist.
/** What every garment covers at least: the sports clothes the coaches come in. A shorter one is made as long as this. */
export const AT_LEAST = Object.freeze({ top: Object.freeze({ hem: .40, neck: .20, sleeve: 0 }), bottom: Object.freeze({ waist: .27, length: .32 }) });
const PLAIN = { top: { hem: .12, sleeve: 0, neck: .12, wide: .42, loose: 0 }, bottom: { waist: .28, length: .4, loose: 0 } };
/** A garment's lengths, whole and within what is allowed. */
export function fitted(kind, g = {}) {
  const at = { ...PLAIN[kind], ...g }, clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v)), least = AT_LEAST[kind];
  if (kind === 'top') return { hem: clamp(at.hem, .02, least.hem) /* lower it would go round each leg */, sleeve: clamp(at.sleeve, least.sleeve, 1), neck: clamp(at.neck, -.04, least.neck), wide: clamp(at.wide, .2, .6), loose: clamp(at.loose, 0, 1) };
  return { waist: clamp(at.waist, least.waist, .45), length: clamp(at.length, least.length, .97), loose: clamp(at.loose, 0, 1) };
}

const ARM = /^(Left|Right)(Arm|ForeArm|Hand)/; // and the bones the rig puts in beside them (LeftArmSlim, LeftForeArmHalf): left out, the upper arm is taken for trunk, and a top without sleeves gets some
/** Measures a coach (once): the attribute `wear` on each skinned mesh: height, along the arm, across (1: the shoulder's joint), facing front (1) or back (−1). */
export function measure(model) {
  const meshes = []; model.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); }); if (!meshes.length) return [];
  const names = new Map(Object.entries(bonesOf(model)).map(([n, b]) => [b, n])), m = new THREE.Matrix4(), v = new THREE.Vector3(), n = new THREE.Vector3(), X = new THREE.Vector3(), F = new THREE.Vector3(), turn = new THREE.Matrix3();
  for (const mesh of meshes) {
    if (mesh.geometry.attributes.wear) continue;
    // As the file's own pose has her, whatever she does now: a bone's place is in the inverse it was bound with.
    const { bones, boneInverses } = mesh.skeleton, at = {}; bones.forEach((b, i) => { const name = names.get(b); if (name) at[name] = new THREE.Vector3().setFromMatrixPosition(m.copy(boneInverses[i]).invert()); });
    if (!at.Neck || !at.LeftUpLeg || !at.RightUpLeg || !at.LeftArm || !at.RightArm || !at.LeftHand || !at.RightHand || !at.LeftFoot) continue;
    const hips = at.LeftUpLeg.clone().add(at.RightUpLeg).multiplyScalar(.5), up = at.Neck.clone().sub(hips), tall = up.length(); up.normalize();
    const left = at.LeftArm.clone().sub(at.RightArm); left.addScaledVector(up, -left.dot(up)); const wide = left.length() / 2; left.normalize(); const front = new THREE.Vector3().crossVectors(left, up), leg = hips.clone().sub(at.LeftFoot).dot(up);
    const legs = ['Left', 'Right'].map(s => { const from = at[`${s}UpLeg`], way = (at[`${s}Foot`] || at.LeftFoot).clone().sub(from); return { from, way, deep: -way.dot(up) }; });
    const arms = ['Left', 'Right'].map(s => { const from = at[`${s}Arm`], way = at[`${s}Hand`].clone().sub(from), long = way.length(); way.normalize(); return { from, way, long, over: up.clone().addScaledVector(way, -up.dot(way)).normalize() /* across the arm, however far it hangs in the file's pose */ }; });
    const { position, normal, skinIndex, skinWeight } = mesh.geometry.attributes, out = new Float32Array(position.count * 4), sleeve = new Float32Array(position.count), ways = new Float32Array(position.count * 3), arm = bones.map(b => ARM.test(names.get(b) || '')), head = bones.map(b => ({ Head: 1, Neck: .55 })[names.get(b)] || 0); turn.setFromMatrix4(mesh.bindMatrix);
    // Points in one place with a normal each (a seam of the file) move one way, or the cloth opens there.
    // (To a tenth of a millimetre, as whole numbers: written out as text it was half of what the clothes cost on the phone, issue 2148.)
    const place = new Int32Array(position.count), sums = [], xs = new Map(), tenth = q => Math.round(q * 1e4);
    for (let i = 0; i < position.count; i++) {
      const x = tenth(position.getX(i)), yz = tenth(position.getY(i)) * 2097152 + tenth(position.getZ(i)); let row = xs.get(x); if (!row) xs.set(x, row = new Map());
      let p = row.get(yz); if (p === undefined) { row.set(yz, p = sums.length); sums.push(new THREE.Vector3()); } place[i] = p; sums[p].add(n.fromBufferAttribute(normal, i));
    }
    for (const way of sums) way.normalize(); for (let i = 0; i < position.count; i++) sums[place[i]].toArray(ways, i * 3);
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix); n.fromArray(ways, i * 3).applyMatrix3(turn).normalize(); let held = 0, above = 0; for (let k = 0; k < 4; k++) { const b = skinIndex.getComponent(i, k), w = skinWeight.getComponent(i, k); if (arm[b]) held += w; above += w * head[b]; }
      const x = X.copy(v).sub(hips), high = x.dot(up), across = x.dot(left) / wide, a = arms[across > 0 ? 0 : 1], far = F.copy(v).sub(a.from).dot(a.way) / a.long;
      // The stock star sleeve runs across the arm in bind space. Surface normals
      // turn at the biceps and would stretch a single star into a column.
      sleeve[i] = F.copy(v).sub(a.from).addScaledVector(a.way, -far * a.long).dot(a.over) / tall;
      // What goes with the head is no shoulder (a cat's short neck); what stands far out behind is a tail, and wears nothing.
      const tail = x.dot(front) < -1.08 * wide; out[i * 4] = high >= 0 ? high / tall + .5 * Math.max(0, above - .45) : high / leg; out[i * 4 + 1] = tail ? 9 : Math.max(0, far) * THREE.MathUtils.smoothstep(held, .05, .6); // Down a leg: across that leg, the left one from 0 to 1, the right one from −1 to 0.
      const l = legs[across > 0 ? 0 : 1], down = -high / l.deep, off = F.copy(v).sub(l.from).addScaledVector(l.way, -Math.max(0, down)), aside = off.dot(left), own = (across > 0 ? 1 : -1) * .5 + Math.atan2(aside, Math.abs(off.dot(front)) + 1e-6) / Math.PI; // round the leg: its side seams are the cloth's edges, whatever the leg's width
      out[i * 4 + 2] = THREE.MathUtils.lerp(across, own, THREE.MathUtils.smoothstep(down, .02, .16)); out[i * 4 + 3] = n.dot(front);
    }
    mesh.geometry.setAttribute('sleeveCross', new THREE.BufferAttribute(sleeve, 1));
    mesh.geometry.setAttribute('wear', new THREE.BufferAttribute(out, 4)); mesh.geometry.setAttribute('wearOut', new THREE.BufferAttribute(ways, 3)); mesh.userData.wearUnit = tall / Math.cbrt(Math.abs(new THREE.Matrix4().copy(mesh.bindMatrix).determinant()) || 1); // her trunk's length in the mesh's own units
  }
  return meshes.filter(x => x.geometry.attributes.wear);
}

// One set of uniforms for all of a coach's materials: changing clothes is changing these, no shader is made again.
const NONE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); NONE.needsUpdate = true;
const CLOTH = `
uniform sampler2D topMap, bottomMap; uniform vec4 topCut, bottomCut; uniform vec3 worn; uniform vec2 shaped; uniform float uvBake; varying vec4 vWear;
// How far inside (more than 0) each garment a point is. topCut: hem, sleeve, how deep the neck, how wide; bottomCut: waist, length.
float inTop(vec4 w) { float neck = 1.03 - topCut.z * (1. - smoothstep(0., topCut.w, abs(w.z))) * (w.w > 0. ? 1. : .45); return w.y > .03 && topCut.y < .02 ? -1. : min(min(w.x - topCut.x, (topCut.y < .02 ? .03 : topCut.y) - w.y), mix(neck, 1.1, smoothstep(topCut.w, topCut.w + .12, abs(w.z))) - w.x); }
float inBottom(vec4 w) { return min(min(bottomCut.x - w.x, w.x + bottomCut.y), .04 - w.y); }
`;
function cloth(material, uniforms, unit) {
  if (!material || material.userData.wear) return; material.userData.wear = true; const before = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer); Object.assign(shader.uniforms, uniforms, { wearUnit: { value: unit } });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute float sleeveCross; attribute vec4 wear; attribute vec3 wearOut; uniform float wearUnit; uniform vec2 loose;${CLOTH}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vWear = wear; if (worn.z > .5 && wear.y > .06) vWear.w = sleeveCross * 7.; { // off the skin: the cloth's thickness, more where it is loose, most at its open end
        float t = worn.x * smoothstep(-.01, .03, inTop(wear)), b = worn.y * smoothstep(-.01, .03, inBottom(wear));
        float down = clamp((1. - wear.x) / max(1. - topCut.x, .1), 0., 1.), leg = clamp(-wear.x / max(bottomCut.y, .1), 0., 1.);
        // A garment with a shape of its own (a mask in its picture) lies on the skin: its edge is the mask's, not a row of points.
        transformed += wearOut * wearUnit * (1. - uvBake) * max(t * (.016 * (1. - shaped.x) + loose.x * .07 * down + loose.x * .05 * wear.y), b * (.009 * (1. - shaped.y) + loose.y * .09 * leg)); }`);
    // uvBake: drawn where it lies in its own picture, not where it stands: the garment goes into the GLB's texture (scripts/coach/bake-wear.mjs).
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_MAP\n if (uvBake > .5) gl_Position = vec4(vMapUv * 2. - 1., 0., 1.);\n#endif');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${CLOTH}
      // A picture's columns: front | back | sleeve for a top, front | back for trousers; shaped: after them, white where there is cloth: a top's front, then its back; the trousers'.
      vec4 onTop(vec4 w) { float n = 3. + 2. * shaped.x, v = clamp((w.x - topCut.x) / (1.05 - topCut.x), .004, .996), u = clamp(.5 + w.z * .42, .01, .99); vec3 arm = texture2D(topMap, vec2((2. + clamp(.5 + w.w * .45, .02, .98)) / n, clamp(1. - w.y / max(topCut.y, .05), .004, .996))).rgb; float on = smoothstep(.035, .06, w.y);
        return vec4(mix(texture2D(topMap, vec2((w.w > 0. ? u : 2. - u) / n, v)).rgb, arm, on), mix(1., mix(texture2D(topMap, vec2(((w.w > 0. ? 3. : 4.) + u) / n, v)).r, 1., on), shaped.x)); }
      vec4 onBottom(vec4 w) { float n = 2. + shaped.y, v = clamp((w.x + bottomCut.y) / (bottomCut.x + bottomCut.y), .004, .996), u = clamp(.5 + w.z * mix(.38, .5, smoothstep(.02, .16, -w.x)), .01, .99); return vec4(texture2D(bottomMap, vec2((w.w > 0. ? u : 2. - u) / n, v)).rgb, mix(1., texture2D(bottomMap, vec2((2. + u) / n, v)).r, shaped.y)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n {
        float t = inTop(vWear), b = inBottom(vWear), st = fwidth(t) + 1e-4, sb = fwidth(b) + 1e-4;
        vec4 pb = onBottom(vWear), pt = onTop(vWear);
        float onB = worn.y * smoothstep(-sb, sb, b) * smoothstep(.35, .65, pb.a), onT = worn.x * smoothstep(-st, st, t) * smoothstep(.35, .65, pt.a);
        // A seam along each edge that is cut straight, and the top's own shadow on the trousers.
        vec3 cb = pb.rgb * mix(mix(.80, 1., smoothstep(.006, .012, b)), 1., shaped.y), ct = pt.rgb * mix(mix(.80, 1., smoothstep(.006, .012, t)), 1., shaped.x);
        cb *= mix(1., mix(.82, 1., smoothstep(0., .05, topCut.x - vWear.x)), worn.x * (1. - shaped.x));
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, cb, onB), ct, onT);
        if (uvBake > 1.5) { gl_FragColor = vec4(1.); return; } // where her picture is used at all
        if (uvBake > .5) { vec3 c = clamp(diffuseColor.rgb / max(diffuse, vec3(1e-4)), 0., 1.); c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); gl_FragColor = vec4(c, max(onT, onB)); return; } }`);
  };
  material.customProgramCacheKey = () => `${key ? key.call(material) : ''}|wear-4`; material.needsUpdate = true;
}

/** A coach that can be dressed. wear(kind, { map, …lengths }) or wear(kind, null): as she came. The caller owns the pictures. */
export function createWear(model) {
  const u = { topMap: { value: NONE }, bottomMap: { value: NONE }, topCut: { value: new THREE.Vector4(0, 0, .1, .4) }, bottomCut: { value: new THREE.Vector4(.2, .4, 0, 0) }, worn: { value: new THREE.Vector3() }, shaped: { value: new THREE.Vector2() }, uvBake: { value: 0 }, loose: { value: new THREE.Vector2() } };
  // At once, before she is drawn: the shader is made with her, not when she changes (an iPhone takes seconds for one, and drops the 3D).
  for (const mesh of measure(model)) for (const m of [mesh.material].flat()) if (!/lash|brow|eye|hair|whisker/i.test(m?.name || '')) cloth(m, u, mesh.userData.wearUnit);
  return {
    /** On: what is drawn is the coach's own picture with the clothes in it, laid out flat (bake-wear.mjs); off: as always. */
    bake(on) { u.uvBake.value = on === 'used' ? 2 : on ? 1 : 0; },
    wear(kind, garment) {
      const top = kind === 'top';
      if (top) u.worn.value.z = garment?.id === 'star-tee' ? 1 : 0;
      u.worn.value[top ? 'x' : 'y'] = garment ? 1 : 0; u[`${kind}Map`].value = garment?.map || NONE; u.shaped.value[top ? 'x' : 'y'] = garment?.shaped ? 1 : 0; if (!garment) return;
      const g = fitted(kind, garment); if (top) u.topCut.value.set(g.hem, g.sleeve, g.neck, g.wide); else u.bottomCut.value.set(g.waist, g.length, 0, 0); u.loose.value[top ? 'x' : 'y'] = g.loose;
    },
  };
}
