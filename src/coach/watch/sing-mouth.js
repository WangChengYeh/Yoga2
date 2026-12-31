// Singing lip-sync for Nightclub vocals (issue #2980, ChatGPT Luna J3b contract):
// - Works on current C9 GLB (mouthOpen + mouthClosed via mouth.js setSpeech).
// - When a model also carries J3b morph targets (viseme_ee, viseme_oh, viseme_ou, mouthSmile, mouthNarrow),
//   drives ONE single vowel viseme per syllable within ChatGPT's verified bounds and calls drawInCorners(coach)
//   once per frame to set mouthNarrow without ever accumulating weights or mixing unverified vowel combinations.
import { createMouthMotion, SYLLABLES_A_SECOND, CLOSE_SECONDS } from './mouth.js?v=0.21.3';

const PAUSE = /[，。、！？；：,.!?;:…\s「」『』（）()·—\-♪★]/;
const EXTRA = ['viseme_ee', 'viseme_oh', 'viseme_ou', 'mouthSmile'];
const LUNA_NORMAL = .45, LUNA_EMPHASIS = .60, OPEN_MOST = .8;
const LIMITS = Object.freeze({ viseme_ee: .55, viseme_oh: .85, viseme_ou: .85, mouthSmile: .48 });

// High-frequency Mandarin vocal characters grouped by dominant lip shape (fallback is 'aa' / mouthOpen).
const CHAR_OU = new Set([...'步舞住鼓呼吸酷獨路處駐足數術束素速訴出觸除初楚局舉聚句劇曲區去趣驅語雨宇羽遇育玉欲女綠律旅許續須需虛霧屋烏無午五物務誤悟嗚撲突途圖塗吐土兔奴怒努魯鹿露錄陸租組阻祖族蘇甦夫扶浮福伏服府撫附富副負婦付赴乎忽狐湖壺虎互戶護枯哭苦庫褲姑孤古股谷骨固故顧不補捕佈怖部木目牧幕慕墓暮讀毒賭肚度渡杜珠株諸豬竹逐燭主煮囑柱祝注助著鑄樹舒輸叔熟暑鼠屬述豎恕如儒乳入辱']);
const CHAR_OH = new Set([...'我落爍默動碰衝空控峰虹紅夢濃龍隆融容榮懂凍洞痛通童同銅統筒瞳總縱棕蹤宗鬆送宋頌風瘋豐楓封逢縫奉鳳捧朋棚彭蓬膨蒙盟萌猛孟翁嗡擁永泳勇湧詠喔哦噢歐偶藕嘔走奏驟搜瘦手首守受售壽獸秀休修羞朽繡宿透偷頭投豆斗抖逗鬥痘樓漏留流劉琉榴柳溜柔肉揉球求丘秋邱抽愁酬籌醜臭周洲州舟軸肘咒皺晝宙夠購構狗勾鉤溝扣叩口候後厚吼喉猴播撥波玻博搏脖泊伯柏薄破坡頗婆迫魄魔摩磨摸膜墨末莫漠沒佛錯搓措挫坐座做作左佐索鎖所縮梭拖托脫駝妥朵躲墮舵多奪羅螺蘿邏裸洛駱絡樂歌哥戈割格閣隔葛個各科顆棵柯咳殼渴可克刻客課呵喝禾和合盒河何荷核赫賀鶴惡餓額鵝俄']);
const CHAR_EE = new Set([...'霓一起停輕心聽屏氣激擊急集極及級寂記既季技際劑繼跡奇祈旗棋齊騎企啟汽棄器泣契機雞積基肌飢績西希稀息悉惜昔夕汐席習襲洗喜戲細系係隙你泥尼擬逆匿膩利梨璃離黎狸禮李里理裡哩力歷曆厲勵麗粒立例迷謎彌瀰密蜜覓秘泌米眯低滴堤敵笛迪滌底抵地弟帝遞第締梯踢提題蹄體替涕剃披批霹皮疲脾啤匹痞屁譬逼鼻筆比彼幣蔽弊斃閉必畢碧壁避臂依衣醫儀移遺宜疑姨怡椅倚以尾已乙藝意憶益翼譯異義議毅億易亦溢抑邑音陰因銀吟雲隱引飲印應影映硬迎營盈螢瑩贏鷹英櫻嬰精晶經驚睛景井警頸境鏡敬靜淨竟競徑勁清青傾氫情晴擎請慶親侵欽琴勤芹禽擒寢沁星興醒省性姓幸杏新辛欣薪馨信訊迅零靈鈴玲齡凌菱陵嶺領令另冰兵餅瓶評憑萍平坪蘋病並併彬濱賓繽頻貧瀕品聘拼敏民閩鳴明名銘冥瞑命寧凝檸釘丁叮盯頂鼎定訂錠廳汀亭庭廷蜓挺艇金今斤筋津緊錦謹僅進近盡禁晉浸燼真珍針偵貞診枕振震鎮陣趁稱撐臣沉陳晨塵襯辰深身伸申紳參神審嬸沈慎甚滲腎聲升生昇牲勝繩聖盛剩城誠成承程呈乘澄橙懲秤正爭睜掙徵蒸症整政證鄭飛非妃扉菲肥匪誹費廢肺沸吠威危微薇巍唯維圍違韋偉偽緯委萎衛未味畏胃謂慰蔚餵位為誰水睡稅瑞銳追墜綴吹垂錘槌脆翠粹碎歲穗遂隧隨雖綏髓推腿退褪堆隊對兌雷蕾淚類累擂壘內捏聶囁滅咩跌蝶疊碟貼鐵帖撇瞥別憋癟切茄且怯竊愜姐街皆階接揭節潔結傑捷截劫竭睫解界介借戒屆誡藉些歇蠍協斜邪諧鞋攜寫血洩謝卸屑械懈蟹耶椰爺葉頁業夜液曳掖腋也野冶給黑嘿悲碑卑杯背貝備倍輩焙培陪賠佩配沛妹魅美梅媒枚眉莓煤每鎂醉嘴最罪誒欸']);

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smoothstep = (e0, e1, x) => {
  const u = clamp((x - e0) / Math.max(1e-6, e1 - e0));
  return u * u * (3 - 2 * u);
};

/** Exact J3b corner contraction from tools/coach-glb/face-lab/jaw/inset.mjs. Apply once per frame after setSpeech & visemes. */
export function drawInCorners(coach) {
  coach?.traverse?.(mesh => {
    const d = mesh.morphTargetDictionary, weights = mesh.morphTargetInfluences;
    if (!weights || !Number.isInteger(d?.mouthNarrow)) return;
    const open = weights[d.mouthOpen] || 0, smile = 1 - (weights[d.mouthClosed] || 0);
    const rounded = Math.min(1, (weights[d.viseme_oh] || 0) + (weights[d.viseme_ou] || 0));
    // Rounded vowels supply their own contraction. Ee can still widen relative to aa.
    weights[d.mouthNarrow] = (1 - rounded) * Math.min(.96, Math.max(1.82 * open, .95 * smile));
  });
}

/** Classifies a Mandarin character or English syllable/word into one of J3b's four vowel shapes: aa | ee | oh | ou. */
export function vowelOf(token = '') {
  const s = String(token).trim();
  if (!s) return 'aa';
  if (/^[A-Za-z']+$/.test(s)) {
    const w = s.toLowerCase();
    if (/^(you|to|do|two|too|who|move|groove|boom|moon|blue|true|cool|smooth|tune|loop|zoom|bloom|room|pool|roof|soul|super)$/.test(w) || /(oo|ew|ue)/.test(w)) return 'ou';
    if (/^(oh|woah|go|no|so|yo|on|all|more|floor|glow|show|slow|flow|gold|hold|bold|cold|roll|pop|drop|rock|stop|yoga|over|open|home|zone|tone|phone)$/.test(w) || /(oa|aw|au|ow|or)/.test(w)) return 'oh';
    if (/(ee|ea|ie|ei)/.test(w) || /^(hey|yeah|we|me|be|he|she|see|feel|beat|sweet|street|queen|free|city|ready|spin|wink|ring|sing|bring|wing|thing|king|pink|blink|breath|breathe|peace|dream|beam|gleam|step|left|let|yes|every|energy|rhythm|lift|still|chill|thrill|this|is|in|it|with|live|give)$/.test(w)) return 'ee';
    if (/o/.test(w) && !/(ou|oi|oy)/.test(w)) return 'oh';
    if (/[iy]/.test(w) && !/(ai|ay|igh|ind|ine|ight|ime|ire|ive|y$)/.test(w)) return 'ee';
    return 'aa';
  }
  const ch = s[0];
  if (CHAR_OU.has(ch)) return 'ou';
  if (CHAR_OH.has(ch)) return 'oh';
  if (CHAR_EE.has(ch)) return 'ee';
  return 'aa';
}

/** Splits a lyric line into timed syllable cues with vowel shapes and emphasis markers. */
export function singSyllables(text = '') {
  const out = [];
  for (const part of String(text).match(/[A-Za-z']+|\d+|[^\sA-Za-z'\d]/gu) || []) {
    if (PAUSE.test(part)) {
      if (/[!！]/.test(part) && out.at(-1)?.voiced) out.at(-1).emphasis = true;
      out.push({ voiced: false, vowel: 'aa', emphasis: false, length: /[，、,\s·]/.test(part) ? .45 : .9 });
      continue;
    }
    if (/^[A-Za-z']+$/.test(part)) {
      const chunks = part.match(/[^aeiouy]*[aeiouy]+(?:[^aeiouy]*(?=$|[^aeiouy][aeiouy]))?/gi) || [part];
      for (const chunk of chunks) out.push({ voiced: true, vowel: vowelOf(chunks.length === 1 ? part : chunk), emphasis: false, length: 1 });
    } else if (/^\d+$/.test(part)) {
      for (const digit of part) out.push({ voiced: true, vowel: digit === '1' || digit === '7' ? 'ee' : digit === '2' || digit === '5' ? 'ou' : 'aa', emphasis: false, length: 1 });
    } else {
      out.push({ voiced: true, vowel: vowelOf(part), emphasis: false, length: 1 });
    }
  }
  return out;
}

function findCoachRoot(root) {
  if (!root) return null;
  if (root.userData?.yoga2CoachLook) return root;
  for (const child of root.children || []) {
    if (child.userData?.yoga2CoachLook) return child;
  }
  return root;
}

/**
 * Creates a singing lip-sync controller for a coach model (or stage group containing it).
 * Works cleanly on both production C9 GLB (mouthOpen + mouthClosed) and Luna J3b GLB
 * (+ viseme_ee, viseme_oh, viseme_ou, mouthSmile, mouthNarrow via drawInCorners).
 */
export function createSingingMouth(root) {
  const coach = findCoachRoot(root);
  const mouth = createMouthMotion(coach);
  const meshes = [];
  let hasVisemes = false, hasNarrow = false;
  coach?.traverse?.(mesh => {
    const d = mesh.morphTargetDictionary, w = mesh.morphTargetInfluences;
    if (!d || !w) return;
    if (Number.isInteger(d.mouthNarrow)) hasNarrow = true;
    const map = {};
    let any = false;
    for (const key of ['mouthOpen', 'mouthClosed', ...EXTRA]) {
      if (Number.isInteger(d[key])) { map[key] = d[key]; if (EXTRA.includes(key)) any = true; }
    }
    if (any || Number.isInteger(d.mouthOpen) || Number.isInteger(d.mouthNarrow)) {
      if (any) hasVisemes = true;
      meshes.push({ mesh, map, weights: w });
    }
  });
  const isLuna = (coach?.userData?.yoga2CoachLook === 'luna-soft-v1' && coach.userData.asset !== 'uploaded-glb') || hasNarrow;

  const clearExtras = () => {
    for (const { map, weights } of meshes) {
      for (const key of EXTRA) if (map[key] != null) weights[map[key]] = 0;
    }
  };
  const setChannel = (name, val) => {
    const v = clamp(val, 0, LIMITS[name] ?? 1);
    for (const { map, weights } of meshes) if (map[name] != null) weights[map[name]] = v;
  };
  const setOpen = (val) => {
    const v = clamp(val, 0, isLuna ? LUNA_EMPHASIS : OPEN_MOST);
    for (const { map, weights } of meshes) if (map.mouthOpen != null) weights[map.mouthOpen] = v;
    return v;
  };
  let closed = 1, lastT = null;
  const setClosed = (goal, t) => {
    const dt = lastT === null ? 0 : Math.max(0, Math.min(.25, t - lastT));
    lastT = t;
    const step = dt / CLOSE_SECONDS;
    closed = clamp(closed + Math.max(-step, Math.min(step, goal - closed)), 0, 1);
    for (const { map, weights } of meshes) if (map.mouthClosed != null) weights[map.mouthClosed] = closed;
  };

  let cachedText = null, cachedList = [], cachedTotal = 0;
  const getCues = text => {
    if (text === cachedText) return { list: cachedList, total: cachedTotal };
    cachedText = text;
    cachedList = singSyllables(text);
    cachedTotal = cachedList.reduce((s, c) => s + c.length, 0);
    return { list: cachedList, total: cachedTotal };
  };

  return {
    supported: mouth.supported,
    hasVisemes,
    hasNarrow,
    /**
     * Updates lip-sync for one frame.
     * @param {{ t?: number, speaking?: boolean, text?: string, lineStart?: number, lineEnd?: number, energy?: number|null, smile?: number }} opts
     */
    update({ t = 0, speaking = false, text = '', lineStart = 0, lineEnd = 0, energy = null, smile = 0 } = {}) {
      // 1. Always clear extra morph targets first so nothing ever accumulates across frames.
      clearExtras();
      const hasAudioGate = typeof energy === 'number' && Number.isFinite(energy);
      const energyGate = hasAudioGate ? smoothstep(.07, .24, energy) : 1;
      const elapsed = Math.max(0, t - lineStart);
      const active = Boolean(speaking && text && (!hasAudioGate || energyGate > .02));

      // 2. Drive base mouthOpen + mouthClosed via mouth.js setSpeech (preserves exact C9 & J3b contract).
      mouth.setSpeech(active, elapsed, text, t);

      let appliedOpen = 0;
      if (active) {
        const { list, total } = getCues(text);
        let cue = null, env = 0;
        if (list.length && total > 0) {
          const span = lineEnd > lineStart + .15 ? (lineEnd - lineStart) : total / SYLLABLES_A_SECOND;
          const pos = clamp(elapsed / span, 0, .9999) * total;
          let acc = 0;
          for (const c of list) {
            if (pos < acc + c.length) {
              cue = c;
              const u = (pos - acc) / c.length;
              env = c.voiced ? Math.sin(Math.PI * u) : 0;
              break;
            }
            acc += c.length;
          }
        }
        const loud = hasAudioGate ? (.68 + .48 * clamp(energy)) * energyGate : 1;
        const emphasis = Boolean(cue?.emphasis || (hasAudioGate && energy > .72));
        const openCap = isLuna ? (emphasis ? LUNA_EMPHASIS : LUNA_NORMAL) : OPEN_MOST;
        const vowel = cue?.vowel || 'aa';

        if (env <= 1e-4) {
          appliedOpen = setOpen(0);
        } else {
          // Single-vowel exclusivity: apply at most ONE viseme channel, keeping mouthOpen clean & within tested bounds.
          if (vowel === 'ee') {
            appliedOpen = setOpen(Math.min(openCap, openCap * .82 * env * loud));
            if (hasVisemes) setChannel('viseme_ee', LIMITS.viseme_ee * env * loud);
          } else if (vowel === 'oh') {
            appliedOpen = setOpen(Math.min(openCap, openCap * .88 * env * loud));
            if (hasVisemes) setChannel('viseme_oh', LIMITS.viseme_oh * env * loud);
          } else if (vowel === 'ou') {
            appliedOpen = setOpen(Math.min(openCap, openCap * .68 * env * loud));
            if (hasVisemes) setChannel('viseme_ou', LIMITS.viseme_ou * env * loud);
          } else {
            appliedOpen = setOpen(Math.min(openCap, openCap * env * loud));
          }
        }
        const goalClosed = !isLuna ? 0 : (appliedOpen > .01 ? .80 - .20 * appliedOpen / OPEN_MOST : 1);
        setClosed(goalClosed, t);
      } else {
        setOpen(0);
        setClosed(1, t);
        if (hasVisemes && smile > 0 && closed > .85) {
          // Sweet idol smile only when not singing a vowel (never mixed with viseme_ee / oh / ou).
          setChannel('mouthSmile', clamp(smile, 0, LIMITS.mouthSmile));
        }
      }

      // 3. Apply ChatGPT's J3b corner contraction once per frame after setSpeech & single-vowel weights.
      drawInCorners(coach);
    },
    reset() {
      clearExtras();
      mouth.setSpeech(false, 0, '', 0);
      closed = 1; lastT = null;
      for (const { map, weights } of meshes) {
        if (map.mouthOpen != null) weights[map.mouthOpen] = 0;
        if (map.mouthClosed != null) weights[map.mouthClosed] = 1;
      }
      drawInCorners(coach);
    },
  };
}
