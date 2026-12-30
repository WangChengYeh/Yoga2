// Offline adapter. Reuse the reviewed C5 rig, including paired contact targets.
// The new standing surface fades out across both legs before deep contact.
import { prepareC5 } from './c5.mjs';

export function prepareStandingC5(model, prepare, original, treeSweep) {
  let mesh;
  model.traverse((o) => {
    if (o.isSkinnedMesh && o.material.name === 'Body') mesh = o;
  });
  const { position: p, normal: n } = mesh.geometry.attributes;
  const rest = (rows, attr) =>
    rows.flatMap(([i, ...xyz]) => {
      const target = xyz.map(Math.fround);
      const start = [attr.getX(i), attr.getY(i), attr.getZ(i)];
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
  function arms(lesson) {
    if (!['y1-fold', 'y1-triangle', 'y1-cobra'].includes(lesson)) return;
    const ease = (x) => {
      const t = Math.min(1, Math.max(0, x));
      return t * t * (3 - 2 * t);
    };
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
        turn(upper, [1, 0, 0], -0.09 * gain);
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
      }
    }
  }
  function drive(...args) {
    write('target');
    restoreArms();
    const result = pose(...args);
    arms(args[1]);
    const w = pose.stance;
    if (!w) return result;
    for (const f of fields) {
      const { attr, i, start, target } = f;
      for (let j = 0; j < 3; j++) attr.setComponent(i, j, attr.getComponent(i, j) + w * (start[j] - target[j]));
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
