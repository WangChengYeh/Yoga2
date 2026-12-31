// Renders a 9:16 portrait 3D Music Video of Luna dancing in the Yoga2 Nightclub,
// beat-locked to an audio track + section choreography JSON + live karaoke lyrics overlay.
//
// Usage (after `npm run build`):
//   node scripts/render-dance-mv.mjs \
//     --audio path/to/song.mp3 \
//     --config docs/examples/neon-heartbeat/choreo.json \
//     --out test-results/mv/neon-heartbeat-1080p.mp4
//
// Optional flags: --width 1080 --height 1920 --fps 30 --crf 16 --root dist --model path/to/Luna-J3b.glb --closeup
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import { dirname, extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { closeWithTool } from './close-with-tool.mjs';
import { drawWith, findChrome, freePort } from './chrome.mjs';

function parseArgs(argv) {
  const out = { width: 1080, height: 1920, fps: 30, crf: 16, root: 'dist', audio: '', config: '', out: '', model: '', closeup: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i], v = argv[i + 1];
    if (k === '--audio' && v) { out.audio = v; i++; }
    else if (k === '--config' && v) { out.config = v; i++; }
    else if (k === '--out' && v) { out.out = v; i++; }
    else if (k === '--root' && v) { out.root = v; i++; }
    else if (k === '--model' && v) { out.model = v; i++; }
    else if (k === '--closeup') { out.closeup = true; }
    else if (k === '--width' && v) { out.width = Number(v); i++; }
    else if (k === '--height' && v) { out.height = Number(v); i++; }
    else if (k === '--fps' && v) { out.fps = Number(v); i++; }
    else if (k === '--crf' && v) { out.crf = Number(v); i++; }
  }
  return out;
}

/** Extracts a normalized 0..1 per-frame vocal-band (300-3400 Hz) RMS energy envelope from the song audio. */
function extractVocalEnergy(audioPath, fps, frames) {
  const sr = 8000;
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', audioPath, '-vn', '-af', 'highpass=f=300,lowpass=f=3400', '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-'], { maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0 || !r.stdout?.length) return new Array(frames).fill(1);
  const samples = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.byteLength / 4));
  const raw = new Array(frames).fill(0);
  const win = Math.max(1, Math.round(sr / fps));
  for (let i = 0; i < frames; i++) {
    const start = Math.floor((i * sr) / fps), end = Math.min(samples.length, start + win);
    let sum = 0;
    for (let j = start; j < end; j++) sum += samples[j] * samples[j];
    raw[i] = end > start ? Math.sqrt(sum / (end - start)) : 0;
  }
  const sorted = [...raw].sort((a, b) => a - b);
  const p92 = Math.max(1e-4, sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.92))] || 1);
  const norm = raw.map(v => Math.min(1, Math.max(0, v / p92)));
  // Smooth with 3-frame moving average to avoid single-frame flutter while keeping crisp vocal attacks.
  return norm.map((v, i) => +(((norm[Math.max(0, i - 1)] * 0.25) + v * 0.5 + (norm[Math.min(frames - 1, i + 1)] * 0.25)).toFixed(3)));
}

function probeDuration(audioPath) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', audioPath], { encoding: 'utf8' });
  assert.equal(r.status, 0, `ffprobe failed on ${audioPath}`);
  const d = Number(r.stdout.trim());
  assert.ok(Number.isFinite(d) && d > 0, `Invalid audio duration: ${r.stdout}`);
  return d;
}

const args = parseArgs(process.argv.slice(2));
assert.ok(args.audio, 'Pass --audio <path/to/song.mp3>');
assert.ok(args.config, 'Pass --config <path/to/choreo.json>');
assert.ok(args.out, 'Pass --out <path/to/output.mp4>');

const ROOT = resolve(args.root);
const AUDIO = resolve(args.audio);
const OUT_MP4 = resolve(args.out);
const CUSTOM_MODEL = args.model ? resolve(args.model) : '';
const CLOSEUP = Boolean(args.closeup);
const CONFIG = JSON.parse(await readFile(resolve(args.config), 'utf8'));
const W = args.width, H = args.height, FPS = args.fps, CRF = args.crf;
const DURATION = Number(CONFIG.duration) || probeDuration(AUDIO);
const FRAMES = Math.ceil(DURATION * FPS);
const ENERGY = extractVocalEnergy(AUDIO, FPS, FRAMES);

const chrome = findChrome();
assert.ok(chrome, 'Set CHROMIUM_BIN to an installed Chromium/Chrome executable.');
const port = await freePort(), debugPort = await freePort();
const V = (await readFile(join(ROOT, 'coach/lesson/rig.js'), 'utf8')).match(/course\.js(\?v=[^'"]*)/)?.[1] || '';

const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#0d0824;overflow:hidden">
<script type="importmap">{"imports":{"three":"./vendor/three/three.module.js","three/addons/":"./vendor/addons/"}}</script>
<script type="module">
import * as THREE from 'three';
import { createPracticeScene, loadCoachModel } from './devices/display/scene.js${V}';
import { prepareStandingCoach } from './coach/lesson/rig.js${V}';
import { danceAt } from './coach/roam/dance/choreo.js${V}';
import { createSingingMouth } from './coach/watch/sing-mouth.js${V}';
import { TEMPOS } from './devices/sound-out/dance-time.js${V}';
import nightclubVenue from './venues/nightclub.js${V}';

const W = ${W}, H = ${H}, FPS = ${FPS}, FRAMES = ${FRAMES}, DURATION = ${DURATION}, CLOSEUP = ${CLOSEUP};
const CONFIG = ${JSON.stringify(CONFIG)};
const ENERGY = ${JSON.stringify(ENERGY)};
const BPM = CONFIG.bpm || 124, BEAT_SEC = 60 / BPM, PHASE = CONFIG.phase || 0;
const LYRICS = CONFIG.lyrics || [];
const SECTIONS = CONFIG.sections || [{ start: 0, end: DURATION + 1, style: 'diva', beatOff: 0, colorIdx: 0, tag: 'LIVE', camMode: 'orbit' }];
const DROPS = CONFIG.drops || [];

const { renderer, scene, coachStage, camera, lights } = createPracticeScene({ lowPower: false });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 0.98;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// Disable bright white yoga-studio room lights so the Nightclub's deep neon contrast shines.
lights.hemisphere.visible = false;
lights.fill.visible = false;
lights.rim.visible = false;
lights.key.intensity = 1.05;
lights.floor.visible = false;
scene.environmentIntensity = 0.45;

const mat = coachStage.getObjectByName('Yoga2PracticeMat');
if (mat) mat.visible = false;

const venue = await nightclubVenue.build({ THREE, renderer, quality: 'high' });
scene.add(venue.group);
scene.background = new THREE.Color(venue.sky ?? 0x120a28);
if (venue.fog) scene.fog = new THREE.Fog(venue.sky ?? 0x120a28, venue.fog[0], venue.fog[1]);

const model = await loadCoachModel('${CUSTOM_MODEL ? './__custom-model.glb' : './models/luna-v2.glb'}');
coachStage.add(model);
const pose = prepareStandingCoach(model);
const singMouth = createSingingMouth(model);
let headBone = null;
model.traverse(o => { if (o.isBone && /(^|[:_])Head$/i.test(o.name)) headBone = o; });
const headPos = new THREE.Vector3();

const HALO_COLORS = [0xff3ba7, 0xff85c0, 0xb85cff, 0x1ce8ff, 0xffcf5c, 0xff6b6b];
const ringMat = new THREE.MeshStandardMaterial({ color: 0xff3ba7, emissive: 0xff3ba7, emissiveIntensity: 1.45, roughness: 0.2 });
const ring = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.036, 10, 40), ringMat);
ring.rotation.x = Math.PI / 2;
ring.position.y = 0.026;
scene.add(ring);

const starMat = new THREE.MeshStandardMaterial({ color: 0x1ce8ff, emissive: 0x1ce8ff, emissiveIntensity: 1.7 });
const stars = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), starMat); scene.add(m); return m; });

const dropLight = new THREE.PointLight(0xffffff, 0, 12);
dropLight.position.set(0, 3.2, 2.2);
scene.add(dropLight);

// Map song beats onto a long 100-beat canonical schedule (1 pick-up + 96 body beats + 3 ending) so no section wraps mid-phrase.
function sampleStyle(style, beatInBody) {
  const bpm = TEMPOS[style].bpm;
  const canonicalSeconds = 100 * (60 / bpm);
  const b = Math.max(0, Math.min(95.95, beatInBody));
  return danceAt(style, canonicalSeconds, (1 + b) * (60 / bpm), 'luna');
}

function sampleEnding(style, endingProgress01) {
  const bpm = TEMPOS[style].bpm;
  const canonicalSeconds = 100 * (60 / bpm);
  const b = 97.0 + Math.min(1.8, Math.max(0, endingProgress01) * 1.8);
  return danceAt(style, canonicalSeconds, b * (60 / bpm), 'luna');
}

const lerpVal = (a, b, k) => a + (b - a) * k;
const TAU = Math.PI * 2;
const wrapTurn = (from, to) => Math.round((from - to) / TAU) * TAU;
const smoother = k => k * k * k * (k * (k * 6 - 15) + 10);
const lerpObj = (a, b, s) => {
  const out = {};
  for (const key of Object.keys(b)) out[key] = typeof a?.[key] === 'number' && typeof b[key] === 'number' ? lerpVal(a[key], b[key], s) : b[key];
  return out;
};
const lerpFoot = (a, b, s, wrap) => {
  const stepLift = Math.min(0.06, Math.hypot(b.x - a.x, b.z - a.z) * 0.25) * Math.sin(Math.PI * s);
  return {
    x: lerpVal(a.x, b.x, s), z: lerpVal(a.z, b.z, s), y: lerpVal(a.y, b.y, s) + stepLift,
    face: lerpVal(a.face, b.face + wrap.face, s), yaw: lerpVal(a.yaw, b.yaw + wrap.yaw, s), pitch: lerpVal(a.pitch, b.pitch, s),
  };
};

function lerpDance(a, b, k, refA = a, refB = b) {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const s = smoother(k);
  const yawWrap = wrapTurn(refA.yaw, refB.yaw);
  const footWrap = side => ({ face: wrapTurn(refA.feet[side].face, refB.feet[side].face), yaw: wrapTurn(refA.feet[side].yaw, refB.feet[side].yaw) });
  return {
    on: lerpVal(a.on, b.on, s), hop: lerpVal(a.hop, b.hop, s), yaw: lerpVal(a.yaw, b.yaw + yawWrap, s),
    x: lerpVal(a.x, b.x, s), z: lerpVal(a.z, b.z, s), y: lerpVal(a.y, b.y, s),
    pelvis: lerpObj(a.pelvis, b.pelvis, s), chest: lerpObj(a.chest, b.chest, s),
    head: lerpObj(a.head, b.head, s), shrug: lerpObj(a.shrug, b.shrug, s),
    feet: { left: lerpFoot(a.feet.left, b.feet.left, s, footWrap('left')), right: lerpFoot(a.feet.right, b.feet.right, s, footWrap('right')) },
    arms: { left: { from: a.arms.left, to: b.arms.left, mix: s }, right: { from: a.arms.right, to: b.arms.right, mix: s } },
  };
}

function aliveFreeze(d, t) {
  const breath = Math.sin(t * 7.5);
  return { ...d, y: d.y + 0.007 * breath, chest: { ...d.chest, fwd: d.chest.fwd + 0.018 * breath } };
}

function evalSection(sec, atT) {
  const bps = BPM / 60;
  if (sec.ending) return sampleEnding(sec.style, Math.max(0, (atT - sec.start) / 1.5));
  if (sec.freezeBeat != null) return aliveFreeze(sampleStyle(sec.style, sec.freezeBeat), atT);
  const startOff = ((sec.beatOff || 0) % 48 + 48) % 48;
  return sampleStyle(sec.style, startOff + Math.max(0, (atT - sec.start) * bps));
}

function getPoseAt(t) {
  const songBeat = Math.max(0, (t - PHASE) / BEAT_SEC);
  let idx = SECTIONS.findIndex(s => t >= s.start && t < s.end);
  if (idx < 0) idx = SECTIONS.length - 1;
  const sec = SECTIONS[idx];
  let d = evalSection(sec, t);
  const prev = idx > 0 ? SECTIONS[idx - 1] : null;
  const blendWindow = (sec.freezeBeat != null || prev?.freezeBeat != null) ? 0.32 : 0.50;
  if (prev && t - sec.start < blendWindow) d = lerpDance(evalSection(prev, t), d, (t - sec.start) / blendWindow, evalSection(prev, sec.start), evalSection(sec, sec.start));
  return { d, sec, songBeat };
}

const comp = document.createElement('canvas');
comp.width = W; comp.height = H;
const ctx = comp.getContext('2d');
const UI_W = 540, UI_H = 960;

function drawRoundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function drawOverlay(t, songBeat, sec) {
  ctx.save();
  ctx.scale(W / UI_W, H / UI_H);
  const W2 = UI_W, H2 = UI_H;
  const beatFrac = songBeat - Math.floor(songBeat);
  const pulse = Math.pow(Math.max(0, 1 - beatFrac * 2.2), 2);

  const topGrad = ctx.createLinearGradient(0, 0, 0, 130);
  topGrad.addColorStop(0, 'rgba(8, 4, 20, 0.76)'); topGrad.addColorStop(1, 'rgba(8, 4, 20, 0)');
  ctx.fillStyle = topGrad; ctx.fillRect(0, 0, W2, 130);

  const botGrad = ctx.createLinearGradient(0, H2 - 220, 0, H2);
  botGrad.addColorStop(0, 'rgba(8, 4, 20, 0)'); botGrad.addColorStop(0.45, 'rgba(8, 4, 20, 0.58)'); botGrad.addColorStop(1, 'rgba(8, 4, 20, 0.88)');
  ctx.fillStyle = botGrad; ctx.fillRect(0, H2 - 220, W2, 220);

  ctx.save();
  drawRoundRect(ctx, 18, 22, 316, 46, 23);
  ctx.fillStyle = 'rgba(14, 8, 34, 0.78)'; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = pulse > 0.35 ? 'rgba(255, 78, 190, 0.95)' : 'rgba(28, 232, 255, 0.70)'; ctx.stroke();
  ctx.beginPath(); ctx.arc(40, 45, 6 + pulse * 3.5, 0, Math.PI * 2); ctx.fillStyle = '#ff3ba7'; ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 17px "PingFang TC", "Hiragino Sans", sans-serif'; ctx.textBaseline = 'middle';
  ctx.fillText(CONFIG.title || '♪ Yoga2 Nightclub', 56, 45);
  ctx.restore();

  ctx.save();
  drawRoundRect(ctx, W2 - 152, 24, 134, 42, 21);
  ctx.fillStyle = sec.freezeBeat != null ? 'rgba(255, 59, 167, 0.90)' : 'rgba(14, 8, 34, 0.76)'; ctx.fill();
  ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(255, 210, 90, 0.80)'; ctx.stroke();
  ctx.fillStyle = '#ffe58f'; ctx.font = 'bold 13px "PingFang TC", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(sec.tag || 'LIVE', W2 - 85, 45);
  ctx.restore();

  const line = LYRICS.find(([a, b]) => t >= a && t < b);
  if (line) {
    const [a, b, main, sub] = line;
    const prog = Math.min(1, Math.max(0, (t - a) / Math.max(0.2, b - a)));
    const alpha = Math.min(Math.min(1, (t - a) / 0.14), Math.min(1, (b - t) / 0.14));
    ctx.save();
    ctx.globalAlpha = alpha; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    drawRoundRect(ctx, 22, H2 - 152, W2 - 44, sub ? 106 : 82, 20);
    ctx.fillStyle = 'rgba(12, 7, 30, 0.80)'; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255, 92, 198, 0.70)'; ctx.stroke();
    const barW = W2 - 92;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)'; drawRoundRect(ctx, 46, H2 - 62, barW, 4, 2); ctx.fill();
    const barGrad = ctx.createLinearGradient(46, 0, 46 + barW, 0);
    barGrad.addColorStop(0, '#ff3ba7'); barGrad.addColorStop(1, '#1ce8ff');
    ctx.fillStyle = barGrad; drawRoundRect(ctx, 46, H2 - 62, Math.max(6, barW * prog), 4, 2); ctx.fill();
    ctx.font = main.length > 18 ? 'bold 21px "PingFang TC", sans-serif' : 'bold 25px "PingFang TC", sans-serif';
    ctx.shadowColor = 'rgba(255, 59, 167, 0.85)'; ctx.shadowBlur = 10; ctx.fillStyle = '#ffffff';
    ctx.fillText(main, W2 / 2, sub ? H2 - 116 : H2 - 106);
    if (sub) {
      ctx.shadowBlur = 6; ctx.shadowColor = 'rgba(28, 232, 255, 0.85)';
      ctx.font = 'bold 17px "PingFang TC", sans-serif'; ctx.fillStyle = '#7bf2ff';
      ctx.fillText(sub, W2 / 2, H2 - 84);
    }
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)'; ctx.fillRect(0, H2 - 4, W2, 4);
  ctx.fillStyle = '#ff3ba7'; ctx.fillRect(0, H2 - 4, W2 * Math.min(1, t / DURATION), 4);
  ctx.restore();
}

const camPos = new THREE.Vector3(0, 1.55, 5.2), camLook = new THREE.Vector3(0, 1.05, 0);
const targetPos = new THREE.Vector3(), targetLook = new THREE.Vector3(0, 1.02, 0);
camera.aspect = W / H; camera.near = 0.05; camera.fov = 45; camera.updateProjectionMatrix();

function updateCamera(t, songBeat, sec, first) {
  const beatPulse = Math.pow(Math.max(0, 1 - (songBeat - Math.floor(songBeat)) * 3), 2);
  let angle = Math.sin(t * 0.28) * 0.36, dist = 4.7, y = 1.42, lookY = 1.02, fov = 45;
  if (sec.camMode === 'pushIn') { const k = Math.min(1, (t - sec.start) / Math.max(1, sec.end - sec.start)); dist = 5.6 - k * 1.05; y = 1.65 - k * 0.25; angle = -0.25 + k * 0.25; }
  else if (sec.camMode === 'orbit') { angle = Math.sin((t - sec.start) * 0.42) * 0.55; dist = 4.55; y = 1.38; }
  else if (sec.camMode === 'tightBuild') { const k = Math.min(1, (t - sec.start) / Math.max(1, sec.end - sec.start)); dist = 4.4 - k * 0.65; y = 1.32 + k * 0.08; angle = Math.sin(t * 0.65) * 0.28; }
  else if (sec.camMode === 'freezeZoom') { dist = 3.55; y = 1.28; lookY = 1.08; angle = 0.14; fov = 42; }
  else if (sec.camMode === 'chorusDynamic') { angle = Math.sin(t * 0.55) * 0.48; dist = 4.45 - beatPulse * 0.16; y = 1.34 + beatPulse * 0.04; fov = 46 - beatPulse * 1.2; }
  else if (sec.camMode === 'chorusSweep') { angle = Math.cos(t * 0.52) * 0.58; dist = 4.5 - beatPulse * 0.18; y = 1.44; }
  else if (sec.camMode === 'spinOrbit') { angle = (t - sec.start) * 0.42 - 0.5; dist = 4.6; y = 1.46; }
  else if (sec.camMode === 'tightArms') { dist = 3.95; y = 1.36; angle = Math.sin(t * 0.5) * 0.22; }
  else if (sec.camMode === 'jumpWide') { dist = 4.95 - beatPulse * 0.22; y = 1.42; angle = Math.sin(t * 0.9) * 0.3; }
  else if (sec.camMode === 'finale') { dist = 4.25; y = 1.35; angle = 0; }
  if (CLOSEUP) {
    if (headBone) headBone.getWorldPosition(headPos); else headPos.set(0, 1.48, 0);
    dist = 1.55; fov = 34; angle = Math.sin(t * 0.35) * 0.14;
    targetPos.set(headPos.x + Math.sin(angle) * dist, headPos.y + 0.02, headPos.z + Math.cos(angle) * dist);
    targetLook.set(headPos.x, headPos.y - 0.03, headPos.z);
  } else {
    targetPos.set(Math.sin(angle) * dist, y, Math.cos(angle) * dist);
    targetLook.set(0, lookY, 0);
  }
  if (first) { camPos.copy(targetPos); camLook.copy(targetLook); }
  else { camPos.lerp(targetPos, 0.16); camLook.lerp(targetLook, 0.18); }
  camera.fov += (fov - camera.fov) * 0.2;
  camera.updateProjectionMatrix();
  camera.position.copy(camPos);
  camera.lookAt(camLook);
}

for (let i = 0; i < FRAMES; i++) {
  const t = i / FPS;
  const { d, sec, songBeat } = getPoseAt(t);
  let flash = 0;
  for (const at of DROPS) flash = Math.max(flash, Math.max(0, 1 - Math.abs(t - at) / 0.35));
  dropLight.intensity = flash * 5.0;

  coachStage.position.set(0, d.hop || 0, 0);
  coachStage.rotation.set(0, d.yaw || 0, 0);
  scene.updateMatrixWorld(true);
  pose(0, 'reach', { armAngle: 0.14, lean: 0, depth: 0, dance: d });
  const activeLyric = LYRICS.find(([a, b]) => t >= a && t < b) || null;
  const smileBeat = 0.34 + 0.12 * Math.pow(Math.max(0, Math.cos(Math.PI * (songBeat % 1))), 2);
  singMouth.update({ t, speaking: Boolean(activeLyric), text: activeLyric?.[2] || '', lineStart: activeLyric?.[0] || 0, lineEnd: activeLyric?.[1] || 0, energy: ENERGY[i] ?? 1, smile: smileBeat });
  scene.updateMatrixWorld(true);

  venue.update?.({ t, idle: false, mood: 'joy', part: (t % 25) / 25 });
  const c = HALO_COLORS[(sec.colorIdx || 0) % HALO_COLORS.length];
  const beatPulse = Math.pow(Math.max(0, 1 - (songBeat - Math.floor(songBeat)) * 2.5), 2);
  ring.scale.setScalar(1 + 0.09 * beatPulse);
  ringMat.color.setHex(c); ringMat.emissive.setHex(c); ringMat.emissiveIntensity = 1.2 + beatPulse * 0.9;
  stars.forEach((s, idx) => { const a = t * 2.8 + idx * Math.PI; s.position.set(Math.cos(a) * 0.98, 1.50 + Math.sin(t * 3.6 + idx) * 0.34, Math.sin(a) * 0.68); s.rotation.y = t * 4.2; });

  updateCamera(t, songBeat, sec, i === 0);
  renderer.render(scene, camera);
  ctx.drawImage(renderer.domElement, 0, 0, W, H);
  drawOverlay(t, songBeat, sec);

  const blob = await new Promise(ok => comp.toBlob(ok, 'image/jpeg', 0.96));
  const resp = await fetch('/frame/' + String(i).padStart(5, '0'), { method: 'POST', body: blob });
  if (!resp.ok) throw new Error('Frame upload failed: ' + resp.status);
}
window.done = FRAMES;
</script>`;

const frameDir = await mkdtemp(join(tmpdir(), 'yoga2-mv-frames-'));
let received = 0;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };

const server = createServer(async (req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (urlPath === '/__mv.html') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(PAGE); }
  if (CUSTOM_MODEL && urlPath === '/__custom-model.glb') {
    const data = await readFile(CUSTOM_MODEL);
    res.writeHead(200, { 'content-type': 'model/gltf-binary' });
    return res.end(data);
  }
  if (req.method === 'POST' && urlPath.startsWith('/frame/')) {
    const idx = urlPath.slice('/frame/'.length);
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    await writeFile(join(frameDir, `${idx}.jpg`), Buffer.concat(chunks));
    received++;
    if (received % 300 === 0 || received === FRAMES) console.log(`Rendered ${received}/${FRAMES} frames (${Math.round(received / FRAMES * 100)}%)`);
    res.writeHead(200); return res.end('ok');
  }
  try {
    const data = await readFile(join(ROOT, urlPath));
    res.writeHead(200, { 'content-type': types[extname(urlPath)] || 'application/octet-stream' });
    res.end(data);
  } catch { res.writeHead(404); res.end(); }
}).listen(port, '127.0.0.1');

const profile = await mkdtemp(join(tmpdir(), 'yoga2-mv-chrome-'));
const browser = spawn(chrome, [
  '--headless=new', '--mute-audio', '--js-flags=--stack-size=500',
  `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`,
  '--no-first-run', '--no-sandbox', '--disable-dev-shm-usage',
  ...drawWith(), `--window-size=${W},${H}`, 'about:blank',
], { stdio: 'ignore' });
closeWithTool(browser);

const sleep = ms => new Promise(r => setTimeout(r, ms));
const errors = [];
try {
  let target;
  for (let i = 0; i < 60 && !target; i++) {
    await sleep(300);
    try { target = (await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json()).find(t => t.type === 'page'); } catch { /* starting */ }
  }
  assert.ok(target, 'Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, fail) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', fail, { once: true }); });
  let id = 0;
  const waiting = new Map();
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.id) waiting.get(m.id)?.(m);
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text);
  });
  const send = (method, params = {}) => new Promise(ok => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/__mv.html` });

  let lastCount = -1, stalled = 0;
  while (!errors.length) {
    const done = await evaluate('window.done');
    if (done === FRAMES && received >= FRAMES) break;
    if (received === lastCount) {
      stalled++;
      if (stalled > 120) throw new Error(`Render stalled at ${received}/${FRAMES}`);
    } else { lastCount = received; stalled = 0; }
    await sleep(500);
  }
  ws.close();
} finally {
  browser.kill();
  server.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {});
}

assert.deepEqual(errors, [], `Browser threw: ${errors.join('; ')}`);
assert.equal(received, FRAMES, `Expected ${FRAMES} frames, got ${received}`);

await mkdir(dirname(OUT_MP4), { recursive: true });
const ff = spawnSync('ffmpeg', [
  '-y', '-loglevel', 'error',
  '-framerate', String(FPS),
  '-i', join(frameDir, '%05d.jpg'),
  '-i', AUDIO,
  '-c:v', 'libx264', '-preset', 'medium', '-crf', String(CRF), '-profile:v', 'high', '-level', '4.2', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
  '-movflags', '+faststart',
  '-shortest',
  OUT_MP4,
], { stdio: 'inherit' });
await rm(frameDir, { recursive: true, force: true });
assert.equal(ff.status, 0, 'ffmpeg failed');
console.log(`Rendered ${W}x${H}@${FPS}fps MV -> ${OUT_MP4}`);
