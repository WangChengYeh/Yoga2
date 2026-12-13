// The coach's top seen from behind, measured on the GLB: points spread over the body's triangles on the back's
// sides (120–160° round from her front, 12–19 cm out from the middle, 0.8–5 cm under the armpit), and the
// share of them painted in the top's colour. The top is a racerback: there the back is skin. Issue 488
// (「衣服很奇怪」: square flaps of the top stood out beside the straps).
// backFlaps(glb bytes, decode): decode(jpeg bytes) -> {width, height, data: RGBA}. Plain: also run in the page.
export function backFlaps(glb, decode) {
  const b = new Uint8Array(glb.buffer || glb, glb.byteOffset || 0, glb.byteLength), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const n = dv.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(b.subarray(20, 20 + n))), bin = b.subarray(28 + n);
  const view = i => { const v = j.bufferViews[i]; return bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength); };
  const acc = (i, k) => { const a = j.accessors[i], v = view(a.bufferView), o = a.byteOffset || 0;
    const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType];
    return new T(v.slice(o, o + a.count * k * T.BYTES_PER_ELEMENT).buffer); };
  const body = j.materials.findIndex(m => m.name === 'Body');
  const p = j.meshes[0].primitives.find(q => q.material === body);
  const P = acc(p.attributes.POSITION, 3), UV = acc(p.attributes.TEXCOORD_0, 2), I = acc(p.indices, 1);
  const img = j.images[j.textures[j.materials[body].pbrMetallicRoughness.baseColorTexture.index].source];
  return Promise.resolve(decode(view(img.bufferView))).then(tex => {
    const at = (k, c) => P[3 * k + c]; let cz = [], armpit = Infinity;
    for (let k = 0; k < P.length / 3; k++) {
      if (Math.abs(at(k, 1) - 1.15) < .02 && Math.abs(at(k, 0)) < .05) cz.push(at(k, 2));
      const x = Math.abs(at(k, 0)); if (x > .19 && x < .23 && at(k, 1) > 1.1) armpit = Math.min(armpit, at(k, 1));
    }
    cz.sort((a, c) => a - c); cz = cz[cz.length >> 1];
    const W = [[.6, .2, .2], [.2, .6, .2], [.2, .2, .6], [1 / 3, 1 / 3, 1 / 3]]; let all = 0, top = 0;
    for (let t = 0; t < I.length; t += 3) for (const w of W) {
      const q = [0, 1, 2].map(c => w[0] * at(I[t], c) + w[1] * at(I[t + 1], c) + w[2] * at(I[t + 2], c));
      const ang = Math.atan2(Math.abs(q[0]), q[2] - cz) * 180 / Math.PI, x = Math.abs(q[0]);
      if (!(ang > 120 && ang < 160 && x > .12 && x < .19 && q[1] > armpit - .05 && q[1] < armpit - .008)) continue;
      const u = w[0] * UV[2 * I[t]] + w[1] * UV[2 * I[t + 1]] + w[2] * UV[2 * I[t + 2]];
      const v = w[0] * UV[2 * I[t] + 1] + w[1] * UV[2 * I[t + 1] + 1] + w[2] * UV[2 * I[t + 2] + 1];
      const px = Math.min(tex.width - 1, Math.max(0, Math.floor(u * tex.width))), py = Math.min(tex.height - 1, Math.max(0, Math.floor(v * tex.height)));
      const o = 4 * (py * tex.width + px); all++;
      if (Math.hypot(tex.data[o] - 162, tex.data[o + 1] - 101, tex.data[o + 2] - 107) < 40) top++;
    }
    return { points: all, topShare: +(top / Math.max(all, 1)).toFixed(3) };
  });
}
