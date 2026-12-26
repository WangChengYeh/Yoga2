// 哲學課堂's show: Luna takes the class to the agora of Athens, where Socrates asked people what they meant by the words they used;
// at each stop the person picks the question or the story (src/show-kit/play.js; the guide: src/buildings/README.md 「互動表演」).
import { play, at } from '../show-kit/play.js?v=0.20.111';
import { AXES, mirror } from '../show-kit/poses.js?v=0.20.111';

const { Y, Z } = AXES;

// The question board (the lead) is behind her on her left (x 1.45, z -2.9). Her arm out to her side points where her side faces:
// asking, she turns to her left (face 63) and her left arm goes out and up to the board, then she turns back to the class. The camera is wide enough for her, the board and the olive tree.
const camera = { at: [-.6, 1.6, 4.6], look: [.5, 1.3, -1.2] }, BOARD = { face: 63 }, FRONT = { x: 0, z: 0, face: 0 };
const poses = { toBoard: mirror({ RightArm: [[Z, -30], [Y, -12]], RightForeArm: [[Z, -8]], LeftArm: [[Z, -70], [Y, -20]] }) }; // the left arm out to her side and up
const toBoard = (keys, then) => [at(0, 'stand', FRONT), at(.6, 'stand', BOARD), ...keys.map(([t, pose]) => at(t, pose, BOARD)), at(keys.at(-1)[0] + .6, 'stand', FRONT), ...then];
const story = (tells, say, extra = {}) => ({ act: 'tell', gives: { think: 2 }, tells, say, ...extra });
export default play({
  id: 'philosophy', venue: 'philosophy', name: '哲學課堂', poses,
  talks: 'tell',
  meters: { think: { name: '思考', start: 0, max: 14 }, body: { name: '身體', start: 0, max: 4 } },
  opening: { act: 'hello', mood: 'joy', tells: 'Luna 站在雅典的廣場，柱廊下的木板寫著：什麼是正義？', say: '歡迎來到雅典！今天我們學蘇格拉底：一直問問題。' },
  rounds: [
    { ask: '第一站：雅典的廣場，西元前五世紀。', choices: [
      { text: '最有智慧的人', ...story('德爾菲的神諭說，沒有人比蘇格拉底更有智慧。他不信，到處去問自認聰明的人，發現他們其實不懂，自己至少知道自己不懂。', '我唯一知道的，就是我一無所知。', { act: 'tell', sets: 'oracle' }) },
      { text: '先做瑜伽暖身', act: 'stretch', lesson: true, gives: { body: 1 }, tells: '思考之前，先讓身體醒過來。', say: '先暖身，腦袋會更清楚。', back: { tells: '身體醒了，頭腦也醒了。', say: '好，現在來問問題。' } } ] },
    { ask: '第二站：老人克法洛斯說，正義就是說實話、欠的要還。朋友借你一把刀，後來他發瘋了來要回去，你還嗎？', choices: [
      { text: '還給他，欠的要還', ...story('蘇格拉底會再問：他拿刀去傷人怎麼辦？大家都會說這時不該還。所以「欠的要還」不是正義的全部。', '定義一碰到反例，就要重新想。', { act: 'ask', sets: 'justice' }) },
      { text: '不還，太危險了', ...story('蘇格拉底也是這樣想：這時不該還。所以「說實話、欠的要還」不是正義的定義，還要再找。', '你剛剛就用了一個反例！', { act: 'proud', sets: 'justice' }) } ] },
    { ask: '第三站：將軍拉克斯說，勇氣就是靈魂的堅持。不管對錯都堅持到底，算勇敢嗎？', choices: [
      { text: '算，堅持就是勇敢', ...story('蘇格拉底問：明知道會害了自己和別人，還硬撐，是勇敢還是笨？打仗時，有時聰明地退後才對。', '堅持之外，還要想對不對。', { act: 'ask', sets: 'courage' }) },
      { text: '不算，還要想對不對', ...story('蘇格拉底同意：笨的堅持不是勇氣。另一位將軍尼西亞斯說勇氣是知道什麼可怕，可是問下去，又變成了全部的美德。最後大家都說：我們還不知道。', '知道自己不知道，也是一種收穫。', { act: 'think', sets: 'courage' }) } ] },
    { ask: '第四站：兩個有名的難題。', choices: [
      { text: '虔誠的兩難', ...story('蘇格拉底問尤西弗羅：一件事是因為虔誠，所以神喜愛它？還是因為神喜愛它，所以才叫虔誠？', '兩個答案，都會帶出新的問題。', { act: 'think', sets: 'euthyphro' }) },
      { text: '學習就是回憶', ...story('在《美諾篇》，蘇格拉底只用問題，讓一個沒學過幾何的小奴隸自己發現：用正方形的對角線畫新的正方形，面積剛好變兩倍。', '答案不是我給的，是他自己找到的。', { act: 'show', sets: 'meno' }) } ] },
    { ask: '第五站：西元前 399 年，法庭。', choices: [
      { text: '未經檢視的人生', ...story('雅典人告他不敬神、帶壞年輕人。他在法庭上說：未經檢視的人生，不值得活。', '每天問自己：我這樣活，對嗎？', { act: 'proud', sets: 'apology' }) },
      { text: '雅典的牛虻', ...story('蘇格拉底說，自己像一隻牛虻，叮著雅典這匹又大又懶的馬，讓它醒著，不要睡著。', '被問問題，有時候很煩，但會讓人清醒。', { act: 'ask', sets: 'gadfly' }) } ] },
    { ask: '第六站：監獄裡的最後幾天。', choices: [
      { text: '不逃走', ...story('朋友克里同買通了獄卒，要帶他逃走。蘇格拉底說：別人對我不義，我不能也用不義回報，所以他留了下來。', '說到做到，連最後也一樣。', { act: 'bow', sets: 'crito' }) },
      { text: '飲下毒芹', ...story('他平靜地喝下毒芹汁，和學生談靈魂到最後。他最後說：我們欠阿斯克勒庇俄斯一隻公雞，記得還。', '他走得很平靜。', { act: 'bow', sets: 'hemlock' }) } ] },
    { ask: '最後一站：他的學生們。', choices: [
      { text: '柏拉圖的洞穴', ...story('柏拉圖說：一群人被綁在洞裡，只看得到牆上的影子，就以為那是真的。有人走出洞口看到太陽，回來說，卻沒人相信。', '我們看到的，會不會只是影子？', { act: 'show', sets: 'cave' }) },
      { text: '亞里斯多德的中庸', ...story('柏拉圖的學生亞里斯多德說：美德在兩個極端的中間。勇氣在魯莽和膽小之間，大方在浪費和小氣之間。', '剛剛好，最難，也最好。', { act: 'think', sets: 'mean' }) },
      { text: '做瑜伽收心', act: 'stretch', lesson: true, again: true, gives: { body: 1 }, tells: '問題問完了，換身體安靜下來。', say: '深呼吸，把今天的問題帶回家。', back: { tells: '身體靜下來了。', say: '今天的問題，帶回家慢慢想。' } } ] },
  ],
  // Every act ends with a second of standing: from there her hands go on (talks) while a story is longer than the act.
  acts: {
    hello: { caption: '歡迎來到雅典', camera, keys: [at(0, 'stand'), at(.5, 'wave'), at(1, 'wave2'), at(1.5, 'wave'), at(2.2, 'stand'), at(3.2, 'stand')] },
    tell: { caption: '聽故事', camera, keys: [at(0, 'stand'), at(.7, 'show'), at(2.4, 'show'), at(3.1, 'stand'), at(4.2, 'stand')] },
    ask: { caption: '問一個問題', camera, keys: toBoard([[1.3, 'toBoard'], [3, 'toBoard'], [3.5, 'stand']], [at(4.7, 'point', FRONT), at(5.8, 'point', FRONT), at(6.5, 'stand', FRONT), at(7.5, 'stand', FRONT)]) },
    think: { caption: '想一想', camera, keys: [at(0, 'stand'), at(.8, 'hold'), at(2.6, 'hold'), at(3.3, 'show'), at(4.4, 'stand'), at(5.4, 'stand')] },
    show: { caption: '看這裡', camera, keys: toBoard([[1.3, 'toBoard'], [3.2, 'toBoard'], [3.7, 'stand']], [at(4.4, 'stand', FRONT), at(5.4, 'stand', FRONT)]) },
    proud: { caption: '說得好', camera, keys: [at(0, 'stand'), at(.7, 'show'), at(1.8, 'show'), at(2.5, 'cheer'), at(3.6, 'cheer'), at(4.4, 'stand'), at(5.4, 'stand')] },
    bow: { caption: '致敬', camera, keys: [at(0, 'stand'), at(.8, 'bow'), at(2.4, 'bow'), at(3.2, 'stand'), at(4.2, 'stand')] },
    review: { caption: '一起複習', camera, keys: toBoard([[1.3, 'toBoard'], [2.6, 'toBoard'], [3.1, 'stand']], [at(4.2, 'clapOpen', FRONT), at(4.6, 'clap', FRONT), at(5, 'clapOpen', FRONT), at(5.4, 'clap', FRONT), at(6.1, 'stand', FRONT), at(7.1, 'stand', FRONT)]) },
    stretch: { caption: '伸展一下', camera, keys: [at(0, 'stand'), at(.8, 'over'), at(2.4, 'over'), at(3.2, 'tree'), at(4.8, 'tree'), at(5.6, 'stand'), at(6.6, 'stand')] },
  },
  endings: [
    { title: '小小蘇格拉底', text: '正義、勇氣、人生，你都問了一遍。', when: { think: 13 }, act: 'proud' },
    { title: '頭腦和身體都動了', text: '問題想了，身體也伸展了，真好。', when: { body: 2 }, act: 'stretch' },
    { title: '問題比答案重要', text: '今天的問題，帶回家慢慢想。', act: 'review' },
  ],
  music: { mood: 'calm' },
});
