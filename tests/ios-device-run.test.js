// ios/device-test.sh with a phone of our own making (a fake xcrun): which end it tells from which. The person, 2026-12-25: the
// phone is picked up and used while it is tested, 「你本来就是要记录这些 event 啊」「这些都算正常的啊」.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const END = 'PASS 3D coach still drawing at the end: drawing', APP = '1153 /private/var/containers/Bundle/Yoga2.app/Yoga2';
/** looks: what the phone answers at each look: app | none (the app is not there) | silent (no answer); the last one stays. */
function run({ looks, log, failed = 0, done = false, crash = '' }) {
  const dir = mkdtempSync(join(tmpdir(), 'device-run-')), bin = join(dir, 'bin'); mkdirSync(join(dir, 'ios'), { recursive: true }); mkdirSync(join(dir, 'scripts')); mkdirSync(bin);
  cpSync('ios/device-test.sh', join(dir, 'ios/device-test.sh')); cpSync('scripts/quiet.sh', join(dir, 'scripts/quiet.sh'));
  writeFileSync(join(dir, 'looks'), looks.join('\n') + '\n'); writeFileSync(join(dir, 'log'), log.join('\n') + '\n'); writeFileSync(join(dir, 'n'), '0');
  const report = JSON.stringify({ checks: [], failed, done });
  writeFileSync(join(bin, 'xcrun'), `#!/bin/sh
D='${dir}'; TO=; FROM=; prev=; for a in "$@"; do case "$prev" in --destination) TO=$a ;; --source) FROM=$a ;; esac; prev=$a; done
case "$*" in
  *"list devices"*) echo "iPhone 00000000-0000000000000000 available physical" ;;
  *"info processes"*) n=$(($(cat "$D/n") + 1)); echo $n > "$D/n"; w=$(sed -n "\${n}p" "$D/looks"); [ -n "$w" ] || w=$(tail -1 "$D/looks"); case $w in app) echo "${APP}" ;; none) echo "1 /sbin/launchd" ;; silent) exit 1 ;; esac ;;
  *"info files"*) [ -f "$D/launched" ] && echo "${crash}" ;;
  *"process launch"*) touch "$D/launched" ;;
  *"copy from"*) case "$FROM" in *.log) cp "$D/log" "$TO" ;; *.partial.json) echo '${report}' > "$TO" ;; *.json) ${done ? `echo '${report}' > "$TO"` : 'exit 1'} ;; *) exit 1 ;; esac ;;
esac
`); chmodSync(join(bin, 'xcrun'), 0o755);
  try {
    const r = spawnSync('sh', ['ios/device-test.sh', '--no-build', '--rounds', '1'], { cwd: dir, encoding: 'utf8', timeout: 30000, env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, YOGA2_TICK: '0.01' } });
    return { exit: r.status, said: r.stdout, result: readFileSync(join(dir, 'test-results/ios-device/result.txt'), 'utf8') };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('issue 1797: the phone was used for a while and the app came back: passed, the events are in the report', () => {
  const r = run({ looks: ['app'], done: true, log: ['EVENT 04:10:02 background', 'EVENT 04:26:40 foreground after 998 s', END] });
  assert.equal(r.exit, 0, r.said); assert.match(r.result, /EVENT 04:10:02 background/); assert.doesNotMatch(r.said, /FAIL|gone/);
});
test('issue 1797: closed while in the background: not finished, and no failure of the app', () => {
  const r = run({ looks: ['app', 'app', 'none'], log: ['PASS page loads', 'EVENT 04:10:02 background'] });
  assert.equal(r.exit, 3, r.said); assert.match(r.result, /^NOT FINISHED: closed .* in the background/m); assert.doesNotMatch(r.said, /FAIL/);
});
test('issue 1797: gone while in front is a failure; so is a crash iOS wrote down, wherever the app was', () => {
  const front = run({ looks: ['app', 'app', 'none'], log: ['EVENT 04:10:02 background', 'EVENT 04:11:00 foreground after 58 s'] });
  assert.equal(front.exit, 1, front.said); assert.match(front.result, /^FAIL: the app is gone/m);
  const crash = run({ looks: ['app', 'app', 'none'], log: ['EVENT 04:10:02 background'], crash: 'Yoga2-2026-12-25-041100.ips' });
  assert.equal(crash.exit, 1, crash.said); assert.match(crash.said, /iOS report: Yoga2-/);
});
test('issue 1797: unplugged or out of Wi-Fi for a while says nothing about the app: the run goes on', () => {
  const r = run({ looks: ['app', 'silent', 'silent', 'silent', 'silent', 'app'], done: true, log: [END] });
  assert.equal(r.exit, 0, r.said); assert.match(r.said, /no answer \(unplugged/);
  const never = run({ looks: ['app', 'silent'], log: ['PASS page loads'] }); assert.equal(never.exit, 3, never.said); assert.match(never.said, /NOT FINISHED: the phone gave no answer/);
});
test('issue 1797: standing still in front (STUCK, and no word after it) is a failure with where it stood; moving again is no end', () => {
  const stuck = ['STUCK 04:10:40 the main thread gives no answer for 30 s; the voice\'s last note: engine started', '  0 libsystem_kernel.dylib mach_msg2_trap image+0x1'];
  const r = run({ looks: ['app'], log: ['PASS page loads', ...stuck] }); assert.equal(r.exit, 1, r.said); assert.match(r.result, /STUCK 04:10:40/); assert.match(r.result, /^FAIL: the app stands still/m);
  const moved = run({ looks: ['app'], done: true, failed: 1, log: [...stuck, 'EVENT 04:11:20 moves again', END] }); assert.equal(moved.exit, 1); assert.doesNotMatch(moved.said, /stands still/);
});
test('issue 1797: the app itself: its time limits count only the time in front, a step cut by the background is done again, and it writes what happened', () => {
  const s = readFileSync('ios/Yoga2/SelfTest.swift', 'utf8');
  for (const name of ['didEnterBackground', 'willEnterForeground', 'protectedDataWillBecomeUnavailable']) assert.ok(s.includes(`UIApplication.${name}Notification`), name);
  assert.match(s, /AVAudioSession\.interruptionNotification/); assert.match(s, /let end = self\.events\.front \+ seconds/); assert.match(s, /"events": events\.list/);
  assert.equal((s.match(/= await undisturbed \{/g) || []).length, 3, 'the drawn people, level 1 and every round');
  assert.match(s, /textContent\.trim\(\) === '繼續課程'; if \(paused && !b\.disabled\) b\.click\(\)/, 'the lesson paused by being put away goes on'); assert.ok(readFileSync('src/coach/lesson/panel.js', 'utf8').includes("'繼續課程'"), 'the word on the button');
});
test('issue 1797: the drawn people: some of one person, some of two; one is never called two, and both scripts put them where the app looks', () => {
  const names = readdirSync('tests/fixtures/camera'), s = readFileSync('ios/Yoga2/SelfTest.swift', 'utf8'); assert.ok(names.every(n => /^(one|two)-[a-z-]+\.jpg$/.test(n)), names.join());
  assert.ok(names.filter(n => n.startsWith('one-')).length >= 5 && names.some(n => n.startsWith('two-')));
  assert.match(s, /hasPrefix\("two"\) \? read >= 5 && told && together > 0 : read >= 5 && joints > 0 && !told && together == 0/);
  assert.ok(readFileSync('src/coach/watch/pose-rules.js', 'utf8').includes('請只留一位'), 'the words the check looks for');
  for (const f of ['ios/device-test.sh', 'ios/test.sh']) assert.match(readFileSync(f, 'utf8'), /--camera-people\)?[\s\S]*tests\/fixtures\/camera\/\*\.jpg[\s\S]*test-camera/, f);
});
