// A tap on the town's taxi (issue 824: 「仿特斯拉八個自動駕駛所需要的鏡頭位置，做出八個鏡頭的畫面，整合成一個畫面在螢幕的正中央」):
// what its eight self-driving cameras see while it drives, live, in one picture in the middle of the screen; the next tap,
// or going anywhere else, and it is gone. The places are those of a Tesla (Autopilot hardware 3): three behind the
// windscreen (narrow, main, wide), one in each door pillar looking ahead to the side, one in each front wing looking back,
// one over the number plate. Nine tiles, as they lie round the car; in the middle one the ninth, over the mirror, that looks
// at the driver (issue 927, 「中間那個鏡頭應該是看駕駛？」).
// It is cheap: each frame draws `each` small tiles in turn, not all nine, and the shadows are those of the frame itself.
import * as THREE from 'three';
import { createDriver } from './taxi-driver.js?v=0.20.100';
import { tapped } from './tap-box.js?v=0.20.100';

// at: metres from the middle of the car on the road (left is +x, up, ahead is +z); yaw: degrees from straight ahead to
// the left; down: degrees below level; wide: its picture's width in degrees; tile: column and row.
export const CAMERAS = Object.freeze([
  { id: 'pillar-left', name: '左側前方', at: [.78, 1.05, .1], yaw: 58, down: 6, wide: 90, tile: [0, 1] },
  { id: 'narrow', name: '前方・遠', at: [0, 1.3, .55], yaw: 0, down: 2, wide: 35, tile: [0, 0] },
  { id: 'main', name: '前方', at: [0, 1.3, .55], yaw: 0, down: 4, wide: 50, tile: [1, 0] },
  { id: 'wide', name: '前方・廣角', at: [0, 1.3, .55], yaw: 0, down: 8, wide: 120, tile: [2, 0] },
  { id: 'pillar-right', name: '右側前方', at: [-.78, 1.05, .1], yaw: -58, down: 6, wide: 90, tile: [2, 1] },
  { id: 'wing-left', name: '左後方', at: [.8, .8, .85], yaw: 152, down: 6, wide: 75, tile: [0, 2] },
  { id: 'rear', name: '後方', at: [0, .85, -1.38], yaw: 180, down: 12, wide: 120, tile: [1, 2] },
  { id: 'wing-right', name: '右後方', at: [-.8, .8, .85], yaw: -152, down: 6, wide: 75, tile: [2, 2] },
].map(Object.freeze));
export const CABIN = Object.freeze({ id: 'cabin', name: '駕駛', at: [-.02, 1.2, .6], yaw: 149, down: 13, wide: 74, tile: [1, 1] });
export const TILES = Object.freeze([...CAMERAS, CABIN]);
const RATIO = 4 / 3, GAP = .012; // a tile's shape; the line between tiles

/** One of the eight, placed for a car at { x, z, heading }. */
export function placeCamera(lens, c, car) {
  const sin = Math.sin(car.heading), cos = Math.cos(car.heading), [left, up, ahead] = c.at, look = car.heading + c.yaw * Math.PI / 180, down = c.down * Math.PI / 180;
  const high = (car.y || 0) + up, rise = Math.tan(car.pitch || 0); lens.position.set(car.x + left * cos + ahead * sin, high + ahead * rise, car.z - left * sin + ahead * cos);
  lens.up.set(0, 1, 0); lens.fov = 2 * Math.atan(Math.tan(c.wide * Math.PI / 360) / RATIO) * 180 / Math.PI; lens.aspect = RATIO; lens.updateProjectionMatrix();
  lens.lookAt(lens.position.x + Math.sin(look) * Math.cos(down), lens.position.y - Math.sin(down) + rise * Math.cos(c.yaw * Math.PI / 180), lens.position.z + Math.cos(look) * Math.cos(down)); lens.updateMatrixWorld(true);
  return lens;
}
/** The picture's size, as parts of the screen (1 × 1): as large as fits between the two bars, its tiles never stretched. */
export function pictureSize(aspect) { const w = Math.min(.94, .62 * RATIO / aspect); return { w, h: w * aspect / RATIO }; }

/** place() → { taxis: [{ car: a car's Group, state: { x, z, heading } }] (or one: car, state), blockers: [Object3D] } while the open town
 *  is shown, else null. A tap on any of them shows that one's cameras (issue 1301: three taxis).
 *  picture: devices/display/picture.js. names(tiles, size): a texture with the tiles' names; none in a test. */
export function createCarCameras({ camera, scene, picture, place, height = () => globalThis.innerHeight || 800, small = false, each = 2, names = nameTexture, onRuntime = () => {} }) {
  let view = null, turn = 0, which = 0; // view: { target, quads, flat, tiles }: only while it is on; which: the taxi it is of
  const taxis = now => now.taxis || [{ car: now.car, state: now.state }];
  const eye = new THREE.PerspectiveCamera(50, RATIO, .05, 120), p = new THREE.Vector3();
  const W = small ? 224 : 320, H = W / RATIO;
  // On the car's outline on the screen, or within a finger of it; not through a house.
  // The taxi tapped (its number), or -1.
  function hit(x, y) {
    const now = place(); if (!now) return -1;
    return taxis(now).findIndex(({ car, state }) => {
      const { x: cx, y: cy = 0, z: cz, heading } = state, sin = Math.sin(heading), cos = Math.cos(heading);
      return tapped({ camera, x, y, high: height(), middle: p.set(cx, cy + 1, cz), near: 1.6, blockers: now.blockers, itself: car,
        corner: (i, v) => { const a = i & 1 ? .7 : -.7, b = i & 4 ? 1.3 : -1.3; v.set(cx + a * cos + b * sin, cy + (i & 2 ? 1.4 : 0), cz - a * sin + b * cos); } });
    });
  }
  function open() {
    const target = new THREE.WebGLRenderTarget(W * 3, H * 3, { colorSpace: THREE.SRGBColorSpace }); target.scissorTest = true;
    const flat = new THREE.Scene(), quad = new THREE.PlaneGeometry(1, 1), text = names(TILES, W);
    const mesh = (map, z, extra) => { const m = new THREE.Mesh(quad, new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false, ...(map ? { map } : {}), ...extra })); m.renderOrder = z; flat.add(m); return m; };
    const back = mesh(null, 0, { color: 0x16352e, toneMapped: false }), shown = mesh(target.texture, 1), label = text && mesh(text, 2, { transparent: true, toneMapped: false });
    const driver = createDriver(); driver.group.visible = false; scene.add(driver.group);
    view = { driver, target, flat, quad, text, back, shown, label, lens: new THREE.OrthographicCamera(-.5, .5, .5, -.5, 0, 2) }; view.lens.position.z = 1; turn = 0;
    for (let i = 0; i < TILES.length; i++) tile(i); // all of them at once, so no tile is empty
    onRuntime('car-cameras', { phase: 'open' });
  }
  function close() {
    if (!view) return; const { target, flat, quad, text, driver } = view; view = null; scene.remove(driver.group); driver.dispose();
    for (const m of flat.children) m.material.dispose(); quad.dispose(); text?.dispose(); target.dispose(); onRuntime('car-cameras', { phase: 'closed' });
  }
  function tile(i) {
    const now = place(), c = TILES[i]; if (!now) return; const it = taxis(now)[which] || taxis(now)[0], shown = it.car.visible;
    placeCamera(eye, c, it.state); it.car.visible = false; // its own roof and glass are not in its pictures
    if (c === CABIN) view.driver.sit(it.state);
    const gap = Math.round(W * GAP); view.target.scissor.set(c.tile[0] * W + gap, (2 - c.tile[1]) * H + gap, W - 2 * gap, H - 2 * gap); view.target.viewport.set(c.tile[0] * W, (2 - c.tile[1]) * H, W, H);
    try { picture.drawInto(view.target, scene, eye, { shadows: false }); } finally { it.car.visible = shown; view.driver.group.visible = false; }
  }
  return {
    get on() { return Boolean(view); },
    /** What a tap there would reach, without tapping. */
    what: (x, y) => { const i = view ? -1 : hit(x, y); return i < 0 ? null : { kind: 'car', name: i ? `taxi-${i + 1}` : 'taxi' }; },
    /** A tap at −1…1 across and up. True: it opened the picture, or put it away, and is for nothing else. */
    tap(x, y) { if (view) { close(); return true; } const i = hit(x, y); if (i < 0) return false; which = i; open(); return true; },
    /** The same without a tap, for an AI that is let in: open for the taxi she rides (else the first), or away. False: no taxi is there to see. */
    show(on) { if (!on) { close(); return true; } const now = place(); if (!now) return false; if (!view) { which = Math.max(0, now.mine ?? 0); open(); } return true; },
    /** After the frame itself is drawn: the next tiles, and the picture over the frame. */
    draw() {
      if (!view) return; const now = place(); if (!now) return close();
      // She has got out: it lay over her where she stands.
      if (view.riding && !now.riding) return close(); view.riding = Boolean(now.riding);
      for (let i = 0; i < each; i++) { tile(turn); turn = (turn + 1) % TILES.length; }
      const { w, h } = pictureSize(camera.aspect), edge = .012;
      view.shown.scale.set(w, h, 1); view.label?.scale.set(w, h, 1); view.back.scale.set(w + edge, h + edge * camera.aspect, 1);
      picture.drawOver(view.flat, view.lens);
    },
    close,
  };
}
// The names, on one clear texture the size of the nine tiles.
function nameTexture(tiles, W) {
  const H = W / RATIO, k = 2, c = globalThis.document.createElement('canvas'); c.width = W * 3 * k; c.height = H * 3 * k; const g = c.getContext('2d'); g.scale(k, k);
  g.font = `600 ${Math.round(W * .085)}px -apple-system, "PingFang TC", "Noto Sans TC", sans-serif`; g.textBaseline = 'middle';
  for (const t of tiles) { const x = t.tile[0] * W + W * .04, y = t.tile[1] * H + H * .04, w = g.measureText(t.name).width + W * .07, h = W * .125; g.fillStyle = 'rgba(16,42,36,.72)'; g.beginPath(); g.roundRect(x, y, w, h, h / 3); g.fill(); g.fillStyle = '#fff'; g.fillText(t.name, x + W * .035, y + h / 2); }
  const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}
