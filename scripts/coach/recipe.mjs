// What a coach's recipe (coaches/<id>.json) may say. Returns what is wrong, in words.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const BODY = { muscle: '肌肉', weight: '胖瘦', height: '身高', proportions: '身材比例', bust: '胸部' };
const COLOUR = /^#[0-9a-f]{6}$/i;

// An animal (make_animal.py): what was read from its photo. Only the cat is made so far.
export const ANIMALS = ['cat'], PATTERNS = ['tabby', 'plain'], SHAPE = { flat: '臉多扁', lids: '眼皮多厚', eyes: '眼睛多大', mouth: '嘴角多彎', cheeks: '臉頰', plump: '胖瘦', ears: '耳朵大小', tail: '尾巴長短' }, COLORS = { fur: '毛色', light: '淺色的毛（嘴、胸口、腳）', dark: '斑紋', eyes: '眼睛', nose: '鼻子' };
function checkAnimal(r) {
  const wrong = [], need = (ok, text) => { if (!ok) wrong.push(text); };
  need(typeof r.name === 'string' && r.name.trim() && [...r.name].length <= 12, 'name: 教練的名字，1 到 12 個字');
  need(ANIMALS.includes(r.animal), `animal: 現在只會做 ${ANIMALS.join('、')}`); need(PATTERNS.includes(r.pattern ?? 'tabby'), `pattern: ${PATTERNS.join(' 或 ')}`);
  for (const [k, v] of Object.entries(r.colors || {})) need(k in COLORS && COLOUR.test(v), `colors.${k}: 只有 ${Object.keys(COLORS).join('、')}，像 #cf9558`);
  for (const [k, v] of Object.entries(r.shape || {})) need(k in SHAPE && v >= 0 && v <= 1, `shape.${k}: 只有 ${Object.keys(SHAPE).join('、')}，0 到 1`);
  return wrong;
}

export function checkRecipe(r, assets) {
  if (r.animal) return checkAnimal(r);
  const wrong = [], need = (ok, text) => { if (!ok) wrong.push(text); };
  const has = (kind, name) => { const dir = join(assets, kind); if (!existsSync(dir)) return true; const all = readdirSync(dir).filter(f => !f.startsWith('.')); need(all.includes(name), `${kind}: 沒有 ${name}；有 ${all.sort().join('、')}`); };
  need(typeof r.name === 'string' && r.name.trim() && [...r.name].length <= 12, 'name: 教練的名字，1 到 12 個字');
  need(['woman', 'man'].includes(r.sex), 'sex: woman 或 man');
  need(['asian', 'caucasian', 'african'].includes(r.look ?? 'asian'), 'look: asian、caucasian 或 african');
  need(Number.isFinite(r.age) && r.age >= 20 && r.age <= 85, 'age: 20 到 85。教練是成年人');
  for (const [k, v] of Object.entries(r.body || {})) need(k in BODY && v >= 0 && v <= 1, `body.${k}: 只有 ${Object.keys(BODY).join('、')}，0 到 1`);
  for (const [k, v] of Object.entries(r.targets || {})) need(/^[\w-]+$/.test(k) && Math.abs(v) <= 1, `targets.${k}: -1 到 1`);
  if (typeof r.skin === 'string') has('skins', r.skin); else need(false, 'skin: 皮膚的名稱');
  for (const k of ['eyebrows', 'eyelashes']) if (r[k] != null) has(k, r[k]);
  if (r.hair) { has('hair', r.hair.style); need(!r.hair.color || COLOUR.test(r.hair.color), 'hair.color: 像 #5a3523'); }
  // A teacher of yoga in front of everybody: always dressed, top and bottom.
  const clothes = Array.isArray(r.clothes) ? r.clothes : []; const worn = k => clothes.some(c => k.test(c?.name || '')); need(worn(/suit/) || (worn(/shirt|sweater/) && worn(/pants/)), 'clothes: 至少要有一套衣服（名稱有 suit 的），或一件上衣（shirt、sweater）加一條褲子（pants）');
  for (const c of clothes) { has('clothes', c?.name); for (const x of [c?.color, ...(c?.colors || [])]) need(x == null || COLOUR.test(x), `clothes ${c?.name}: 顏色像 #2f7f8f`); }
  return wrong;
}
