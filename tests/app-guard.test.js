// The Mac and iPhone apps' rules of what comes in (mac/Yoga2/AppGuard.swift), built and run as they are on a Mac. Elsewhere (CI is Linux)
// only that the apps use them is read from the code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { spawnSync, spawn } from 'node:child_process';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('../', import.meta.url), read = (p) => readFileSync(new URL(p, root), 'utf8');
const swift = process.platform === 'darwin' && spawnSync('xcrun', ['--find', 'swiftc']).status === 0;
const says = (port, head) => new Promise((done, no) => {
  let got = ''; const s = connect(port, '127.0.0.1', () => s.write(head)); s.on('data', (d) => { got += d; }); s.on('end', () => done(got.split('\r\n')[0])); s.on('error', no); s.setTimeout(5000, () => s.destroy(Error('no answer')));
});

test('issues 2083, 2085, 2086: the Mac and iPhone rules, run as they are', { skip: !swift && 'no swiftc here' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'app-guard-')); let app;
  try {
    copyFileSync(new URL('tests/helpers/app-guard.swift', root), join(dir, 'main.swift')); writeFileSync(join(dir, 'version.json'), '{}');
    const file = (p) => new URL(p, root).pathname, built = spawnSync('xcrun', ['swiftc', '-Onone', join(dir, 'main.swift'), file('mac/Yoga2/AppGuard.swift'), file('mac/Yoga2/LocalServer.swift'), '-o', join(dir, 't')], { encoding: 'utf8' });
    assert.equal(built.status, 0, built.stderr);
    app = spawn(join(dir, 't'), [file('src/devices/ai/llm-models.json'), dir]);
    const said = JSON.parse(await new Promise((done, no) => { let t = ''; app.stdout.on('data', (d) => { t += d; if (t.includes('\n')) done(t); }); app.on('exit', () => no(Error('it ended'))); }));
    assert.deepEqual(said.stays, [true, true, true, true, false, false, false, false, false]);
    assert.deepEqual(said.browser, [true, true, false, false, false]);
    assert.deepEqual(said.names, [true, false, false, false, false, false, false, false]);
    const files = JSON.parse(read('src/devices/ai/llm-models.json')).native.flatMap((m) => m.files);
    assert.deepEqual(said.list, Object.fromEntries(files.map((f) => [f.file, `${f.url} ${f.bytes} ${f.sha256}`])), 'every model of the list, as the list has it');
    assert.equal(said.badList, 0);
    assert.equal(said.answers, true, 'its own check() is let in');
    const ask = (host) => says(said.port, `GET /version.json HTTP/1.1\r\n${host}Connection: close\r\n\r\n`), ours = `127.0.0.1:${said.port}`;
    assert.match(await ask(`Host: ${ours}\r\n`), / 200 /); assert.match(await ask(`host:${ours}\r\n`), / 200 /);
    for (const host of ['Host: e.test\r\n', `Host: e.test:${said.port}\r\n`, 'Host: 127.0.0.1\r\n', 'Host: 127.0.0.1:1\r\n', '', `Host: ${ours}\r\nHost: e.test\r\n`]) assert.match(await ask(host), / 403 /, JSON.stringify(host));
  } finally { app?.removeAllListeners('exit'); app?.kill(); rmSync(dir, { recursive: true, force: true }); }
});

test('issues 2083, 2085, 2086: both apps ask those rules, and both carry the list', () => {
  const mac = read('mac/Yoga2/main.swift'), phone = read('ios/Yoga2/PracticeView.swift'), llm = read('mac/Yoga2/NativeLLM.swift');
  assert.match(mac, /AppGuard\.stays\(url, site: siteURL\)/); assert.match(phone, /AppGuard\.stays\(url, site: practiceURL\)/);
  assert.ok(llm.indexOf('AppGuard.safeName(name)') < llm.indexOf('folder.appendingPathComponent(name)'), 'the name is looked at before it is used');
  assert.match(llm, /AppGuard\.packed\[/); assert.doesNotMatch(llm, /c\["(url|sha256)"\]/, 'where to download from is not the page\'s word');
  assert.match(read('mac/build.sh'), /AppGuard\.swift[\s\S]*llm-models\.json "\$APP/);
  const project = read('ios/Yoga2.xcodeproj/project.pbxproj'); for (const f of ['AppGuard.swift in Sources', 'llm-models.json in Resources']) assert.equal(project.split(f).length - 1, 2, f);
});
