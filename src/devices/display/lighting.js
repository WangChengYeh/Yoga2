// Studio lighting for the coach: an image-based environment (soft room light that every
// PBR material picks up, so skin and clothes shade as 3D surfaces), three-point lights
// (warm key with the shadow, cool fill, rim light from behind that outlines the body
// against the background) and a soft contact shadow under the feet.
// Low-power devices keep the same lights with a smaller shadow map.
// Matched to the person's render of Luna (2026-12-13: 「做出像這樣的圖」): dark grey studio, light mostly
// from one key above the front, so the sides of the body fall into shadow; little flat fill.
// Colours were measured against that picture (thigh, belly, shorts within ~15 of it).
export const STAGE_LIGHTS = {
  toneMapping: 'NeutralToneMapping',
  exposure: .9,
  environmentIntensity: .3,
  hemisphere: { sky: 0xfdfbf5, ground: 0x8b8578, intensity: .1 },
  key: { color: 0xfff8f2, intensity: 5, position: [-.6, 5, 1.5], shadowMap: 2048, lowShadowMap: 1024 },   // high: her shadow stays near her feet, not a figure across the floor behind (issue 457)
  fill: { color: 0xdbe9ff, intensity: .15, position: [3.0, 1.8, 3.0] },
  rim: { color: 0xfff8ee, intensity: 3.0, position: [1.2, 3.2, -4.0] },
  floorShadow: .22,
};

/** Adds the lights to scene (and returns them); RoomEnvironment is three's addon class. */
export function setupStageLighting(THREE, { renderer, scene, RoomEnvironment = null, lowPower = false, config = STAGE_LIGHTS } = {}) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE[config.toneMapping] ?? THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = config.exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  let environment = null;
  if (RoomEnvironment && THREE.PMREMGenerator) {
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
      pmrem.dispose();
      scene.environment = environment;
      scene.environmentIntensity = config.environmentIntensity;
    } catch { environment = null; }
  }
  const h = config.hemisphere;
  const hemisphere = new THREE.HemisphereLight(h.sky, h.ground, environment ? h.intensity : h.intensity * 3);
  const key = new THREE.DirectionalLight(config.key.color, config.key.intensity);
  key.position.set(...config.key.position); key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 3, bottom: -2.5, near: .5, far: 14 });
  key.shadow.radius = 4; key.shadow.normalBias = .03; key.shadow.bias = -.0004;
  const fill = new THREE.DirectionalLight(config.fill.color, config.fill.intensity); fill.position.set(...config.fill.position);
  const rim = new THREE.DirectionalLight(config.rim.color, config.rim.intensity); rim.position.set(...config.rim.position);
  for (const light of [hemisphere, key, fill, rim]) scene.add(light);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(50, 50), new THREE.ShadowMaterial({ opacity: config.floorShadow, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 /* a place's own ground at the same height is in front: on 第 2 關's stones the two shadows flickered in stripes */ }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -.008; floor.receiveShadow = true; scene.add(floor);
  const lights = { hemisphere, key, fill, rim, floor, environment };
  setShadowQuality(lights, lowPower ? 'low' : 'high', config);
  return lights;
}

/** #1593: the key light's shadow map at 'low' (config.key.lowShadowMap) or 'high' (config.key.shadowMap); the old map is let go so
 *  three makes the new one at its next frame. The one place the size is set: at the start and whenever the load changes. */
export function setShadowQuality(lights, quality, config = STAGE_LIGHTS) {
  const key = lights?.key; if (!key?.shadow) return false;
  const size = quality === 'low' ? config.key.lowShadowMap : config.key.shadowMap;
  if (key.shadow.mapSize.x === size && key.shadow.mapSize.y === size) return false;
  key.shadow.mapSize.set(size, size);
  if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; }
  return true;
}
