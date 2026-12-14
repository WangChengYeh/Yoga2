import test from 'node:test';
import assert from 'node:assert/strict';
import { createSoundOut } from '../src/devices/sound-out/index.js';

// docs/MODULES.md, issue 584: one way out for everything the person hears.
function device(win = {}) {
  const log = [], music = { setMuted: on => log.push(`music ${on}`), context: 'running', blocked: false, ran: true, tapped: true, last: null };
  const cheer = { setMuted: on => log.push(`cheer ${on}`), state: 'running', resume: () => log.push('cheer resume') };
  return { log, out: createSoundOut({ window: win, makeMusic: () => music, makeCheer: () => cheer }), music, cheer };
}

test('sound out: 聲音：關 silences the shows\' music, the cheer music and her voice together', () => {
  const win = { speechSynthesis: { cancel: () => said.push('cancel'), speaking: true }, SpeechSynthesisUtterance: class {} }, said = [];
  const { out, log } = device(win);
  assert.equal(out.muted, false); assert.equal(out.speech.supported, true); assert.equal(out.speech.speaking, true);
  out.setMuted(true);
  assert.deepEqual(log, ['music true', 'cheer true']); assert.deepEqual(said, ['cancel']); assert.equal(out.muted, true);
  out.setMuted(false);
  assert.deepEqual(log.slice(2), ['music false', 'cheer false']); assert.deepEqual(said, ['cancel'], 'turning the sound on cancels nothing');
});

test('sound out: a browser with no voice is not an error', () => {
  const { out } = device({});
  assert.equal(out.speech.supported, false); assert.equal(out.speech.synthesis, null);
  out.speech.cancel(); out.setMuted(true);
  assert.deepEqual(out.diagnostics, { muted: true, music: { context: 'running', blocked: false, ran: true, tapped: true, last: null }, cheer: 'running', speech: false });
});

test('sound out: the same cheer music and the same music player are what the others get', () => {
  const { out, music, cheer } = device({});
  assert.equal(out.music, music); assert.equal(out.cheer, cheer);
});
