// issue 2477, the same Wi-Fi over HTTPS (docs/REMOTE.md): the certificates the phone makes itself (ios/Yoga2/PhoneCertificate.swift), built and run as they are on a
// Mac, and a real TLS connection with them. The server that uses them runs in the simulator (SelfTest.swift).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createPrivateKey, X509Certificate } from 'node:crypto';
import { createServer, request } from 'node:https';
import { get } from 'node:http';
import { join } from 'node:path';
import { tempDir } from './helpers/temp-dir.js';
import { introduction } from '../src/devices/platform/remote-switch.js';

const root = new URL('../', import.meta.url), file = p => new URL(p, root).pathname, read = p => readFileSync(new URL(p, root), 'utf8');
const swift = process.platform === 'darwin' && spawnSync('xcrun', ['--find', 'swiftc']).status === 0;
const ask = options => new Promise(done => request({ host: '127.0.0.1', path: '/', agent: false, ...options }, r => { r.resume(); r.on('end', () => done(r.statusCode)); }).on('error', e => done(e.code)).end());

test('issue 2477: the phone\'s own certificate: a computer that trusts it gets in, for this address only; one that does not, or http, does not', { skip: !swift && 'no swiftc here' }, async t => {
  const dir = tempDir('phone-certificate-'), made = join(dir, 't'), { copyFileSync } = await import('node:fs'); copyFileSync(file('tests/helpers/phone-certificate.swift'), join(dir, 'main.swift'));
  const built = spawnSync('xcrun', ['swiftc', '-Onone', join(dir, 'main.swift'), file('ios/Yoga2/PhoneCertificate.swift'), '-o', made], { encoding: 'utf8' }); assert.equal(built.status, 0, built.stderr);
  const make = at => { const a = JSON.parse(spawnSync(made, [at], { encoding: 'utf8' }).stdout), p = Buffer.from(a.point, 'base64'), b = x => x.toString('base64url'); return { ...a, key: createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: b(p.subarray(1, 33)), y: b(p.subarray(33)), d: b(Buffer.from(a.d, 'base64')) } }).export({ type: 'pkcs8', format: 'pem' }) }; };
  const serve = async m => { const s = createServer({ key: m.key, cert: m.cert + m.ca }, (q, r) => r.end('ok')).listen(0, '127.0.0.1'); await new Promise(r => s.on('listening', r)); t.after(() => s.close()); return s.address().port; };
  const mine = make('127.0.0.1'), other = make('127.0.0.1'), elsewhere = make('192.168.1.5'), port = await serve(mine);
  assert.equal(await ask({ port, ca: mine.ca }), 200); assert.notEqual(await ask({ port }), 200, 'not trusted'); assert.notEqual(await ask({ port, ca: other.ca }), 200, 'another phone\'s, of the same name');
  assert.equal(await ask({ port: await serve(elsewhere), ca: elsewhere.ca }), 'ERR_TLS_CERT_ALTNAME_INVALID', 'made for another address');
  assert.notEqual(await new Promise(done => get({ host: '127.0.0.1', port, agent: false }, r => done(r.statusCode)).on('error', e => done(e.code))), 200, 'http');
  const above = new X509Certificate(mine.ca), its = new X509Certificate(mine.cert), year = 365 * 86400e3; assert.equal(above.ca, true); assert.equal(its.ca, false); assert.equal(its.subjectAltName, 'IP Address:127.0.0.1'); assert.ok(its.checkIssued(above));
  assert.ok(Date.parse(above.validTo) - Date.now() > 9 * year); assert.ok(Date.parse(its.validTo) - Date.now() < 1.1 * year); assert.equal(Buffer.from(above.raw).includes(Buffer.from([0x55, 0x1D, 0x1E, 1, 1, 0xFF, 4, 8, 0x30, 6, 0xA1, 4, 0x30, 2, 0x82, 0])), true, 'it can vouch for no name');
});

test('issue 2477: the iPhone\'s server speaks TLS only, and what is copied tells the computer how to trust it, not to look away', () => {
  const server = read('ios/Yoga2/RemoteServer.swift'); assert.doesNotMatch(server, /NWParameters\.tcp|"http:\/\//); assert.match(server, /NWParameters\(tls: secure\)/); assert.match(server, /TLSv12/);
  const said = introduction({ address: 'https://10.0.0.2:47200', key: 'K', certificate: '-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n' });
  assert.match(said, /cat > ~\/\.yoga2-phone\.pem <<'END'\n-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\nEND\n/); assert.match(said, /claude mcp add --transport http yoga https:\/\/10\.0\.0\.2:47200\/mcp --header "Authorization: Bearer K"\nNODE_EXTRA_CA_CERTS=~\/\.yoga2-phone\.pem claude/);
  assert.doesNotMatch(said + read('docs/REMOTE.md'), /NODE_TLS_REJECT_UNAUTHORIZED|--insecure|curl -k/);
});

test('issue 2477: the menu says the line is encrypted only where it is', async () => {
  const { setupRemoteSwitch } = await import('../src/devices/platform/remote-switch.js');
  for (const [now, words] of [[{ on: true, address: 'https://10.0.0.2:47200', key: 'K', certificate: 'PEM' }, /有加密（HTTPS）/], [{ on: true, address: 'http://10.0.0.2:47200', key: 'K' }, /沒有加密/], [{ on: false }, /^$/]]) {
    const els = {}, document = { getElementById: id => (els[id] ??= { addEventListener() {} }), body: { classList: { toggle() {} } } }; setupRemoteSwitch({ document, ask: async () => now }); await new Promise(r => setTimeout(r, 5)); assert.match(els['remote-line'].textContent, words);
  }
});
