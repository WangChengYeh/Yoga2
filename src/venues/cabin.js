// 破屋翻修's venue: the inside of a broken cabin in a cold wind, built from plain three.js
// shapes (no scanned files, no manifest: nothing to download). The renovation game
// (flow/renovation-game.js) owns what was chosen; this venue only paints the flags it is
// handed through renovate(view) — broken window or new glass, fireplace, roof, lamp, cat —
// and update({ idle }) keeps the snow, wind lines and fire alive around the lesson too.
import { disposeTree } from '../show-kit/dispose.js?v=0.17.99';

export default {
  id: 'cabin', name: '破屋',
  async build({ THREE, quality }) {
    const group = new THREE.Group(); group.name = 'Yoga2VenueCabin';
    const low = quality === 'low';
    const std = (color, { rz, rx, ry, seg, ...o } = {}) => new THREE.MeshStandardMaterial({ color, roughness: .85, ...o });
    const box = (parent, color, sx, sy, sz, x, y, z, o = {}) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), std(color, o));
      m.position.set(x, y, z); if (o.rz) m.rotation.z = o.rz; if (o.rx) m.rotation.x = o.rx; if (o.ry) m.rotation.y = o.ry;
      m.castShadow = m.receiveShadow = true; parent.add(m); return m;
    };
    const cyl = (parent, color, r0, r1, h, x, y, z, o = {}) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, o.seg || 10), std(color, o));
      m.position.set(x, y, z); if (o.rz) m.rotation.z = o.rz; if (o.rx) m.rotation.x = o.rx;
      m.castShadow = m.receiveShadow = true; parent.add(m); return m;
    };

    // Cold light first; renovate() warms it as the house is repaired.
    const hemi = new THREE.HemisphereLight(0xbdd3e8, 0x2c3440, .75); group.add(hemi);
    const moon = new THREE.DirectionalLight(0xaecbe8, 1.1); moon.position.set(-4, 6, 3); group.add(moon);
    const warm = new THREE.PointLight(0xffb45e, 0, 9, 1.6); warm.position.set(1.9, 1.4, -2.2); group.add(warm);

    // Floor, rug (later), walls of rough planks, a sagging roof with a hole.
    box(group, 0x6b4a32, 9, .12, 10.4, 0, -.06, .9);
    for (let i = -4; i <= 4; i++) box(group, i % 2 ? 0x71502f : 0x6a4a2c, .98, .03, 10.4, i, .015, .9);
    const rug = box(group, 0xa63d40, 3.4, .04, 2.4, 0, .05, .2); rug.visible = false;
    box(group, 0x8a6a4a, 9, 3.6, .18, 0, 1.8, -3.4);                    // back wall
    box(group, 0x7d5f40, .18, 3.6, 7.4, -4.4, 1.8, -.6);               // left wall
    box(group, 0x7d5f40, .18, 3.6, 7.4, 4.4, 1.8, -.6);                // right wall
    for (let i = 0; i < 6; i++) box(group, 0x6e5236, 9, .09, .05, 0, .45 + i * .58, -3.29);
    const gable = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-4.4, 0), new THREE.Vector2(4.4, 0), new THREE.Vector2(0, 1.95)]), { depth: .16, bevelEnabled: false }), std(0x84644a));
    gable.position.set(0, 3.55, -3.48); gable.castShadow = gable.receiveShadow = true; group.add(gable);
    const roofL = box(group, 0x4c3a2c, 5.2, .12, 7.8, -2.15, 4.15, -.6, { rz: .42 });
    const roofR = box(group, 0x54402e, 5.2, .12, 7.8, 2.15, 4.15, -.6, { rz: -.42 });
    roofL.castShadow = roofR.castShadow = false;
    for (const z of [-3, -1.2, .6, 2.4]) { box(group, 0x5a4230, 4.6, .14, .14, -2.1, 3.95, z, { rz: .42 }); box(group, 0x5a4230, 4.6, .14, .14, 2.1, 3.95, z, { rz: -.42 }); }
    // The hole in the roof: a dark gap with snow piled round it; patch / skylight cover it.
    const hole = box(group, 0x101722, 1.5, .06, 1.7, 1.55, 4.62, -1.4, { rz: -.42 });
    const holeSnow = new THREE.Group(); group.add(holeSnow);
    for (const [x, z, s] of [[.9, -2.1, .8], [2.2, -2, .7], [.95, -.75, .65], [2.25, -.8, .75]])
      box(holeSnow, 0xeaf2f8, s, .12, .5, x, 4.72 - Math.abs(x - 1.55) * .35, z, { rz: -.42 });
    const roofPatch = new THREE.Group(); roofPatch.visible = false; group.add(roofPatch);
    for (let i = 0; i < 4; i++) box(roofPatch, i % 2 ? 0x9a6b42 : 0x8a5f38, 1.7, .09, .42, 1.55, 4.66, -2.05 + i * .44, { rz: -.42 });
    const skylight = box(group, 0xbfe0f2, 1.5, .05, 1.7, 1.55, 4.68, -1.4, { rz: -.42, emissive: 0x39506b, transparent: true, opacity: .75 });
    skylight.visible = false;

    // The window in the back wall: broken panes and boards, then glass or a blanket curtain.
    const win = new THREE.Group(); win.position.set(-1.75, 2.05, -3.28); group.add(win);
    box(win, 0x3d2c1e, 1.7, .12, .1, 0, .78, 0); box(win, 0x3d2c1e, 1.7, .12, .1, 0, -.78, 0);
    box(win, 0x3d2c1e, .12, 1.68, .1, -.79, 0, 0); box(win, 0x3d2c1e, .12, 1.68, .1, .79, 0, 0);
    box(win, 0x3d2c1e, .07, 1.5, .07, 0, 0, 0); box(win, 0x3d2c1e, 1.5, .07, .07, 0, 0, 0);
    const night = box(win, 0x16233a, 1.5, 1.5, .03, 0, 0, -.06, { emissive: 0x0d1830 });
    night.castShadow = false;
    const broken = new THREE.Group(); win.add(broken);
    box(broken, 0x9fc7de, .62, .62, .02, -.38, .38, .02, { transparent: true, opacity: .45 });
    box(broken, 0x9fc7de, .4, .3, .02, .5, -.55, .02, { transparent: true, opacity: .4, rz: .5 });
    box(broken, 0x6e5236, 1.7, .2, .05, 0, -.15, .08, { rz: .28 });   // a board nailed across
    box(broken, 0x6e5236, 1.7, .2, .05, 0, .35, .08, { rz: -.18 });
    const glass = box(win, 0xcfe8f5, 1.5, 1.5, .02, 0, 0, .02, { transparent: true, opacity: .5, emissive: 0x2c4a63 });
    glass.visible = false;
    const curtain = new THREE.Group(); curtain.visible = false; win.add(curtain);
    for (let i = 0; i < 5; i++) box(curtain, i % 2 ? 0xb5543c : 0xa34a34, .3, 1.55, .06, -.6 + i * .3, 0, .1);
    box(curtain, 0xd8a540, 1.7, .06, .06, 0, .82, .1);

    // Fireplace (right) and the little stove that can replace it; fire is cones that flicker.
    const hearth = new THREE.Group(); hearth.position.set(2.15, 0, -3.05); group.add(hearth);
    box(hearth, 0x7a4a3a, 1.7, 2.5, .55, 0, 1.25, 0);
    box(hearth, 0x8a5a44, 1.9, .16, .7, 0, 1.55, .05);
    box(hearth, 0x1c1410, .95, .95, .1, 0, .55, .3);
    for (let i = 0; i < 4; i++) box(hearth, 0x6e4030, 1.7, .07, .57, 0, .35 + i * .55, 0);
    const fire = new THREE.Group(); fire.position.set(0, .18, .34); hearth.add(fire);
    const flames = [];
    for (const [x, s, c] of [[-.22, .5, 0xff7a2e], [0, .72, 0xffa63e], [.22, .46, 0xff8a34]]) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(.17 * s * 2, .62 * s * 1.6, 7), std(c, { emissive: c, emissiveIntensity: .9 }));
      f.position.set(x, .3 * s * 1.6, 0); fire.add(f); flames.push(f);
    }
    cyl(fire, 0x4a3220, .06, .06, .7, 0, .06, 0, { rz: Math.PI / 2 });
    fire.visible = false;
    const stove = new THREE.Group(); stove.position.set(2.15, 0, -2.7); stove.visible = false; group.add(stove);
    cyl(stove, 0x333a42, .42, .46, .95, 0, .55, 0, { seg: 14 });
    cyl(stove, 0x22282e, .11, .11, 1.7, 0, 1.8, -.15);
    box(stove, 0xff9a3e, .4, .34, .04, 0, .55, .45, { emissive: 0xff7a2e, emissiveIntensity: .8 });

    // Furniture: a crooked table, the chair that may be burned, a bed with a thin blanket.
    const table = new THREE.Group(); table.position.set(-2.15, 0, -1.35); table.rotation.z = .03; group.add(table);
    box(table, 0x8a6238, 1.5, .09, .9, 0, .78, 0);
    for (const [x, z] of [[-.65, -.35], [.65, -.35], [-.65, .35], [.65, .35]]) box(table, 0x6e4c2a, .09, .78, .09, x, .39, z);
    const chair = new THREE.Group(); chair.position.set(-1.15, 0, -1.25); chair.rotation.y = -.5; group.add(chair);
    box(chair, 0x7d5836, .55, .07, .5, 0, .48, 0); box(chair, 0x7d5836, .55, .65, .07, 0, .85, -.24);
    for (const [x, z] of [[-.23, -.2], [.23, -.2], [-.23, .2], [.23, .2]]) box(chair, 0x63452a, .07, .48, .07, x, .24, z);
    const bed = new THREE.Group(); bed.position.set(3.35, 0, .4); bed.rotation.y = Math.PI / 2; group.add(bed);
    box(bed, 0x6e4c2a, 2.1, .28, 1.05, 0, .25, 0); box(bed, 0xd8d2c4, 2, .18, .95, 0, .48, 0);
    box(bed, 0x7d8aa0, 1.25, .1, .98, .35, .58, 0); box(bed, 0xf0eadc, .5, .14, .7, -.72, .6, 0);

    // Things the choices can add: lamp, plant bucket, a pot of soup, the cat, yoga corner.
    const lamp = new THREE.Group(); lamp.position.set(-2.15, .83, -1.35); lamp.visible = false; group.add(lamp);
    cyl(lamp, 0x3a3a3a, .05, .09, .3, 0, .15, 0);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(.24, .3, 12, 1, true), std(0xffd9a0, { emissive: 0xffb45e, emissiveIntensity: .9, side: THREE.DoubleSide }));
    shade.position.y = .42; lamp.add(shade);
    const plant = new THREE.Group(); plant.position.set(1.05, 0, -1.6); plant.visible = false; group.add(plant);
    cyl(plant, 0x5a7a8a, .3, .24, .45, 0, .23, 0, { seg: 12 });
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; box(plant, 0x4d8a4d, .07, .55, .02, Math.cos(a) * .14, .68, Math.sin(a) * .14, { rz: Math.cos(a) * .5, rx: -Math.sin(a) * .5 }); }
    box(plant, 0xe87a9a, .16, .16, .16, 0, .95, 0);
    const meal = new THREE.Group(); meal.position.set(-2.0, .83, -1.2); meal.visible = false; group.add(meal);
    cyl(meal, 0x444c54, .3, .26, .3, 0, .15, 0, { seg: 14 });
    cyl(meal, 0xe8a34e, .27, .27, .04, 0, .31, 0, { seg: 14, emissive: 0x8a4a10 });
    const cat = new THREE.Group(); cat.position.set(-1.15, 0, -2.4); cat.visible = false; group.add(cat);
    const body = new THREE.Mesh(new THREE.SphereGeometry(.24, 12, 9), std(0xd88a4e)); body.scale.set(1.25, .72, .9); body.position.y = .17; cat.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.16, 12, 9), std(0xe09a5a)); head.position.set(.3, .3, 0); cat.add(head);
    for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.ConeGeometry(.06, .13, 5), std(0xd88a4e)); ear.position.set(.3, .46, s * .09); cat.add(ear); }
    cyl(cat, 0xc47a42, .035, .02, .5, -.34, .22, .12, { rz: 1.1 });
    const yogaCorner = new THREE.Group(); yogaCorner.visible = false; group.add(yogaCorner);
    box(yogaCorner, 0x3e7d6b, 1.1, .05, 2.1, -3.55, .06, .7);
    cyl(yogaCorner, 0xe8b34e, .16, .16, .5, -3.55, .3, -.15, { rx: Math.PI / 2 });
    const neighbors = new THREE.Group(); neighbors.visible = false; group.add(neighbors);
    for (const [x, z, c] of [[-2.75, -2.45, 0x5a7db5], [3.05, -1.15, 0xb55a7d]]) {
      cyl(neighbors, c, .26, .34, 1.05, x, .55, z, { seg: 10 });
      const h = new THREE.Mesh(new THREE.SphereGeometry(.21, 12, 9), std(0xe8c39a)); h.position.set(x, 1.32, z); neighbors.add(h);
      box(neighbors, 0xd8a540, .34, .22, .24, x * .82, .75, z + .45);   // the bread they brought
    }
    // A pile of gathered wood by the door.
    const woodPile = new THREE.Group(); woodPile.position.set(-3.9, 0, 1.9); woodPile.visible = false; group.add(woodPile);
    for (let i = 0; i < 6; i++) cyl(woodPile, 0x7d5836, .07, .07, .9, (i % 3 - 1) * .17, .08 + Math.floor(i / 3) * .15, 0, { rx: Math.PI / 2 });

    // Story props the choices reveal: the chopped wall hole, grandma, the treasure chest,
    // food on the table, a studio sign. Burned furniture simply disappears (renovate).
    const wallHole = new THREE.Group(); wallHole.visible = false; group.add(wallHole);
    box(wallHole, 0x101722, 1.3, 1.6, .06, .55, 1.5, -3.28, { emissive: 0x0d1830 });
    for (const [x, y, rz] of [[-.15, 2.25, .5], [1.25, 2.2, -.4], [-.1, .75, -.3], [1.2, .8, .35]])
      box(wallHole, 0x6e5236, .55, .12, .08, x, y, -3.24, { rz });
    box(wallHole, 0xeaf2f8, 1.2, .14, .3, .55, .68, -3.15);
    const grandma = new THREE.Group(); grandma.position.set(-3.15, 0, -2.35); grandma.visible = false; group.add(grandma);
    cyl(grandma, 0x6a4a7d, .27, .38, 1.05, 0, .55, 0, { seg: 10 });
    const gh = new THREE.Mesh(new THREE.SphereGeometry(.21, 12, 9), std(0xe8c39a)); gh.position.y = 1.32; grandma.add(gh);
    const bun = new THREE.Mesh(new THREE.SphereGeometry(.13, 10, 8), std(0xd8d8d8)); bun.position.set(0, 1.52, -.06); grandma.add(bun);
    cyl(grandma, 0x8a6a4a, .025, .025, 1.05, .38, .55, .1, { rz: .12 });
    const chest = new THREE.Group(); chest.position.set(1.15, 0, -.55); chest.rotation.y = -.35; chest.visible = false; group.add(chest);
    box(chest, 0x5a3a22, .95, .5, .6, 0, .25, 0);
    box(chest, 0x6e4a2c, .95, .14, .6, 0, .62, -.22, { rx: -.85 });
    box(chest, 0xf2c14e, .8, .16, .45, 0, .52, 0, { emissive: 0x8a6410 });
    const food = new THREE.Group(); food.visible = false; group.add(food);
    cyl(food, 0xb8bec4, .09, .09, .16, -1.75, .91, -1.05, { seg: 10 });       // the mystery can
    box(food, 0xd8a540, .42, .16, .24, -2.45, .91, -1.6, { rz: .06 });        // bread
    const sign = new THREE.Group(); sign.position.set(0, 3.05, -3.22); sign.visible = false; group.add(sign);
    box(sign, 0x3e7d6b, 2.3, .5, .07, 0, 0, 0);
    box(sign, 0xf6e9c8, 2.0, .3, .02, 0, 0, .05);

    // Snow drifting in through the window and the roof hole, and wind lines across the room.
    const SNOW = low ? 90 : 220, snowPos = new Float32Array(SNOW * 3), snowSeed = [];
    for (let i = 0; i < SNOW; i++) { snowSeed.push([Math.random(), Math.random(), Math.random()]); }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    const snowMat = new THREE.PointsMaterial({ color: 0xffffff, size: .045, transparent: true, opacity: .9, depthWrite: false });
    const snow = new THREE.Points(snowGeo, snowMat); group.add(snow);
    const wind = new THREE.Group(); group.add(wind);
    const windLines = [];
    for (let i = 0; i < (low ? 5 : 9); i++) {
      const m = box(wind, 0xcfe4f5, .8, .018, .018, 0, 0, 0, { transparent: true, opacity: .35, emissive: 0x6a8aaa });
      m.castShadow = m.receiveShadow = false; windLines.push(m);
    }

    // Stage sparkles around Luna during an act (gold joy / blue tears / red embers /
    // white surprise), coloured by mood; low quality gets a third of them.
    const SPARKS = low ? 26 : 80, sparkPos = new Float32Array(SPARKS * 3), sparkSeed = [];
    for (let i = 0; i < SPARKS; i++) sparkSeed.push([Math.random(), Math.random(), Math.random()]);
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    const sparkMat = new THREE.PointsMaterial({ color: 0xffd98a, size: .07, transparent: true, opacity: 0, depthWrite: false });
    const sparks = new THREE.Points(sparkGeo, sparkMat); sparks.visible = false; group.add(sparks);
    const MOOD_SPARK = { joy: 0xffd98a, sad: 0x8fc3e8, anger: 0xff7a5c, surprise: 0xffffff };
    let view = { flags: {}, warmth: 0, comfort: 0 }, actSeq = 0, actStart = -9, baseWarm = 0;
    function renovate(next) {
      view = next || view;
      const f = view.flags || {};
      broken.visible = !f.windowFixed && !f.curtain;
      glass.visible = Boolean(f.windowFixed);
      curtain.visible = Boolean(f.curtain);
      fire.visible = Boolean(f.fireplace);
      hearth.visible = !f.stove;
      stove.visible = Boolean(f.stove);
      chair.visible = !f.chairBurned;
      table.visible = !f.tableBurned;
      bed.visible = !f.bedBurned;
      wallHole.visible = Boolean(f.wallHole);
      grandma.visible = Boolean(f.grandma);
      chest.visible = Boolean(f.treasure);
      food.visible = Boolean(f.can || f.bread);
      sign.visible = Boolean(f.studio);
      hole.visible = !f.roofFixed && !f.skylight;
      holeSnow.visible = hole.visible;
      roofPatch.visible = Boolean(f.roofFixed);
      skylight.visible = Boolean(f.skylight);
      plant.visible = Boolean(f.plant);
      meal.visible = Boolean(f.meal);
      cat.visible = Boolean(f.cat);
      yogaCorner.visible = Boolean(f.yogaCorner);
      neighbors.visible = Boolean(f.neighbors);
      woodPile.visible = Boolean(f.gathered);
      lamp.visible = view.comfort >= 3;
      rug.visible = view.comfort >= 2;
      const warmth = view.warmth || 0;
      // Gentle firelight, not a floodlight (the person, 2026-12-16: 「背景的火太亮了」).
      baseWarm = (f.fireplace ? 8 : f.stove ? 5 : 0) + (lamp.visible ? 2.5 : 0);
      warm.intensity = baseWarm;
      hemi.intensity = .68 + Math.min(warmth, 8) * .025;
      hemi.color.set(warmth >= 5 ? 0xffe2c0 : warmth >= 2 ? 0xd8e2ea : 0xbdd3e8);
      moon.intensity = Math.max(.35, 1.1 - warmth * .1);
      snowMat.opacity = Math.max(.12, .9 - warmth * .11);
      wind.visible = warmth < 5;
    }
    renovate(view);

    return {
      group,
      mat: Object.freeze({ x: 0, z: 0, heading: 0 }),
      sky: 0x141e30, fog: null,
      renovate,
      get renovationWarmth() { return view.warmth || 0; },
      get renovationMood() { return view.mood?.id || 'sad'; },
      get renovationAct() { return view.act || null; },
      get renovationTemp() { return view.vitals?.temp ?? 64; },
      update({ idle = 0, t = null } = {}) {
        const time = t ?? idle;
        const drift = Math.max(.15, 1 - (view.warmth || 0) * .12);
        for (let i = 0; i < SNOW; i++) {
          const [a, b, c] = snowSeed[i];
          snowPos[i * 3] = -3.6 + ((a * 7.2 + time * .35 * drift) % 7.2);
          snowPos[i * 3 + 1] = .2 + ((b * 3.6 - time * (.25 + c * .3) * drift) % 3.6 + 3.6) % 3.6;
          snowPos[i * 3 + 2] = -3.1 + c * 5.4;
        }
        snowGeo.attributes.position.needsUpdate = true;
        windLines.forEach((m, i) => {
          const u = (time * .55 + i / windLines.length) % 1;
          m.position.set(-3.4 + u * 6.8, 1 + (i % 4) * .55 + Math.sin(time * 2 + i) * .08, -2.6 + (i % 3) * .9);
          m.material.opacity = .35 * Math.sin(u * Math.PI) * drift;
        });
        flames.forEach((f, i) => { const s = 1 + Math.sin(time * 9 + i * 2.1) * .16; f.scale.set(1, s, 1); });
        // The act's stage effects: sparkles swirl up (tears fall for sad), the warm
        // light swells on a happy beat, snow thickens on a sad/cold one.
        const act = view.act;
        if (act && act.seq !== actSeq) { actSeq = act.seq; actStart = time; sparkMat.color.set(MOOD_SPARK[act.mood] || 0xffd98a); }
        const actU = act ? (time - actStart) / ((act.durationMs || 3000) / 1000) : 2;
        const onStage = act && actU >= 0 && actU < 1;
        sparks.visible = Boolean(onStage);
        if (onStage) {
          sparkMat.opacity = .95 * Math.sin(Math.min(1, actU) * Math.PI);
          const fall = act.mood === 'sad' ? -1 : 1;
          for (let i = 0; i < SPARKS; i++) {
            const [a, b, c] = sparkSeed[i], ang = a * Math.PI * 2 + time * (1.2 + c);
            const r = .45 + b * .85, rise = ((c + actU * (fall > 0 ? 1 : .7)) % 1) * 2.1;
            sparkPos[i * 3] = Math.cos(ang) * r;
            sparkPos[i * 3 + 1] = fall > 0 ? .15 + rise : 2.25 - rise;
            sparkPos[i * 3 + 2] = Math.sin(ang) * r * .7 + .2;
          }
          sparkGeo.attributes.position.needsUpdate = true;
          // Set from the base, never +=: accumulating every frame blew the
          // whole room out to orange within a second (2026-12-16 screenshot).
          warm.intensity = baseWarm + (act.mood === 'joy' ? Math.sin(actU * Math.PI) * 3.5 : 0);
          if (act.mood === 'sad' || act.mood === 'anger') snowMat.opacity = Math.min(1, snowMat.opacity + .25 * Math.sin(actU * Math.PI));
        }
        if (cat.visible) cat.position.y = Math.sin(time * 1.8) * .012;   // breathing
      },
      dispose() { disposeTree(group); },
    };
  },
};
