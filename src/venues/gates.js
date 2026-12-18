// 數字門大作戰's venue, by gkmike: a neon dusk defence field for the live game (shows/gates.js).
// The camera and ground do not move; only Luna is drawn on her side, standing in a glowing aura
// behind an energy defence line — any enemy crossing it loses. Enemies rush in fast, in large
// numbers. It only draws what the simulation says. Enemies, big glowing bullets and particles
// are instanced/pooled so 100+ enemies draw cheaply on a phone.
import { place } from '../show-kit/place.js?v=0.18.70';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export default {
  id: 'gates', name: '數字門大作戰',
  async build({ THREE, quality }) {
    const p = place({ THREE, quality, name: 'gates' });
    const low = p.low;
    p.air(0x2a1e5c, 0x1a1433, .95); p.sun(0xffb37a, 1.7, [5, 9, 6], 11);
    const rim = p.lamp(0x3ec6ff, 14, [-6, 4, -8], 26); rim.intensity = 14;
    const rim2 = p.lamp(0xff5a9d, 10, [6, 3, -14], 26); rim2.intensity = 10;
    const muzzleLight = p.lamp(0xffc93e, 0, [0, 1, 0], 6);

    // Sky backdrop, sun glow, mountains, clouds — all still.
    const skyCanvas = document.createElement('canvas'); skyCanvas.width = 64; skyCanvas.height = 256;
    const sg = skyCanvas.getContext('2d'), grad = sg.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#160b38'); grad.addColorStop(.45, '#3b1d6e'); grad.addColorStop(.78, '#93356e'); grad.addColorStop(1, '#ff9a5c');
    sg.fillStyle = grad; sg.fillRect(0, 0, 64, 256);
    const skyTex = new THREE.CanvasTexture(skyCanvas); skyTex.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(90, 34), new THREE.MeshBasicMaterial({ map: skyTex, fog: false }));
    sky.position.set(0, 11, -46); p.group.add(sky);
    const glowTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 2, 64, 64, 64);
      r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(255,230,160,.75)'); r.addColorStop(1, 'rgba(255,220,120,0)');
      g.fillStyle = r; g.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, fog: false, depthWrite: false }));
    sunSprite.scale.setScalar(16); sunSprite.position.set(10, 7.5, -44); sunSprite.material.color.set(0xffb37a); p.group.add(sunSprite);
    for (let i = 0; i < 7; i++) p.cone(i % 2 ? 0x2c1e52 : 0x241743, 4.5 + (i % 3) * 1.6, 6 + (i % 3) * 2.2, [-24 + i * 8, 2.6, -40], { shadow: false });
    const clouds = [];
    for (let i = 0; i < (low ? 5 : 9); i++) {
      const c = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: .5, fog: false, depthWrite: false }));
      c.scale.set(7 + i % 4 * 2, 2.2, 1); c.position.set(-22 + i * 5.5, 9 + (i % 3) * 2.4, -42); c.material.color.set(0xff9ecb); c.material.opacity = .28;
      p.group.add(c); clouds.push(c);
    }

    // Stars and drifting ambient motes for the modern dusk look.
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array((low ? 160 : 320) * 3);
    for (let i = 0; i < starPos.length / 3; i++) starPos.set([(Math.random() * 2 - 1) * 42, 6 + Math.random() * 20, -45], i * 3);
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ size: .14, color: 0xcfe9ff, transparent: true, opacity: .9, fog: false, depthWrite: false }));
    p.group.add(stars);
    const moteCount = low ? 70 : 140;
    const moteGeo = new THREE.BufferGeometry();
    const motePos = new Float32Array(moteCount * 3);
    const motes = Array.from({ length: moteCount }, () => ({ x: (Math.random() * 2 - 1) * 7, y: .3 + Math.random() * 3.4, z: 4 - Math.random() * 34, s: .4 + Math.random() }));
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3).setUsage(THREE.DynamicDrawUsage));
    const motePoints = new THREE.Points(moteGeo, new THREE.PointsMaterial({ size: .09, color: 0x8be9ff, transparent: true, opacity: .75, depthWrite: false, blending: THREE.AdditiveBlending }));
    motePoints.frustumCulled = false; p.group.add(motePoints);

    // Static field: dark glossy ground, a neon defence lane, grid glow, pillars, the line.
    p.floor(0x1d1838, [70, 90]);
    // Its top is the ground she stands on (4 mm over the floor): it was 5 cm higher, and her feet and the yoga mat were in it.
    const lane = p.box(0x241b4d, [5.4, .05, 46], [0, -.021, -17], { shadow: false });
    lane.material = new THREE.MeshStandardMaterial({ color: 0x241b4d, roughness: .25, metalness: .35, emissive: 0x120a33, emissiveIntensity: .7 });
    for (const s of [-1, 1]) p.box(0x3ec6ff, [.12, .07, 46], [s * 2.68, .04, -17], { emissive: 0x3ec6ff, emissiveIntensity: 1.6, shadow: false });
    const dummy = new THREE.Object3D();
    const dashGeo = new THREE.BoxGeometry(.09, .02, .8);
    const dashes = new THREE.InstancedMesh(dashGeo, new THREE.MeshBasicMaterial({ color: 0x6fd8ff, transparent: true, opacity: .65 }), 3 * 24);
    let di = 0;
    for (const lx of [-1.7, 0, 1.7]) for (let i = 0; i < 24; i++) {
      dummy.position.set(lx, -.003, 4 - i * 1.8); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1);
      dummy.updateMatrix(); dashes.setMatrixAt(di++, dummy.matrix);
    }
    p.group.add(dashes);
    const edgeLights = new THREE.InstancedMesh(new THREE.SphereGeometry(.09, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xff5a9d }), 2 * 20);
    edgeLights.instanceMatrix.setUsage(THREE.DynamicDrawUsage); p.group.add(edgeLights);
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.09, .12, .8, 7), p.paint(0x2a2150), 36);
    const crowns = new THREE.InstancedMesh(new THREE.ConeGeometry(.62, 1.7, 9), new THREE.MeshStandardMaterial({ color: 0x3b2a72, emissive: 0x7a3cff, emissiveIntensity: .45, roughness: .4 }), 36);
    let ti = 0;
    for (const s of [-1, 1]) for (let i = 0; i < 18; i++) {
      const z = 6 - i * 2.7, x = s * (3.8 + (i % 3) * .9);
      dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(.9 + (i % 4) * .18);
      dummy.position.set(x, .4, z); dummy.updateMatrix(); trunks.setMatrixAt(ti, dummy.matrix);
      dummy.position.set(x, 1.6, z); dummy.updateMatrix(); crowns.setMatrixAt(ti, dummy.matrix);
      ti++;
    }
    p.group.add(trunks, crowns);
    const tmpColor = new THREE.Color();
    // Luna alone: a glowing aura ring + soft spotlight pool under her, sized by her count.
    const aura = new THREE.Mesh(new THREE.RingGeometry(.62, .8, 40),
      new THREE.MeshBasicMaterial({ color: 0x3ec6ff, transparent: true, opacity: .9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    aura.rotation.x = -Math.PI / 2; aura.position.set(0, .02, .55); p.group.add(aura);
    const auraPool = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x3ec6ff, transparent: true, opacity: .4, depthWrite: false, blending: THREE.AdditiveBlending }));
    // The glow stands upright where she stands: drawn .7 m deeper than it is, so it is behind her and not half over her legs.
    auraPool.material.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('gl_Position = projectionMatrix * mvPosition;', 'mvPosition.z -= .7; gl_Position = projectionMatrix * mvPosition;'); };
    auraPool.scale.set(3.2, 1.6, 1); auraPool.position.set(0, .5, .55); p.group.add(auraPool);
    const heroLight = p.lamp(0x9be7ff, 8, [0, 3.2, 2.5], 9); heroLight.intensity = 8;
    // The defence line: an energy barrier across the lane. Red pulse when an enemy is close.
    const barrierMat = new THREE.MeshBasicMaterial({ color: 0x3ec6ff, transparent: true, opacity: .16, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const barrier = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.5), barrierMat);
    barrier.position.set(0, .75, 0); p.group.add(barrier);
    const lineMat = new THREE.MeshBasicMaterial({ color: 0x8be9ff });
    const lineBar = new THREE.Mesh(new THREE.BoxGeometry(5.5, .09, .09), lineMat);
    lineBar.position.set(0, .06, 0); p.group.add(lineBar);
    for (const sx2 of [-2.68, 2.68]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, 1.6, 10),
        new THREE.MeshStandardMaterial({ color: 0x2a2150, emissive: 0x3ec6ff, emissiveIntensity: .9, roughness: .35 }));
      post.position.set(sx2, .8, 0); p.group.add(post);
    }

    // Enemies: instanced bodies/heads/accessories with per-instance colour, up to 140.
    const FOES = 140;
    const foeBody = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.17, .46, 3, 9),
      new THREE.MeshStandardMaterial({ roughness: .6 }), FOES);
    const foeHead = new THREE.InstancedMesh(new THREE.SphereGeometry(.15, 10, 8),
      new THREE.MeshStandardMaterial({ roughness: .7 }), FOES);
    const foeHat = new THREE.InstancedMesh(new THREE.ConeGeometry(.17, .34, 8),
      new THREE.MeshStandardMaterial({ roughness: .5, emissiveIntensity: .35 }), FOES);
    const foeShield = new THREE.InstancedMesh(new THREE.SphereGeometry(.62, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0x66c2ff, transparent: true, opacity: .3, depthWrite: false }), FOES);
    const foeEyes = new THREE.InstancedMesh(new THREE.SphereGeometry(.045, 7, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff }), FOES * 2);
    const foeBar = new THREE.InstancedMesh(new THREE.PlaneGeometry(.6, .08),
      new THREE.MeshBasicMaterial({ color: 0xff5a5a }), FOES);
    for (const m of [foeBody, foeHead, foeHat, foeShield, foeBar, foeEyes]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; p.group.add(m);
    }
    const FOE_COLORS = { normal: 0xe84a4a, fast: 0xff9f2e, zigzag: 0x9b59d0, tank: 0x8a2f3a, splitter: 0x2ec4a6, shield: 0x3e7fe8, spitter: 0x7bc62e, bomber: 0x333a45, healer: 0xff6b9d, mini: 0x63e6c8 };
    const HAT_COLORS = { normal: 0x7a1f2b, fast: 0xffd34d, zigzag: 0xd9a7ff, tank: 0xcfd8e3, splitter: 0xa7fff0, shield: 0xbfe3ff, spitter: 0xd8ff7a, bomber: 0xff4757, healer: 0xffffff, mini: 0xa7fff0 };

    // The boss: one big figure with crown spikes and an HP bar.
    const figure = (body, skin = 0xf2c9a0) => {
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: body, roughness: .6, emissive: body, emissiveIntensity: .1 });
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.17, .46, 3, 10), mat);
      torso.position.y = .62; torso.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(.15, 12, 9), p.paint(skin));
      head.position.y = 1.16; head.castShadow = true;
      const legs = [-1, 1].map(s => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(.11, .46, .11), p.paint(0x4a2430));
        leg.geometry.translate(0, -.2, 0); leg.position.set(s * .1, .42, 0); g.add(leg); return leg;
      });
      g.add(torso, head); g.userData = { mat, legs };
      p.group.add(g); return g;
    };
    const boss = figure(0xb52e3e);
    boss.rotation.y = Math.PI;
    for (let i = 0; i < 5; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(.09, .42, 6), p.paint(0xffd34d, { emissive: 0xffb52e, emissiveIntensity: .6 }));
      spike.position.set((i - 2) * .15, 1.44, 0); boss.add(spike);
    }
    const bossBarBg = new THREE.Mesh(new THREE.PlaneGeometry(2.6, .2), new THREE.MeshBasicMaterial({ color: 0x40131a, transparent: true, opacity: .85 }));
    const bossBar = new THREE.Mesh(new THREE.PlaneGeometry(2.5, .14), new THREE.MeshBasicMaterial({ color: 0xff3b57 }));
    bossBarBg.position.y = 1.82; bossBar.position.set(0, 1.82, -.02); boss.add(bossBarBg, bossBar);
    boss.visible = false;

    // Descending gate pair: glowing frames, translucent panels, big number boards.
    const gatePool = Array.from({ length: 4 }, () => {
      const g = new THREE.Group();
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x2e7fe8, emissive: 0x2e7fe8, emissiveIntensity: 1.1, roughness: .4 });
      const panelMat = new THREE.MeshStandardMaterial({ color: 0x2e7fe8, transparent: true, opacity: .2, emissive: 0x2e7fe8, emissiveIntensity: .8, side: THREE.DoubleSide, depthWrite: false });
      for (const s of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 2.9, 10), frameMat);
        post.position.set(s * 1.02, 1.45, 0); g.add(post);
      }
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.2, .17, .17), frameMat); top.position.y = 2.92; g.add(top);
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(2, 2.8), panelMat); panel.position.y = 1.42; g.add(panel);
      const c = document.createElement('canvas'); c.width = 512; c.height = 256;
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const board = new THREE.Mesh(new THREE.PlaneGeometry(1.72, .86),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      board.position.set(0, 2.1, .06); g.add(board);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x66bbff, transparent: true, opacity: .5, depthWrite: false }));
      halo.scale.set(3.4, 3.4, 1); halo.position.y = 1.5; g.add(halo);
      g.visible = false; p.group.add(g);
      return { g, frameMat, panelMat, halo, canvas: c, tex, text: '', good: null };
    });
    const drawGate = (slot, gate) => {
      if (slot.text === gate.text && slot.good === gate.kind) return;
      slot.text = gate.text; slot.good = gate.kind;
      const col = gate.kind ? '#1f9dff' : '#ff4757';
      slot.frameMat.color.set(col); slot.frameMat.emissive.set(col);
      slot.panelMat.color.set(col); slot.panelMat.emissive.set(col);
      slot.halo.material.color.set(col);
      const g = slot.canvas.getContext('2d');
      g.clearRect(0, 0, 512, 256);
      g.fillStyle = gate.kind ? 'rgba(10,70,160,.88)' : 'rgba(150,18,36,.88)';
      g.beginPath(); if (g.roundRect) g.roundRect(26, 36, 460, 184, 42); else g.rect(26, 36, 460, 184); g.fill();
      g.strokeStyle = '#ffffff'; g.lineWidth = 10; g.stroke();
      g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '900 118px "PingFang TC","Noto Sans TC",sans-serif';
      g.fillText(gate.text, 256, 132);
      slot.tex.needsUpdate = true;
    };

    // Bullets (colour/size follow upgrades), enemy spit, chain-lightning lines.
    const bulletMat = new THREE.MeshBasicMaterial({ color: 0xffe98a });
    const bullets = new THREE.InstancedMesh(new THREE.SphereGeometry(.17, 12, 9), bulletMat, 300);
    bullets.instanceMatrix.setUsage(THREE.DynamicDrawUsage); bullets.frustumCulled = false; p.group.add(bullets);
    const bulletHaloMat = new THREE.MeshBasicMaterial({ color: 0xffc93e, transparent: true, opacity: .32, depthWrite: false, blending: THREE.AdditiveBlending });
    const bulletHalos = new THREE.InstancedMesh(new THREE.SphereGeometry(.34, 10, 8), bulletHaloMat, 300);
    bulletHalos.instanceMatrix.setUsage(THREE.DynamicDrawUsage); bulletHalos.frustumCulled = false; p.group.add(bulletHalos);
    const spits = new THREE.InstancedMesh(new THREE.SphereGeometry(.13, 9, 7),
      new THREE.MeshBasicMaterial({ color: 0xa6ff4d }), 80);
    spits.instanceMatrix.setUsage(THREE.DynamicDrawUsage); spits.frustumCulled = false; p.group.add(spits);
    const chainGeo = new THREE.BufferGeometry();
    const chainPos = new Float32Array(24 * 2 * 3);
    chainGeo.setAttribute('position', new THREE.BufferAttribute(chainPos, 3).setUsage(THREE.DynamicDrawUsage));
    const chains = new THREE.LineSegments(chainGeo, new THREE.LineBasicMaterial({ color: 0x9be7ff, transparent: true, opacity: .95 }));
    chains.frustumCulled = false; p.group.add(chains);
    const chainLife = new Float32Array(24); let chainAt = 0;
    const blastRings = Array.from({ length: 10 }, () => {
      const m = new THREE.Mesh(new THREE.RingGeometry(.8, 1, 28),
        new THREE.MeshBasicMaterial({ color: 0xffa53c, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.y = .12; p.group.add(m);
      return { m, life: 0, radius: 1 };
    });
    let ringAt = 0;
    const flashes = Array.from({ length: low ? 10 : 18 }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd34d, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      s.scale.setScalar(.5); p.group.add(s); return { s, life: 0 };
    });
    let flashAt = 0;
    // Particles: one Points pool.
    const pCount = low ? 500 : 900;
    const pPos = new Float32Array(pCount * 3), pCol = new Float32Array(pCount * 3);
    const parts = Array.from({ length: pCount }, () => ({ life: 0, x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, grav: 0 }));
    let pAt = 0;
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage));
    pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
    const points = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: .15, vertexColors: true, transparent: true, opacity: .95, depthWrite: false, blending: THREE.AdditiveBlending }));
    points.frustumCulled = false; p.group.add(points);
    const burst = (x, y, z, n, color, speed, up = 2.4, grav = 5.5, life = .75) => {
      tmpColor.set(color);
      for (let i = 0; i < n; i++) {
        const at = pAt, q = parts[at]; pAt = (pAt + 1) % pCount;
        const a = Math.random() * 6.283, r = (0.25 + Math.random() * .75) * speed;
        q.life = life * (.55 + Math.random() * .7);
        q.x = x; q.y = y; q.z = z;
        q.vx = Math.cos(a) * r; q.vz = Math.sin(a) * r; q.vy = Math.random() * up;
        q.grav = grav;
        const j = at * 3;
        pCol[j] = tmpColor.r; pCol[j + 1] = tmpColor.g; pCol[j + 2] = tmpColor.b;
      }
      pGeo.attributes.color.needsUpdate = true;
    };
    const floaters = Array.from({ length: 10 }, () => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 192;
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false }));
      s.scale.set(2.5, .94, 1); p.group.add(s);
      return { s, canvas: c, tex, life: 0 };
    });
    let floatAt = 0;
    const floatText = (text, x, y, z, color) => {
      const f = floaters[floatAt]; floatAt = (floatAt + 1) % floaters.length;
      const g = f.canvas.getContext('2d');
      g.clearRect(0, 0, 512, 192);
      g.font = '900 92px "PingFang TC","Noto Sans TC",sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 16; g.strokeStyle = 'rgba(10,25,50,.9)'; g.strokeText(text, 256, 98);
      g.fillStyle = color; g.fillText(text, 256, 98);
      f.tex.needsUpdate = true;
      f.s.position.set(x, y, z); f.life = 1.25; f.s.material.opacity = 1;
    };

    let lastT = 0, confettiAt = 0;
    const hide = (mesh, i) => {
      dummy.position.set(0, -9, 0); dummy.scale.setScalar(.001); dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
    };
    return p.done({
      sky: 0x241743, fog: [18, 44],
      update(second, now) {
        const sim = now.sim, phase = now.phase || 'ready';
        const dt = clamp(second - lastT, 0, .05); lastT = second;
        const sx = sim ? sim.x : 0, people = sim ? sim.people : 10, t = sim ? sim.time : second;
        let li = 0;
        for (const s of [-1, 1]) for (let i = 0; i < 20; i++) {
          dummy.position.set(s * 2.68, .22 + Math.sin(second * 6 + i) * .015, 5 - i * 2.4);
          dummy.scale.setScalar(1 + Math.sin(second * 7 + i * 1.7) * .22); dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix(); edgeLights.setMatrixAt(li++, dummy.matrix);
        }
        edgeLights.instanceMatrix.needsUpdate = true;
        clouds.forEach((c, i) => { c.position.x = -24 + ((i * 5.5 + second * .3) % 50); });

        if (sim) for (const e of sim.events.splice(0)) {
          const z = e.z == null ? .4 : -e.z;
          if (e.type === 'muzzle') {
            const f = flashes[flashAt]; flashAt = (flashAt + 1) % flashes.length;
            f.s.position.set(sx + (Math.random() * .5 - .25), 1.05, .1); f.life = .07; f.s.material.opacity = .95; f.s.scale.setScalar(.95);
            muzzleLight.position.set(sx, .9, -.4); muzzleLight.intensity = 6;
          } else if (e.type === 'spark') burst(e.x, .7, z, 4, sim.weapon.frost ? 0x9be7ff : 0xffd34d, 1.5, 1.5, 6, .35);
          else if (e.type === 'boom') {
            const col = e.kind === 'bomber' ? 0xff6b2e : e.kind === 'splitter' || e.kind === 'mini' ? 0x2ec4a6 : 0xff7a3c;
            burst(e.x, .6, z, e.big ? 30 : 12, col, 3, 3.2); burst(e.x, .6, z, 10, 0xff4757, 2, 2.4);
          } else if (e.type === 'blast') {
            const r = blastRings[ringAt]; ringAt = (ringAt + 1) % blastRings.length;
            r.m.position.x = e.x; r.m.position.z = z; r.radius = e.radius; r.life = .32;
            burst(e.x, .5, z, 14, 0xffa53c, 2.6, 2.6, 5, .5);
          } else if (e.type === 'chain') {
            const at = chainAt; chainAt = (chainAt + 1) % 24; chainLife[at] = .16;
            const j = at * 6, midX = (e.x1 + e.x2) / 2 + (Math.random() - .5) * .5, midZ = -(e.z1 + e.z2) / 2;
            chainPos.set([e.x1, .8, -e.z1, midX, 1.15, midZ], j);
            // Second segment reuses the next slot for a jagged look.
            const at2 = chainAt; chainAt = (chainAt + 1) % 24; chainLife[at2] = .16;
            chainPos.set([midX, 1.15, midZ, e.x2, .8, -e.z2], at2 * 6);
            chainGeo.attributes.position.needsUpdate = true;
          } else if (e.type === 'shieldHit') burst(e.x, .8, z, 3, 0x66c2ff, 1.2, 1.2, 4, .3);
          else if (e.type === 'shieldBreak') { burst(e.x, .8, z, 22, 0x66c2ff, 2.8, 3); floatText('護盾破裂!', e.x, 1.9, z, '#9be7ff'); }
          else if (e.type === 'heal') burst(e.x, 1, z, 3, 0x7be495, .7, 1.6, -1, .6);
          else if (e.type === 'spit') burst(e.x, .8, z, 5, 0xa6ff4d, 1, 1.4, 4, .4);
          else if (e.type === 'gate') {
            burst(e.x, 1.5, 0, 42, e.good ? 0x3ec6ff : 0xff4757, 3.4, 3.8, 4.5, .95);
            floatText(`${e.label}  ${e.delta >= 0 ? '+' : ''}${e.delta}`, e.x, 2.9, -.6, e.good ? '#7ce7ff' : '#ff8a94');
          } else if (e.type === 'gateUp') { burst(e.x, 1.8, z, 10, 0x7ce7ff, 1.8, 2); floatText(e.label, e.x, 3.1, z, '#aef3ff'); }
          else if (e.type === 'hurt') { burst(e.x, .6, .3, 22, 0xff4757, 2.6, 3); floatText(`−${e.loss}`, sx, 2.2, .2, '#ff8a94'); }
          else if (e.type === 'levelup') { burst(sx, 1.4, .4, 36, 0xffd34d, 3, 4.2, 4, 1); floatText(`Lv.${e.level}!`, sx, 2.7, .2, '#ffe27a'); }
          else if (e.type === 'upgrade') floatText(e.label, sx, 2.7, .2, '#aef3ff');
          else if (e.type === 'charge') burst(e.x, 1.2, z, 18, 0xffb52e, 2.4, 2.4);
          else if (e.type === 'breach') { burst(e.x, .9, 0, 46, 0xff3b57, 3.8, 4); floatText('🚨 突破防線!', e.x, 2.6, 0, '#ff8a94'); }
          else if (e.type === 'boss') floatText('👹 巨型敵人!', 0, 3.4, -14, '#ff8a94');
          else if (e.type === 'won') for (const c of [0xffd34d, 0x3ec6ff, 0xff6b9d, 0x7be495]) burst(sx, 2.2, -2, 36, c, 4.2, 5.2, 4.2, 1.5);
        }
        if (phase === 'won' && second > confettiAt) {
          confettiAt = second + .55;
          burst(sx + (Math.random() * 4 - 2), 3.4, -1.5, 26, [0xffd34d, 0x3ec6ff, 0xff6b9d, 0x7be495][Math.floor(Math.random() * 4)], 2.6, 1.2, 3.4, 1.6);
        }
        parts.forEach((q, i) => {
          if (q.life > 0) {
            q.life -= dt; q.vy -= q.grav * dt;
            q.x += q.vx * dt; q.y = Math.max(.04, q.y + q.vy * dt); q.z += q.vz * dt;
          }
          pPos[i * 3] = q.x; pPos[i * 3 + 1] = q.life > 0 ? q.y : -9; pPos[i * 3 + 2] = q.z;
        });
        pGeo.attributes.position.needsUpdate = true;
        for (const f of flashes) { f.life -= dt; f.s.material.opacity = Math.max(0, f.life / .07) * .95; }
        muzzleLight.intensity = Math.max(0, muzzleLight.intensity - dt * 90);
        for (const f of floaters) if (f.life > 0) {
          f.life -= dt; f.s.position.y += dt * 1.1;
          f.s.material.opacity = clamp(f.life / .45, 0, 1);
        }
        for (const r of blastRings) {
          r.life -= dt;
          const k = clamp(1 - r.life / .32, 0, 1);
          r.m.scale.setScalar(Math.max(.01, r.radius * k));
          r.m.material.opacity = r.life > 0 ? .75 * (1 - k) : 0;
        }
        let chainDirty = false;
        for (let i = 0; i < 24; i++) if (chainLife[i] > 0) {
          chainLife[i] -= dt;
          if (chainLife[i] <= 0) { chainPos.fill(-9, i * 6, i * 6 + 6); chainDirty = true; }
        }
        if (chainDirty) chainGeo.attributes.position.needsUpdate = true;

        // Luna's aura follows her; the barrier pulses red when an enemy nears the line.
        const gainAge = sim ? t - sim.lastGainAt : 9;
        const auraScale = (1 + Math.min(1.1, Math.sqrt(Math.max(1, people)) * .07)) * (1 + Math.sin(second * 4) * .05)
          * (gainAge < .6 ? 1 + Math.sin(gainAge / .6 * Math.PI) * .35 : 1);
        aura.position.x = sx; aura.scale.setScalar(auraScale);
        aura.material.opacity = .65 + Math.sin(second * 5) * .2;
        auraPool.position.x = sx; auraPool.scale.set(3.2 * auraScale, 1.6 * auraScale, 1);
        heroLight.position.x = sx;
        const danger = sim ? sim.danger : 99;
        const alert = danger < 7 ? clamp(1 - danger / 7, 0, 1) : 0;
        const pulse = .5 + Math.sin(second * (6 + alert * 14)) * .5;
        barrierMat.color.setHex(alert > .05 ? 0xff3b57 : 0x3ec6ff);
        barrierMat.opacity = .12 + alert * .3 + pulse * .07;
        lineMat.color.setHex(alert > .05 ? 0xff5a6e : 0x8be9ff);
        lineBar.scale.y = 1 + alert * pulse * 1.6;
        motes.forEach((m, i) => {
          m.y += dt * .18 * m.s; m.x += Math.sin(second * m.s + i) * dt * .12;
          if (m.y > 4) m.y = .25;
          motePos.set([m.x, m.y, m.z], i * 3);
        });
        moteGeo.attributes.position.needsUpdate = true;

        // The swarm, each kind its own colour and hat; bombers blink as they close in.
        const foes = sim ? sim.enemies : [];
        for (let i = 0; i < FOES; i++) {
          const e = foes[i];
          if (!e) { hide(foeBody, i); hide(foeHead, i); hide(foeHat, i); hide(foeShield, i); hide(foeBar, i); hide(foeEyes, i * 2); hide(foeEyes, i * 2 + 1); continue; }
          const z = -e.z;
          const bob = Math.abs(Math.sin(t * 8 + e.wob)) * .05 * e.scale;
          const blink = e.type === 'bomber' && e.z < 6 && Math.sin(t * (e.z < 3 ? 22 : 11)) > 0;
          const frozen = sim && t < e.slowUntil;
          tmpColor.setHex(e.flash > .4 || blink ? 0xffffff : frozen ? 0x9be7ff : FOE_COLORS[e.type] || 0xe84a4a);
          foeBody.setColorAt(i, tmpColor);
          foeHead.setColorAt(i, tmpColor.setHex(e.flash > .4 ? 0xffffff : 0xf2c9a0));
          foeHat.setColorAt(i, tmpColor.setHex(HAT_COLORS[e.type] || 0xffffff));
          dummy.rotation.set(0, Math.PI, Math.sin(t * 6 + e.wob) * .08);
          dummy.scale.setScalar(e.scale);
          dummy.position.set(e.x, .62 * e.scale + bob, z); dummy.updateMatrix(); foeBody.setMatrixAt(i, dummy.matrix);
          dummy.position.set(e.x, 1.16 * e.scale + bob, z); dummy.updateMatrix(); foeHead.setMatrixAt(i, dummy.matrix);
          for (const s2 of [-1, 1]) {
            dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(e.scale);
            dummy.position.set(e.x + s2 * .06 * e.scale, 1.2 * e.scale + bob, z + .13 * e.scale);
            dummy.updateMatrix(); foeEyes.setMatrixAt(i * 2 + (s2 < 0 ? 0 : 1), dummy.matrix);
          }
          dummy.rotation.set(e.type === 'tank' ? 0 : .25, 0, 0);
          dummy.scale.setScalar(e.scale * (e.type === 'tank' ? 1.5 : 1));
          dummy.position.set(e.x, 1.42 * e.scale + bob, z); dummy.updateMatrix(); foeHat.setMatrixAt(i, dummy.matrix);
          if (e.shieldHp > 0) {
            dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(e.scale * (1 + Math.sin(t * 5 + e.wob) * .05));
            dummy.position.set(e.x, .75 * e.scale, z); dummy.updateMatrix(); foeShield.setMatrixAt(i, dummy.matrix);
          } else hide(foeShield, i);
          const k = clamp(e.hp / e.maxHp, 0, 1);
          if (k < 1 && e.z < 22) {
            dummy.rotation.set(0, 0, 0); dummy.scale.set(Math.max(.02, k) * e.scale, e.scale, 1);
            dummy.position.set(e.x - (1 - k) * .3 * e.scale, 1.62 * e.scale + bob, z);
            dummy.updateMatrix(); foeBar.setMatrixAt(i, dummy.matrix);
          } else hide(foeBar, i);
        }
        foeBody.instanceMatrix.needsUpdate = true; foeHead.instanceMatrix.needsUpdate = true;
        foeHat.instanceMatrix.needsUpdate = true; foeShield.instanceMatrix.needsUpdate = true;
        foeBar.instanceMatrix.needsUpdate = true; foeEyes.instanceMatrix.needsUpdate = true;
        if (foeBody.instanceColor) foeBody.instanceColor.needsUpdate = true;
        if (foeHead.instanceColor) foeHead.instanceColor.needsUpdate = true;
        if (foeHat.instanceColor) foeHat.instanceColor.needsUpdate = true;

        const b = sim?.boss;
        boss.visible = Boolean(b && b.hp > 0);
        if (boss.visible) {
          boss.position.set(b.x, Math.abs(Math.sin(t * 5.2)) * .09, -b.z);
          boss.scale.setScalar(b.scale * (1 + (b.flash > .4 ? .05 : 0)));
          boss.rotation.z = Math.sin(t * 3.4) * .06;
          const swing = Math.sin(t * 5.2) * .55;
          boss.userData.legs[0].rotation.x = swing; boss.userData.legs[1].rotation.x = -swing;
          boss.userData.mat.emissive.setHex(b.flash > .4 ? 0xffffff : 0xb52e3e);
          boss.userData.mat.emissiveIntensity = b.flash > .4 ? .9 : .14;
          const k = clamp(b.hp / b.maxHp, 0, 1);
          bossBar.scale.x = Math.max(.01, k); bossBar.position.x = -(1 - k) * 1.25;
        }
        const gates = sim ? sim.gates : [];
        gatePool.forEach((slot, i) => {
          const gate = gates[i];
          slot.g.visible = Boolean(gate);
          if (!gate) return;
          drawGate(slot, gate);
          slot.g.position.set(gate.side * 1.15, 0, -gate.z);
          const near = clamp(1 - gate.z / 16, 0, 1);
          const chosen = (sx < 0 ? -1 : 1) === gate.side;
          slot.panelMat.opacity = .2 + near * .16 + (chosen ? near * .22 : 0) + Math.sin(second * 5 + i) * .035;
          slot.halo.material.opacity = .28 + near * .4;
        });
        // Bullet look follows the build: frost blue, blast orange, chain cyan, bigger with damage.
        const w = sim?.weapon;
        bulletMat.color.setHex(w?.chain ? 0x9be7ff : w?.blast ? 0xffa53c : w?.frost ? 0xbfe9ff : 0xffe98a);
        bulletHaloMat.color.copy(bulletMat.color);
        const shots = sim ? sim.bullets : [];
        for (let i = 0; i < 300; i++) {
          const b2 = shots[i];
          if (!b2) { hide(bullets, i); hide(bulletHalos, i); continue; }
          dummy.position.set(b2.x, .62, -b2.z);
          dummy.rotation.set(0, 0, 0);
          const bs = 1 + (w ? Math.min(2.4, (w.damage - 1) * .4 + w.blast * .18) : 0);
          dummy.scale.set(bs, bs, bs * 1.9); // a big glowing orb with a short trail
          dummy.updateMatrix(); bullets.setMatrixAt(i, dummy.matrix);
          dummy.scale.set(bs * 1.15, bs * 1.15, bs * 2.1);
          dummy.updateMatrix(); bulletHalos.setMatrixAt(i, dummy.matrix);
        }
        bullets.instanceMatrix.needsUpdate = true;
        bulletHalos.instanceMatrix.needsUpdate = true;
        const spitList = sim ? sim.spits : [];
        for (let i = 0; i < 80; i++) {
          const s = spitList[i];
          if (!s) { hide(spits, i); continue; }
          dummy.position.set(s.x, .55 + Math.sin(clamp(s.z / 9, 0, 1) * Math.PI) * .5, -s.z);
          dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1 + Math.sin(second * 14 + i) * .2);
          dummy.updateMatrix(); spits.setMatrixAt(i, dummy.matrix);
        }
        spits.instanceMatrix.needsUpdate = true;
      },
    });
  },
};
