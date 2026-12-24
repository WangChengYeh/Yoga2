// Put into the page by scripts/screen-pictures.mjs: from the camera the scene is drawn with, what stands before the coach and the mat.
let matSeen = null; // the mat as last looked at: from the same place it is not looked at again (its 25 rays through a whole beach take seconds)
window.__pictures = {
  async look() {
    const THREE = await import('three'), coach = window.__yoga2Coach?.(); if (!coach) return { her: [], mat: [] };
    let scene = coach; while (scene.parent) scene = scene.parent;
    // The camera of the next picture drawn (three tells the scene which one).
    const before = scene.onBeforeRender;
    const camera = await new Promise(ok => { const stop = setTimeout(() => { scene.onBeforeRender = before; ok(null); }, 5000);
      scene.onBeforeRender = function (renderer, s, cam, target) { before.apply(this, arguments); if (target) return; scene.onBeforeRender = before; clearTimeout(stop); ok(cam); }; });
    if (!camera) return { her: [], mat: [], none: 'nothing was drawn' };
    camera.updateMatrixWorld(); scene.updateMatrixWorld();
    const eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld), mat = scene.getObjectByName('Yoga2PracticeMat'), inside = (o, top) => { for (; o; o = o.parent) if (o === top) return true; return false; };
    const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    // Solid: seen, drawn with depth, not glass. Pets and people move about (skinned): not a thing of the place.
    const solid = []; scene.traverse(o => { if (!o.isMesh || o.isSkinnedMesh || !shown(o) || inside(o, coach) || (mat && inside(o, mat))) return;
      if ([o.material].flat().some(m => m && m.visible !== false && m.depthTest !== false && m.colorWrite !== false && !(m.transparent && m.opacity < .5))) solid.push(o); });
    const name = o => { const names = []; for (; o && o !== scene; o = o.parent) if (o.name) names.push(o.name); return names.slice(0, 2).join(' in ') || 'something without a name'; };
    const ray = new THREE.Raycaster(); ray.camera = camera;
    const by = p => { const way = p.clone().sub(eye), far = way.length() - .08; ray.set(eye, way.normalize()); ray.near = camera.near; ray.far = far; const hit = ray.intersectObjects(solid, false)[0]; return hit ? name(hit.object) : null; };
    const at = p => { const q = p.clone().project(camera); return [+q.x.toFixed(3), +q.y.toFixed(3)]; };
    const bone = n => { let b = null; coach.traverse(o => { if (o.isBone && o.name.endsWith(n) && (!b || o.name.length < b.name.length)) b = o; }); return b; };
    const her = ['Head', 'Spine2', 'Hips', 'LeftHand', 'RightHand', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'].map(part => ({ part, b: bone(part) })).filter(x => x.b).map(({ part, b }) => { const p = b.getWorldPosition(new THREE.Vector3()); return { part, at: at(p), by: by(p) }; });
    const from = mat && shown(mat) ? [mat.uuid, ...[...eye.toArray(), ...mat.getWorldPosition(new THREE.Vector3()).toArray()].map(v => Math.round(v * 20))].join() : null;
    const points = from && matSeen?.from === from ? matSeen.points : []; if (from && !points.length) { const box = new THREE.Box3().setFromObject(mat); for (const u of [.05, .275, .5, .725, .95]) for (const v of [.05, .275, .5, .725, .95]) { const p = new THREE.Vector3(box.min.x + (box.max.x - box.min.x) * u, box.max.y + .01, box.min.z + (box.max.z - box.min.z) * v); points.push({ at: at(p), by: by(p) }); } matSeen = { from, points }; }
    return { her, mat: points, eye: eye.toArray().map(v => +v.toFixed(2)), fov: +camera.fov?.toFixed(1) };
  },
};
