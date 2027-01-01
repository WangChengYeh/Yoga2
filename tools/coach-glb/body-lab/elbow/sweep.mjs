// Probe the dance rig, not a pre-rendered silhouette. Compare the same bones
// with and without the local elbow displacement, in 3D before projection.
import { Vector3 } from 'three';
import { loadCharacter } from '../../../../tests/helpers/character.js';
import { prepareStandingCoach } from '../../../../src/coach/lesson/rig.js';
import nightclub from '../../../../src/shows/nightclub.js';
import { songDanceAt } from '../../../../src/show-kit/dance-party.js';

const model = await loadCharacter(), pose = prepareStandingCoach(model);
const song = nightclub.songs.find(s => s.id === 'street-crown');
const dance = t => songDanceAt(song, t, 'luna').d;
const draw = d => { pose(0, 'reach', { armAngle: .14, lean: 0, depth: 0, dance: d }); model.updateMatrixWorld(true); };
let body;
model.traverse(o => { if (o.isSkinnedMesh && o.material.name === 'Body') body = o; });
const p = body.geometry.attributes.position, original = p.clone(), index = body.geometry.index.array;
const v = () => new Vector3(), a = v(), b = v(), n = v(), m = v();
function region(side) {
  const fore = model.getObjectByName(side+'ForeArm'), hand = model.getObjectByName(side+'Hand');
  const center = v().setFromMatrixPosition(body.skeleton.boneInverses[body.skeleton.bones.indexOf(fore)].clone().invert());
  const faces = [], points = new Set(), before = [], after = [];
  for (let i = 0; i < index.length; i += 3) {
    const f = Array.from(index.subarray(i, i+3));
    if (!f.some(j => a.fromBufferAttribute(p,j).distanceTo(center) < .11)) continue;
    faces.push(f);
    for (const j of f) { points.add(j); before[j] = v(); after[j] = v(); }
  }
  const bins = Array.from({length:181}, () => ({n:0, mm:0, low:1, high:1, cos:1}));
  const cross = (out, x, i, j, k) => out.crossVectors(a.subVectors(x[j],x[i]), b.subVectors(x[k],x[i]));
  const stats = { side, faces:faces.length, samples:0, maxMM:0, minRatio:1, maxRatio:1, minCos:1, failures:0 };
  function measure(label) {
    stats.samples++;
    const angle = fore.position.angleTo(a.copy(hand.position).applyQuaternion(fore.quaternion))*180/Math.PI;
    const bin = bins[Math.round(angle)]; bin.n++;
    for (const j of points) {
      body.applyBoneTransform(j, before[j].fromBufferAttribute(original,j));
      body.applyBoneTransform(j, after[j].fromBufferAttribute(p,j));
      bin.mm = Math.max(bin.mm, before[j].distanceTo(after[j])*1000);
    }
    for (const [i,j,k] of faces) {
      cross(n,before,i,j,k); cross(m,after,i,j,k);
      const area = n.length();
      if (!(area >= 1e-12)) throw new Error('Invalid source triangle '+[label,side,i,j,k]);
      const ratio = m.length()/area, cos = m.dot(n)/(area*m.length());
      bin.low = Math.min(bin.low,ratio); bin.high = Math.max(bin.high,ratio); bin.cos = Math.min(bin.cos,cos);
      if (cos < stats.minCos) { stats.minCos = cos; stats.worst = [label,angle,i,j,k]; }
      stats.minRatio = Math.min(stats.minRatio,ratio); stats.maxRatio = Math.max(stats.maxRatio,ratio);
      if (!(cos>0 && ratio>=.5 && ratio<=2)) stats.failures++;
    }
  }
  return { measure, stats, bins };
}
const regions = ['Right','Left'].map(region);
function check(d,label) { draw(d); for (const r of regions) r.measure(label); }
for (let i = 0; i/30 < song.duration; i++) check(dance(i/30), 'frame '+i);
const d = dance(80.4);
for (let degrees=0; degrees<=180; degrees++) for(let roll=0;roll<360;roll++) {
  const x=degrees*Math.PI/180, t=roll*Math.PI/180;
  const arm = {u:[1,0,0], f:[Math.cos(x), Math.sin(x)*Math.cos(t), Math.sin(x)*Math.sin(t)], p:[0,-1,0], hand:'flat'};
  d.arms = { left:[[arm,1,1,1]], right:[[arm,1,1,1]] };
  check(d,[degrees,roll]);
}
for (const {stats,bins} of regions) {
  stats.maxMM = Math.max(...bins.map(b => b.mm));
  console.error(JSON.stringify(stats));
  if (stats.failures || bins.some(b => !b.n || !(b.mm <= 9))) process.exitCode = 1;
  console.log(JSON.stringify({stats,bins}));
}
