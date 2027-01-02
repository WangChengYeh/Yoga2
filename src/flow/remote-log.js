// 流程層・發生了什麼，一件一行 (docs/REMOTE.md 「wait_event」, issue 2477). ChengYeh, 2027-01-01: 「event 資訊不能省，幾點幾分幾秒發生什麼事都要知道」.
// What is different from the look before, as short lines; what was said comes from where it is said (remote-talk.js). look(): twice a second, so a line's second is right.
import { HEARING } from '../devices/mic/rules.js?v=0.21.37';
import { HER_LINE } from './her-line.js?v=0.21.37';
const PHASE = { enter: '正在進門', choose: '正在選', show: '表演開始', slide: '要上課了', result: '這一關過了' }, DOES = { walk: '走路', turn: '轉身', jump: '跳', dance: '跳舞' };
const WHY = { [HEARING]: '使用者在說話', [HER_LINE]: '教練要說你的話', menu: '選單開著', 'show-button': '按了暫停', walk: '教練走去下一個地方', '3d': '畫面在恢復', kitten: '在看貓' };
/** read() → { place, level, phase, coach, song: { title } | null, question: { ask, options: [text] } | null, mode: 'MV' | 'Tour' … | '', lesson: { course, number, name, seconds, playing, finished } | null, speed, paused: [reasons], hidden, doing, camera, microphone, voice, music }. note(kind, line): remote-events.js. */
export function createRemoteLog({ read, note }) {
  let was = null, stood = false;
  return {
    look() {
      const s = read(), o = was; if (!s) return; was = s; if (!o) return;
      const changed = k => JSON.stringify(s[k]) !== JSON.stringify(o[k]), screen = line => note('screen', line);
      if (changed('hidden')) note('state', s.hidden ? 'App 到背景了' : 'App 回到畫面上了');
      if (changed('mode')) { if (o.mode) screen(`${o.mode} 停了`); if (s.mode) screen(`${s.mode} 開始`); }
      if (changed('place')) screen(`到了${s.place}`);
      if ((changed('phase') || changed('place')) && PHASE[s.phase]) screen(PHASE[s.phase]); else if (o.phase === 'show' && changed('phase')) screen('表演結束');
      if (s.song && (changed('song') || o.phase !== 'show')) screen(`換歌《${s.song.title}》，教練是${s.coach}`); else if (changed('coach')) screen(`教練換成${s.coach}`);
      if (changed('question') && s.question?.ask) screen(`畫面在問：${s.question.ask}${s.question.options.length ? ` 選項：${s.question.options.join('、')}` : ''}`);
      const l = s.lesson, b = o.lesson, still = s.paused.includes(HEARING); // a lesson that stands for the talk says so by the pause
      if (l && (!b || b.course !== l.course || b.number !== l.number)) note('lesson', `上課「${l.course}」，第 ${l.number} 個動作「${l.name}」`);
      if (l && l.playing !== (b?.playing ?? false)) { if (still) was = { ...s, lesson: { ...l, playing: b?.playing ?? false } }; else note('lesson', l.finished ? '這堂課上完了' : l.playing ? `課從第 ${l.seconds} 秒進行` : `課停在第 ${l.seconds} 秒`); }
      if (changed('speed')) note('lesson', `速度 ${s.speed} 倍`);
      if (changed('doing')) note('move', s.doing === 'taxi' ? '教練坐上計程車' : s.doing ? `教練開始${DOES[s.doing] ?? '動'}` : o.doing === 'taxi' ? '教練下車了' : '教練停下來了');
      if (changed('camera')) note('state', s.camera ? '相機開了' : '相機關了'); if (changed('microphone')) note('state', s.microphone ? '麥克風開了' : '麥克風關了');
      if (changed('voice')) note('state', s.voice ? '教練的聲音開了' : '教練的聲音關了'); if (changed('music')) note('state', s.music ? '音樂開了' : '音樂關了');
    },
    /** The one pause, as it begins and ends (flow/pause.js): told then, in its place among what was said. */
    paused(reasons) {
      const on = reasons.length > 0; if (!was || on === stood) { stood = on; return; }
      stood = on; note('state', on ? `停住：${reasons.map(r => WHY[r] ?? '暫停').join('、')}` : '從停住的地方接著');
    },
    /** From here on: what changes till the next look is not told. */
    begin() { was = read(); stood = Boolean(was?.paused.length); }, end() { was = null; },
  };
}
