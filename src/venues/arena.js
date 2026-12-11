// 運動場: the gymnastics arena of the Avatar demo — competition floor (top at y = 0), LED boards,
// stands full of people (venues/arena/stands.js), truss and light beams, scoreboard, camera
// flashes, confetti. Ported from WangChengYeh/Avatar demo/athlete.js lines 25–104 @ fdd5300.
// Contract (docs/PLAY_LEVELS.md): build({ THREE, renderer, quality }) → { group, mat, sky, fog,
// update({ t, busy }), dispose }. quality 'low': fewer rows of stands, no moving shadows.
import { buildArena } from './arena/stands.js?v=0.15.13';

export const MEET = 'AVATAR GYMNASTICS CHAMPIONSHIPS 2026', EVENT = 'FLOOR EXERCISE FINAL', ATHLETE = 'LUNA', SCORE = ['5.800', '8.533', '14.333'];

export default {
  id: 'arena', name: '運動場',
  // Packed by scripts/pack-shows.mjs into public/shows/ (optional: plain colours without them).
  assets: Object.freeze({ tex: Object.freeze(['brushed_concrete']) }),
  async build({ THREE, renderer, quality = 'normal' }) {
    const group = new THREE.Group(); group.name = 'Yoga2VenueArena';
    const low = quality === 'low';
    const rnd = seed => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
    const canvasTexture = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    // Lights of the hall (Yoga2's own lights stay on as well).
    group.add(new THREE.HemisphereLight(0xbfd4ff, 0x1a2238, .95));
    const key = new THREE.SpotLight(0xffffff, 620, 60, .30, .6, 1.6);
    key.position.set(5, 17, 9); key.castShadow = !low; key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 6; key.shadow.camera.far = 40; key.shadow.bias = -.0004; key.shadow.radius = 5;
    group.add(key, key.target);
    const fill = new THREE.SpotLight(0x9fc0ff, 300, 60, .5, .8, 1.6); fill.position.set(-9, 14, -6); group.add(fill, fill.target);
    // Floor: a 14 × 14 m stage, the 12 × 12 m competition area inside (white line), blue carpet.
    const carpet = canvasTexture(1400, 1400, (g, w, h) => {
      g.fillStyle = '#17366e'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#2a63b8'; g.fillRect(100, 100, w - 200, h - 200); g.globalAlpha = .10; g.fillStyle = '#fff'; g.font = '800 150px "Helvetica Neue",Arial'; g.textAlign = 'center'; g.fillText('AVATAR', w / 2, h / 2 + 20); g.globalAlpha = 1;
      const r = rnd(7); for (let i = 0; i < 26000; i++) { g.fillStyle = `rgba(255,255,255,${.015 + .03 * r()})`; g.fillRect(r() * w, r() * h, 2, 2); }
      g.strokeStyle = '#f4f7ff'; g.lineWidth = 6; g.strokeRect(100, 100, w - 200, h - 200);
    });
    const side = new THREE.MeshStandardMaterial({ color: 0x0f2244, roughness: .8 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(14, .9, 14), [side, side, new THREE.MeshStandardMaterial({ map: carpet, color: 0xb8bcc8, roughness: .95 }), side, side, side]);
    floor.position.y = -.45; floor.receiveShadow = true; group.add(floor);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 64), new THREE.MeshStandardMaterial({ color: 0x1b2333, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -.9; ground.receiveShadow = true; group.add(ground);
    // LED boards around the stage, text running.
    const ribbon = canvasTexture(2048, 96, (g, w, h) => {
      g.fillStyle = '#081226'; g.fillRect(0, 0, w, h); g.font = '700 54px "Helvetica Neue", Arial, sans-serif'; g.textBaseline = 'middle';
      let x = 20; for (let i = 0; i < 3; i++) for (const [txt, col] of [[MEET, '#ffffff'], ['  ★  ', '#ffd166'], [EVENT, '#7fd1ff'], ['  ★  ', '#ffd166']]) { g.fillStyle = col; g.fillText(txt, x, h / 2 + 2); x += g.measureText(txt).width; }
    });
    const ribbons = [];
    for (let i = 0; i < 4; i++) {
      const t = ribbon.clone(); t.needsUpdate = true; t.wrapS = THREE.RepeatWrapping; t.repeat.set(.55, 1);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(14, .8), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
      const a = i * Math.PI / 2; m.position.set(Math.sin(a) * 9.2, -.5, Math.cos(a) * 9.2); m.rotation.y = a; group.add(m);
      const m2 = m.clone(); m2.position.multiplyScalar(.998); m2.position.y = -.5; m2.rotation.y = a + Math.PI; group.add(m2); ribbons.push(t);
    }
    const CROWD_T = { t: { value: 0 }, cheer: { value: 0 } };
    const { seats } = await buildArena(group, renderer, { canvasTexture, time: CROWD_T, rings: low ? 6 : 14 });
    const CROWD = seats.length, flashAt = new Float32Array(seats.flat());
    const FLASHES = 26, flashGeo = new THREE.BufferGeometry(); flashGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FLASHES * 3), 3));
    const flashes = new THREE.Points(flashGeo, new THREE.PointsMaterial({ color: 0xffffff, size: .75, transparent: true, opacity: .95, depthWrite: false, blending: THREE.AdditiveBlending,
      map: canvasTexture(64, 64, (g, w, h) => { const k = g.createRadialGradient(32, 32, 0, 32, 32, 32); k.addColorStop(0, 'rgba(255,255,255,1)'); k.addColorStop(.25, 'rgba(255,255,255,0.7)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, w, h); }) }));
    flashes.frustumCulled = false; group.add(flashes);
    // Truss lights' beams.
    const beams = [];
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8, p = new THREE.Vector3(Math.sin(a) * 13, 16, Math.cos(a) * 13);
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(.2, 2.4, 13, 20, 1, true), new THREE.MeshBasicMaterial({ color: i % 2 ? 0x9fc4ff : 0xffe2a8, transparent: true, opacity: .008, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      cone.position.copy(p).multiplyScalar(.62).setY(9.8); cone.lookAt(p.x * .05, -40, p.z * .05); cone.rotateX(Math.PI / 2); group.add(cone); beams.push(cone);
    }
    // Scoreboard behind the floor.
    const boardCanvas = document.createElement('canvas'); boardCanvas.width = 1024; boardCanvas.height = 420;
    const boardTex = new THREE.CanvasTexture(boardCanvas); boardTex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(15, 6.15), new THREE.MeshBasicMaterial({ map: boardTex, toneMapped: false })); board.position.set(0, 9.8, -24); group.add(board);
    const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(15.6, 6.75, .4), new THREE.MeshBasicMaterial({ color: 0x0c1220 })); boardFrame.position.set(0, 9.8, -24.25); group.add(boardFrame);
    let boardShown = '';
    function drawBoard(t) {
      const sec = t < 57 ? Math.floor(t) : -1, key = `${sec}`; if (key === boardShown) return; boardShown = key;
      const g = boardCanvas.getContext('2d'), w = 1024, h = 420;
      g.fillStyle = '#0a1a3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#12306a'; g.fillRect(0, 0, w, 86);
      g.fillStyle = '#ffffff'; g.font = '700 44px "Helvetica Neue", Arial, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(EVENT, 36, 46);
      g.textAlign = 'right'; g.fillStyle = '#ffd166'; g.fillText(t < 57 ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}` : 'SCORE', w - 36, 46);
      g.textAlign = 'left'; g.fillStyle = '#ffffff'; g.font = '800 120px "Helvetica Neue", Arial, sans-serif'; g.fillText(ATHLETE, 36, 190);
      if (t >= 57) { g.textAlign = 'right'; g.fillStyle = '#ffd166'; g.font = '800 150px "Helvetica Neue", Arial, sans-serif'; g.fillText(SCORE[2], w - 36, 210); g.fillStyle = '#ffffff'; g.font = '500 38px "Helvetica Neue", Arial, sans-serif'; g.fillText(`D ${SCORE[0]}    E ${SCORE[1]}`, w - 40, 330); g.textAlign = 'left'; }
      else { g.fillStyle = '#7fd1ff'; g.font = '500 40px "Helvetica Neue", Arial, sans-serif'; g.fillText('ON THE FLOOR', 40, 350); }
      boardTex.needsUpdate = true;
    }
    drawBoard(0);
    // Confetti in the last seconds.
    const CONFETTI = low ? 300 : 900, confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(.09, .16), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), CONFETTI);
    const conf = []; { const r = rnd(99), c = new THREE.Color(), cols = [0xffd166, 0xef476f, 0x06d6a0, 0x118ab2, 0xffffff];
      for (let i = 0; i < CONFETTI; i++) { conf.push([(r() - .5) * 16, 9 + r() * 9, (r() - .5) * 16, r() * 6.28, 1.6 + r() * 1.4, r() * 6.28, .6 + r() * 1.2]); confetti.setColorAt(i, c.setHex(cols[i % cols.length])); } }
    confetti.frustumCulled = false; confetti.visible = false; group.add(confetti);
    const dummy = new THREE.Object3D();
    const keyAt = new THREE.Vector3();
    return {
      group, mat: Object.freeze({ x: 0, z: 0, heading: 0 }), sky: 0x05070d, fog: new THREE.Fog(0x05070d, 30, 80),
      // t: the routine's seconds (the 60 s timeline); busy: a big moment (more flashes, the crowd cheers); at: where the coach is.
      update({ t = null, idle = 0, busy = false, at = null } = {}) {
        if (t == null) t = idle % 50; // around the lesson: the hall goes on, on its own clock
        if (at) { keyAt.copy(at); key.target.position.set(at.x, .9, at.z); key.position.set(at.x + 5, 17, at.z + 9); fill.target.position.set(at.x, .9, at.z); }
        for (const [i, tx] of ribbons.entries()) tx.offset.x = (t * .05 + i * .25) % 1;
        const r = rnd(1000 + Math.floor(t * 10)), pos = flashGeo.attributes.position;
        for (let i = 0; i < FLASHES; i++) { const k = Math.floor(r() * CROWD), on = r() < (busy ? .75 : .22); pos.setXYZ(i, flashAt[k * 3], on ? flashAt[k * 3 + 1] : -50, flashAt[k * 3 + 2]); }
        pos.needsUpdate = true; CROWD_T.t.value = t; CROWD_T.cheer.value = busy ? 1 : 0;
        for (const [i, b] of beams.entries()) b.material.opacity = .007 + .003 * Math.sin(t * .9 + i);
        confetti.visible = t > 56.4;
        if (confetti.visible) {
          const s = t - 56.4;
          for (let i = 0; i < CONFETTI; i++) { const [x, y, z, ph, sp, rot, wob] = conf[i];
            dummy.position.set(x + Math.sin(ph + s * wob) * .6, Math.max(.02, y - s * sp * 2.6), z + Math.cos(ph * 1.3 + s * wob) * .6);
            dummy.rotation.set(rot + s * 5 * wob, ph + s * 3, rot * .5 + s * 4); dummy.updateMatrix(); confetti.setMatrixAt(i, dummy.matrix); }
          confetti.instanceMatrix.needsUpdate = true;
        }
        drawBoard(t);
      },
      dispose() {
        group.traverse(o => { o.geometry?.dispose?.(); const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) { m.map?.dispose?.(); m.dispose?.(); } });
      },
    };
  },
};
