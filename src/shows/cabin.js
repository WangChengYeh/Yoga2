// 破屋翻修, by gkmike (pull request 742): the 八點檔 of an heiress, a broken cabin and a stepmother, played as one chooses.
// Their story, their lines and their acting; written as a play (show-kit/play.js), so the app asks, goes to the yoga lesson
// and back, and remembers the endings. Her face cannot move (the GLB has no face bones), so a feeling is acted with the
// head, the shoulders and the whole body.
import { play, at } from '../show-kit/play.js?v=0.17.103';

const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], L = 'Left', R = 'Right';
// An arm from hanging down, in degrees: out to the side, forward, the elbow's bend, and how far the hand comes across her.
const arm = (s, { out = 14, fwd = 0, bend = 0, cross = 0 } = {}) => { const g = s === L ? 1 : -1; return { [s + 'Arm']: [[Z, g * (out - 90)], [X, -fwd]], [s + 'ForeArm']: [[Y, -g * bend], [X, cross]] }; };
const arms = how => ({ ...arm(L, how), ...arm(R, how) }), HIP = { out: 42, fwd: -12, bend: 55, cross: 80 };
const leg = (s, fwd, knee, out = 0) => ({ [s + 'UpLeg']: [[X, -fwd], [Z, (s === L ? 1 : -1) * out]], [s + 'Leg']: [[X, knee]], [s + 'Foot']: [[X, Math.max(-35, Math.min(35, fwd - knee))]] });
const STAND = { ...leg(L, 2, 3, 1), ...leg(R, 7, 14, 3) }, WIDE = { ...leg(L, 4, 6, 14), ...leg(R, 4, 6, 14) }, KNEEL = { ...leg(L, 78, 118, 2), ...leg(R, 30, 128, 4) }, CROUCH = { ...leg(L, 52, 88, 8), ...leg(R, 52, 88, 8) };
// The "face": pitch (down is more), tilt, turn.
const face = (pitch, tilt = 0, turn = 0) => ({ Neck: [[X, pitch * .55], [Z, tilt * .5], [Y, turn * .5]], Head: [[X, pitch * .45], [Z, tilt * .5], [Y, turn * .5]] });
const poses = {
  cold: { ...STAND, ...arms({ fwd: 22, bend: 100, cross: 62 }), Spine: [[X, 9]], Spine1: [[X, 7]], ...face(18) },
  calm: { ...STAND, ...arms({ fwd: 8, bend: 84, cross: 48 }), Spine: [[X, 4]], ...face(7) },
  glad: { ...WIDE, ...arms({ out: 138, bend: 10 }), Spine: [[X, -5]], ...face(-6, 6) },
  angry: { ...WIDE, ...arm(L, HIP), ...arm(R, { out: 20, bend: 12 }), Spine: [[X, 7]], ...face(10, 0, -14) },
  sad: { ...STAND, ...arms({ out: 12, fwd: 12, bend: 84, cross: 50 }), Spine: [[X, 13]], Spine1: [[X, 9]], ...face(26, 7) },
  startled: { ...WIDE, ...arms({ fwd: 35, bend: 128, cross: 42 }), Spine: [[X, -6]], ...face(-8) },
  open: { ...WIDE, ...arms({ out: 62, fwd: 35, bend: 12 }), Spine: [[X, -7]], Spine1: [[X, -4]], ...face(-8) },
  high: { ...WIDE, ...arms({ out: 162 }), Spine: [[X, -6]], ...face(-8, 5) },
  kneelCry: { ...KNEEL, ...arms({ fwd: 52, bend: 128, cross: 24 }), Spine: [[X, 17]], Spine1: [[X, 11]], ...face(30) },
  kneelDig: { ...KNEEL, ...arms({ fwd: 42, bend: 14, cross: 12 }), Spine: [[X, 12]], ...face(16, 6) },
  chopHigh: { ...WIDE, ...arms({ out: 6, fwd: 158, bend: 25, cross: 10 }), Spine: [[X, -9]], ...face(-6) },
  chopDown: { ...WIDE, ...arms({ out: 6, fwd: 58, bend: 12, cross: 12 }), Spine: [[X, 22]], Spine1: [[X, 10]], ...face(18) },
  warmHands: { ...STAND, ...arms({ out: 10, fwd: 48, bend: 42 }), Spine: [[X, 8]], ...face(10, 8) },
  hugCat: { ...CROUCH, ...arms({ fwd: 26, bend: 98, cross: 58 }), Spine: [[X, 13]], ...face(18, 10) },
  bowDeep: { ...STAND, ...arms({ out: 10, fwd: 22 }), Spine: [[X, 34]], Spine1: [[X, 16]], ...face(22) },
  accuse: { ...WIDE, ...arm(L, HIP), ...arm(R, { out: 8, fwd: 86 }), Spine: [[Y, 12], [X, 6]], ...face(6, 0, -18) },
  bowl: { ...STAND, ...arms({ fwd: 22, bend: 82, cross: 34 }), Spine: [[X, 6]], ...face(12, 7) },
  gnaw: { ...STAND, ...arm(L, { fwd: 42, bend: 122, cross: 38 }), ...arm(R, { out: 12 }), Spine: [[X, 9]], ...face(16, -8) },
  hammer: { ...WIDE, ...arm(L, { fwd: 42, bend: 48, cross: 20 }), ...arm(R, { out: 24, fwd: 118, bend: 62 }), Spine: [[X, 8]], ...face(12) },
  plant: { ...KNEEL, ...arms({ fwd: 50, bend: 26, cross: 16 }), Spine: [[X, 15]], ...face(20, 8) },
  fist: { ...WIDE, ...arm(L, HIP), ...arm(R, { out: 24, fwd: 140, bend: 48 }), Spine: [[X, -4]], ...face(-6, -6) },
  embrace: { ...STAND, ...arms({ fwd: 18, bend: 122, cross: 68 }), Spine: [[X, 7]], ...face(10, 12) },
  stretch: { ...WIDE, ...arm(L, { out: 168 }), ...arm(R, HIP), Spine: [[Z, -14]], ...face(-4, -12) },
};
// An act: from standing, through its poses, and back. shot: the room from a little to one side, or nearer.
const room = [.7, 1.65, 4.9], near = [-.5, 1.6, 3.9], camera = (from = room) => ({ at: from, look: [.1, .72, 0] });
const act = (from, ...keys) => ({ camera: camera(from), keys: [at(0, 'stand'), ...keys.map(([t, pose, where]) => at(t, pose, where)), at(keys.at(-1)[0] + .7, 'stand', { face: 0 })] });

export default play({
  id: 'cabin', venue: 'cabin', name: '破屋翻修', poses,
  meters: {
    warm: { name: '溫暖', start: 3, max: 10, empty: '太冷了，裹著毯子歇一下' },
    power: { name: '體力', start: 6, max: 10, empty: '累倒了，鄰居扶她回來歇著' },
    coins: { name: '金幣', start: 6, max: 12 },
  },
  rounds: [
    { ask: '繼母只留下這間破屋，風直灌進來，先做什麼？', choices: [
      { text: '換新玻璃', act: 'fix', cost: { coins: 3 }, gives: { warm: 3 }, sets: 'glass', caption: '風停了', say: '風停了！這才是千金該住的窗。' },
      { text: '毯子當窗簾', act: 'sew', cost: { power: 1 }, gives: { warm: 2 }, sets: 'curtain', caption: '犧牲一條蠶絲毯', say: '我的蠶絲毯，只好委屈你了。' },
      { text: '拆牆板去賣', act: 'chop', cost: { warm: 2 }, gives: { coins: 4 }, sets: 'wallHole', caption: '拆！', say: '這破屋欠我的，我自己拿！' } ] },
    { ask: '屋裡還是冷得像冰窖，怎麼取暖？', choices: [
      { text: '砌一座壁爐', act: 'fire', cost: { power: 3 }, gives: { warm: 4 }, sets: 'fire', caption: '火光亮起來了', say: '火！是火！我又活過來了！' },
      { text: '買小暖爐', act: 'fire', cost: { coins: 3 }, gives: { warm: 3 }, sets: 'stove', caption: '嗡嗡作響的小暖爐', say: '小小一台，比繼母的心還溫暖。' },
      { text: '燒掉破椅子', act: 'angry', cost: { power: 1 }, gives: { warm: 2 }, sets: 'chairBurnt', caption: '椅子燒得劈啪響', say: '椅子再傳家，也沒有人重要！' } ] },
    { ask: '窗外有一隻小貓，一直看著 Luna。', choices: [
      { text: '買魚請牠進來', act: 'cat', cost: { coins: 1 }, gives: { warm: 1 }, sets: 'cat', caption: '鈴鐺上刻著一個 L', say: '你的鈴鐺，怎麼跟我小時候的一樣？' },
      { text: '先顧好自己', act: 'sad', gives: { power: 1 }, caption: '小貓走進雪裡', say: '對不起，我連自己都顧不好。' } ] },
    { ask: '深夜有人敲門，是一位老婆婆。', choices: [
      { text: '請她喝熱茶', act: 'welcome', cost: { warm: 1 }, gives: { power: 1 }, sets: 'grandma', caption: '她握住 Luna 的手', say: '快進來！婆婆，您到底是誰？' },
      { text: '一起做瑜伽', act: 'stretch', lesson: true, gives: { warm: 3, power: 2 }, sets: 'grandma', caption: '身體暖了，話也多了', say: '婆婆的腰，比我還軟呢。' },
      { text: '隔著門婉拒', act: 'sad', gives: { warm: 1 }, caption: '腳印慢慢遠了', say: '我現在，誰也不敢相信。' } ] },
    { ask: '肚子咕嚕叫，吃什麼？', choices: [
      { text: '煮一鍋熱湯', act: 'soup', cost: { coins: 2 }, gives: { power: 3, warm: 1 }, sets: 'meal', caption: '香氣飄滿小屋', say: '熱湯下肚，我原諒了全世界。' },
      { text: '啃硬麵包', act: 'bread', gives: { power: 1 }, sets: 'bread', caption: '又乾又硬', say: '這麵包，硬得可以當武器。' },
      { text: '吃神秘罐頭', act: 'bread', cost: { warm: 1 }, gives: { power: 3 }, caption: '標籤被撕掉了', say: '是魚？是肉？是命運的味道！' } ] },
    { ask: '天花板掉下母親的信，屋頂也撐不住了！', choices: [
      { text: '用木板補屋頂', act: 'fix', cost: { power: 3 }, gives: { warm: 2 }, sets: 'roof', caption: '屋頂不漏水了', say: '屋頂補好了，母親的信慢慢看。' },
      { text: '改成天窗', act: 'high', cost: { coins: 4 }, gives: { warm: 1, power: 1 }, sets: 'skylight', caption: '星光照進來了', say: '星空下的破屋，繼母會嫉妒！' },
      { text: '接雪水種花', act: 'plant', cost: { warm: 1 }, gives: { power: 2 }, sets: 'plant', caption: '水桶裡的小花', say: '花開的時候，春天就來了。' } ] },
    { ask: '今晚零下二十度，外面颳起暴風雪。', choices: [
      { text: '買煤炭', act: 'fire', cost: { coins: 3 }, gives: { warm: 3 }, caption: '今晚穩了', say: '煤炭堆滿角落，今晚穩了！' },
      { text: '做瑜伽暖身', act: 'stretch', lesson: true, gives: { warm: 3, power: 2 }, caption: '身體就是暖爐', say: '零下二十度？我自己就是暖爐。' },
      { text: '燒掉餐桌', act: 'angry', cost: { power: 1 }, gives: { warm: 2 }, sets: 'tableBurnt', caption: '以後站著吃飯', say: '桌子沒了，可以再買！' } ] },
    { ask: '有人來信，說是失散的哥哥，想看房契。', choices: [
      { text: '讓小貓認一認', when: 'cat', act: 'accuse', gives: { coins: 3 }, sets: 'exposed', caption: '假哥哥嚇得掉了錢包', say: '連貓都不認得你，你是誰？' },
      { text: '找鄰居商量', act: 'thanks', cost: { power: 1 }, gives: { warm: 1 }, sets: 'neighbours', caption: '鄰居帶著熱茶來了', say: '原來大家都記得我母親。' },
      { text: '把信收起來', act: 'sad', gives: { power: 1 }, caption: '房契收好了', say: '房契是母親的，誰都不給。' } ] },
    { ask: '老婆婆端來燉菜，說她認識你母親。', when: 'grandma', choices: [
      { text: '聽她說故事', act: 'truth', cost: { power: 1 }, sets: 'truth', caption: '她是母親的奶媽', say: '原來，母親一直在等我回來。' },
      { text: '先吃飽再說', act: 'soup', gives: { power: 3, warm: 1 }, caption: '婆婆笑著又添一碗', say: '好吃！婆婆，再來一碗。' } ] },
    { ask: '信上說，遺產埋在地板底下。', choices: [
      { text: '挖開地板', act: 'dig', cost: { power: 3 }, gives: { coins: 5 }, sets: 'treasure', caption: '一箱金幣和日記', say: '母親真的留了東西給我！' },
      { text: '跟著小貓走', when: 'cat', act: 'dig', cost: { power: 1 }, gives: { coins: 3 }, sets: 'treasure', caption: '貓爪拍開了暗格', say: '小貓，你是母親派來的吧！' },
      { text: '算了，先休息', act: 'rest2', gives: { power: 3 }, caption: '遺產又不會跑', say: '人在，家就在。先睡飽。' } ] },
    { ask: '最冷的一夜過去，鄰居在門外張望。', choices: [
      { text: '辦暖房派對', act: 'welcome', cost: { coins: 3 }, gives: { warm: 2 }, sets: ['neighbours', 'party'], caption: '全鎮最暖的地方', say: '都進來！熱茶管夠！' },
      { text: '補好每一面牆', act: 'fix', cost: { power: 2 }, gives: { warm: 3 }, sets: 'wall', caption: '破屋像個堡壘', say: '牆補好了，寒潮儘管來！' },
      { text: '鋪一個瑜伽角', act: 'stretch', cost: { coins: 1 }, gives: { power: 2 }, sets: 'corner', caption: '陽光落在墊子上', say: '窗邊的瑜伽角，是我的起點。' } ] },
    { ask: '雪停了。這間屋子，以後是什麼？', choices: [
      { text: '我的家', act: 'triumph', gives: { warm: 1 }, caption: '律師被她嚇跑了', say: '這是我的家，誰都別想奪走！' },
      { text: '瑜伽教室', act: 'stretch', cost: { coins: 2 }, sets: 'studio', caption: '招牌掛起來了', say: '今天起，這裡是 Luna 瑜伽教室！' },
      { text: '大家的客廳', act: 'welcome', cost: { power: 1 }, sets: ['neighbours', 'party'], caption: '門一直開著', say: '想來就來，鑰匙在花盆下面。' } ] },
  ],
  acts: {
    rest: { camera: camera(), keys: [at(0, 'stand'), at(1.4, 'calm'), at(4.4, 'calm'), at(5.8, 'stand')] },
    fix: act(room, [.7, 'hammer'], [1.1, 'chopDown'], [1.6, 'hammer'], [2, 'chopDown'], [2.8, 'fist'], [3.6, 'fist']),
    sew: act(near, [.8, 'bowl'], [1.8, 'embrace'], [2.8, 'sad']),
    chop: act(room, [.7, 'chopHigh'], [1.1, 'chopDown'], [1.8, 'chopHigh'], [2.2, 'chopDown'], [3, 'angry'], [3.4, 'angry']),
    fire: act(room, [.8, 'cold'], [1.7, 'warmHands'], [2.7, 'warmHands'], [3.5, 'glad']),
    angry: act(room, [.7, 'angry'], [1.5, 'chopDown'], [2.4, 'warmHands'], [3.3, 'warmHands']),
    cat: act(near, [.7, 'startled'], [1.7, 'hugCat'], [3.3, 'hugCat']),
    sad: act(near, [.9, 'sad'], [2.8, 'sad']),
    welcome: act(room, [.7, 'startled'], [1.5, 'open'], [2.4, 'open'], [3.2, 'glad']),
    stretch: act(room, [.9, 'stretch'], [2.1, 'stretch'], [3, 'high'], [3.5, 'high']),
    soup: act(near, [.8, 'bowl'], [1.8, 'bowl'], [2.6, 'warmHands'], [3.4, 'glad']),
    bread: act(near, [.7, 'gnaw'], [1.4, 'gnaw', { face: -14 }], [2.1, 'gnaw', { face: 10 }], [3, 'sad']),
    high: act(room, [.8, 'open'], [1.8, 'high'], [3, 'high']),
    plant: act(room, [1, 'plant'], [3, 'plant']),
    accuse: act(room, [.7, 'startled'], [1.4, 'accuse'], [2.5, 'accuse'], [3.1, 'angry']),
    thanks: act(room, [.7, 'startled'], [1.6, 'bowDeep'], [2.4, 'bowDeep'], [3.2, 'embrace']),
    truth: act(near, [.6, 'startled'], [1.7, 'kneelCry'], [3, 'kneelCry'], [4, 'embrace']),
    dig: act(room, [1, 'kneelDig'], [2.2, 'kneelDig'], [3.2, 'high'], [3.8, 'high']),
    rest2: act(near, [.9, 'calm'], [2.6, 'embrace']),
    triumph: act(room, [.7, 'fist'], [1.5, 'high'], [2.3, 'fist'], [3.1, 'glad']),
  },
  // From the top, the first that fits.
  endings: [
    { title: '遺產女王', text: '真相和遺產都到手，破屋留下來當紀念館。', when: ['truth', 'treasure', 'exposed'], act: 'triumph' },
    { title: '夢幻暖宮', text: '小貓、鄰居、瑜伽角，這才是真正的家。', when: ['cat', 'neighbours', 'corner'], act: 'triumph' },
    { title: '瑜伽教室開張', text: '天天客滿，繼母也來報名，排在候補最後一位。', when: 'studio', act: 'stretch' },
    { title: '暖房派對女王', text: '小鎮最熱鬧的地方。家人，是可以自己選的。', when: 'party', act: 'welcome' },
    { title: '還會漏風的小屋', text: '牆有風，心是暖的。下次一定修得更好。', when: 'wallHole', unless: 'wall', act: 'rest2' },
    { title: '星空下的小屋', text: '每晚躺著數星星，繼母看了都要嫉妒。', when: 'skylight', act: 'high' },
    { title: '小貓的家', text: '小貓是這裡的主人，Luna 是牠的人類。', when: 'cat', act: 'cat' },
    { title: '能睡好覺的小屋', text: '破屋變成了小屋，Luna 在這裡安頓下來。', act: 'triumph' },
  ],
  // What she has in her hands: a hammer, a bowl, the bread.
  props({ THREE, group, hand }) {
    const paint = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: .7, ...o }), make = (...parts) => { const g = new THREE.Group(); for (const [geometry, color, o] of parts) { const m = new THREE.Mesh(geometry, paint(color, o)); m.castShadow = true; g.add(m); } g.visible = false; group.add(g); return g; };
    const hammer = make([new THREE.CylinderGeometry(.016, .016, .34, 8).translate(0, .1, 0), 0x8a6238], [new THREE.BoxGeometry(.15, .06, .06).translate(0, .27, 0), 0x59636b, { metalness: .5 }]);
    const bowl = make([new THREE.CylinderGeometry(.11, .07, .09, 18), 0xf0eadc], [new THREE.CylinderGeometry(.1, .1, .01, 18).translate(0, .042, 0), 0xe8a34e]), bread = make([new THREE.CapsuleGeometry(.04, .16, 4, 10).rotateZ(Math.PI / 2), 0xd8a540]);
    return { update(second, { act: doing, at: t }) {
      hammer.visible = ['fix', 'chop'].includes(doing) && t > .5 && t < 3; if (hammer.visible) { hammer.position.copy(hand('right')); hammer.rotation.z = doing === 'fix' ? -.5 : -.2; }
      bowl.visible = doing === 'soup' && t > .5 && t < 2.2; if (bowl.visible) bowl.position.copy(hand()).y += .03;
      bread.visible = doing === 'bread' && t > .4 && t < 2.5; if (bread.visible) bread.position.copy(hand('left'));
    } };
  },
  music: { mood: 'calm', bpm: 80 },
});
