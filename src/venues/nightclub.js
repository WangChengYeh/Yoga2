// 夜總會: neon dance club stage — glossy checkerboard dance floor, spinning mirror disco ball, DJ booth with live equalizer bars, velvet VIP lounges, sweeping spotlights, and confetti bursts.
import { place } from '../show-kit/place.js?v=0.21.32';

export default {
  id: 'nightclub', name: '夜總會',
  async build({ THREE, quality }) {
    const p = place({ THREE, quality, name: 'nightclub' });
    // Rich twilight-indigo sky above the glass-ringed club dome + balanced stage lighting so Luna is always crisp and radiant.
    p.sky({ top: 0x0d0824, horizon: 0x451660, clouds: .55, evening: .85 });
    p.air(0xdcc8ff, 0x3b2358, 1.05);
    p.sun(0xfff2e8, 1.48, [2.2, 8.5, 6.2], 9);
    // Four stage point lights (SOP max 4): magenta rim, cyan rim, gold overhead disco key, violet DJ wash.
    const pinkLamp = p.lamp(0xff3ba7, 2.6, [-3.1, 3.6, -1.6], 9);
    const cyanLamp = p.lamp(0x1ce8ff, 2.6, [3.1, 3.6, -1.6], 9);
    p.lamp(0xffd27a, 2.1, [0, 4.4, .4], 8);
    p.lamp(0x8e44ff, 2.2, [0, 2.6, -4.3], 8);

    // Textured dark wood lounge floor + glossy purple-indigo checkerboard central dance floor (0, 0 clear 1.5 m+ for dancing and yoga mat).
    const loungeMat = p.texture('planks', 0x241a35, { repeat: [6, 6], roughness: .48, metalness: .15 });
    const floorMat = p.texture('checker', 0x20153d, { second: 0x332061, repeat: [3, 3], roughness: .22, metalness: .35 });
    p.floor(loungeMat, 14);
    const stageFloor = p.floor(floorMat, 3.55); stageFloor.position.y = .006;
    // Concentric glowing neon rings framing the dance floor.
    p.ring(0x1ce8ff, 3.58, .055, [0, .022, 0], { turn: [90, 0, 0], emissive: 0x1ce8ff, emissiveIntensity: 1.1, shadow: false });
    p.ring(0xff3ba7, 2.55, .035, [0, .016, 0], { turn: [90, 0, 0], emissive: 0xff3ba7, emissiveIntensity: .95, shadow: false });
    // 24 illuminated LED dance-floor rim tiles (one draw call).
    p.many(new THREE.BoxGeometry(.36, .018, .22), 0xffd778, 24, i => {
      const a = (i / 24) * Math.PI * 2;
      return { at: [Math.cos(a) * 3.12, .012, Math.sin(a) * 3.12], turn: [0, -a * 180 / Math.PI, 0] };
    }, { emissive: 0xffb83d, emissiveIntensity: .7 });

    // Striped acoustic backdrop wall + curved neon stage arch ribbons.
    const wallMat = p.texture('stripes', 0x1a1230, { second: 0x251946, repeat: [4, 1], roughness: .65 });
    p.box(wallMat, [13.5, 5.4, .35], [0, 2.7, -5.2], { shadow: false });
    p.box(0x140e26, [13.8, .35, .55], [0, .17, -5.05], { shadow: false });
    p.tube(0xff3ba7, [[-4.8, .2, -4.9], [-4.4, 3.2, -4.8], [-2.1, 4.25, -4.5], [0, 4.45, -4.3], [2.1, 4.25, -4.5], [4.4, 3.2, -4.8], [4.8, .2, -4.9]], .065, { emissive: 0xff3ba7, emissiveIntensity: 1.2, shadow: false });
    p.tube(0x1ce8ff, [[-4.3, .2, -4.85], [-3.9, 2.95, -4.75], [-1.8, 3.95, -4.45], [0, 4.12, -4.25], [1.8, 3.95, -4.45], [3.9, 2.95, -4.75], [4.3, .2, -4.85]], .045, { emissive: 0x1ce8ff, emissiveIntensity: 1.2, shadow: false });
    // Glowing neon club marquee sign centered cleanly inside upright phone framing above the DJ equalizer.
    p.sign('夜總會', [2.9, .72], [0, 3.38, -4.96], { color: '#160b2e', ink: '#ff6ad5', glow: true });

    // Overhead aluminum lighting truss bridge + giant spinning faceted mirror disco ball visible right above Luna & DJ booth!
    p.tube(0x8c97b0, [[-4.2, 4.15, -2.5], [-2, 4.35, -2.5], [0, 4.4, -2.5], [2, 4.35, -2.5], [4.2, 4.15, -2.5]], .055, { metalness: .8, roughness: .25, shadow: false });
    p.post(0xc4cee0, .025, 1.32, [0, 3.74, -2.5], { metalness: .85, roughness: .2, shadow: false });
    const discoGroup = new THREE.Group(); discoGroup.position.set(0, 2.86, -2.5); p.group.add(discoGroup);
    const mirrorMat = p.texture('checker', 0xdde8ff, { second: 0x5c74a8, repeat: [3, 2], roughness: .12, metalness: .85, emissive: 0x2a3c6b, emissiveIntensity: .45 });
    const discoBall = new THREE.Mesh(new THREE.IcosahedronGeometry(.44, 2), mirrorMat); discoGroup.add(discoBall);
    const sparkleRing = new THREE.Mesh(new THREE.TorusGeometry(.49, .018, 8, 28), new THREE.MeshStandardMaterial({ color: 0xffe58f, emissive: 0xffd257, emissiveIntensity: 1.2 }));
    sparkleRing.rotation.x = Math.PI / 2; discoGroup.add(sparkleRing);
    // Floating disco-ball starlight speckles drifting across the club walls (one instanced draw call inside an orbiting group).
    const dotsGroup = new THREE.Group(); p.group.add(dotsGroup);
    const dotMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.055, 6, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe8a6, emissiveIntensity: 1.6 }), 32);
    const dummy = new THREE.Object3D(), dots = [];
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2, r = 4.6 + (i % 3) * .35, y = 1.1 + ((i * 7) % 11) * .32;
      dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r - .6); dummy.updateMatrix(); dotMesh.setMatrixAt(i, dummy.matrix); dots.push(dummy.position.clone());
    }
    dotsGroup.add(dotMesh);

    // Sweeping translucent stage spotlight beams from the overhead truss.
    const beams = [];
    for (const [x, color] of [[-2.7, 0xff3ba7], [-1.1, 0x1ce8ff], [1.1, 0xffcf5c], [2.7, 0x9b51ff]]) {
      const pivot = new THREE.Group(); pivot.position.set(x, 4.82, -.6); p.group.add(pivot);
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(.11, .14, .26, 12), p.paint(0x1f2230, { metalness: .7, roughness: .3 }));
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.15, 5.1, 18, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .12, side: THREE.DoubleSide, depthWrite: false }));
      cone.position.y = -2.6; pivot.add(housing, cone); beams.push({ pivot, cone, base: x * -.12 });
    }

    // Hero DJ Booth Altar (z = -4.05): tiered riser, rounded black-and-gold console, twin spinning turntables, mixer panel.
    p.rounded(0x1b1433, [4.2, .32, 1.5], .08, [0, .16, -4.05], { metalness: .25, roughness: .4 });
    p.rounded(0x151026, [3.1, 1.02, .88], .1, [0, .82, -3.95], { metalness: .35, roughness: .32 });
    p.box(0xff3ba7, [2.85, .06, .04], [0, 1.24, -3.5], { emissive: 0xff3ba7, emissiveIntensity: 1.2, shadow: false });
    p.box(0x1ce8ff, [2.85, .06, .04], [0, .44, -3.5], { emissive: 0x1ce8ff, emissiveIntensity: 1.2, shadow: false });
    const platters = [];
    for (const dx of [-.75, .75]) {
      p.rounded(0x282c3f, [.62, .08, .54], .03, [dx, 1.37, -3.92], { metalness: .6, roughness: .3 });
      const vinyl = p.post(0x111118, .22, .025, [dx, 1.43, -3.92], { metalness: .4, roughness: .25, shadow: false });
      p.post(0xff3ba7, .07, .03, [dx, 1.435, -3.92], { emissive: 0xff3ba7, emissiveIntensity: .8, shadow: false });
      platters.push(vinyl);
    }
    p.rounded(0x202438, [.62, .09, .54], .03, [0, 1.37, -3.92], { metalness: .5, roughness: .3 });
    p.box(0x1ce8ff, [.48, .02, .22], [0, 1.425, -3.86], { emissive: 0x1ce8ff, emissiveIntensity: 1.1, shadow: false });

    // 13 Animated Neon Equalizer Bars behind the DJ booth.
    const eqBars = [];
    for (let i = 0; i < 13; i++) {
      const x = (i - 6) * .28, color = i % 3 === 0 ? 0xff3ba7 : i % 3 === 1 ? 0x1ce8ff : 0xffd059;
      const bar = p.box(color, [.18, 1.0, .08], [x, 1.9, -4.92], { emissive: color, emissiveIntensity: 1.15, shadow: false });
      eqBars.push({ bar, phase: i * .62 });
    }

    // Flanking twin Subwoofer Speaker Towers (x = ±3.15, z = -4.05).
    for (const s of [-1, 1]) {
      p.rounded(0x171426, [.95, 2.35, .82], .08, [s * 3.15, 1.18, -4.05], { roughness: .55 });
      for (const wy of [.75, 1.72]) {
        p.ring(0x1ce8ff, .31, .03, [s * 3.15, wy, -3.62], { emissive: 0x1ce8ff, emissiveIntensity: .9, shadow: false });
        p.post(0x232436, .27, .06, [s * 3.15, wy, -3.64], { turn: [90, 0, 0], metalness: .4, roughness: .35, shadow: false });
        p.ball(0xd9a84e, .09, [s * 3.15, wy, -3.6], { metalness: .8, roughness: .25, shadow: false });
      }
    }

    // Supporting Lounge Furniture: Left & Right Plush Velvet VIP Banquettes, cocktail tables, brass velvet-rope stanchions.
    for (const s of [-1, 1]) {
      // Rounded velvet sofa seat + backrest + gold plinth
      p.rounded(0x6e184b, [1.05, .42, 2.75], .14, [s * 4.75, .36, -.4], { roughness: .85 });
      p.rounded(0x5a123d, [.32, .88, 2.75], .12, [s * 5.15, .8, -.4], { roughness: .85 });
      p.box(0xd9a84e, [1.02, .16, 2.7], [s * 4.75, .08, -.4], { metalness: .75, roughness: .3 });
      // Cocktail table with glowing neon tabletop orb
      p.post(0xd9a84e, .05, .68, [s * 3.72, .34, -.4], { metalness: .8, roughness: .25 });
      p.post(0x1d1633, .42, .06, [s * 3.72, .7, -.4], { metalness: .4, roughness: .25 });
      p.ball(0xffcf6b, .11, [s * 3.72, .82, -.4], { emissive: 0xffb83d, emissiveIntensity: 1.3, shadow: false });
      // Velvet rope stanchions framing the VIP edge
      for (const rz of [-1.8, 1.0]) {
        p.post(0xd9a84e, .035, .92, [s * 3.75, .46, rz], { metalness: .85, roughness: .2 });
        p.ball(0xf2c96b, .065, [s * 3.75, .94, rz], { metalness: .85, roughness: .2 });
      }
      p.tube(0x9e1b4f, [[s * 3.75, .86, -1.8], [s * 3.75, .64, -.4], [s * 3.75, .86, 1.0]], .032, { roughness: .8 });
    }

    // Chasing marquee bulbs along the back wall top rail (one instanced draw call).
    p.many(new THREE.SphereGeometry(.065, 8, 6), 0xffe48a, 18, i => ({ at: [-4.25 + i * .5, 4.72, -4.96] }), { emissive: 0xffd15c, emissiveIntensity: 1.2 });

    // Festive gold & magenta stage confetti bursts pre-timed on every dance act transition (scrub-safe!).
    const goldConfetti = p.spray({ color: 0xffd966, size: .11, gravity: 2.8 });
    const pinkConfetti = p.spray({ color: 0xff5ec4, size: .1, gravity: 2.6 });
    for (const at of [4.8, 9.8, 14.8, 19.8, 24.8]) {
      goldConfetti.burst([-1.6, 3.8, -1.2], { count: 48, speed: 2.4, up: 1.6, lifeTime: 1.9, at });
      pinkConfetti.burst([1.6, 3.8, -1.2], { count: 48, speed: 2.4, up: 1.6, lifeTime: 1.9, at });
    }

    // What flies and shines in the air never comes between the camera and her (issue #3040; the person, 2027-01-01: 「摄影机有的时候拍摄的角度前面会挡到物体」):
    // told where the camera stands (coach/show/player.js & render-dance-mv.mjs, each frame), the drifting lights on its side of her shrink to nothing,
    // spotlight beams on its side fade out, and confetti falls strictly on her far side — identically across Party, MV mode, and rendered YouTube MVs.
    const clear = (x, from, to) => Math.max(0, Math.min(1, (x - from) / (to - from)));
    const seen = ({ x: cx, z: cz }) => {
      const far = Math.hypot(cx, cz) || 1, away = (x, z) => -(x * cx + z * cz) / far, turn = dotsGroup.rotation.y, c = Math.cos(turn), s = Math.sin(turn);
      dots.forEach((d, i) => { dummy.position.copy(d); dummy.scale.setScalar(clear(away(d.x * c + d.z * s, d.z * c - d.x * s), 0, .8)); dummy.updateMatrix(); dotMesh.setMatrixAt(i, dummy.matrix); }); dotMesh.instanceMatrix.needsUpdate = true;
      for (const { pivot, cone } of beams) { cone.getWorldPosition(dummy.position); cone.material.opacity = .12 * clear(away(pivot.position.x, pivot.position.z) * .5 + away(dummy.position.x, dummy.position.z) * .5, 1.35, 2.2); cone.visible = cone.material.opacity > .002; }
      for (const { points } of [goldConfetti, pinkConfetti]) { points.rotation.y = Math.atan2(cx, cz); points.scale.set(.45, 1, .3); points.position.set(-cx / far * 2.3, 0, -cz / far * 2.3); }
    };
    const hall = p.done({
      sky: 0x120a28,
      fog: [12, 34],
      update(t, state) {
        const dh = state?.dance === 'dunhuang';
        discoGroup.rotation.y = t * (dh ? .22 : .65);
        dotsGroup.rotation.y = -t * (dh ? .14 : .32);
        for (const v of platters) v.rotation.y = t * (dh ? 1.2 : 3.5);
        eqBars.forEach(({ bar, phase }, i) => {
          const h = dh
            ? .28 + .42 * (.5 + .5 * Math.sin(t * 2.8 + phase))
            : .45 + 1.15 * (.5 + .5 * Math.sin(t * 6.5 + phase) * Math.cos(t * 2.1 - phase * .5));
          bar.scale.y = h; bar.position.y = 1.45 + h * .5;
          const want = dh ? (i % 2 === 0 ? 0xffa83d : 0xd94e2a) : (i % 3 === 0 ? 0xff3ba7 : i % 3 === 1 ? 0x1ce8ff : 0xffd059);
          bar.material.color.setHex(want); bar.material.emissive.setHex(want);
          bar.material.emissiveIntensity = dh ? .65 : 1.15;
        });
        beams.forEach(({ pivot, cone, base }, i) => {
          pivot.rotation.z = base + Math.sin(t * (dh ? .55 : 1.15) + i * 1.4) * (dh ? .2 : .36);
          pivot.rotation.x = .22 + Math.cos(t * (dh ? .45 : .85) + i) * .16;
          pivot.position.z = -2.1; // Party, MV mode, and rendered MVs all use the same close mvCamera: beams always stay behind her
          cone.material.color.setHex(dh ? (i % 2 === 0 ? 0xffb84d : 0xe86434) : [0xff3ba7, 0x1ce8ff, 0xffcf5c, 0x9b51ff][i]);
        });
        pinkLamp.color.setHex(dh ? 0xff7a2f : 0xff3ba7);
        cyanLamp.color.setHex(dh ? 0xffc857 : 0x1ce8ff);
        pinkLamp.intensity = dh ? 2.5 + Math.sin(t * 2.6) * .25 : 2.4 + Math.sin(t * 6.2) * .45;
        cyanLamp.intensity = dh ? 2.3 + Math.cos(t * 2.6) * .25 : 2.4 + Math.cos(t * 6.2) * .45;
      },
    });
    return { ...hall, seen };
  },
};
