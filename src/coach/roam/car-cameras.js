// A tap on the town's taxi (issue 824: 「仿特斯拉八個自動駕駛所需要的鏡頭位置，做出八個鏡頭的畫面，整合成一個畫面在螢幕的正中央」):
// what its eight self-driving cameras see while it drives, live, in one picture in the middle of the screen; the next tap,
// or going anywhere else, and it is gone. The places are those of a Tesla (Autopilot hardware 3): three behind the
// windscreen (narrow, main, wide), one in each door pillar looking ahead to the side, one in each front wing looking back,
// one over the number plate. Nine tiles, as they lie round the car; in the middle one the taxi itself, from above.
// It is cheap: each frame draws `each` small tiles in turn, not all nine, and the shadows are those of the frame itself.
import * as THREE from 'three';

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
const ABOVE = Object.freeze({ id: 'car', name: '計程車', tile: [1, 1] });
export const TILES = Object.freeze([...CAMERAS, ABOVE]);
const RATIO = 4 / 3, GAP = .012, MARGIN = 8, REACH = 40; // a tile's shape; the line between tiles; round the car and at least, in pixels

/** One of the eight, placed for a car at { x, z, heading }. */
export function placeCamera(lens, c, car) {
  const sin = Math.sin(car.heading), cos = Math.cos(car.heading), [left, up, ahead] = c.at, look = car.heading + c.yaw * Math.PI / 180, down = c.down * Math.PI / 180;
  lens.position.set(car.x + left * cos + ahead * sin, up, car.z - left * sin + ahead * cos);
  lens.up.set(0, 1, 0); lens.fov = 2 * Math.atan(Math.tan(c.wide * Math.PI / 360) / RATIO) * 180 / Math.PI; lens.aspect = RATIO; lens.updateProjectionMatrix();
  lens.lookAt(lens.position.x + Math.sin(look) * Math.cos(down), up - Math.sin(down), lens.position.z + Math.cos(look) * Math.cos(down)); lens.updateMatrixWorld(true);
  return lens;
}
/** The picture's size, as parts of the screen (1 × 1): as large as fits between the two bars, its tiles never stretched. */
export function pictureSize(aspect) { const w = Math.min(.94, .62 * RATIO / aspect); return { w, h: w * aspect / RATIO }; }

/** place() → { car: the car's Group, state: { x, z, heading }, blockers: [Object3D] } while the open town is shown, else null.
 *  picture: devices/display/picture.js. names(tiles, size): a texture with the tiles' names; none in a test. */
export function createCarCameras({ camera, scene, picture, place, height = () => globalThis.innerHeight || 800, small = false, each = 2, names = nameTexture, onRuntime = () => {} }) {
  let view = null, turn = 0; // view: { target, quads, flat, tiles }: only while it is on
  const eye = new THREE.PerspectiveCamera(50, RATIO, .05, 120), ray = new THREE.Raycaster(), p = new THREE.Vector3(), v = new THREE.Vector3(), size = new THREE.Vector2();
  const W = small ? 224 : 320, H = W / RATIO;
  // On the car's outline on the screen, or within a finger of it; not through a house.
  function hit(x, y) {
    const now = place(); if (!now) return false;
    const high = height(), wide = high * camera.aspect, sin = Math.sin(now.state.heading), cos = Math.cos(now.state.heading), box = new THREE.Box2();
    for (let i = 0; i < 8; i++) {
      const a = i & 1 ? .7 : -.7, b = i & 4 ? 1.3 : -1.3; v.set(now.state.x + a * cos + b * sin, i & 2 ? 1.4 : 0, now.state.z - a * sin + b * cos).project(camera);
      if (v.z > 1 || v.z < -1) return false; box.expandByPoint({ x: v.x * wide / 2, y: v.y * high / 2 });
    }
    if (box.expandByScalar(MARGIN).getSize(size).x < REACH) box.expandByScalar(REACH / 2);
    if (!box.containsPoint({ x: x * wide / 2, y: y * high / 2 })) return false;
    p.set(now.state.x, 1, now.state.z); const far = p.distanceTo(camera.position);
    ray.set(camera.position, v.copy(p).sub(camera.position).normalize()); ray.near = .02; ray.far = far - 1.6;
    return !ray.intersectObjects(now.blockers, true).some(h => { for (let o = h.object; o; o = o.parent) if (!o.visible || o === now.car) return false; return true; });
  }
  function open() {
    const target = new THREE.WebGLRenderTarget(W * 3, H * 3, { colorSpace: THREE.SRGBColorSpace }); target.scissorTest = true;
    const flat = new THREE.Scene(), quad = new THREE.PlaneGeometry(1, 1), text = names(TILES, W);
    const mesh = (map, z, extra) => { const m = new THREE.Mesh(quad, new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false, ...(map ? { map } : {}), ...extra })); m.renderOrder = z; flat.add(m); return m; };
    const back = mesh(null, 0, { color: 0x16352e, toneMapped: false }), shown = mesh(target.texture, 1), label = text && mesh(text, 2, { transparent: true, toneMapped: false });
    view = { target, flat, quad, text, back, shown, label, lens: new THREE.OrthographicCamera(-.5, .5, .5, -.5, 0, 2) }; view.lens.position.z = 1; turn = 0;
    for (let i = 0; i < TILES.length; i++) tile(i); // all of them at once, so no tile is empty
    onRuntime('car-cameras', { phase: 'open' });
  }
  function close() {
    if (!view) return; const { target, flat, quad, text } = view; view = null;
    for (const m of flat.children) m.material.dispose(); quad.dispose(); text?.dispose(); target.dispose(); onRuntime('car-cameras', { phase: 'closed' });
  }
  function tile(i) {
    const now = place(), c = TILES[i]; if (!now) return; const { x, z, heading } = now.state, shown = now.car.visible;
    if (c === ABOVE) { eye.fov = 40; eye.aspect = RATIO; eye.updateProjectionMatrix(); eye.position.set(x, 9, z); eye.up.set(Math.sin(heading), 0, Math.cos(heading)); eye.lookAt(x, 0, z); eye.updateMatrixWorld(true); }
    else { placeCamera(eye, c, now.state); now.car.visible = false; } // its own roof and glass are not in its pictures
    const gap = Math.round(W * GAP); view.target.scissor.set(c.tile[0] * W + gap, (2 - c.tile[1]) * H + gap, W - 2 * gap, H - 2 * gap); view.target.viewport.set(c.tile[0] * W, (2 - c.tile[1]) * H, W, H);
    try { picture.drawInto(view.target, scene, eye, { shadows: false }); } finally { now.car.visible = shown; }
  }
  return {
    get on() { return Boolean(view); },
    /** What a tap there would reach, without tapping. */
    what: (x, y) => (!view && hit(x, y) ? { kind: 'car', name: 'taxi' } : null),
    /** A tap at −1…1 across and up. True: it opened the picture, or put it away, and is for nothing else. */
    tap(x, y) { if (view) { close(); return true; } if (!hit(x, y)) return false; open(); return true; },
    /** After the frame itself is drawn: the next tiles, and the picture over the frame. */
    draw() {
      if (!view) return; if (!place()) return close();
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
