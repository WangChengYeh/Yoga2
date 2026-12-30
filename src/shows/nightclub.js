// 夜總會's 10-minute nonstop DJ dance party: streams all 12 real dances in 24-second tracks via danceAt() + live cheer.js Web Audio synthesis (flat memory < 1 MB).
import { danceParty } from '../show-kit/dance-party.js?v=0.20.140';

export default danceParty({
  id: 'nightclub',
  venue: 'nightclub',
  name: '夜總會',
  minutes: 10,
  camera: { tallDist: 4.9, dist: 4.0, y: 1.38 },
  // Glowing stage halo ring under Luna's feet shifting color with each dance style, plus twin orbiting neon stars.
  props({ THREE, group, where }) {
    const colors = [0xff3ba7, 0xff85c0, 0xb85cff, 0x1ce8ff, 0xffcf5c, 0xff6b6b];
    const ringMat = new THREE.MeshStandardMaterial({ color: colors[0], emissive: colors[0], emissiveIntensity: 1.35, roughness: .2 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.82, .034, 10, 36), ringMat);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
    const starMat = new THREE.MeshStandardMaterial({ color: 0x1ce8ff, emissive: 0x1ce8ff, emissiveIntensity: 1.6 });
    const stars = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.OctahedronGeometry(.075, 0), starMat); group.add(m); return m; });
    return {
      update(second, { styleIndex = 0 } = {}) {
        const hips = where('Hips');
        const c = colors[((styleIndex % colors.length) + colors.length) % colors.length];
        ring.position.set(hips.x, .026, hips.z);
        ring.scale.setScalar(1 + .06 * Math.sin(second * 8));
        ringMat.color.setHex(c);
        ringMat.emissive.setHex(c);
        stars.forEach((s, i) => {
          const a = second * 2.6 + i * Math.PI;
          s.position.set(hips.x + Math.cos(a) * .96, 1.52 + Math.sin(second * 3.4 + i) * .35, hips.z + Math.sin(a) * .65);
          s.rotation.y = second * 4;
        });
      },
    };
  },
});
