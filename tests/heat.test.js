// Issue 2262 (ChengYeh, 2026-12-25: 「手機偏熱app 會知道嗎？」「現在就加上去」): the app knows how hot the phone is and lowers its load before it is slow.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createHeat, heatWords, LEVELS, TOO_HOT } from '../src/devices/platform/heat.js';
import { DualWorkload, HEAT_CAP } from '../src/devices/gpu/budget.js';

const page = (heat) => { const w = new EventTarget(); if (heat) w.__yoga2Heat = heat; w.say = level => { w.__yoga2Heat = level; w.dispatchEvent(Object.assign(new Event('app-heat'), { detail: { level } })); }; return w; };
test('issue 2262: the level the app said before the page\'s code came, each new one after it, once each; on the web none is known', () => {
  const w = page('serious'), heat = createHeat({ window: w, now: () => 't' }), seen = []; const off = heat.on(l => seen.push(l));
  w.say('serious'); w.say('boiling'); w.say('critical'); w.say('fair'); assert.deepEqual(seen, ['serious', 'critical', 'fair']); assert.equal(heat.diagnostics.history.length, 3);
  off(); w.say('normal'); assert.equal(seen.length, 3); assert.equal(heat.level, 'normal');
  const web = createHeat({ window: page() }), none = []; web.on(l => none.push(l)); assert.equal(web.level, null); assert.deepEqual(none, []); assert.equal(web.diagnostics.known, false);
});
test('issue 2262: serious and critical lower both sides at once, fair and normal nothing; cooled down it comes back a step at a time; the person\'s own settings stay', () => {
  let t = 0; const w = new DualWorkload({ now: () => t }); w.configure({ auto: true }); assert.deepEqual([w.cpuFactor, w.gpuFactor], [1, 1]);
  const well = seconds => { for (let i = 0; i < seconds; i++) { t += 1000; w.recordGPU({ submittedMs: t - 5, completedMs: t }); w.sample({ completion: { supported: true, pending: 0 } }); } };
  well(10); w.setHeat('fair'); assert.deepEqual([w.cpuFactor, w.gpuFactor], [1, 1]);
  w.setHeat('serious'); assert.deepEqual([w.cpuFactor, w.gpuFactor], [.5, .5], 'at once'); assert.equal(w.diagnostics.cpu.reason, 'heat-serious'); assert.equal(w.diagnostics.heat, 'serious');
  well(200); assert.deepEqual([w.cpuFactor, w.gpuFactor], [.5, .5], 'no higher while it is hot, however well it runs');
  w.setHeat('critical'); assert.deepEqual([w.cpuFactor, w.gpuFactor], [.25, .25]); assert.ok(w.caps.analysis > 0 && w.caps.render > 0, 'her lesson and the camera go on');
  w.setHeat('normal'); assert.deepEqual([w.cpuFactor, w.gpuFactor], [.25, .25], 'not all at once'); well(32); assert.ok(w.cpuFactor > .25 && w.cpuFactor < 1, `${w.cpuFactor}`); well(200); assert.deepEqual([w.cpuFactor, w.gpuFactor], [1, 1]);
  w.configure({ auto: false }); w.setHeat('critical'); assert.deepEqual([w.cpuFactor, w.gpuFactor], [1, 1], 'the automatic control is off: the person\'s'); w.configure({ auto: true }); assert.deepEqual([w.cpuFactor, w.gpuFactor], [.25, .25], 'and on again');
  assert.deepEqual(Object.keys(HEAT_CAP), [...LEVELS]); w.setHeat(null); assert.equal(w.heatCap, 1);
});
test('issue 2262: she says it once while it is too hot, and again only after it had cooled down', () => {
  const words = heatWords(); assert.deepEqual(['fair', 'serious', 'critical', 'serious', 'critical', 'fair', 'critical'].map(words), [null, null, TOO_HOT, null, null, null, TOO_HOT]); assert.match(heatWords({ mac: true })('critical'), /^電腦很熱/);
});
const swift = process.platform === 'darwin' && spawnSync('xcrun', ['--find', 'swiftc']).status === 0;
test('issue 2262: the iPhone and Mac apps give the four levels of the system as the page knows them, variable first, at each load and change', { skip: !swift && 'needs a Mac with Swift' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'heat-'));
  try {
    writeFileSync(join(dir, 'main.swift'), `import Foundation
print([ProcessInfo.ThermalState.nominal, .fair, .serious, .critical].map(HeatBridge.word).joined(separator: ","))
print(HeatBridge.script("serious"))`);
    execFileSync('xcrun', ['swiftc', resolve('mac/Yoga2/HeatBridge.swift'), join(dir, 'main.swift'), '-o', join(dir, 'heat')], { stdio: 'pipe' });
    const [levels, script] = execFileSync(join(dir, 'heat'), { encoding: 'utf8' }).trim().split('\n'); assert.equal(levels, LEVELS.join());
    const w = page(), heat = createHeat({ window: w }); class CustomEvent extends Event { constructor(type, { detail }) { super(type); this.detail = detail; } } new Function('window', 'CustomEvent', script)(w, CustomEvent); assert.equal(heat.level, 'serious'); assert.equal(w.__yoga2Heat, 'serious');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('issue 2262: both apps and the page are wired; only a self-test may pretend', () => {
  const read = f => readFileSync(f, 'utf8'), ios = read('ios/Yoga2/PracticeView.swift'), mac = read('mac/Yoga2/main.swift'), app = read('src/app.js');
  for (const s of [ios, mac]) for (const part of [/HeatBridge\.pageScript/, /name: HeatBridge\.handlerName/, /heat\.watch\(webView\)/]) assert.match(s, part);
  assert.match(ios, /HeatBridge\.mayPretend = takesTestArguments/); assert.match(mac, /HeatBridge\.mayPretend = selfTestOutput != nil/); assert.match(read('mac/build.sh'), /HeatBridge\.swift/); assert.match(read('ios/Yoga2.xcodeproj/project.pbxproj'), /HeatBridge\.swift in Sources \*\/,/);
  assert.match(app, /createPacing\(\{heat,/); assert.match(app, /if\(said\)voicePanel\.notice\(said\)/); assert.match(read('src/coach/talk/voice-panel.js'), /notice\(text,[^\n]*?\)\{if\(!text\)return;\$\('voice-reply'\)\.textContent=text;answers\+\+;const line=lines\.say\(/, 'written too: her voice may be off');
});
