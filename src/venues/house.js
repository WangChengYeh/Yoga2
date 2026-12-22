// 看房's venue: the house with its garden and pool (venues/house/build.js, from the Avatar demo).
// The lesson mat is on the garden path in front of the house, facing away from it.
import { buildHouse, TEX, MODELS } from './house/build.js?v=0.19.144';
import { kittens } from '../show-kit/kitten.js?v=0.19.144';
import { disposeTree } from '../show-kit/dispose.js?v=0.19.144';

export default {
  id: 'house', name: '房子',
  assets: Object.freeze({ tex: TEX, models: MODELS }),
  async build({ THREE, renderer }) {
    const group = new THREE.Group(); group.name = 'Yoga2VenueHouse';
    const h = await buildHouse(group, renderer);
    // The routine's lighting (Avatar house.js draw()): day, brighter inside, dusk in the garden at the end;
    // the roof lifts while she shows the plan.
    function light(t) {
      const k = t >= 49.5 ? 1 : 0, inside = t >= 15 && t < 49.5;
      h.sky.uniforms.k.value = k; h.water.uniforms.t.value = t; h.water.uniforms.k.value = k;
      h.hemi.intensity = k ? .85 : inside ? 1.25 : 1.0; h.hemi.color.set(k ? 0xd8b8d8 : 0xffffff);
      h.sun.intensity = k ? 1.5 : 2.2; h.sun.color.set(k ? 0xff9a5c : 0xfff1dc); h.sun.position.set(...(k ? [-12, 4.5, 9] : [-8, 11, 9]));
      h.ENV.intensity = k ? .4 : .55;
      h.lamps.forEach(l => { l.intensity = k ? 9 : inside ? 2.6 : 1.5; }); h.poolL.intensity = k ? 6 : 0;
      const up = t > 8.2 && t < 15 ? (u => u * u * u * (u * (u * 6 - 15) + 10))(Math.min(1, Math.max(0, (t - 8.5) / 1.3))) : 0;
      h.roof.position.y = up * 12; h.roof.visible = up < .999;
    }
    // Three kittens live here (the person, 2026-12-16): on the deck by the door, by the pool, and asleep on the sofa.
    const cats = kittens([{ look: 'cream', doing: 'sit', at: [.75, .01, 2.2], turn: 35 }, { look: 'grey', doing: 'sit', at: [-3.2, .01, 2.2], turn: 10 }, { look: 'orange', doing: 'sleep', at: [-3, .59, -2], turn: 150 }]); group.add(cats.group);
    light(0);
    return {
      group,
      // The lesson spot (venue coordinates): on the stone path in the front garden.
      mat: Object.freeze({ x: 1.8, z: 4.6, heading: 0 }),
      sky: null, fog: null,
      environment: h.ENV,
      update({ t = null, idle = 0 } = {}) { cats.update(t ?? idle); if (t != null) light(t); else { if (h.sky.uniforms.k.value || h.roof.position.y) light(0); h.water.uniforms.t.value = idle % 60; } },
      dispose() { disposeTree(group); h.ENV.target?.dispose(); }, // the target, not its .texture: three.js frees nothing for a render target's texture alone, so each visit left a 768×1024 sky map on the card (2026-12-12)
    };
  },
};
