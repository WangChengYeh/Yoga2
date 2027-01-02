// The nightclub's custom songs (issue 2983): a theme with no Chinese in it is an all-English song (the person, 2026-12-31
// 「做一首英文的歌」), and so is any song asked for with the app in English (「要注意語言選擇」); a Chinese theme stays Mandarin+English. Only the plan made here is checked: nothing calls Gemini or Lyria.
import test from 'node:test';
import assert from 'node:assert/strict';
import { englishOnly, buildFallbackPlan } from '../scripts/nightclub-job.mjs';

const CJK = /[\u3400-\u9fff]/;
test('issue 2983: an English theme makes an all-English song, a Chinese theme a Mandarin+English one', () => {
  assert.equal(englishOnly('a song about yoga in the city'), true);
  assert.equal(englishOnly('生日快樂電音舞曲'), false);
  assert.equal(englishOnly('yoga 在城市'), false);
  assert.equal(englishOnly('生日快樂電音舞曲', 'en'), true, 'the app in English: an English song whatever the theme');
  const asked = buildFallbackPlan('生日快樂電音舞曲', 'diva', '', 'en');
  assert.ok(!CJK.test(asked.title) && asked.lyrics.every(([, , line]) => !CJK.test(line)), 'a Chinese theme asked in English: no Chinese is sung');
  assert.match(asked.musicPrompt, /sung entirely in English/);
  for (const style of ['diva', 'sweet', 'kpop', 'hiphop', 'waack', 'latin', 'club', 'dunhuang', 'captain', 'lyrical']) {
    const en = buildFallbackPlan('a song about yoga in the city', style);
    assert.ok(!CJK.test(en.title) && en.lyrics.every(([, , line]) => !CJK.test(line)), `${style}: no Chinese in the English song`);
    assert.match(en.musicPrompt, /sung entirely in English/); assert.doesNotMatch(en.musicPrompt, /Mandarin|Mandopop|C-pop/, style);
    const zh = buildFallbackPlan('生日快樂電音舞曲', style);
    assert.ok(zh.lyrics.some(([, , line]) => CJK.test(line)), `${style}: the Chinese song keeps its Chinese`); assert.match(zh.musicPrompt, /Mandarin/);
  }
});
