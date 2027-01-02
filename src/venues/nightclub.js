// 夜總會: multi-backdrop concert & MV stage (#3091) — shared glossy dance floor, 4 stage point lights, sweeping spotlight beams,
// confetti bursts, and 10 per-song procedural 3D backdrops (neon, candy, moonlight, street, disco, tropical, rooftop, funk, ice, dunhuang)
// with smooth 0.5 s lighting crossfades and strict camera-side clearance via seen() (#3040).
import { place } from '../show-kit/place.js?v=0.21.31';
import { BACKDROP_THEMES, buildBackdrops } from './nightclub/backdrops.js?v=0.21.31';

export default {
  id: 'nightclub', name: '夜總會',
  async build({ THREE, quality }) {
    const low = quality === 'low' || (typeof quality === 'object' && quality?.width < 800);
    const p = place({ THREE, quality, name: 'nightclub' });
    // Rich twilight-indigo sky above the glass-ringed dome + balanced stage lighting so all 4 coaches remain crisp and radiant.
    p.sky({ top: 0x0d0824, horizon: 0x451660, clouds: .55, evening: .85 });
    const airLight = p.air(0xdcc8ff, 0x3b2358, 1.05);
    p.sun(0xfff2e8, 1.48, [2.2, 8.5, 6.2], 9);
    // Four shared stage point lights (SOP max 4): tinted smoothly per song backdrop without adding lights.
    const leftLamp = p.lamp(0xff3ba7, 2.6, [-3.1, 3.6, -1.6], 9);
    const rightLamp = p.lamp(0x1ce8ff, 2.6, [3.1, 3.6, -1.6], 9);
    const topLamp = p.lamp(0xffd27a, 2.1, [0, 4.4, .4], 8);
    const backLamp = p.lamp(0x8e44ff, 2.2, [0, 2.6, -4.3], 8);
    const lamps = [leftLamp, rightLamp, topLamp, backLamp];

    // Shared dark wood lounge floor + glossy central dance floor (0, 0 clear 1.5 m+ for dancing and yoga mat).
    const loungeMat = p.texture('planks', 0x241a35, { repeat: [6, 6], roughness: .48, metalness: .15 });
    const floorMat = p.texture('checker', 0x20153d, { second: 0x332061, repeat: [3, 3], roughness: .22, metalness: .35 });
    p.floor(loungeMat, 14);
    const stageFloor = p.floor(floorMat, 3.55); stageFloor.position.y = .006;
    // Shared concentric glowing stage rings (tinted smoothly per backdrop).
    const outerRing = p.ring(0x1ce8ff, 3.58, .055, [0, .022, 0], { turn: [90, 0, 0], emissive: 0x1ce8ff, emissiveIntensity: 1.1, shadow: false });
    const innerRing = p.ring(0xff3ba7, 2.55, .035, [0, .016, 0], { turn: [90, 0, 0], emissive: 0xff3ba7, emissiveIntensity: .95, shadow: false });
    // 24 illuminated LED dance-floor rim tiles (one draw call).
    p.many(new THREE.BoxGeometry(.36, .018, .22), 0xffd778, 24, i => {
      const a = (i / 24) * Math.PI * 2;
      return { at: [Math.cos(a) * 3.12, .012, Math.sin(a) * 3.12], turn: [0, -a * 180 / Math.PI, 0] };
    }, { emissive: 0xffb83d, emissiveIntensity: .7 });

    // Shared dark perimeter backing plinth + overhead lighting truss bridge.
    p.box(0x140e26, [13.8, .35, .55], [0, .17, -5.05], { shadow: false });
    p.tube(0x8c97b0, [[-4.2, 4.15, -2.5], [-2, 4.35, -2.5], [0, 4.4, -2.5], [2, 4.35, -2.5], [4.2, 4.15, -2.5]], .055, { metalness: .8, roughness: .25, shadow: false });

    // 10 per-song procedural 3D backdrops (only one visible at a time).
    const backdrops = buildBackdrops({ THREE, p, low });

    // Floating starlight speckles drifting across the walls (32 instances, cleared on camera side by seen()).
    const dotsGroup = new THREE.Group(); p.group.add(dotsGroup);
    const dotMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe8a6, emissiveIntensity: 1.6 });
    const dotMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.055, 6, 6), dotMat, 32);
    const dummy = new THREE.Object3D(), dots = [];
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2, r = 4.6 + (i % 3) * .35, y = 1.1 + ((i * 7) % 11) * .32;
      dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r - .6); dummy.updateMatrix(); dotMesh.setMatrixAt(i, dummy.matrix); dots.push(dummy.position.clone());
    }
    dotsGroup.add(dotMesh);

    // Four sweeping translucent stage spotlight beams from the overhead truss (tinted per backdrop, cleared on camera side by seen()).
    const beams = [];
    for (const [x, color] of [[-2.7, 0xff3ba7], [-1.1, 0x1ce8ff], [1.1, 0xffcf5c], [2.7, 0x9b51ff]]) {
      const pivot = new THREE.Group(); pivot.position.set(x, 4.82, -.6); p.group.add(pivot);
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(.11, .14, .26, 12), p.paint(0x1f2230, { metalness: .7, roughness: .3 }));
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.15, 5.1, 18, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .12, side: THREE.DoubleSide, depthWrite: false }));
      cone.position.y = -2.6; pivot.add(housing, cone); beams.push({ pivot, cone, base: x * -.12 });
    }

    // Shared side VIP lounge furniture & flanking perimeter speakers (kept outside clear dance room x >= 3.7 m).
    for (const s of [-1, 1]) {
      p.rounded(0x6e184b, [1.05, .42, 2.75], .14, [s * 4.75, .36, -.4], { roughness: .85 });
      p.rounded(0x5a123d, [.32, .88, 2.75], .12, [s * 5.15, .8, -.4], { roughness: .85 });
      p.box(0xd9a84e, [1.02, .16, 2.7], [s * 4.75, .08, -.4], { metalness: .75, roughness: .3 });
      p.post(0xd9a84e, .05, .68, [s * 3.72, .34, -.4], { metalness: .8, roughness: .25 });
      p.post(0x1d1633, .42, .06, [s * 3.72, .7, -.4], { metalness: .4, roughness: .25 });
      p.ball(0xffcf6b, .11, [s * 3.72, .82, -.4], { emissive: 0xffb83d, emissiveIntensity: 1.3, shadow: false });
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

    // Smooth ~0.5 s palette crossfade between backdrops (snaps instantly on timeline scrubs or first frame).
    const cA = new THREE.Color(), cB = new THREE.Color();
    const mixHex = (target, a, b, k) => target.copy(cA.setHex(a)).lerp(cB.setHex(b), k);
    let activeId = 'neon', prevId = 'neon', fadeK = 1, lastT = null;

    // What flies and shines in the air never comes between the camera and her (#3040).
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
        const want = BACKDROP_THEMES[state?.backdrop] ? state.backdrop : (state?.dance === 'dunhuang' ? 'dunhuang' : 'neon');
        const dt = lastT == null ? 1 : t - lastT;
        lastT = t;
        if (want !== activeId) {
          prevId = activeId;
          activeId = backdrops.show(want);
          fadeK = dt > 0 && dt < .4 ? 0 : 1; // smooth 0.5 s fade on live song transition; instant on timeline scrub/seek
        } else if (fadeK < 1) {
          fadeK = dt > 0 && dt < .4 ? Math.min(1, fadeK + dt / .5) : 1;
        }
        const A = BACKDROP_THEMES[prevId], B = BACKDROP_THEMES[activeId], k = fadeK * fadeK * (3 - 2 * fadeK);
        const dh = activeId === 'dunhuang';
        dotsGroup.rotation.y = -t * B.dotSpeed;
        mixHex(dotMat.emissive, A.dots, B.dots, k);
        mixHex(airLight.color, A.air[0], B.air[0], k);
        mixHex(airLight.groundColor, A.air[1], B.air[1], k);
        mixHex(outerRing.material.color, A.rings[0], B.rings[0], k);
        mixHex(outerRing.material.emissive, A.rings[0], B.rings[0], k);
        mixHex(innerRing.material.color, A.rings[1], B.rings[1], k);
        mixHex(innerRing.material.emissive, A.rings[1], B.rings[1], k);
        lamps.forEach((l, i) => mixHex(l.color, A.lamps[i], B.lamps[i], k));
        leftLamp.intensity = dh ? 2.5 + Math.sin(t * 2.6) * .25 : 2.4 + Math.sin(t * 6.2) * .45;
        rightLamp.intensity = dh ? 2.3 + Math.cos(t * 2.6) * .25 : 2.4 + Math.cos(t * 6.2) * .45;
        beams.forEach(({ pivot, cone, base }, i) => {
          pivot.rotation.z = base + Math.sin(t * (dh ? .55 : 1.15) + i * 1.4) * (dh ? .2 : .36);
          pivot.rotation.x = .22 + Math.cos(t * (dh ? .45 : .85) + i) * .16;
          pivot.position.z = -2.1; // Party, MV mode, and rendered MVs all use the same close mvCamera: beams always stay behind her
          mixHex(cone.material.color, A.beams[i], B.beams[i], k);
        });
        backdrops.animate(activeId, t, state?.part ?? 0);
      },
    });
    return { ...hall, seen, activeBackdrop: () => activeId };
  },
};
