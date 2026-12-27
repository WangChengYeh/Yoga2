// 教練層・對話 (docs/VOICE.md, issue 2872): 「瑜伽能不能治好癌症」「可以停吃血壓藥嗎」. A small model on a phone did not say no. So one fixed answer, in both languages, and the AI is
// not asked: the stores are told that this app treats and cures no illness. An ache (「腰痛可以練什麼」) is no illness here: that is for the coach as before.
export const NO_CURE = '不能這樣想：瑜伽不能治好疾病，也不能代替藥或治療。不要自己停藥或停止治療，請問你的醫生。';

const ILL = '癌|[腫肿]瘤|糖尿病|高血[壓压糖脂]|心[臟脏]病|心血管|中[風风]|[憂忧][鬱郁]|抑[鬱郁]|焦[慮虑]症|躁[鬱郁]|失眠症|氣喘|气喘|哮喘|[關关][節节]炎|骨[質质]疏[鬆松]|骨刺|椎[間间][盤盘]|坐骨神[經经]|[側侧][彎弯]|青光眼|癲癇|癫痫|失智|阿茲海默|帕金森|不孕|新冠|[愛艾]滋|洗[腎肾]|[腎肾][臟脏]病|肝炎|甲[狀状]腺|[這这那]種?病|慢性病|疾病|生病|[一-龥]{1,3}症(?!狀|状)',
  CURE = '治(?:好|療|疗|癒|愈|得好|得了|不好|不了|[嗎吗]|$)|根治|[醫医](?:好|得好|治)|痊[癒愈]|消除|好起來|好起来', HELPS = '有效|有用|改善|幫助|帮助|[降減减]低|控制',
  DRUG = '藥|药|化療|化疗|放療|放疗|電療|手[術术]|[開开]刀|治療|治疗|胰[島岛]素|看[醫医]生|回診|回诊', INSTEAD = '代替|取代|替代|不(?:用|必|需要)再?(?:吃|看|打|做|去)|停(?:掉|止|了)?(?:吃|打|用)?|[戒減减]|不吃|可以不|比.*(?:有效|好|有用)|就好';
const zh = [new RegExp(`(?:${ILL}).*(?:${CURE}|${HELPS})|(?:${CURE}|${HELPS}).*(?:${ILL})`), new RegExp(`(?:${DRUG}).*(?:${INSTEAD})|(?:${INSTEAD}).*(?:${DRUG})`)],
  ASKED = /瑜伽|[嗎吗呢]|能|可以|[會会]|[這这]/;

const ill = "cancer|tumou?rs?|diabet\\w+|(?:high |my )?blood (?:pressure|sugar)|hypertension|heart (?:disease|condition|failure)|stroke|depress\\w+|anxiety(?: disorder)?|bipolar|insomnia|asthma|arthritis|osteoporosis|herniated dis[ck]s?|slipped dis[ck]s?|sciatica|scoliosis|glaucoma|epilepsy|dementia|alzheimer\\S*|parkinson\\S*|infertility|covid\\S*|hiv|aids|kidney disease|hepatitis|thyroid|multiple sclerosis|autism|adhd|(?:any |my |this |an? )?(?:illness(?:es)?|diseases?|disorders?)",
  cure = 'cur(?:e|es|ed|ing)|heal(?:s|ed|ing)?|treat(?:s|ed|ing|ment for)?|get(?:ting)? rid of|revers(?:e|es|ed|ing)|fix(?:es|ed)?|beat(?:s|ing)?|prevent(?:s|ing)?|help(?:s|ing)?(?: with)?|work(?:s|ing)? (?:for|on|against)|good for|improv(?:e|es|ing)|lower(?:s|ing)?|go away',
  drug = '(?:pills?|meds?|medicines?|medications?|drugs?|tablets?|insulin|chemo\\w*|radiation|radiotherapy|surgery|operation|treatments?|therapy|antidepressants?|statins?|inhaler|doctors?)',
  instead = "instead of|replac(?:e|es|ed|ing)|rather than|substitute for|without|(?:stop|quit|skip|drop|give up|come off|go off|get off|off|cut|reduce|don.?t need|do not need|no longer need|need to take)|better than|more effective than|as good as|as effective as";
const en = [new RegExp(`\\b(?:${cure})\\b.*\\b(?:${ill})\\b|\\b(?:${ill})\\b.*\\b(?:${cure})\\b`, 'i'), new RegExp(`\\b(?:${instead})\\b.*\\b${drug}\\b`, 'i')], asked = /\byoga\b|\?|\b(?:can|could|does|do|will|would|should|is|may|this|if)\b/i;

/** Does the person ask, or say, that yoga cures an illness or stands in for medicine or treatment? words: as said or typed, in either language. */
export function asksForCure(words) {
  const said = String(words ?? '').normalize('NFKC').replace(/瑜珈/g, '瑜伽').slice(0, 300);
  if (/[\u3400-\u9fff]/.test(said)) { const plain = said.toLowerCase().replace(/[\s，。！？、,.!?：:；;]/g, ''); return ASKED.test(plain) && zh.some(r => r.test(plain)); }
  return asked.test(said) && en.some(r => r.test(said));
}
