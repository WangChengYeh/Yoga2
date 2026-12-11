// 運動場 (stage one, step 1): a plain competition floor, no downloaded assets yet. Step 2 brings
// the arena from the Avatar demo (arena.js). The contract: build() → { group, mat, sky, update, dispose }.
export default {
  id: 'arena', name: '運動場',
  async build({ THREE }) {
    const group = new THREE.Group(); group.name = 'Yoga2VenueArena';
    const own = [];
    const mesh = (geometry, material) => { own.push(geometry, material); return new THREE.Mesh(geometry, material); };
    const floor = mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x3d5f8f, roughness: .95 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -.004; floor.receiveShadow = true; group.add(floor);
    const carpet = mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshStandardMaterial({ color: 0x2f6fc4, roughness: .9 }));
    carpet.rotation.x = -Math.PI / 2; carpet.position.y = -.002; carpet.receiveShadow = true; group.add(carpet);
    const line = new THREE.MeshBasicMaterial({ color: 0xf4f6f8 }); own.push(line);
    for (const [w, d, x, z] of [[12, .06, 0, -6], [12, .06, 0, 6], [.06, 12, -6, 0], [.06, 12, 6, 0]]) {
      const l = mesh(new THREE.PlaneGeometry(w, d), line); l.rotation.x = -Math.PI / 2; l.position.set(x, -.001, z); group.add(l);
    }
    return { group, mat: Object.freeze({ x: 0, z: 0, heading: 0 }), sky: 0x1b2433, update() {}, dispose() { own.forEach(o => o.dispose()); } };
  },
};
