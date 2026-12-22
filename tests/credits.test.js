import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// ChengYeh, 2026-12-23: 「App 裡要看得到 Luna 上衣的作者 punkduck、CC BY 3.0 連結和『有修改顏色』」, then 「add a test to avoid missed」.
// Every asset our records list under a license that asks for credit (CC BY, any version or variant) must be credited in the
// app's ⋯ menu (關於與授權): its author, its license link, and 有修改 when the record says it was changed. A new asset added
// to the records without its credit in the app fails here.
const root = new URL('..', import.meta.url).pathname;
const page = readFileSync(join(root, 'src/index.html'), 'utf8');
const start = page.indexOf('id="credits"'), credits = start < 0 ? '' : page.slice(start, page.indexOf('</details>', start));
const records = () => {
  const files = ['THIRD_PARTY_ASSETS.md'];
  const walk = (dir) => { for (const name of readdirSync(join(root, dir))) { const p = join(dir, name); if (statSync(join(root, p)).isDirectory()) walk(p); else if (/CREDITS\.md$|LICENSE.*\.md$/i.test(name)) files.push(p); } };
  walk('public'); return files;
};
const needsCredit = (line) => /CC[ -]BY(?![ -]?0)/i.test(line) && !/CC0/.test(line.replace(/CC0-1\.0/g, 'CC0'));
const rows = () => records().flatMap((file) => readFileSync(join(root, file), 'utf8').split('\n').filter(needsCredit).map((line) => ({ file, line })));

test('issue 1816: the ⋯ menu has 關於與授權', () => {
  assert.ok(start > 0, 'id="credits" in the page');
  assert.ok(page.lastIndexOf('id="practice-settings-content"', start) > 0, 'inside the ⋯ menu');
});

test('issue 1816: every CC BY asset in our records is credited in the app: author, license link, and 有修改 when changed', () => {
  const found = rows();
  assert.ok(found.length >= 1, 'the records list at least Luna\'s top');
  for (const { file, line } of found) {
    const cells = line.startsWith('|') ? line.split('|').map((c) => c.trim()).filter(Boolean) : null;
    const by = cells ? cells[2] : null;
    const license = (line.match(/https:\/\/creativecommons\.org\/licenses\/[^)\s]+/) || [])[0];
    assert.ok(license, `${file}: a CC BY line names its license link: ${line.slice(0, 80)}`);
    assert.ok(credits.includes(`href="${license}"`), `the app links ${license} (${file})`);
    if (by) assert.ok(credits.includes(`作者 ${by}`), `the app names the author ${by} (${file})`);
    for (const url of line.match(/https:\/\/static\.makehumancommunity\.org[^)\s]+/g) || []) assert.ok(credits.includes(url), `the app links the source ${url}`);
    if (/changed/i.test(line)) assert.match(credits, /有修改/, `${file} says it was changed, so the app says 有修改`);
  }
});

test('issue 1816: Luna\'s top as the person asked: punkduck, CC BY 3.0, colour changed', () => {
  assert.match(credits, /作者 punkduck/);
  assert.match(credits, /<a href="https:\/\/creativecommons\.org\/licenses\/by\/3\.0\/"[^>]*>CC BY 3\.0<\/a>/);
  assert.match(credits, /有修改：顏色改成紫色並加白色滾邊/);
});

test('issue 1816: the test catches a CC BY asset with no credit in the app', () => {
  assert.ok(needsCredit('| Hat | x | someone | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |'));
  assert.ok(needsCredit('- Model, CC-BY-SA 4.0 by someone'));
  assert.ok(!needsCredit('| Hair | x | y | CC0 |'));
  assert.ok(!credits.includes('href="https://creativecommons.org/licenses/by/4.0/"'), 'a CC BY 4.0 asset would have no credit yet, so it would fail');
});
