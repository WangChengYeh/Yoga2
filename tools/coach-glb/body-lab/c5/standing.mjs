// Offline adapter. Reuse the reviewed C5 rig, including paired contact targets.
// The new standing surface fades out across both legs before deep contact.
import { prepareC5 } from './c5.mjs';

export function prepareStandingC5(model, prepare, original) {
  let mesh;
  model.traverse(o => { if (o.isSkinnedMesh && o.material.name === 'Body') mesh = o; });
  const {position:p,normal:n} = mesh.geometry.attributes;
  const rest = (rows, attr) => rows.flatMap(([i,...xyz]) => {
    const target = xyz.map(Math.fround);
    const start = [attr.getX(i),attr.getY(i),attr.getZ(i)];
    if (start.every((v,j) => v === target[j])) return [];
    return [{i,attr,target,start}];
  });
  const fields=[...rest(original.POSITION,p), ...rest(original.NORMAL,n)];
  function write(key) {
    for (const f of fields) f.attr.setXYZ(f.i,...f[key]);
    p.needsUpdate=n.needsUpdate=true;
  }
  let pose;
  try {
    write('target');
    pose=prepareC5(model,prepare);
  } finally { write('start'); }
  function drive(...args) {
    write('target');
    const result=pose(...args);
    const w=pose.stance;
    if (!w) return result;
    for (const f of fields) {
      const {attr,i,start,target}=f;
      for(let j=0;j<3;j++) attr.setComponent(i,j,attr.getComponent(i,j)+w*(start[j]-target[j]));
    }
    return result;
  }
  drive.reset=()=>{pose.reset();write('start');};
  return drive;
}
