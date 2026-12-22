// 夜市's venue: the old street at night of the Avatar fighter demo (venues/street/build.js: seven
// shop fronts with tiled roofs, carved doors, signs, lanterns, two stalls, pagodas far off), the
// street seen again down both side ends, a dusk sky with the moon, fog, the moonlight key light.
// Ported from WangChengYeh/Avatar demo/fighter.js lines 36–45 @ fdd5300.
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildStreet, TEX, MODELS } from './street/build.js?v=0.19.153';
import { disposeTree } from '../show-kit/dispose.js?v=0.19.153';

export default {
  id: 'street', name: '夜市',
  assets: Object.freeze({ tex: TEX, models: MODELS }),
  async build({ THREE, renderer, quality }) {
    const group = new THREE.Group(); group.name = 'Yoga2VenueStreet';
    const low = quality === 'low';
    const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
    const glow = (o) => new THREE.MeshBasicMaterial({ toneMapped: false, ...o });
    // The sky: the demo's gradient background, as a dome that the fog does not touch.
    const skyTex = tex(16, 512, (g, w, h) => { const k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, '#0b1030'); k.addColorStop(0.55, '#3a2a62'); k.addColorStop(1, '#c4566a'); g.fillStyle = k; g.fillRect(0, 0, w, h); });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(60, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2 + .2), glow({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
    dome.geometry.attributes.uv.array.forEach((v, i, a) => { if (i % 2) a[i] = Math.max(0, (v - .45) / .55); }); dome.renderOrder = -1; group.add(dome);
    group.add(new THREE.HemisphereLight(0x9fb4d8, 0x4a3630, 0.9));
    const key = new THREE.DirectionalLight(0xffe8cc, 3.8); key.position.set(-3, 7, 6); key.castShadow = true; key.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048);
    Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 22 }); key.shadow.bias = -0.0005; key.shadow.radius = 5; group.add(key, key.target);
    const moon = new THREE.Mesh(new THREE.CircleGeometry(2.2, 48), glow({ color: 0xfff3d0, fog: false })); moon.position.set(8, 13, -34); group.add(moon);
    const street = new THREE.Group(); group.add(street);
    const lanterns = await buildStreet(street, renderer, { tex, glow });
    // The street again at both ends, turned (no lights, no shadows).
    if (!low) for (const [x, turn] of [[-5.5, Math.PI / 2], [7.5, -Math.PI / 2]]) { const end = street.clone(true), lamps = []; end.traverse((o) => { if (o.isLight) lamps.push(o); if (o.isMesh) o.castShadow = false; }); lamps.forEach((o) => o.removeFromParent()); end.position.set(x, -0.02, -1); end.rotation.y = turn; group.add(end); }
    // The background steps back: glowing things dimmer, sprites fainter (the demo's own pass).
    group.traverse((o) => { if (!o.material || o === dome || o === moon) return; for (const m of [o.material].flat()) { if (m.dimmed) continue; m.dimmed = true; if (o.isSprite) { m.fog = false; m.opacity *= 0.3; } else if (m.isMeshBasicMaterial) m.color.multiplyScalar(0.55); } });
    // The scanned night sky lit the demo's materials; a neutral room light stands in for it.
    const pm = new THREE.PMREMGenerator(renderer), target = pm.fromScene(new RoomEnvironment(), 0.04), ENV = { target, texture: target.texture, intensity: .35 }; pm.dispose();
    const swing = (t) => { for (const [k, l] of lanterns.entries()) l.rotation.z = 0.06 * Math.sin(t * 1.4 + k); };
    return {
      group,
      // The lesson spot: on the paving just in front of where the two fight.
      mat: Object.freeze({ x: 0.2, z: 0.9, heading: 0 }),
      sky: 0x0c1226, fog: new THREE.Fog(0x0c1226, 4.2, 15),
      environment: ENV,
      key,
      update({ t = null, idle = 0 } = {}) { swing(t ?? idle); },
      dispose() { disposeTree(group); key.shadow.map?.dispose(); ENV.target.dispose(); }, // the target, not its .texture: three.js frees nothing for a render target's texture alone, so each visit left a 768×1024 sky map on the card (2026-12-12)
    };
  },
};
