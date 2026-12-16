// 破屋翻修's venue, by gkmike (pull request 742): the inside of a broken cabin in a cold wind, out of plain shapes. The
// show (shows/cabin.js) says what has happened; the place follows: broken window or new glass, fireplace or stove, roof,
// cat, grandma, neighbours… The warmer the house, the warmer the light and the less snow.
import { place } from '../show-kit/place.js?v=0.17.103';

export default {
  id: 'cabin', name: '破屋翻修',
  async build({ THREE, quality }) {
    const p = place({ THREE, quality, name: 'cabin' }), all = [];
    // Shapes that come and go together are one thing: pile(when) collects them by colour, so each is few draw calls.
    const pile = (when = null, at = [0, 0, 0], turn = 0) => {
      const g = new THREE.Group(), looks = new Map(); g.position.set(...at); g.rotation.y = turn; p.group.add(g);
      const add = (color, geometry, x, y, z, { rx = 0, ry = 0, rz = 0, ...look } = {}) => {
        const key = JSON.stringify([color, look]); if (!looks.has(key)) looks.set(key, { color, look, list: [] });
        looks.get(key).list.push(geometry.toNonIndexed().rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z)); return thing;
      };
      const thing = { group: g, when, add,
        box: (color, sx, sy, sz, x, y, z, o) => add(color, new THREE.BoxGeometry(sx, sy, sz), x, y, z, o),
        cyl: (color, r0, r1, h, x, y, z, { seg = 10, ...o } = {}) => add(color, new THREE.CylinderGeometry(r0, r1, h, seg), x, y, z, o),
        ball: (color, r, x, y, z, [a, b, c] = [1, 1, 1], o) => add(color, new THREE.SphereGeometry(r, 12, 9).scale(a, b, c), x, y, z, o),
        close() { for (const { color, look, list } of looks.values()) { const { shadow = true, ...rest } = look, m = new THREE.Mesh(list.length > 1 ? p.merge(list) : list[0], p.paint(color, { roughness: .85, ...rest })); m.castShadow = shadow; m.receiveShadow = true; g.add(m); } } };
      all.push(thing); return thing;
    };

    // Cold light first; it warms as the house is repaired.
    const sky = p.air(0xbdd3e8, 0x2c3440, .75), moon = p.sun(0xaecbe8, 1.1, [-4, 6, 3], 6), hearthLight = p.lamp(0xffb45e, 0, [1.9, 1.4, -2.2], 9);

    // The house: floor, walls of rough planks, a sagging roof with a hole. The floor's top is y = 0: that is where she stands.
    const house = pile(), under = { shadow: false };
    house.box(0x6b4a32, 9, .12, 10.4, 0, -.09, .9, under); for (let i = -4; i <= 4; i++) house.box(i % 2 ? 0x71502f : 0x6a4a2c, .98, .03, 10.4, i, -.015, .9, under);
    house.box(0x8a6a4a, 9, 3.6, .18, 0, 1.8, -3.4); for (const x of [-4.4, 4.4]) house.box(0x7d5f40, .18, 3.6, 7.4, x, 1.8, -.6);
    for (let i = 0; i < 6; i++) house.box(0x6e5236, 9, .09, .05, 0, .45 + i * .58, -3.29);
    const gable = new THREE.Shape([new THREE.Vector2(-4.4, 0), new THREE.Vector2(4.4, 0), new THREE.Vector2(0, 1.95)]); house.add(0x84644a, new THREE.ExtrudeGeometry(gable, { depth: .16, bevelEnabled: false }), 0, 3.55, -3.48);
    const tilted = (thing, color, size, x, y, z, side) => { const g = new THREE.BoxGeometry(...size).rotateZ(side * -.42); thing.add(color, g, x, y, z, under); };
    for (const s of [-1, 1]) { tilted(house, s < 0 ? 0x4c3a2c : 0x54402e, [5.2, .12, 7.8], s * 2.15, 4.15, -.6, s); for (const z of [-3, -1.2, .6, 2.4]) tilted(house, 0x5a4230, [4.6, .14, .14], s * 2.1, 3.95, z, s); }
    const hole = pile(({ has }) => !has('roofFixed') && !has('skylight')); tilted(hole, 0x101722, [1.5, .06, 1.7], 1.55, 4.32, -1.4, 1);
    for (const [x, z, s] of [[.9, -2.1, .8], [2.2, -2, .7], [.95, -.75, .65], [2.25, -.8, .75]]) tilted(hole, 0xeaf2f8, [s, .12, .5], x, 4.3 - (x - 1.55) * .45, z, 1);
    const patch = pile(({ has }) => has('roofFixed')); for (let i = 0; i < 4; i++) tilted(patch, i % 2 ? 0x9a6b42 : 0x8a5f38, [1.7, .09, .42], 1.55, 4.3, -2.05 + i * .44, 1);
    const stars = pile(({ has }) => has('skylight')); tilted(stars, 0xbfe0f2, [1.5, .05, 1.7], 1.55, 4.31, -1.4, 1); for (const [x, z] of [[1.1, -1.9], [1.5, -1.1], [1.9, -1.7], [2, -.9]]) stars.ball(0xffffff, .03, x, 4.25 - (x - 1.55) * .45, z, undefined, { emissive: 0xfff3c0, emissiveIntensity: 1 });

    // The window in the back wall: broken panes and boards, then glass or a blanket curtain.
    const at = [-1.75, 2.05, -3.28], frame = pile(null, at), wood = 0x3d2c1e;
    for (const s of [-1, 1]) { frame.box(wood, 1.7, .12, .1, 0, s * .78, 0); frame.box(wood, .12, 1.68, .1, s * .79, 0, 0); } frame.box(wood, .07, 1.5, .07, 0, 0, 0); frame.box(wood, 1.5, .07, .07, 0, 0, 0); frame.box(0x16233a, 1.5, 1.5, .03, 0, 0, -.06, { emissive: 0x0d1830, shadow: false });
    const broken = pile(({ has }) => !has('windowFixed') && !has('curtain'), at); broken.box(0x9fc7de, .62, .62, .02, -.38, .38, .02, { transparent: true, opacity: .45 }); broken.box(0x9fc7de, .4, .3, .02, .5, -.55, .02, { transparent: true, opacity: .45, rz: .5 }); broken.box(0x6e5236, 1.7, .2, .05, 0, -.15, .08, { rz: .28 }); broken.box(0x6e5236, 1.7, .2, .05, 0, .35, .08, { rz: -.18 });
    pile(({ has }) => has('windowFixed'), at).box(0xcfe8f5, 1.5, 1.5, .02, 0, 0, .02, { transparent: true, opacity: .5, emissive: 0x2c4a63 });
    const curtain = pile(({ has }) => has('curtain'), at); for (let i = 0; i < 5; i++) curtain.box(i % 2 ? 0xb5543c : 0xa34a34, .3, 1.55, .06, -.6 + i * .3, 0, .1); curtain.box(0xd8a540, 1.7, .06, .06, 0, .82, .1);

    // The fireplace and the little stove that can take its place; the fire flickers.
    const hearth = pile(({ has }) => !has('stove'), [2.15, 0, -3.05]); hearth.box(0x7a4a3a, 1.7, 2.5, .55, 0, 1.25, 0).box(0x8a5a44, 1.9, .16, .7, 0, 1.55, .05).box(0x1c1410, .95, .95, .1, 0, .55, .3); for (let i = 0; i < 4; i++) hearth.box(0x6e4030, 1.7, .07, .57, 0, .35 + i * .55, 0);
    const flames = []; const fire = pile(({ has }) => has('fireplace'), [2.15, .18, -2.71]); fire.cyl(0x4a3220, .06, .06, .7, 0, .06, 0, { rz: Math.PI / 2 });
    for (const [x, s, c] of [[-.22, .5, 0xff7a2e], [0, .72, 0xffa63e], [.22, .46, 0xff8a34]]) { const f = new THREE.Mesh(new THREE.ConeGeometry(.34 * s, s, 7).translate(0, .5 * s, 0), p.paint(c, { emissive: c, emissiveIntensity: .9 })); f.position.x = x; fire.group.add(f); flames.push(f); }
    pile(({ has }) => has('stove'), [2.15, 0, -2.7]).cyl(0x333a42, .42, .46, .95, 0, .55, 0, { seg: 14 }).cyl(0x22282e, .11, .11, 1.7, 0, 1.8, -.15).box(0xff9a3e, .4, .34, .04, 0, .55, .45, { emissive: 0xff7a2e, emissiveIntensity: .8 });

    // Furniture: a table, the chair that may be burned, a bed with a thin blanket; and what the choices add.
    const legs = (thing, color, w, d, h, t) => { for (const x of [-w, w]) for (const z of [-d, d]) thing.box(color, t, h, t, x, h / 2, z); };
    const table = pile(({ has }) => !has('tableBurned'), [-2.15, 0, -1.6]); table.box(0x8a6238, 1.5, .09, .9, 0, .78, 0); legs(table, 0x6e4c2a, .65, .35, .78, .09);
    const chair = pile(({ has }) => !has('chairBurned'), [-1.5, 0, -1.2], .5); chair.box(0x7d5836, .55, .07, .5, 0, .48, 0); chair.box(0x7d5836, .55, .65, .07, 0, .85, -.24); legs(chair, 0x63452a, .23, .2, .48, .07);
    pile(({ has }) => !has('bedBurned'), [3.35, 0, -.6], Math.PI / 2).box(0x6e4c2a, 2.1, .28, 1.05, 0, .25, 0).box(0xd8d2c4, 2, .18, .95, 0, .48, 0).box(0x7d8aa0, 1.25, .1, .98, .35, .58, 0).box(0xf0eadc, .5, .14, .7, -.72, .6, 0);
    pile(({ meter }) => meter('comfort') >= 2).box(0x7d3538, 3.4, .012, 2.4, 0, .002, .1, { shadow: false });   // a rug, thin: she stands on it
    const lamp = pile(({ meter, has }) => meter('comfort') >= 3 && !has('tableBurned'), [-2.6, .83, -1.7]); lamp.cyl(0x3a3a3a, .05, .09, .3, 0, .15, 0); lamp.add(0xffd9a0, new THREE.ConeGeometry(.24, .3, 12, 1, true), 0, .42, 0, { emissive: 0xffb45e, emissiveIntensity: .9, side: THREE.DoubleSide });
    const plant = pile(({ has }) => has('plant'), [1.05, 0, -1.6]); plant.cyl(0x5a7a8a, .3, .24, .45, 0, .23, 0, { seg: 12 }); for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; plant.box(0x4d8a4d, .07, .55, .02, Math.cos(a) * .14, .68, Math.sin(a) * .14, { rz: -Math.cos(a) * .4, rx: Math.sin(a) * .4 }); plant.ball(i % 2 ? 0xe87a9a : 0xffc2d4, .07, Math.cos(a) * .24, .95, Math.sin(a) * .24); }
    pile(({ has }) => has('meal') && !has('tableBurned'), [-1.85, .83, -1.5]).cyl(0x444c54, .3, .26, .3, 0, .15, 0, { seg: 14 }).cyl(0xe8a34e, .27, .27, .04, 0, .31, 0, { seg: 14, emissive: 0x8a4a10 });
    pile(({ has }) => has('can') && !has('tableBurned'), [-2.6, .83, -1.35]).cyl(0xb8bec4, .09, .09, .16, 0, .08, 0);
    const logs = pile(({ has }) => has('gathered'), [-3.7, 0, -2.4], .2); for (let i = 0; i < 6; i++) logs.cyl(0x7d5836, .07, .07, .9, (i % 3 - 1) * .17, .08 + Math.floor(i / 3) * .15, 0, { rx: Math.PI / 2 });
    pile(({ has }) => has('bread') && !has('tableBurned')).box(0xd8a540, .42, .16, .24, -2.35, .91, -1.35, { ry: .3 });
    const cat = pile(({ has }) => has('cat'), [-.95, 0, -.75], -.6); cat.ball(0xd88a4e, .24, 0, .17, 0, [1.25, .72, .9]).ball(0xe09a5a, .16, .3, .3, 0).cyl(0xc47a42, .035, .02, .5, -.34, .22, .12, { rz: 1.1 }).ball(0xf2c14e, .035, .4, .17, 0); for (const s of [-1, 1]) { cat.add(0xd88a4e, new THREE.ConeGeometry(.06, .13, 5), .3, .46, s * .09); cat.ball(0x2a2018, .022, .44, .33, s * .06); }
    pile(({ has }) => has('yogaCorner')).box(0x3e7d6b, .8, .02, 1.9, -3.4, .011, .2).cyl(0xe8b34e, .13, .13, .6, -3.4, .15, -.95, { rz: Math.PI / 2 });

    // People who come by: round and simple, like the town's own passers-by.
    const person = (thing, color, x, z, hair) => thing.cyl(color, .17, .34, 1, x, .5, z, { seg: 14 }).ball(color, .19, x, 1.02, z).ball(0xe8c39a, .2, x, 1.32, z).ball(hair, .21, x, 1.37, z - .04, [1, .9, .95]).ball(0x2a2018, .022, x - .07, 1.33, z + .19).ball(0x2a2018, .022, x + .07, 1.33, z + .19);
    const grandma = person(pile(({ has }) => has('grandma')), 0x6a4a7d, .95, -2.3, 0xd8d8d8); grandma.ball(0xd8d8d8, .11, .95, 1.6, -2.38).cyl(0x8a6a4a, .025, .025, 1, 1.28, .5, -2.1);
    const neighbours = pile(({ has }) => has('neighbors')); person(neighbours, 0x5a7db5, -1.5, -2.95, 0x3a2a20); person(neighbours, 0xb55a7d, -.8, -2.85, 0x6a3a20); neighbours.box(0xd8a540, .34, .2, .22, -.8, .78, -2.52);

    // What the story opens: the hole where the wall was sold, the chest from under the floor, the studio's board.
    const gap = pile(({ has }) => has('wallHole')); gap.box(0x101722, 1.3, 1.6, .06, .35, 1.5, -3.28, { emissive: 0x0d1830 }); for (const [x, y, rz] of [[-.35, 2.25, .5], [1.05, 2.2, -.4], [-.3, .75, -.3], [1, .8, .35]]) gap.box(0x6e5236, .55, .12, .08, x, y, -3.24, { rz }); gap.box(0xeaf2f8, 1.2, .14, .3, .35, .68, -3.15);
    const mended = pile(({ has }) => has('reinforced') && !has('wallHole')); for (let i = 0; i < 5; i++) mended.box(i % 2 ? 0x9a6b42 : 0x8a5f38, 1.6, .32, .06, .35, .85 + i * .33, -3.27, { rz: i % 2 ? .03 : -.02 });
    pile(({ has }) => has('treasure'), [1.15, 0, -.9], -.45).box(0x5a3a22, .7, .34, .46, 0, .17, 0).box(0x6e4a2c, .7, .1, .46, 0, .5, -.24, { rx: -1.1 }).box(0xf2c14e, .58, .1, .34, 0, .33, 0, { emissive: 0x8a6410 });
    const board = p.sign('Luna 瑜伽教室', [2.3, .5], [0, 3.1, -3.24], { color: '#3e7d6b', ink: '#f6e9c8' });
    for (const thing of all) thing.close();

    // Snow drifting in through the window and the roof, and the wind across the room.
    const SNOW = p.low ? 80 : 200, spot = new Float32Array(SNOW * 3), seed = Array.from({ length: SNOW }, (_, i) => [1, 2, 3].map(k => Math.abs(Math.sin(i * 12.9898 * k + k) * 43758.5453) % 1));
    const flakes = new THREE.BufferGeometry(); flakes.setAttribute('position', new THREE.BufferAttribute(spot, 3)); const white = new THREE.PointsMaterial({ color: 0xffffff, size: .045, transparent: true, opacity: .9, depthWrite: false }), snow = new THREE.Points(flakes, white); snow.frustumCulled = false; p.group.add(snow);
    const wind = Array.from({ length: p.low ? 4 : 7 }, () => p.box(0xcfe4f5, [.8, .014, .014], [0, 0, 0], { transparent: true, opacity: .25, emissive: 0x6a8aaa, shadow: false }));
    // Sparkles round her while she acts: gold for joy, blue tears, red for anger, white for a surprise.
    const SPARKS = p.low ? 26 : 80, spark = new Float32Array(SPARKS * 3), sparkAt = new THREE.BufferGeometry(); sparkAt.setAttribute('position', new THREE.BufferAttribute(spark, 3));
    const glow = new THREE.PointsMaterial({ color: 0xffd98a, size: .07, transparent: true, opacity: 0, depthWrite: false }), sparks = new THREE.Points(sparkAt, glow); sparks.frustumCulled = false; p.group.add(sparks);
    const SAD = ['sacrifice', 'shiver-carry', 'heartbreak', 'gnaw-bread', 'freeze', 'plant-hope', 'sad', 'faint'], ANGRY = ['axe-chop', 'burn-drama', 'anger-point', 'accuse', 'villain-laugh'], SURPRISED = ['revelation', 'suspicious-eat', 'treasure-cry', 'spider-panic'];
    const cold = new THREE.Color(0xbdd3e8), cosy = new THREE.Color(0xffe2c0);

    return p.done({
      sky: 0x141e30,
      update(second, now) {
        for (const t of all) if (t.when) t.group.visible = Boolean(t.when(now));
        board.visible = now.has('studio');
        const warmth = now.meter('warmth'), u = Math.max(0, Math.min(1, warmth / 9)), doing = now.act, beat = doing ? Math.sin(Math.min(1, (now.at || 0) / 3.8) * Math.PI) : 0, sad = SAD.includes(doing), angry = ANGRY.includes(doing), joy = !sad && !angry && !SURPRISED.includes(doing), drift = 1 - u * .7, lit = now.has('fireplace') ? 8 : now.has('stove') ? 5 : 0;
        // Gentle firelight, not a floodlight (gkmike's own note, 2026-12-16).
        hearthLight.intensity = (lit + (lamp.group.visible ? 2.5 : 0) + (joy ? beat * 3.5 : 0)) * (1 + Math.sin(second * 7) * .05); sky.intensity = .75 + u * .3; sky.color.lerpColors(cold, cosy, u); moon.intensity = 1.1 - u * .35;
        flames.forEach((f, i) => f.scale.set(1, 1 + Math.sin(second * 9 + i * 2.1) * .16, 1));
        white.opacity = Math.min(1, .9 - u * .75 + (sad || angry ? beat * .25 : 0)); seed.forEach(([a, b, c], i) => { spot[i * 3] = -3.6 + (a * 7.2 + second * .35 * drift) % 7.2; spot[i * 3 + 1] = .2 + ((b * 3.6 - second * (.25 + c * .3) * drift) % 3.6 + 3.6) % 3.6; spot[i * 3 + 2] = -3.1 + c * 3.6; }); flakes.attributes.position.needsUpdate = true;
        wind.forEach((m, i) => { const k = (second * .55 + i / wind.length) % 1; m.visible = warmth < 5; m.position.set(-3.4 + k * 6.8, 1 + (i % 4) * .55 + Math.sin(second * 2 + i) * .08, -2.6 + (i % 3) * .5); });
        sparks.visible = beat > .01; if (sparks.visible) {
          glow.opacity = beat * .95; glow.color.set(sad ? 0x8fc3e8 : angry ? 0xff7a5c : joy ? 0xffd98a : 0xffffff);
          for (let i = 0; i < SPARKS; i++) { const [a, b, c] = [1, 2, 3].map(k => Math.abs(Math.sin(i * 78.233 * k + k) * 43758.5453) % 1), turn = a * Math.PI * 2 + second * (1.2 + c), r = .45 + b * .85, rise = (c + now.at / 3.8) % 1 * 2.1; spark[i * 3] = Math.cos(turn) * r; spark[i * 3 + 1] = sad ? 2.25 - rise : .15 + rise; spark[i * 3 + 2] = Math.sin(turn) * r * .7 + .2; }
          sparkAt.attributes.position.needsUpdate = true;
        }
        cat.group.position.y = Math.sin(second * 1.8) * .012; // breathing
      },
    });
  },
};
