// 健身房's venue: the gym of the Avatar yoga demo (venues/gym/build.js: rubber floor, a wooden deck
// in the middle, brick and plaster walls, racks and weights, windows on trees, a mirror), with the
// demo's overhead light. The lesson mat is on the deck, where the demo's teacher stands.
import { buildGym, TEX, MODELS } from './gym/build.js?v=0.19.120';
import { disposeTree } from '../show-kit/dispose.js?v=0.19.120';

export default {
  id: 'gym', name: '健身房',
  assets: Object.freeze({ tex: TEX, models: MODELS }),
  async build({ THREE, renderer, quality }) {
    const group = new THREE.Group(); group.name = 'Yoga2VenueGym';
    const h = await buildGym(group, renderer, { low: quality === 'low' });
    // Avatar yoga_gym.js: the light over the mat, with soft shadows.
    const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(2.2, 7, 3.4); sun.castShadow = true;
    const size = quality === 'low' ? 1024 : 2048;
    sun.shadow.mapSize.set(size, size); Object.assign(sun.shadow.camera, { left: -7.5, bottom: -7.5, right: 7.5, top: 7.5, near: 1, far: 20 });
    sun.shadow.radius = 5; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; group.add(sun, sun.target);
    return {
      group,
      mat: Object.freeze({ x: 0, z: 0, heading: 0 }),
      sky: 0x3a3d41, fog: null,
      environment: h.ENV,
      update() {},
      dispose() { group.traverse(o => { o.renderTarget?.dispose?.(); if (o !== group) o.dispose?.(); }); disposeTree(group); sun.shadow.map?.dispose(); h.ENV.target?.dispose(); }, // the target, not its .texture: three.js frees nothing for a render target's texture alone, so each visit left a 768×1024 sky map on the card (2026-12-12)
    };
  },
};
