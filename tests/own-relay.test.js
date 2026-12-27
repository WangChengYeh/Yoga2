// A relay on the person's own computer (issue 2808): the address that is typed and the pairing in ios/Yoga2/OwnRelay.swift, run as they are, against the fixed answers of the protocol
// (MCPTunnelKit docs/PROTOCOL.md) and a relay made up here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import http from 'node:http';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('../', import.meta.url), swift = process.platform === 'darwin' && spawnSync('xcrun', ['--find', 'swiftc']).status === 0, CODE = 'ABCDEFGHJKMN';
test('issue 2808: a relay of one\'s own: only a public https address is taken, the relay shows first that it knows the code, and the code is never sent', { skip: !swift && 'no swiftc here' }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'own-relay-')); t.after(() => rmSync(dir, { recursive: true, force: true })); copyFileSync(new URL('tests/helpers/own-relay.swift', root), join(dir, 'main.swift'));
  const built = spawnSync('xcrun', ['swiftc', '-Onone', join(dir, 'main.swift'), new URL('ios/Yoga2/OwnRelay.swift', root).pathname, '-o', join(dir, 't')], { encoding: 'utf8' }); assert.equal(built.status, 0, built.stderr);
  const run = asked => new Promise((done, no) => { const p = spawn(join(dir, 't')); let text = '', wrong = ''; p.stdout.on('data', d => { text += d; }); p.stderr.on('data', d => { wrong += d; }); p.on('exit', () => { try { done(JSON.parse(text)); } catch { no(Error(wrong || text)); } }); p.stdin.end(JSON.stringify(asked)); });
  const good = ['https://a.app ABCD-EFGH-JKMN', 'a.app abcd efgh jkmn', 'https://My-Mac.ngrok-free.app/mcp ABCDEFGHJKMN', 'https://a.app:8443/ ABCDEFGHJKMN', 'https://xn--pple-43d.com ABCDEFGHJKMN'];
  const bad = ['http://a.app ABCDEFGHJKMN', 'https://192.168.1.5 ABCDEFGHJKMN', 'https://localhost ABCDEFGHJKMN', 'https://mac.local ABCDEFGHJKMN', 'https://u:p@a.app ABCDEFGHJKMN', 'https://a.app/?x=1 ABCDEFGHJKMN', 'https://a.app/other ABCDEFGHJKMN', 'https://a.app ABCD', 'https://a.app ABCDEFGHJKLM', '', 'http://127.0.0.1:47810 ABCDEFGHJKMN'];
  // A relay made up here, by the protocol. knows: its code; it writes down all it is sent.
  const got = [], relay = async knows => { let first; const server = http.createServer((req, res) => { let text = ''; req.on('data', d => { text += d; }); req.on('end', () => { got.push(text); const said = JSON.parse(text), at = `http://127.0.0.1:${server.address().port}`, second = 'm'.repeat(43), proof = who => createHmac('sha256', knows).update(`${who}\n${at}\n${first}\n${second}`).digest('base64url');
    if (req.url.endsWith('/hello')) { first = said.nonce; return res.end(JSON.stringify({ nonce: second, proof: proof('relay') })); }
    const yes = said.nonce === second && said.proof === proof('device'); res.statusCode = yes ? 200 : 403; res.end(JSON.stringify(yes ? { key: `${'k'.repeat(22)}.${'s'.repeat(43)}`, url: `${at}/mcp` } : { error: 'no' })); }); }); await new Promise(r => server.listen(0, '127.0.0.1', r)); t.after(() => server.close()); return `http://127.0.0.1:${server.address().port}`; };
  const said = await run({ words: [...good, ...bad], live: { words: `${await relay(CODE)} ${CODE}` } });
  assert.deepEqual([said.relay, said.device], ['T5nI9fggvu_mKDwrtMLCTKg71LXNKWeX8zHF6XAaoGo', 'G5hR1Qi_omjS0TPwLENEMtTI0RB3E56nkNt9X0k2vys'], 'the protocol\'s fixed answers'); assert.deepEqual([said.shows, said.other, said.nonce], [true, false, true]);
  assert.deepEqual(said.said.slice(0, good.length), ['https://a.app ABCDEFGHJKMN', 'https://a.app ABCDEFGHJKMN', 'https://my-mac.ngrok-free.app ABCDEFGHJKMN', 'https://a.app:8443 ABCDEFGHJKMN', 'https://xn--pple-43d.com ABCDEFGHJKMN odd']);
  assert.deepEqual(said.said.slice(good.length), ['https', 'public', 'public', 'public', 'address', 'address', 'address', 'code', 'code', 'address', 'https']); assert.equal(said.sim, `http://127.0.0.1:47810 ${CODE}`, 'a test\'s, in the simulator');
  assert.equal(said.paired, true, said.why); assert.equal(got.length, 2); assert.ok(got.every(x => !x.includes(CODE)), 'the code stays here');
  got.length = 0; const wrong = await run({ words: [], live: { words: `${await relay('ZZZZZZZZZZZZ')} ${CODE}` } }); assert.equal(wrong.paired, false); assert.match(wrong.why, /這不是你那台電腦/); assert.equal(got.length, 1, 'told nothing more');
});
