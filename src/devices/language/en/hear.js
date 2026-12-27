// What an English speaker says, as the words the app listens for: 「slow down a bit」 → 「慢一點」. The app's own rules (coach/talk/voice-intents.js, voice-controls.js,
// coach-tools.js) then do with it what they do with the Chinese, so there is one set of rules and nothing is done in English that is not done in Chinese.
// What is no command is given back as it was said: a question for the AI, the line of a report, the house somebody wants. A word of pain, of feeling ill or of danger is
// looked for in the whole sentence, before anything else; a command is the whole sentence, its polite words taken off.
const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }, ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
const ROMAN = { ii: '2', iii: '3', iv: '4' };
/** Lower case, no marks, numbers as figures: 「Turn left ninety degrees!」 → 「turn left 90 degrees」. */
export function plain(text) {
  const words = String(text ?? '').normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'").replace(/\bgonna\b/g, 'going to').replace(/\bwanna\b/g, 'want to').replace(/\b(?:cannot|can not)\b/g, "can't").replace(/\bdo not\b/g, "don't").replace(/\bi am\b/g, "i'm")
    .replace(/(\d)\.(\d)/g, '$1#$2').replace(/[^\p{L}\p{N}'#\s]/gu, ' ').replace(/#/g, '.').split(/\s+/).filter(Boolean), out = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i], n = NUMBERS.indexOf(w);
    if (w in TENS) { const more = NUMBERS.indexOf(words[i + 1]); if (more > 0 && more < 10) i++; out.push(String(TENS[w] + (more > 0 && more < 10 ? more : 0))); }
    else if (w === 'hundred') { const before = /^\d$/.test(out.at(-1) ?? '') ? Number(out.pop()) : (/^an?$/.test(out.at(-1) ?? '') && out.pop(), 1); let rest = 0; if (words[i + 1] === 'and') i++; if (words[i + 1] in TENS) rest = TENS[words[++i]]; else if (NUMBERS.indexOf(words[i + 1]) > 0) rest = NUMBERS.indexOf(words[++i]); out.push(String(before * 100 + rest)); }
    else if (n >= 0) out.push(String(n)); else out.push(ROMAN[w] ?? w);
  }
  return out.join(' ');
}

// ——— Their body: before everything ———
const ASKED = /^(?:is|are|does|do|did|should|will|would|can|could|what|why|how|which|when|where|who|any)\b/, FINE = /\b(?:(?:doesn't|don't|didn't|isn't|not|no longer|stopped|never) (?:\w+ ){0,2}(?:hurt(?:ing)?|pain(?:ful)?|dizzy|sick|sore|cramping)|no (?:more )?(?:pain|cramp)|(?:feel|feeling|feels|getting|much|a lot|a bit|little) better|better now|(?:i'm|it's|that's|everything's|everything is|we're|all|i feel|i'll be) (?:\w+ )?(?:fine|ok|okay|good|alright|all right|great))\b/;
const AILS = /\b(?:hurt|hurts|hurting|killing me|pain|pains|painful|ache|aches|aching|headache|migraine|ouch|ow|oww+|dizzy|dizziness|light ?headed|woozy|faint|fainted|fainting|passed out|passing out|black(?:ed|ing) out|cramp|cramps|cramping|cramped|pulled (?:a|my)|strained|sprained|twisted my|popped|injured|i fell|i've fallen|fell (?:down|over)|i slipped|i tripped|numb|tingling|(?:can't|hard to|trouble|difficulty|struggling to|unable to) (?:breathe|breathing|catch my breath)|short of breath|out of breath|breathless|tight chest|chest (?:is |feels )?(?:so |very )?tight|(?:head|room|everything)(?:'s| is) spinning|broke my|broken|dislocated|heart attack|stroke|seizure|(?:knee|neck|back|shoulder|wrist|hip|ankle|elbow|hamstring)s?(?: is| are|'s)? (?:\w+ )?(?:sore|stuck|locked))\b/;
const PARTS = [[/\bknees?\b/, '膝蓋'], [/\b(?:lower back|waist)\b/, '腰'], [/\b(?:back|spine)\b/, '背'], [/\bneck\b/, '脖子'], [/\bshoulders?\b/, '肩膀'], [/\bwrists?\b/, '手腕'], [/\bankles?\b/, '腳踝'], [/\bhips?\b/, '髖'], [/\b(?:legs?|thighs?|hamstrings?|cal(?:f|ves))\b/, '腿'], [/\b(?:foot|feet|toes?)\b/, '腳'], [/\b(?:arms?|elbows?|hands?)\b/, '手'], [/\b(?:chest|ribs?)\b/, '胸口'], [/\b(?:head|headache|migraine)\b/, '頭'], [/\b(?:stomach|belly)\b/, '肚子']];
const DIZZY = /\b(?:dizz|light ?headed|woozy|faint|pass(?:ed|ing) out|black(?:ed|ing) out|spinning)/, BREATH = /\bbreath|chest (?:is |feels )?(?:so |very )?tight|tight chest/, CRAMP = /\bcramp/, FELL = /\b(?:fell|fallen|slipped|tripped)\b/;
const ILL = /\b(?:can't (?:do (?:this|it) any ?more|take (?:it|this)|hold (?:it |on |this )?(?:any ?more|any longer|much longer)|go on|keep going|stand(?: up)?|get up|move|see(?: anything)?$|feel my)|(?:feel|feeling|feels) (?:\w+ )?(?:weird|funny|strange|odd|off|wrong|unwell|ill|sick|terrible|awful|bad|weak|shaky|unsteady|nauseous)|(?:not feeling|don't feel|didn't feel) (?:\w+ )?(?:well|good|great|right|myself)|i'm (?:\w+ )?(?:unwell|not well|not ok|not okay)|something(?:'s| is) wrong with me|(?:my )?heart(?:'s| is) (?:racing|pounding)|nauseous|nauseated|throw(?:ing)? up|vomit(?:ing)?|be sick|i'm (?:sick|dying|shaking|trembling|bleeding)|bleeding|collapse|help me(?! (?:to )?(?:choose|pick|find|decide|stretch|relax|understand|learn|practi[cs]e|build|make|start|get started|sleep|warm|with)\b)|somebody help|someone help|(?:call|get|need) (?:me )?(?:a |an |the )?(?:911|999|112|ambulance|doctor|emergency|help))\b|^(?:help )+$|^help$/;
const HERS = /\b(?:she|her|hers|he|his|him|the coach|coach's|luna's|screen|picture|image|camera|app|phone|video|avatar|model)\b/, MINE = /\b(?:i|i'm|i've|i'll|my|me|we|we're)\b/;
const NOW = /\b(?:stop|continue|go on|keep going|carry on|rest|(?:should|can|do) i do|is (?:it|that|this) (?:normal|ok|okay|bad))\b/, ABOUT = /\b(?:good for|best for|help(?:s|ful)?|yoga for|(?:pose|poses|exercise|exercises|stretch|stretches|something|class|classes) for|prevent|relieve|reduce|ease|avoid|avoiding|treat|cause|causes)\b/;
const DANGER = [[/\bearthquake\b/, '地震了'], [/^(?:there's a |there is a )?fire$|\bon fire\b|\bfire alarm\b|\bsmells? (?:like )?(?:smoke|gas)\b/, '失火了']];
const STATES = [[/\bpregnan(?:t|cy)\b/, '懷孕'], [/\b(?:high blood pressure|hypertension|high bp)\b/, '高血壓'], [/\bglaucoma\b/, '青光眼'], [/\bosteoporosis\b/, '骨質疏鬆'], [/\b(?:slipped|herniated|bulging|bad)? ?dis[ck](?:s| injury| problems?)?\b/, '椎間盤']];
const OLD = /\b(?:bad|weak|injured|injury|injuries|problems?|issues?|trouble|condition|surgery|operation|replacement|arthritis)\b/, WAS = /\b(?:hurt|sprained|broke|strained|injured|pulled) my\b.*\b(?:last|years?|months?|weeks?|ago|before|once|when i was|used to)\b/;
/** What is wrong with them, in the app's words; null: nothing is. */
function body(said, names) {
  for (const [test, zh] of DANGER) if (test.test(said) && !ASKED.test(said)) return zh;
  if (HERS.test(said) && !MINE.test(said)) return null; // 「her arm hurts to look at」: of the picture
  const asks = ASKED.test(said) && !/^(?:can't|could someone|can someone|can somebody|could somebody|can you help me$|can you call)/.test(said), where = PARTS.filter(([test]) => test.test(said)).map(([, zh]) => zh)[0] ?? '';
  const states = STATES.filter(([test]) => test.test(said)).map(([, zh]) => zh), old = where && (OLD.test(said) || WAS.test(said)) && !/\bno (?:injur|problem|issue|trouble)/.test(said), slower = /\bslow/.test(said) ? '，慢一點' : '';
  const ails = AILS.test(said) && !FINE.test(said) && !WAS.test(said), ill = ILL.test(said) && !FINE.test(said);
  if ((states.length || old) && !(ails && !asks) && !/\b(?:not|isn't|no) (?:\w+ )?(?:pregnant|pregnancy|high blood)/.test(said)) return `${[...states, ...(old ? [`${where}有舊傷`] : [])].join('、')}可以做${named(said, names) ?? ''}嗎${slower}`.replace(/嗎，慢一點$/, '，慢一點');
  if (ails && (!asks || NOW.test(said)) && (!ABOUT.test(said) || /\b(?:i'm|i feel|i've) /.test(said) || NOW.test(said))) return DIZZY.test(said) ? '我頭暈' : BREATH.test(said) ? '我不能呼吸' : CRAMP.test(said) ? '我抽筋了' : FELL.test(said) ? '我跌倒了' : /\b(?:numb|tingling)\b/.test(said) && /腳|腿|手/.test(where) ? `我${where}麻` : where ? `我${where}好痛` : '好痛';
  if (ill && !asks) return /\b(?:911|999|112|ambulance|emergency)\b/.test(said) ? '救命' : /\bhelp\b|\bdoctor\b/.test(said) ? '有人幫我' : /\bthrow|\bvomit|\bnause|\bsick\b/.test(said) ? '我想吐' : '不對勁';
  return !asks && FINE.test(said) && said.split(' ').length <= 8 ? '沒事' : null;
}

// ——— Names: a level, a class, a pose, a choice on the screen ———
let english = x => x;
/** Other words for the places of the town. */
const PLACES = [[/^(?:gym|fitness|weights?|workout|work out)$/, '健身房'], [/^(?:beach|volleyball|seaside|beach volleyball)$/, '沙灘排球'], [/^(?:night market|market|street fight|fight|fighting|kung fu)$/, '夜市格鬥'], [/^(?:wrestling|ring|wrestling match|boxing ring)$/, '擂台摔角'], [/^(?:house|houses|house viewing|mansion|open house|home tour)$/, '看房'],
  [/^(?:stadium|gymnastics|track|sports field|athletics|playground)$/, '運動場'], [/^(?:cosplay|costumes?|dressing room|wardrobe|change (?:of )?clothes|clothes shop)$/, 'Cosplay 館'], [/^(?:builders?|building company|construction|architects?|build a house|building)$/, '建築公司'], [/^(?:pets?|pet shop|pet store|animals)$/, '寵物店'],
  [/^(?:philosophy|socrates|philosophy class)$/, '哲學課堂'], [/^(?:robots?|robot lab|robot training)$/, '機器人訓練館'], [/^(?:tower|lookout|hilltop|hill|mountain top)$/, '瞭望鐵塔'], [/^(?:aquarium|ocean|sea life|penguins?|whales?|jellyfish|sea lions?|turtles?|fish)$/, '海洋生物館']];
/** Other names of the poses, as teachers of yoga say them. */
const POSES = [[/^(?:down|downward) dog$|^adho mukha/, '下犬式'], [/^cat (?:and )?cow$|^cat$|^cow$/, '貓牛式'], [/^child'?s?$|^balasana$/, '嬰兒式'], [/^cobra$|^bhujangasana$/, '眼鏡蛇式'], [/^tree$|^vrksasana$/, '樹式'], [/^triangle$|^trikonasana$/, '三角式'], [/^warrior(?: (?:1|i))?$/, '戰士一式'], [/^warrior 2$/, '戰士二式'],
  [/^mountain$|^tadasana$/, '山式暖身'], [/^(?:standing )?forward (?:fold|bend)$|^uttanasana$/, '站姿前彎'], [/^side (?:bends?|stretch)$/, '左右側伸展'], [/^star$|^5 point(?:ed)? star$/, '星星式'], [/^squats?$/, '深蹲'], [/^lunges?$/, '弓箭步'], [/^(?:standing )?twist$/, '站姿扭轉'], [/^cactus$|^goal ?posts?$/, '仙人掌手臂'], [/^wide leg(?:ged)? (?:forward )?(?:fold|bend)$/, '兩腿水平拉筋'], [/^arm circles?$/, '手臂旋轉']];
const short = text => plain(text).replace(/\b(?:the|a|an|my)\b /g, '').replace(/ (?:pose|class|course|museum|shop|store|hall)$/, '');
/** The one of these (Chinese) names whose English this is, whole. */
function called(said, names) { const want = plain(said), less = short(said); if (!less) return null; return names.find(n => plain(english(n)) === want) ?? names.find(n => short(english(n)) === less) ?? names.find(n => n === [...PLACES, ...POSES].find(([test]) => test.test(less))?.[1]) ?? null; }
/** The one named somewhere in the sentence, by its longest name. */
function named(said, names) { return names.map(n => [n, short(english(n))]).filter(([, e]) => e.length > 3 && new RegExp(`\\b${e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(said)).sort((a, b) => b[1].length - a[1].length)[0]?.[0] ?? null; }
/** The choice on the screen that is meant: its words, all or a part that no other choice has. */
function chosen(said, choices) {
  const all = choices.map(zh => ({ zh, en: plain(english(zh)) })), less = said.replace(/^(?:i(?:'ll| will)? (?:choose|pick|take|go with|want)|choose|pick|take|let's go with|the one with|i think|i'd say) /, '').replace(/^(?:the|a) /, '');
  const whole = all.filter(c => c.en === said || c.en === less || c.en.replace(/^(?:the|a) /, '') === less); if (whole.length) return whole[0].zh;
  const first = all.filter(c => plain(String(english(c.zh)).split(/[.,:;(]/)[0]) === less); if (first.length === 1) return first[0].zh;
  if (less.length < 4 || less.split(' ').length > 12 || nth(said)) return null; // 「the first one」 is the first, though another has 「first」 in it
  const has = all.filter(c => ` ${c.en} `.includes(` ${less} `)); if (has.length === 1) return has[0].zh;
  const words = less.split(' ').filter(w => w.length > 2 && !SMALL.has(w)); if (!words.length) return null;
  const near = all.map(c => ({ ...c, n: words.filter(w => c.en.split(' ').includes(w)).length })).filter(c => c.n * 3 >= words.length * 2 && c.n >= Math.min(2, words.length)); return near.length === 1 && !/\b(?:not|don't|no)\b/.test(less) ? near[0].zh : null;
}
const SMALL = new Set(['the', 'and', 'with', 'for', 'you', 'that', 'this', 'one', 'was', 'are', 'its', 'his', 'her', 'him', 'let', "let's"]);

// ——— Commands: the whole sentence ———
const whole = (...words) => new RegExp(`^(?:${words.join('|')})$`), IT = '(?: (?:it|this|that|the (?:pose|move|movement|exercise|class|lesson|show|music)))?', ONE = '(?: (?:1|pose|move|movement|exercise|step))?', SOME = '(?: (?:a|just a|one|1))? ?(?:second|sec|minute|min|moment|bit)';
const ON = '(?:(?:turn|switch) on|open|enable|show(?: me)?|start|activate|use)', OFF = '(?:(?:turn|switch) off|close|disable|hide|stop|deactivate)';
const switched = (what, zh, on = '打開', off = '關閉') => [[whole(`${ON} (?:the |my |your )?(?:${what})`, `(?:turn|switch) (?:the |my |your )?(?:${what}) on`, `(?:${what}) on`), on + zh], [whole(`${OFF} (?:the |my |your )?(?:${what})`, `(?:turn|switch) (?:the |my |your )?(?:${what}) off`, `(?:${what}) off`, `no (?:${what})`), off + zh]];
const COMMANDS = [
  // stop and wait first
  [whole('stop', 'stop it', 'stop there', 'stop (?:moving|dancing|walking|jumping|turning|spinning)', 'stand still', 'halt', 'freeze', "don't move", 'stop now'), '停'],
  [whole(`pause${IT}(?: for${SOME})?`, `wait(?: up)?(?:${SOME})?`, `(?:hold|hang) on(?:${SOME})?`, `(?:just|only)? ?(?:a|one|1)? ?(?:second|sec|minute|moment)`, `give me (?:a|1) (?:second|sec|minute|moment|break|rest)`, 'time ?out', 'not yet', 'not now', "i'm not ready(?: yet)?", 'no more', 'enough', "that's (?:enough|all|it)(?: for (?:today|now))?", `stop the (?:class|lesson|session|yoga)`, `(?:end|finish|quit) (?:the |this )?(?:class|lesson|session)`,
    '(?:take |have |need )?(?:a |some )?(?:break|rest|drink|water)(?: break)?', 'rest(?: for a (?:bit|while))?', '(?:drink|get) (?:some |a glass of )?water', "(?:i'm|i am|i feel|so|really|too|very|i'm so|i'm too|i'm really|i'm very|i'm getting|i'm a bit|i'm a little|a bit|a little) (?:tired|exhausted|worn out|beat)", 'tired', 'catch my breath', "(?:i'll )?be (?:right )?back(?: in(?:${SOME}))?", 'brb', "(?:someone|somebody)(?:'s| is) (?:here|coming|at the door|calling)", "(?:the |my )?(?:door ?bell|phone)(?:'s| is)? ringing", "i(?: have|'ve got) (?:a |to take a )(?:phone )?call", '(?:go|going) to the (?:bathroom|toilet|restroom|loo)', '(?:the )?(?:bathroom|toilet|restroom)',
    "i'm done(?: for (?:today|now))?", "i'm finished", 'end', 'finish', 'finished', 'quit', 'done', 'i quit', 'i give up', "i don't want to (?:do (?:this|it|yoga)|go on|continue|practi[cs]e)(?: any ?more)?", '(?:good ?bye|bye|bye bye|see you(?: later| tomorrow| soon)?)', "i(?: have|'ve got| need|'ve)? ?(?:to|gotta|got to) (?:go|leave|stop)(?: now)?", "(?:don't|do not) (?:start|go|continue)(?: yet)?", 'pause here'), '暫停'],
  [whole('(?:a (?:bit|little) )?(?:slow|slower)(?: down)?(?: (?:it|things))?(?: down)?(?: (?:a (?:bit|little|lot)(?: more)?|please|more))?', '(?:go|move|play|do)(?: it| this| that)? (?:a (?:bit|little) )?(?:slow|slower|slowly|more slowly)', "(?:that's|it's|it is|this is|you're|you are|you're going|she's|we're going|going)? ?(?:way |a (?:bit|little) |much |far )?too (?:fast|quick)(?: for me)?", 'not so fast', "(?:i )?can't (?:keep up|follow)(?: with (?:you|this|her))?", 'take it (?:slow|slowly|easy)', '(?:reduce|lower) (?:the )?speed', 'slow motion'), '慢一點'],
  [whole('(?:a (?:bit|little) )?(?:fast|faster|quicker)(?: please)?', 'speed(?: it| things)? up(?: a (?:bit|little))?', '(?:go|move|play)(?: it)? (?:a (?:bit|little) )?(?:faster|quicker)', "(?:that's|it's|this is|you're|you're going)? ?(?:way |a (?:bit|little) |much )?too slow", 'increase (?:the )?speed', 'hurry up'), '快一點'],
  [whole('(?:back to |at |go )?(?:the )?(?:normal|regular|usual|original)(?: (?:speed|pace))?', '(?:1|1x|1 times|1 time|full)(?: speed)?', 'reset (?:the )?speed'), '正常速度'],
  [whole('(?:half|0\\.5|0\\.5x|half the|point 5)(?: speed)?', '(?:2|2 times|twice) (?:as slow|slower)', 'half as fast'), '慢兩倍'], [whole('(?:quarter|a quarter|0\\.25|0\\.25x)(?: speed)?', '(?:4 times) (?:as slow|slower)', '(?:the )?slowest(?: speed)?'), '慢四倍'], [whole('(?:1\\.5|1\\.5x|1\\.5 times|1 and a half(?: times)?|1 point 5)(?: speed)?', '(?:the )?fastest(?: speed)?'), '一點五倍'],
  [whole(`(?:do |play |show me )?${IT.trim()}? ?(?:again|once more|1 more time|another time|1 more)`, `repeat${IT}(?: again)?`, `(?:do|play|show(?: me)?|say|try)${IT}${ONE} (?:again|over|once more|1 more time)`, 'replay(?: it| that)?', "i (?:missed|didn't (?:see|catch|get)) (?:it|that|this)", 'what was that(?: again)?', 'this (?:pose|move|1) again'), '再一次'],
  [whole('(?:start|begin|do it|go|play|restart)(?: it| this| the (?:class|lesson))?(?: all)? (?:over|over again|again from the (?:start|beginning|top)|from the (?:start|beginning|top))', 'restart(?: (?:it|this|the (?:class|lesson)))?', 'start again', '(?:back to|from) the (?:start|beginning|top)', 'reset the (?:class|lesson)'), '從頭開始'],
  [whole('start(?: now)?', 'begin(?: now)?', '(?:start|begin) (?:the |our |a |my )?(?:class|lesson|session|yoga|practi[cs]e|practi[cs]ing|training)', 'go', "let's (?:go|start|begin|do (?:it|this))", 'get (?:started|going)', 'play'), '開始'],
  [whole("i'm ready(?: now| to (?:go|start|begin))?", '(?:all |ok |okay )?ready(?: now| to (?:go|start|begin))?', "we're ready"), '我準備好了'],
  [whole(`(?:resume|continue|unpause)${IT}`, '(?:go|carry|move|come) on', 'keep (?:going|on)', 'proceed', "don't (?:stop|pause|wait|rest)", "no (?:need to )?(?:rest|break|stop)", "(?:i'm |i am )(?:back|ready again)", "(?:i'm |i am )?(?:done (?:resting|with my break)|rested|well rested)", "(?:let's )?(?:keep going|go on|continue)(?: (?:the )?(?:class|lesson|yoga|practi[cs]ing))?", 'on we go'), '繼續'],
  [whole("i don't want to do this(?: 1)?(?: pose| move| exercise)?", `(?:skip|leave out)${IT}${ONE}(?: for now)?`, 'skip (?:this|that) 1', 'skip'), '跳過'],
  [whole(`(?:go to |do |on to |show me )?(?:the )?next${ONE}`, 'next please', `(?:another|a different|change (?:the )?|change to another)${ONE}`), '下一個動作'],
  [whole(`(?:go )?(?:back )?(?:to )?(?:the )?previous${ONE}`, '(?:go )?back(?: (?:a|1))?(?: (?:pose|move|movement|exercise|step))?', '(?:the )?(?:last|pose before|1 before)(?: (?:pose|move|exercise|1))?', 'back 1'), '上一個動作'],
  [whole("(?:go to |play |start |on to )?(?:the )?next (?:level|stage|game)"), '下一關'], [whole('(?:go to |start |on to |do )?(?:the |a )?(?:next|another|different|new) (?:class|course|lesson)', 'change (?:the )?(?:class|course|lesson)'), '下一堂課'],
  [whole('(?:open |show (?:me )?|go to |go )?(?:back )?(?:to )?(?:the )?(?:level )?map', '(?:leave|exit|quit|end) (?:the |this )?(?:level|stage|game)', 'back to (?:the )?levels?'), '回地圖'],
  [whole('(?:play |do |try )?(?:the |this )level again', 'try again', 'play again'), '再一次'], [whole('(?:go|come|get) in', 'enter(?: the level)?', 'start (?:the |this )?level'), '進去'],
  [whole("(?:leave|exit|go out of|get out of|out of) (?:the )?(?:yoga )?(?:studio|hall)", '(?:go |take me |head )?(?:outside|out to (?:the )?town|to (?:the )?town|into (?:the )?town)', 'go for a walk(?: outside)?', 'play mode', '(?:the )?town'), '離開瑜伽館'], [whole('leave', 'exit', 'go out', 'get out(?: of here)?'), '離開'],
  [whole('(?:go |take me |come |walk )?(?:back )?(?:to |into |in )?(?:the )?(?:yoga )?(?:studio|yoga hall)', '(?:go )?(?:back )?inside', '(?:go )?back to (?:the )?(?:yoga|practi[cs]e|class|lesson)', 'enter (?:the )?(?:yoga )?(?:studio|hall)'), '回瑜伽館'],
  // what is on the screen
  ...switched('camera|webcam', '相機'), ...switched('power sav(?:er|ing)(?: mode)?|battery sav(?:er|ing)(?: mode)?|low power(?: mode)?', '省電模式'), ...switched("(?:coach'?s? |her )?(?:skeleton|bones)", '教練骨架'),
  ...switched('load points?(?: and muscles)?|muscles?|working muscles?|pressure points?', '受力點'), ...switched('spoken guidance|guidance|(?:voice )?(?:cues|prompts)|(?:coach(?:ing)? )?voice', '帶練語音'), ...switched('(?:coach )?answers?(?: aloud)?|spoken (?:answers?|replies)|(?:voice )?replies', '教練語音回覆'), ...switched('auto ?fram(?:e|ing)|automatic framing', '自動取景'), ...switched('(?:camera )?debug(?: view)?', '除錯畫面'), ...switched('music|sound', '音樂', '打開', '關掉'),
  [whole('(?:go |enter |make it |view )?(?:full ?screen|bigger|larger)(?: mode)?', 'maximi[sz]e', '(?:make )?the (?:picture|screen) (?:is too small|bigger)'), '全螢幕'], [whole('(?:exit|leave|close|end|quit|turn off) (?:the )?full ?screen', 'minimi[sz]e', 'make it smaller'), '離開全螢幕'],
  [whole("(?:stop|don't) listen(?:ing)?(?: to me)?", '(?:turn|switch) off (?:the |my )?(?:mic|microphone|listening)', '(?:turn|switch) (?:the |my )?(?:mic|microphone|listening) off', '(?:mic|microphone) off', 'mute (?:the |my )(?:mic|microphone)'), '停止聆聽'],
  [whole('(?:be |please )?(?:quiet|silent)', 'silence', 'sh+(?:ut up)?', 'shut up', 'hush', 'mute(?: yourself| the (?:voice|coach))?', "(?:stop|don't|no more) talk(?:ing)?", "(?:you're |you are )?(?:too (?:loud|noisy)|talking too much)", "don't (?:speak|say anything)"), '安靜'],
  [whole('unmute', '(?:you can |please )?(?:talk|speak)(?: to me)?(?: again| now)?', 'you can (?:talk|speak)(?: now| again)?'), '可以說話了'],
  [whole('(?:a (?:bit|little) )?louder', 'speak (?:up|louder)', '(?:turn|volume) (?:it |the volume |the sound )?up', "(?:i )?can't hear(?: you| anything)?", "(?:there's |there is )?no sound"), '大聲一點'], [whole('(?:a (?:bit|little) )?(?:quieter|softer)', '(?:turn|volume) (?:it |the volume |the sound )?down'), '小聲一點'],
  [whole('(?:take |grab |capture |get )?(?:a |the )?(?:screen ?shot|picture of the screen)', 'capture (?:the |this )?screen'), '截圖'], [whole('(?:take |snap )?(?:a |another |my |our )?(?:photo|picture|selfie)'), '拍照'], [whole('(?:save|keep|download) (?:the |this |that )?(?:photo|picture)'), '存照片'], [whole('close (?:the |this )?(?:photo|picture)'), '關照片'],
  [whole('reset (?:the )?(?:view|camera|picture)', '(?:back to )?(?:the )?default view'), '重設視角'], [whole('(?:check for |install )?(?:the )?updates?', 'update(?: the app)?'), '檢查更新'],
  [whole('(?:the |see (?:the )?|show (?:me )?(?:the |your )?|look (?:from |at )(?:the )?|view (?:from )?(?:the )?|from (?:the )?|switch to (?:the )?)?front(?: view| side)?(?: please)?'), '看正面'], [whole('(?:the |see (?:the )?|show (?:me )?(?:the |your )?|look (?:from |at )(?:the )?|view (?:from )?(?:the )?|from (?:the )?|switch to (?:the )?)?side(?: view)?(?: please)?'), '看側面'], [whole('(?:the |switch to (?:the )?|see (?:the )?|show (?:me )?(?:the )?)?(?:back|rear)(?: view| side)', '(?:look |view |see (?:it |you |her )?)?from (?:the back|behind)', 'show (?:me )?(?:the |your )back'), '看背面'],
  [whole('what can (?:i|you) (?:say|do|ask)(?: here| to you)?', '(?:what are |show (?:me )?|list |tell me )?(?:all )?(?:the |your )?(?:voice )?commands(?: are there)?', 'how do i (?:use|talk to) (?:this|you|it|the app)', 'instructions', 'help menu'), '你會什麼'],
  [whole('(?:start |begin |do |play )?(?:a |the )?full class(?:es)?'), '開始 Full Class'], [whole('(?:stop|end|quit|exit|leave|cancel) (?:the )?full class(?:es)?'), '停止 Full Class'], [whole('skip (?:the |this )?(?:show|story|intro)'), '跳過表演'],
  // questions with a sure answer
  [whole("what(?: are| is|'s| am) (?:we|this|i|that|it)(?: doing)?(?: (?:pose|move|1))?(?: called)?(?: now)?", 'what do i do(?: now)?', "(?:what|which)(?: pose| move| exercise)?(?: is|'s)? (?:this|it|that)(?: (?:pose|move|1))?(?: called)?", "what's the name of this(?: pose)?", 'where are we(?: now)?'), '現在做什麼'],
  [whole("what(?:'s| is|s| comes) next", "what(?:'s| is) the next (?:pose|1|move|exercise)", 'what do we do (?:next|after this)'), '接下來做什麼'],
  [whole("how (?:much longer|long is left|much(?: time)? (?:is left|left|more time|longer)|long left|many (?:more )?minutes(?: (?:left|to go|are left|more))?|much time do we have(?: left)?|long until (?:the end|it's over|we're done))", 'when (?:does|will|is) (?:it|this|the (?:class|lesson)) (?:end|finish|over|be over|done)', '(?:are we|is it) (?:almost |nearly )?(?:done|there|finished|over)(?: yet)?', '(?:the )?time left', 'how long (?:is|does) (?:it|this|the class)(?: take)?(?: left)?'), '還有多久'],
  [whole('how many (?:more )?(?:poses|moves|exercises)?(?: (?:are )?(?:left|to go|more|remaining|are there))?', 'which number (?:is this|are we on)'), '還剩幾個動作'],
  [whole('how (?:do|should|can) i do (?:it|this|that)(?: (?:pose|move|1))?', 'how (?:does|do) (?:this|it) (?:go|work)', 'show me how(?: to do (?:it|this))?', 'teach me(?: this)?', "i don't know how(?: to do (?:it|this))?", 'how'), '這個動作怎麼做'],
  [whole('(?:what are |tell me |give me )?(?:the |some |any |a )?(?:key points?|tips?|pointers|main points?)(?: for this| please)?', 'what (?:should|do) i (?:focus on|pay attention to)'), '動作要領'],
  [whole('what should i (?:be careful (?:of|about|with)|watch(?: out)? for|look out for|avoid)', '(?:are there )?(?:any )?(?:cautions?|warnings?|precautions?|risks?)', 'is (?:it|this)(?: pose)? (?:safe|dangerous)(?: for me)?', "who (?:shouldn't|should not|can't) do (?:it|this)(?: pose)?", 'who should(?: not|n\'t)? avoid (?:it|this)(?: pose)?'), '誰不能做'],
  [whole('how (?:do|should) i breathe(?: here| in this pose)?', '(?:the |about )?breathing', '(?:do i |should i )?(?:breathe |inhale )?(?:in )?or (?:breathe )?(?:out|exhale)', '(?:do i |should i )?breathe in or (?:breathe )?out', 'inhale or exhale', 'when do i (?:breathe (?:in|out)|inhale|exhale)'), '怎麼呼吸'],
  [whole('(?:is|was) (?:this|that|it|my (?:pose|form|posture|position))(?: pose)? (?:right|correct|ok|okay|good|alright)', "(?:am i|are we) doing (?:it|this|that|ok|okay|well|good)(?: (?:right|correctly|properly|ok|okay|well|alright))?", "how(?:'s| is) my (?:form|pose|posture|position)", 'how am i doing', 'how do i look', '(?:is it )?like this', 'check my (?:form|pose|posture)', 'what am i doing wrong', 'did i (?:do|get) (?:it|that|this) (?:right|correctly)', 'am i (?:right|correct)'), '我這樣對嗎'],
  [whole('(?:can|do) you see me(?: now)?'), '看得到我嗎'], [whole('(?:hello|hi|hey|hiya|greetings|good (?:morning|afternoon|evening))(?: (?:there|luna|coach|teacher|everyone))?', 'say (?:hello|hi)'), '你好'],
  // yes and no
  [whole('yes(?: (?:please|send it|do it|i do|i am|it is|sure|yes))?', 'yeah', 'yep', 'yup', 'correct', "that's right", 'right', 'exactly', 'affirmative', 'do it'), '對'], [whole('(?:please |yes )?(?:send|submit)(?: (?:it|that|this|the report))?'), '送出'], [whole('ok', 'okay', 'alright', 'all right', 'sure', 'fine', 'good', 'great', 'sounds good', 'got it'), '好'],
  [whole('no(?: (?:thanks|thank you|no|way|sorry))?', 'nope', 'nah', 'cancel(?: (?:it|that))?', 'never ?mind', 'forget it', "don't(?: (?:send|do)(?: it| that)?)?", 'no need', 'not really'), '不'], [whole("nothing(?:'s wrong| is wrong)?", 'no problem', 'false alarm'), '沒事'],
  [whole('start over', 'say it again from the start', 'let me start over'), '重新說'],
];
const YES_NO = new Set(['對', '送出', '好', '不', '沒事', '停', '暫停']);

// ——— Moving her about the town ———
const WAY = { forward: '前', forwards: '前', ahead: '前', straight: '前', 'straight ahead': '前', back: '後', backward: '後', backwards: '後', left: '左', right: '右', north: '北', south: '南', east: '東', west: '西' }, WAYS = '(?:to |toward |towards )?(?:the |your |my )?(straight ahead|forwards?|ahead|straight|backwards?|back|left|right|north|south|east|west)(?: side)?';
const FAR = '(?: (?:by |for |about )?(a|an|\\d+(?:\\.\\d+)?|a few|half a) (metres?|meters?|m|steps?|paces?|cm|centimetres?|centimeters?|feet|foot|ft|yards?))?';
function far(amount, unit) { if (!unit) return ''; const n = /^an?$/.test(amount) ? 1 : amount === 'a few' ? 3 : amount === 'half a' ? .5 : Number(amount); return /^(?:step|pace)/.test(unit) ? `${n}步` : /^(?:cm|centi)/.test(unit) ? `${n}公分` : /^(?:f|yard)/.test(unit) ? `${Math.round(n * (unit[0] === 'f' ? 30 : 91))}公分` : n < 1 ? `${n * 100}公分` : `${n}公尺`; }
const times = word => (word === 'once' ? 1 : word === 'twice' ? 2 : /^an?$/.test(word ?? '') ? 1 : Number(word));
const GO = '(?:walk|go|move|step|run|jog|head|take a walk)', MOVES = [
  [new RegExp(`^${GO} ${WAYS}${FAR}$`), m => `向${WAY[m[1]]}走${far(m[2], m[3])}`], [new RegExp(`^${GO}${FAR.replace(/\?$/, '')} ${WAYS}$`), m => `向${WAY[m[3]]}走${far(m[1], m[2])}`], [new RegExp(`^(?:take|walk|go|move)${FAR.replace(/\?$/, '')}(?: ${WAYS})?$`), m => `向${WAY[m[3]] ?? '前'}走${far(m[1], m[2])}`],
  [/^(?:walk|walk a (?:bit|little)|go for a walk)$/, () => '向前走'], [/^(?:come|walk) (?:here|over here|over|closer|closer to me|to me|over to me|toward me|towards me|this way)$/, () => '過來'], [/^(?:back up|step back)$/, () => '後退'],
  [/^(?:turn|rotate|spin) (?:to )?(?:the |your )?(left|right)(?: (?:by |for )?(\d+)(?: degrees?)?)?$/, m => `向${WAY[m[1]]}轉${m[2] ? `${m[2]}度` : ''}`], [/^(?:turn|rotate|spin) (\d+)(?: degrees?)? (?:to )?(?:the |your )?(left|right)$/, m => `向${WAY[m[2]]}轉${m[1]}度`],
  [/^(?:turn(?: around| back| round)?|about ?face|turn your back)$/, () => '轉身'], [/^(?:do )?(?:a |1 |full )*(?:spin|twirl|pirouette|turn in a circle|full turn|360)(?: around)?(?: once)?$/, () => '轉一圈'], [/^(?:spin|turn|twirl)(?: around)?(?: in circles?)? (twice|\d+)(?: times| circles)?$/, m => `轉${times(m[1])}圈`],
  [/^(?:face|look at|turn to|turn toward|turn towards|look toward) (?:me|us|the camera|here)$/, () => '看著我'], [/^(?:face|look) away(?: from me)?$|^turn your back (?:to|on) me$/, () => '背對我'], [/^(?:face|look|turn to(?:ward)?|turn towards) (?:the )?(north|south|east|west)$/, m => `面向${WAY[m[1]]}`],
  [/^(?:jump|hop|leap)(?: up| up and down| for me)?(?: (once|twice|a|\d+)(?: times?)?)?$/, m => (m[1] ? `跳${times(m[1])}下` : '跳')], [/^(?:do |make )?(a|\d+) (?:jumps?|hops?)$/, m => `跳${times(m[1])}下`],
  [/^(?:do |show me |perform )?(?:a |the |your )?(?:dance )?(?:strike ?out)(?: dance| cheer)?$/, () => '三振舞'], [/^(?:do |show me |perform )?(?:a |the |your )?(?:base ?hit|hit)(?: dance| cheer)$/, () => '安打舞'], [/^(?:do |show me |perform )?(?:a |the |your )?(?:home ?run)(?: dance| cheer)?$/, () => '全壘打舞'], [/^(?:dance (?:in circles|and spin|while spinning)|(?:do |show me )?(?:a |the )?spin(?:ning)? dance)$/, () => '轉圈跳舞'], [/^(?:dance with (?:your|the) arms|(?:do |show me )?(?:a |the )?arms? dance)$/, () => '揮手臂的舞'],
  [/^dance (?:longer|for longer|some more|more)$/, () => '跳久一點'], [/^(?:dance|do a dance|show me a dance|dance for (?:me|us)|show me your (?:dance )?moves|do the .{1,12} dance)(?: for (?:a )?(\d+)? ?(second|minute)s?)?$/, m => (m[2] ? `跳舞${m[1] ?? 1}${m[2] === 'minute' ? '分' : '秒'}` : '跳舞')],
  [/^(?:go |walk |come |get )?(?:back )?(?:to|on|onto) (?:the |your |my )?(?:yoga )?mat$|^return to the mat$/, () => '回到墊子'], [/^(?:zoom in|(?:come |get |move |bring )?(?:the camera |camera )?(?:a (?:bit|little) )?(?:closer|nearer)(?: with the camera)?)(?: a (?:bit|little)| more)*$/, () => '近一點'], [/^(?:zoom out|(?:move |pull )?(?:the camera |camera )?(?:a (?:bit|little) )?(?:further|farther|back|away)(?: away| back)?)(?: a (?:bit|little)| more)*$/, () => '遠一點'],
  [/^(?:show (?:me )?|see |look at )?(?:the )?(?:whole|entire|full) (?:town|city|map)(?: from above)?$|^(?:show (?:me )?|see )?(?:an? |the )?(?:overview|bird'?s ?eye view|aerial view|top view|view from above)(?: of (?:the )?(?:town|city))?$|^(?:look )?(?:from above|down on the town)$/, () => '俯瞰街景'],
  [/^(?:(?:take|get|call|catch|ride|hail|hop in|get in|i need|find)(?: me| us)? )?(?:a |the )?(?:taxi|cab)(?: to (?:the )?(north|south|hilltop|hill ?top|hill|mountain)(?: (?:stop|station))?)?$/, m => (m[1] ? `去${stop(m[1])}` : '坐計程車')], [/^(?:go to |take me to |to )?(?:the )?(north|south|hilltop|hill ?top|hill) (?:stop|station)$/, m => `去${stop(m[1])}`],
  [/^(?:(?:get|hop|step|climb) (?:out(?: of)?|off(?: of)?) (?:the |this |my )?(?:taxi|cab|car)(?: here| now)?|(?:get|hop) (?:off|out here)(?: here| now)?|exit (?:the )?(?:taxi|cab|car)|let me (?:out|off)(?: here| of the (?:taxi|cab|car))?|(?:drop|let) me off(?: here)?|stop here|stop the (?:taxi|cab|car)|leave the (?:taxi|cab))$/, () => '下車'],
];
const stop = word => (word === 'north' ? '北站' : word === 'south' ? '南站' : '山頂站');
function moves(said) {
  const parts = said.split(/ (?:and then|then|and) |^then /).filter(Boolean), out = [];
  for (const part of parts) { const hit = MOVES.map(([test, zh]) => { const m = test.exec(part); return m && zh(m); }).find(Boolean); if (!hit) return null; out.push(hit); }
  return out.length ? out.join('，') : null;
}

// ——— The sentence ———
const PRE = /^(?:(?:hey|hi|ok|okay|so|well|um+|uh+|er+|erm|oh|please|luna|aju|ajhong|coach|teacher|alright|now|just|and|but|actually|maybe|hmm+|then|first|excuse me|sorry) )+(?=.)/, ASK = /^(?:(?:can|could|would|will) (?:you|we|i)(?: please| just)?|may i|(?:i|we) (?:want|would like|need|have|wish)(?: you)?(?: to)?|i'd (?:like|love|rather)(?: you)?(?: to)?|i'm going to|i think i(?:'ll| will| need to| should| want to)?|i'll|let's|let us|let me|(?:we|you|i) should|shall we|should we|why don't we|how about|what about|tell her to|make her|do you mind if we) (?=.)/, POST = /(?: (?:please|now|for me|thanks|thank you|coach|luna|teacher|ok|okay|a (?:bit|little|moment|while)|for(?: just)? (?:a|1) (?:second|sec|minute|moment|bit|while)|if you can|would you|will you|right now|again please|then|today))+$/;
const REPORT = /^\W*(?:(?:hey|please|luna|coach|i(?: want| need|'d like| would like) to|can (?:i|you|we)|let me|let's)\W+)*report(?:\s+(?:an?|the|this))?(?:\s+(?:problem|bug|issue|error|fault))?(?:\s*(?:that|because|with|about))?\b[\s,.:;–-]*/i, TO = /^(?:go(?: back)? to|take me to|bring me to|walk to|run to|to|head to|visit|play|open|enter|let's (?:go|do)|do|start|switch to|change to|change it to|try|practi[cs]e|show me|begin|i want|choose|pick|select|see|go see|into|go into|go in) /;
/** → the app's own words for it, or null: it is no command. names: the levels, classes and poses there are, and choices: what is asked on the screen, both in Chinese; wish: she waits for the house somebody wants; pending: she is
 *  waiting for the line of a report, or a yes to it. tr: Chinese → English (language/index.js). */
export function understand(raw, { names = [], choices = [], pending = false, wish = false, tr } = {}) {
  english = tr; const all = plain(raw); if (!all || all.length > 160) return null;
  const line = REPORT.exec(String(raw)); if (line) { const rest = String(raw).slice(line[0].length).trim(), hurts = body(plain(rest), names); return !rest ? '回報問題' : hurts && !HERS.test(plain(rest)) ? hurts : `回報問題，${rest}`; }
  const less = strip(all), ways = less === all ? [all] : [all, less], command = said => COMMANDS.find(([test]) => test.test(said))?.[1];
  if (pending) { const found = ways.map(command).find(zh => YES_NO.has(zh)); return found ? (found === '不' ? '不要' : found) : body(all, names); }
  // While she waits for the house somebody wants (flow/company.js), 「a castle with a broken window」, 「a pet shop」 and 「make it bigger」 are of the house.
  const own = !wish || MINE.test(less) || !HOUSE.test(less);
  const wrong = body(own ? all : all.replace(/\b(?:broken|on fire|cramped|locked|stuck)\b/g, ' ').replace(/ +/g, ' ').trim(), names); if (wrong && wrong !== '沒事') return wrong;
  for (const said of ways) { const choice = chosen(said, choices); if (choice) return choice; }
  if (wrong && !ways.some(command)) return wrong;
  for (const said of ways) { const one = nth(said); if (one) return one; }
  if (wish && /^(?:start|begin) (?:over|again)$/.test(less)) return '重新說';
  if (wish && /\b(?:bigger|larger|smaller)$/.test(less)) return null;
  for (const said of ways) { const zh = command(said); if (zh) return zh === '不' ? '不是' : zh; }
  for (const said of ways) { const zh = moves(said); if (zh) return zh; }
  if (!wish && STOPS.test(all) && !/^(?:why|when|how|what|where|should|do i|did)\b/.test(all)) return '暫停'; // 「can you stop? I have to take my pills」 (issue 2886)
  const place = less.replace(TO, '').replace(TO, ''), name = wish && !GOES.test(less) ? null : called(place, names); if (name) return less !== place && /^(?:go|take|walk|run|head|visit|to|bring|enter|into)/.test(less) ? `去${name}` : LEVELS.has(name) ? `去${name}` : name;
  const change = String(raw).match(/^\W*(?:(?:please|can you|could you|i want to|i'd like to|let's)\s+)?(?:change (?:it|that|this) to|change to|make it|turn it into)\s+(.+?)[\s.!]*$/i); if (change && !wish) return `改成${change[1]}`;
  return null;
}
/** A plain ask to stop, with why before or after it. */
const FOR = '(?: please| now| here)?(?: for (?:a|1|one)(?: \\w+)?)?', WHY = "(?=$| (?:i|i'\\w+|im|ive|my|because|while|some\\w+|there\\S*|the (?:phone|door)|and) )";
const STOPS = new RegExp(`(?:^| )(?:can|could|would) (?:you|we) (?:please |just )?(?:pause|stop|wait|hold on)${FOR}${WHY}|^(?:please )?(?:pause|stop|wait|hold on)${FOR} (?:i|i'\\w+|im|ive|my|because|some\\w+|there\\S*) |(?:^| )i(?:'ve)? (?:need|have|want|got) to (?:stop|pause)(?=$| (?:and|so|because|for|now|here))`);
/** The words a wish for a house begins with, and those of somebody who wants to go somewhere. */
const HOUSE = /^(?:an?|some|\d+|with|put|add|build|make|change|give|house|castle)\b/, GOES = /^(?:go|take me|bring me|walk|run|head|visit|get me|back) /;
const LEVELS = new Set(PLACES.map(([, zh]) => zh));
function strip(all) { let said = all; for (let i = 0; i < 4; i++) { const was = said; said = said.replace(PRE, '').replace(ASK, '').replace(POST, ''); if (said === was) break; } return said.replace(/^(.{2,20}?)(?: \1)+$/, '$1'); }
/** 「the second one」, 「number two」, 「level three」, 「the second pose」, 「basics 2」. */
function nth(said) {
  const which = `(${ORDINALS.join('|')}|\\d+)`, number = w => (ORDINALS.indexOf(w) + 1 || Number(w)); let m;
  if ((m = said.match(new RegExp(`^(?:go to |play |start |take me to |open )?(?:the )?(?:(?:level|stage)(?: number)? ${which}|${which} (?:level|stage))$`)))) return `去第${number(m[1] ?? m[2])}關`;
  if ((m = said.match(new RegExp(`^(?:go to |do |start (?:with |at |from )?|from )?(?:the )?(?:(?:pose|move|exercise)(?: number)? ${which}|${which} (?:pose|move|movement|exercise))$`)))) return number(m[1] ?? m[2]) <= 10 ? `第${number(m[1] ?? m[2])}個動作` : null;
  if ((m = said.match(new RegExp(`^(?:i(?:'ll)? (?:choose|pick|take|want) |choose |pick |take )?(?:the )?(?:${which} (?:one|1|option|choice|answer)|(?:number|option|choice|answer) ${which}|(${ORDINALS.join('|')}))$`)))) return `第${number(m[1] ?? m[2] ?? m[3])}個`;
  return /^(?:the )?last (?:one|1|option|choice)$/.test(said) ? '最後一個' : null;
}
