import { SPORT_BIND } from '../../../../src/coach/lesson/sport01-bind.js';
import { print } from '../../../../src/coach/lesson/luna-bend.js';
import { applyC9 } from '../c9/pose.mjs';
// Offline adapter. Reuse the reviewed C5 rig, including paired contact targets.
// The new standing surface fades out across both legs before deep contact.
import { prepareC5 } from './c5.mjs';

export function prepareStandingC5(model, prepare, original, treeSweep) {
  let mesh;
  model.traverse((o) => {
    if (o.isSkinnedMesh && o.material.name === 'Body') mesh = o;
  });
  const { position: p, normal: n } = mesh.geometry.attributes;
  const rows = mesh.geometry.userData.lunaC8;
  const base = rows && p.array.slice(), normals = rows && n.array.slice();
  // Compare against the same upper body in both the standing and bent poses.
  const local3088 = print(p) === "73dae97f";
  const sport = local3088 || print(p) === "a9a4c40f";
  mesh.geometry.userData.sport01 = sport;
  const offsets = (key) => new Map(sport ? SPORT_BIND[key].map(([i,...v]) => [i,v]) : []);
  const positions = offsets("position"), normalsJ4 = offsets("normal");
  const rest = (rows, attr) =>
    rows.flatMap(([i, ...xyz]) => {
      const target = xyz.map(Math.fround);
      const start = [attr.getX(i), attr.getY(i), attr.getZ(i)];
      const source = (attr === p ? positions : normalsJ4).get(i);
      if (source) for (let j=0; j<3; ++j) target[j] += start[j] - source[j];
      if (start.every((v, j) => v === target[j])) return [];
      return [{ i, attr, target, start }];
    });
  const fields = [...rest(original.POSITION, p), ...rest(original.NORMAL, n)];
  function write(key) {
    for (const f of fields) f.attr.setXYZ(f.i, ...f[key]);
    p.needsUpdate = n.needsUpdate = true;
  }
  let pose;
  try {
    write('target');
    pose = prepareC5(model, prepare, treeSweep);
  } finally {
    write('start');
  }
  // Apply only to the offline candidate. Retain the source bone translations.
  const bone = (name) => model.getObjectByName(name);
  const point = (o) => model.worldToLocal(o.getWorldPosition(model.position.clone()));
  const armRest = [];
  function restoreArms() {
    for (const [o, q] of armRest) o.quaternion.copy(q);
    armRest.length = 0;
  }
  function turn(o, axis, radians) {
    armRest.push([o, o.quaternion.clone()]);
    const q = model.getWorldQuaternion(model.quaternion.clone());
    const local = o.parent.getWorldQuaternion(q.clone()).invert().multiply(q);
    const u = model.position
      .clone()
      .set(...axis)
      .applyQuaternion(local);
    o.quaternion.premultiply(q.setFromAxisAngle(u, radians));
    o.updateMatrixWorld(true);
  }
  function arms(lesson, motion) {
    if (!['y1-fold', 'y1-triangle', 'y1-cobra'].includes(lesson)) return;
    const ease = (x) => {
      const t = Math.min(1, Math.max(0, x));
      return t * t * (3 - 2 * t);
    };
    const cobra = rows && lesson === 'y1-cobra';
    const handZ = () => (point(bone('LeftHand')).z + point(bone('RightHand')).z)/2;
    const anchor = cobra ? handZ() : 0;
    const y = point(bone('LeftArm')).y;
    const prone = cobra ? ease((.245-y)/.05) : 0;
    const lift = cobra ? ease((.44-y)/.133)*ease((y-.205)/.077) : 0;
    if (prone || lift) turn(bone("Spine"),[1,0,0],.004*prone-.18*lift);
    for (const side of ['Right', 'Left']) {
      const sign = side === 'Left' ? 1 : -1;
      const upper = bone(side + 'Arm'),
        lower = bone(side + 'ForeArm'),
        wrist = bone(side + 'Hand');
      const shoulder = point(upper),
        elbow = point(lower),
        hand = point(wrist),
        hip = point(bone(side + 'UpLeg'));
      if (lesson === 'y1-fold') {
        const gain = ease((hip.y + 0.15 - hand.y) / 0.19) * ease((hand.y - hip.y + 0.59) / 0.16);
        const clearance = gain + 0.38 * ease((hip.y - hand.y - 0.46) / 0.12);
        turn(lower, [1, 0, 0], -0.156 * clearance);
      } else if (lesson === 'y1-triangle') {
        const gain = ease((hip.y + 0.11 - hand.y) / 0.16) * ease((hand.y - hip.y + 0.33) / 0.16);
        turn(upper, [1, 0, 0], -(rows ? .06 : .09) * gain);
      } else {
        const low = ease((0.33 - shoulder.y) / 0.105);
        const across = elbow
          .clone()
          .sub(shoulder)
          .normalize()
          .cross(model.position.clone().set(sign, 0, 0))
          .normalize();
        turn(upper, across.toArray(), 0.28 * low);
        const now = point(lower);
        const before = point(wrist).sub(now).normalize();
        const dir = hand.clone().sub(now).normalize();
        const axis = before.clone().cross(dir);
        if (axis.lengthSq() > 1e-10) turn(lower, axis.normalize().toArray(), before.angleTo(dir) * 0.72);
        if (lift) turn(upper,[1,0,0],.067*lift);
        if (prone || lift) turn(lower,[1,0,0],.058*prone*ease((.174-shoulder.y)/.017)+.245*lift);
        if (lift) turn(wrist,[1,0,0],-.13*lift);
      }
    }
    if (cobra && motion?.floor?.on) {
      const hip=bone('Hips'), target=point(hip);
      target.z += (anchor-handZ()) * ease(motion.floor.on);
      hip.position.copy(hip.parent.worldToLocal(model.localToWorld(target)));
      hip.updateMatrixWorld(true);
    }
  }
  function drive(...args) {
    if (rows) { p.array.set(base); n.array.set(normals); }
    write('target');
    restoreArms();
    const result = pose(...args);
    arms(args[1],args[2]);
    const w = pose.stance;

    for (const f of fields) {
      const { attr, i, start, target } = f;
      for (let j = 0; j < 3; j++) attr.setComponent(i, j, attr.getComponent(i, j) + w * (start[j] - target[j]));
    }
    applyC9({ p,n,base,rows,bends:pose.bends,lesson:args[1],smooth:x=>{const t=Math.min(1,Math.max(0,x));return t*t*(3-2*t);} });
    if (local3088) {
      const ease = t => t<=0 ? 0 : t>=1 ? 1 : t*t*(3-2*t);
      if (args[1] === 'y1-tree') {
        for (const [side, i, j] of [[0,11604,11606],[1,4642,4644]]) {
          const f = .001*ease((pose.bends[side]-100)/55);
          p.setXYZ(i,p.getX(i),p.getY(i)+3*f,p.getZ(i)-8*f);
          p.setXYZ(j,p.getX(j)+(side?6:-6)*f,p.getY(j)+11*f,p.getZ(j)-2*f);
        }
      }
      if (args[1] === 'y1-fold' && pose.lift>50) {
        for (const [a,b,k] of [[11471,4504,1],[11481,4513,.45],[11462,4490,.45]]) {
          const f = k*ease((pose.lift-50)/40);
          for (const i of [a,b]) {
            const x=n.getX(i)+(i===a ? .21 : -.21)*f, y=n.getY(i)+.12*f, z=n.getZ(i), l=Math.hypot(x,y,z);
            n.setXYZ(i,x/l,y/l,z/l);
          }
        }
      }
    }
    return result;
  }
  drive.reset = () => {
    restoreArms();
    pose.reset();
    write('start');
    model.updateMatrixWorld(true);
  };
  return drive;
}
