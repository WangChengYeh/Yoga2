// The key that signs the players' buildings (issue 2080; src/devices/code/signed.js).
//   node scripts/building-key.mjs            makes it if there is none, and prints its public half, for KEYS in signed.js
// The private half stays in ~/.yoga2/building-sign.pem on this Mac, readable by this account alone: never in the repository, on the host or the
// Drive, never printed. Lost: make a new one, put its public half in KEYS, and sign the buildings again (building-pack.mjs --sign-all).
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const keyFile = () => process.env.YOGA2_BUILDING_KEY || join(homedir(), '.yoga2', 'building-sign.pem');
export function makeKey(file = keyFile()) {
  if (existsSync(file)) return false;
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  writeFileSync(file, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' }); chmodSync(file, 0o600); return true;
}
function privateKey(file) {
  if (!existsSync(file)) throw new Error('No signing key on this Mac: node scripts/building-key.mjs makes one.');
  if (statSync(file).mode & 0o077) throw new Error(`${file} can be read by others: chmod 600 it.`);
  return createPrivateKey(readFileSync(file));
}
export const publicJwk = (file = keyFile()) => { const { kty, crv, x, y } = createPublicKey(privateKey(file)).export({ format: 'jwk' }); return { kty, crv, x, y }; };
/** The signature of these bytes, base64, as the browser's WebCrypto takes it. */
export const signBytes = (bytes, file = keyFile()) => sign('sha256', bytes, { key: privateKey(file), dsaEncoding: 'ieee-p1363' }).toString('base64');

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(makeKey() ? 'A new key was made.' : 'The key was there already.'); console.log(JSON.stringify(publicJwk()));
}
