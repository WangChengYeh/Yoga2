// 沙灘's venue: the beach of the Avatar volleyball demo (sky that turns to evening, sea with foam,
// wet sand, the court and net, gulls) around the scanned shore (shore/build.js).
// Ported from WangChengYeh/Avatar demo/beach.js lines 34–51 and 165 @ fdd5300; `scene` is the
// venue's group. The court: x across (net at x = 0), +z towards the camera.
import * as THREE from 'three';
import { buildShore, TEX, MODELS } from './shore/build.js?v=0.15.15';

export default {
  id: 'shore', name: '沙灘',
  assets: Object.freeze({ tex: TEX, models: MODELS }),
  async build({ renderer, quality }) {
    const scene = new THREE.Group(); scene.name = 'Yoga2VenueShore';
    const low = quality === 'low';
    const V3 = (...a) => new THREE.Vector3(...a), std = (o) => new THREE.MeshStandardMaterial({ roughness: .9, ...o });
const NOISE = 'float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); } float fb(vec2 p){ return n(p) * .5 + n(p * 2.1) * .25 + n(p * 4.3) * .13 + n(p * 8.7) * .07; }';
const U = { t: { value: 0 }, k: { value: 0 } };
const sky = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: U, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform float k, t; varying vec3 d; ${NOISE} void main(){ vec3 v = normalize(d); float y = max(v.y, 0.); vec3 day = mix(vec3(.60, .82, .93), vec3(.07, .30, .70), pow(y, .5)), eve = mix(vec3(1., .50, .20), mix(vec3(.62, .26, .38), vec3(.13, .14, .34), smoothstep(.15, .6, y)), smoothstep(0., .28, y)); float c = smoothstep(.46, .72, fb(v.xz / (y + .16) * 1.2 + t * .006)) * smoothstep(.015, .16, y); vec3 o = mix(mix(day, vec3(1.), c * .85), mix(eve, vec3(1., .52, .40), c * .5), k); float s = dot(v, normalize(vec3(.25, .075, -1.))); o += k * (vec3(1., .75, .4) * smoothstep(.9985, .999, s) + vec3(.5, .22, .06) * pow(max(s, 0.), 90.)); gl_FragColor = vec4(o, 1.); }` });
const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), sky); dome.renderOrder = -1; scene.add(dome);
const hemi = new THREE.HemisphereLight(0xdff1ff, 0xe8d2a6, 1.5), sun = new THREE.DirectionalLight(0xfff2d8, 2.3); sun.castShadow = true; sun.position.set(-6, 12, 8); sun.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 9, bottom: -9, near: 1, far: 40 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02; scene.add(hemi, sun);
const worldV = 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }';
    await buildShore(scene, { low });
const sea = new THREE.Mesh(new THREE.PlaneGeometry(700, 290), new THREE.ShaderMaterial({ transparent: true, uniforms: U, vertexShader: worldV, fragmentShader: `uniform float t, k; varying vec3 w; ${NOISE} void main(){ float sh = -9.4 + .7 * sin(t * .55) + .7 * sin(w.x * .23 + 1.) + .5 * n(vec2(w.x * .7, t * .25)), d = sh - w.z; if (d < 0.) discard; vec3 V = normalize(cameraPosition - w); vec2 p = w.xz; float e = .06; float a = fb(p * .6 + vec2(t * .3, t * .5)), bx = fb((p + vec2(e, 0.)) * .6 + vec2(t * .3, t * .5)) - a, bz = fb((p + vec2(0., e)) * .6 + vec2(t * .3, t * .5)) - a; vec3 N = normalize(vec3(-bx * 4., 1., -bz * 4.)); float fr = .04 + .7 * pow(1. - max(dot(N, V), 0.), 4.); vec3 c = mix(vec3(.30, .78, .72), vec3(.02, .36, .52), smoothstep(0., 14., d)); c = mix(c, vec3(.01, .18, .40), smoothstep(14., 70., d)); c = mix(c, mix(vec3(.22, .18, .28), vec3(.10, .10, .25), smoothstep(0., 60., d)), k * .75); vec3 sk = mix(vec3(.60, .82, .93), vec3(1., .52, .26), k); c = mix(c, sk, fr); vec3 L = normalize(mix(vec3(-.3, .5, -.5), vec3(.25, .075, -1.), k)); c += vec3(1., .9, .7) * pow(max(dot(reflect(-L, N), V), 0.), 120.) * mix(.8, 1.2, k); float wv = fract(d * .16 + t * .10 + .12 * n(vec2(w.x * .3, 3.))); float foam = smoothstep(.10, .0, wv) * smoothstep(13., 3., d) * smoothstep(.30, .62, fb(p * 2.2 + t * .2) + .28); foam = max(foam, smoothstep(.55, .0, d) * (.55 + .45 * n(p * 6.))); foam = max(foam, smoothstep(.62, .70, fb(p * vec2(.5, 2.) + t * .15)) * .25 * smoothstep(80., 20., d)); c = mix(c, mix(vec3(1.), vec3(1., .78, .62), k), foam * .9); gl_FragColor = vec4(c, smoothstep(0., 2.2, d) * .55 + .45); }` }));
sea.rotation.x = -Math.PI / 2; sea.position.set(0, .03, -152); scene.add(sea);
{ const wet = new THREE.Mesh(new THREE.PlaneGeometry(130, 5), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: worldV, fragmentShader: 'varying vec3 w; void main(){ float d = w.z + 11.5; gl_FragColor = vec4(.36, .26, .14, .42 * smoothstep(4.6, 2.2, d + .4 * sin(w.x * .23 + 1.))); }' })); wet.rotation.x = -Math.PI / 2; wet.position.set(0, .012, -9.2); scene.add(wet); }
const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; scene.add(m); return m; };
const NET = 2.02, CX = 6, CZ = 3; { const blue = std({ color: 0x1d4ed8 }); for (const z of [-CZ, CZ]) add(new THREE.BoxGeometry(2 * CX, .012, .06), blue, 0, .012, z); for (const x of [-CX, CX]) add(new THREE.BoxGeometry(.06, .012, 2 * CZ), blue, x, .012, 0);
  for (const z of [-CZ - .7, CZ + .7]) { add(new THREE.CylinderGeometry(.045, .045, 2.4, 16), std({ color: 0xf2f2f2 }), 0, 1.2, z); add(new THREE.CylinderGeometry(.11, .11, 1.5, 32), std({ color: 0xffb703, roughness: .55 }), 0, .75, z); for (let k = 0; k < 5; k++) add(new THREE.TorusGeometry(.112, .008, 6, 32).rotateX(Math.PI / 2), std({ color: 0xd89400 }), 0, .1 + .33 * k, z); add(new THREE.SphereGeometry(.05, 16, 10), std({ color: 0xffffff }), 0, 2.42, z); const e = z + Math.sign(z) * 1.5; for (const y of [2.3, 1.2]) add(new THREE.TubeGeometry(new THREE.LineCurve3(V3(0, y, z), V3(0, .02, e)), 2, .012, 6), std({ color: 0xe8dcc0 }), 0, 0, 0); add(new THREE.BoxGeometry(.2, .05, .2), std({ color: 0x8a6a40 }), 0, .02, e); for (const y of [NET, NET - .88]) add(new THREE.TubeGeometry(new THREE.LineCurve3(V3(0, y, z), V3(0, y, Math.sign(z) * CZ)), 2, .012, 6), std({ color: 0xf0f0f0 }), 0, 0, 0); } for (const z of [-CZ, CZ]) for (let k = 0; k < 9; k++) add(new THREE.CylinderGeometry(.012, .012, .1, 10), std({ color: k % 2 ? 0xffffff : 0xe03030 }), .02, NET - .85 + k * .2, z);
  const c = document.createElement('canvas'); c.width = 1600; c.height = 200; const g = c.getContext('2d'); g.strokeStyle = 'rgba(20,30,40,.85)'; g.lineWidth = 2.4; for (let x = 0; x <= 1600; x += 22) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 200); g.stroke(); } for (let y = 0; y <= 200; y += 22) { g.beginPath(); g.moveTo(0, y); g.lineTo(1600, y); g.stroke(); } g.fillStyle = '#ffb703'; g.fillRect(0, 0, 1600, 18); g.fillRect(0, 182, 1600, 18); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; const n = new THREE.Mesh(new THREE.PlaneGeometry(2 * CZ + 1.4, .9), new THREE.MeshBasicMaterial({ map: tx, transparent: true, side: THREE.DoubleSide, alphaTest: .05 })); n.rotation.y = Math.PI / 2; n.position.set(0, NET - .45, 0); scene.add(n); }
const gulls = [0, 1, 2, 3, 4].map(() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18), 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })); m.frustumCulled = false; m.userData.noAO = true; scene.add(m); return m; });
    // Day or evening (the demo's draw(): evening after the match).
    function light(eve) {
      U.k.value = eve ? 1 : 0; hemi.intensity = eve ? 1.6 : 1.5; hemi.color.set(eve ? 0xffdccb : 0xdff1ff); sun.color.set(eve ? 0xffb98a : 0xfff2d8); sun.intensity = eve ? 1.8 : 2.3; sun.position.set(...(eve ? [5, 5, 10] : [-6, 12, 8]));
      scene.traverse((o) => { if (o.name === 'island') o.material.color.set(eve ? 0x9a6a88 : 0xffffff); });
    }
    let evening = null;
    return {
      group: scene,
      // The lesson spot: on the sand off the court on the camera's side, left of the net post and its ropes.
      mat: Object.freeze({ x: -3, z: 5.6, heading: 0 }),
      sky: null, fog: null,
      update({ t = null, idle = 0, eve = false } = {}) {
        if (t == null) { t = idle % 120; eve = false; }
        if (evening !== eve) { light(eve); evening = eve; }
        U.t.value = t;
        gulls.forEach((m, i) => { const a = U.t.value * .12 + i * 1.5, x = 22 * Math.cos(a) + 3 * i, y = 9 + 1.5 * i + Math.sin(a * 3), z = -32 + 8 * Math.sin(a), f = Math.sin(U.t.value * 6 + i * 2) * .35, dx = -Math.sin(a), q = m.geometry.attributes.position; [[0, 0, .25], [0, 0, -.25], [1.1, f, 0], [0, 0, .25], [0, 0, -.25], [-1.1, f, 0]].forEach(([u, v, w], k) => q.setXYZ(k, x + u * .5 + w * dx, y + v, z + u * .85)); q.needsUpdate = true; });
      },
      dispose() { scene.traverse(o => { o.geometry?.dispose?.(); const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) { m.map?.dispose?.(); m.dispose?.(); } }); },
    };
  },
};
