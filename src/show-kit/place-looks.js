// The richer looks of place() (interface 1.9, issue 1235: 「不夠真實、太陽春了…要跟排球一樣的品質」): what made the beach
// volleyball look real, for every building, still drawn by code only — a sky that has clouds and turns to evening, water
// that moves and shines with foam at its edges, floors and walls with a grain (tiles, planks, sand, grass, stripes), spray
// and dust that fly and fall, rounded boxes, and tubes and open channels along a path (a slide, a rail, a trunk).
// place.js puts them on the kit; each one that moves is ticked by done()'s update.
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { NOISE as POINTS } from './noise.js?v=0.21.32';

const NOISE = `${POINTS} float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p*=2.03;a*=.5;}return s;}`;
const hex = c => `vec3(${[16, 8, 0].map(s => (((c >> s) & 255) / 255).toFixed(3)).join(',')})`;

export function looks({ THREE, group, low, put, ticks }) {
  const U = { t: { value: 0 }, eve: { value: 0 } };
  ticks.push(t => { U.t.value = t; });
  let skyMesh = null;
  // No page (the checks run in node): no grain, the colour alone.
  const canvas = (w, h, draw) => { if (typeof document === 'undefined') return null; const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8; return map; };
  const css = c => `#${new THREE.Color(c).getHexString()}`, shade = (c, k) => css(new THREE.Color(c).multiplyScalar(k));
  const rand = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(7);
  const GRAIN = {
    // A square of tiles with grout; the second colour is the grout.
    tiles: (g, w, h, a, b = 0xf4f1ea) => { g.fillStyle = css(b); g.fillRect(0, 0, w, h); const n = 4, s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = shade(a, .93 + rand() * .12); g.fillRect(i * s + 3, j * s + 3, s - 6, s - 6); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(i * s + 3, j * s + 3, s - 6, 5); } },
    planks: (g, w, h, a) => { const n = 6, s = h / n; for (let j = 0; j < n; j++) { g.fillStyle = shade(a, .85 + rand() * .25); g.fillRect(0, j * s, w, s); for (let k = 0; k < 14; k++) { g.strokeStyle = `rgba(60,30,10,${.05 + rand() * .08})`; g.lineWidth = 1 + rand() * 2; const y = j * s + rand() * s; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * .3, y + rand() * 6 - 3, w * .6, y + rand() * 6 - 3, w, y + rand() * 4 - 2); g.stroke(); } g.fillStyle = 'rgba(40,20,5,.45)'; g.fillRect(0, j * s, w, 3); const cut = rand() * w; g.fillRect(cut, j * s, 3, s); } },
    sand: (g, w, h, a) => { g.fillStyle = css(a); g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${rand() < .5 ? '255,255,255' : '90,60,20'},${rand() * .18})`; g.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1 + rand() * 2); } },
    grass: (g, w, h, a) => { g.fillStyle = css(a); g.fillRect(0, 0, w, h); for (let i = 0; i < 5000; i++) { g.strokeStyle = shade(a, .7 + rand() * .6); g.lineWidth = 1.5; const x = rand() * w, y = rand() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rand() * 4 - 2, y - 4 - rand() * 8); g.stroke(); } },
    // Stripes across, the second colour between.
    stripes: (g, w, h, a, b = 0xffffff) => { const n = 8, s = w / n; for (let i = 0; i < n; i++) { g.fillStyle = css(i % 2 ? b : a); g.fillRect(i * s, 0, s, h); } },
    checker: (g, w, h, a, b = 0xffffff) => { const n = 8, s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = css((i + j) % 2 ? b : a); g.fillRect(i * s, j * s, s, s); } },
  };
  const made = new Map();
  return {
    /**
     * A sky all round: blue above, light at the horizon, clouds that drift; evening (0…1, or set later with evening(k)) turns
     * it orange and pink like the beach's end. → { mesh, evening(k) }. Use done({ sky }) for the colour behind as well.
     */
    sky({ top = 0x2f74c8, horizon = 0xbfe2f2, clouds = 1, evening = 0 } = {}) {
      const material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
        vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform float t, eve; varying vec3 d; ${NOISE} void main(){ vec3 v = normalize(d); float y = max(v.y, 0.);
          vec3 day = mix(${hex(new THREE.Color(horizon).getHex())}, ${hex(new THREE.Color(top).getHex())}, pow(y, .55)), late = mix(vec3(1., .55, .25), mix(vec3(.66, .3, .42), vec3(.16, .14, .38), pow(y, .6)), pow(y, .35));
          vec3 c = mix(day, late, eve); vec2 p = v.xz / max(v.y, .06) * 1.4 + vec2(t * .015, t * .006); float k = smoothstep(.5, .85, fbm(p)) * smoothstep(.02, .25, v.y) * ${clouds.toFixed(2)};
          c = mix(c, mix(vec3(1.), vec3(1., .78, .62), eve), k * .85); c = mix(c, ${hex(new THREE.Color(horizon).getHex())}, (1. - eve) * pow(1. - y, 8.) * .5); gl_FragColor = vec4(c, 1.); }` });
      skyMesh = new THREE.Mesh(new THREE.SphereGeometry(160, 32, 16), material); skyMesh.renderOrder = -1; skyMesh.frustumCulled = false; group.add(skyMesh);
      U.eve.value = evening; return { mesh: skyMesh, evening: k => { U.eve.value = Math.max(0, Math.min(1, k)); } };
    },
    /**
     * Water: a flat [w, d] at [x, y, z] that ripples, mirrors the sky at a slant, glints in the sun and has foam along its
     * edges (foam: 0 for none). deep: its colour far down; color: near the top. → the mesh.
     */
    water([w, d], [x, y, z], { color = 0x3fc4e8, deep = 0x0b6fa8, foam = 1, speed = 1 } = {}) {
      const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, size: { value: new THREE.Vector2(w, d) } },
        vertexShader: 'varying vec2 u; varying vec3 p; void main(){ u = uv; vec4 w = modelMatrix * vec4(position, 1.); p = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform float t, eve; uniform vec2 size; varying vec2 u; varying vec3 p; ${NOISE} void main(){ float s = t * ${speed.toFixed(2)};
          vec2 q = p.xz; float a = fbm(q * .9 + vec2(s * .35, s * .22)), b = fbm(q * 1.7 - vec2(s * .28, -s * .31)); vec3 nrm = normalize(vec3(a - .5, 2.2, b - .5));
          vec3 eye = normalize(cameraPosition - p); float fres = pow(1. - max(dot(eye, nrm), 0.), 3.);
          vec3 c = mix(${hex(new THREE.Color(deep).getHex())}, ${hex(new THREE.Color(color).getHex())}, .55 + .45 * a); c = mix(c, mix(vec3(.75, .9, 1.), vec3(1., .7, .5), eve), fres * .6);
          float lines = smoothstep(.62, .7, fbm(q * 2.6 + vec2(s * .5, s * .2))) * .35; c += lines * vec3(.8, .95, 1.);
          vec3 sunDir = normalize(vec3(.4, .8, .45)); float glint = pow(max(dot(reflect(-sunDir, nrm), eye), 0.), 90.) * 1.6; c += glint;
          vec2 edge = min(u, 1. - u) * size; float e = min(edge.x, edge.y), f = ${foam.toFixed(2)} * (1. - smoothstep(.05, .45 + .15 * n(q * 3. + s), e)) * (.6 + .4 * n(q * 6. - s));
          c = mix(c, vec3(1.), f); gl_FragColor = vec4(c, .9 + .1 * f); }` });
      return put(new THREE.PlaneGeometry(w, d, 1, 1).rotateX(-Math.PI / 2), material, [x, y, z], { shadow: false });
    },
    /**
     * A material with a grain drawn by code: kind tiles | planks | sand | grass | stripes | checker; color and, for tiles
     * (grout), stripes and checker, a second colour; repeat: how many times across the shape. Give it to box(), floor()…
     * in place of a colour.
     */
    texture(kind, color, { second, repeat = [1, 1], roughness = .8, ...look } = {}) {
      if (typeof kind === 'function') {
        const map = canvas(low ? 256 : 512, low ? 256 : 512, (g, w, h) => kind(g, w, h, color, second)); map?.repeat.set(...repeat);
        const extra = look.emissive && map && !look.emissiveMap ? { emissiveMap: map } : {};
        return new THREE.MeshStandardMaterial(map ? { map, roughness, ...look, ...extra } : { color, roughness, ...look });
      }
      const key = JSON.stringify([kind, color, second, repeat, roughness, look]); if (made.has(key)) return made.get(key);
      const map = canvas(low ? 256 : 512, low ? 256 : 512, (g, w, h) => (GRAIN[kind] || GRAIN.sand)(g, w, h, color, second)); map?.repeat.set(...repeat);
      const material = new THREE.MeshStandardMaterial(map ? { map, roughness, ...look } : { color, roughness, ...look }); made.set(key, material); return material;
    },
    /**
     * Drops or dust that fly and fall: burst([x, y, z], { count, speed, up, spread, at }) throws some (at: the second they are
     * thrown, now if not given); each lives about a second.
     * color: white for water, sand for dust. → { burst, points }.
     */
    spray({ color = 0xffffff, size = .09, most = low ? 300 : 900, gravity = 9 } = {}) {
      // Each drop flies from where and when it was thrown, worked out from the time: right also when the show jumps to a
      // second (a picture, a pause, the scrub) and when it goes back.
      const pos = new Float32Array(most * 3), from = new Float32Array(most * 3), vel = new Float32Array(most * 3), born = new Float32Array(most).fill(-1e9), life = new Float32Array(most), geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pos.fill(-999);
      const round = canvas(64, 64, (g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); r.addColorStop(0, '#fff'); r.addColorStop(.6, '#fff'); r.addColorStop(1, '#000'); g.fillStyle = r; g.fillRect(0, 0, w, w); }); // round drops, soft at the edge
      const points = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, transparent: true, opacity: .9, depthWrite: false, ...(round ? { alphaMap: round } : {}) })); points.frustumCulled = false; group.add(points);
      let next = 0, now = 0;
      ticks.push(t => {
        now = t;
        for (let i = 0; i < most; i++) { const a = t - born[i]; if (a < 0 || a > life[i]) { pos[i * 3 + 1] = -999; continue; } for (let k = 0; k < 3; k++) pos[i * 3 + k] = from[i * 3 + k] + vel[i * 3 + k] * a; pos[i * 3 + 1] -= gravity * a * a / 2; }
        geo.attributes.position.needsUpdate = true;
      });
      return { points, burst([x, y, z], { count = 40, speed = 2.5, up = 3, spread = Math.PI, lifeTime = 1.1, at = now } = {}) {
        for (let n = 0; n < count; n++) { const i = next; next = (next + 1) % most; const a = rand() * 2 * spread, r = speed * (.3 + rand() * .7);
          from.set([x, y, z], i * 3); vel.set([Math.cos(a) * r, up * (.5 + rand() * .7), Math.sin(a) * r], i * 3); born[i] = at; life[i] = lifeTime * (.6 + rand() * .6); }
      } };
    },
    /** A box with rounded edges (radius r): boats, seats, cushions, bodies of cars. */
    rounded: (color, [w, h, d], r, where, options) => put(new RoundedBoxGeometry(w, h, d, low ? 2 : 4, Math.min(r, w / 2, h / 2, d / 2)), color, where, options),
    /**
     * A tube along a path of points [[x, y, z]…] (smoothed): a rail, a pipe, a bent trunk. open: true makes it an open
     * channel, its lower half only, as a water slide. → the mesh.
     */
    tube(color, path, r, { open = false, ...options } = {}) {
      const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p))), steps = Math.max(24, Math.round(curve.getLength() * (low ? 6 : 12)));
      if (!open) return put(new THREE.TubeGeometry(curve, steps, r, low ? 10 : 18, false), color, [0, 0, 0], options);
      const around = low ? 10 : 18, frames = curve.computeFrenetFrames(steps, false), vertices = [], index = [];
      for (let i = 0; i <= steps; i++) { const c = curve.getPointAt(i / steps), side = frames.binormals[i].clone(), down = frames.normals[i].clone();
        // Lay the channel the right way up: its bottom towards the ground.
        const up = new THREE.Vector3(0, 1, 0), ahead = frames.tangents[i]; side.copy(new THREE.Vector3().crossVectors(ahead, up).normalize()); down.copy(new THREE.Vector3().crossVectors(side, ahead).normalize().negate());
        for (let j = 0; j <= around; j++) { const a = Math.PI * j / around; vertices.push(...c.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(down, Math.sin(a) * r).toArray()); } }
      for (let i = 0; i < steps; i++) for (let j = 0; j < around; j++) { const a = i * (around + 1) + j, b = a + around + 1; index.push(a, b, a + 1, b, b + 1, a + 1); }
      const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)); geometry.setIndex(index); geometry.computeVertexNormals();
      return put(geometry, color?.isMaterial ? color : new THREE.MeshStandardMaterial({ color, roughness: .35, side: THREE.DoubleSide }), [0, 0, 0], options);
    },
  };
}
