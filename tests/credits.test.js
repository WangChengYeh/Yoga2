import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// ChengYeh, 2026-12-23: 「App 裡要看得到 Luna 上衣的作者 punkduck、CC BY 3.0 連結和『有修改顏色』」. It sits in the ⋯ menu,
// which full screen and every app show, and says what THIRD_PARTY_ASSETS.md says.
test('issue 1816: the app\'s menu credits Luna\'s top: punkduck, the CC BY 3.0 link, and that its colour was changed', () => {
  const page = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  const menu = page.slice(page.indexOf('id="practice-settings-content"'), page.indexOf('</details>', page.indexOf('id="credits"')));
  const credits = menu.slice(menu.indexOf('id="credits"'));
  assert.ok(menu.includes('id="credits"'), 'in the ⋯ menu');
  assert.match(credits, /作者 punkduck/);
  assert.match(credits, /<a href="https:\/\/creativecommons\.org\/licenses\/by\/3\.0\/"[^>]*>CC BY 3\.0<\/a>/);
  assert.match(credits, /有修改：顏色改成淡紫色/);
  const assets = readFileSync(new URL('../THIRD_PARTY_ASSETS.md', import.meta.url), 'utf8'), top = assets.split('\n').find((l) => l.startsWith('| Top |'));
  for (const said of ['punkduck', 'https://creativecommons.org/licenses/by/3.0/', 'https://static.makehumancommunity.org/assets/assetpacks/underwear02.html']) {
    assert.ok(top.includes(said) && credits.includes(said), `the app and THIRD_PARTY_ASSETS.md both say ${said}`);
  }
});
