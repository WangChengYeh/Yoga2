// 程式碼・是誰做的 (docs/MODULES.md; issue 2080): a player's building is code that comes over the network, so it runs only when we packed it and
// nobody changed it since. scripts/building-pack.mjs signs it with a key that is on the packing Mac alone (scripts/building-key.mjs), not on the
// host; the page holds the public half. The signature stands in the zip as signature.json and covers every other file's name and contents, and
// the manifest's id says which request it is for. What the device kept is checked the same way at every start.
export const SIGNATURE = 'signature.json';
/** The public keys taken (JWK, ECDSA P-256): the one in use, and while keys change, the one before it. */
export const KEYS = [{ kty: 'EC', crv: 'P-256', x: 'nZ29m7qs9fQLcSIuEM-XL3wH_IQAa-vpCAKGu6nZNxg', y: 'NUf_9Gqev4t2ne9E71GogB1vO57aEiX21h4hZ1Jh2SY' }];
export const NOT_SIGNED = '這一棟沒有我們的簽章，或內容被改過。為了安全，沒有載入。';
const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
const refuse = why => { throw Object.assign(new Error(`${NOT_SIGNED}（${why}）`), { code: 'NOT_SIGNED' }); };
/** What is signed: every file but the signature, by name, each with its SHA-256. files: Map(name → bytes). */
export async function signedText(files, subtle = globalThis.crypto?.subtle) {
  const names = [...files.keys()].filter(n => n !== SIGNATURE).sort(), lines = [];
  for (const name of names) lines.push(`${JSON.stringify(name)} ${hex(await subtle.digest('SHA-256', files.get(name)))}`);
  return new TextEncoder().encode(`yoga2 building 1\n${lines.join('\n')}\n`);
}
/** files: a building's zip as read (bundle.js readZip); id: the request it was asked by. Throws (code NOT_SIGNED) unless one of our keys signed just this, for that request. */
export async function checkSigned(files, id, { keys = KEYS, subtle = globalThis.crypto?.subtle } = {}) {
  if (!subtle) refuse('這個連線不能檢查簽章');
  let signature, manifest; const read = name => JSON.parse(new TextDecoder().decode(files.get(name)));
  if (!files.has(SIGNATURE)) refuse('沒有簽章');
  try { signature = Uint8Array.from(atob(read(SIGNATURE).signature), c => c.charCodeAt(0)); manifest = read('manifest.json'); } catch { refuse('讀不懂'); }
  if (manifest?.id !== `own-${String(id).slice(0, 8)}`) refuse('是另一棟的');
  const text = await signedText(files, subtle), how = { name: 'ECDSA', hash: 'SHA-256' };
  for (const jwk of keys) {
    const key = await subtle.importKey('jwk', { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    if (await subtle.verify(how, key, signature, text)) return;
  }
  refuse('簽章不對');
}
