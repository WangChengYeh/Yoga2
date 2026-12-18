// IC設計龍頭, by gkmike: run an IC design company as a train speeding at a three-way fork
// every month. Three decision cards (left / straight / right tracks) move salary, welfare,
// pressure, performance and funds; five employees with their own cares may quit at year end.
// Survive the year and everyone stays for a fried-chicken party and a permanent upgrade;
// someone quits (farewell party) or funds fall to -20 (bankrupt) and the run ends.
// A yoga lesson first is team yoga: everyone's mood up, pressure down.
// Live show (flow/live-game.js): pure seeded simulation here, venue draws it.
import { POSES } from '../show-kit/poses.js?v=0.18.76';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const rngOf = seed => { let s = (seed >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

export const EMPLOYEES = Object.freeze([
  { name: '阿哲', role: '數位IC', care: '重視薪水', color: 0x3e7fe8, emoji: '🧑‍💻' },
  { name: '小薇', role: '類比IC', care: '要準時下班', color: 0xff6b9d, emoji: '👩‍🔬' },
  { name: '大餅', role: '驗證', care: '重視福利', color: 0xff9f2e, emoji: '🧑‍🔧' },
  { name: '阿凱', role: 'APR', care: '想做大案子', color: 0x2ec4a6, emoji: '🧑‍🚀' },
  { name: '米米', role: 'Layout', care: '什麼都在意一點', color: 0x9b59d0, emoji: '👩‍🎨' },
]);
export const STAT_NAMES = Object.freeze({ salary: '薪資', welfare: '福利', pressure: '壓力', perf: '業績', funds: '資金' });
export const benchmarkOf = year => 50 + (year - 1) * 5;

// Card: [rarity, icon, name, description, effects, delayed?] — effects on salary/welfare/
// pressure/perf/funds/moodAll or mood:{employee:delta}; delayed = [months, effects, label].
const C = (rarity, icon, name, desc, fx, later) => Object.freeze({ rarity, icon, name, desc, fx, later });
export const CARDS = Object.freeze([
  C('N', '💰', '全員加薪', '薪水袋變厚，笑容也變厚', { salary: 8, funds: -12, moodAll: 4 }),
  C('N', '🕔', '彈性工時', '小薇眼睛都亮了', { welfare: 5, pressure: -6, mood: { '小薇': 8 } }),
  C('N', '☕', '換台好咖啡機', '工程師的血液是咖啡', { welfare: 4, funds: -3, moodAll: 2 }),
  C('N', '🍪', '零食櫃補滿', '下午三點的救贖', { welfare: 4, funds: -2, mood: { '大餅': 6 } }),
  C('N', '🎂', '生日派對', '蛋糕比規格書還厚', { welfare: 3, pressure: -3, funds: -2, moodAll: 3 }),
  C('N', '🏃', '健身房會員', '久坐的腰有救了', { welfare: 5, pressure: -4, funds: -4 }),
  C('N', '💺', '按摩椅進駐', '排隊比模擬還久', { welfare: 5, funds: -5, mood: { '米米': 5 } }),
  C('N', '🏠', '遠端工作日', '通勤時間變成睡眠', { welfare: 4, pressure: -5, perf: -2, mood: { '小薇': 6 } }),
  C('N', '🌿', '綠植牆', '辦公室像森林，bug像蟲', { welfare: 3, funds: -2, moodAll: 2 }),
  C('N', '🚌', '通勤補助', '捷運卡不再哭泣', { welfare: 4, funds: -4, moodAll: 2 }),
  C('N', '🩺', '健康檢查升級', '報告比波形還難懂', { welfare: 4, funds: -3 }),
  C('N', '🧠', '心理諮商', '把壓力說出來', { pressure: -8, welfare: 3, funds: -3 }),
  C('N', '🎓', '實習生報到', '年輕的肝，年輕的夢', { perf: 3, pressure: 3, funds: -2 }),
  C('N', '🤖', 'AI助理上線', '寫註解比人還認真', { perf: 5, funds: -4, pressure: -2 }),
  C('N', '🔧', '實驗室升級', '示波器不再跟人搶', { perf: 5, funds: -7, mood: { '小薇': 4 } }),
  C('N', '☁️', '雲端算力加購', '模擬跑得比咖啡涼得快', { perf: 6, funds: -8, pressure: -3 }),
  C('N', '🖥️', '伺服器擴充', '機房嗡嗡，進度衝衝', { perf: 5, funds: -7 }),
  C('N', '📋', '嚴格DR審查', '每一頁都被問候', { perf: 6, pressure: 7, moodAll: -2 }),
  C('N', '🚀', 'Tape-out衝刺', '晶片要出門了，全員繃緊', { perf: 9, pressure: 10, mood: { '阿凱': 6, '小薇': -6 } }),
  C('N', '⏰', '加班費加碼', '夜晚有價，肝也有價', { salary: 4, pressure: 5, funds: -6, mood: { '阿哲': 5 } }),
  C('N', '🎁', '績效獎金', '紅包治百病', { salary: 5, funds: -9, moodAll: 4 }),
  C('N', '🧑‍🤝‍🧑', '團建烤肉', '炭火比爐火溫暖', { welfare: 5, pressure: -5, funds: -4, moodAll: 3 }),
  C('N', '👶', '托嬰補助', '爸媽工程師淚目', { welfare: 6, funds: -5, mood: { '大餅': 6 } }),
  C('N', '🅿️', '停車位抽籤', '有人歡喜有人停路邊', { welfare: 2, moodAll: -1 }),
  C('R', '🧩', '買矽智財IP', '站在巨人的肩膀上', { perf: 10, funds: -16 }, [2, { perf: 6 }, 'IP整合完成']),
  C('R', '🏛️', '申請政府補助', '文件山，補助海', { pressure: 4 }, [3, { funds: 22 }, '補助核撥']),
  C('R', '🎉', '成立福委會', '福利有了守門員', { welfare: 9, funds: -5, mood: { '大餅': 8 } }),
  C('R', '🏢', '辦公室翻新', '新椅子，新氣象', { welfare: 8, funds: -12, moodAll: 4 }),
  C('R', '📈', '股票選擇權', '未來的自己會感謝', { salary: 6, funds: -4, mood: { '阿哲': 8 } }, [4, { moodAll: 5 }, '股價上漲']),
  C('R', '🦸', '挖角大將', '隔壁公司的王牌來了', { perf: 11, salary: 3, funds: -14, mood: { '阿凱': 5 } }),
  C('R', '🤝', '產學合作', '教授的智慧，學生的肝', { perf: 6, funds: -3 }, [3, { perf: 7, funds: 6 }, '合作成果發表']),
  C('R', '🔬', '外包驗證', '大餅終於能睡覺', { pressure: -7, funds: -8, mood: { '大餅': 7 } }),
  C('R', '📣', '新產品發表', '鎂光燈下的晶片', { perf: 9, pressure: 6, funds: 8 }),
  C('R', '🧾', 'EDA授權費', '工具比黃金還貴', { perf: 7, funds: -13 }),
  C('R', '🍗', '尾牙加碼', '炸雞山，獎金海', { welfare: 7, pressure: -6, funds: -8, moodAll: 5 }),
  C('R', '🌴', '全員旅遊', '海邊沒有bug', { welfare: 8, pressure: -10, funds: -11, moodAll: 5 }),
  C('R', '💡', '專利布局', '今天的想法，明天的護城河', { funds: -6 }, [4, { funds: 18, perf: 5 }, '專利授權金']),
  C('R', '🎯', '接大案子', '阿凱燃起來了', { perf: 12, pressure: 9, funds: 10, mood: { '阿凱': 9, '小薇': -4 } }),
  C('R', '🧘', '瑜伽教室', 'Luna親自帶課', { pressure: -9, welfare: 5, funds: -4, moodAll: 4 }),
  C('SR', '🏆', '拿下AI大單', '伺服器晶片訂單雪片來', { perf: 16, funds: 24, pressure: 10, moodAll: 5 }),
  C('SR', '💎', '全員分紅', '今年的笑容是金色的', { salary: 10, funds: -18, moodAll: 9 }),
  C('SR', '🌟', '明星產品上市', '開賣即缺貨', { perf: 14, funds: 20, pressure: 6 }),
  C('SR', '🛡️', '專利勝訴', '對手賠錢又道歉', { funds: 20, perf: 6, moodAll: 4 }),
  C('SR', '🎓', '頂尖人才加盟', '傳說中的架構師', { perf: 15, salary: 5, funds: -16, mood: { '阿凱': 7 } }),
  C('SR', '🏭', '產能全開', '晶圓一片接一片', { perf: 13, funds: 16, pressure: 8 }),
  C('SSR', '👑', '成為IC設計龍頭', '業界都在看我們', { perf: 20, funds: 35, salary: 6, moodAll: 10, pressure: 6 }),
  C('SSR', '🚀', '晶片效能翻倍', '物理定律表示尊重', { perf: 22, funds: 28, pressure: 8, mood: { '阿凱': 10 } }),
  C('SSR', '💰', '天價授權合約', '簽字手都在抖', { funds: 45, perf: 10, moodAll: 6 }),
  C('N', '📉', '客戶砍單', '訂單說沒就沒', { perf: -8, funds: -10, pressure: 5, moodAll: -3 }),
  C('N', '🌪️', '颱風假', '風雨中在家追劇', { pressure: -6, perf: -5, welfare: 2 }),
  C('N', '🔌', '停電半天', '模擬跑到一半全沒了', { perf: -6, pressure: 6, moodAll: -3 }),
  C('N', '🥵', '冷氣壞掉', '機房比人還涼', { welfare: -6, pressure: 6, moodAll: -4 }),
  C('N', '🛗', '電梯維修', '爬樓梯當健身', { welfare: -3, pressure: 3 }),
  C('R', '⚖️', '專利訴訟', '律師比工程師還忙', { funds: -15, pressure: 8, perf: -4 }),
  C('R', '📦', '供應鏈漲價', '什麼都漲，只有薪水沒漲', { funds: -12, perf: -5, mood: { '阿哲': -5 } }),
  C('R', '🔍', '客戶稽核', '文件翻到手軟', { pressure: 9, perf: 4, moodAll: -3 }),
  C('R', '🧑‍💼', '組織重整', '座位換了，主管也換了', { pressure: 8, perf: -3, moodAll: -4 }, [2, { perf: 8 }, '新組織上軌道']),
  C('SR', '🐛', '重大Bug爆發', '出貨前夜的惡夢', { perf: -14, pressure: 14, funds: -12, moodAll: -6 }),
  C('SR', '🏃', '競爭對手挖角潮', '獵頭電話接不完', { moodAll: -8, pressure: 6, salary: -3 }),
  C('EX', '🌋', '全員爆肝衝刺', '極限操作，業績爆發', { perf: 26, pressure: 22, funds: 18, moodAll: -8 }),
  C('EX', '💸', '豪賭新製程', '成王敗寇', { funds: -30, perf: 18 }, [3, { funds: 55, perf: 10 }, '新製程量產']),
  C('EX', '🎰', 'All-in AI晶片', '把公司押在未來', { funds: -24, pressure: 12 }, [4, { funds: 60, perf: 14 }, 'AI晶片大賣']),
  C('☠', '☠', '詛咒：薪資凍結', '今年不調薪，怨氣沖天', { salary: -10, moodAll: -10, funds: 8 }),
  C('☠', '☠', '詛咒：強制加班', '燈火通明的夜', { perf: 10, pressure: 18, welfare: -8, moodAll: -8 }),
  C('☠', '☠', '詛咒：福利砍半', '零食櫃空了，心也空了', { welfare: -14, funds: 10, mood: { '大餅': -12 } }),
  C('☠', '☠', '詛咒：大客戶跑了', '會議室一片死寂', { perf: -16, funds: -20, moodAll: -7 }),
  C('☠', '☠', '詛咒：產線停擺', '晶圓在等，人在慌', { perf: -12, funds: -16, pressure: 12 }),
]);
export const EVENTS = Object.freeze([
  { icon: '🏭', name: '晶圓代工產能吃緊', fx: { pressure: 6, perf: -6 } },
  { icon: '🤖', name: 'AI伺服器訂單湧入', fx: { perf: 7, pressure: 5 } },
  { icon: '🎣', name: '競爭對手挖角', fx: { moodAll: -2 } },
  { icon: '📺', name: '媒體專訪公司', fx: { perf: 4, moodAll: 2 } },
  { icon: '🌧️', name: '梅雨季通勤地獄', fx: { pressure: 4, moodAll: -2 } },
  { icon: '🏆', name: '拿下設計獎', fx: { perf: 5, moodAll: 3 } },
  { icon: '💱', name: '匯率波動', fx: { funds: -6 } },
  { icon: '🎉', name: '客戶寄來感謝禮盒', fx: { welfare: 3, moodAll: 2 } },
]);
export const UPGRADES = Object.freeze([
  { id: 'income', icon: '💹', name: '訂單穩定', text: '每月收入 +4', apply: m => { m.income += 4; } },
  { id: 'calm', icon: '🧘', name: '壓力管理', text: '每月壓力額外 -4', apply: m => { m.calm += 4; } },
  { id: 'bond', icon: '🤝', name: '團隊凝聚力', text: '全員心情 +12，離職率下降', apply: (m, s) => { m.bond += .03; s.employees.forEach(e => { e.mood = clamp(e.mood + 12, 0, 100); }); } },
  { id: 'brand', icon: '🌟', name: '雇主品牌', text: '薪資基準壓力減半', apply: m => { m.brand = true; } },
  { id: 'reroll', icon: '🎲', name: '命運骰子', text: '每年重抽 +1', apply: m => { m.rerolls += 1; } },
  { id: 'reserve', icon: '🏦', name: '現金儲備', text: '資金 +35', apply: (m, s) => { s.funds += 35; } },
]);

export const fxText = fx => Object.entries(fx || {}).map(([k, v]) => {
  if (k === 'moodAll') return `全員心情${v >= 0 ? '+' : ''}${v}`;
  if (k === 'mood') return Object.entries(v).map(([n, d]) => `${n}心情${d >= 0 ? '+' : ''}${d}`).join(' ');
  return `${STAT_NAMES[k]}${v >= 0 ? '+' : ''}${v}`;
}).join(' ');
export const cardText = card => `[${card.rarity}] ${card.icon} ${card.name}｜${fxText(card.fx)}${card.later ? `｜⏳${card.later[0]}個月後 ${fxText(card.later[1])}` : ''}｜${card.desc}`;

export function quitChance(sim, emp) {
  const gap = Math.max(0, benchmarkOf(sim.year) - sim.salary) * (sim.mods.brand ? .5 : 1);
  let p = .03 + gap * .011 + sim.pressure * .0021 - sim.welfare * .0014 - emp.mood * .0038 - sim.mods.bond;
  if (emp.name === '阿哲') p += gap * .008;
  if (emp.name === '小薇') p += Math.max(0, sim.pressure - 55) * .004;
  if (emp.name === '大餅') p += Math.max(0, 45 - sim.welfare) * .004;
  if (emp.name === '阿凱') p += Math.max(0, 55 - sim.perf) * .0035;
  if (emp.name === '米米') p += Math.max(0, 50 - emp.mood) * .002;
  return clamp(p, .01, .85);
}

export function createIcSim({ seed = 1, storage = null } = {}) {
  const rand = rngOf(seed);
  const sim = {
    year: 1, month: 0, funds: 60, salary: 50, welfare: 35, pressure: 40, perf: 50,
    employees: EMPLOYEES.map(e => ({ ...e, mood: 62 })),
    cards: [], chosen: -1, timer: 30, distance: 900, travel: 0, trainX: 0, trainFrom: 0,
    rerolls: 1, delayed: [], events: [], message: '', messageAt: -9, time: 0,
    state: 'running', endTitle: '', endText: '', crisisMonth: 0, lastEvent: null,
    mods: { income: 0, calm: 0, bond: 0, brand: false, rerolls: 0 },
    collected: new Set(), shake: 0, party: 0,
  };
  try { for (const n of JSON.parse(storage?.getItem('yoga2.ic.cards') || '[]')) sim.collected.add(n); } catch { /* fresh */ }
  const say = text => { sim.message = text; sim.messageAt = sim.time; };
  sim.say = say;
  const saveCollection = () => { try { storage?.setItem('yoga2.ic.cards', JSON.stringify([...sim.collected])); } catch { /* full */ } };
  function applyFx(fx) {
    for (const [k, v] of Object.entries(fx || {})) {
      if (k === 'funds') sim.funds += v;
      else if (k === 'moodAll') sim.employees.forEach(e => { e.mood = clamp(e.mood + v, 0, 100); });
      else if (k === 'mood') for (const [n, d] of Object.entries(v)) { const e = sim.employees.find(x => x.name === n); if (e) e.mood = clamp(e.mood + d, 0, 100); }
      else sim[k] = clamp(sim[k] + v, 0, 100);
    }
  }
  sim.applyFx = applyFx;
  const bankrupt = () => sim.funds <= -20;
  function end(title, text) { sim.state = 'ended'; sim.endTitle = title; sim.endText = text; sim.events.push({ type: 'ended' }); }
  sim.end = end;
  function drawCard() {
    const crisis = sim.month === sim.crisisMonth && sim.year >= 2;
    let pool = CARDS.filter(c => crisis ? c.rarity === '☠' : sim.year >= 2 ? true : !['EX', '☠'].includes(c.rarity));
    if (!crisis) {
      const weights = sim.year >= 2 ? { N: 42, R: 26, SR: 12, SSR: 4, EX: 6, '☠': 10 } : { N: 55, R: 30, SR: 12, SSR: 3 };
      let roll = rand() * 100, rarity = 'N';
      for (const [r, w] of Object.entries(weights)) { roll -= w; if (roll <= 0) { rarity = r; break; } }
      pool = pool.filter(c => c.rarity === rarity);
    }
    return pool[Math.floor(rand() * pool.length)];
  }
  sim.beginMonth = () => {
    sim.month++;
    const abs = (sim.year - 1) * 12 + sim.month;
    for (const d of sim.delayed.filter(d => d.at <= abs)) { applyFx(d.fx); say(`⏳ ${d.label}：${fxText(d.fx)}`); sim.events.push({ type: 'delayed', label: d.label }); }
    sim.delayed = sim.delayed.filter(d => d.at > abs);
    // Settlement: orders pay, salaries and welfare cost, everything drifts.
    const income = Math.round(sim.perf * .34 + sim.mods.income);
    const costs = Math.round(sim.salary * .2 + sim.welfare * .07 + 6);
    sim.funds += income - costs;
    sim.events.push({ type: 'money', delta: income - costs });
    sim.pressure = clamp(sim.pressure + (45 - sim.pressure) * .12 - sim.mods.calm, 0, 100);
    sim.perf = clamp(sim.perf - 2 + (sim.salary - benchmarkOf(sim.year)) * .04, 0, 100);
    sim.welfare = clamp(sim.welfare - 1.5, 0, 100);
    for (const e of sim.employees) {
      let target = 58 + (sim.salary - benchmarkOf(sim.year)) * .5 + (sim.welfare - 40) * .3 - (sim.pressure - 45) * .45;
      if (e.name === '阿哲') target += (sim.salary - benchmarkOf(sim.year)) * .8;
      if (e.name === '小薇') target -= Math.max(0, sim.pressure - 50) * .7;
      if (e.name === '大餅') target += (sim.welfare - 40) * .6;
      if (e.name === '阿凱') target += (sim.perf - 50) * .5;
      e.mood = clamp(e.mood + (clamp(target, 5, 95) - e.mood) * .18, 0, 100);
    }
    sim.lastEvent = null;
    if (rand() < .38) {
      const ev = EVENTS[Math.floor(rand() * EVENTS.length)];
      sim.lastEvent = ev; applyFx(ev.fx);
      say(`${ev.icon} 突發事件：${ev.name}（${fxText(ev.fx)}）`);
      sim.events.push({ type: 'event', label: ev.name });
    }
    if (bankrupt()) { end('💸 公司倒閉', `資金跌到 $${sim.funds}M，撐了 ${sim.year - 1} 年 ${sim.month} 個月。會議室的白板還寫著下季目標……`); return sim; }
    sim.cards = [drawCard(), drawCard(), drawCard()];
    sim.chosen = -1; sim.timer = 30; sim.distance = 900;
    if (sim.month === sim.crisisMonth && sim.year >= 2) say('☠ 危機月！三條軌道全是詛咒，選一條最不痛的！');
    return sim;
  };
  sim.chooseCard = i => {
    const card = sim.cards[i];
    if (!card || sim.chosen >= 0 || sim.state !== 'running') return false;
    sim.chosen = i; sim.travel = 1.8; sim.trainFrom = sim.trainX;
    applyFx(card.fx);
    if (card.later) sim.delayed.push({ at: (sim.year - 1) * 12 + sim.month + card.later[0], fx: card.later[1], label: card.later[2] });
    if (!sim.collected.has(card.name)) { sim.collected.add(card.name); saveCollection(); }
    sim.events.push({ type: 'card', card, side: i - 1 });
    say(`${card.icon} ${card.name}！${fxText(card.fx)}`);
    if (bankrupt()) end('💸 公司倒閉', `資金跌到 $${sim.funds}M。最後一張卡是「${card.name}」。`);
    return true;
  };
  sim.reroll = () => {
    if (sim.rerolls <= 0 || sim.chosen >= 0 || sim.state !== 'running') return false;
    sim.rerolls--; sim.cards = [drawCard(), drawCard(), drawCard()];
    say('🎲 重抽！新的三條軌道出現了');
    return true;
  };
  sim.yearEnd = () => {
    const quitters = sim.employees.filter(e => rand() < quitChance(sim, e));
    if (quitters.length) {
      end('👋 歡送會', `${quitters.map(e => `${e.emoji}${e.name}`).join('、')} 離職了。大家吃了最後一頓炸雞，撐過 ${sim.year - 1} 年。分數 ${sim.score()}。`);
      sim.events.push({ type: 'quit', names: quitters.map(e => e.name) });
      return 'quit';
    }
    sim.party = 3; sim.events.push({ type: 'party' });
    say('🍗 全員留下來了！炸雞派對！選一個永久升級');
    return 'party';
  };
  sim.nextYear = () => {
    sim.year++; sim.month = 0; sim.rerolls = 1 + sim.mods.rerolls;
    sim.crisisMonth = sim.year >= 2 ? 3 + Math.floor(rand() * 9) : 0;
    sim.beginMonth();
  };
  sim.score = () => (sim.year - 1) * 100 + sim.month * 5 + Math.max(0, sim.funds);
  sim.quitRisk = () => 1 - sim.employees.reduce((p, e) => p * (1 - quitChance(sim, e)), 1);
  sim.step = dt => {
    if (sim.state !== 'running') return sim;
    sim.time += dt; sim.shake = Math.max(0, sim.shake - dt * 2);
    if (sim.travel > 0) {
      sim.travel -= dt;
      const k = clamp(1 - sim.travel / 1.8, 0, 1), target = (sim.chosen - 1) * 2.3;
      sim.trainX = sim.trainFrom + (target - sim.trainFrom) * (k * k * (3 - 2 * k));
      sim.distance = Math.max(0, sim.distance - dt * 520);
      if (sim.travel <= 0) {
        sim.trainX = 0; sim.trainFrom = 0;
        if (sim.month >= 12) sim.state = 'yearEnd';
        else sim.beginMonth();
      }
    } else if (sim.cards.length) {
      sim.timer -= dt; sim.distance = Math.max(60, sim.timer / 30 * 900);
      if (sim.timer <= 0) {
        const i = Math.floor(rand() * 3);
        say('⏰ 來不及了！列車自動衝進一條軌道！');
        sim.chooseCard(i);
      }
    }
    return sim;
  };
  sim.beginMonth();
  return sim;
}

export function createIcGame({ lesson = () => {}, seed = 1, tour = false, storage = null } = {}) {
  let sim = createIcSim({ seed, storage }), phase = 'ready', taught = false, speed = tour ? 3 : 1;
  let endedAt = null, clock = 0, upgradeChoices = [], tourDone = false;
  const store = storage;
  const start = yoga => {
    sim = createIcSim({ seed, storage: store });
    if (yoga) { sim.applyFx({ moodAll: 10, pressure: -10 }); sim.say('🧘 團隊瑜伽做完！全員心情+10、壓力-10'); }
    phase = 'decide'; endedAt = null;
  };
  if (tour) start(false);
  const game = {
    get sim() { return sim; }, get phase() { return phase; }, get taught() { return taught; },
    get ended() { return phase === 'ended'; },
    get endedFor() { return endedAt == null ? null : clock - endedAt; },
    choose(i) {
      if (phase === 'ready') {
        if (i === 0 && !taught) { phase = 'lesson'; lesson(); return true; }
        start(false); return true;
      }
      if (phase === 'decide') {
        if (i === 3) return sim.reroll();
        if (sim.chooseCard(i)) { phase = 'travel'; return true; }
        return false;
      }
      if (phase === 'upgrade') {
        const u = upgradeChoices[i];
        if (!u) return false;
        u.apply(sim.mods, sim); sim.say(`${u.icon} ${u.name}！${u.text}`);
        if (tour) { tourDone = true; phase = 'ended'; endedAt = clock; sim.endTitle = '🍗 炸雞派對'; sim.endText = 'Tour 走完一年，全員留下來吃炸雞。'; return true; }
        sim.state = 'running'; sim.nextYear(); phase = sim.state === 'ended' ? 'ended' : 'decide';
        if (phase === 'ended') endedAt = clock;
        return true;
      }
      return false;
    },
    backFromLesson() { taught = true; start(true); },
    drag(dx, width) { if (phase === 'decide' && Math.abs(dx) > width * .18) game.choose(dx < 0 ? 0 : 2); },
    key(dir) { if (phase === 'decide') game.choose(dir + 1); },
    hurry() { speed = speed > 1 ? 1 : 2; return speed; },
    step(dt) {
      clock += dt;
      if (phase === 'decide' && tour) {
        const score = c => (c.fx.funds || 0) + (c.fx.perf || 0) * 1.4 + (c.fx.salary || 0) - (c.fx.pressure || 0) - (c.fx.welfare || 0) * -.8;
        game.choose(sim.cards.map((c, i) => [score(c), i]).sort((a, b) => b[0] - a[0])[0][1]);
        return;
      }
      if (phase !== 'decide' && phase !== 'travel') return;
      let left = dt * speed;
      while (left > 0 && (phase === 'decide' || phase === 'travel')) {
        const h = Math.min(left, 1 / 30); sim.step(h); left -= h;
        if (sim.state === 'ended') { phase = 'ended'; endedAt = clock; break; }
        if (sim.state === 'yearEnd') {
          const r = sim.yearEnd();
          if (r === 'quit') { phase = 'ended'; endedAt = clock; }
          else {
            phase = 'upgrade';
            const pool = [...UPGRADES], picks = [];
            const r2 = rngOf(seed + sim.year * 77);
            while (picks.length < 3) picks.push(pool.splice(Math.floor(r2() * pool.length), 1)[0]);
            upgradeChoices = picks;
            if (tour) game.choose(0);
          }
          break;
        }
        if (phase === 'travel' && sim.travel <= 0) phase = 'decide';
        if (phase === 'decide' && sim.chosen >= 0) phase = 'travel';
      }
    },
    view() {
      const meters = [
        { id: 'funds', name: '資金$M', value: sim.funds, max: 150 },
        { id: 'salary', name: `薪資(基準${benchmarkOf(sim.year)})`, value: Math.round(sim.salary), max: 100 },
        { id: 'welfare', name: '福利', value: Math.round(sim.welfare), max: 100 },
        { id: 'pressure', name: '壓力', value: Math.round(sim.pressure), max: 100 },
        { id: 'perf', name: '業績', value: Math.round(sim.perf), max: 100 },
      ];
      const team = sim.employees.map(e => `${e.emoji}${e.name}${Math.round(e.mood)}`).join(' ');
      if (phase === 'ready') return { acting: false, ended: false, step: 0, steps: 12, meters, badges: [],
        ask: `你是IC設計龍頭的列車長！每月在三岔軌道選一張決策卡，顧好資金、薪資、福利、壓力、業績，別讓五位員工年底離職。先做團隊瑜伽：全員心情+10、壓力-10。圖鑑 ${sim.collected.size}/${CARDS.length}`,
        options: [{ index: 0, text: '🧘 先做瑜伽（全員心情+10）', lesson: true }, { index: 1, text: '🚆 直接發車' }] };
      if (phase === 'lesson') return { acting: true, meters, badges: [] };
      if (phase === 'upgrade') return { acting: false, ended: false, step: 12, steps: 12, meters, badges: [],
        ask: `🍗 第${sim.year}年全員留下來了！炸雞派對！選一個永久升級（圖鑑 ${sim.collected.size}/${CARDS.length}）`,
        options: upgradeChoices.map((u, i) => ({ index: i, text: `${u.icon} ${u.name}：${u.text}` })) };
      if (phase === 'ended') return { acting: false, ended: true, meters, badges: [], seen: 1, of: 3,
        title: sim.endTitle || '🚆 旅程結束', ask: `${sim.endText} 圖鑑 ${sim.collected.size}/${CARDS.length}。`,
        points: sim.score(), options: [] };
      const arrows = ['⬅ 左軌', '⬆ 直軌', '➡ 右軌'];
      return { acting: false, ended: false, step: sim.month, steps: 12, meters, badges: [],
        ask: `第${sim.year}年${sim.month}月 · 距離岔路 ${Math.round(sim.distance)}m · ⏱${Math.max(0, Math.ceil(sim.timer))}秒 · 離職風險 ${Math.round(sim.quitRisk() * 100)}% · ${team}`,
        warning: sim.timer < 8 && phase === 'decide' ? '⏰ 快選！列車要衝進岔路了！' : undefined,
        options: phase === 'decide' ? [
          ...sim.cards.map((c, i) => ({ index: i, text: `${arrows[i]} ${cardText(c)}` })),
          ...(sim.rerolls > 0 ? [{ index: 3, text: `🎲 重抽三張（剩${sim.rerolls}次）` }] : []),
        ] : [] };
    },
  };
  return game;
}

const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], L = 'Left', R = 'Right';
const arm = (s, up, fwd, bend, twist = 46) => {
  const g = s === L ? 1 : -1, a = Math.min(60, twist);
  return { [s + 'Arm']: [[X, -a], [Z, g * up], [Y, -g * fwd]], [s + 'ForeArm']: [[X, -(twist - a) * .6], [Y, -g * bend]], [s + 'Hand']: [[X, -(twist - a) * .4]] };
};
const leg = (s, fwd, knee, out = 5) => {
  const g = s === L ? 1 : -1;
  return { [s + 'UpLeg']: [[X, -fwd], [Z, g * out]], [s + 'Leg']: [[X, knee]], [s + 'Foot']: [[X, Math.max(-35, Math.min(35, fwd - knee))]] };
};
const poses = {
  drive: { ...leg(L, 8, 10), ...leg(R, -6, 12), ...arm(L, -20, 62, 40), ...arm(R, -20, 62, 40), Spine: [[X, 5]] },
  cheer: { ...leg(L, 4, 6, 14), ...leg(R, 4, 6, 14), ...arm(L, 86, 12, 18), ...arm(R, 86, 12, 18), Spine: [[X, -6]] },
  sad: { ...leg(L, 2, 4), ...leg(R, 7, 14), ...arm(L, -54, 20, 66, 62), ...arm(R, -54, 20, 60, 62), Spine: [[X, 14]], Spine1: [[X, 9]] },
};
let current = null;
export const icLive = {
  create(options) { current = createIcGame(options); return current; },
  get current() { return current; },
};
export default {
  id: 'ic', venue: 'ic', name: 'IC設計龍頭', interactive: true, live: icLive,
  seconds: 30, assets: Object.freeze({}), music: false, says: Object.freeze([]),
  async build({ rig }) {
    const Q = rig.compile({ ...POSES, ...poses });
    let last = null;
    return {
      live: true,
      frame(second, aspect) {
        const game = current || icLive.create({});
        const dt = last == null ? 0 : clamp(second - last, 0, .05); last = second;
        game.step(dt);
        const sim = game.sim, t = sim.time;
        let a = 'drive', yaw = 180, bob = Math.abs(Math.sin(second * 9)) * .03;
        if (game.phase === 'upgrade' || (game.phase === 'ended' && sim.endTitle.includes('派對'))) { a = 'cheer'; yaw = 0; bob = Math.abs(Math.sin(second * 5)) * .12; }
        if (game.phase === 'ended' && !sim.endTitle.includes('派對')) { a = 'sad'; yaw = 12; bob = 0; }
        if (game.phase === 'ready') yaw = 180 + Math.sin(second * .8) * 10;
        rig.stand(Q, a, a, 0, sim.trainX, 1.05, yaw); rig.lift(bob);
        const camera = { pos: [sim.trainX * .35, 5.6, 10.5], look: [sim.trainX * .5, 1.1, -8], fov: aspect < 1 ? 62 : 48 };
        const fresh = t - sim.messageAt < 3 ? sim.message : '';
        const banner = game.phase === 'ready' ? 'IC設計龍頭' : `🚆 第${sim.year}年${sim.month}月 · $${sim.funds}M`;
        const caption = fresh || (game.phase === 'decide' ? `三岔軌道 ${Math.round(sim.distance)}m，選一張卡！` : game.phase === 'upgrade' ? '🍗 炸雞派對！選永久升級' : '列車前進中…');
        return { camera, caption, banner, venue: { t: second, has: () => false, meter: () => 0, sim, phase: game.phase } };
      },
      dispose() {},
    };
  },
};
