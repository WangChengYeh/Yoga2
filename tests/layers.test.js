import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// docs/MODULES.md (issue 584): what belongs to a device is written only in that device's folder. Each move adds
// its rule here; a use anywhere else then fails this test instead of becoming the next bug.
const files = readdirSync(new URL('../src/', import.meta.url), { recursive: true }).map(String).filter(f => f.endsWith('.js')).map(f => f.replaceAll('\\', '/'));
const code = file => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map(line => line.replace(/(^|[^:'"`])\/\/.*$/, '$1')).join('\n'); // comments may name anything
const outside = (pattern, folder) => files.filter(f => !f.startsWith(folder) && pattern.test(code(f)));

test('layers: sound leaves only through devices/sound-out (step 1)', () => {
  assert.deepEqual(outside(/\bspeechSynthesis\b|\bSpeechSynthesisUtterance\b/, 'devices/sound-out/'), [], 'speechSynthesis');
  assert.deepEqual(outside(/\bAudioContext\b|\bwebkitAudioContext\b|\bcreateBufferSource\b|\bcreateOscillator\b/, 'devices/sound-out/'), [], 'Web Audio');
  assert.deepEqual(outside(/new Audio\(/, 'devices/sound-out/'), [], 'an <audio> player');
});

test('layers: the app hears only through devices/mic (step 2)', () => {
  assert.deepEqual(outside(/\bSpeechRecognition\b|\bwebkitSpeechRecognition\b/, 'devices/mic/'), [], 'the speech recogniser');
  // The recogniser's own events are read in one file.
  assert.deepEqual(outside(/\.onspeechstart\s*=|\.onresult\s*=/, 'devices/mic/'), [], 'recogniser events');
  // Saying a sentence (making an utterance, giving it to the voice) is the sound-out device's.
  assert.deepEqual(outside(/new this\.Utterance\(|synthesis\.speak\(/, 'devices/sound-out/'), [], 'speaking');
});

test('layers: a device group imports nothing from the layers above it', () => {
  const upper = /from '\.\.\/\.\.\/(app|play-levels|play-mode|voice-panel|voice-session|course|rig|local-ai|pose-panel|report-panel)\.js/;
  assert.deepEqual(files.filter(f => f.startsWith('devices/') && upper.test(code(f))), []);
});
