// The upper arm's outline with the arms raised, as the front camera sees it (the person, 2026-12-21 #1544 「手臂粗細怪怪的」,
// 晨光山式 on the iPhone: the half of the upper arm next to the shoulder stood out fat, with a step halfway to the elbow).
// In slices 1 cm apart along the upper arm's bone from 3 cm past the shoulder joint to 3 cm before the elbow: how far the skin
// that follows the arm reaches from the bone to the outer side and to the inner side, in the picture's plane (x, y).
// profile: both per slice (m). step: the largest change of either side between slices 2 cm apart (mm): a smooth arm
// changes a few mm, the step was over 10. taper: the widest slice over the slice 3 cm before the elbow.
import * as THREE from 'three';
export function raisedArm(model, pose, { lesson = 'y1-morning-sun', time = 12 } = {}) {
  pose(time, lesson); model.updateMatrixWorld(true);
  const bone = (n) => { let b; model.traverse((o) => { if (o.isBone && o.name.endsWith(n) && (!b || o.name.length < b.name.length)) b = o; }); return b; };
  const out = {};
  for (const side of ['Left', 'Right']) {
    const a = bone(side + 'Arm').getWorldPosition(new THREE.Vector3()), e = bone(side + 'ForeArm').getWorldPosition(new THREE.Vector3());
    const ax = new THREE.Vector2(e.x - a.x, e.y - a.y), length = ax.length(); ax.normalize(); const across = new THREE.Vector2(-ax.y, ax.x).multiplyScalar(side === 'Left' ? -1 : 1); // towards her outer side
    const n = Math.floor((length - .06) / .01), outer = new Array(n).fill(0), inner = new Array(n).fill(0), v = new THREE.Vector3();
    model.traverse((mesh) => {
      if (!mesh.isSkinnedMesh) return; const names = mesh.skeleton.bones.map((b) => b.name), { position, skinIndex, skinWeight } = mesh.geometry.attributes;
      const arm = new Set(names.map((x, i) => (new RegExp(side + '(Arm|ForeArm|Shoulder|ArmSlim)$').test(x) ? i : -1)).filter((i) => i >= 0)); if (!arm.size) return;
      for (let i = 0; i < position.count; i++) {
        let w = 0; for (let k = 0; k < 4; k++) if (arm.has(skinIndex.getComponent(i, k))) w += skinWeight.getComponent(i, k); if (w < .5) continue;
        mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld); const dx = v.x - a.x, dy = v.y - a.y, t = dx * ax.x + dy * ax.y, d = dx * across.x + dy * across.y;
        // each slice takes the points within 1.5 cm of it along the arm (the mesh's rings are about 2 cm apart)
        for (let s = Math.max(0, Math.ceil((t - .03 - .015) / .01)); s < n && .03 + s * .01 <= t + .015; s++) { if (d > outer[s]) outer[s] = d; if (-d > inner[s]) inner[s] = -d; }
      }
    });
    let step = 0; for (let s = 2; s < n; s++) step = Math.max(step, Math.abs(outer[s] - outer[s - 2]), Math.abs(inner[s] - inner[s - 2]));
    const width = outer.map((o, s) => o + inner[s]);
    out[side] = { step: +(step * 1000).toFixed(1), taper: +(Math.max(...width) / width[n - 1]).toFixed(2), outer: outer.map((x) => +(x * 1000).toFixed(0)), inner: inner.map((x) => +(x * 1000).toFixed(0)) };
  }
  return out;
}
