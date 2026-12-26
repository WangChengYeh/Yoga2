// 海洋生物館 (2026-12-17): a dim blue hall before one big tank: a whale shark, rays, turtles and schools of fish over a reef. To the left
// jellyfish shine in three columns; to the right penguins waddle and slide on the ice, and a sea lion keeps a ball on its nose.
import { place } from '../show-kit/place.js?v=0.20.103';
import { SPOTS } from '../show-kit/ocean-spots.js?v=0.20.103';
import { penguin, seaLion, jellyfish, whaleShark, ray, turtle, school } from '../show-kit/sea-life.js?v=0.20.103';

const TAU = Math.PI * 2, GLASS = -2.9, smooth = u => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
// Round and round in the tank: an ellipse, the nose ahead.
const round = (t, [x, y, z], [rx, rz], speed, phase = 0) => { const a = t * speed + phase; return { x: x + rx * Math.cos(a), y, z: z + rz * Math.sin(a), heading: Math.atan2(-rx * Math.sin(a) * Math.sign(speed), rz * Math.cos(a) * Math.sign(speed)) }; };

export default {
  id: 'ocean', name: '海洋生物館',
  async build({ THREE, quality }) {
    const p = place({ THREE, quality, name: 'ocean' }), { group, low } = p, live = [];
    p.air(0xbfe8ff, 0x3b5a78, 1.15); p.sun(0xeaf7ff, 1.5, [2.5, 7, 6], 7); const sea = p.lamp(0x49c8ff, 14, [0, 2.6, -1.6], 9);
    const paint2 = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    // The hall: a dark floor that shines a little, walls, a ceiling with small lights like stars.
    p.floor(0x24405a, [160, 160], { roughness: .32, metalness: .25 }); for (const s of [-1, 1]) p.box(0x1d3a55, [.2, 5.6, 14], [s * 9.4, 2.8, 2]); p.box(0x14293f, [19, .2, 12], [0, 5.5, 3]);
    p.many(new THREE.SphereGeometry(.028, 8, 6), 0xfff6d8, low ? 40 : 90, i => ({ at: [((i * 7.31) % 18) - 9, 5.38, ((i * 3.77) % 9) - 2.4] }), { emissive: 0xffe9a8 });
    p.box(0x10263b, [19, .5, .5], [0, .25, GLASS + .05]); p.box(0x10263b, [19, .9, .5], [0, 5.05, GLASS + .05]); p.box(0x57d3f2, [19, .05, .06], [0, .52, GLASS + .33], { emissive: 0x2bb6e6, shadow: false });
    p.sign('海洋生物館', [3.2, .52], [0, 5.0, GLASS + .32], { color: '#10263b', ink: '#8fe9ff', glow: true });
    // The water: light above, deep below, rays of the sun that sway, bubbles.
    const deep = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 8, 40, 1, true, Math.PI / 2, Math.PI), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, map: paint2(64, 512, (g, w, h) => { const s = g.createLinearGradient(0, 0, 0, h); for (const [a, c] of [[0, '#b9f3ff'], [.16, '#5fd0f4'], [.45, '#1f93cf'], [.8, '#12609f'], [1, '#0d4a80']]) s.addColorStop(a, c); g.fillStyle = s; g.fillRect(0, 0, w, h); }) }));
    deep.position.set(0, 2.4, GLASS - .1); deep.scale.z = .72; group.add(deep);
    p.put(new THREE.CircleGeometry(11, 40, 0, Math.PI).rotateX(-Math.PI / 2).scale(1, 1, .74), 0xd9c79a, [0, .34, GLASS], { shadow: false });
    const beam = new THREE.MeshBasicMaterial({ transparent: true, opacity: .13, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, map: paint2(64, 128, (g, w, h) => { const image = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = Math.sin(Math.PI * x / (w - 1)) * (1 - y / h), i = (y * w + x) * 4; image.data[i] = image.data[i + 1] = image.data[i + 2] = 255 * k; image.data[i + 3] = 255; } g.putImageData(image, 0, 0); }) });
    const beams = Array.from({ length: 7 }, (_, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1 + (i % 3) * .5, 5.4), beam); m.position.set(-6.4 + i * 2.1, 2.7, -5.2 - (i % 3) * 1.1); group.add(m); return m; });
    const BUBBLES = low ? 24 : 60, bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(.035, 8, 6), new THREE.MeshBasicMaterial({ color: 0xd8f7ff, transparent: true, opacity: .55 }), BUBBLES), dot = new THREE.Object3D(); bubbles.frustumCulled = false; group.add(bubbles);
    // The reef: corals, sea fans, weed that sways.
    const around = (i, n) => { const a = Math.PI * (i + .5) / n; return [Math.cos(a) * (5.2 + (i * 2.7) % 3), -Math.sin(a) * 3.6 + GLASS - .8 + ((i * 1.9) % 1.4)]; };
    p.many(new THREE.IcosahedronGeometry(.5, 1).scale(1, .7, 1), 0x8f7f8a, 12, i => { const [x, z] = around(i, 12); return { at: [x, .45, Math.min(GLASS - .7, z)], size: .7 + (i % 4) * .28, turn: [0, i * 50, 0] }; }, { roughness: 1 });
    const branch = p.merge([[0, 0, 1], [.5, 1.1, .8], [-.45, 2.3, .85], [.55, 3.6, .7], [-.6, 5, .65]].map(([lean, turn, long]) => new THREE.CylinderGeometry(.035, .07, .62 * long, 7).translate(0, .31 * long, 0).rotateZ(lean).rotateY(turn)));
    for (const [k, color] of [0xff6f7d, 0xffa94d, 0xc77dff, 0xff85c0].entries()) p.many(branch, color, 7, i => { const [x, z] = around((i * 4 + k) % 28, 28); return { at: [x * .92, .4, Math.min(GLASS - .5, z + .5)], size: .85 + (i % 3) * .45, turn: [0, i * 77, 0] }; });
    const leaf = h => { const g = new THREE.PlaneGeometry(.1, h, 1, 14).translate(0, h / 2, 0), a = g.attributes.position; for (let k = 0; k < a.count; k++) { const u = a.getY(k) / h; a.setX(k, a.getX(k) * (1.1 - u) + .06 * Math.sin(u * 8)); } g.computeVertexNormals(); return g; };
    const weed = Array.from({ length: low ? 8 : 16 }, (_, i) => { const [x, z] = around(i, low ? 8 : 16), h = 1.1 + (i * .61) % 1.5, m = p.put(p.merge([-.12, .02, .15].map((dx, n) => leaf(h * [.75, 1, .6][n]).translate(dx, 0, n * .06))), i % 2 ? 0x2f8f63 : 0x5aa84e, [x * .8, .35, Math.min(GLASS - .6, z)], { side: THREE.DoubleSide, shadow: false }); m.rotation.y = i; return m; });
    // Who swims there.
    const shark = whaleShark({ size: .95 }), rays = [ray({ size: .95 }), ray({ size: .7 })], turtles = [turtle(), turtle({ size: .75 })]; for (const a of [shark, ...rays, ...turtles]) group.add(a.group);
    const fish = [school(low ? 14 : 26, { size: 1, colors: [0xff8a2c, 0xfbf7ee], way: (i, t) => round(t, [-1.2 + (i % 5) * .16, 1.35 + (i % 7) * .11 + .08 * Math.sin(t + i), GLASS - 2.1 - (i % 3) * .2], [2.5 + (i % 4) * .13, 1.2], .42, i * .085) }),
      school(low ? 12 : 24, { size: .95, colors: [0x2f7fe8, 0xffd23e], way: (i, t) => round(t, [1.7, 2.7 + (i % 6) * .12 + .06 * Math.sin(t * 1.3 + i), GLASS - 2.6], [2.9 + (i % 5) * .12, 1.3], -.36, i * .08) }),
      school(low ? 20 : 46, { size: .55, colors: [0xdfeaf2, 0x9fb8c9], way: (i, t) => round(t, [.2 + .5 * Math.sin(t * .4), 3.55 + .34 * Math.sin(i * 2.4 + t * .9), GLASS - 3.1 + .3 * Math.cos(i * 1.7)], [3.5, 1.5], .55, i * .05 + .5 * Math.sin(i)) })]; for (const f of fish) group.add(f.group);
    const swim = (a, t, at) => { a.group.position.set(at.x, at.y, at.z); a.group.rotation.set(0, at.heading, 0); a.update(t); };
    live.push(t => {
      swim(shark, t, round(t, [0, 3.05 + .18 * Math.sin(t * .4), GLASS - 4.1], [5.4, 2.1], -.21, 2.75));
      swim(rays[0], t, round(t, [.6, 2.15 + .3 * Math.sin(t * .5), GLASS - 1.75], [3.3, .85], .3, 3.6)); swim(rays[1], t, round(t, [-1, 1.2 + .2 * Math.sin(t * .6), GLASS - 2.9], [3.8, 1.2], .24, .8));
      swim(turtles[0], t, round(t, [-.3, 1.75 + .25 * Math.sin(t * .45), GLASS - 1.35], [2.7, .55], -.23, 4.4)); swim(turtles[1], t, round(t, [1.2, 2.5, GLASS - 2.4], [3.1, 1], .2, 2.4)); for (const f of fish) f.update(t);
      weed.forEach((m, i) => { m.rotation.z = .13 * Math.sin(t * .9 + i); m.rotation.x = .08 * Math.cos(t * .7 + i * 2); }); beams.forEach((m, i) => { m.rotation.z = .24 + .07 * Math.sin(t * .35 + i); }); beam.opacity = .12 + .03 * Math.sin(t * .8); sea.intensity = 13 + 2 * Math.sin(t * 1.1);
      for (let i = 0; i < BUBBLES; i++) { const u = (t * (.16 + (i % 5) * .03) + i * .37) % 1, k = i % 6; dot.position.set(-5.5 + k * 2.2 + .12 * Math.sin(t * 2 + i), .4 + u * 4.3, GLASS - 1.4 - (k % 3) * 1.2); dot.scale.setScalar(.5 + u + (i % 3) * .2); dot.updateMatrix(); bubbles.setMatrixAt(i, dot.matrix); } bubbles.instanceMatrix.needsUpdate = true;
    });
    const glass = p.box(0xbfefff, [19, 4.2, .05], [0, 2.6, GLASS + .05], { transparent: true, opacity: .07, roughness: .05, depthWrite: false, shadow: false }); glass.renderOrder = 3;
    // The jellyfish in their columns, each its own light.
    [[-5.25, -1.5, 0xff7ad1], [SPOTS.jelly + .05, -2.05, 0x7aa8ff], [-2.95, -1.5, 0xb48bff]].forEach(([x, z, color], k) => {
      p.post(0x10263b, .66, .34, [x, .17, z]); p.post(0x10263b, .66, .3, [x, 3.75, z]); p.ring(color, .6, .022, [x, .36, z], { turn: [90, 0, 0], emissive: color, shadow: false }); p.ring(color, .6, .022, [x, 3.58, z], { turn: [90, 0, 0], emissive: color, shadow: false });
      const inside = new THREE.Mesh(new THREE.CylinderGeometry(.56, .56, 3.2, 30, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(.2).lerp(new THREE.Color(0x0a1f4a), .5), side: THREE.BackSide })), shell = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, 3.2, 30, 1, true), new THREE.MeshStandardMaterial({ color: 0xcfe9ff, transparent: true, opacity: .1, roughness: .05, depthWrite: false })); for (const m of [inside, shell]) { m.position.set(x, 1.96, z); group.add(m); } shell.renderOrder = 4;
      const all = [[-.14, 2.95, 1.05], [.17, 2.2, .85], [-.1, 1.45, 1.15], [.14, .95, .62]].map(([dx, y, size], i) => jellyfish({ color: [color, 0xffd1f1, 0x9fe8ff][(i + k) % 3 === 0 ? 1 : (i + k) % 3 === 1 ? 0 : 2], size: size * .8, seed: i * 1.7 + k }).at(x + dx, y, z + (i % 2 ? .1 : -.08))); for (const j of all) group.add(j.group); live.push(t => { for (const j of all) j.update(t); });
    }); p.lamp(0xc08bff, 5, [SPOTS.jelly, 1.9, -.7], 5);
    // The ice, a slide on it, and six penguins.
    const ICE = { color: 0xf2fbff, look: { roughness: .28, emissive: 0x21475c } }, ice = (size, at, turn = [0, 0, 0]) => p.box(ICE.color, size, at, { ...ICE.look, turn }); const IX = SPOTS.ice;
    ice([3.5, .36, 1.75], [IX, .18, -1.95]); ice([1.5, .42, .9], [IX - 1.0, .57, -2.3], [0, 12, 0]); ice([.95, .5, .75], [IX - 1.2, 1.0, -2.42], [0, -8, 0]); ice([.55, .75, .5], [IX + 1.35, .7, -2.5], [0, 25, 0]); ice([.4, .45, .4], [IX + .85, .58, -2.55], [0, 40, 0]); p.put(new THREE.PlaneGeometry(.62, 1.5).rotateX(-Math.PI / 2 + .42), 0xdff5ff, [IX - .28, .72, -1.72], { roughness: .1, emissive: 0x1d4a66, side: THREE.DoubleSide });
    const birds = Array.from({ length: 6 }, (_, i) => penguin({ size: [1, .92, 1.04, .86, .62, .95][i], seed: i })); for (const b of birds) group.add(b.group);
    const put = (b, x, y, z, turn) => { b.group.position.set(x, y, z); b.group.rotation.y = turn; };
    live.push((t, joy) => {
      const w = u => { const k = ((t * .34 + u) % 2 + 2) % 2, back = k > 1, q = back ? 2 - k : k; return { x: IX - 1.25 + 2.5 * q, turn: back ? -Math.PI / 2 : Math.PI / 2, go: Math.min(1, Math.sin(Math.PI * q) * 3) }; };
      for (const [n, u] of [[0, 0], [4, .22], [3, 1.1]]) { const at = w(u), face = at.turn * smooth(at.go) * (1 - joy); put(birds[n], at.x, .36 + joy * Math.abs(Math.sin(t * 7 + n)) * .12, -1.4 - (n % 3) * .12, face); birds[n].update(t, { walk: at.go * (1 - joy), flap: joy }); }
      put(birds[1], IX - 1.15, 1.25, -2.42, .25); birds[1].update(t, { flap: Math.max(joy, smooth(Math.sin(t * .6) * 4 - 3)) }); put(birds[2], IX + .55, .36 + joy * Math.abs(Math.sin(t * 6)) * .1, -2.1, -.2); birds[2].update(t, { flap: joy });
      // One climbs up, slides down on its belly, and goes round again.
      const s = (t * .16) % 1, down = smooth((s - .42) / .16), up = smooth((s - .74) / .24), on = s > .4 && s < .66; put(birds[5], IX - .28 + (s > .66 ? -.45 * Math.sin(Math.PI * up) : 0), s > .66 ? .36 + .72 * up : 1.08 - .72 * down, -2.25 + (s > .66 ? 1.25 * (1 - up) : 1.25 * down), s > .66 ? Math.PI : 0); birds[5].update(t, { slide: on, walk: s > .66 ? 1 : 0, flap: on ? 1 : 0 });
    });
    // The sea lion on its round stage, a little pool about it.
    const [lx, lz] = SPOTS.lion, lion = seaLion({ size: .92 }); p.post(0x57c9ee, 1.12, .06, [lx, .03, lz], { roughness: .08, emissive: 0x0d4a6b }); p.ring(0xe9f7fc, 1.12, .07, [lx, .06, lz], { turn: [90, 0, 0] }); p.post(0xf25f5c, .82, .34, [lx, .17, lz]); p.ring(0xffd23e, .82, .035, [lx, .33, lz], { turn: [90, 0, 0] }); lion.group.position.set(lx, .34, lz + .12); lion.group.rotation.y = -.55; group.add(lion.group);
    live.push((t, joy, toss) => lion.update(t, { ball: toss, clap: joy }));
    return p.done({ sky: 0x10263b, fog: [16, 40], mat: { x: 0, z: 0, heading: 0 }, update(second) {
      const joy = second > 0 && second < 31 ? smooth((second - SPOTS.clap[0]) / .5) * (1 - smooth((second - SPOTS.clap[1]) / .5)) : 0, up = (second - SPOTS.toss) / 1.15, toss = up > 0 && up < 1 ? 4 * 1.15 * up * (1 - up) : 0; for (const f of live) f(second, joy, toss);
    } });
  },
};
