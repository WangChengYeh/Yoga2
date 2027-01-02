// 夜總會: multi-backdrop concert & MV stage (#3091) — shared glossy dance floor, 4 stage point lights, sweeping spotlight beams,
// confetti bursts, and 10 per-song procedural 3D backdrops (neon, candy, moonlight, street, disco, tropical, rooftop, funk, ice, dunhuang)
// with smooth 0.5 s lighting crossfades and strict camera-side clearance via seen() (#3040).
import { place } from '../show-kit/place.js?v=0.21.40';

// 10 distinct procedural 3D stage backdrops for 夜總會 & MV mode (#3091):
// Shared 1 stage, 1 floor, and 4 point lights (zero extra lights); only the active backdrop group is visible (0 draw calls for inactive sets).
// All procedural textures are drawn on an offscreen canvas (no external images, no brands) and degrade gracefully in Node tests.

export const BACKDROP_THEMES = Object.freeze({
  neon: {
    lamps: [0xff3ba7, 0x1ce8ff, 0xffd27a, 0x8e44ff],
    beams: [0xff3ba7, 0x1ce8ff, 0xffcf5c, 0x9b51ff],
    rings: [0x1ce8ff, 0xff3ba7],
    air: [0xdcc8ff, 0x3b2358],
    dots: 0xffe8a6, dotSpeed: .32,
  },
  candy: {
    lamps: [0xff7eb9, 0xffe07d, 0xfff0b8, 0xff5fa2],
    beams: [0xff7eb9, 0xffe07d, 0xffa8d4, 0xffd466],
    rings: [0xffe07d, 0xff6eb4],
    air: [0xffe2f2, 0x522142],
    dots: 0xfff1b5, dotSpeed: .26,
  },
  moonlight: {
    lamps: [0xcad8ff, 0xa87cff, 0xe8eeff, 0x4c3a8a],
    beams: [0xd6e2ff, 0xb892ff, 0xf2f6ff, 0x7a68d6],
    rings: [0xc8d8ff, 0xb084ff],
    air: [0xc8d4ff, 0x201940],
    dots: 0xeaf0ff, dotSpeed: .18,
  },
  street: {
    lamps: [0xff8833, 0x3b7cff, 0xffc069, 0x1e3a8a],
    beams: [0xff8833, 0x3b82f6, 0xffaa44, 0x2563eb],
    rings: [0xff8833, 0x3b82f6],
    air: [0xffd8b5, 0x1c2540],
    dots: 0xffc478, dotSpeed: .24,
  },
  disco: {
    lamps: [0xffcf5c, 0xff6b35, 0xffe88c, 0x9b51ff],
    beams: [0xffcf5c, 0xff6b35, 0xffe066, 0xa855f7],
    rings: [0xffcf5c, 0xff6b35],
    air: [0xffe6b8, 0x3b1f4a],
    dots: 0xffe57f, dotSpeed: .45,
  },
  tropical: {
    lamps: [0xff6b57, 0x1ce8c8, 0xffcf70, 0x0e7490],
    beams: [0xff785a, 0x22e3c4, 0xffb85c, 0x14b8a6],
    rings: [0x1ce8c8, 0xff6b57],
    air: [0xffd9c4, 0x163d47],
    dots: 0xffd280, dotSpeed: .22,
  },
  rooftop: {
    lamps: [0x5cc8ff, 0xffcf6b, 0xfff0c8, 0x2b5c9e],
    beams: [0x60ccff, 0xffd269, 0x93dcff, 0xf59e0b],
    rings: [0x5cc8ff, 0xffcf6b],
    air: [0xd6eeff, 0x203252],
    dots: 0xfff0b8, dotSpeed: .2,
  },
  funk: {
    lamps: [0xa855f7, 0x39ff88, 0xf472b6, 0x6d28d9],
    beams: [0xa855f7, 0x39ff88, 0x22d3ee, 0xf43f5e],
    rings: [0x39ff88, 0xa855f7],
    air: [0xdec8ff, 0x1c1238],
    dots: 0x86ffbb, dotSpeed: .38,
  },
  ice: {
    lamps: [0x5cf2ff, 0xe8f9ff, 0xc7f5ff, 0x1d4ed8],
    beams: [0x5cf2ff, 0xffffff, 0x38bdf8, 0xbae6fd],
    rings: [0x5cf2ff, 0xdcf7ff],
    air: [0xdaf6ff, 0x10253f],
    dots: 0xe6fbff, dotSpeed: .3,
  },
  dunhuang: {
    lamps: [0xff7a2f, 0xffc857, 0xffe099, 0x8c2d19],
    beams: [0xffb84d, 0xe86434, 0xffcf6b, 0xd94e2a],
    rings: [0xffb84d, 0xe85a24],
    air: [0xffe0b8, 0x3b1a14],
    dots: 0xffe090, dotSpeed: .14,
  },
  captain: {
    lamps: [0x38bdf8, 0xf0f9ff, 0x60a5fa, 0x1d4ed8],
    beams: [0x38bdf8, 0xffffff, 0x60a5fa, 0x93c5fd],
    rings: [0x60a5fa, 0xe0f2fe],
    air: [0xdbeafe, 0x0f1d3d],
    dots: 0xe0f2fe, dotSpeed: .36,
  },
  ocean: {
    lamps: [0x60a5fa, 0xffd28a, 0xfff1d6, 0x1e3a8a],
    beams: [0x93c5fd, 0xffcf78, 0xe0f2fe, 0x60a5fa],
    rings: [0x93c5fd, 0xffd584],
    air: [0xe0eeff, 0x142447],
    dots: 0xfff3c4, dotSpeed: .14,
  },
});

export const BACKDROP_IDS = Object.freeze(Object.keys(BACKDROP_THEMES));

function wallPlane(THREE, mat, z = -5.08, y = 2.7, w = 13.4, h = 5.3) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(0, y, z);
  return m;
}

function makeTube(THREE, pts, r, mat) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 24, r, 8, false), mat);
}

function buildBackdrops({ THREE, p, low }) {
  const sets = {};
  const addSet = id => { const g = new THREE.Group(); g.name = `NightclubBackdrop:${id}`; g.visible = id === 'neon'; p.group.add(g); sets[id] = g; return g; };
  const matOf = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: .55, ...opts });
  const glowMat = (color, ei = 1.15, opts = {}) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: ei, roughness: .25, ...opts });
  const cap = n => (low ? Math.max(4, Math.ceil(n / 2)) : n);

  // ── 1. NEON (經典霓虹夜總會 — keeps the signature 「夜總會」 sign, neon arches, DJ booth, EQ bars, disco ball) ──
  const neon = addSet('neon');
  const neonWall = p.texture('stripes', 0x1a1230, { second: 0x251946, repeat: [4, 1], roughness: .65 });
  neon.add(wallPlane(THREE, neonWall, -5.05));
  neon.add(makeTube(THREE, [[-4.8, .2, -4.9], [-4.4, 3.2, -4.8], [-2.1, 4.25, -4.5], [0, 4.45, -4.3], [2.1, 4.25, -4.5], [4.4, 3.2, -4.8], [4.8, .2, -4.9]], .065, glowMat(0xff3ba7, 1.2)));
  neon.add(makeTube(THREE, [[-4.3, .2, -4.85], [-3.9, 2.95, -4.75], [-1.8, 3.95, -4.45], [0, 4.12, -4.25], [1.8, 3.95, -4.45], [3.9, 2.95, -4.75], [4.3, .2, -4.85]], .045, glowMat(0x1ce8ff, 1.2)));
  const signMat = p.texture((g, w, h) => {
    g.fillStyle = '#160b2e'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ff6ad5'; g.lineWidth = 10; g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#ff6ad5'; g.font = 'bold 124px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('夜總會', w / 2, h / 2 + 8);
  }, 0x160b2e, { emissive: 0xffffff, emissiveIntensity: .85, roughness: .5 });
  const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.9, .72), signMat);
  signMesh.position.set(0, 3.38, -4.94); signMesh.userData.sign = '夜總會'; neon.add(signMesh);
  const discoGroup = new THREE.Group(); discoGroup.position.set(0, 2.86, -2.5); neon.add(discoGroup);
  const discoRod = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 1.32, 8), matOf(0xc4cee0, { metalness: .85, roughness: .2 }));
  discoRod.position.set(0, 3.74, -2.5); neon.add(discoRod);
  const mirrorMat = p.texture('checker', 0xdde8ff, { second: 0x5c74a8, repeat: [3, 2], roughness: .12, metalness: .85, emissive: 0x2a3c6b, emissiveIntensity: .45 });
  discoGroup.add(new THREE.Mesh(new THREE.IcosahedronGeometry(.44, 2), mirrorMat));
  const sparkleRing = new THREE.Mesh(new THREE.TorusGeometry(.49, .018, 8, 28), glowMat(0xffe58f, 1.2));
  sparkleRing.rotation.x = Math.PI / 2; discoGroup.add(sparkleRing);
  const eqBars = [];
  for (let i = 0; i < 13; i++) {
    const x = (i - 6) * .28, color = i % 3 === 0 ? 0xff3ba7 : i % 3 === 1 ? 0x1ce8ff : 0xffd059;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(.18, 1.0, .08), glowMat(color, 1.15));
    bar.position.set(x, 1.9, -4.9); neon.add(bar); eqBars.push({ bar, phase: i * .62 });
  }
  const platters = [];
  const djBase = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.02, .88), matOf(0x151026, { metalness: .35, roughness: .32 }));
  djBase.position.set(0, .68, -3.95); neon.add(djBase);
  const djPink = new THREE.Mesh(new THREE.BoxGeometry(2.85, .06, .04), glowMat(0xff3ba7, 1.2)); djPink.position.set(0, 1.12, -3.5); neon.add(djPink);
  const djCyan = new THREE.Mesh(new THREE.BoxGeometry(2.85, .06, .04), glowMat(0x1ce8ff, 1.2)); djCyan.position.set(0, .38, -3.5); neon.add(djCyan);
  for (const dx of [-.75, .75]) {
    const vinyl = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .025, 16), matOf(0x111118, { metalness: .4, roughness: .25 }));
    vinyl.position.set(dx, 1.24, -3.92); neon.add(vinyl); platters.push(vinyl);
  }

  // ── 2. CANDY (甜心糖果店 — berry-pink/cream striped wall, 3D hearts, swirl lollipops, pastel balloons) ──
  const candy = addSet('candy');
  const candyMat = p.texture((g, w, h) => {
    // Rich berry-rose center behind dancer so light clothes stay crisp, transitioning to playful candy stripes.
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#5a1848'); bg.addColorStop(.55, '#8c2868'); bg.addColorStop(1, '#3d1033');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) {
      g.fillStyle = i % 2 === 0 ? 'rgba(255,180,220,.26)' : 'rgba(255,235,160,.18)';
      g.fillRect(i * (w / 16), 0, w / 32, h);
    }
    // Scalloped pastel awning trim along top
    g.fillStyle = '#ff9ec8';
    for (let i = 0; i < 10; i++) { g.beginPath(); g.arc((i + .5) * (w / 10), 42, w / 20, 0, Math.PI); g.fill(); }
  }, 0x8c2868, { roughness: .55 });
  candy.add(wallPlane(THREE, candyMat));
  candy.add(makeTube(THREE, [[-4.4, .2, -4.8], [-3.8, 3.1, -4.65], [-1.7, 4.1, -4.45], [0, 4.3, -4.35], [1.7, 4.1, -4.45], [3.8, 3.1, -4.65], [4.4, .2, -4.8]], .08, glowMat(0xff9ad5, .95)));
  candy.add(makeTube(THREE, [[-3.9, .2, -4.75], [-3.3, 2.8, -4.6], [-1.4, 3.7, -4.4], [0, 3.9, -4.3], [1.4, 3.7, -4.4], [3.3, 2.8, -4.6], [3.9, .2, -4.75]], .055, glowMat(0xffe58a, .95)));
  // Giant glossy 3D hearts
  const heartShape = new THREE.Shape();
  heartShape.moveTo(0, -.32);
  heartShape.bezierCurveTo(.42, .05, .48, .48, .22, .48);
  heartShape.bezierCurveTo(.06, .48, 0, .32, 0, .24);
  heartShape.bezierCurveTo(0, .32, -.06, .48, -.22, .48);
  heartShape.bezierCurveTo(-.48, .48, -.42, .05, 0, -.32);
  const heartGeo = new THREE.ExtrudeGeometry(heartShape, { depth: .14, bevelEnabled: true, bevelSize: .04, bevelThickness: .04, bevelSegments: 2 });
  const candyHearts = [];
  for (const [x, y, z, s, col] of [[0, 3.15, -4.55, 1.35, 0xff5fa2], [-2.1, 2.65, -4.4, .95, 0xffe07d], [2.1, 2.65, -4.4, .95, 0xff9ec8], [-3.6, 1.9, -4.2, .75, 0xff70b0], [3.6, 1.9, -4.2, .75, 0xffe699]]) {
    const h = new THREE.Mesh(heartGeo, glowMat(col, .65, { roughness: .22 }));
    h.position.set(x, y, z); h.scale.setScalar(s); candy.add(h); candyHearts.push({ mesh: h, baseY: y, phase: x });
  }
  // Swirl lollipops flanking the stage
  const lolliMat = p.texture((g, w, h) => {
    g.fillStyle = '#fff4c2'; g.fillRect(0, 0, w, h);
    g.translate(w / 2, h / 2);
    for (let k = 0; k < 6; k++) {
      g.fillStyle = k % 2 === 0 ? '#ff6eb4' : '#7ae8ff';
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, w * .52, k * Math.PI / 3, (k + .5) * Math.PI / 3); g.closePath(); g.fill();
    }
  }, 0xff9ec8, { emissive: 0xff9ac6, emissiveIntensity: .32, roughness: .25 });
  const stickMat = matOf(0xfff5e4, { roughness: .4 });
  for (const [x, h, r, tilt] of [[-1.55, 2.0, .44, .12], [1.55, 2.0, .44, -.12], [-2.95, 2.5, .52, -.1], [2.95, 2.5, .52, .1]]) {
    const grp = new THREE.Group(); grp.position.set(x, 0, -4.35); grp.rotation.z = tilt;
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, h, 8), stickMat); stick.position.y = h / 2;
    const disk = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .1, 20), lolliMat); disk.rotation.x = Math.PI / 2; disk.position.y = h;
    grp.add(stick, disk); candy.add(grp);
  }
  // Floating pastel balloons (instanced, halved on low quality)
  const bCount = cap(14);
  const balloons = new THREE.InstancedMesh(new THREE.SphereGeometry(.26, 12, 10), matOf(0xffb5d8, { emissive: 0xff7eb9, emissiveIntensity: .45, roughness: .2 }), bCount);
  const bData = [], dummy = new THREE.Object3D();
  for (let i = 0; i < bCount; i++) {
    const x = -4.2 + (i / Math.max(1, bCount - 1)) * 8.4;
    const y = 1.4 + ((i * 5) % 7) * .42;
    const z = -4.55 + (i % 3) * .28;
    bData.push({ x, y, z, phase: i * .9 });
  }
  candy.add(balloons);

  // ── 3. MOONLIGHT (月下花影庭園 — deep indigo sky for high contrast against Luna's lavender top, giant glowing moon, sakura branches & drifting petals) ──
  const moonlight = addSet('moonlight');
  const moonWallMat = p.texture((g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0a0b24'); sky.addColorStop(.55, '#191844'); sky.addColorStop(1, '#261e52');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    // Soft starry night mist
    for (let i = 0; i < 90; i++) {
      const sx = ((i * 73) % w), sy = ((i * 41) % (h * .72));
      g.fillStyle = `rgba(235,240,255,${.3 + (i % 5) * .14})`;
      g.fillRect(sx, sy, 2 + (i % 2), 2 + (i % 2));
    }
  }, 0x191844, { roughness: .8 });
  moonlight.add(wallPlane(THREE, moonWallMat));
  // Giant glowing full moon elevated gracefully above her shoulders so deep indigo stays behind Luna's light lavender top
  const moonDisk = new THREE.Mesh(new THREE.CircleGeometry(1.12, 48), new THREE.MeshBasicMaterial({ color: 0xeef2ff }));
  moonDisk.position.set(0, 3.02, -4.85); moonlight.add(moonDisk);
  const moonHalo = new THREE.Mesh(new THREE.RingGeometry(1.12, 1.56, 48), new THREE.MeshBasicMaterial({ color: 0x9b84f0, transparent: true, opacity: .34, side: THREE.DoubleSide, depthWrite: false }));
  moonHalo.position.set(0, 3.02, -4.87); moonlight.add(moonHalo);
  // Sculptural dark cherry blossom branches curving in from both sides
  const branchMat = matOf(0x23162b, { roughness: .85 });
  moonlight.add(makeTube(THREE, [[-5.2, 3.9, -4.5], [-3.4, 3.55, -4.4], [-1.8, 3.1, -4.35], [-.75, 2.8, -4.3]], .085, branchMat));
  moonlight.add(makeTube(THREE, [[5.2, 3.7, -4.5], [3.3, 3.3, -4.4], [1.7, 2.95, -4.35], [.8, 2.65, -4.3]], .08, branchMat));
  moonlight.add(makeTube(THREE, [[-4.8, 1.9, -4.5], [-3.1, 2.15, -4.4], [-1.8, 1.95, -4.35]], .06, branchMat));
  moonlight.add(makeTube(THREE, [[4.8, 1.7, -4.5], [3.2, 2.0, -4.4], [1.9, 1.85, -4.35]], .06, branchMat));
  // Glowing blossom clusters along branches (instanced)
  const blCount = cap(28);
  const blossoms = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.18, 0), glowMat(0xffd6f0, .6, { roughness: .45 }), blCount);
  for (let i = 0; i < blCount; i++) {
    const side = i % 2 === 0 ? -1 : 1, k = Math.floor(i / 2) / Math.max(1, blCount / 2);
    dummy.position.set(side * (.85 + k * 3.8), 2.55 + Math.sin(k * 4.2) * .65 + (i % 3 === 0 ? -.65 : .45), -4.25 - (i % 3) * .08);
    dummy.scale.setScalar(.7 + (i % 4) * .22); dummy.rotation.set(i, i * .7, 0); dummy.updateMatrix();
    blossoms.setMatrixAt(i, dummy.matrix);
  }
  moonlight.add(blossoms);
  // Gently drifting sakura petals strictly behind her (instanced, halved on low quality)
  const pCount = cap(20);
  const petals = new THREE.InstancedMesh(new THREE.PlaneGeometry(.12, .08), new THREE.MeshBasicMaterial({ color: 0xffd9f2, side: THREE.DoubleSide, transparent: true, opacity: .88 }), pCount);
  const pData = [];
  for (let i = 0; i < pCount; i++) pData.push({ x: -3.6 + (i / pCount) * 7.2, y: .6 + (i * .47) % 3.6, z: -4.2 + (i % 4) * .35, phase: i * 1.1 });
  moonlight.add(petals);

  // ── 4. STREET (夜晚街頭塗鴉牆 — red-brown brick wall with original abstract graffiti art, vintage streetlamps, steel frame) ──
  const street = addSet('street');
  const brickMat = p.texture((g, w, h) => {
    g.fillStyle = '#2b1b18'; g.fillRect(0, 0, w, h);
    const rows = 16, cols = 8, bh = h / rows, bw = w / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (bw / 2);
      for (let c = -1; c <= cols; c++) {
        g.fillStyle = ((r * 7 + c * 3) & 1) ? '#5a2d24' : '#4a241d';
        g.fillRect(c * bw + off + 3, r * bh + 3, bw - 6, bh - 6);
      }
    }
    // Original abstract street graffiti crown, lightning & neon splash strokes (zero brands/words)
    g.lineWidth = 14; g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = '#ff8c2e';
    g.beginPath(); g.moveTo(w * .24, h * .58); g.lineTo(w * .28, h * .34); g.lineTo(w * .4, h * .46); g.lineTo(w * .5, h * .26); g.lineTo(w * .6, h * .46); g.lineTo(w * .72, h * .34); g.lineTo(w * .76, h * .58); g.closePath(); g.stroke();
    g.strokeStyle = '#38bdf8'; g.lineWidth = 10;
    g.beginPath(); g.moveTo(w * .1, h * .72); g.lineTo(w * .32, h * .64); g.lineTo(w * .5, h * .74); g.lineTo(w * .68, h * .62); g.lineTo(w * .9, h * .72); g.stroke();
    g.fillStyle = 'rgba(255,155,48,.38)';
    for (let i = 0; i < 18; i++) { g.beginPath(); g.arc((i * 59) % w, (i * 83) % h, 8 + (i % 4) * 6, 0, Math.PI * 2); g.fill(); }
  }, 0x4a241d, { roughness: .85 });
  street.add(wallPlane(THREE, brickMat));
  const ironMat = matOf(0x1e222e, { metalness: .7, roughness: .35 });
  for (const sx of [-2.4, 2.4]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.06, .085, 3.85, 10), ironMat); pole.position.set(sx, 1.92, -4.4);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(.7, .07, .07), ironMat); arm.position.set(sx - Math.sign(sx) * .32, 3.78, -4.4);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(.24, 14, 12), glowMat(0xffb85c, 1.45, { roughness: .15 })); globe.position.set(sx - Math.sign(sx) * .58, 3.62, -4.4);
    street.add(pole, arm, globe);
  }
  const railBar = new THREE.Mesh(new THREE.BoxGeometry(9.2, .08, .08), ironMat); railBar.position.set(0, .95, -4.55); street.add(railBar);

  // ── 5. DISCO (七〇年代迪斯可 — glowing gold/orange/purple grid wall, oversized golden disco ball, starburst rings) ──
  const disco = addSet('disco');
  const discoWallMat = p.texture((g, w, h) => {
    g.fillStyle = '#1d0d2e'; g.fillRect(0, 0, w, h);
    const n = 10, s = w / n, palette = ['#ffcf5c', '#ff7b29', '#a855f7', '#fbbf24', '#ec4899'];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      g.fillStyle = palette[(r * 3 + c * 5) % palette.length];
      g.globalAlpha = .42 + (((r + c) % 3) * .16);
      g.fillRect(c * s + 5, r * s + 5, s - 10, s - 10);
    }
    g.globalAlpha = 1;
  }, 0x2b1240, { emissive: 0xffa83d, emissiveIntensity: .55, roughness: .28 });
  disco.add(wallPlane(THREE, discoWallMat));
  const bigDisco = new THREE.Group(); bigDisco.position.set(0, 2.75, -3.15); disco.add(bigDisco);
  const bigDiscoRod = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 1.32, 8), matOf(0xffe08a, { metalness: .85, roughness: .2 }));
  bigDiscoRod.position.set(0, 3.74, -3.15); disco.add(bigDiscoRod);
  const goldMirror = p.texture('checker', 0xfff0b8, { second: 0xd98a2b, repeat: [4, 3], roughness: .1, metalness: .9, emissive: 0x7c4610, emissiveIntensity: .5 });
  bigDisco.add(new THREE.Mesh(new THREE.IcosahedronGeometry(.64, 2), goldMirror));
  const dRing1 = new THREE.Mesh(new THREE.TorusGeometry(.76, .025, 8, 36), glowMat(0xffcf5c, 1.3)); dRing1.rotation.x = Math.PI / 2; bigDisco.add(dRing1);
  const dRing2 = new THREE.Mesh(new THREE.TorusGeometry(.9, .02, 8, 36), glowMat(0xff6b35, 1.2)); dRing2.rotation.x = Math.PI / 2.4; bigDisco.add(dRing2);
  for (const [r, col] of [[1.6, 0xffcf5c], [2.3, 0xff7b29], [3.0, 0xa855f7]]) {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(r, .04, 8, 48), glowMat(col, 1.1));
    halo.position.set(0, 2.2, -4.75); disco.add(halo);
  }

  // ── 6. TROPICAL (海邊夕陽椰林 — coral-sunset ocean horizon wall, 3D palm trees, warm string lights) ──
  const tropical = addSet('tropical');
  const sunsetMat = p.texture((g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h * .62);
    sky.addColorStop(0, '#301447'); sky.addColorStop(.45, '#c43b53'); sky.addColorStop(.82, '#ff7e47'); sky.addColorStop(1, '#ffd078');
    g.fillStyle = sky; g.fillRect(0, 0, w, h * .62);
    // Glowing sunset sun disk
    g.fillStyle = '#ffe699'; g.beginPath(); g.arc(w / 2, h * .56, w * .15, 0, Math.PI * 2); g.fill();
    // Turquoise ocean below horizon
    const sea = g.createLinearGradient(0, h * .62, 0, h);
    sea.addColorStop(0, '#0f766e'); sea.addColorStop(.5, '#0b4f5a'); sea.addColorStop(1, '#082c38');
    g.fillStyle = sea; g.fillRect(0, h * .62, w, h * .38);
    // Shimmering golden sun reflection ripples on ocean
    g.fillStyle = 'rgba(255,215,120,.55)';
    for (let i = 0; i < 14; i++) { const rw = (120 - i * 6) * (w / 512); g.fillRect(w / 2 - rw / 2, h * .64 + i * (h / 46), rw, Math.max(2, h / 128)); }
  }, 0xc43b53, { emissive: 0xff8b5a, emissiveIntensity: .38, roughness: .7 });
  tropical.add(wallPlane(THREE, sunsetMat));
  const trunkMat = matOf(0x4a2e1f, { roughness: .9 }), frondMat = matOf(0x165e48, { roughness: .65, side: THREE.DoubleSide });
  for (const sx of [-1, 1]) {
    tropical.add(makeTube(THREE, [[sx * 3.3, 0, -4.4], [sx * 2.95, 1.5, -4.3], [sx * 2.55, 2.9, -4.2], [sx * 2.15, 3.85, -4.1]], .12, trunkMat));
    for (let f = 0; f < 6; f++) {
      const a = (f / 6) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.PlaneGeometry(.45, 1.55), frondMat);
      frond.position.set(sx * 2.15 + Math.cos(a) * .65, 3.88 - Math.abs(Math.sin(a)) * .15, -4.05 + Math.sin(a) * .25);
      frond.rotation.set(.45, a, .35 * sx); tropical.add(frond);
    }
  }
  // Overhead festoon string lights draped across beach sky
  tropical.add(makeTube(THREE, [[-4.5, 4.1, -4.1], [-2.2, 3.55, -4.05], [0, 3.35, -4.0], [2.2, 3.55, -4.05], [4.5, 4.1, -4.1]], .02, matOf(0x222222)));
  const bulbN = cap(16);
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(.075, 8, 6), glowMat(0xffe184, 1.6), bulbN);
  for (let i = 0; i < bulbN; i++) {
    const u = i / Math.max(1, bulbN - 1), x = -4.3 + u * 8.6, sag = Math.sin(u * Math.PI) * .72;
    dummy.position.set(x, 4.04 - sag, -4.02); dummy.scale.setScalar(1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
    bulbs.setMatrixAt(i, dummy.matrix);
  }
  tropical.add(bulbs);

  // ── 7. ROOFTOP (城市頂樓天際線 — dynamic dawn-to-night sky gradient across song `part`, 3D tower skyline & lit windows) ──
  const rooftop = addSet('rooftop');
  const roofSkyMat = new THREE.MeshBasicMaterial({ color: 0x3b82c4 });
  rooftop.add(wallPlane(THREE, roofSkyMat, -5.12));
  const roofSun = new THREE.Mesh(new THREE.CircleGeometry(.78, 36), new THREE.MeshBasicMaterial({ color: 0xffe599, transparent: true, opacity: .88 }));
  roofSun.position.set(1.6, 2.9, -5.06); rooftop.add(roofSun);
  const towerMat = matOf(0x132038, { roughness: .55, metalness: .25 });
  const winMat = glowMat(0xffdd80, 1.15);
  const towers = [[-4.4, 3.3, .9], [-3.3, 4.1, .95], [-2.2, 2.8, .85], [-1.1, 3.7, .9], [0, 4.3, 1.0], [1.15, 3.2, .85], [2.25, 3.9, .95], [3.35, 2.9, .85], [4.45, 3.6, .95]];
  for (const [tx, th, tw] of towers) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(tw, th, .45), towerMat); b.position.set(tx, th / 2, -4.75); rooftop.add(b);
  }
  const winCount = cap(30);
  const windows = new THREE.InstancedMesh(new THREE.PlaneGeometry(.12, .16), winMat, winCount);
  for (let i = 0; i < winCount; i++) {
    const [tx, th] = towers[i % towers.length];
    dummy.position.set(tx + ((i % 3) - 1) * .22, .75 + ((i * .63) % (th - 1.1)), -4.5);
    dummy.scale.setScalar(1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
    windows.setMatrixAt(i, dummy.matrix);
  }
  rooftop.add(windows);
  const glassRail = new THREE.Mesh(new THREE.BoxGeometry(10.2, .88, .05), new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: .24, roughness: .15, metalness: .4 }));
  glassRail.position.set(0, .5, -3.85); rooftop.add(glassRail);
  const railTop = new THREE.Mesh(new THREE.BoxGeometry(10.2, .05, .08), glowMat(0xffd269, .75)); railTop.position.set(0, .96, -3.85); rooftop.add(railTop);

  // ── 8. FUNK (復古放克舞廳 — 5-band concentric rainbow neon arches, glowing zigzag synth lines, geometric diamonds) ──
  const funk = addSet('funk');
  funk.add(wallPlane(THREE, matOf(0x160b2e, { roughness: .75 })));
  const rainbow = [0xa855f7, 0xff3ba7, 0x39ff88, 0x22d3ee, 0xffcf5c];
  rainbow.forEach((col, i) => {
    const r = 1.65 + i * .58;
    const arch = new THREE.Mesh(new THREE.TorusGeometry(r, .055, 8, 48, Math.PI), glowMat(col, 1.3));
    arch.position.set(0, .55, -4.85 + i * .06); funk.add(arch);
  });
  funk.add(makeTube(THREE, [[-4.8, 1.2, -4.6], [-3.6, 2.2, -4.6], [-2.4, 1.2, -4.6], [-1.2, 2.2, -4.6], [0, 1.2, -4.6], [1.2, 2.2, -4.6], [2.4, 1.2, -4.6], [3.6, 2.2, -4.6], [4.8, 1.2, -4.6]], .045, glowMat(0x39ff88, 1.35)));
  const funkGems = [];
  for (const [x, y, col] of [[-2.6, 3.4, 0x39ff88], [2.6, 3.4, 0xa855f7], [0, 3.7, 0xff3ba7]]) {
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.28, 0), glowMat(col, 1.25));
    gem.position.set(x, y, -4.1); funk.add(gem); funkGems.push(gem);
  }

  // ── 9. ICE (冰點 DJ 主舞台 — dark obsidian backing so 大肥魚's blue hair pops, crystal icicle spires, cyan-white lasers & holographic DJ screen) ──
  const ice = addSet('ice');
  const iceWallMat = p.texture((g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#040914'); bg.addColorStop(.5, '#0b182e'); bg.addColorStop(1, '#050b18');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(130,245,255,.18)'; g.lineWidth = 2;
    for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(0, i * (h / 12)); g.lineTo(w, i * (h / 12)); g.stroke(); }
  }, 0x0b182e, { roughness: .4 });
  ice.add(wallPlane(THREE, iceWallMat));
  // Wide glowing icy holographic DJ screen behind her
  const iceScreen = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.35), new THREE.MeshStandardMaterial({ color: 0x0a1c36, emissive: 0x164e7a, emissiveIntensity: .65, roughness: .2 }));
  iceScreen.position.set(0, 2.35, -4.85); ice.add(iceScreen);
  const iceFrame = new THREE.Mesh(new THREE.BoxGeometry(5.36, .06, .06), glowMat(0xb8f6ff, 1.5)); iceFrame.position.set(0, 3.55, -4.82); ice.add(iceFrame);
  const iceFrame2 = new THREE.Mesh(new THREE.BoxGeometry(5.36, .06, .06), glowMat(0x5cf2ff, 1.5)); iceFrame2.position.set(0, 1.15, -4.82); ice.add(iceFrame2);
  const iceBars = [];
  for (let i = 0; i < 11; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(.22, .9, .06), glowMat(i % 2 === 0 ? 0xe0fbff : 0x5cf2ff, 1.35));
    bar.position.set((i - 5) * .42, 2.0, -4.78); ice.add(bar); iceBars.push({ bar, phase: i * .55 });
  }
  // Towering translucent crystalline icicle spires flanking both sides
  const crystalMat = new THREE.MeshStandardMaterial({ color: 0xdffaff, emissive: 0x38bdf8, emissiveIntensity: .55, roughness: .12, metalness: .35, transparent: true, opacity: .82 });
  for (const [x, h, r] of [[-3.3, 3.9, .34], [-2.5, 2.8, .26], [2.5, 2.8, .26], [3.3, 3.9, .34], [-4.1, 3.1, .3], [4.1, 3.1, .3]]) {
    const spire = new THREE.Mesh(new THREE.OctahedronGeometry(r, 0), crystalMat);
    spire.scale.set(1, h / (r * 2), 1); spire.position.set(x, h / 2, -4.35); ice.add(spire);
  }
  // Sharp cyan-white laser tubes fanning from upper rig
  const iceLasers = [];
  for (let i = 0; i < 6; i++) {
    const x = -2.5 + i * 1.0;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.016, .016, 4.8, 6), glowMat(i % 2 === 0 ? 0xffffff : 0x5cf2ff, 1.7));
    beam.position.set(x, 2.6, -4.2); beam.rotation.z = (i - 2.5) * .22; ice.add(beam); iceLasers.push({ beam, base: (i - 2.5) * .22 });
  }

  // ── 10. DUNHUANG (敦煌莫高窟石窟壁畫牆 — warm cinnabar/ochre cave mural wall + carved arch columns + warm lanterns) ──
  const dunhuang = addSet('dunhuang');
  const muralMat = p.texture((g, w, h) => {
    // Aged terracotta-cinnabar Mogao plaster gradient
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#3a140f'); bg.addColorStop(.48, '#6e281a'); bg.addColorStop(1, '#2b0f0c');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    // Painted arched grotto niche frame & golden cloud scrolls
    g.strokeStyle = '#e5a94c'; g.lineWidth = 10;
    g.beginPath(); g.arc(w / 2, h * .56, w * .34, Math.PI, 0); g.lineTo(w * .84, h); g.moveTo(w * .16, h * .56); g.lineTo(w * .16, h); g.stroke();
    g.strokeStyle = 'rgba(255,204,102,.52)'; g.lineWidth = 6;
    for (let i = 0; i < 6; i++) {
      const y = h * (.22 + i * .12);
      g.beginPath(); g.moveTo(20, y); g.bezierCurveTo(w * .25, y - 28, w * .4, y + 28, w * .5, y);
      g.bezierCurveTo(w * .6, y - 28, w * .75, y + 28, w - 20, y); g.stroke();
    }
    // Mineral turquoise & gold ornamental top frieze
    g.fillStyle = '#1f7a74'; g.fillRect(0, 0, w, 34);
    g.fillStyle = '#f5be58';
    for (let i = 0; i < 16; i++) { g.beginPath(); g.arc((i + .5) * (w / 16), 34, 12, 0, Math.PI); g.fill(); }
  }, 0x6e281a, { roughness: .78 });
  dunhuang.add(wallPlane(THREE, muralMat));
  const stoneMat = matOf(0x4a1d14, { roughness: .85 });
  for (const sx of [-3.35, 3.35]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(.26, .3, 4.6, 12), stoneMat); col.position.set(sx, 2.3, -4.65); dunhuang.add(col);
    const band = new THREE.Mesh(new THREE.TorusGeometry(.29, .04, 8, 20), glowMat(0xffb84d, .85)); band.rotation.x = Math.PI / 2; band.position.set(sx, 3.55, -4.65); dunhuang.add(band);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(.18, 12, 10), glowMat(0xff9f38, 1.45)); lantern.position.set(sx - Math.sign(sx) * .55, 3.25, -4.45); dunhuang.add(lantern);
  }
  const caveArch = new THREE.Mesh(new THREE.TorusGeometry(2.55, .1, 8, 40, Math.PI), glowMat(0xe59a3c, .65, { roughness: .5 }));
  caveArch.position.set(0, 2.05, -4.7); dunhuang.add(caveArch);

  // ── 11. CAPTAIN (艦長光柵主舞台 — glossy midnight-navy stage with crisp white & electric-blue geometric laser grid, curved concert light arcs & gold-sapphire emblem halo) ──
  const captain = addSet('captain');
  const capWallMat = p.texture((g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#040a1e'); bg.addColorStop(.52, '#0c1c47'); bg.addColorStop(1, '#06112b');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    // Perspective blue-white geometric stage grid lines
    g.strokeStyle = 'rgba(147,197,253,.32)'; g.lineWidth = 3;
    for (let i = 0; i <= 10; i++) {
      const y = h * (i / 10);
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
    }
    g.strokeStyle = 'rgba(224,242,254,.28)'; g.lineWidth = 2.5;
    for (let i = -5; i <= 5; i++) {
      g.beginPath(); g.moveTo(w / 2 + i * (w * .07), 0); g.lineTo(w / 2 + i * (w * .14), h); g.stroke();
    }
    // Abstract glowing curved light ribbons sweeping across upper stage
    g.strokeStyle = 'rgba(56,189,248,.65)'; g.lineWidth = 7;
    g.beginPath(); g.moveTo(0, h * .72); g.bezierCurveTo(w * .28, h * .18, w * .72, h * .82, w, h * .24); g.stroke();
    g.strokeStyle = 'rgba(240,249,255,.55)'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(0, h * .3); g.bezierCurveTo(w * .32, h * .76, w * .68, h * .14, w, h * .68); g.stroke();
  }, 0x0c1c47, { roughness: .32, metalness: .25 });
  captain.add(wallPlane(THREE, capWallMat));
  // Sweeping luminous electric-blue & crisp-white 3D curved light arcs behind stage
  captain.add(makeTube(THREE, [[-4.8, 1.0, -4.65], [-2.4, 2.75, -4.55], [0, 3.25, -4.5], [2.4, 2.75, -4.55], [4.8, 1.0, -4.65]], .04, glowMat(0x38bdf8, 1.45)));
  captain.add(makeTube(THREE, [[-4.6, 3.65, -4.7], [-2.0, 2.15, -4.62], [0, 1.75, -4.58], [2.0, 2.15, -4.62], [4.6, 3.65, -4.7]], .03, glowMat(0xf0f9ff, 1.35)));
  // Central glowing naval star-compass ring + subtle gold captain trim bars flanking sides
  const capRing = new THREE.Group(); capRing.position.set(0, 2.45, -4.45); captain.add(capRing);
  capRing.add(new THREE.Mesh(new THREE.TorusGeometry(1.18, .035, 8, 48), glowMat(0x60a5fa, 1.5)));
  capRing.add(new THREE.Mesh(new THREE.TorusGeometry(.86, .022, 8, 40), glowMat(0xfde047, 1.15)));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const tick = new THREE.Mesh(new THREE.BoxGeometry(.05, i % 2 === 0 ? .28 : .16, .04), glowMat(i % 2 === 0 ? 0xffffff : 0x38bdf8, 1.4));
    tick.position.set(Math.cos(a) * 1.02, Math.sin(a) * 1.02, .01); tick.rotation.z = a - Math.PI / 2;
    capRing.add(tick);
  }
  // Vertical LED concert grid pylons framing left & right stage edges
  const capPylons = [];
  for (const sx of [-3.55, -2.55, 2.55, 3.55]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(.07, 4.1, .06), glowMat(Math.abs(sx) > 3 ? 0x38bdf8 : 0xe0f2fe, 1.45));
    strip.position.set(sx, 2.15, -4.48); captain.add(strip); capPylons.push({ strip, x: sx });
  }
  const capFloorGrid = new THREE.Mesh(new THREE.RingGeometry(1.45, 3.45, 32, 2), new THREE.MeshBasicMaterial({ color: 0x93c5fd, wireframe: true, transparent: true, opacity: .34 }));
  capFloorGrid.rotation.x = -Math.PI / 2; capFloorGrid.position.y = .018; captain.add(capFloorGrid);

  // ── 12. OCEAN (海風船頭星空甲板 — twilight-to-starlit ocean horizon, golden wave shimmer, ship-bow wooden promenade railing, brass stanchions & glowing warm deck lanterns) ──
  const ocean = addSet('ocean');
  const oceanWallMat = p.texture((g, w, h) => {
    // Deep starlit midnight sky melting into warm rose-gold sunset horizon over shimmering moonlit sea
    const sky = g.createLinearGradient(0, 0, 0, h * .64);
    sky.addColorStop(0, '#050b21'); sky.addColorStop(.45, '#122454'); sky.addColorStop(.82, '#5a3a6b'); sky.addColorStop(1, '#e89566');
    g.fillStyle = sky; g.fillRect(0, 0, w, h * .64);
    const sea = g.createLinearGradient(0, h * .64, 0, h);
    sea.addColorStop(0, '#1e3a6e'); sea.addColorStop(.4, '#0c1d42'); sea.addColorStop(1, '#040a1a');
    g.fillStyle = sea; g.fillRect(0, h * .64, w, h * .36);
    // Warm golden horizon glow + shimmering reflection path on the water
    const sunGlow = g.createRadialGradient(w * .5, h * .63, 8, w * .5, h * .63, w * .34);
    sunGlow.addColorStop(0, 'rgba(255,224,158,.75)'); sunGlow.addColorStop(.45, 'rgba(245,158,107,.28)'); sunGlow.addColorStop(1, 'rgba(245,158,107,0)');
    g.fillStyle = sunGlow; g.fillRect(0, h * .28, w, h * .55);
    g.fillStyle = 'rgba(255,225,165,.42)';
    for (let i = 0; i < 16; i++) {
      const rw = w * (.22 - i * .009), ry = h * (.66 + i * .02);
      g.fillRect((w - rw) / 2 + Math.sin(i * 1.9) * 10, ry, rw, 3);
    }
    // Starfield across upper twilight sky
    g.fillStyle = 'rgba(255,248,225,.85)';
    for (let i = 0; i < 64; i++) {
      const sx = ((i * 73 + 19) % 100) / 100 * w, sy = ((i * 41 + 7) % 52) / 100 * h;
      g.beginPath(); g.arc(sx, sy, (i % 3 === 0 ? 2.4 : 1.4), 0, Math.PI * 2); g.fill();
    }
  }, 0x122454, { roughness: .55 });
  ocean.add(wallPlane(THREE, oceanWallMat));
  // Curved 3D ship's bow teak promenade railing & brass stanchions (strictly behind z <= -4.18)
  const teakMat = matOf(0x6e3b1e, { roughness: .42, metalness: .12 });
  const brassMat = matOf(0xeab308, { roughness: .22, metalness: .82 });
  ocean.add(makeTube(THREE, [[-4.8, 1.32, -4.42], [-2.4, 1.34, -4.25], [0, 1.38, -4.18], [2.4, 1.34, -4.25], [4.8, 1.32, -4.42]], .065, teakMat));
  for (const ry of [.62, .96]) {
    ocean.add(makeTube(THREE, [[-4.8, ry, -4.42], [-2.4, ry, -4.25], [0, ry, -4.18], [2.4, ry, -4.25], [4.8, ry, -4.42]], .024, brassMat));
  }
  for (const [px, pz] of [[-4.2, -4.38], [-2.8, -4.28], [-1.4, -4.21], [0, -4.18], [1.4, -4.21], [2.8, -4.28], [4.2, -4.38]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.032, .036, 1.32, 8), brassMat);
    post.position.set(px, .66, pz); ocean.add(post);
  }
  // Warm golden ship-deck lanterns & subtle floating star-glow orbs
  const oceanLanterns = [];
  for (const [lx, ly, lz] of [[-3.15, 2.35, -4.32], [3.15, 2.35, -4.32], [-1.65, 3.35, -4.55], [1.65, 3.35, -4.55]]) {
    const orb = new THREE.Mesh(new THREE.SphereGeometry(ly < 3 ? .2 : .13, 12, 10), glowMat(0xffd584, 1.55));
    orb.position.set(lx, ly, lz); ocean.add(orb); oceanLanterns.push({ orb, baseY: ly, phase: lx });
    if (ly < 3) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 1.05, 8), brassMat);
      cap.position.set(lx, ly - .6, lz); ocean.add(cap);
    }
  }
  const starHalo = new THREE.Mesh(new THREE.TorusGeometry(1.55, .018, 8, 56), glowMat(0xffe0a3, 1.05, { transparent: true, opacity: .65 }));
  starHalo.position.set(0, 2.85, -4.68); ocean.add(starHalo);

  const dawnCol = new THREE.Color(0x52a6e8), duskCol = new THREE.Color(0xc85a48), nightCol = new THREE.Color(0x0c1736), skyTmp = new THREE.Color();

  return {
    sets,
    show(id) {
      const key = sets[id] ? id : 'neon';
      for (const [k, g] of Object.entries(sets)) g.visible = k === key;
      return key;
    },
    animate(id, t, part = 0) {
      if (id === 'neon') {
        discoGroup.rotation.y = t * .65;
        for (const v of platters) v.rotation.y = t * 3.5;
        for (const { bar, phase } of eqBars) {
          const h = .45 + 1.15 * (.5 + .5 * Math.sin(t * 6.5 + phase) * Math.cos(t * 2.1 - phase * .5));
          bar.scale.y = h; bar.position.y = 1.45 + h * .5;
        }
      } else if (id === 'candy') {
        for (const { mesh, baseY, phase } of candyHearts) mesh.position.y = baseY + Math.sin(t * 2.4 + phase) * .09;
        for (let i = 0; i < bData.length; i++) {
          const b = bData[i];
          dummy.position.set(b.x + Math.sin(t * 1.1 + b.phase) * .12, b.y + Math.sin(t * 1.8 + b.phase) * .16, b.z);
          dummy.scale.set(1, 1.18, 1); dummy.rotation.set(0, 0, Math.sin(t + b.phase) * .1); dummy.updateMatrix();
          balloons.setMatrixAt(i, dummy.matrix);
        }
        balloons.instanceMatrix.needsUpdate = true;
      } else if (id === 'moonlight') {
        for (let i = 0; i < pData.length; i++) {
          const d = pData[i];
          const py = .4 + ((d.y - t * .32) % 3.6 + 3.6) % 3.6;
          dummy.position.set(d.x + Math.sin(t * 1.2 + d.phase) * .35, py, d.z);
          dummy.rotation.set(t * 1.1 + d.phase, t * .9, Math.sin(t + d.phase));
          dummy.scale.setScalar(1); dummy.updateMatrix();
          petals.setMatrixAt(i, dummy.matrix);
        }
        petals.instanceMatrix.needsUpdate = true;
      } else if (id === 'disco') {
        bigDisco.rotation.y = t * .9;
      } else if (id === 'rooftop') {
        const k = Math.max(0, Math.min(1, part));
        if (k < .5) skyTmp.lerpColors(dawnCol, duskCol, k * 2);
        else skyTmp.lerpColors(duskCol, nightCol, (k - .5) * 2);
        roofSkyMat.color.copy(skyTmp);
        roofSun.position.y = 3.2 - k * 1.7;
        roofSun.material.opacity = Math.max(.08, .92 - k * .8);
      } else if (id === 'funk') {
        funkGems.forEach((g, i) => { g.rotation.y = t * 1.8 + i; g.rotation.x = t * .9; });
      } else if (id === 'ice') {
        for (const { bar, phase } of iceBars) {
          const h = .35 + 1.05 * (.5 + .5 * Math.sin(t * 7.2 + phase));
          bar.scale.y = h; bar.position.y = 1.75 + h * .45;
        }
        for (const { beam, base } of iceLasers) beam.rotation.z = base + Math.sin(t * 2.2 + base * 3) * .12;
      } else if (id === 'captain') {
        capRing.rotation.z = -t * .32;
        capFloorGrid.rotation.z = t * .12;
        for (const { strip, x } of capPylons) strip.material.emissiveIntensity = 1.15 + .55 * (.5 + .5 * Math.sin(t * 6.4 + x));
      } else if (id === 'ocean') {
        starHalo.rotation.z = t * .08;
        for (const { orb, baseY, phase } of oceanLanterns) {
          orb.position.y = baseY + Math.sin(t * 1.4 + phase) * .05;
          orb.material.emissiveIntensity = 1.35 + .35 * Math.sin(t * 2.1 + phase);
        }
      }
    },
  };
}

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
