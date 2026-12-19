// IC設計龍頭's venue, by gkmike: a curved-glass IC design HQ behind a circuit-board
// three-way fork. Luna drives a little train carrying five employees; each month it
// speeds at three gates named for the decision cards. Only draws the simulation.
import { place } from '../show-kit/place.js?v=0.19.14';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const RARITY_COLOR = { N: '#8fb8d8', R: '#3ec6ff', SR: '#b478ff', SSR: '#ffb52e', EX: '#ff5a3c', '☠': '#ff2e4d' };

export default {
  id: 'ic', name: 'IC設計龍頭',
  async build({ THREE, quality }) {
    const p = place({ THREE, quality, name: 'ic' });
    const low = p.low;
    p.air(0xbfe3f5, 0x7a9a6a, 1.05); p.sun(0xfff1dc, 1.9, [6, 10, 7], 16);
    const rim = p.lamp(0x3ec6ff, 8, [-6, 4, -6], 24); rim.intensity = 8;

    // Sky, sun glow, clouds.
    const skyCanvas = document.createElement('canvas'); skyCanvas.width = 64; skyCanvas.height = 256;
    const sg = skyCanvas.getContext('2d'), grad = sg.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#2e7fd8'); grad.addColorStop(.55, '#8fd0f2'); grad.addColorStop(1, '#e8f6ff');
    sg.fillStyle = grad; sg.fillRect(0, 0, 64, 256);
    const skyTex = new THREE.CanvasTexture(skyCanvas); skyTex.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(110, 40), new THREE.MeshBasicMaterial({ map: skyTex, fog: false }));
    sky.position.set(0, 13, -52); p.group.add(sky);
    const glowTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 2, 64, 64, 64);
      r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.4, 'rgba(255,240,190,.7)'); r.addColorStop(1, 'rgba(255,230,160,0)');
      g.fillStyle = r; g.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    for (let i = 0; i < (low ? 5 : 9); i++) {
      const c = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: .55, fog: false, depthWrite: false }));
      c.scale.set(9 + i % 4 * 2.5, 2.6, 1); c.position.set(-26 + i * 6.5, 11 + (i % 3) * 2.6, -48);
      p.group.add(c);
    }

    // HQ: curved glass facade of segmented panels, taller slab tower right, low annex left.
    const hq = new THREE.Group(); hq.position.set(0, 0, -30); p.group.add(hq);
    const glassA = new THREE.MeshStandardMaterial({ color: 0x7fc4de, roughness: .18, metalness: .45, emissive: 0x1c4a66, emissiveIntensity: .35 });
    const glassB = new THREE.MeshStandardMaterial({ color: 0xa8dcec, roughness: .14, metalness: .5, emissive: 0x2a6a8a, emissiveIntensity: .4 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x3a4a58, roughness: .5, metalness: .4 });
    // CONVEX arc bulging toward the camera (+z): centre panel nearest, ends recede,
    // each panel tangent to the arc (rotation.y = a). Panel width matches the arc
    // spacing so panels meet edge to edge instead of overlapping.
    const SEG = 13;
    for (let i = 0; i < SEG; i++) {
      const a = (i / (SEG - 1) - .5) * 1.3, R = 14;
      const x = Math.sin(a) * R, z = (Math.cos(a) - 1) * R;
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.62, 11, .35), i % 2 ? glassA : glassB);
      panel.position.set(x, 5.5, z); panel.rotation.y = a; panel.castShadow = true; hq.add(panel);
      for (let f = 0; f < 8; f++) {
        const mull = new THREE.Mesh(new THREE.BoxGeometry(1.66, .09, .4), frameMat);
        mull.position.set(x, .8 + f * 1.32, z); mull.rotation.y = a; hq.add(mull);
      }
      const roofSeg = new THREE.Mesh(new THREE.BoxGeometry(1.66, .5, 4.5), frameMat);
      roofSeg.position.set(x, 11.25, z - 1.9); roofSeg.rotation.y = a; hq.add(roofSeg);
    }
    const tower = new THREE.Mesh(new THREE.BoxGeometry(4.6, 15, 4.2), glassB);
    tower.position.set(10.5, 7.5, -2.5); tower.castShadow = true; hq.add(tower);
    for (let f = 0; f < 11; f++) {
      const mull = new THREE.Mesh(new THREE.BoxGeometry(4.65, .09, 4.25), frameMat);
      mull.position.set(10.5, .8 + f * 1.32, -2.5); hq.add(mull);
    }
    const annex = new THREE.Mesh(new THREE.BoxGeometry(7, 4.6, 3.6), glassA);
    annex.position.set(-11, 2.3, -2); annex.castShadow = true; hq.add(annex);
    for (let f = 0; f < 3; f++) {
      const mull = new THREE.Mesh(new THREE.BoxGeometry(7.05, .09, 3.65), frameMat);
      mull.position.set(-11, .9 + f * 1.4, -2); hq.add(mull);
    }
    // Entrance canopy + generic IC sign block (no company name).
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.5, .3, 2.2), frameMat);
    canopy.position.set(0, 3.1, 1.6); hq.add(canopy);
    const signCanvas = document.createElement('canvas'); signCanvas.width = 512; signCanvas.height = 192;
    const sctx = signCanvas.getContext('2d');
    sctx.fillStyle = '#eef2f5'; sctx.fillRect(0, 0, 512, 192);
    sctx.fillStyle = '#f5a800'; sctx.beginPath(); sctx.roundRect?.(96, 46, 320, 100, 18); sctx.fill();
    sctx.fillStyle = '#20303c'; sctx.font = '900 76px "PingFang TC","Noto Sans TC",sans-serif';
    sctx.textAlign = 'center'; sctx.textBaseline = 'middle'; sctx.fillText('IC', 256, 100);
    const signTex = new THREE.CanvasTexture(signCanvas); signTex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.35, .5),
      [frameMat, frameMat, frameMat, frameMat, new THREE.MeshStandardMaterial({ map: signTex, roughness: .5 }), frameMat]);
    sign.position.set(5.8, .8, 3.4); sign.rotation.y = -.25; hq.add(sign);

    // Ground: lawn, circuit-board plaza, three forking tracks.
    p.floor(0x6fae5a, [90, 90]);
    const plaza = p.box(0x14532d, [15, .06, 34], [0, -.02, -9], { shadow: false });
    plaza.material = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: .35, metalness: .25, emissive: 0x052e16, emissiveIntensity: .8 });
    const traceMat = new THREE.MeshBasicMaterial({ color: 0x2ee6a8, transparent: true, opacity: .8 });
    for (let i = 0; i < 26; i++) {
      const horiz = i % 2 === 0, len = 1.2 + (i % 5) * .8;
      const trace = new THREE.Mesh(new THREE.BoxGeometry(horiz ? len : .07, .02, horiz ? .07 : len), traceMat);
      trace.position.set(-6.5 + (i * 1.37) % 13, .03, 4 - (i * 1.13) % 26);
      p.group.add(trace);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, .03, 10), new THREE.MeshBasicMaterial({ color: 0xffd34d }));
      pad.position.set(trace.position.x + (horiz ? len / 2 : 0), .03, trace.position.z + (horiz ? 0 : len / 2));
      p.group.add(pad);
    }
    const railMat = new THREE.MeshStandardMaterial({ color: 0xd8e4ec, roughness: .3, metalness: .7 });
    const track = (x0, x1) => {
      const len = Math.hypot(x1 - x0, 26), ang = Math.atan2(x1 - x0, 26);
      for (const s of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(.09, .09, len), railMat);
        rail.position.set((x0 + x1) / 2 + s * .42 * Math.cos(ang), .07, -8);
        rail.rotation.y = ang; p.group.add(rail);
      }
      for (let i = 0; i < 16; i++) {
        const k = i / 15, tie = new THREE.Mesh(new THREE.BoxGeometry(1.15, .05, .3), p.paint(0x4a3a2a));
        tie.position.set(x0 + (x1 - x0) * k, .03, 5 - k * 26); tie.rotation.y = ang; p.group.add(tie);
      }
    };
    track(0, -4.6); track(0, 0); track(0, 4.6);
    // Trees and lamp posts.
    const dummy = new THREE.Object3D();
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.09, .13, .9, 7), p.paint(0x5a4230), 30);
    const crowns = new THREE.InstancedMesh(new THREE.SphereGeometry(.62, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x3e8a4a, roughness: .8 }), 30);
    for (let i = 0; i < 30; i++) {
      const s = i % 2 ? 1 : -1, x = s * (8 + (i % 5) * 1.7), z = 6 - Math.floor(i / 2) * 2.4;
      dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(.9 + (i % 4) * .22);
      dummy.position.set(x, .45, z); dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, 1.5, z); dummy.updateMatrix(); crowns.setMatrixAt(i, dummy.matrix);
    }
    p.group.add(trunks, crowns);

    // Three fork gates with card boards.
    const gates = [-4.6, 0, 4.6].map(x => {
      const g = new THREE.Group(); g.position.set(x, 0, -13); p.group.add(g);
      const frame = new THREE.MeshStandardMaterial({ color: 0x8fb8d8, emissive: 0x8fb8d8, emissiveIntensity: 1, roughness: .4 });
      const panel = new THREE.MeshStandardMaterial({ color: 0x8fb8d8, transparent: true, opacity: .18, emissive: 0x8fb8d8, emissiveIntensity: .7, side: THREE.DoubleSide, depthWrite: false });
      for (const s of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 3.6, 10), frame);
        post.position.set(s * 1.55, 1.8, 0); g.add(post);
      }
      const top = new THREE.Mesh(new THREE.BoxGeometry(3.3, .2, .2), frame); top.position.y = 3.62; g.add(top);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(3, 3.4), panel); pane.position.y = 1.75; g.add(pane);
      const c = document.createElement('canvas'); c.width = 512; c.height = 320;
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const board = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.7),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      board.position.set(0, 2.45, .08); g.add(board);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x8fb8d8, transparent: true, opacity: .45, depthWrite: false }));
      halo.scale.set(4.6, 4.6, 1); halo.position.y = 1.9; g.add(halo);
      return { g, frame, panel, halo, canvas: c, tex, text: '' };
    });
    const drawGate = (slot, card, chosen) => {
      const key = card ? `${card.rarity}${card.name}${chosen}` : '';
      if (slot.text === key) return;
      slot.text = key;
      const col = card ? RARITY_COLOR[card.rarity] : '#8fb8d8';
      slot.frame.color.set(col); slot.frame.emissive.set(col);
      slot.panel.color.set(col); slot.panel.emissive.set(col);
      slot.halo.material.color.set(col); slot.halo.material.opacity = chosen ? .85 : .4;
      const g = slot.canvas.getContext('2d');
      g.clearRect(0, 0, 512, 320);
      if (!card) { slot.tex.needsUpdate = true; return; }
      g.fillStyle = 'rgba(10,30,55,.92)';
      g.beginPath(); if (g.roundRect) g.roundRect(14, 14, 484, 292, 36); else g.rect(14, 14, 484, 292); g.fill();
      g.strokeStyle = col; g.lineWidth = chosen ? 18 : 10; g.stroke();
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = col; g.font = '900 54px "PingFang TC","Noto Sans TC",sans-serif';
      g.fillText(`${card.rarity} ${card.icon}`, 256, 78);
      g.fillStyle = '#ffffff';
      let size = 62; g.font = `900 ${size}px "PingFang TC","Noto Sans TC",sans-serif`;
      while (g.measureText(card.name).width > 450 && size > 30) { size -= 4; g.font = `900 ${size}px "PingFang TC","Noto Sans TC",sans-serif`; }
      g.fillText(card.name, 256, 168);
      g.font = '700 40px "PingFang TC","Noto Sans TC",sans-serif'; g.fillStyle = '#bfe9ff';
      g.fillText('選這條軌道', 256, 252);
      slot.tex.needsUpdate = true;
    };

    // Train: locomotive + open car carrying Luna (rig) and five employees.
    const train = new THREE.Group(); train.position.set(0, 0, 2.2); p.group.add(train);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf5a800, roughness: .35, metalness: .3, emissive: 0x7a4d00, emissiveIntensity: .25 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x20303c, roughness: .5, metalness: .4 });
    const loco = new THREE.Mesh(new THREE.BoxGeometry(1.7, .95, 2.6), bodyMat);
    loco.position.set(0, .78, -1.7); loco.castShadow = true; train.add(loco);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1, 1.1), glassB);
    cab.position.set(0, 1.55, -1.15); train.add(cab);
    const nose = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .5, 14), darkMat);
    nose.rotation.x = Math.PI / 2; nose.position.set(0, .95, -3.1); train.add(nose);
    const lampMesh = new THREE.Mesh(new THREE.SphereGeometry(.17, 12, 9), new THREE.MeshBasicMaterial({ color: 0xfff2b0 }));
    lampMesh.position.set(0, .95, -3.38); train.add(lampMesh);
    const headGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffe98a, transparent: true, opacity: .8, depthWrite: false }));
    headGlow.scale.setScalar(1.7); headGlow.position.set(0, .95, -3.45); train.add(headGlow);
    const car = new THREE.Mesh(new THREE.BoxGeometry(2.1, .55, 2.4), new THREE.MeshStandardMaterial({ color: 0x2e7fe8, roughness: .4, metalness: .3 }));
    car.position.set(0, .62, .85); car.castShadow = true; train.add(car);
    for (const [x, z] of [[-.62, -2.6], [.62, -2.6], [-.62, -.8], [.62, -.8], [-.7, .1], [.7, .1], [-.7, 1.6], [.7, 1.6]]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .16, 14), darkMat);
      wheel.rotation.z = Math.PI / 2; wheel.position.set(x, .3, z); train.add(wheel);
    }
    const steam = Array.from({ length: 12 }, (_, i) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: .35, depthWrite: false }));
      s.position.set(0, 1.6 + i * .16, -2.5 + i * .12); s.scale.setScalar(.5 + i * .09); train.add(s); return s;
    });
    // Employees: Q figures with mood emoji sprites.
    const empColors = [0x3e7fe8, 0xff6b9d, 0xff9f2e, 0x2ec4a6, 0x9b59d0];
    const employees = empColors.map((color, i) => {
      const g = new THREE.Group();
      const x = -0.72 + (i % 3) * .72, z = i < 3 ? .45 : 1.35;
      g.position.set(x, .9, z); train.add(g);
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.17, .34, 3, 10),
        new THREE.MeshStandardMaterial({ color, roughness: .6 }));
      torso.position.y = .42; torso.castShadow = true; g.add(torso);
      const head = new THREE.Mesh(new THREE.SphereGeometry(.16, 12, 9), p.paint(0xf2c9a0));
      head.position.y = .88; g.add(head);
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const mood = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      mood.scale.setScalar(.52); mood.position.y = 1.32; g.add(mood);
      return { g, canvas: c, tex, shown: '' };
    });
    const drawMood = (slot, mood) => {
      const face = mood >= 70 ? '😄' : mood >= 52 ? '🙂' : mood >= 36 ? '😐' : mood >= 20 ? '😟' : '😱';
      if (slot.shown === face) return;
      slot.shown = face;
      const g = slot.canvas.getContext('2d');
      g.clearRect(0, 0, 128, 128); g.font = '96px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(face, 64, 70); slot.tex.needsUpdate = true;
    };

    // Particles + floaters (money / party confetti).
    const pCount = low ? 350 : 650;
    const pPos = new Float32Array(pCount * 3), pCol = new Float32Array(pCount * 3);
    const parts = Array.from({ length: pCount }, () => ({ life: 0, x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0 }));
    let pAt = 0;
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage));
    pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
    const points = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: .15, vertexColors: true, transparent: true, opacity: .95, depthWrite: false }));
    points.frustumCulled = false; p.group.add(points);
    const tmpColor = new THREE.Color();
    const burst = (x, y, z, n, colors, speed = 2.6, up = 3.4) => {
      for (let i = 0; i < n; i++) {
        const at = pAt, q = parts[at]; pAt = (pAt + 1) % pCount;
        tmpColor.set(colors[i % colors.length]);
        const a = Math.random() * 6.283, r = (.25 + Math.random() * .75) * speed;
        q.life = .8 + Math.random() * .7; q.x = x; q.y = y; q.z = z;
        q.vx = Math.cos(a) * r; q.vz = Math.sin(a) * r; q.vy = Math.random() * up;
        pCol.set([tmpColor.r, tmpColor.g, tmpColor.b], at * 3);
      }
      pGeo.attributes.color.needsUpdate = true;
    };
    const floaters = Array.from({ length: 8 }, () => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 160;
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false }));
      s.scale.set(2.6, .81, 1); p.group.add(s);
      return { s, canvas: c, tex, life: 0 };
    });
    let floatAt = 0;
    const floatText = (text, x, y, z, color) => {
      const f = floaters[floatAt]; floatAt = (floatAt + 1) % floaters.length;
      const g = f.canvas.getContext('2d');
      g.clearRect(0, 0, 512, 160);
      g.font = '900 76px "PingFang TC","Noto Sans TC",sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 14; g.strokeStyle = 'rgba(10,30,55,.9)'; g.strokeText(text, 256, 82);
      g.fillStyle = color; g.fillText(text, 256, 82);
      f.tex.needsUpdate = true;
      f.s.position.set(x, y, z); f.life = 1.4; f.s.material.opacity = 1;
    };

    let lastT = 0, confettiAt = 0;
    return p.done({
      sky: 0x8fd0f2, fog: [26, 70],
      update(second, now) {
        const sim = now.sim, phase = now.phase || 'ready';
        const dt = clamp(second - lastT, 0, .05); lastT = second;
        const tx = sim ? sim.trainX : 0;
        const rush = phase === 'travel' ? 1 : phase === 'decide' ? .45 : .15;
        train.position.x = tx;
        train.position.y = Math.abs(Math.sin(second * (6 + rush * 8))) * .035;
        train.rotation.z = clamp((sim?.trainFrom ?? tx) - tx, -1, 1) * .04;
        steam.forEach((s, i) => {
          const k = (second * (0.7 + rush) + i / steam.length) % 1;
          s.position.set(Math.sin(second * 3 + i) * .12, 1.55 + k * 1.5, -2.55 + k * 1.1);
          s.scale.setScalar(.4 + k * 1.1); s.material.opacity = .38 * (1 - k);
        });
        employees.forEach((slot, i) => {
          const mood = sim?.employees[i]?.mood ?? 62;
          slot.g.position.y = .9 + Math.abs(Math.sin(second * 6 + i * 1.3)) * (mood > 55 ? .07 : .02);
          slot.g.rotation.z = Math.sin(second * 4 + i) * .06;
          drawMood(slot, mood);
        });
        gates.forEach((slot, i) => {
          const card = sim?.cards[i];
          drawGate(slot, card, sim?.chosen === i);
          const approach = phase === 'travel' && sim?.chosen === i ? clamp(1 - sim.travel / 1.8, 0, 1) : 0;
          slot.g.position.z = -13 + approach * 7;
          slot.g.scale.setScalar(1 + approach * .25);
        });
        if (sim) for (const ev of sim.events.splice(0)) {
          if (ev.type === 'money') floatText(`${ev.delta >= 0 ? '+' : ''}$${ev.delta}M`, tx, 3.1, 1, ev.delta >= 0 ? '#7dffb0' : '#ff8a8a');
          if (ev.type === 'card') burst((ev.side) * 4.6, 2.2, -11, 70, [0xffd34d, 0x3ec6ff, 0xff6b9d, 0x2ee6a8]);
          if (ev.type === 'party') burst(tx, 2.6, 0, 220, [0xffd34d, 0xff6b9d, 0x3ec6ff, 0x2ee6a8, 0xb478ff], 3.6, 5);
          if (ev.type === 'event') floatText('突發事件！', 0, 4.4, -8, '#ffd34d');
          if (ev.type === 'delayed') floatText('⏳ 延遲效果發動', tx, 3.6, 0, '#bfe9ff');
          if (ev.type === 'quit') burst(tx, 2.2, 0, 60, [0x8fb8d8, 0xffffff], 1.8, 2);
        }
        if (phase === 'upgrade' && second - confettiAt > .5) {
          confettiAt = second;
          burst(tx + (Math.random() * 2 - 1) * 2, 3, -1, 40, [0xffd34d, 0xff6b9d, 0x3ec6ff, 0x2ee6a8], 2.4, 3.6);
        }
        for (let i = 0; i < pCount; i++) {
          const q = parts[i];
          if (q.life > 0) { q.life -= dt; q.vy -= 5.2 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < .05) q.y = .05; }
          pPos.set([q.x, q.life > 0 ? q.y : -9, q.z], i * 3);
        }
        pGeo.attributes.position.needsUpdate = true;
        for (const f of floaters) if (f.life > 0) {
          f.life -= dt; f.s.position.y += dt * .8; f.s.material.opacity = clamp(f.life, 0, 1);
        }
      },
    });
  },
};
