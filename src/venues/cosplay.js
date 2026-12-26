// Cosplay 館 (the person, 2026-12-17): a bright dressing room. The coach now stands in the middle herself; the others stand
// beside her as pictures (a few KB each, not whole GLBs: a phone's memory holds one coach), with their names over them.
import { place } from '../show-kit/place.js?v=0.20.108';
import { disposeTree } from '../show-kit/dispose.js?v=0.20.108';

const H = 1.96, W = H * 448 / 1024, BESIDE = .84, FEET = .05;   // figure.mjs: 1.96 m high from 5 cm under the feet
export default {
  id: 'cosplay', name: 'Cosplay 館',
  /** people() → { me: the coach's name, others: [{ id, name, ready, map: the picture's texture or null }], whenChanged(fn) } (flow/wardrobe.js).
   *  The coach is changed where she stands (issue 1107), so the others and the names are drawn again then (issue 1126: 「人與人名」). */
  async build({ THREE, quality, people = async () => ({ me: 'Luna', others: [] }) }) {
    const p = place({ THREE, quality, name: 'cosplay' });
    p.air(0xffffff, 0xd9c3b0, 1.25); p.sun(0xfff0dc, 1.5, [2.5, 6, 5], 5);
    p.floor(0xd9b48c, [160, 160], { roughness: .6 }); p.post(0xf3e3d3, 2.1, .02, [0, .006, 0], { shadow: false });
    p.box(0xf6d9dd, [14, 5, .2], [0, 2.5, -2.6]); p.box(0xffffff, [14, .16, .24], [0, .08, -2.58]);
    for (const s of [-1, 1]) {
      p.box(0xfbe9e4, [.2, 5, 14], [s * 4.6, 2.5, 1]);
      for (let i = 0; i < 5; i++) p.box([0xb84a62, 0xa23f56][i % 2], [.2, 3.4, .12], [s * (2.15 + i * .2), 1.7, -2.4]);   // curtains
      p.post(0xd8a540, .03, 1.5, [s * 3.9, .75, -1.6]); p.ball(0xfff2cf, .1, [s * 3.9, 1.56, -1.6], { emissive: 0xffdc9a, emissiveIntensity: 1 });
    }
    // The big mirror with its bulbs, as in a theatre's dressing room.
    p.box(0xd8a540, [3.5, 2.5, .06], [0, 1.55, -2.46]); p.box(0xe9f3f6, [3.3, 2.3, .06], [0, 1.55, -2.44], { roughness: .25 });
    p.many(new THREE.SphereGeometry(.055, 12, 8), 0xfff6da, 22, i => ({ at: i < 11 ? [-1.65 + i * .33, 2.76, -2.4] : [i % 2 ? -1.72 : 1.72, .55 + Math.floor((i - 11) / 2) * .42, -2.4] }), { emissive: 0xffe0a0, emissiveIntensity: 1 });
    p.sign('Cosplay 館', [2, .42], [0, 2.8, -2.32], { color: '#b84a62', glow: true });

    // The people and their names, in a group of their own with looks of their own: drawn again, the old ones are freed.
    const crowd = new THREE.Group(); p.group.add(crowd); let stands = [];
    const draw = async () => {
      const { me, others, whenChanged } = await people(THREE); whenChanged?.(draw);
      disposeTree(crowd); crowd.clear(); const before = new Set(p.group.children); stands = [];
    others.forEach((c, i) => {
      const x = (i ? 1 : -1) * BESIDE, z = -.35, { map } = c;
      p.post(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .8 }), .36, .05, [x, .025, z]);
      const figure = p.put(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: .4, opacity: map ? 1 : 0 }), [x, H / 2 - FEET + .05, z], { shadow: false });
      const name = p.sign(c.ready ? c.name : `${c.name}・準備中`, [.72, .17], [x, 2.12, z], { color: c.ready ? '#1d5145' : '#7a7470', asWritten: true });
      figure.userData.says = `${c.name}（可以換成的教練）`; for (const o of [figure, name]) { o.userData.coach = c.id; stands.push(o); }
    });
    if (me) p.sign(me, [.72, .17], [0, 2.12, -.35], { color: '#b84a62' });
      for (const o of p.group.children.filter(o => !before.has(o) && o !== crowd)) crowd.add(o);
    };
    await draw();
    const ray = new THREE.Raycaster();
    return { ...p.done({ sky: 0xf9ece6 }), hit: (x, y, camera) => { ray.setFromCamera({ x, y }, camera); return ray.intersectObjects(stands)[0]?.object.userData.coach || null; } };
  },
};
