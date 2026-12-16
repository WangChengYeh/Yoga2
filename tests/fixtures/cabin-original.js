// 流程層・破屋翻修小遊戲 (docs/PLAY_LEVELS.md): the one owner of the renovation game's state.
// Pure data + reducer: the panel only draws renovationView(state), play-levels.js only asks this
// module what a choice does, and the venue only paints the flags it is handed. No DOM, no three.js.
//
// The 八點檔 loop: Luna, exiled heiress, is freezing in the broken cabin her family hid from her.
// Twelve decision rounds; every round offers a positive, a negative and a mixed choice. Coins
// （金幣） and wood （木材） buy repairs; house warmth （溫暖） and comfort （舒適） shape the ending;
// body temperature （體溫） and stamina （體力） are survival — either at zero is a death ending.
// Cold rounds drain temperature unless the house is warm; living drains stamina. Food restores
// stamina (some of it is a trap), real yoga (the level's lesson, mid-game) restores temperature
// at stamina's cost. Traps pay off or blow up rounds later; achievements persist across games.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const ACHIEVEMENT_KEY = 'yoga2.renovation.achievements.v1';

export const MOODS = Object.freeze({
joy: Object.freeze({ icon: '😊', label: '喜'}),
anger: Object.freeze({ icon: '😠', label: '怒'}),
sad: Object.freeze({ icon: '😢', label: '哀'}),
surprise: Object.freeze({ icon: '😲', label: '驚'}),
});

export const ACHIEVEMENTS = Object.freeze([
{ id: 'first-fire', icon: '🔥', name: '第一把火', hint: '觸發：砌壁爐或買小暖爐'},
{ id: 'cat-ally', icon: '🐱', name: '小貓同盟', hint: '觸發：第 2 輪修好窗後讓小貓進來'},
{ id: 'wall-breaker', icon: '🪓', name: '拆牆專家', hint: '觸發：砍牆/拆樑累計 3 次（小心屋塌）'},
{ id: 'furniture-burner', icon: '🪑', name: '家具火葬場', hint: '觸發：燒椅子/桌子/床/書累計 2 次'},
{ id: 'yoga-3', icon: '🧘', name: '寒冬瑜伽王', hint: '觸發：完成 3 次真瑜伽課暖身'},
{ id: 'can-survivor', icon: '🥫', name: '神秘罐頭倖存者', hint: '觸發：吃神秘罐頭並撐過第 6 輪'},
{ id: 'grandma-truth', icon: '👵', name: '老婆婆的秘密', hint: '觸發：請老婆婆進屋，再吃她的燉菜'},
{ id: 'rich', icon: '💰', name: '破屋富婆', hint: '觸發：金幣累積到 14'},
{ id: 'warm-heart', icon: '🌡️', name: '熱血沸騰', hint: '觸發：體溫升到 90'},
{ id: 'betrayal-seen', icon: '💔', name: '看穿背叛', hint: '觸發：先收留小貓或老婆婆，再識破假哥哥'},
{ id: 'death-cold', icon: '🧊', name: '凍結的八點檔', hint: '觸發：體溫歸零（死亡結局）'},
{ id: 'death-tired', icon: '💀', name: '累倒在雪地', hint: '觸發：體力歸零（死亡結局）'},
{ id: 'dream-ending', icon: '🏰', name: '夢幻暖宮', hint: '觸發：達成夢幻暖宮大結局（高分＋小貓＋鄰居）'},
].map(Object.freeze));

export const initialRenovation = (achievements = []) => Object.freeze({
step: 0, coins: 8, wood: 3, warmth: 0, comfort: 0, temp: 64, stamina: 72,
flags: Object.freeze({}), counts: Object.freeze({}), history: Object.freeze([]),
delayed: Object.freeze([]), achievements: Object.freeze([...achievements]),
newAchievements: Object.freeze([]), pendingYoga: false, dead: null, done: false,
mood: 'sad', line: '我明明是豪門千金，為什麼會淪落到在破屋裡發抖……',
message: '暴風雪夜，Luna 被趕出豪門，只剩這間漏風破屋。先修哪裡？',
act: null,
});

// kind: 'positive' | 'negative' | 'mixed' — every round has at least one of each.
// Effects: cost/coins/wood/warmth/comfort/temp/stamina, flags, tag (counted for achievements),
// delayed: [{ after: rounds later,...effects, message}], yoga: real lesson mid-game.
const STEPS = [
{ prompt: '繼母把 Luna 趕進暴風雪，還丟下一句：「這間破屋，就是妳的遺產！」寒風從破窗灌進來，先修哪裡？',
choices: () => [
{ id: 'glass', kind: 'positive', label: '✨換新玻璃（金幣3）', cost: { coins: 3}, warmth: 3, comfort: 1, temp: 4, flags: { windowFixed: true}, mood: 'joy', line: '風停了！這才是千金該住的窗！', message: '新玻璃裝好了，屋裡亮了起來，繼母的嘲笑被擋在窗外。'},
{ id: 'curtain', kind: 'mixed', label: '🛏️掛厚毯子當窗簾（舒適↑但毯子沒了）', warmth: 2, comfort: 2, temp: -4, flags: { curtain: true}, mood: 'sad', line: '我的蠶絲毯……為了活命，只能犧牲妳了。', message: '厚毯子擋住寒風，可是今晚沒有毯子蓋了。'},
{ id: 'gather', kind: 'mixed', label: '🪵冒雪撿木材（木材↑↑體溫↓）', wood: 5, temp: -10, stamina: -8, flags: { gathered: true}, mood: 'surprise', line: '豪門千金親自撿柴，這劇情我給滿分！', message: 'Luna 撿回一大捆木材，手指卻凍得發紫。'},
{ id: 'chop-wall', kind: 'negative', label: '🪓砍牆壁的木頭（木材↑↑↑但更冷）', wood: 7, warmth: -2, temp: -12, comfort: -2, flags: { wallHole: true}, tag: 'chop', mood: 'anger', line: '拆！都拆！這破屋欠我的，我自己拿回來！', message: '牆被砍出一個大洞，木材堆成山，寒風也長驅直入。'},
]},
{ prompt: '屋子還是冷得像冰窖，窗外有一隻小貓盯著 Luna，眼睛裡寫滿了故事。怎麼取暖？',
choices: s => [
{ id: 'fireplace', kind: 'positive', label: '🔥砌壁爐（木材3）', cost: { wood: 3}, warmth: 4, comfort: 2, temp: 10, flags: { fireplace: true}, mood: 'joy', line: '火！是火！我 Luna 又活過來了！', message: '壁爐點起來了，火光照亮 Luna 倔強的臉。'},
{ id: 'stove', kind: 'mixed', label: '♨️買小暖爐（金幣4，之後要買燃料）', cost: { coins: 4}, warmth: 3, comfort: 1, temp: 8, flags: { stove: true}, mood: 'joy', line: '嗡嗡作響的小暖爐，竟比繼母的心還溫暖。', message: '小暖爐運轉起來，但燃料總有一天會燒完……'},
{ id: 'burn-chair', kind: 'negative', label: '🪑燒掉祖傳破椅子（暖但沒地方坐）', warmth: 3, comfort: -3, temp: 9, flags: { chairBurned: true}, tag: 'burn', mood: 'anger', line: '祖傳的椅子又怎樣！活著才能談傳承！', message: '破椅子燒得劈啪作響，Luna 站著取暖，眼神悲壯。'},
...(s.flags.windowFixed || s.flags.curtain
? [{ id: 'cat', kind: 'positive', label: '🐱讓小貓進來（牠好像認識這間屋）', warmth: 1, comfort: 3, temp: 3, flags: { cat: true}, mood: 'joy', line: '小貓，你脖子上的鈴鐺……怎麼跟我小時候的一樣？', message: '小貓鑽進來窩在 Luna 腳邊，鈴鐺上刻著一個「L」。'}]
: [{ id: 'burn-books', kind: 'negative', label: '📚燒掉書架上的舊書', warmth: 2, comfort: -2, temp: 6, flags: { booksBurned: true}, tag: 'burn', mood: 'sad', line: '這些書……等等，裡面好像夾著什麼？燒掉就沒了。', message: '舊書化成灰，灰裡閃過一張泛黃的照片，來不及看清。'}]),
]},
{ prompt: '深夜敲門聲！一位老婆婆站在雪裡：「小姐，我等妳二十年了……」Luna 冷得快站不住了。',
choices: () => [
{ id: 'grandma', kind: 'positive', label: '👵請老婆婆進來喝熱水', comfort: 2, temp: 2, flags: { grandma: true}, mood: 'surprise', line: '二十年？婆婆，妳到底是誰……', message: '老婆婆握住 Luna 的手：「妳母親，當年也住過這間屋。」', delayed: [{ after: 2, stamina: 16, temp: 6, message: '老婆婆半夜起來熬了薑湯，Luna 喝完渾身發熱，體力大增！'}]},
{ id: 'yoga-1', kind: 'mixed', label: '🧘做瑜伽暖身（真上課：體溫↑體力↓）', yoga: true, mood: 'joy', line: '冷到極點，就用瑜伽把自己點燃！', message: 'Luna 鋪開瑜伽墊，決定用一堂課救自己。'},
{ id: 'slam-door', kind: 'negative', label: '🚪摔門趕人（她掉了一個錢包）', coins: 5, comfort: -2, temp: -4, flags: { grandmaRejected: true}, mood: 'anger', line: '我再也不相信任何人！……這錢包裡怎麼有我的照片？', message: '老婆婆消失在雪裡，地上留著錢包和一張 Luna 嬰兒時的照片。'},
{ id: 'sell-blanket', kind: 'mixed', label: '💸把最後的毛毯賣給路人（金幣↑體溫↓↓）', coins: 4, temp: -14, comfort: -1, mood: 'sad', line: '尊嚴和體溫，我選擇了金幣……我真可悲。', message: '路人抱著毛毯走了，Luna 在冷風中數著金幣發抖。'},
]},
{ prompt: '肚子咕嚕作響，廚房櫃子裡藏著食物，也藏著陷阱。吃什麼？',
choices: () => [
{ id: 'soup', kind: 'positive', label: '🍲煮一鍋熱湯（金幣2）', cost: { coins: 2}, stamina: 22, temp: 8, comfort: 1, flags: { meal: true}, mood: 'joy', line: '熱湯下肚，這一刻我原諒了全世界。', message: '熱湯的香氣飄滿小屋，Luna 的臉頰恢復血色。'},
{ id: 'bread', kind: 'mixed', label: '🍞啃乾麵包（體力↑但噎得半死）', stamina: 12, temp: -3, flags: { bread: true}, mood: 'sad', line: '這麵包硬得可以當武器……繼母，妳等著。', message: '麵包又乾又硬，但至少肚子不叫了。'},
{ id: 'mystery-can', kind: 'negative', label: '🥫吃神秘罐頭（標籤被撕掉了）', stamina: 18, temp: 2, flags: { can: true}, tag: 'can', mood: 'surprise', line: '這味道……是魚？是肉？是命運的味道！', message: '罐頭意外地好吃，Luna 覺得自己充滿力量。只是肚子好像怪怪的……', delayed: [{ after: 1, stamina: -20, temp: -8, flags: { sick: true}, message: '神秘罐頭發威了！Luna 上吐下瀉，體力體溫一起崩盤！'}]},
{ id: 'eat-snow', kind: 'negative', label: '❄️吃雪充飢（免費，但……）', stamina: 4, temp: -16, mood: 'sad', line: '雪的味道，是貧窮的味道。', message: '雪在嘴裡化開，Luna 冷得牙齒打顫。'},
]},
{ prompt: '雪水滴滴答答，天花板夾層掉出一封信：「給我的女兒……」還沒看完，屋頂快塌了！',
choices: () => [
{ id: 'patch-roof', kind: 'positive', label: '🏠用木板補屋頂（木材3）', cost: { wood: 3}, warmth: 2, comfort: 2, temp: 5, flags: { roofFixed: true}, mood: 'joy', line: '屋頂補好了，母親的信，我慢慢看。', message: '屋頂不再漏水，信上寫著：這間屋子底下，埋著真正的遺產。'},
{ id: 'skylight', kind: 'mixed', label: '🌌改成天窗（金幣5，浪漫但漏風）', cost: { coins: 5}, warmth: 1, comfort: 4, temp: -2, flags: { skylight: true}, mood: 'joy', line: '星空下的破屋，繼母看了都要嫉妒！', message: '天窗透進星光，美是美，冷也是真冷。'},
{ id: 'bucket', kind: 'mixed', label: '🪣水桶接水種花（舒適↑寒氣↑）', comfort: 3, warmth: -1, temp: -6, flags: { plant: true}, mood: 'sad', line: '花開的時候，我的春天就來了……吧？', message: '水桶裡種了小花，寒氣卻從屋頂鑽進來。'},
{ id: 'tear-beams', kind: 'negative', label: '🪓拆屋頂樑柱當柴（木材↑↑屋頂更破）', wood: 6, warmth: -2, temp: -10, comfort: -2, flags: { beamsTorn: true}, tag: 'chop', mood: 'anger', line: '樑柱又怎樣！我命由我不由天！', message: '樑柱拆下來了，屋頂凹了一大塊，雪直接下進屋裡。'},
]},
{ prompt: '氣象說今晚零下二十度，繼母在電視上笑著說：「我女兒在國外度假呢。」Luna 握緊拳頭。',
choices: () => [
{ id: 'buy-coal', kind: 'positive', label: '🪨買煤炭囤貨（金幣4）', cost: { coins: 4}, warmth: 2, temp: 12, flags: { coal: true}, mood: 'joy', line: '煤炭燒起來，繼母的笑容我遲早親手撕碎！', message: '煤炭堆滿角落，今晚穩了。'},
{ id: 'yoga-2', kind: 'mixed', label: '🧘暴風雪瑜伽（真上課：體溫↑體力↓）', yoga: true, mood: 'joy', line: '零下二十度又如何，我的身體就是暖爐！', message: '窗外暴風雪，屋內 Luna 開始拜日式。'},
{ id: 'burn-table', kind: 'mixed', label: '🔥燒掉餐桌（暖一晚，之後站著吃飯）', warmth: 3, comfort: -3, temp: 12, flags: { tableBurned: true}, tag: 'burn', mood: 'anger', line: '桌子沒了可以再買，命沒了就什麼都沒了！', message: '餐桌燒得旺旺的，Luna 站著吃完晚餐，像個戰士。'},
{ id: 'chop-wall-2', kind: 'negative', label: '🪓再砍一面牆（木材↑↑↑牆洞更大）', wood: 7, warmth: -2, temp: -14, comfort: -2, flags: { wallHole: true}, tag: 'chop', mood: 'anger', line: '牆啊牆，你也背叛我，那就一起毀滅吧！', message: '第二個牆洞出現，寒風在屋裡開起演唱會。'},
]},
{ prompt: '一封信送到：「妹妹，我是你失散多年的哥哥，繼母騙了我們所有人！把房契給我，我幫妳奪回一切！」',
choices: s => {
const warned = s.flags.grandma || s.flags.cat;
return [
warned
? { id: 'expose-brother', kind: 'positive', label: '💔識破哥哥（小貓/婆婆早已警告）', coins: 4, comfort: 2, flags: { brotherExposed: true}, mood: 'anger', line: '你根本不是我哥！真正的哥哥，左手有顆痣！', message: '假哥哥被拆穿，慌忙逃走，還掉了一袋金幣。'}
: { id: 'trust-brother', kind: 'mixed', label: '😭相信哥哥，交出房契副本', comfort: 2, flags: { brotherTrusted: true}, mood: 'joy', line: '哥哥……我終於不是一個人了！', message: '哥哥感動落淚，拿著房契副本離開。他的笑容，好像有點不對勁……', delayed: [{ after: 2, coins: -6, comfort: -3, flags: { betrayed: true}, message: '真相大白！假哥哥拿房契去抵押，Luna 的金幣被凍結，背叛的滋味比暴風雪還冷！'}]},
{ id: 'neighbors-help', kind: 'positive', label: '🏘️向鄰居求助修屋', warmth: 1, comfort: 3, stamina: 6, flags: { neighbors: true}, mood: 'joy', line: '原來這條街的人，都記得我母親的好。', message: '鄰居們帶著工具和熱茶來了，破屋第一次有了人氣。'},
{ id: 'ignore-letter', kind: 'negative', label: '✉️把信燒了，誰都不信', warmth: 1, comfort: -3, temp: 3, tag: 'burn', mood: 'sad', line: '信任是奢侈品，我買不起。', message: '信化成灰，Luna 的心也跟著冷了一截。'},
{ id: 'mortgage', kind: 'mixed', label: '💸抵押房契換現金（金幣↑↑但屋子可能沒了）', coins: 8, comfort: -2, flags: { mortgaged: true}, mood: 'sad', line: '母親留給我的屋子……先借我活下去吧。', message: '金幣到手，但房契上多了一個紅色的章。'},
];
}},
{ prompt: '老婆婆的聲音從門外傳來，或者是鄰居的敲門聲。肚子又餓了，這次吃什麼？',
choices: s => [
s.flags.grandma
? { id: 'grandma-stew', kind: 'positive', label: '👵婆婆的燉菜＋身世真相', stamina: 24, temp: 10, comfort: 2, flags: { grandmaTruth: true, meal: true}, mood: 'surprise', line: '什麼？！婆婆妳是……我母親的……！', message: '燉菜熱氣騰騰，老婆婆說出真相：她是 Luna 母親的奶媽，遺產就埋在屋下。'}
: { id: 'neighbor-bread', kind: 'positive', label: '🍞鄰居送來熱麵包', stamina: 16, temp: 5, comfort: 2, flags: { bread: true}, mood: 'joy', line: '熱麵包的香氣，是人間煙火的味道。', message: '鄰居的麵包還冒著熱氣，Luna 眼眶濕了。'},
{ id: 'cook-feast', kind: 'mixed', label: '🍳自己下廚大餐（金幣3，累但滿足）', cost: { coins: 3}, stamina: 18, temp: 10, comfort: 2, flags: { meal: true}, mood: 'joy', line: '豪門千金下廚，這集收視率要爆了！', message: 'Luna 做出一桌菜，累得手抖，心卻滿滿的。'},
{ id: 'expired-cake', kind: 'negative', label: '🎂吃繼母寄來的蛋糕（她會這麼好心？）', stamina: 14, temp: 2, mood: 'surprise', line: '繼母寄蛋糕？太陽從西邊出來了？', message: '蛋糕甜得不像話，Luna 邊吃邊哭。只是……肚子開始絞痛。', delayed: [{ after: 1, stamina: -18, temp: -10, flags: { sick: true}, message: '蛋糕裡有瀉藥！繼母的「好心」果然是陷阱，Luna 抱著肚子在地上打滾！'}]},
{ id: 'work-hungry', kind: 'mixed', label: '🪵餓著肚子劈柴（木材↑體力↓↓）', wood: 5, stamina: -16, temp: -4, mood: 'anger', line: '餓算什麼！劈柴的聲音就是我的戰歌！', message: '柴劈了一大堆，Luna 的手臂酸得抬不起來。'},
]},
{ prompt: '母親的信說遺產埋在屋下。地板下傳來空洞的聲音，小貓對著角落喵喵叫。',
choices: s => [
{ id: 'dig-treasure', kind: 'positive', label: '⛏️挖開地板找遺產（累，但可能翻身）', stamina: -18, temp: -6, coins: s.flags.wallHole? 10: 6, flags: { treasure: true}, mood: 'surprise', line: '金幣！母親真的留了遺產給我！', message: '地板下埋著一箱金幣和母親的日記，Luna 哭到停不下來。'},
{ id: 'yoga-3', kind: 'mixed', label: '🧘遺產瑜伽（真上課：體溫↑體力↓）', yoga: true, mood: 'joy', line: '先把身體練好，遺產跑不掉！', message: 'Luna 在遺產箱旁邊鋪開瑜伽墊，畫面荒謬又勵志。'},
s.flags.cat
? { id: 'cat-box', kind: 'positive', label: '🐱小貓帶路開暗格', coins: 8, comfort: 3, flags: { treasure: true, catHero: true}, mood: 'joy', line: '小貓！你果然是母親派來守護我的！', message: '小貓爪子一拍，暗格彈開，裡面是房契正本和金幣！'}
: { id: 'sealed-box', kind: 'negative', label: '📦硬撬密封鐵盒（裡面有什麼？）', stamina: -10, temp: -8, coins: 2, mood: 'surprise', line: '啊啊啊是蜘蛛！一整盒蜘蛛！！', message: '鐵盒裡全是蜘蛛和兩枚金幣，Luna 尖叫到鄰居都醒了。'},
{ id: 'sell-deed', kind: 'negative', label: '💸把破屋賣給建商（金幣↑↑但無家可歸）', coins: 12, comfort: -5, flags: { soldDeed: true}, mood: 'sad', line: '賣了……母親的屋子，我親手賣了。', message: '建商笑著簽約，Luna 握著金幣，心裡空了一大塊。'},
]},
{ prompt: '氣象主播嚴肅地說：「今晚是入冬最冷的一夜。」繼母的律師也在路上了。撐過去！',
choices: () => [
{ id: 'reinforce', kind: 'positive', label: '🧱加固牆壁補牆洞（木材4）', cost: { wood: 4}, warmth: 3, comfort: 2, temp: 8, flags: { reinforced: true, wallHole: false}, mood: 'joy', line: '牆補好了，寒潮你儘管來！', message: 'Luna 親手補好牆洞，破屋第一次像個堡壘。'},
{ id: 'buy-fuel', kind: 'positive', label: '🪨買最後一批燃料（金幣4）', cost: { coins: 4}, warmth: 2, temp: 14, flags: { coal: true}, mood: 'joy', line: '燃料滿倉，今晚誰都別想凍死我！', message: '燃料堆成小山，火光映著 Luna 的笑臉。'},
{ id: 'burn-bed', kind: 'mixed', label: '🛏️燒掉床取暖（暖，但今晚睡地板）', warmth: 4, comfort: -4, temp: 14, flags: { bedBurned: true}, tag: 'burn', mood: 'anger', line: '床沒了睡地板，地板沒了……我還有瑜伽墊！', message: '床燒得旺旺的，Luna 在地板上鋪好瑜伽墊，悲壯入睡。'},
{ id: 'chop-wall-3', kind: 'negative', label: '🪓砍最後一面牆（木材↑↑↑屋子快塌了）', wood: 8, warmth: -3, temp: -16, comfort: -3, flags: { wallHole: true}, tag: 'chop', mood: 'anger', line: '拆拆拆！大不了同歸於盡！', message: '牆倒了一半，雪直接灌進來，屋子發出呻吟。'},
]},
{ prompt: '寒潮過後，鄰居們在門外張望。Luna 站在門口，這一刻，她想怎麼過？',
choices: s => [
{ id: 'party', kind: s.warmth >= 6? 'positive': 'mixed', label: '🎉邀鄰居暖房派對', comfort: 5, stamina: s.warmth >= 6? 8: -10, temp: s.warmth >= 6? 6: -8, flags: { neighbors: true, party: true}, mood: 'joy', line: '都進來！這間破屋，今晚是全鎮最暖的地方！', message: s.warmth >= 6? '派對大成功，鄰居帶來食物和笑聲，Luna 被愛包圍。': '屋子太冷，鄰居們抖著離開，派對變成災難現場。'},
{ id: 'hotpot', kind: 'positive', label: '🍲煮火鍋犒賞自己（金幣3）', cost: { coins: 3}, stamina: 24, temp: 12, comfort: 2, flags: { meal: true}, mood: 'joy', line: '火鍋的熱氣，就是幸福的形狀。', message: '火鍋咕嘟咕嘟，Luna 吃得滿頭大汗，活過來了。'},
{ id: 'can-2', kind: 'negative', label: '🥫再吃一罐神秘罐頭（賭一把）', stamina: 20, temp: 2, flags: { can: true}, tag: 'can', mood: 'surprise', line: '上次沒死，這次……應該也沒事吧？', message: '罐頭還是那個味道，命運還是那個命運。', delayed: [{ after: 1, stamina: -22, temp: -10, flags: { sick: true}, message: '神秘罐頭二度發威！Luna 倒在地上，發誓再也不吃來路不明的東西！'}]},
{ id: 'yoga-corner', kind: 'mixed', label: '🧘鋪瑜伽角（木材2，舒適↑體力↓）', cost: { wood: 2}, comfort: 4, stamina: -6, temp: 4, flags: { yogaCorner: true}, mood: 'joy', line: '窗邊的瑜伽角，是我重生的起點。', message: '瑜伽角鋪好了，陽光落在墊子上，像母親的擁抱。'},
]},
{ prompt: '雪停了，太陽升起，繼母的律師站在門口，臉色鐵青。Luna 深吸一口氣，做出最後的決定。',
choices: s => [
{ id: 'rebuild', kind: 'positive', label: '🏡留在破屋，親手重建人生', comfort: 4, temp: 6, flags: { rebuild: true}, mood: 'joy', line: '這間破屋是我的家，誰都別想奪走！', message: 'Luna 挺直腰桿，律師被她的氣勢震退。'},
{ id: 'yoga-studio', kind: (s.counts.yoga || 0) >= 1? 'positive': 'mixed', label: '🧘把破屋改成瑜伽教室', comfort: 5, coins: 4, stamina: -8, flags: { studio: true}, mood: 'joy', line: '從今天起，這裡是 Luna 瑜伽教室！', message: '招牌掛起來了，鄰居們排隊報名，破屋變成小鎮地標。'},
{ id: 'sell-developer', kind: 'mixed', label: '💸高價賣給建商，遠走高飛', coins: 14, comfort: -3, flags: { soldDeed: true}, mood: 'sad', line: '錢到手了，心卻留在了這間破屋。', message: 'Luna 拖著行李離開，小貓在門口看著她，喵了一聲。'},
{ id: 'burn-house', kind: 'negative', label: '🔥一把火燒了破屋騙保險', coins: 10, comfort: -6, warmth: -4, flags: { houseBurned: true}, tag: 'burn', mood: 'anger', line: '燒吧！燒掉過去，我要重新開始！', message: '火焰沖天，保險公司的人在遠處冷笑——他們早就盯上她了。'},
]},
];

export const RENOVATION_STEPS = STEPS.length;

// ---- Stage performance (the person, 2026-12-16: 「每個選擇事件演出要觸動感人，像是舞台劇」) ----
// Every choice maps to a named act; shows/renovation.js choreographs it on Luna's rig
// (her GLB has no morph targets and no face bones — verified in the file: one mesh,
// zero targets, bones stop at Neck/Head — so expression is head/neck/shoulders/hands
// plus venue light, snow and sparkles). durationMs is how long the panel stays folded
// while the act and its subtitles play; important beats run longer.
export const RENOVATION_ACTS = Object.freeze(Object.fromEntries([
  ['sunrise', 3400], ['sacrifice', 3000], ['shiver-carry', 3000], ['axe-chop', 3200],
  ['warm-hands', 3200], ['burn-drama', 3400], ['hug-cat', 3600], ['revelation', 4000],
  ['bow-thanks', 3200], ['anger-point', 3000], ['heartbreak', 3600], ['hold-soup', 3200],
  ['gnaw-bread', 2800], ['suspicious-eat', 3200], ['freeze', 3200], ['hammer-fix', 3000],
  ['stargaze', 3400], ['plant-hope', 3000], ['triumph', 3200], ['accuse', 3600],
  ['embrace-hope', 3400], ['welcome-arms', 3400], ['treasure-cry', 4000], ['spider-panic', 3000],
  ['yoga-glow', 3600], ['villain-laugh', 3800], ['faint', 4000], ['celebration', 4000],
  ['joy', 3000], ['anger', 3000], ['sad', 3000], ['surprise', 3000],
].map(([id, durationMs]) => [id, Object.freeze({ id, durationMs })])));

const ACT_BY_CHOICE = Object.freeze({
  glass: 'sunrise', curtain: 'sacrifice', gather: 'shiver-carry',
  'chop-wall': 'axe-chop', 'chop-wall-2': 'axe-chop', 'chop-wall-3': 'axe-chop', 'tear-beams': 'axe-chop',
  fireplace: 'warm-hands', stove: 'warm-hands',
  'burn-chair': 'burn-drama', 'burn-books': 'burn-drama', 'burn-table': 'burn-drama',
  'burn-bed': 'burn-drama', 'ignore-letter': 'burn-drama',
  cat: 'hug-cat', 'cat-box': 'hug-cat',
  grandma: 'revelation', 'grandma-stew': 'revelation',
  'slam-door': 'anger-point', 'sell-blanket': 'heartbreak', mortgage: 'heartbreak',
  'sell-deed': 'heartbreak', 'sell-developer': 'heartbreak',
  soup: 'hold-soup', hotpot: 'hold-soup', 'cook-feast': 'hold-soup', 'neighbor-bread': 'hold-soup',
  bread: 'gnaw-bread', 'mystery-can': 'suspicious-eat', 'can-2': 'suspicious-eat',
  'expired-cake': 'suspicious-eat', 'eat-snow': 'freeze',
  'patch-roof': 'hammer-fix', reinforce: 'hammer-fix', skylight: 'stargaze', bucket: 'plant-hope',
  'buy-coal': 'triumph', 'buy-fuel': 'triumph',
  'expose-brother': 'accuse', 'trust-brother': 'embrace-hope',
  'neighbors-help': 'welcome-arms', party: 'welcome-arms',
  'work-hungry': 'axe-chop', 'dig-treasure': 'treasure-cry', 'sealed-box': 'spider-panic',
  'yoga-corner': 'yoga-glow', 'yoga-studio': 'yoga-glow', 'yoga-done': 'yoga-glow', rebuild: 'sunrise',
  'burn-house': 'villain-laugh',
});
export const renovationActFor = (choiceId, mood = 'joy', ending = null) => {
  if (ending?.id === 'death-cold' || ending?.id === 'death-tired') return 'faint';
  if (ending && ending.rank <= 3) return 'celebration';
  if (ending) return 'heartbreak';
  return ACT_BY_CHOICE[choiceId] || mood || 'joy';
};

// Numeric changes of one act, for the bar animations in the panel.
const DELTA_FIELDS = Object.freeze([
  ['temp', '🌡️', '體溫'], ['stamina', '💪', '體力'], ['coins', '🪙', '金幣'],
  ['wood', '🪵', '木材'], ['warmth', '🔥', '溫暖'], ['comfort', '🛋️', '舒適'],
]);
export function renovationDeltas(before, after) {
  return Object.freeze(DELTA_FIELDS
    .map(([kind, icon, label]) => Object.freeze({ kind, icon, label, delta: (after[kind] || 0) - (before[kind] || 0) }))
    .filter(d => d.delta !== 0));
}

// Stage subtitles for an act: narrator sentences first, then Luna's line. Pure data;
// the panel plays them over the scene while it is folded. Timing is deliberately slow
// (the person, 2026-12-16: 「台詞消失太快，要慢慢吐字停留一陣子再消失」): each
// character types at 70–110 ms, then the finished line holds 1.7–2.6 s before the next.
// Long lines get a semantic line break after a mid-line punctuation mark so the phone
// never wraps mid-phrase or leaves a single orphan character.
export function renovationWrapLine(text) {
  const t = String(text || '');
  if (t.length <= 20) return t;
  let best = -1;
  for (let i = 6; i < t.length - 5; i++)
    if ('，、；：'.includes(t[i]) && (best < 0 || Math.abs(i - t.length / 2) < Math.abs(best - t.length / 2))) best = i;
  return best > 0 ? `${t.slice(0, best + 1)}\n${t.slice(best + 1)}` : t;
}
export function renovationSubtitles(act) {
  if (!act) return Object.freeze([]);
  const sentences = String(act.message || '').split(/(?<=[。！？…])/).map(x => x.trim()).filter(Boolean);
  const lines = [
    ...sentences.slice(0, 2).map(text => ({ who: 'narrator', text })),
    ...(act.line ? [{ who: 'luna', text: act.line }] : []),
  ];
  if (!lines.length) return Object.freeze([]);
  let at = 0;
  return Object.freeze(lines.map(l => {
    const text = renovationWrapLine(l.text), len = text.replace(/\n/g, '').length;
    const typeMs = Math.round(Math.max(70, Math.min(110, 118 - len * 1.6)));
    const holdMs = Math.round(Math.max(1700, Math.min(2600, 1350 + len * 42)));
    const dur = len * typeMs + holdMs;
    const out = Object.freeze({ who: l.who, text, at, dur, typeMs, holdMs }); at += dur; return out;
  }));
}

function makeAct(before, after, choiceId) {
  const ending = renovationEnding(after);
  const id = renovationActFor(choiceId, after.mood, ending);
  const base = { message: after.message, line: after.line };
  const subMs = renovationSubtitles(base).reduce((a, l) => a + l.dur, 0);
  return Object.freeze({
    seq: (before.act?.seq || 0) + 1, id, choiceId, mood: after.mood,
    // The panel stays folded until the subtitles have typed and held (plus a breath).
    durationMs: Math.max(RENOVATION_ACTS[id]?.durationMs || 3000, subMs + 450),
    message: after.message, line: after.line,
    deltas: renovationDeltas(before, after),
    ending: ending ? ending.id : null,
  });
}

function priced(state, choice) {
const missing = Object.entries(choice.cost || {}).find(([k, v]) => state[k] < v);
return Object.freeze({
id: choice.id, label: choice.label, kind: choice.kind, yoga: Boolean(choice.yoga),
disabled: Boolean(missing), why: missing? (missing[0] === 'coins'? '金幣不夠': '木材不夠'): '',
});
}

export function renovationChoices(state) {
if (state.done || state.dead) return [];
const list = STEPS[state.step].choices(state);
// Cold or exhausted: an emergency yoga rescue is always on the table (real lesson).
if ((state.temp <= 38 || state.stamina <= 22) &&!list.some(c => c.yoga))
list.push({ id: 'yoga-emergency', kind: 'mixed', label: '🧘緊急瑜伽暖身（真上課：體溫↑體力↓）', yoga: true, mood: 'surprise', line: '不行了……先做瑜伽救命！', message: 'Luna 搖搖欲墜，鋪開瑜伽墊自救。'});
return list.map(c => priced(state, c));
}

export function renovationScore(state) {
return Math.max(0, Math.round(state.warmth * 7 + state.comfort * 6 + state.coins * 2 + state.wood
+ state.temp *.5 + state.stamina *.4 + (state.counts?.yoga || 0) * 8));
}

const ENDINGS = [
{ id: 'death-cold', rank: 12, title: '🧊 凍結的八點檔', text: '體溫歸零。Luna 倒在雪地裡，手裡還握著母親的信。繼母在葬禮上哭得最大聲——演技滿分。'},
{ id: 'death-tired', rank: 11, title: '💀 累倒在雪地', text: '體力歸零。Luna 累倒在破屋門口，夢裡她還是那個無憂無慮的千金。小貓守了她一整夜。'},
{ id: 'house-burned', rank: 10, title: '🔥 保險詐欺未遂', text: '破屋燒了，保險一毛沒賠，Luna 還被調查。繼母在電視上說：「我就知道她會這樣。」'},
{ id: 'ruin', rank: 9, title: '🏚️ 牆倒屋塌', text: '牆砍太多，屋子終於塌了。Luna 站在廢墟上，木材倒是堆得像座小山。'},
{ id: 'sick', rank: 8, title: '🤒 病懨懨的春天', text: '春天來了，Luna 卻病得起不了床。神秘罐頭的詛咒，成了小鎮傳說。'},
{ id: 'sold', rank: 7, title: '💸 賣屋遠走', text: 'Luna 帶著錢離開小鎮，成了有錢人。只是每個雪夜，她都會想起那間破屋和那隻貓。'},
{ id: 'shabby', rank: 6, title: '🥶 還是有點冷的小屋', text: '屋子能住了，但還是漏風。Luna 裹著毯子說：「再玩一次，我一定修得更好。」'},
{ id: 'ordinary', rank: 5, title: '🏠 能住人的小屋', text: '破屋變成了小屋，Luna 在這裡安頓下來。繼母的律師再也沒來過。'},
{ id: 'cat-home', rank: 4, title: '🐱 小貓的家', text: '小貓成了屋子的主人，Luna 是牠的人類。鈴鐺上的「L」，原來是母親留下的記號。'},
{ id: 'party', rank: 3, title: '🎉 暖房派對女王', text: '破屋成了小鎮最熱鬧的地方，每週派對不斷。Luna 說，家人是可以自己選的。'},
{ id: 'studio', rank: 2, title: '🧘 瑜伽教室開張', text: 'Luna 瑜伽教室天天客滿，繼母也偷偷來報名，還被排在候補名單最後一位。'},
{ id: 'hidden-heir', rank: 1, title: '👑 隱藏結局・遺產女王', text: '遺產、房契、真相全部到手！Luna 奪回豪門，卻把破屋留下來當紀念館。繼母連夜搬走，據說去了很遠的地方。'},
{ id: 'dream', rank: 0, title: '🏰 夢幻暖宮大結局', text: '壁爐、天窗、小貓、鄰居、瑜伽角——破屋變成了夢幻暖宮。Luna 站在門口說：「這才是我真正的家。」全劇終，收視冠軍！'},
];
export const RENOVATION_ENDINGS = Object.freeze(ENDINGS.map(e => Object.freeze({...e})));

export function renovationEnding(state) {
if (!state.done &&!state.dead) return null;
const f = state.flags || {}, score = renovationScore(state);
const pick = id => { const e = ENDINGS.find(x => x.id === id); return Object.freeze({...e, score, text: `${e.title}（${score} 分）${e.text}`});};
if (state.dead === 'cold' || state.temp <= 0) return pick('death-cold');
if (state.dead === 'tired' || state.stamina <= 0) return pick('death-tired');
if (f.houseBurned) return pick('house-burned');
if ((state.counts?.chop || 0) >= 3 && state.warmth <= 2) return pick('ruin');
if (f.sick && state.stamina <= 30) return pick('sick');
if (f.soldDeed &&!f.rebuild &&!f.studio) return pick('sold');
if (f.treasure && f.grandmaTruth && score >= 120) return pick('hidden-heir');
if (score >= 150 && f.cat && f.neighbors) return pick('dream');
if (f.studio && (state.counts?.yoga || 0) >= 2) return pick('studio');
if (f.party && state.comfort >= 10) return pick('party');
if (f.cat && state.comfort >= 8) return pick('cat-home');
if (score >= 95) return pick('ordinary');
return pick('shabby');
}

function unlock(state) {
const f = state.flags, c = state.counts, got = [];
const has = id => state.achievements.includes(id);
const check = (id, ok) => { if (ok &&!has(id) &&!got.includes(id)) got.push(id);};
check('first-fire', f.fireplace || f.stove);
check('cat-ally', f.cat);
check('wall-breaker', (c.chop || 0) >= 3);
check('furniture-burner', (c.burn || 0) >= 2);
check('yoga-3', (c.yoga || 0) >= 3);
check('can-survivor', f.can &&!state.dead && state.step >= 6);
check('grandma-truth', f.grandmaTruth);
check('rich', state.coins >= 14);
check('warm-heart', state.temp >= 90);
check('betrayal-seen', f.brotherExposed);
check('death-cold', state.dead === 'cold');
check('death-tired', state.dead === 'tired');
check('dream-ending', state.done && renovationEnding(state)?.id === 'dream');
return got;
}

function applyEffects(state, fx) {
return {
coins: clamp(state.coins + (fx.coins || 0), 0, 99),
wood: clamp(state.wood + (fx.wood || 0), 0, 99),
warmth: clamp(state.warmth + (fx.warmth || 0), -4, 14),
comfort: clamp(state.comfort + (fx.comfort || 0), -6, 16),
temp: clamp(state.temp + (fx.temp || 0), 0, 100),
stamina: clamp(state.stamina + (fx.stamina || 0), 0, 100),
flags: Object.freeze({...state.flags,...(fx.flags || {})}),
};
}

function settle(state, message) {
// Delayed consequences landing now, then the cold night itself.
let s = state, notes = [];
const due = s.delayed.filter(d => d.at <= s.step), later = s.delayed.filter(d => d.at > s.step);
for (const d of due) { s = {...s,...applyEffects(s, d)}; if (d.message) notes.push(d.message);}
s = {...s, delayed: Object.freeze(later)};
if (!s.pendingYoga && s.step < STEPS.length) {
const chill = s.warmth >= 7? 5: s.warmth >= 4? 0: -(7 - s.warmth) - (s.flags.wallHole? 4: 0);
s = {...s, temp: clamp(s.temp + chill, 0, 100), stamina: clamp(s.stamina - 3, 0, 100)};
}
const dead = s.temp <= 0? 'cold': s.stamina <= 0? 'tired': null;
s = {...s, dead, done: Boolean(dead) || s.step >= STEPS.length,
message: [...notes, message].filter(Boolean).join(' ')};
const fresh = unlock(s);
return Object.freeze({...s, achievements: Object.freeze([...s.achievements,...fresh]),
newAchievements: Object.freeze(fresh)});
}

export function chooseRenovation(state, id) {
if (state.done || state.dead || state.pendingYoga) return state;
const list = STEPS[state.step].choices(state);
if ((state.temp <= 38 || state.stamina <= 22) &&!list.some(c => c.yoga))
list.push({ id: 'yoga-emergency', kind: 'mixed', yoga: true, mood: 'surprise', line: '不行了……先做瑜伽救命！', message: 'Luna 搖搖欲墜，鋪開瑜伽墊自救。'});
const choice = list.find(c => c.id === id);
if (!choice || priced(state, choice).disabled) return state;
const cost = choice.cost || {};
let s = {...state, step: state.step + 1,
coins: state.coins - (cost.coins || 0), wood: state.wood - (cost.wood || 0),
counts: Object.freeze({...state.counts,...(choice.tag? { [choice.tag]: (state.counts[choice.tag] || 0) + 1}: {})}),
history: Object.freeze([...state.history, id]),
mood: choice.mood || 'joy', line: choice.line || '',
pendingYoga: Boolean(choice.yoga),
delayed: Object.freeze([...state.delayed,...(choice.delayed || []).map(d => ({...d, at: state.step + (d.after || 1)}))])};
if (!choice.yoga) s = {...s,...applyEffects(s, choice)};
const settled = settle(s, choice.message);
return Object.freeze({...settled, act: makeAct(state, settled, id)});
}

// The real lesson finished (play-levels sends her to the mat and back): temperature up,
// stamina down. This is the only way the yoga effect lands — never from the button alone.
export function applyRenovationYoga(state) {
if (!state.pendingYoga) return state;
const s = {...state, pendingYoga: false,
counts: Object.freeze({...state.counts, yoga: (state.counts.yoga || 0) + 1}),
flags: Object.freeze({...state.flags, yogaCorner: state.flags.yogaCorner || (state.counts.yoga || 0) >= 1}),
mood: 'joy', line: '做完瑜伽，身體熱起來了！這就是活著的感覺！'};
const settled = settle({...s,...applyEffects(s, { temp: 24, stamina: -14})},
'一堂瑜伽課做完，Luna 渾身發熱，體溫大升——只是腿有點軟。');
return Object.freeze({...settled, act: makeAct(state, settled, 'yoga-done')});
}

export function renovationView(state) {
const ending = renovationEnding(state);
const danger = state.temp <= 30? '⚠️體溫危險！再冷下去會凍死，快取暖或做瑜伽！'
: state.stamina <= 25? '⚠️體力危險！再累下去會倒下，快吃東西休息！': '';
return Object.freeze({
step: state.step, steps: STEPS.length, done: state.done, dead: state.dead,
prompt: ending? ending.text: STEPS[state.step].prompt,
message: state.message, danger, pendingYoga: state.pendingYoga,
mood: Object.freeze({ id: state.mood,...MOODS[state.mood], line: state.line}),
resources: `金幣 ${state.coins} · 木材 ${state.wood} · 溫暖 ${state.warmth} · 舒適 ${state.comfort}`,
vitals: Object.freeze({ temp: state.temp, stamina: state.stamina,
text: `🌡️體溫 ${state.temp} · 💪體力 ${state.stamina}`}),
choices: renovationChoices(state),
flags: state.flags, warmth: state.warmth, comfort: state.comfort, ending,
coins: state.coins, wood: state.wood,
act: state.act ? Object.freeze({...state.act, subtitles: renovationSubtitles(state.act)}) : null,
achievements: Object.freeze(ACHIEVEMENTS.map(a => Object.freeze({...a, unlocked: state.achievements.includes(a.id)}))),
newAchievements: Object.freeze(state.newAchievements.map(id => ACHIEVEMENTS.find(a => a.id === id)?.name).filter(Boolean)),
});
}

export function createRenovationGame({ storage = null} = {}) {
const load = () => { try { return JSON.parse(storage?.getItem(ACHIEVEMENT_KEY) || '[]');} catch { return [];}};
let kept = load().filter(id => ACHIEVEMENTS.some(a => a.id === id));
let state = initialRenovation(kept);
const save = () => { kept = [...state.achievements]; try { storage?.setItem(ACHIEVEMENT_KEY, JSON.stringify(kept));} catch {}};
const wrap = next => { const changed = next!== state; state = next; if (changed) save();
return { changed, view: renovationView(state)};};
return {
reset() { state = initialRenovation(kept); return renovationView(state);},
choose(id) { return wrap(chooseRenovation(state, id));},
yogaDone() { return wrap(applyRenovationYoga(state));},
get view() { return renovationView(state);},
get done() { return state.done;},
get state() { return state;},
};
}
