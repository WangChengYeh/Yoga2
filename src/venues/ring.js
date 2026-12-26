// 擂台's venue: the wrestling ring of the Avatar wrestle demo in the arena's hall (venues/arena/
// stands.js, the stands full of people, lowered under the ring): the mat (top at y = 0, the lesson
// is in its middle), apron, posts and turnbuckles, three ropes a side, the spot lights.
// Ported from WangChengYeh/Avatar demo/wrestle.js lines 23–37 @ fdd5300 (scene → the venue's group).
// update({ t, cheer, push, cam }): the crowd's clock and cheering, how far the near rope is pushed,
// and where the camera is (the ropes between the camera and the ring are not drawn).
import { buildArena } from './arena/stands.js?v=0.20.100';
import { disposeTree } from '../show-kit/dispose.js?v=0.20.100';

export default {
  id: 'ring', name: '擂台',
  assets: Object.freeze({ tex: Object.freeze(['brushed_concrete']) }),
  async build({ THREE, renderer, quality }) {
    const group = new THREE.Group(); group.name = 'Yoga2VenueRing';
    const low = quality === 'low', V = (...a) => new THREE.Vector3(...a);
    const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
    const std = (o) => new THREE.MeshStandardMaterial({ roughness: .7, ...o });
    const R0 = 2.75, POST = 3.0, DOWN = 1.1, hall = new THREE.Group(); hall.position.y = -DOWN; group.add(hall);
    const CROWD = { t: { value: 0 }, cheer: { value: 0 } };
    await buildArena(hall, renderer, { canvasTexture: tex, time: CROWD, rings: low ? 6 : 14 });
const floor = new THREE.Mesh(new THREE.CircleGeometry(19, 64).rotateX(-Math.PI / 2), std({ color: 0x0d1220, roughness: .5 })); floor.position.y = -DOWN + .004; floor.receiveShadow = true; group.add(floor);
group.add(new THREE.HemisphereLight(0xcfd8ff, 0x3a3048, .8));
const key = new THREE.SpotLight(0xfff4e2, 190, 26, .52, .5, 1.6); key.position.set(-2.5, 9, 6); key.castShadow = true; key.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048); key.shadow.bias = -.0004; key.shadow.radius = 4; group.add(key, key.target);
for (const [x, z, c] of [[5, -5, 0x7a9bff], [-5, -5, 0xff6aa8]]) { const l = new THREE.SpotLight(c, 170, 20, .6, .6, 1.6); l.position.set(x, 6.5, z); group.add(l, l.target); }
const canvas = tex(1024, 1024, (g) => { g.fillStyle = '#8f99ad'; g.fillRect(0, 0, 1024, 1024); g.strokeStyle = '#c31f5b'; g.lineWidth = 26; g.strokeRect(36, 36, 952, 952); g.translate(512, 512); g.fillStyle = '#1b2a6b'; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 120 : 280, a = i * Math.PI / 5 - Math.PI / 2; g.lineTo(r * Math.cos(a), r * Math.sin(a)); } g.fill(); g.fillStyle = '#ffd24a'; g.font = '900 76px "Helvetica Neue", Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('AWA', 0, 6); });
const matM = new THREE.Mesh(new THREE.BoxGeometry(POST * 2 + .3, .12, POST * 2 + .3), [std({ color: 0x1b2a6b }), std({ color: 0x1b2a6b }), std({ map: canvas, roughness: .85 }), std({ color: 0x111 }), std({ color: 0x1b2a6b }), std({ color: 0x1b2a6b })]); matM.position.y = -.06; matM.receiveShadow = true; group.add(matM);
const apron = tex(1024, 160, (g) => { const k = g.createLinearGradient(0, 0, 1024, 0); k.addColorStop(0, '#5b1fb0'); k.addColorStop(.5, '#c31f7b'); k.addColorStop(1, '#5b1fb0'); g.fillStyle = k; g.fillRect(0, 0, 1024, 160); g.fillStyle = '#fff'; g.font = 'italic 900 84px "Helvetica Neue", Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText("WOMEN'S CHAMPIONSHIP", 512, 84); });
for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, m = new THREE.Mesh(new THREE.PlaneGeometry(POST * 2 + .3, DOWN - .1), std({ map: apron })); m.position.set(Math.sin(a) * (POST + .15), -.12 - (DOWN - .1) / 2, Math.cos(a) * (POST + .15)); m.rotation.y = a; group.add(m); }
const TOP = 1.25, HEIGHTS = [.45, .85, TOP], ROPE = [0xffffff, 0xff4f9a, 0x46b4ff], ropes = [];
const corners = []; for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const corner = new THREE.Group(); corner.userData.at = [x, z]; group.add(corner); corners.push(corner); const p = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 1.5 + DOWN, 20), std({ color: 0x20242e, metalness: .6, roughness: .35 })); p.position.set(x * POST, (1.5 - DOWN) / 2, z * POST); p.castShadow = true; corner.add(p);
  HEIGHTS.forEach((y) => { const b = new THREE.Mesh(new THREE.BoxGeometry(.2, .24, .16), std({ color: x * z > 0 ? 0xd02050 : 0x2050d0 })); b.position.set(x * (POST - .16), y, z * (POST - .16)); b.rotation.y = Math.atan2(x, z); corner.add(b); }); }
for (let s = 0; s < 4; s++) HEIGHTS.forEach((y, k) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), std({ color: ROPE[k], roughness: .5 })); m.castShadow = true; group.add(m); ropes.push({ m, s, y, was: null }); });
function ropeAt(push) { for (const r of ropes) { const p = r.s === 1 ? push : 0; if (r.was === p) continue; r.was = p; const e = POST - .16, pts = [-1, -.5, 0, .5, 1].map((u) => { const o = e + p * (1 - u * u) * (1 - .25 * Math.abs(r.y - 1)); return [V(u * e, r.y, o), V(o, r.y, u * e), V(u * e, r.y, -o), V(-o, r.y, u * e)][r.s]; }); r.m.geometry.dispose(); r.m.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, .021, 8); } }
    function clearView(p) { const out = [p[2] > 1.6, p[0] > 1.6, p[2] < -1.6, p[0] < -1.6]; for (const r of ropes) r.m.visible = !out[r.s]; for (const c of corners) { const [x, z] = c.userData.at; const out = (p[0] * x + p[2] * z) / Math.SQRT2; c.visible = !(out > .85 * Math.hypot(p[0], p[2])); /* the corner on the camera's side: p is the show's own shot, and with a smaller picture the camera stands behind the corner, its post and pads a third of the picture */ } }
    ropeAt(0);
    return {
      group, seeThrough: corners,
      mat: Object.freeze({ x: 0, z: 0, heading: 0 }),
      sky: 0x1c2540, fog: null,   // a dim indigo hall, not black (issue 532, the person: 「太黑了」; it was 0x05070d)
      key,
      update({ t = null, idle = 0, cheer = 0, push = 0, cam = null } = {}) {
        CROWD.t.value = t ?? idle % 50; CROWD.cheer.value = cheer;
        ropeAt(push); clearView(cam || [0, 1.5, 4]);
      },
      dispose() { disposeTree(group); key.shadow.map?.dispose(); },
    };
  },
};
