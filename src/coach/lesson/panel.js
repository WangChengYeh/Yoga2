// 教練層・瑜伽課 (docs/MODULES.md): what the lesson shows and what its buttons mean: the course's title and lesson
// list, the 課程 button of the bottom bar with every course, play / pause / restart / seek / speed, and the time and
// cue of the moment. It draws and passes presses on as actions; the playback itself is course.js (rules) and app.js
// (the one dispatch).
import { sourceText } from '../../devices/language/index.js?v=0.20.125';
import { COURSES, LESSONS, COURSE, ALL_LESSONS, courseOf, menuCourses, COURSE_DURATION, courseFrame, lessonStart, formatTime } from './course.js?v=0.20.125';
import { el, all, spans } from '../../devices/display/dom.js?v=0.20.125';
import { onDocument } from '../../devices/touch/index.js?v=0.20.125';
import { SAFETY_LINE } from '../../devices/bars/hint.js?v=0.20.125';
export { SAFETY_LINE };
// A lesson's button: number, name, length, each as plain text (issue 675: a course pack's name is never markup).
const lessonRow = (button, index, lesson) => spans(button.ownerDocument, button, [['lesson-number', index + 1], ['lesson-item-name', lesson.name], ['lesson-length', formatTime(lesson.duration)]]);

/**
 * state: the playback (read only here). dispatch(action): the one way to change it. onCourseFrame(frame): the
 * moment of the course just shown. afterTime(frame): the time on screen changed (other panels follow).
 */
export function createLessonPanel({ document, state, dispatch, onCourseFrame = () => {}, afterTime = () => {} }) {
  const $ = id => el(document, id), location = document.defaultView?.location || globalThis.location;
  let activeLesson = -1, early = null; // early: a movement chosen while the coach is still coming down
  // How many lessons the course in use has, in words (兩個, 三個, …; a pack may have more than ten).
  const countWord = () => LESSONS.length === 2 ? '兩' : '一二三四五六七八九十'[LESSONS.length - 1] || String(LESSONS.length);
  const lessonButtons = [];
  // The coach leads on her own (issue 210: 「學員選完課程，就開始，不應該還被'繼續' 卡住」): a chosen
  // lesson or course starts at once.
  // Playing already, the seek alone does it: a 「play」 after it stopped her voice once more, and the chosen movement's first words were cut off or never said.
  function startLesson(index, by) { dispatch({ type: 'seek', time: lessonStart(index) }); if (!state.playing) dispatch({ type: 'play', ...(by ? { by } : {}) }); }
  // The course's title, lesson list and length; again when a level of 娛樂模式 swaps its lessons in.
  function renderCourse(){
  lessonButtons.length = 0; $('lesson-list').replaceChildren(); activeLesson = -1;
  // Course picker: each course is its own page address, so a switch reloads cleanly.
  $('course-title').textContent = `${COURSE.name}的${countWord()}個動作`;
  $('course-length').textContent = `1× 約 ${Math.floor(COURSE_DURATION / 60) ? `${Math.floor(COURSE_DURATION / 60)} 分 ` : ''}${COURSE_DURATION % 60} 秒`;
  // One link per course in src/courses/; each course is its own page address.
  $('course-picker').replaceChildren(...COURSES.map((course) => {
    const link = document.createElement('a'); link.href = `?course=${encodeURIComponent(course.id)}`; link.textContent = course.name;
    if (course.id === courseOf(COURSE)) link.setAttribute('aria-current', 'page');
    return link;
  }));
  for (const [index, lesson] of LESSONS.entries()) {
    const button = document.createElement('button');
    button.type = 'button'; button.disabled = true; button.dataset.lessonIndex=String(index);
    lessonRow(button, index, lesson);
    button.setAttribute('aria-label', `選擇${lesson.name}`);
    button.addEventListener('click', () => startLesson(index));
    button.disabled = !state.ready;
    $('lesson-list').appendChild(button); lessonButtons.push(button);
  }
  $('seek').max = COURSE_DURATION;
  $('course-total').textContent = formatTime(COURSE_DURATION);
  renderStageCourse();
  }
  // 右下角的「課程」(the person, 2026-12-12: 「右下角改成課程，課程的按鈕會展開課堂，選擇。所以可以語音也可以觸控」):
  // the button opens every course with its lessons. A lesson of this course jumps there; a lesson of
  // another course opens that course's page at that lesson (?course=…&lesson=…), as 換到… does by voice.
  function renderStageCourse(){
    // Every course, always (issue 1401: 「剛進來有全部課程，點了tour, yoga, 就只有一堂」): a course a level, the Tour or Yoga
    // teaches is one of them under a name of its own (from: the course it is), and that one is the one open.
    const mine = courseOf(COURSE), panel = $('stage-course-panel');
    const groups = menuCourses(COURSE).map((course) => {
      const here = course.id === mine || course === COURSE, lessons = here ? LESSONS : course.lessons.map(id => ALL_LESSONS[id]).filter(Boolean);
      const group = document.createElement('details'); group.open = here; if (here) group.dataset.current = '';
      const title = document.createElement('summary'); title.textContent = course.name; group.appendChild(title);
      lessons.forEach((lesson, index) => {
        const button = document.createElement('button'); button.type = 'button'; button.dataset.course = course.id; button.dataset.lessonIndex = String(index);
        lessonRow(button, index, lesson);
        button.addEventListener('click', () => {
          if (!here) { location.href = `?course=${encodeURIComponent(course.id)}&lesson=${index + 1}`; return; }
          showStageCourse(false);
          // Chosen while she is still coming down: the bar names it, and it starts when she is here (enable), as another course's does.
          if (!state.ready) { early = index; $('stage-lesson').textContent = `${lesson.name} · ${formatTime(COURSE_DURATION - lessonStart(index))}`; return; }
          startLesson(index);
        });
        group.appendChild(button);
      });
      return group;
    });
    panel.replaceChildren(...groups);
  }
  function showStageCourse(open){ $('stage-course-panel').hidden = !open; $('stage-course').setAttribute('aria-expanded', String(open)); }
  $('stage-course').addEventListener('click', () => showStageCourse($('stage-course-panel').hidden));
  onDocument(document, 'pointerdown', (event) => { if (!$('stage-course-panel').hidden && !event.target.closest?.('.stage-course')) showStageCourse(false); });
  onDocument(document, 'keydown', (event) => { if (event.key === 'Escape' && !$('stage-course-panel').hidden) { showStageCourse(false); $('stage-course').focus?.(); /* it was in the list, which is gone: back at the page's top (issue 2661) */ } });

  function syncPlayback() {
    $('stage-play').textContent=state.playing?'暫停':state.time>=COURSE_DURATION?'再練一次':state.time>0?'繼續':'開始帶練';
    $('play-icon').textContent = state.playing ? 'Ⅱ' : '▶';
    $('play-label').textContent = state.playing ? '暫停課程' : state.time >= COURSE_DURATION ? '再練一次' : state.time > 0 ? '繼續課程' : '開始帶練';
    $('playback-status').textContent = state.playing ? '帶練中' : state.time >= COURSE_DURATION ? '課程完成' : state.time > 0 ? '已暫停' : '準備就緒';
  }
  function syncTime() {
    const frame = courseFrame(state.time);
    onCourseFrame(frame);
    const stageText=`${frame.lesson.name} · ${formatTime(COURSE_DURATION-state.time)}`;
    if(sourceText($('stage-lesson'))!==stageText)$('stage-lesson').textContent=stageText;
    $('seek').value = state.time;
    $('elapsed').textContent = formatTime(Math.floor(state.time));
    $('course-remaining').textContent = formatTime(COURSE_DURATION - state.time);
    $('movement-remaining').textContent = formatTime(frame.remaining);
    $('lesson-count').textContent = `${frame.index + 1} / ${LESSONS.length}`;
    if (activeLesson !== frame.index) {
      activeLesson = frame.index;
      $('lesson-title').textContent = frame.lesson.name;
      $('lesson-english').textContent = frame.lesson.english;
      $('lesson-description').textContent = frame.lesson.description;
      $('lesson-duration').textContent = `${frame.lesson.duration} 秒`;
    }
    lessonButtons.forEach((button, index) => {
      if (index === frame.index) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
      button.classList.toggle('done', index < frame.index || frame.complete);
    });
    const initial = state.time === 0 && !state.playing;
    $('phase-label').textContent = frame.complete ? frame.done.split('，')[0] : initial ? '站立準備' : frame.label;
    $('phase-cue').textContent = frame.complete ? `${countWord()}個動作已完成，教練回到站姿。可以重播再看一次。` : initial ? `教練已正面站好，按開始進入${countWord()}個動作的帶練。${SAFETY_LINE}` : frame.cue;
    $('next-lesson').textContent = frame.complete ? `完成 · ${LESSONS.length} / ${LESSONS.length}` : frame.index < LESSONS.length - 1 ? `下一個：${LESSONS[frame.index + 1].name}` : '最後一個動作，慢慢收回。';
    afterTime(frame);
  }
  // The bar's button does what it says when the finger comes down. With the ⋯ menu open over a lesson it says 「繼續」; that press
  // closes the menu, the lesson goes on, and the click after it paused it again.
  let pressedWhile = null;
  onDocument(document, 'pointerdown', (event) => { pressedWhile = event.target?.closest?.('#stage-play') ? state.playing : null; }, true);
  $('stage-play').addEventListener('click',()=>{const was=pressedWhile;pressedWhile=null;if(state.ready&&(was===null||was===state.playing))dispatch({type:'toggle',by:'stage-button'});});
  $('play').addEventListener('click', () => { if (state.ready) dispatch({ type: 'toggle', by: 'button' }); });
  $('restart').addEventListener('click', () => { if (state.ready) dispatch({ type: 'restart' }); });
  $('seek').addEventListener('input', (event) => { if (state.ready) dispatch({ type: 'seek', time: Number(event.target.value) }); });
  for (const button of all(document, '[data-speed]')) {
    button.addEventListener('click', () => {
      dispatch({ type: 'speed', speed: Number(button.dataset.speed) });
      all(document, '[data-speed]').forEach((b) => b.setAttribute('aria-pressed', b === button));
    });
  }
  renderCourse();
  return {
    render: renderCourse, syncPlayback, syncTime, start: startLesson,
    // The lesson buttons can be pressed (the scene is ready) or not.
    enable(on) { lessonButtons.forEach((button) => { button.disabled = !on; }); },
    /** The movement chosen before the scene was ready, once; null: none. */
    chosenEarly() { const index = early; early = null; return index; },
  };
}
