// 流程層・破屋翻修小遊戲 (docs/PLAY_LEVELS.md): the one owner of the renovation game's state.
// Pure data + reducer: the panel only draws renovationView(state), play-levels.js only asks this
// module what a choice does, and the venue only paints the flags it is handed. No DOM, no three.js.
//
// The ad-game loop: Luna is freezing in a broken cabin; every choice spends or earns coins （金幣）
// and wood （木材）, and moves warmth （溫暖） and comfort （舒適）. Earlier choices change later ones
// (wood gathered at the window pays for the fireplace; a repaired window lets a cat move in),
// a poor choice costs something but never blocks the way, and replaying can end differently.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const initialRenovation = () => Object.freeze({
  step: 0, coins: 6, wood: 2, warmth: 0, comfort: 0,
  flags: Object.freeze({}), history: Object.freeze([]),
  message: '寒風從破窗灌進來，Luna 冷得發抖。先修哪裡？', done: false,
});

// One decision point. choices(state) may depend on what happened before; a choice the player
// cannot afford is still shown, disabled, with why (the panel draws it greyed).
const STEPS = [
  {
    prompt: '寒風從破窗灌進來，Luna 冷得發抖。先修哪裡？',
    choices: () => [
      { id: 'glass', label: '換新玻璃（金幣 3）', cost: { coins: 3 }, warmth: 3, comfort: 1, flag: 'windowFixed',
        message: '新玻璃裝好了，風停了，屋裡亮了起來。' },
      { id: 'curtain', label: '掛上厚毯子當窗簾', warmth: 2, comfort: 2, flag: 'curtain',
        message: '厚毯子擋住寒風，還多了點家的味道。' },
      { id: 'gather', label: '先不管窗，去撿木材', wood: 4, warmth: -1, flag: 'gathered',
        message: 'Luna 撿回一大捆木材，可是屋裡更冷了……' },
    ],
  },
  {
    prompt: '屋子還是冷。怎麼取暖？',
    choices: s => [
      { id: 'fireplace', label: '砌壁爐（木材 3）', cost: { wood: 3 }, warmth: 4, comfort: 2, flag: 'fireplace',
        message: '壁爐點起來了，火光把整間屋子照得暖烘烘。' },
      { id: 'stove', label: '買小暖爐（金幣 4）', cost: { coins: 4 }, warmth: 3, comfort: 1, flag: 'stove',
        message: '小暖爐嗡嗡作響，Luna 的手慢慢暖回來了。' },
      { id: 'burn-chair', label: '燒掉破椅子取暖', warmth: 3, comfort: -2, flag: 'chairBurned',
        message: '破椅子燒得很旺……只是以後沒地方坐了。' },
      ...(s.flags.windowFixed
        ? [{ id: 'cat', label: '讓窗邊的小貓進來', warmth: 1, comfort: 3, flag: 'cat',
             message: '小貓鑽進來窩在 Luna 腳邊，屋子一下子有了生氣。' }]
        : []),
    ],
  },
  {
    prompt: '屋頂漏水，雪水滴滴答答。怎麼辦？',
    choices: () => [
      { id: 'patch-roof', label: '用木板補屋頂（木材 3）', cost: { wood: 3 }, warmth: 2, comfort: 2, flag: 'roofFixed',
        message: '屋頂補好了，再也不漏水，雪落在屋頂上很安靜。' },
      { id: 'skylight', label: '改成天窗（金幣 5）', cost: { coins: 5 }, warmth: 1, comfort: 4, flag: 'skylight',
        message: '天窗透進星光，破屋變成了觀星小屋！' },
      { id: 'bucket', label: '放水桶接水種花', comfort: 2, warmth: -1, flag: 'plant',
        message: '水桶裡種了小花……可是寒氣還是從屋頂鑽進來。' },
    ],
  },
  {
    prompt: '屋子能住人了。最後添什麼？',
    choices: s => [
      { id: 'meal', label: '煮一鍋熱湯（金幣 2）', cost: { coins: 2 }, warmth: 2, comfort: 2, flag: 'meal',
        message: '熱湯的香氣飄滿小屋，Luna 滿足地笑了。' },
      { id: 'yoga-corner', label: '鋪瑜伽角（木材 2）', cost: { wood: 2 }, comfort: 3, flag: 'yogaCorner',
        message: '窗邊鋪好了瑜伽墊，這裡就是 Luna 的新教室。' },
      ...(s.warmth >= 5
        ? [{ id: 'neighbors', label: '邀鄰居來暖房', comfort: 4, flag: 'neighbors',
             message: '鄰居帶著麵包和笑聲來了，破屋變成了小鎮最熱鬧的地方。' }]
        : [{ id: 'save', label: '省下資源，早點休息', coins: 2, comfort: 1, flag: 'saved',
             message: 'Luna 早早休息，明天再繼續修。' }]),
    ],
  },
];

export const RENOVATION_STEPS = STEPS.length;

function priced(state, choice) {
  const cost = choice.cost || {};
  const missing = Object.entries(cost).find(([k, v]) => state[k] < v);
  return Object.freeze({
    id: choice.id, label: choice.label,
    disabled: Boolean(missing),
    why: missing ? (missing[0] === 'coins' ? '金幣不夠' : '木材不夠') : '',
  });
}

export function renovationChoices(state) {
  if (state.done) return [];
  return STEPS[state.step].choices(state).map(c => priced(state, c));
}

export function renovationScore(state) {
  return Math.max(0, state.warmth * 8 + state.comfort * 6 + state.coins * 2 + state.wood * 2);
}

export function renovationEnding(state) {
  if (!state.done) return null;
  const score = renovationScore(state);
  const title = score >= 105 ? '夢幻暖屋' : score >= 90 ? '溫馨小屋' : score >= 70 ? '能住人的小屋' : '還是有點冷的小屋';
  const bits = [
    state.flags.fireplace ? '壁爐' : state.flags.stove ? '小暖爐' : null,
    state.flags.skylight ? '天窗' : state.flags.roofFixed ? '新屋頂' : null,
    state.flags.cat ? '小貓' : null,
    state.flags.neighbors ? '鄰居的笑聲' : null,
    state.flags.yogaCorner ? '瑜伽角' : null,
  ].filter(Boolean);
  return Object.freeze({
    title, score,
    text: `${title}（${score} 分）${bits.length ? `：${bits.join('、')}` : ''}。${score >= 90 ? 'Luna 說，這是她住過最暖的地方。' : 'Luna 說，再玩一次可以修得更好。'}`,
  });
}

// Choose one option: a new frozen state, or the same state when the choice is unknown,
// unaffordable, or the game is already over (a poor choice costs, it never blocks).
export function chooseRenovation(state, id) {
  if (state.done) return state;
  const choice = STEPS[state.step].choices(state).find(c => c.id === id);
  if (!choice || priced(state, choice).disabled) return state;
  const cost = choice.cost || {};
  const step = state.step + 1;
  return Object.freeze({
    step,
    coins: clamp(state.coins - (cost.coins || 0) + (choice.coins || 0), 0, 99),
    wood: clamp(state.wood - (cost.wood || 0) + (choice.wood || 0), 0, 99),
    warmth: clamp(state.warmth + (choice.warmth || 0), 0, 12),
    comfort: clamp(state.comfort + (choice.comfort || 0), 0, 12),
    flags: Object.freeze({ ...state.flags, ...(choice.flag ? { [choice.flag]: true } : {}) }),
    history: Object.freeze([...state.history, id]),
    message: choice.message,
    done: step >= STEPS.length,
  });
}

// What the panel and the venue draw: one view model, so neither reads the story data itself.
export function renovationView(state) {
  const ending = renovationEnding(state);
  return Object.freeze({
    step: state.step, steps: STEPS.length, done: state.done,
    prompt: state.done ? ending.text : STEPS[state.step].prompt,
    message: state.message,
    resources: `金幣 ${state.coins} · 木材 ${state.wood} · 溫暖 ${state.warmth} · 舒適 ${state.comfort}`,
    choices: renovationChoices(state),
    flags: state.flags, warmth: state.warmth, comfort: state.comfort,
    ending,
  });
}

// The owner play-levels.js holds for one visit: reset on entry, choose on a tap.
export function createRenovationGame() {
  let state = initialRenovation();
  return {
    reset() { state = initialRenovation(); return renovationView(state); },
    choose(id) {
      const next = chooseRenovation(state, id);
      const changed = next !== state;
      state = next;
      return { changed, view: renovationView(state) };
    },
    get view() { return renovationView(state); },
    get done() { return state.done; },
    get state() { return state; },
  };
}
