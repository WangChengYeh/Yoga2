// 夜總會: 8 original Lyria 4 vocal dance hits (6 Mandarin + 2 English, beat-locked section choreography, keyPoses & live karaoke lyrics)
// plus 12 streaming Web Audio dances in a 10-minute nonstop DJ party.
import { danceParty } from '../show-kit/dance-party.js?v=0.21.43';

const SONGS = Object.freeze([
  {
    id: 'neon-heartbeat', title: '霓虹心跳', file: 'neon-heartbeat.mp3', style: 'diva', backdrop: 'neon',
    bpm: 123.99, phase: .040, duration: 84.29,
    keyPoses: [
      ['intro-sway', 4.1], ['diva-hip-turn', 14.5], ['stage-pivot', 20.2], ['waack-build', 26.8],
      ['drop-freeze', 30.8], ['chorus-glide', 36.2], ['disco-whip', 47.4], ['spin-orbit', 56.9],
      ['arm-circle', 61.9], ['hold-freeze', 63.85], ['jump-climax', 66.3], ['final-chorus', 72.5],
      ['kpop-sprint', 79.5], ['ending-pose', 83.4],
    ],
    sections: [
      { start: 0, end: 8.3, style: 'sweet', beatOff: 0 },
      { start: 8.3, end: 23.5, style: 'diva', beatOff: 0 },
      { start: 23.5, end: 30.05, style: 'waack', beatOff: 4 },
      { start: 30.05, end: 31.48, style: 'hiphop', freezeBeat: 10 },
      { start: 31.48, end: 41.3, style: 'diva', beatOff: 12 },
      { start: 41.3, end: 53.3, style: 'waack', beatOff: 16 },
      { start: 53.3, end: 60.5, style: 'spin', beatOff: 4 },
      { start: 60.5, end: 63.35, style: 'arms', beatOff: 8 },
      { start: 63.35, end: 64.35, style: 'diva', freezeBeat: 7 },
      { start: 64.35, end: 68.25, style: 'homerun', beatOff: 12 },
      { start: 68.25, end: 76.8, style: 'diva', beatOff: 12 },
      { start: 76.8, end: 82.3, style: 'kpop', beatOff: 16 },
      { start: 82.3, end: 85, style: 'diva', ending: true },
    ],
    lyrics: [ // every line that is sung, at its own time (docs/examples/neon-heartbeat/lyrics.srt)
      [1.96, 5.48, 'Yeah! Nightclub lights on!'],
      [5.48, 8.28, '心跳加速，準備好了嗎？'],
      [8.28, 12.1, '夜色剛降落，霓虹開始閃爍'],
      [12.1, 15.2, '高跟鞋踩碎，所有的煩惱和沉默'],
      [15.95, 19.85, '鏡球在轉動，舞台正對著我'],
      [19.85, 23.5, '不要再發呆，跟著鼓點一起擺動'],
      [23.5, 27.5, '把雙手舉高，節奏越跳越快，整個小鎮都跟著節拍搖擺'],
      [27.6, 30.03, '屏住呼吸，燈光全部打開'],
      [30.03, 31.48, '3, 2, 1！Let’s go!'],
      [31.48, 35.8, '左一步，右一步，心跳碰碰碰，甩個手，轉個圈，全場看我衝'],
      [35.8, 39.2, '閃耀的霓虹，點亮整片夜空'],
      [39.2, 41.28, 'Hey! 跟著節拍一起嗨到失控'],
      [41.28, 46.76, '左一步，右一步，節奏動次動，點個頭，扭個腰，煩惱全清空'],
      [46.76, 50.8, '今晚的舞台，誰都無法擋住我'],
      [50.95, 53.32, 'Dance all night! 一起嗨到最高峰！'],
      [53.32, 60.5, 'Hey! Left, right, spin around!'],
      [60.55, 64.3, '雙手畫個圈，卡點停一秒！'],
      [64.4, 68.2, 'Boom! Boom! Boom! 全場跳起來！'],
      [68.24, 72.88, '左一步，右一步，心跳碰碰碰，甩個手，轉個圈，全場看我衝'],
      [72.88, 76.8, '閃耀的霓虹，點亮整片夜空'],
      [76.8, 79.2, 'Hey! 跟著節拍一起嗨到失控'],
      [79.3, 80.9, 'Dance all night! Yeah!'],
      [81.0, 83.8, '霓虹心跳，嗨到最高峰！'],
    ],
  },
  {
    id: 'sugar-wink', title: '甜心眨眼', file: 'sugar-wink.mp3', style: 'sweet', backdrop: 'candy',
    bpm: 118.00, phase: .085, duration: 80.26,
    keyPoses: [
      ['intro-heart', 4.1], ['sweet-step', 16.2], ['knee-build', 27.6], ['wink-freeze', 31.75],
      ['chorus-heart', 37.6], ['tiptoe-whip', 46.9], ['heart-arms', 55.2], ['spin-freeze', 60.15],
      ['jump-open', 63.0], ['final-sweet', 71.5], ['ending-pose', 79.2],
    ],
    sections: [
      { start: 0, end: 8.2, style: 'sweet', beatOff: 0 },
      { start: 8.2, end: 24.2, style: 'sweet', beatOff: 4 },
      { start: 24.2, end: 31.0, style: 'happy', beatOff: 0 },
      { start: 31.0, end: 32.5, style: 'sweet', freezeBeat: 6 },
      { start: 32.5, end: 42.8, style: 'sweet', beatOff: 12 },
      { start: 42.8, end: 51.0, style: 'waack', beatOff: 8 },
      { start: 51.0, end: 59.5, style: 'arms', beatOff: 0 },
      { start: 59.5, end: 60.8, style: 'sweet', freezeBeat: 14 },
      { start: 60.8, end: 65.1, style: 'homerun', beatOff: 4 },
      { start: 65.1, end: 78.0, style: 'sweet', beatOff: 16 },
      { start: 78.0, end: 81, style: 'sweet', ending: true },
    ],
    lyrics: [
      [0.5, 2.6, 'Ding! Ding! Sweet time!'],
      [2.7, 4.7, 'La-la-la, la-la-la'],
      [4.8, 6.1, '準備好了嗎？'],
      [6.2, 7.8, '一起比個心！'],
      [8.1, 11.5, '草莓味晚風，吹過霓虹街口'],
      [12, 15.5, '彩色泡泡糖，在節拍裡跳動'],
      [15.9, 19.7, '托起小下巴，微笑看著鏡頭'],
      [20, 23.9, '把所有壞心情，全部都放在腦後'],
      [24.1, 26.1, '左邊點一下，右邊轉一圈'],
      [26.2, 28.5, '幸福的魔法，就在這一瞬間'],
      [28.5, 30.6, '數到三，一起眨個眼'],
      [30.7, 32.1, '1, 2, 3！Wink!'],
      [32.5, 35, '眨個眼，啾咪啾咪，甜到心裡去'],
      [35, 37, '比個心，轉個圈，快樂滿出來'],
      [37, 39, '亮晶晶的光環，在頭頂搖擺'],
      [39, 41, 'Hey! 跟著節拍，一起跳起來'],
      [41, 43.1, '左點點，右點點，笑容最可愛'],
      [43.1, 45.1, '踮起腳，輕輕跳，煩惱說掰掰'],
      [45.1, 47.1, '全場的星光，都為你打開'],
      [47.1, 50.3, 'Sweet all night! 甜心節奏停不下來！'],
      [51, 54.3, 'Left, right, clap your hands!'],
      [54.9, 56.8, 'Oh-oh, so sweet!'],
      [57.1, 60.8, '雙手畫個愛心，轉圈停一下'],
      [61, 64.7, 'Pop! Pop! Pop! 一起笑開懷！'],
      [65, 69, '眨個眼，啾咪啾咪，甜到心裡去'],
      [69.1, 72.6, '比個心，轉個圈，快樂滿出來'],
      [73.1, 76.7, '亮晶晶的光環，在頭頂搖擺'],
      [76.7, 78.1, 'Yeah! Sweet all night!'],
      [78.2, 79.9, '甜心眨眼，快樂停不'],
    ],
  },
  {
    id: 'moonlight-blossom', title: '花影霓裳', file: 'moonlight-blossom.mp3', style: 'kpop', backdrop: 'moonlight',
    bpm: 114.01, phase: .088, duration: 82.25,
    keyPoses: [
      ['intro-bloom', 4.2], ['fan-pivot', 16.3], ['starlight-build', 27.1], ['bloom-freeze', 30.85],
      ['sleeve-arc', 37.4], ['moonlight-turn', 47.6], ['arm-wave', 57.1], ['palm-freeze', 63.25],
      ['spin-bloom', 65.8], ['final-bloom', 73.6], ['ending-pose', 81.1],
    ],
    sections: [
      { start: 0, end: 8.5, style: 'arms', beatOff: 0 },
      { start: 8.5, end: 24.2, style: 'kpop', beatOff: 0 },
      { start: 24.2, end: 30.1, style: 'kpop', beatOff: 16 },
      { start: 30.1, end: 31.6, style: 'kpop', freezeBeat: 12 },
      { start: 31.6, end: 43.2, style: 'kpop', beatOff: 8 },
      { start: 43.2, end: 52.0, style: 'diva', beatOff: 4 },
      { start: 52.0, end: 62.3, style: 'arms', beatOff: 8 },
      { start: 62.3, end: 64.2, style: 'kpop', freezeBeat: 4 },
      { start: 64.2, end: 67.4, style: 'spin', beatOff: 8 },
      { start: 67.4, end: 79.8, style: 'kpop', beatOff: 12 },
      { start: 79.8, end: 83, style: 'kpop', ending: true },
    ],
    lyrics: [
      [0.14, 4.2, '月色正好，花影搖晃'],
      [4.4, 8.3, '霓虹與古韻，今晚綻放'],
      [8.5, 12.4, '一縷清風拂過，燈火映著長街'],
      [12.6, 16.5, '摺扇輕輕展開，舞步翩若驚蝶'],
      [16.8, 20.8, '古箏撥動星河，鼓點震醒黑夜'],
      [21, 24.3, '柔中帶著鋒芒，誰能移開視線'],
      [24.3, 26.5, '指尖繞過花瓣，轉身披上星光'],
      [26.5, 28.6, '千年的節奏，此刻在胸口發燙'],
      [28.6, 29.9, '屏住呼吸，看這一秒綻放'],
      [30.1, 31.6, '3, 2, 1！Bloom!'],
      [31.6, 34.6, '花開一瞬間，霓虹映月圓'],
      [35.2, 37.6, '抬手畫弧線，舞動這片天'],
      [37.6, 39.7, '清風伴鼓點，節拍在蔓延'],
      [39.7, 41.5, 'Hey! 跟著花影，一起轉個圈'],
      [41.6, 43.9, '左拂袖，右點肩，姿態最耀眼'],
      [44.5, 47.4, '踏星光，乘月色，煩惱化成煙'],
      [47.5, 49.9, '今晚的舞台，誰比我驚豔？'],
      [49.9, 52.5, 'Shine tonight! 花影霓裳，燃亮整夜！'],
      [58, 60.2, 'Hey! Wave your hands, spin in light!'],
      [60.4, 62.2, 'Oh-oh, bloom tonight!'],
      [62.2, 64.4, '掌心開花，停頓一拍！'],
      [64.4, 67.5, 'Boom! Boom! 全場跟著搖擺！'],
      [67.6, 70.5, '花開一瞬間，霓虹映月圓'],
      [71.1, 73.4, '抬手畫弧線，舞動這片天'],
      [74.2, 76.7, '今晚的舞台，誰比我驚豔？'],
      [76.7, 78.9, 'Shine tonight! Yeah!'],
      [79, 81.6, '花影霓裳，閃耀整片夜！'],
    ],
  },
  {
    id: 'street-crown', title: '街頭女王', file: 'street-crown.mp3', style: 'hiphop', backdrop: 'street',
    bpm: 98.98, phase: .101, duration: 82.18,
    keyPoses: [
      ['low-intro', 4.9], ['shoulder-pop', 16.1], ['bass-build', 25.8], ['beat-drop-freeze', 30.4],
      ['heavy-squat', 36.4], ['crown-turn', 46.1], ['low-bounce', 56.3], ['arm-lock-freeze', 63.5],
      ['power-hit', 66.7], ['final-stage', 73.9], ['ending-pose', 81.0],
    ],
    sections: [
      { start: 0, end: 9.8, style: 'hiphop', beatOff: 0 },
      { start: 9.8, end: 22.5, style: 'hiphop', beatOff: 8 },
      { start: 22.5, end: 29.2, style: 'hiphop', beatOff: 16 },
      { start: 29.2, end: 31.6, style: 'hiphop', freezeBeat: 10 },
      { start: 31.6, end: 41.3, style: 'hiphop', beatOff: 4 },
      { start: 41.3, end: 51.0, style: 'diva', beatOff: 8 },
      { start: 51.0, end: 61.6, style: 'hiphop', beatOff: 12 },
      { start: 61.6, end: 65.5, style: 'hiphop', freezeBeat: 2 },
      { start: 65.5, end: 68.0, style: 'hit', beatOff: 0 },
      { start: 68.0, end: 79.8, style: 'hiphop', beatOff: 20 },
      { start: 79.8, end: 83, style: 'hiphop', ending: true },
    ],
    lyrics: [
      [0.8, 3.1, 'Yeah! Check the beat!'],
      [3.2, 5.3, 'Uh-huh, let\'s ride!'],
      [7.1, 9.7, '腳步踩穩，準備看我主場！'],
      [9.8, 12.2, '一出場氣場全開，燈光自動鎖定我'],
      [12.3, 14.7, '不跟誰比快慢，我的節奏最俐落'],
      [14.7, 17.2, '低重心，酷眼神，每一步都踩準點'],
      [17.3, 19.7, '別管旁人怎麼說，實力就在這瞬間'],
      [19.8, 22.4, '肩膀震一下，節拍往裡沉'],
      [22.4, 26.1, '全場屏住氣，聽著低音震動靈魂'],
      [26.1, 29.1, '雙手架起來，不需要多說'],
      [29.3, 31.4, '3, 2, 1！Drop the beat!'],
      [31.6, 34.1, '點個頭，震個肩，節拍我來掌權'],
      [34.2, 36.6, '踩重拍，甩個酷，全場看我表演'],
      [36.6, 38.7, '低音轟鳴，燃爆整個夜'],
      [38.7, 41.3, 'Hey! 跟著重拍，一起酷到極點'],
      [41.5, 43.9, '左卡點，右定格，誰都別想越線'],
      [44, 46.3, '轉個身，戴皇冠，氣勢無人能敵'],
      [46.4, 48.6, '街頭女王，站上最中央'],
      [48.7, 51, 'Own the night! 節奏由我說了算！'],
      [51.6, 53.7, 'Hey! Bounce low, freeze right there!'],
      [58.3, 60.9, 'Boom, clap, feel that bass!'],
      [61.6, 63.9, '折手卡點，停住一秒！'],
      [65.4, 68.1, 'Boom! Boom! 全場跟著點頭！'],
      [68.2, 70.6, '點個頭，震個肩，節拍我來掌權'],
      [70.6, 73.1, '踩重拍，甩個酷，全場看我表演'],
      [73.1, 75.4, '街頭女王，站上最中央'],
      [75.5, 77.5, 'Own the night! Yeah!'],
      [77.6, 80.1, '酷帥節拍，由我說了算！'],
    ],
  },
  {
    id: 'disco-flash', title: '霓虹迪斯可', file: 'disco-flash.mp3', style: 'waack', backdrop: 'disco',
    bpm: 126.02, phase: .060, duration: 81.62,
    keyPoses: [
      ['point-intro', 4.0], ['retro-bend', 15.9], ['overhead-whip', 26.8], ['flash-freeze', 30.65],
      ['point-stride', 37.2], ['diva-hip', 48.6], ['disco-spin', 60.2], ['star-freeze', 62.7],
      ['clap-jump', 64.6], ['final-disco', 72.5], ['ending-pose', 80.5],
    ],
    sections: [
      { start: 0, end: 8.1, style: 'waack', beatOff: 0 },
      { start: 8.1, end: 23.8, style: 'happy', beatOff: 0 },
      { start: 23.8, end: 29.8, style: 'waack', beatOff: 8 },
      { start: 29.8, end: 31.5, style: 'waack', freezeBeat: 14 },
      { start: 31.5, end: 42.9, style: 'waack', beatOff: 12 },
      { start: 42.9, end: 54.3, style: 'diva', beatOff: 4 },
      { start: 54.3, end: 62.0, style: 'spin', beatOff: 0 },
      { start: 62.0, end: 63.4, style: 'waack', freezeBeat: 6 },
      { start: 63.4, end: 65.8, style: 'homerun', beatOff: 8 },
      { start: 65.8, end: 79.2, style: 'waack', beatOff: 16 },
      { start: 79.2, end: 82.5, style: 'waack', ending: true },
    ],
    lyrics: [
      [0.8, 3.2, 'Whoa! Disco time!'],
      [3.2, 4.2, 'Funky beat! Oh yeah!'],
      [4.7, 7.8, '燈球轉起來，回到黃金年代！'],
      [8, 11.6, '霓虹招牌閃耀著，復古的紫與金'],
      [11.8, 15.3, '踩著經典的舞步，喚醒沉睡的心'],
      [15.5, 19.1, '牛仔褲配亮片光，節奏越跳越上癮'],
      [19.2, 23.4, '不要站在牆角看，快來加入這派對裡'],
      [23.4, 25.3, '把手臂甩過頭頂，讓火花在空中飛'],
      [25.4, 27.4, '整個舞池像銀河，閃耀到不知疲憊'],
      [27.5, 29.2, '準備好，點燃復古火焰！'],
      [29.2, 31.5, 'Flash! Flash! Let\'s dance!'],
      [31.6, 35.5, '指著天，甩個手，復古節奏別停休'],
      [35.5, 39.2, '跨大步，扭起來，煩惱通通丟腦後'],
      [39.2, 41.1, '霓虹燈球，照亮整個宇宙'],
      [41.1, 43, '跟著放克節拍，一起走！'],
      [43, 46.8, '左甩手，右指天，閃耀像顆星宿'],
      [46.9, 51, '復古迪斯可，今晚最自由，不用愁'],
      [51.1, 54.5, 'Hey! Disco flash! 嗨翻全場到白晝！'],
      [54.6, 56.8, 'Hey! Point up, spin and groove!'],
      [56.9, 58.6, 'Oh-oh, disco soul!'],
      [58.7, 62.1, '雙手甩出星光，卡點停一拍！'],
      [62.2, 65.8, 'Clap! Clap! 全場一起搖起來！'],
      [65.9, 69.7, '指著天，甩個手，復古節奏別停休'],
      [69.8, 73.5, '跨大步，扭起來，煩惱通通丟腦後'],
      [73.7, 77.2, '復古迪斯可，今晚最自由'],
      [77.2, 78.2, 'Disco flash!'],
      [78.2, 81.5, '霓虹迪斯可，嗨到最高潮！'],
    ],
  },
  {
    id: 'tropic-sway', title: '熱帶搖擺', file: 'tropic-sway.mp3', style: 'latin', backdrop: 'tropical',
    bpm: 105.00, phase: .071, duration: 83.62,
    keyPoses: [
      ['breeze-intro', 4.2], ['latin-hip', 15.1], ['figure-eight-spin', 24.7], ['latin-freeze', 28.3],
      ['chorus-sway', 34.8], ['spin-chain', 46.9], ['side-sway', 58.1], ['eight-freeze', 63.9],
      ['climax-stride', 66.6], ['final-latin', 74.8], ['ending-pose', 82.5],
    ],
    sections: [
      { start: 0, end: 8.4, style: 'latin', beatOff: 0 },
      { start: 8.4, end: 21.9, style: 'latin', beatOff: 8 },
      { start: 21.9, end: 27.6, style: 'spin', beatOff: 4 },
      { start: 27.6, end: 29.0, style: 'latin', freezeBeat: 10 },
      { start: 29.0, end: 40.7, style: 'latin', beatOff: 12 },
      { start: 40.7, end: 53.2, style: 'spin', beatOff: 12 },
      { start: 53.2, end: 63.0, style: 'latin', beatOff: 16 },
      { start: 63.0, end: 64.8, style: 'latin', freezeBeat: 6 },
      { start: 64.8, end: 68.5, style: 'diva', beatOff: 8 },
      { start: 68.5, end: 81.2, style: 'latin', beatOff: 20 },
      { start: 81.2, end: 84.5, style: 'latin', ending: true },
    ],
    lyrics: [
      [1, 2.8, 'Baila! 捲進來'],
      [2.9, 4.8, 'Oh-oh, feel the breeze!'],
      [4.8, 8.4, '海風吹過來，跟著拉丁節拍搖擺！'],
      [8.4, 12.4, '椰子樹影輕輕晃，晚霞染紅海灣'],
      [12.4, 16.5, '吉他聲響，浪花輕拍金色沙灘'],
      [16.5, 20.4, '丟掉所有束縛，讓身體自由舒展'],
      [20.4, 22.4, '熱情的火花，就在這一秒點燃'],
      [22.4, 24.7, '跟著手鼓的脈搏，心跳像陽光滾燙'],
      [24.7, 27.1, '畫出八字的弧線，讓舞步自由飛翔'],
      [27.1, 29.4, '舉起雙手，迎接熱帶風浪！'],
      [29.5, 32, '3, 2, 1！Baila!'],
      [32.1, 35.2, '扭個腰，畫個八，跟著海風一起搖'],
      [35.2, 38.4, '踩節拍，轉個圈，今晚熱情停不了'],
      [38.4, 40.9, '陽光與星火，在舞池裡燃燒'],
      [40.9, 43.4, 'Hey! 讓拉丁節奏，帶走所有煩惱'],
      [43.4, 45.6, '左搖擺，右側身，笑容像火焰閃耀'],
      [45.6, 48, '甩絲帶，綻放開，魅力誰都擋不了'],
      [48, 50.3, '熱帶的魔力，讓全場尖叫'],
      [50.3, 54.3, 'Baila, baila! 熱情搖擺到破曉！'],
      [54.7, 57.9, 'Hey! Sway left, sway right, turn around!'],
      [57.9, 59.8, 'Fuego! Feel the Latin groove!'],
      [59.8, 62.6, '繞胯，畫個八，定格停一秒！'],
      [64.2, 68.5, 'Boom! Boom! 全場一起搖擺！'],
      [68.6, 71.7, '扭個腰，畫個八，跟著海風一起搖'],
      [71.7, 74.9, '踩節拍，轉個圈，今晚熱情停不了'],
      [75.3, 77.7, '熱帶的魔力，讓全場尖叫'],
      [77.7, 80.2, 'Baila, baila! Yeah!'],
      [80.2, 82.4, '熱帶搖擺，熱情停不了！'],
    ],
  },
  {
    id: 'city-flow', title: 'City Flow', file: 'city-flow.mp3', lang: 'en', style: 'kpop', backdrop: 'rooftop',
    bpm: 120.2, phase: .175, duration: 80.23,
    keyPoses: [
      ['sunrise-intro', 4.0], ['city-stride', 16.0], ['stretch-build', 28.0], ['hands-high-freeze', 33.4],
      ['chorus-flow', 39.4], ['skyline-bend', 48.0], ['twist-spin', 53.1], ['balance-freeze', 55.1],
      ['double-jump', 57.5], ['final-flow', 63.6], ['breathe-sprint', 70.6], ['ending-pose', 76.6],
    ],
    sections: [
      { start: 0, end: 8, style: 'sweet', beatOff: 0 },
      { start: 8, end: 24, style: 'kpop', beatOff: 0 },
      { start: 24, end: 32, style: 'waack', beatOff: 4 },
      { start: 32, end: 34.9, style: 'hiphop', freezeBeat: 10 },
      { start: 34.9, end: 44, style: 'diva', beatOff: 12 },
      { start: 44, end: 52, style: 'happy', beatOff: 8 },
      { start: 52, end: 54.3, style: 'spin', beatOff: 4 },
      { start: 54.3, end: 56, style: 'diva', freezeBeat: 7 },
      { start: 56, end: 59, style: 'homerun', beatOff: 12 },
      { start: 59, end: 68.2, style: 'diva', beatOff: 12 },
      { start: 68.2, end: 73, style: 'kpop', beatOff: 16 },
      { start: 73, end: 80.3, style: 'sweet', ending: true },
    ],
    lyrics: [
      [.2, 3.7, 'Breathe in the skyline, let the rhythm glow'],
      [3.8, 7.9, 'Step on your mat, welcome to the City Flow'],
      [8, 11.8, 'Morning light is rising over avenue and street'],
      [11.9, 15.8, 'Taxi horns are humming to the pulse beneath my feet'],
      [16, 19.8, 'Roll out the mat up on the rooftop high'],
      [20, 23.9, 'Stretch my arms up open to the golden city sky'],
      [24, 27.7, 'Inhale deep, let the rush fade away'],
      [27.9, 31.8, 'Find your balance in the middle of the day'],
      [32, 34.9, 'Three, two, one — hands up high!'],
      [35, 38.2, 'Feel the City Flow, breathe in, let it go!'],
      [38.2, 40, 'Stretch to the stars while the neon lights glow'],
      [40, 42.2, 'Step left, step right, moving to the beat'],
      [42.2, 44, 'Finding peaceful power on a busy city street'],
      [44, 47.9, 'Whoa-oh, City Flow, shine from head to toe'],
      [48, 51.8, 'Dancing through the skyline in the yoga glow'],
      [52, 54.3, 'Hey! Reach up, twist, spin around!'],
      [54.3, 56, 'Hold that pose, feel the ground!'],
      [56, 58.9, 'Jump, jump! Let the rhythm grow!'],
      [59, 62.2, 'Feel the City Flow, breathe in, let it go!'],
      [62.2, 64, 'Stretch to the stars while the neon lights glow'],
      [64, 66.2, 'Step left, step right, moving to the beat'],
      [66.2, 68.1, 'Yoga in the city makes the whole world sweet!'],
      [68.2, 72.8, 'City Flow — breathe and glow!'],
    ],
  },
  {
    id: 'neon-groove', title: 'Neon Groove', file: 'neon-groove.mp3', lang: 'en', style: 'waack', backdrop: 'funk',
    bpm: 124, phase: .057, duration: 88.39,
    keyPoses: [
      ['neon-intro', 4.2], ['mirror-step', 16.1], ['hands-up-build', 28.1], ['groove-freeze', 33.6],
      ['point-whip', 40.7], ['golden-diva', 52.4], ['pose-spin', 59.9], ['clap-freeze', 62.5],
      ['high-jump', 64.9], ['final-groove', 74.2], ['ending-pose', 85.3],
    ],
    sections: [
      { start: 0, end: 8.4, style: 'waack', beatOff: 0 },
      { start: 8.4, end: 23.8, style: 'happy', beatOff: 0 },
      { start: 23.8, end: 32.4, style: 'waack', beatOff: 8 },
      { start: 32.4, end: 34.9, style: 'waack', freezeBeat: 14 },
      { start: 34.9, end: 46.5, style: 'waack', beatOff: 12 },
      { start: 46.5, end: 58.4, style: 'diva', beatOff: 4 },
      { start: 58.4, end: 61.4, style: 'spin', beatOff: 0 },
      { start: 61.4, end: 63.6, style: 'waack', freezeBeat: 6 },
      { start: 63.6, end: 66.2, style: 'homerun', beatOff: 8 },
      { start: 66.2, end: 82.2, style: 'waack', beatOff: 16 },
      { start: 82.2, end: 88.4, style: 'waack', ending: true },
    ],
    lyrics: [
      [1.8, 4.4, 'Whoa! Turn the lights up!'],
      [5.8, 8.3, 'Feel that funky beat tonight!'],
      [8.5, 12.1, 'Mirror ball is spinning bright across the floor'],
      [12.3, 15.9, 'Every worry fades the moment we step through the door'],
      [16.1, 19.7, 'Velvet bass is pumping right beneath our shoes'],
      [19.9, 23.7, 'Move your shoulders with the rhythm, nothing left to lose'],
      [24, 27.9, 'Raise your hands up high, let the sparkle ignite'],
      [28.1, 32.3, 'Everybody\'s glowing in the midnight light'],
      [32.4, 34.9, 'Three, two, one! Let\'s groove!'],
      [35, 38.8, 'Step into the Neon Groove, everybody move!'],
      [39, 42.5, 'Point up to the sky and spin right in the groove'],
      [42.6, 46.3, 'Clap your hands, twist around, dance away the blues'],
      [46.6, 50.3, 'Golden disco magic shining in our shoes'],
      [50.4, 54.3, 'Whoa-oh, Neon Groove, feeling so alive!'],
      [54.4, 58.2, 'Dancing till the morning light comes alive'],
      [58.9, 61.3, 'Hey! Left, right, strike a pose!'],
      [61.4, 62.6, 'Hold it right there!'],
      [62.6, 63.6, 'Clap! Clap!'],
      [63.6, 66.1, 'Jump up high!'],
      [66.3, 70, 'Step into the Neon Groove, everybody move!'],
      [70.2, 73.7, 'Point up to the sky and spin right in the groove'],
      [73.8, 77.5, 'Clap your hands, twist around, dance away the blues'],
      [77.6, 82.1, 'Neon Groove, shine tonight!'],
    ],
  },
  {
    id: 'ice-drop', title: '冰點控場', file: 'ice-drop.mp3', style: 'club', backdrop: 'ice',
    bpm: 128.00, phase: .430, duration: 82.61,
    keyPoses: [
      ['dj-intro', 4.0], ['bounce-lock', 14.5], ['chop-build', 24.5], ['ice-freeze', 30.2],
      ['chorus-chop', 36.0], ['salute-hit', 44.5], ['whip-snap', 55.5], ['dj-break', 64.0], ['break-freeze', 68.8],
      ['crowd-raise', 73.5], ['ending-pose', 81.4],
    ],
    sections: [
      { start: 0, end: 8.5, style: 'club', beatOff: 0 },
      { start: 8.5, end: 21.5, style: 'club', beatOff: 8 },
      { start: 21.5, end: 29.5, style: 'hiphop', beatOff: 4 },
      { start: 29.5, end: 31.0, style: 'club', freezeBeat: 10 },
      { start: 31.0, end: 43.0, style: 'club', beatOff: 12 },
      { start: 43.0, end: 52.4, style: 'club', beatOff: 16 },
      { start: 52.4, end: 60.0, style: 'club', beatOff: 8 },
      { start: 60.0, end: 68.2, style: 'club', beatOff: 24 },
      { start: 68.2, end: 69.6, style: 'club', freezeBeat: 18 },
      { start: 69.6, end: 80.2, style: 'club', beatOff: 28 },
      { start: 80.2, end: 83.2, style: 'club', ending: true },
    ],
    lyrics: [
      [1.9, 5.6, 'Eyes on me, drop the beat!'],
      [5.6, 8.6, '全場安靜，聽我的重拍！'],
      [8.8, 12.4, '冷光灑下，站上最中央'],
      [12.5, 15.8, '雙手架起，氣場全釋放'],
      [15.9, 19.2, '不說廢話，眼神鎖定你'],
      [19.4, 22.8, '每個重拍，精準不偏離'],
      [22.9, 24.6, '心跳跟著低音往下沉'],
      [24.6, 26.1, '節奏緊扣，別移開眼神'],
      [26.2, 28.4, '雙肩卡點，全場屏住氣'],
      [28.5, 30.2, 'Three, two, one— Drop the beat!'],
      [30.3, 33.8, '踩重拍，劈個手，冷酷控全場'],
      [33.9, 37.0, '低音炸，震個肩，目光全指向'],
      [37.1, 41.4, 'Eyes on me! 誰敢眨眼看別處'],
      [41.9, 44.5, '節奏全由我作主！'],
      [44.6, 46.9, '左切拍，右敬禮，俐落不停留'],
      [47.0, 49.4, '甩個頭，定個格，氣勢無人敵'],
      [49.5, 51.3, '冰點控場，點燃整片夜'],
      [51.3, 52.8, 'Hands up! 跟我炸翻全場！'],
      [60.0, 61.2, 'Hey!'],
      [61.2, 67.5, 'Drop the beat, hit the beat!'],
      [67.6, 69.1, '肩震卡點，定格停一拍！'],
      [69.1, 70.4, '全場舉起手！'],
      [70.5, 73.2, '踩重拍，劈個手，冷酷控全場'],
      [73.3, 76.2, '低音炸，震個肩，目光全指向'],
      [76.3, 79.1, '冰點控場，點燃整片夜'],
      [79.2, 81.8, 'Eyes on me! 全場節奏由我主宰！'],
    ],
  },
  {
    id: 'dunhuang-lotus', title: '敦煌飛天', file: 'dunhuang-lotus.mp3', style: 'dunhuang', backdrop: 'dunhuang',
    bpm: 85.00, phase: .250, duration: 82.13,
    keyPoses: [
      ['lotus-intro', 5.5], ['s-curve-verse', 14.0], ['cloud-sweep', 22.0], ['pre-chorus-rise', 27.6], ['palm-freeze', 30.2],
      ['chorus-lotus', 35.0], ['reverse-wrist', 41.0], ['buddha-palm', 44.5], ['temple-freeze', 47.3], ['cloud-interlude', 56.5], ['break-freeze', 60.5],
      ['apsara-turn', 66.5], ['final-lotus', 73.5], ['ending-pose', 80.5],
    ],
    sections: [
      { start: 0, end: 10.0, style: 'dunhuang', beatOff: 0 },
      { start: 10.0, end: 25.6, style: 'dunhuang', beatOff: 8 },
      { start: 25.6, end: 29.6, style: 'dunhuang', beatOff: 12 },
      { start: 29.6, end: 31.3, style: 'dunhuang', freezeBeat: 10 },
      { start: 31.3, end: 42.7, style: 'dunhuang', beatOff: 0 },
      { start: 42.7, end: 46.5, style: 'dunhuang', beatOff: 12 },
      { start: 46.5, end: 48.2, style: 'dunhuang', freezeBeat: 14 },
      { start: 48.2, end: 59.8, style: 'dunhuang', beatOff: 20 },
      { start: 59.8, end: 61.6, style: 'dunhuang', freezeBeat: 19 },
      { start: 61.6, end: 68.0, style: 'dunhuang', beatOff: 24 },
      { start: 68.0, end: 79.4, style: 'dunhuang', beatOff: 8 },
      { start: 79.4, end: 82.6, style: 'dunhuang', ending: true },
    ],
    lyrics: [
      [3.1, 6.6, '飛天起舞，沙海生蓮'],
      [6.7, 9.9, '千年壁畫，今夜睜開眼'],
      [10.0, 13.5, '金沙流轉，光影落牆前'],
      [13.6, 17.3, '衣袖輕揚，雲手畫半圓'],
      [18.6, 22.1, '三道彎裡，藏著千百年'],
      [22.2, 25.6, '指尖微翹，喚醒古絲弦'],
      [25.6, 27.2, '長笛吹過大漠的星海'],
      [27.2, 28.7, '琵琶一聲，風沙靜下來'],
      [28.7, 31.4, '舉手合掌，定格這一拍'],
      [31.5, 34.2, '飛天起舞，雲袖繞星河'],
      [34.3, 36.8, '光影交錯，壁畫正復活'],
      [37.0, 39.8, '反折纖腕，勾腳踏清風'],
      [39.9, 42.6, '三道彎裡，如夢似驚鴻'],
      [42.7, 45.4, '琵琶叮咚，蓮花綻夜空'],
      [45.5, 48.2, '一念定格，萬古皆從容'],
      [48.3, 51.0, '敦煌月色，照亮這瞬間'],
      [51.1, 53.6, '衣帶當風，羽化上九天'],
      [55.4, 59.0, '雲手平掃，回眸定格'],
      [59.1, 62.3, '金鈴輕響，飛天入畫中'],
      [62.4, 67.8, '飛天入畫中'],
      [68.0, 70.8, '飛天起舞，雲袖繞星河'],
      [70.9, 73.4, '光影交錯，壁畫正復活'],
      [73.6, 76.4, '敦煌月色，照亮這瞬間'],
      [76.5, 79.2, '一念定格，飛天入畫卷'],
    ],
  },
  {
    id: 'captain-alert', title: '艦長警報', file: 'captain-alert.mp3', style: 'captain', backdrop: 'captain',
    bpm: 122.00, phase: .082, duration: 82.54,
    keyPoses: [
      ['captain-intro', 4.0], ['back-hips-stance', 9.4], ['back-double-kick', 12.8], ['back-kick-two', 13.3], ['idol-sway', 17.5], ['glare-whip', 20.5],
      ['pre-turn-build', 26.8], ['pre-salute-freeze', 30.4], ['chorus-glare', 34.5], ['front-cross-slash', 43.0], ['break-double-kick', 54.0], ['siren-back-freeze', 58.1],
      ['turn-reveal-drop', 61.0], ['final-cross-slash', 68.5], ['ending-salute', 81.2],
    ],
    sections: [
      { start: 0, end: 8.4, style: 'captain', beatOff: 16 },
      { start: 8.4, end: 12.2, style: 'captain', beatOff: 12 },
      { start: 12.2, end: 23.6, style: 'captain', beatOff: 0 },
      { start: 23.6, end: 29.8, style: 'captain', beatOff: 16 },
      { start: 29.8, end: 31.4, style: 'captain', freezeBeat: 19.5 },
      { start: 31.4, end: 42.4, style: 'captain', beatOff: 8 },
      { start: 42.4, end: 52.2, style: 'captain', beatOff: 20 },
      { start: 52.2, end: 57.2, style: 'captain', beatOff: 0 },
      { start: 57.2, end: 59.1, style: 'captain', freezeBeat: 13.8 },
      { start: 59.1, end: 66.8, style: 'captain', beatOff: 14.5 },
      { start: 66.8, end: 79.8, style: 'captain', beatOff: 20 },
      { start: 79.8, end: 82.6, style: 'captain', ending: true },
    ],
    lyrics: [
      [0.46, 4.46, 'Emergency! 準備好接招了嗎？'],
      [4.46, 8.42, '燈光鎖定，轉身看我的氣場'],
      [8.42, 12.22, '雙手插腰，背身踩準節拍'],
      [12.22, 14.62, '腳跟連踢，誰都移不開'],
      [16.30, 19.78, '微微搖擺，光線劃過舞台'],
      [19.78, 23.62, '一個回眸，全場心跳加速起來'],
      [23.62, 25.62, '警報聲響，低音正在升溫'],
      [25.62, 27.06, '別眨雙眼，看我俐落轉身'],
      [27.60, 29.82, 'Three, two, one— Emergency!'],
      [29.82, 31.42, '定格這一秒！'],
      [31.42, 33.50, 'Emergency! 警報拉滿格'],
      [33.50, 35.98, '轉身回眸，髮絲劃過風色'],
      [35.98, 38.50, '雙手插腰，氣場全場封鎖'],
      [39.44, 42.40, '重拍炸裂，目光全部看著我'],
      [42.40, 44.85, '左手橫掃，右手鎖定節拍'],
      [44.85, 47.32, '正面迎擊，光芒徹底展開'],
      [47.32, 49.80, '艦長警報，今夜由我掌舵'],
      [49.80, 52.04, '每個轉身，都是高光時刻！'],
      [53.10, 55.52, 'Hey! Turn around! Hands on your hips!'],
      [55.52, 57.16, 'Emergency!'],
      [57.16, 59.08, 'Hold it right there!'],
      [59.08, 61.80, '甩手轉身，重拍直接炸開來！'],
      [66.80, 68.92, 'Emergency! Emergency!'],
      [68.92, 70.92, '警報拉滿格'],
      [70.92, 74.80, '轉身回眸，氣場全場封鎖'],
      [74.80, 78.64, '艦長警報，今夜由我掌舵'],
      [78.64, 81.70, 'Emergency! 全場焦點鎖定我！'],
    ],
  },
  {
    id: 'ocean-of-stars', title: 'Ocean of Stars', file: 'ocean-of-stars.mp3', lang: 'en', style: 'lyrical', backdrop: 'ocean',
    bpm: 95.99, phase: .495, duration: 82.42,
    keyPoses: [
      ['flute-intro', 5.5], ['verse-heart', 14.0], ['pre-chorus-arch', 29.0], ['breath-freeze', 34.0],
      ['bow-wings-chorus', 36.2], ['chorus-soar', 46.5], ['flute-waltz', 57.5], ['climax-freeze', 64.0],
      ['final-bow-wings', 66.5], ['ending-wings', 80.5],
    ],
    sections: [
      { start: 0, end: 9.1, style: 'lyrical', beatOff: 20 },
      { start: 9.1, end: 25.6, style: 'lyrical', beatOff: 4 },
      { start: 25.6, end: 33.4, style: 'lyrical', beatOff: 12 },
      { start: 33.4, end: 34.6, style: 'lyrical', freezeBeat: 13.5 },
      { start: 34.6, end: 53.8, style: 'lyrical', beatOff: 0 },
      { start: 53.8, end: 63.4, style: 'lyrical', beatOff: 16 },
      { start: 63.4, end: 64.6, style: 'lyrical', freezeBeat: 1.5 },
      { start: 64.6, end: 78.6, style: 'lyrical', beatOff: 0 },
      { start: 78.6, end: 82.5, style: 'lyrical', ending: true },
    ],
    lyrics: [
      [5.20, 9.12, 'Soft ocean wind, carry my voice tonight'],
      [9.12, 13.04, 'Standing where the twilight meets the endless sea'],
      [13.04, 17.40, 'Golden shadows dancing on the waves with me'],
      [17.40, 21.10, 'Every quiet memory glows beneath the sky'],
      [21.10, 25.00, 'Holding to a promise that will never die'],
      [26.16, 30.10, 'Can you hear the distant tide calling out our names'],
      [30.10, 34.40, 'Through the silver moonlight, burning like a flame'],
      [34.50, 39.08, 'Across this ocean of stars, open your arms to the wind'],
      [39.48, 44.36, 'Even when the night is deep, our light will never end'],
      [44.36, 49.24, 'Every wave that rolls away brings you close to me'],
      [49.24, 53.30, 'Sailing through eternity, forever wild and free'],
      [54.88, 59.32, 'Hear the silver flute across the midnight blue'],
      [59.32, 64.55, 'Every beat inside my chest is calling home to you'],
      [64.65, 68.90, 'Across this ocean of stars, open your arms to the wind'],
      [69.36, 74.72, 'Hold my hand above the sea, shining bright and true'],
      [74.72, 79.10, 'Across this ocean of stars, I will always find you'],
    ],
  },
]);

export default danceParty({
  id: 'nightclub',
  venue: 'nightclub',
  name: '夜總會',
  minutes: 10,
  songs: SONGS,
  camera: { room: { side: 3.05, front: 3.95 } }, // room: inside the tables (venues/nightclub.js: their tops begin 3.3 m out)
  // Glowing stage halo ring under her feet shifting color with each song backdrop, plus Dunhuang-only 3D flowing Apsara silk ribbons & golden lotus mandala backdrop.
  props({ THREE, group, where }) {
    const BACKDROP_RING = {
      neon: 0xff3ba7, candy: 0xff85c0, moonlight: 0xb88cff, street: 0xff8833, disco: 0xffcf5c,
      tropical: 0xff6b57, rooftop: 0x5cc8ff, funk: 0x39ff88, ice: 0x5cf2ff, dunhuang: 0xffb84d, captain: 0x60a5fa, ocean: 0x93c5fd,
    };
    const ringMat = new THREE.MeshStandardMaterial({ color: BACKDROP_RING.neon, emissive: BACKDROP_RING.neon, emissiveIntensity: 1.35, roughness: .2 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.82, .034, 10, 36), ringMat);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);

    // Dunhuang Apsara stage props (visible strictly during `dunhuang` backdrop): twin 3D flowing silk ribbons + rotating golden lotus mandala nimbus + outer cinnabar floor lotus ring.
    const dhGroup = new THREE.Group(); dhGroup.visible = false; group.add(dhGroup);
    const outerLotus = new THREE.Mesh(new THREE.TorusGeometry(1.06, .022, 8, 48), new THREE.MeshStandardMaterial({ color: 0xff7a2f, emissive: 0xe85a24, emissiveIntensity: 1.15, roughness: .25 }));
    outerLotus.rotation.x = Math.PI / 2; dhGroup.add(outerLotus);

    // Rotating Golden Mogao Mandala Halo behind her (z = -1.72, strictly behind dancer so camera views are always 100% clear).
    const mandala = new THREE.Group(); mandala.position.set(0, 1.18, -1.72); dhGroup.add(mandala);
    const goldHaloMat = new THREE.MeshStandardMaterial({ color: 0xffd269, emissive: 0xffa834, emissiveIntensity: 1.15, roughness: .25, transparent: true, opacity: .88 });
    const cinnabarMat = new THREE.MeshStandardMaterial({ color: 0xff7a2f, emissive: 0xd94b20, emissiveIntensity: 1.05, roughness: .3, transparent: true, opacity: .82 });
    const glowDisk = new THREE.Mesh(new THREE.CircleGeometry(.98, 40), new THREE.MeshBasicMaterial({ color: 0xff9e3d, transparent: true, opacity: .16, side: THREE.DoubleSide, depthWrite: false }));
    mandala.add(glowDisk);
    mandala.add(new THREE.Mesh(new THREE.TorusGeometry(.98, .022, 8, 48), goldHaloMat));
    mandala.add(new THREE.Mesh(new THREE.TorusGeometry(.66, .016, 8, 40), cinnabarMat));
    const petalShape = new THREE.Shape();
    petalShape.moveTo(0, -.16);
    petalShape.quadraticCurveTo(.11, -.02, 0, .2);
    petalShape.quadraticCurveTo(-.11, -.02, 0, -.16);
    const petalGeo = new THREE.ShapeGeometry(petalShape, 8);
    const petalMat = new THREE.MeshStandardMaterial({ color: 0xffd573, emissive: 0xff9b2f, emissiveIntensity: 1.0, transparent: true, opacity: .82, side: THREE.DoubleSide, depthWrite: false });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const petal = new THREE.Mesh(petalGeo, petalMat);
      petal.position.set(Math.cos(a) * .82, Math.sin(a) * .82, .01);
      petal.rotation.z = a - Math.PI / 2;
      mandala.add(petal);
    }

    // Twin 3D Flowing Apsara Silk Ribbons anchored directly on LeftHand & RightHand palm bones in the dancer's own shoulder frame, wrapping cleanly outside arms & torso with zero crossing during turns.
    const SEG = 26;
    const makeRibbon = (color, emissive) => {
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array((SEG + 1) * 2 * 3);
      const idx = [];
      for (let i = 0; i < SEG; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, b, c, b, d, c); }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setIndex(idx);
      const mat = new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: .68, roughness: .32, metalness: .12, transparent: true, opacity: .88, side: THREE.DoubleSide, depthWrite: false });
      const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
      dhGroup.add(mesh);
      return { geo, pos };
    };
    const leftRibbon = makeRibbon(0xff8433, 0xffa83d);
    const rightRibbon = makeRibbon(0xffd05c, 0xffa834);
    const updateRibbon = (rib, hand, hips, lx, lz, sign, t, phase) => {
      const arr = rib.pos;
      const sideX = sign * lx, sideZ = sign * lz; // dancer-local outward left (+1) / right (-1)
      const backX = lz, backZ = -lx;              // dancer-local backward (-forward)
      // When a hand crosses in front of her chest toward the opposite side, bow outward slightly forward first so the ribbon wraps around the outside of her body instead of cutting through her torso.
      const handOut = (hand.x - hips.x) * sideX + (hand.z - hips.z) * sideZ;
      const handFwd = (hand.x - hips.x) * (-backX) + (hand.z - hips.z) * (-backZ);
      const crossed = Math.max(0, .18 - handOut) * (handFwd > -.05 ? 1 : 0);
      for (let i = 0; i <= SEG; i++) {
        const s = i / SEG;
        let cx, cy, cz;
        if (i === 0) {
          cx = hand.x; cy = hand.y; cz = hand.z;
        } else {
          const wave = Math.sin(s * 5.2 - t * 4.4 + phase);
          const wave2 = Math.cos(s * 3.1 - t * 2.9 + phase * .7);
          const outDist = (.95 + crossed * .55) * Math.pow(s, .82);
          const wrapFwd = crossed * .65 * Math.sin(Math.min(1, s * 2.2) * Math.PI);
          const backDist = .95 * Math.pow(s, 1.42) - wrapFwd;
          cx = hand.x + sideX * outDist + backX * backDist + sideX * wave2 * .13 * s;
          cz = hand.z + sideZ * outDist + backZ * backDist + backZ * wave2 * .10 * s;
          cy = Math.max(.08, hand.y + .28 * Math.sin(s * Math.PI * 1.1) - .24 * Math.pow(s, 1.65) + wave * .14 * Math.pow(s, .7));
          // Keep every ribbon point cleanly outside the torso cylinder (ramped smoothly from s=0.06 so s=0 stays locked to the palm).
          const minR = .36 * Math.min(1, Math.max(0, (s - .04) / .22));
          if (minR > 0) {
            const dx = cx - hips.x, dz = cz - hips.z, r = Math.hypot(dx, dz);
            if (r < minR) {
              const px = dx + sideX * .45 + backX * .12, pz = dz + sideZ * .45 + backZ * .12;
              const pl = Math.hypot(px, pz) || 1;
              cx = hips.x + (px / pl) * minR;
              cz = hips.z + (pz / pl) * minR;
            }
          }
        }
        const w = i === 0 ? .007 : (.01 + .092 * Math.sin(Math.pow(s, .68) * Math.PI)) * (1 - .15 * s);
        const twist = s * 2.4 - t * 2.2 + phase;
        const dy = Math.cos(twist) * w, db = Math.sin(twist) * w * .72;
        const k = i * 6;
        arr[k] = cx + backX * db; arr[k + 1] = cy + dy; arr[k + 2] = cz + backZ * db;
        arr[k + 3] = cx - backX * db; arr[k + 4] = cy - dy; arr[k + 5] = cz - backZ * db;
      }
      rib.geo.attributes.position.needsUpdate = true;
      rib.geo.computeVertexNormals();
    };

    return {
      update(second, { backdrop = 'neon', songBeat = second * 2 } = {}) {
        const hips = where('Hips');
        const dh = backdrop === 'dunhuang';
        const c = BACKDROP_RING[backdrop] || BACKDROP_RING.neon;
        const pulse = Math.pow(Math.max(0, 1 - (songBeat - Math.floor(songBeat)) * 2.5), 2);
        ring.position.set(hips.x, .026, hips.z);
        ring.scale.setScalar(1 + (dh ? .035 : .08) * pulse);
        ringMat.color.setHex(c);
        ringMat.emissive.setHex(c);
        ringMat.emissiveIntensity = 1.2 + pulse * .75;
        dhGroup.visible = dh;
        if (dh) {
          outerLotus.position.set(hips.x, .022, hips.z);
          outerLotus.scale.setScalar(1 + .025 * Math.sin(second * 2.4));
          mandala.position.set(hips.x, 1.18, hips.z - 1.72);
          mandala.rotation.z = second * .18;
          glowDisk.material.opacity = .14 + .05 * Math.sin(second * 2.2);
          const lArm = where('LeftArm'), rArm = where('RightArm');
          let lx = lArm.x - rArm.x, lz = lArm.z - rArm.z;
          const len = Math.hypot(lx, lz);
          if (len > 1e-4) { lx /= len; lz /= len; } else { lx = 1; lz = 0; }
          updateRibbon(leftRibbon, where('LeftHand'), hips, lx, lz, 1, second, 0);
          updateRibbon(rightRibbon, where('RightHand'), hips, lx, lz, -1, second, 1.7);
        }
      },
    };
  },
});
