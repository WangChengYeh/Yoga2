// 教練層・對話 (docs/VOICE.md 「只聊瑜伽，醫療的不答」, issues 2872, 2886). ChengYeh, 2026-12-27: 「医疗的不回答，然后跟他说这个是问专业的医生去」「除了瑜伽跟相关的这些知识之外，其他的都不要」
// 「顶多只是说旁边有只猫」「不要…高血压什么什么的…一直加，那加不完的」. The small model on a phone does not keep to such words, so rules here decide, before it is asked:
//   medical(words)   about an illness, a medicine, a treatment or the person's own condition → ASK_A_DOCTOR, whatever yoga is in it
//   remark(words)    how the person or the room is, told and not asked (「我流汗了」「房間好冷」) → NOTED, and the lesson goes on; yoga, the body in a pose and how they feel inside stay the AI's
//   ours(words)      about yoga, the body in a pose, the class, the app or what is to be seen in the town, or talk that names nothing → she may answer; anything else → ONLY_YOGA
// No list of illnesses: what such words are made of (病 症 藥 醫 療 痛…; -itis, -osis), and the way people tell what they have (「我有…，可以練嗎」). The second is a list of what is hers, not of what is not.
// What she is told to do is never held up: voice-panel.js asks only about what is no command.
export const ASK_A_DOCTOR = '這個無法回答，要請教專業醫生。';
export const ONLY_YOGA = '這個我不回答，我只聊瑜伽。可以問我動作怎麼做。';
export const NOTED = '好，照自己的步調來。要休息，就說「暫停」。';

const plain = words => String(words ?? '').normalize('NFKC').replace(/瑜珈/g, '瑜伽').replace(/[’‘]/g, "'").toLowerCase().slice(0, 300), chinese = said => /[\u3400-\u9fff]/.test(said);
const DRUG = '(?:[藥药](?![局房妝妆])|化療|化疗|放療|放疗|電療|手[術术]|[開开]刀|治療|治疗|胰[島岛]素)', SEES = '(?:看[醫医](?:生|[師师])|回[診诊]|去[醫医]院)';
// Up to n characters on the same thing (issue 2886): no 「一下」, no 「我要」, no new request.
const near = n => `(?:(?!一下|一點|一点|時間|时间|[嗎吗，]|我(?!的)|等|先|再|然後|然后|要(?!好)).){0,${n}}`;
/** Medicine or treatment stopped, left out or replaced: sure enough to come before the commands, since it has their words (「停」, stop). */
const STOPPED = [
  `(?:停(?!一?下|[課课]|在|留)|[戒減减])(?:掉|止|少|了)?${near(6)}${DRUG}`, `(?:代替|取代|替代)${near(8)}(?:${DRUG}|${SEES})`, `${DRUG}.{0,10}(?:代替|取代|替代)`,
  `(?:能|可以|想|要)(?:不能|不可以)?${near(2)}不(?:用|必|需要|要|再)?${near(2)}(?:吃|看|去)?${near(3)}(?:${DRUG}|${SEES})`, `(?:瑜伽|[練练]).{0,10}不(?:用|必|需要|吃|看)${near(5)}(?:${DRUG}|${SEES})`,
].map(r => new RegExp(r));
// No 「and」, no 「I」, no comma between: 「stop and take my pills」 is to pause.
const words = n => `(?:\\s+(?!(?:and|then|so|because|cause|but|i|i'm|i've|we|please|for (?:a|one)|to|can|could|let|while|now)\\b)[\\w'-]+){0,${n}}\\s+`;
const drug = '(?:pills?|meds?|medicines?|medications?|drugs?|tablets?|insulin|chemo\\w*|radiation|radiotherapy|surgery|treatments?|therapy|antidepressants?|statins?|inhaler|injections?)', sees = '(?:doctors?|physicians?|hospital)';
const LEFT = [
  `\\b(?:stop|stopping|quit|quitting|skip|skipping|give up|come off|go off|get off|drop|cut (?:down on|back on|out)|reduce)${words(5)}${drug}\\b`, `\\b(?:instead of|replac(?:e|es|ed|ing)|rather than|substitutes? for|better than|as (?:good|effective) as)${words(5)}(?:${drug}|${sees})\\b`,
  `\\b(?:can|could|manage|live|be|yoga)\\b.{0,24}\\bwithout${words(4)}(?:${drug}|${sees})\\b`,
].map(r => new RegExp(r));
/** 「可以停吃血壓藥嗎」「能不能不看醫生」, 「can I skip my insulin」. */
export const leavesMedicine = raw => { const said = plain(raw); return chinese(said) ? STOPPED.some(r => r.test(said.replace(/[。！？、,.!?：:；;]/g, '，').replace(/\s/g, ''))) : LEFT.some(r => r.test(said)); };

// What the words for it are made of; what only looks like them is taken out first.
// A pill or a doctor as an errand, 「我要先吃藥」「我等一下要看醫生」, is no question about one.
const NOT_ILL = /(?<!不)(?:先|[剛刚]|去|要|拿|不用)+(?:吃|拿|看)?(?:[個个]|一下)?(?:[藥药]|[醫医]生)(?![，]?[嗎吗])|吃[個个][藥药]|(?:不|[沒没]有?)(?:[會会]|再|很|那[麼么]|太|怎[麼么])*[痛疼暈晕]了?(?![嗎吗])|[藥药][局房妝妆]|(?:政|統|统|自|法)治|治(?:安|理)|炎[熱热夏]|痛[快苦]|疼[愛爱]|[傷伤]心|[傷伤][腦脑]筋|麻[煩烦將将]|症[頭头]|不.{0,3}(?:受|會|会)?[傷伤]|避免(?:受)?[傷伤]|(?:會|会)(?:不會|不会)?(?:受|拉|扭)?[傷伤](?:到|[嗎吗])?/g;
const ILL = /[病症癌瘤炎疹疾痛疼暈晕孕癒療疗醫医藥药診诊傷伤]|治|手[術术]|[開开]刀|血[壓压糖脂]|膽固醇|胆固醇|月[經经]|[經经]期|生理期|[過过]敏|感冒|[發发][燒烧]|失眠|便秘|抽筋|中[風风]|脊椎[側侧][彎弯]|突出|骨刺|[扭閃闪]到|戒[菸煙烟酒毒]|康[復复]|[復复]健/;
/** 「我有青光眼，這個動作可以做嗎」: whatever it is that somebody has, asked whether they may. */
const HAVE = /我(?:有|得了?|患了?|[剛刚]).{0,2}(?!.{0,3}(?:問題|问题|空|時間|时间|瑜伽|[墊垫帶带磚砖椅繩绳球巾衣褲裤鞋貓猫狗]|事|話|话|看|[聽听]|[學学]|[練练]|做|跟|[買买]))[^，]{2,9}，?.{0,6}(?:(?:可以|能|能不能|可不可以|[適适]合|[該该])[^，]{0,6}(?:[練练做]|上[課课]|[這这]|瑜伽|[嗎吗])|[適适]合我|要注意|怎[麼么][練练])/;
/** 「這個姿勢對五十肩好嗎」「瑜伽對更年期有幫助嗎」: good for something that is no part of the body and nothing people train for. */
const FOR = /[對对]([^，]{1,8}?)(?:是不是|[會会]不[會会]|有[沒没]有|不|很|比較|比较|真的|有)*(?:好|[幫帮]助|有?效|用|改善)(?:處|处)?(?:[嗎吗呢]|$)/, TRAINED = /我|你|的|[這这那][個个樣样]?|[雙双兩两左右]|整[個个]?|全|膝[蓋盖]?|腰|背部?|肩[膀頸颈]?|[頸颈脖]子?|胸|腹部?|肚子|臀部?|屁股|[髖髋臗]部?|骨盆|脊椎|手[腕肘臂]?|[腳脚][踝掌]?|大?小?腿|核心|肌肉|筋|身[體体]|身心|心情|睡眠|[壓压]力|[體体][態态力]|姿[勢势]|柔[軟软]度?|平衡|呼吸|初[學学]者?|新手|[減减]肥|瘦身|健康|[專专]注力?|老人家?|小孩|女生|男生|人/g;
const GOOD_FOR = /\b(?:help(?:s|ing)?|good|bad|works?|ok(?:ay)?|safe|better) (?:with|for|against) ((?:[\w'-]+ ?){1,4})/, trained = /\b(?:my|the|a|an|your|our|and|or|to|do|this|that|it|me|you|us|them|everyone|anyone|people|kids?|children|seniors?|men|women|beginners?|someone|who|body|mind|lower|upper|backs?|knees?|hips?|legs?|arms?|shoulders?|necks?|spine|core|belly|chest|glutes?|hamstrings?|muscles?|joints?|posture|flexib\w+|balance|strength|stress|sleep\w*|mood|focus|energy|breath\w*|weight|loss|losing|fitness|health|running|runners?|warm\w*|mornings?|evenings?|night|bed|now|today|long|minutes?|seconds?|if|when|class|pose|lesson|at|in|all)\b|[^a-z]/g;
const forWhat = said => { const what = GOOD_FOR.exec(said)?.[1]; return Boolean(what && what.replace(trained, '')); };
const ill = /\b(?:ill(?:ness(?:es)?)?|sick(?:ness)?|diseases?|disorders?|syndromes?|cancers?|tumou?rs?|diabet\w+|blood (?:pressure|sugar)|cholesterol|pregnan\w+|medic\w+|meds|pills?|drugs?|insulin|inhaler|chemo\w*|doctors?|physicians?|hospital|surger\w+|operation|therap(?:y|ies|ist)|treatments?|treats? (?!me\b)|cur(?:e|es|ed|ing)|heal(?:s|ed|ing)?|diagnos\w+|symptoms?|injur(?:y|ies|ed)|pain(?:s|ful)?|(?:head|back|tooth|stomach|ear)?aches?|hurts?|fever|flu|allerg\w+|dizz\w+|nause\w+|migraines?|insomnia|asthma|stroke|hernia\w*|sciatica|scoliosis|(?:slipped|herniated) dis[ck]s?|(?:heart|medical|health|skin) (?:condition|problems?|failure)|depress(?:ion|ed|ant\w*)|anxiety|epilepsy|glaucoma|(?!(?:hypn|osm|diagn)osis)\w{3,}(?:itis|osis|emia|algia|pathy)|(?:carcin|lymph|melan|fibr|gli)oma)\b/,
  have = /\bi(?:'ve got| have| had| got| suffer from)(?: an?| my| some)?\s+(?!(?:questions?|times?|minutes?|mats?|blocks?|straps?|balls?|chairs?|cats?|dogs?|yoga|to|no|been|never|done|just|already)\b)[\w' -]{3,30}?,?\s+(?:can|should|may|could|is (?:it|this)|am) (?:i|it|this|ok\w*|safe)\b/;
/** About an illness, a medicine, a treatment, or what the person has. */
export function medical(raw) {
  const said = plain(raw); if (!chinese(said)) return forWhat(said) || ill.test(said.replace(/\b(?:without|avoid|not|won't|will (?:it|this)|does (?:it|this)|don't)\b.{0,16}\b(?:hurt\w*|injur\w+)\b(?: (?:my|me|myself)\b)?/g, '')) || have.test(said);
  const line = said.replace(/[。！？、,.!?：:；;]/g, '，').replace(/\s/g, ''); const good = FOR.exec(line); return ILL.test(line.replace(NOT_ILL, '')) || HAVE.test(line) || Boolean(good?.[1].replace(TRAINED, ''));
}

// What is hers. 1: yoga and the body in it. 2: the class and the app. 3: what is to be seen. 4: herself and the person, a greeting.
const HERS = [
  /瑜伽|(?<!運|运|自|主|活|移|行|感|激|衝|冲|手|電|电)[動动]作|姿[勢势態态]|[體体]位|(?<![程公方形正格模款日中美法韓韩西樣样儀仪])式(?!子)|呼吸|[吸吐][氣气]|伸展|拉[筋伸]|[暖熱热]身|柔[軟软]|筋骨|肌肉|核心|平衡|放[鬆松]|冥想|靜心|静心|正念|[健瘦]身|[運运][動动]|跑步|[倒站坐躺跪蹲趴][立姿著着好直平下起]|深蹲|劈腿|[彎弯]腰|[轉转][體体]|重心|用力|[出施]力|[痠酸](?![菜辣奶梅])|[僵繃绷]|[膝腰肩胸腹臀髖髋](?!掛|挂)|[頸颈脖]子?|骨盆|脊椎|手(?![機机錶表續续術术藝艺工遊游冊册寫写套動动搖摇])|[腳脚](?![本步踏])|(?<![雞鸡火鴨鸭])腿(?!堡)|[彎弯](?![道路])|要[領领]|步[驟骤]|做完|[晃抖]|(?<![後后])背(?![景包書书單单誦诵後后])|[頭头](?![條条獎奖])|眼睛|[臉脸下]巴|嘴巴|鼻子|手指|[瑜伽]?[墊垫]|椅子|伸展[帶带]|[彈弹]力[帶带]|[駝驼]背|身[體体]|[這这][樣样]?.{0,3}[練练做]|[練练](?![琴字車车唱歌英])/,
  /(?<![數数英國国文化物理歷历史會会計计音美鋼钢琴學学])[課课](?!本|文|外|[長长稅税])|教[練练]|老[師师]|初[學学]|新手|[難难]度|休息|暫停|暂停|速度|示[範范]|口令|小[鎮镇]|地[圖图]|[關关]卡|第.{1,3}[關关]|[計计]程[車车]|相[機机]|[鏡镜][頭头]|[麥麦]克[風风]|[聲声]音|音量|字幕|[設设]定|[選选][單单]|骨架|分[數数]|模型|截[圖图]|[這这][個个]?(?:app|[遊游][戲戏])|app|ai/,
  /[貓猫咪]|小?狗|[寵宠]物|[海沙][邊边灘滩]|大海|魚|鱼|水族|[這这那旁]邊?的?.{0,4}[樹树花草山房屋塔船車车]|房子|[鐵铁]塔|夜市|[機机]器人|[場场]景|[畫画]面|[螢荧]幕|天空|雲|音[樂乐]|跳舞|[旁後后]面(?:是|有|那)|旁[邊边]|^[這这那].{0,8}(?:是什[麼么]|是[誰谁]|叫什)|字.{0,3}[大小]/,
  /你.{0,3}(?:是[誰谁]|叫|[幾几][歲岁]|名字|喜[歡欢]|[會会]什|累|好|住|衣服|[頭头][髮发]|[覺觉]得我|看|[聽听])|^(?:嗨|哈[囉啰]|早安|午安|晚安|[謝谢][謝谢]|掰掰|再[見见]|加油)|[陪跟]我.{0,2}[聊說说]|聊聊|聊天|[好很真太]累|累了|[緊紧][張张]|[無无]聊|[開开]心|[難难][過过]|[壓压]力|想睡|想家|好[煩烦]|心情|好[美棒看漂]|不[錯错]/,
], hers = [
  /\b(?:yoga|pos(?:e|es|ture|tures|ition)|asanas?|(?:down|up)ward|warrior|cobra|plank|squats?|lunges?|bridge|child's|stretch\w*|breath\w*|inhale|exhale|flexib\w+|muscles?|core|balance|relax\w*|meditat\w+|mindful\w*|warm(?:ing)?[ -]?up|cool[ -]?down|exercis\w+|work ?outs?|hold(?:ing)? (?:it|this|the)|practi[cs]\w+|train(?:s|ing)?|fitness|running|sore|stiff|tight|sweat\w*|body|legs?|arms?|knees?|hips?|spine|shoulders?|necks?|chest|bell(?:y|ies)|backs?|wrists?|elbows?|ankles?|feet|foot|hands?|heads?|eyes?|chin|fingers?|mats?|chairs?|blocks?|straps?|walls?|heels?|toes?|hamstrings?|glutes?|splits?|stand(?:ing)?|sit(?:ting)?|kneel\w*|bend\w*|twist\w*|slouch\w*|shak(?:e|ing|y)|wobbl\w+|floor|namaste|do(?:ing)? (?:this|it) right)\b/,
  /\b(?:class(?:es)?|lessons?|course|coach|teacher|beginners?|rest|pause|speed|levels?|town|map|taxi|app|ai|cameras?|microphone|voice|sound|volume|settings?|menu|skeleton|scores?|language|screen|picture|download|model)\b/,
  /\b(?:cats?|kittens?|dogs?|pets?|beach|sea|ocean|fish|aquarium|tower|night market|robots?|music|danc\w+|sky|clouds?|(?:this|that|the|those|these) (?:tree|flower|house|building|boat|car|mountain)s?|behind you|next to you|over there)\b/,
  /^(?:hi|hey|hello|good (?:morning|afternoon|evening|night)|thanks?|thank you|bye|goodbye)\b|\b(?:who are you|your (?:name|hair|clothes|outfit|top)|you wearing|how old are you|how are you|do you (?:like|get tired|see|hear)|can you (?:see|hear)|talk (?:to|with) me|chat|i'm (?:so |very |a bit |really )?(?:tired|bored|nervous|happy|sad|stressed|sleepy)|i feel|beautiful|well done|good job)\b/,
];
/** Talk that names nothing of its own: 「為什麼」「然後呢」「這樣對嗎」, 「what next」: it goes on with what was being said. */
const NOTHING = /[這这那哪個个是的地得嗎吗呢吧啊喔哦啦了什麼么怎為为何可以能要應應该該會会不沒没有在再又還还就都也很真好對对錯错我你妳他她它們们一二兩两三幾几多少次遍下秒分鐘钟點点久左右上前後后邊边裡里先然說说做看想知道意思原因請请問问樣样給给到把，\s]/g, nothing = /\b(?:what|why|how|when|where|which|who|is|are|was|do|does|did|can|could|should|would|will|may|it|this|that|these|those|there|here|i|you|we|he|she|me|my|your|a|an|the|to|of|for|on|in|at|and|or|so|then|now|next|again|more|much|many|long|far|left|right|side|first|second|last|time|times|seconds?|minutes?|yes|no|not|ok|okay|sure|really|please|tell|say|said|mean|show|explain|know|think|go|do|doing|have|has|with|about|like|good|bad|enough|same|other|just|still|too|wrong)\b|[^a-z]/g;
/** names: the poses, classes, levels and pets there are, as the app calls them. */
export function ours(raw, names = []) {
  const said = plain(raw), zh = chinese(said), short = said.replace(/\s/g, ''); if (!short) return true;
  if ((zh ? HERS : hers).some(r => r.test(zh ? short : said)) || names.some(n => n && String(n).length > 1 && (zh ? short : said).includes(plain(n).replace(zh ? /\s/g : /$^/, '')))) return true;
  return zh ? short.replace(/[。！？、,.!?：:；;]/g, '').replace(NOTHING, '').length <= 1 : !said.replace(nothing, '');
}

// How they are, or how it is round them (ChengYeh, 2026-12-27). No list of what one may feel: told by who or what it is of, how much, and one short word for it, with nothing after. What it is of is a short list: themselves and the room.
const PLACE = '(?:[這这那][裡里邊边]|[這这]|房[間间]|[裡里外]面|家[裡里]|室[內内]|客[廳厅]|地板|地上|天[氣气]|空[氣气]|今天|[現现]在|冷[氣气]|[電电]扇|[燈灯]光?|[窗門门]外?|[衣褲裤][服子]?|毛巾)', ME = '(?:我|我們|我们|自己|全身|[渾浑]身|[滿满]身|身上|肚子|口|嘴巴?|皮[膚肤]|[額额][頭头])';
const MUCH = '(?:[好很太超真]|有一?[點点]|有夠|有够|非常|特[別别]|越[來来]越|[這这那][麼么]|不[夠够太]?|[開开]始|一直|快要?|都|已[經经]|[還还]是|比[較较])', SOFT = '(?:了|[喔哦啊啦耶呀呢欸]|[死極极]了?|的)*', WORD = '(?![棒讚赞帥帅美痛疼暈晕累想愛爱恨怕像會会能要懂信是])[^，嗎吗什怎哪誰谁幾几何買买投]';
const TOLD = [`^(?:${ME}|的|${PLACE})*${MUCH}+${WORD}{1,2}${SOFT}$`, `^(?:${ME}|的|${PLACE})+${WORD}{1,2}(?:了|死了)[喔哦啊啦耶呀]*$`, `^${WORD}死了?[喔哦啊啦耶呀了]*$`, `^(?:${PLACE})+有[^，]{0,2}[蚊蟲虫風风味煙烟水灰光]子?${SOFT}$`, `^(?:${ME}|${PLACE}|的|${MUCH}|[滿满][頭头臉脸身]|[流出冒是大滿满][著着了]?)*汗(?:水|流[浹浃]背|如雨下|${MUCH}|流|出|滴|下[來来]|不停|[個个]不停)*${SOFT}$`].map(r => new RegExp(r));
const much = "(?:so|very|really|too|a (?:bit|little|lot)|pretty|quite|all|just|still|already|kind of|kinda|getting|feeling|starting to (?:feel|get)|not)", soon = "(?: (?:in here|here|out here|outside|in (?:my|the|this) (?:room|house)|today|now|right now|at the moment|tonight|a (?:lot|bit)|like crazy|all over))*";
const told = [`^(?:i'm|i am|i feel|we're|it's|it is|it feels|this is|(?:my|the|this) (?:room|house|place|floor|air|light|shirt|t-shirt|clothes|towel|skin|body|stomach|mouth|weather|window)(?:'s| is| are| feels)) (?:${much} )*(?!(?:is|it|this|good|fine|great|okay|ok|that|from|for|in|at|about)\\b)[a-z]+${soon}$`, `^i(?:'m)? (?:${much} )*sweat(?:ing|ed|y)?${soon}$`, `^(?:there's|there is|there are|i(?:'ve got| have)) (?:sweat|water|a mosquito|mosquitoes|noise)\\b[a-z ]{0,24}$`, `^(?:${much} )+[a-z]+${soon}$`].map(r => new RegExp(r));
/** 「我流汗了」「房間好冷」, 「it's freezing in here」: told, nothing asked. */
export function remark(raw) {
  const said = plain(raw), other = said.replace(/[滿满][頭头]|sweat\w*|\bfloor\b/g, ''); if (/[?？]/.test(said) || HERS.some(r => r.test(other)) || hers.some(r => r.test(other))) return false;
  return chinese(said) ? said.split(/[。！、,.!:;，]/).map(part => part.replace(/\s/g, '')).filter(Boolean).every(part => TOLD.some(r => r.test(part))) : told.some(r => r.test(said.replace(/[^a-z' -]/g, ' ').replace(/\s+/g, ' ').replace(/^(?:(?:oh|hey|wow|man|gosh|luna|coach|teacher) )+| (?:luna|coach|teacher)$/g, '').trim()));
}
