// How large a picture the 3D gets (issue 585 「崩潰」). The coach's two pictures are 4096 × 4096: 175 MB on
// the graphics card with their smaller copies, on an iPhone whose 3D is drawn 529 × 1045. With the AI on the
// same card the system took the 3D away on the way into a level, three times in half a minute, and twice
// the whole page with it. A picture is never shown larger than the 3D is drawn, so its longest side is cut
// to the next power of two above one and a quarter times the drawing's longest side:
//   a phone → 2048 at most (44 MB for the two), a large screen (1640 and up) → 4096 (unchanged).
// Issue 2428: a large Android phone, or one whose person chose a smaller display size, is drawn over 1640 and got 4096: 175 MB.
// So a phone is known by its name, and a device that says it has 4 GB or less is held to the same (texturesMax).
// (The person, 2026-12-12: 「圖像不能錯」 is about wrong pictures; pictures in the phone's size are fine.)
export const TEXTURE_LIMITS = Object.freeze({ min: 1024, max: 4096, perPixel: 1.25 });
const PHONE_MAX = 2048, LITTLE_MEMORY_GB = 4;
/** The most for this device: a phone (its browser's name says so; a tablet's does not say Mobile) or little memory → 2048. */
export const texturesMax = (nav = globalThis.navigator) => (/iPhone|iPod|Android.*Mobile/.test(nav?.userAgent || '') || nav?.deviceMemory <= LITTLE_MEMORY_GB ? PHONE_MAX : TEXTURE_LIMITS.max);
export function textureLimit(drawnLongestSide, { min = TEXTURE_LIMITS.min, max = TEXTURE_LIMITS.max, perPixel = TEXTURE_LIMITS.perPixel } = {}) {
  if (!(drawnLongestSide > 0)) return max;
  return Math.min(max, Math.max(min, 2 ** Math.ceil(Math.log2(drawnLongestSide * perPixel))));
}
/** The size a picture of w × h is cut to: its shape kept, the longest side at most `limit`. Null: as it is. */
export function fittedSize(w, h, limit) {
  const longest = Math.max(w, h);
  if (!(longest > limit)) return null;
  const k = limit / longest;
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}
/** Bytes a picture takes on the graphics card: four per point, a third more for its smaller copies. */
export const textureBytes = (w, h) => Math.round(w * h * 4 * 4 / 3);

const SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap'];
/**
 * Cuts every picture of the model that is over the limit, before it is first drawn (so the large one never
 * reaches the graphics card). Returns what it did, for the log. makeCanvas(w, h) → a canvas (tests give their own).
 */
export function fitModelTextures(model, limit, { makeCanvas = (w, h) => { const c = globalThis.document.createElement('canvas'); c.width = w; c.height = h; return c; } } = {}) {
  const done = new Set(), report = { limit, cut: 0, bytesBefore: 0, bytesAfter: 0 };
  model.traverse(o => { for (const m of [o.material].flat()) if (m) for (const slot of SLOTS) {
    const texture = m[slot], image = texture?.image;
    if (!image || done.has(texture)) continue;
    done.add(texture);
    const w = image.width, h = image.height; if (!(w > 0 && h > 0)) continue;
    report.bytesBefore += textureBytes(w, h);
    const size = fittedSize(w, h, limit);
    if (!size) { report.bytesAfter += textureBytes(w, h); continue; }
    const canvas = makeCanvas(size.width, size.height), g = canvas.getContext('2d');
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(image, 0, 0, size.width, size.height);
    image.close?.(); // an ImageBitmap: its 64 MB go back at once
    texture.image = canvas; texture.needsUpdate = true;
    report.cut += 1; report.bytesAfter += textureBytes(size.width, size.height);
  } });
  return report;
}

const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap', 'lightMap', 'bumpMap'];
/** What the pictures of everything under `root` take on the graphics card (each picture once, with its smaller copies). */
export function groupTextureBytes(root) {
  const seen = new Set(); let bytes = 0;
  root?.traverse?.(o => {
    for (const m of [o.material].flat()) if (m) for (const k of MAPS) {
      const t = m[k], image = t?.image;
      if (!t?.isTexture || seen.has(t) || !image?.width || !image?.height) continue;
      seen.add(t); bytes += textureBytes(image.width, image.height);
    }
  });
  return bytes;
}
