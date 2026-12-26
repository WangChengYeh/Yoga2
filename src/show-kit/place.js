// A place to put a show in, out of plain shapes (src/buildings/README.md): no pictures or models to fetch, so it is
// there at once on any phone. place({ THREE, quality, name }) gives the shapes and the lights, and done() gives what a
// venue must return (docs/PLAY_LEVELS.md). Metres; the floor's top is y = 0; the camera looks from +z; she stands round
// 0, 0 and the yoga mat opens there after the show.
import { named } from './name.js?v=0.20.100';
import { disposeTree } from './dispose.js?v=0.20.100';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { looks } from './place-looks.js?v=0.20.100';

export function place({ THREE, quality = 'normal', name }) {
  const group = new THREE.Group(), low = quality === 'low', mats = new Map(); group.name = `Yoga2Venue-${name}`;
  const ticks = []; // what moves by itself (place-looks.js: the sky's clouds, water, spray), each frame
  let sunLight = null, now = { has: () => false, meter: () => 0, act: null, at: 0, mood: '', part: 0 };
  // One material for each look, so the whole place is a few draw calls for the phone to make.
  const paint = (color, options = {}) => { const key = JSON.stringify([color, options]); if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: .8, ...options })); return mats.get(key); };
  const put = (geometry, color, [x, y, z], options = {}) => {
    const { turn = [0, 0, 0], shadow = true, ...look } = options, m = new THREE.Mesh(geometry, color?.isMaterial ? color : paint(color, look));
    m.position.set(x, y, z); m.rotation.set(...turn.map(d => d * Math.PI / 180)); m.castShadow = shadow; m.receiveShadow = true; group.add(m); return m;
  };
  const kit = {
    THREE, group, low, paint, put,
    /** The middle of each shape is at [x, y, z]; options: turn [x, y, z] degrees, shadow, and any MeshStandardMaterial look (emissive, metalness, transparent, opacity…). */
    box: (color, [w, h, d], where, options) => put(new THREE.BoxGeometry(w, h, d), color, where, options),
    ball: (color, r, where, options) => put(new THREE.SphereGeometry(r, low ? 16 : 28, low ? 10 : 18), color, where, options),
    post: (color, r, h, where, options) => put(new THREE.CylinderGeometry(r, r, h, low ? 12 : 24), color, where, options),
    cone: (color, r, h, where, options) => put(new THREE.ConeGeometry(r, h, low ? 12 : 24), color, where, options),
    ring: (color, r, thick, where, options) => put(new THREE.TorusGeometry(r, thick, 10, low ? 24 : 48), color, where, options),
    /** A round floor, or [w, d]: a square one. */
    floor: (color, size = 12, options = {}) => put(Array.isArray(size) ? new THREE.PlaneGeometry(...size).rotateX(-Math.PI / 2) : new THREE.CircleGeometry(size, 64).rotateX(-Math.PI / 2), color, [0, 0, 0], { shadow: false, ...options }),
    /** Many of one shape (stars, trees, seats): draw(i) gives { at, turn?, size? } for each; one draw call. */
    many(geometry, color, count, draw, options = {}) {
      const { shadow = false, ...look } = options, mesh = new THREE.InstancedMesh(geometry, paint(color, look), count), o = new THREE.Object3D();
      for (let i = 0; i < count; i++) { const d = draw(i); o.position.set(...d.at); o.rotation.set(...(d.turn || [0, 0, 0]).map(x => x * Math.PI / 180)); o.scale.setScalar(d.size ?? 1); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); }
      mesh.castShadow = shadow; mesh.receiveShadow = true; group.add(mesh); return mesh;
    },
    merge: list => mergeGeometries(list),
    /** Words on a board. */
    sign(text, [w, h], where, { color = '#1d5145', ink = '#ffffff', turn = [0, 0, 0], glow = false, asWritten = false /* Luna herself is meant, not whoever is the coach */ } = {}) {
      if (!asWritten) text = named(text);
      const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w); const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); g.fillStyle = ink;
      let size = c.height * .6; g.textAlign = 'center'; g.textBaseline = 'middle'; do g.font = `800 ${size *= .95}px "PingFang TC","Noto Sans TC",sans-serif`; while (g.measureText(text).width > c.width * .9); g.fillText(text, c.width / 2, c.height / 2);
      const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
      const board = put(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: .7, ...(glow ? { emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .7 } : {}) }), where, { turn, shadow: false });
      board.userData.sign = text; return board; // its words, for who cannot read the picture (flow/screen-words.js)
    },
    /** Light from everywhere (sky colour, ground colour), and the sun or the big lamp, with shadows. */
    air: (sky = 0xffffff, ground = 0x8a8478, strength = 1) => { const l = new THREE.HemisphereLight(sky, ground, strength); group.add(l); return l; },
    sun(color = 0xfff1dc, strength = 1.8, from = [3, 8, 5], reach = 8) {
      const l = new THREE.DirectionalLight(color, strength); l.position.set(...from); l.castShadow = true; l.shadow.mapSize.setScalar(low ? 1024 : 2048);
      Object.assign(l.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: .5, far: 40 }); l.shadow.bias = -.0005; l.shadow.normalBias = .02; l.shadow.radius = 4; group.add(l, l.target); sunLight = l; return l;
    },
    /** A small lamp, without shadows. At most four of them: each one is work for every pixel on a phone. */
    lamp: (color, strength, where, reach = 8) => { const l = new THREE.PointLight(color, strength, reach, 1.6); l.position.set(...where); group.add(l); return l; },
    /**
     * sky: the colour behind everything. update(second, { has, meter, act, at, mood, part }): the place's own movement (in the show, and quietly
     * in the lesson after it). has('window'), meter('warm'): what has happened so far in a play (play.js); in a story() nothing has.
     */
    done({ sky = 0xdfe9ee, fog = null, mat = { x: 0, z: 0, heading: 0 }, update = null } = {}) {
      return { group, mat: Object.freeze(mat), sky, fog: fog ? new THREE.Fog(sky, ...fog) : null, update({ t = null, idle = 0, ...then } = {}) { now = then.has ? then : { has: now.has, meter: now.meter, mood: now.mood, act: null, at: 0, part: 0 }; for (const tick of ticks) tick(t ?? idle); update?.(t ?? idle, now); }, dispose() { disposeTree(group); sunLight?.shadow.map?.dispose(); } };
    },
  };
  Object.assign(kit, looks({ THREE, group, low, put, ticks })); // 1.9: sky, water, texture, spray, rounded, tube
  return kit;
}
