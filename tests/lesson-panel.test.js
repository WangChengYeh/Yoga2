// issue 1751: the course list of the bottom bar (coach/lesson/panel.js): Esc closes it, and a movement of another course opens the page at that movement
// (?course=…&lesson=…), which this page, opened that way, starts.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.location = { search: '?course=basic2&lesson=2', href: 'https://y.test/?course=basic2&lesson=2' };
const { createLessonPanel } = await import('../src/coach/lesson/panel.js');
const { COURSE, COURSES, LESSONS, ALL_LESSONS, pageChoice, reducePlayback, courseFrame } = await import('../src/coach/lesson/course.js');

function page({ speeds = [] } = {}) {
  const sent = [], els = {}, on = {}, view = { location: { href: '' } };
  const make = tag => ({ tag, dataset: {}, hidden: false, textContent: '', children: [], on: {}, attrs: {}, ownerDocument: null, classList: { toggle() {} }, addEventListener(type, f) { this.on[type] = f; }, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; },
    append(...c) { this.children.push(...c); }, appendChild(c) { this.children.push(c); }, replaceChildren(...c) { this.children = c; }, click() { this.on.click?.({}); }, closest: () => null });
  const document = { defaultView: view, getElementById: id => (els[id] ||= make(id)), createElement: tag => { const e = make(tag); e.ownerDocument = document; return e; }, querySelectorAll: q => q === '[data-speed]' ? speeds : [], addEventListener: (type, f) => (on[type] ||= []).push(f), removeEventListener() {} };
  const state = { ready: true, time: 0, playing: false, speed: 1 }; els['stage-course-panel'] = Object.assign(make('div'), { hidden: true }); // as in index.html
  const panel = createLessonPanel({ document, state, dispatch: a => { sent.push(a.type); Object.assign(state, reducePlayback(state, a)); } });
  const list = els['stage-course-panel'], open = () => [!list.hidden, els['stage-course'].attrs['aria-expanded']];
  return { sent, els, state, panel, view, list, open, key: key => { for (const f of on.keydown || []) f({ key, target: null }); }, down: target => { for (const f of on.pointerdown || []) f({ target }); } };
}

test('issue 1751: Esc closes the course list; another key leaves it; a press beside it closes it, one in it does not', () => {
  const p = page(), button = p.els['stage-course'];
  button.click(); assert.deepEqual(p.open(), [true, 'true']);
  p.key('a'); assert.equal(p.open()[0], true); p.key('Escape'); assert.deepEqual(p.open(), [false, 'false']); p.key('Escape'); assert.equal(p.open()[0], false, 'closed: Esc opens nothing');
  button.click(); p.down({ closest: s => (s === '.stage-course' ? {} : null) }); assert.equal(p.open()[0], true); p.down({ closest: () => null }); assert.equal(p.open()[0], false);
});

test('issue 1751: ?course=…&lesson=N opens that course at its Nth movement, playing', () => {
  assert.equal(COURSE.id, 'basic2'); const choice = pageChoice(location.search); assert.deepEqual(choice, { fresh: true, lesson: 1 });
  const p = page(); p.panel.start(choice.lesson); assert.equal(p.state.playing, true);
  const at = courseFrame(p.state.time); assert.equal(at.index, 1); assert.equal(at.lesson, LESSONS[1]); assert.equal(at.lesson, ALL_LESSONS[COURSES.find(c => c.id === 'basic2').lessons[1]]);
});

test('issue 1751: every movement in the list leads to itself: one of this course at once, one of another by its address', () => {
  const p = page(); assert.equal(p.list.children.length, COURSES.length);
  p.list.children.forEach((group, n) => {
    const course = COURSES[n], buttons = group.children.filter(b => b.tag === 'button'); assert.equal(buttons.length, course.lessons.length, course.name);
    buttons.forEach((button, index) => {
      p.view.location.href = ''; p.state.time = 0; p.els['stage-course'].click(); button.click();
      if (course.id === 'basic2') { assert.equal(p.view.location.href, ''); assert.equal(courseFrame(p.state.time).index, index); assert.equal(p.list.hidden, true, 'the list closes'); return; }
      const to = new URL(p.view.location.href, 'https://y.test/'); assert.equal(to.searchParams.get('course'), course.id); assert.deepEqual(pageChoice(to.search, course.lessons.length), { fresh: true, lesson: index }, `${course.name} ${index + 1}`);
      p.list.hidden = true;
    });
  });
});

test('issue 2150: another movement picked while the lesson plays: the seek alone, a play after it cut her first words', () => {
  const p = page(); p.panel.start(1); assert.deepEqual(p.sent, ['seek', 'play'], 'stopped: it starts'); p.sent.length = 0;
  p.panel.start(2); assert.deepEqual(p.sent, ['seek']); assert.equal(p.state.playing, true); assert.equal(courseFrame(p.state.time).index, 2);
});

test('issue 2150: a movement picked while the coach is still coming down is named at once and kept for when she is here', () => {
  const p = page(); p.state.ready = false; p.els['stage-course'].click(); const own = p.list.children[COURSES.findIndex(c => c.id === 'basic2')].children.filter(b => b.tag === 'button');
  own[1].click(); assert.equal(p.list.hidden, true, 'the list closes'); assert.match(p.els['stage-lesson'].textContent, new RegExp(`^${LESSONS[1].name} · `)); assert.deepEqual(p.sent, []);
  assert.equal(p.panel.chosenEarly(), 1); assert.equal(p.panel.chosenEarly(), null, 'once');
});
test('issue 2150: the lesson\'s clock is no live region: a screen reader said the movement and its time again every second, over her voice', async () => {
  const { readFileSync } = await import('node:fs');
  for (const page of ['../src/index.html', '../index.html']) { const tag = /<span id="stage-lesson"[^>]*>/.exec(readFileSync(new URL(page, import.meta.url), 'utf8'))?.[0]; assert.ok(tag); assert.doesNotMatch(tag, /role="(status|timer|alert)"|aria-live="(polite|assertive)"/); }
});

test('issue 2434: the lesson\'s own bar: the slider goes to its second, a speed is the one pressed and shown as pressed, 「從頭開始」 begins again; none before the coach is here but the speed', () => {
  const speeds = [.5, 1, 1.5].map(v => ({ dataset: { speed: String(v) }, on: {}, attrs: {}, addEventListener(t, f) { this.on[t] = f; }, setAttribute(k, v_) { this.attrs[k] = v_; } }));
  const p = page({ speeds }); p.els.seek.on.input({ target: { value: '42' } }); assert.equal(p.state.time, 42); p.panel.syncTime(); assert.equal(p.els.seek.value, 42); assert.equal(p.els.elapsed.textContent, '00:42');
  speeds[0].on.click(); assert.equal(p.state.speed, .5); assert.deepEqual(speeds.map(b => b.attrs['aria-pressed']), [true, false, false]);
  p.els.restart.on.click(); assert.equal(p.state.time, 0); assert.equal(p.state.playing, true); assert.deepEqual(p.sent, ['seek', 'speed', 'restart']);
  p.state.ready = false; p.els.seek.on.input({ target: { value: '9' } }); p.els.restart.on.click(); p.els.play.on.click(); assert.equal(p.sent.length, 3);
});
