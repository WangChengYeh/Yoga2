// Issue 981: every building can be reached by a short word: 破屋, 數字門, Cosplay 館 and 機器人館 could not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLevelPhrase } from '../src/coach/talk/coach-tools.js';
import { LEVELS } from '../src/levels/index.js';
import { CHAPTERS } from '../src/levels/chapters.js';
import { levelOrder } from '../src/coach/roam/level-layout.js';

const levels = levelOrder(LEVELS, CHAPTERS), SAID = {
  看房: ['看房', '房子', '看房子'], 沙灘排球: ['沙灘', '海邊', '打排球', '排球場'], 運動場: ['運動場', '操場', '體育館'], 健身房: ['健身房', '重訓'], 夜市格鬥: ['夜市', '格鬥'], 擂台摔角: ['擂台', '看摔角', '摔角場'],
  破屋翻修: ['破屋', '小木屋', '修房子'], 數字門大作戰: ['數字門', '數字門大作戰', '打怪'], 'Cosplay 館': ['Cosplay 館', 'cosplay', '換裝', '換教練'], 建築公司: ['建築公司', '蓋房子', '蓋樓'], 寵物店: ['寵物店', '寵物', '帶寵物'], 哲學課堂: ['哲學課堂', '哲學', '蘇格拉底'], 機器人訓練館: ['機器人', '機器人館', '看機器人'],
  IC設計龍頭: ['IC設計龍頭', '晶片', 'ic設計'], 瞭望鐵塔: ['鐵塔', '山上', '瞭望台', '看風景'], 海洋生物館: ['海洋館', '水族館', '看企鵝', '看水母', '看鯨魚', '看魚'],
  夜總會: ['夜總會', '舞廳', '舞池', '夜店'],
};
test('each building by its name and by short words, however one says to go', () => {
  for (const level of levels.filter(l => !/瑜伽/.test(l.name))) {
    assert.ok(SAID[level.name], `${level.name}: how do people call it? Add its short words to LEVEL_WORDS (coach-tools.js) and here`);
    for (const word of [level.name, ...SAID[level.name]]) for (const go of ['去', '我要去', '帶我去', '我想去', '走去']) assert.equal(parseLevelPhrase(go + word, levels)?.arguments?.number, level.number, go + word);
  }
});
test('what is no place stays with the others', () => { for (const said of ['去睡覺', '去做瑜伽', '我要去吃飯', '打開相機']) assert.equal(parseLevelPhrase(said, levels)?.name ?? null, null, said); });
