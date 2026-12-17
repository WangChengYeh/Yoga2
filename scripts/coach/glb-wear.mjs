// A coach's GLB with clothes in it (客製化, src/outfits/README.md): the garments (their cloth pictures and lengths, src/coach/model/wear.js) are written
// into the file's own notes, scenes[0].extras.yoga2Wear; the app puts them on when it loads the file (src/coach/model/clothes.js). The body, the bones and
// the pictures of the coach are not touched, so the file is as good a GLB as it was; another program shows the coach as she came.
const JSON_CHUNK = 0x4e4f534a, MAGIC = 0x46546c67;
/** glb: a Buffer; wear: { coach, top?: { …lengths, picture: base64 webp }, bottom?: {…} } → a Buffer. */
export function withWear(glb, wear) {
  if (glb.readUInt32LE(0) !== MAGIC || glb.readUInt32LE(16) !== JSON_CHUNK) throw new Error('not a GLB');
  const long = glb.readUInt32LE(12), json = JSON.parse(glb.subarray(20, 20 + long).toString('utf8')), rest = glb.subarray(20 + long), scene = json.scenes?.[json.scene || 0]; if (!scene) throw new Error('a GLB without a scene');
  scene.extras = { ...scene.extras, yoga2Wear: wear };
  let text = Buffer.from(JSON.stringify(json), 'utf8'); if (text.length % 4) text = Buffer.concat([text, Buffer.alloc(4 - text.length % 4, 0x20)]);
  const head = Buffer.alloc(20); head.writeUInt32LE(MAGIC, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + text.length + rest.length, 8); head.writeUInt32LE(text.length, 12); head.writeUInt32LE(JSON_CHUNK, 16);
  return Buffer.concat([head, text, rest]);
}
/** What withWear wrote, or null. */
export function wearOf(glb) { const long = glb.readUInt32LE(12), json = JSON.parse(glb.subarray(20, 20 + long).toString('utf8')); return json.scenes?.[json.scene || 0]?.extras?.yoga2Wear || null; }
