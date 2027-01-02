// A material's picture in a GLB changed for another, its bytes alone: nothing is drawn or read back. For 「造型編輯」 (flow/look-editor.js): Luna's 01, 05 and her
// sports clothes are pictures put on her on the stage (outfit.js), not in her file; the editor shows her in the one she has on.
import { glbBytes } from './coach-store.js?v=0.21.34';
const JSON_PART = 0x4e4f534a, four = n => Math.ceil(n / 4) * 4;

/** glb: its bytes; material: its name; picture: a JPEG's or PNG's bytes. → a new GLB. The picture comes at the end of the file; the old one's bytes stay where they
 *  are, so no other part moves. */
export async function withPicture(glb, material, picture) {
  const bytes = await glbBytes(glb), view = new DataView(bytes), image = new Uint8Array(await glbBytes(picture)), length = view.getUint32(12, true);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(16, true) !== JSON_PART) throw new Error('Not a GLB');
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, length))), bin = new Uint8Array(bytes, 28 + length, view.getUint32(20 + length, true));
  const map = doc.materials?.find(m => m.name === material)?.pbrMetallicRoughness?.baseColorTexture, at = doc.textures?.[map?.index]?.source;
  if (at == null) throw new Error(`No picture on ${material}`);
  const start = four(bin.length), size = start + four(image.length);
  doc.images[at] = { ...doc.images[at], mimeType: image[0] === 0x89 ? 'image/png' : 'image/jpeg', bufferView: doc.bufferViews.push({ buffer: 0, byteOffset: start, byteLength: image.length }) - 1 }; doc.buffers[0].byteLength = size;
  const text = new TextEncoder().encode(JSON.stringify(doc)), words = four(text.length), out = new Uint8Array(28 + words + size), head = new DataView(out.buffer);
  [0x46546c67, 2, out.length, words, JSON_PART].forEach((n, i) => head.setUint32(i * 4, n, true)); out.fill(32, 20, 20 + words); out.set(text, 20);
  head.setUint32(20 + words, size, true); head.setUint32(24 + words, 0x004e4942, true); out.set(bin, 28 + words); out.set(image, 28 + words + start); return out.buffer;
}
