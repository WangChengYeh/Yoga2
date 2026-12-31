// 夜總會: 6 original Lyria 4 Mandarin vocal dance hits (beat-locked section choreography + live karaoke lyrics)
// plus 12 streaming Web Audio dances in a 10-minute nonstop DJ party.
import { danceParty } from '../show-kit/dance-party.js?v=0.21.9';

const SONGS = Object.freeze([
  {
    id: 'neon-heartbeat', title: '霓虹心跳', file: 'neon-heartbeat.mp3', style: 'diva',
    bpm: 123.99, phase: .040, duration: 84.29,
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
    id: 'sugar-wink', title: '甜心眨眼', file: 'sugar-wink.mp3', style: 'sweet',
    bpm: 118.00, phase: .085, duration: 80.26,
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
      [1.2, 8.2, '準備好了嗎？一起比個心！'],
      [8.2, 16.3, '草莓味晚風，彩色泡泡糖在節拍裡跳動'],
      [16.3, 24.2, '托起小下巴，把壞心情全部拋在腦後'],
      [24.2, 32.5, '左邊點一下，右邊轉一圈，數到三一起眨個眼！'],
      [32.5, 42.8, '眨個眼甜到心裡去，比個心轉個圈快樂滿出來'],
      [42.8, 51.0, '亮晶晶的光環在頭頂搖擺，跟著節拍一起跳起來'],
      [51.0, 60.9, '雙手畫個愛心，轉圈停一下！'],
      [61.0, 65.1, '一起笑開懷！'],
      [65.1, 79.8, '甜心眨眼，快樂停不下來！'],
    ],
  },
  {
    id: 'moonlight-blossom', title: '花影霓裳', file: 'moonlight-blossom.mp3', style: 'kpop',
    bpm: 114.01, phase: .088, duration: 82.25,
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
      [0.5, 8.5, '月色正好花影搖晃，霓虹與古韻今晚綻放'],
      [8.5, 16.9, '一縷清風拂過，舞步翩若驚蝶'],
      [16.9, 24.2, '古箏撥動星河，鼓點震醒黑夜'],
      [24.2, 31.6, '指尖繞過花瓣，屏住呼吸看這一秒綻放！'],
      [31.6, 43.2, '花開一瞬間霓虹映月圓，抬手劃弧線舞動這片天'],
      [43.2, 52.0, '踏星光乘月色煩惱化成煙，花影霓裳燃亮整夜'],
      [52.0, 64.2, '掌心開花，停頓一拍！'],
      [64.2, 67.4, '全場跟著搖擺！'],
      [67.4, 81.5, '花影霓裳，閃耀整片夜！'],
    ],
  },
  {
    id: 'street-crown', title: '街頭女王', file: 'street-crown.mp3', style: 'hiphop',
    bpm: 98.98, phase: .101, duration: 82.18,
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
      [1.2, 9.8, '腳步踩穩，準備看我主場！'],
      [9.8, 17.1, '一出場氣場全開，我的節奏最俐落'],
      [17.1, 22.5, '低重心酷眼神，每一步都踩準點'],
      [22.5, 31.6, '肩膀震一下，聽這低音震動靈魂！'],
      [31.6, 41.3, '點個頭震個肩節拍我來掌權，踩重拍甩個酷全場看我表演'],
      [41.3, 51.0, '左卡點右定格，街頭女王站上最中央'],
      [51.0, 65.5, '折手卡點，停住一秒！'],
      [65.5, 68.0, '全場跟著點頭！'],
      [68.0, 80.5, '酷帥節拍，由我說了算！'],
    ],
  },
  {
    id: 'disco-flash', title: '霓虹迪斯可', file: 'disco-flash.mp3', style: 'waack',
    bpm: 126.02, phase: .060, duration: 81.62,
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
      [2.1, 8.1, '燈球轉起來，回到黃金年代！'],
      [8.1, 15.8, '霓虹招牌閃耀復古紫與金，踩著經典舞步喚醒心'],
      [15.8, 23.8, '不要站在牆角看，快來加入這派對裡'],
      [23.8, 31.5, '把手臂甩過頭頂，點燃復古火焰！'],
      [31.5, 42.9, '指著天甩個手復古節奏別停休，跨大步扭起來煩惱通通丟腦後'],
      [42.9, 54.3, '霓虹燈球照亮整個宇宙，嗨翻全場到白晝'],
      [54.3, 63.4, '雙手甩出星光，卡點停一拍！'],
      [63.4, 65.8, '全場一起搖起來！'],
      [65.8, 80.7, '復古迪斯可，嗨到最高潮！'],
    ],
  },
  {
    id: 'tropic-sway', title: '熱帶搖擺', file: 'tropic-sway.mp3', style: 'latin',
    bpm: 105.00, phase: .071, duration: 83.62,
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
      [1.6, 8.4, '海風吹過來，跟著拉丁節拍搖擺！'],
      [8.4, 15.1, '椰子樹影輕輕晃，吉他聲像浪花輕拍沙灘'],
      [15.1, 21.9, '丟掉所有束縛，讓身體自由舒展'],
      [21.9, 29.0, '跟著手鼓脈搏，迎接熱帶風浪！'],
      [29.0, 40.7, '扭個腰畫個八跟著海風一起搖，踩節拍轉個圈今晚熱情停不了'],
      [40.7, 53.2, '左搖擺右側伸笑容像火焰閃耀，熱情搖擺到破曉'],
      [53.2, 64.8, '繞胯畫個八，定格停一秒！'],
      [64.8, 68.5, '全場一起搖擺！'],
      [68.5, 81.8, '熱帶搖擺，熱情停不了！'],
    ],
  },
]);

export default danceParty({
  id: 'nightclub',
  venue: 'nightclub',
  name: '夜總會',
  minutes: 10,
  songs: SONGS,
  camera: { tallDist: 4.9, dist: 4.0, y: 1.38 },
  // Glowing stage halo ring under Luna's feet shifting color with each song/dance style, plus twin orbiting neon stars.
  props({ THREE, group, where }) {
    const colors = [0xff3ba7, 0xff85c0, 0xb85cff, 0x1ce8ff, 0xffcf5c, 0xff6b6b];
    const ringMat = new THREE.MeshStandardMaterial({ color: colors[0], emissive: colors[0], emissiveIntensity: 1.35, roughness: .2 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.82, .034, 10, 36), ringMat);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
    const starMat = new THREE.MeshStandardMaterial({ color: 0x1ce8ff, emissive: 0x1ce8ff, emissiveIntensity: 1.6 });
    const stars = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.OctahedronGeometry(.075, 0), starMat); group.add(m); return m; });
    return {
      update(second, { styleIndex = 0, songBeat = second * 2, mv = false } = {}) {
        const hips = where('Hips');
        const c = colors[((styleIndex % colors.length) + colors.length) % colors.length];
        const pulse = Math.pow(Math.max(0, 1 - (songBeat - Math.floor(songBeat)) * 2.5), 2);
        ring.position.set(hips.x, .026, hips.z);
        ring.scale.setScalar(1 + .08 * pulse);
        ringMat.color.setHex(c);
        ringMat.emissive.setHex(c);
        ringMat.emissiveIntensity = 1.2 + pulse * .75;
        stars.forEach((s, i) => {
          s.visible = !mv; // the MV's camera comes close: they flew between it and her face
          const a = second * 2.6 + i * Math.PI;
          s.position.set(hips.x + Math.cos(a) * .96, 1.52 + Math.sin(second * 3.4 + i) * .35, hips.z + Math.sin(a) * .65);
          s.rotation.y = second * 4;
        });
      },
    };
  },
});
