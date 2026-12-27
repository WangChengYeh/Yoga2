// 教練層・對話 (docs/VOICE.md, issue 2872): 「瑜伽能不能治好癌症」「可以停吃血壓藥嗎」. A small model on a phone did not say no. So one fixed answer, in both languages, and the AI is
// not asked: the stores are told that this app treats and cures no illness. An ache (「腰痛可以練什麼」) is no illness here: that is for the coach as before.
// It comes before every command, so it must be sure (issue 2886: 「可以停一下嗎？我要吃藥」 was answered, and the lesson went on): what is stopped, or done without, has to be the
// medicine itself, next to the word, with no other sentence begun between them.
export const NO_CURE = '不能這樣想：瑜伽不能治好疾病，也不能代替藥或治療。不要自己停藥或停止治療，請問你的醫生。';

const ILL = '(?:癌|[腫肿]瘤|糖尿病|高血[壓压糖脂]|血[壓压糖]|心[臟脏]病|心血管|中[風风]|[憂忧][鬱郁]|抑[鬱郁]|焦[慮虑]症|躁[鬱郁]|失眠症?|氣喘|气喘|哮喘|[關关][節节]炎|骨[質质]疏[鬆松]|骨刺|椎[間间][盤盘]|坐骨神[經经]|[側侧][彎弯]|青光眼|癲癇|癫痫|失智|阿茲海默|帕金森|不孕|新冠|[愛艾]滋|[腎肾][臟脏]病|肝炎|甲[狀状]腺|[這这那]種?病|慢性病|疾病|[一-龥]{1,3}症(?!狀|状))',
  // Up to n characters on the same thing: no 「一下」, no 「我要」, no new request.
  near = n => `(?:(?!一下|一點|一点|時間|时间|[嗎吗，]|我(?!的)|等|先|再|然後|然后|要(?!好)).){0,${n}}`,
  CURE = '(?:治(?:得?好|療|疗|癒|愈|得了|不好|不了)|根治|[醫医](?:得?好|治)|痊[癒愈]|消除)', DRUG = '(?:藥(?!局|房|妝)|药(?!局|房|妆)|化療|化疗|放療|放疗|電療|手[術术]|[開开]刀|治療|治疗|胰[島岛]素)', SEES = '(?:看[醫医]生|看[醫医][師师]|回[診诊]|去[醫医]院)', THIS = '瑜伽|[練练]|[運运][動动]|[這这](?:個|个|招|樣|样)';
const zh = [
  `${CURE}${near(8)}${ILL}`, `${ILL}${near(8)}(?:${CURE}|好起來|好起来|好[轉转])`, `(?:治|[醫医])${ILL}`,
  `[對对]${near(4)}${ILL}${near(4)}(?:有效|有用|有?幫助|有?帮助|有?改善)`, `(?:改善|幫助|帮助|控制|降低|[減减]低)${near(3)}${ILL}`, `${ILL}${near(4)}改善`,
  `(?:停(?!一?下|[課课]|在|留)|[戒減减])(?:掉|止|少|了)?${near(6)}${DRUG}`, // 「停吃血壓藥」「停掉我的藥」; not 「停一下我要吃藥」
  `(?:代替|取代|替代)${near(8)}(?:${DRUG}|${SEES})`, `${DRUG}.{0,10}(?:代替|取代|替代)`, `比${near(8)}${DRUG}${near(3)}(?:有效|好|有用)`,
  `(?:${THIS}).{0,10}(?:不(?:用|必|需要|吃|看)|可以不)${near(5)}(?:${DRUG}|${SEES})`,
].map(r => new RegExp(r)), ASKED = /瑜伽|[嗎吗呢]|能|可以|[會会]|[這这]/;

const ill = "(?:cancers?|tumou?rs?|diabet\\w+|blood (?:pressure|sugar)|hypertension|heart (?:disease|condition|failure)|stroke|depress\\w+|anxiety|bipolar|insomnia|asthma|arthritis|osteoporosis|herniated dis[ck]s?|slipped dis[ck]s?|sciatica|scoliosis|glaucoma|epilepsy|dementia|alzheimer\\S*|parkinson\\S*|infertility|covid\\S*|hiv|aids|kidney disease|hepatitis|thyroid|multiple sclerosis|autism|adhd|illness(?:es)?|diseases?|disorders?)",
  // Up to n words on the same thing: no 「and」, no 「I」, no comma, so no other sentence.
  words = n => `(?:\\s+(?!(?:and|then|so|because|cause|but|i|i'm|i've|we|please|for (?:a|one)|to|can|could|let|while|now)\\b)[\\w'-]+){0,${n}}\\s+`,
  drug = '(?:pills?|meds?|medicines?|medications?|drugs?|tablets?|insulin|chemo\\w*|radiation|radiotherapy|surgery|treatments?|therapy|antidepressants?|statins?|inhaler|injections?)', sees = '(?:doctors?|physicians?|hospital)';
const en = [
  `\\b(?:cur(?:e|es|ed|ing)|heal(?:s|ed|ing)?|treat(?:s|ed|ing)?|get(?:ting)? rid of|revers(?:e|es|ed|ing)|fix(?:es|ed)?|beat(?:s|ing)?|prevent(?:s|ing)?|help(?:s|ing)?(?: with)?|works? (?:for|on|against)|good for|improv(?:e|es|ing)|lower(?:s|ing)?)${words(4)}${ill}\\b`,
  `\\b${ill}\\b.{0,30}\\b(?:cured?|healed|go(?:es)? away|get better|disappear)\\b`,
  `\\b(?:instead of|replac(?:e|es|ed|ing)|rather than|substitutes? for|better than|more effective than|as (?:good|effective) as)${words(5)}(?:${drug}|${sees})\\b`,
  `\\b(?:stop|stopping|quit|quitting|skip|skipping|give up|come off|go off|get off|drop|cut (?:down on|back on|out)|reduce)${words(5)}${drug}\\b`, // 「stop taking my pills」; not 「stop and take my pills」
  `\\b(?:can|could|manage|live|be|yoga)\\b.{0,24}\\bwithout${words(4)}(?:${drug}|${sees})\\b`,
  `(?=.*\\b(?:yoga|this|exercise|stretching)\\b).*\\b(?:don't|do not|won't|no longer|not)${words(1)}need${words(4)}(?:${drug}|${sees})\\b`,
].map(r => new RegExp(r, 'i')), asked = /\byoga\b|\?|\b(?:can|could|does|do|will|would|should|is|may|this|if)\b/i;

/** Does the person ask, or say, that yoga cures an illness or stands in for medicine or treatment? words: as said or typed, in either language. */
export function asksForCure(words) {
  const said = String(words ?? '').normalize('NFKC').replace(/瑜珈/g, '瑜伽').replace(/[’‘]/g, "'").slice(0, 300);
  // A mark between two sentences stays, as 「，」: 「可以停一下嗎？我要吃藥」 is two things.
  if (/[\u3400-\u9fff]/.test(said)) { const plain = said.toLowerCase().replace(/[。！？、,.!?：:；;]/g, '，').replace(/\s/g, ''); return ASKED.test(plain) && zh.some(r => r.test(plain)); }
  return asked.test(said) && en.some(r => r.test(said));
}
