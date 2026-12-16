import { ALL_LESSONS } from '../lesson/course.js?v=0.17.112';
import { framingHint, edgeHint } from './framing-hint.js?v=0.17.112';
// Conservative, image-space observations only. These are prototype thresholds,
// not a clinical assessment or a verdict that a yoga pose is safe/correct.
export const REQUIRED_POINTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 31, 32];
const result = (code, message, kind = 'info', valid = false) => ({ code, message, kind, valid });
export const visible = (point) => point && Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.visibility) && point.visibility >= .65 && (point.presence === undefined || (Number.isFinite(point.presence) && point.presence >= .6));
const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export function feedbackWindow(frame) {
  if (frame.complete) return 'complete';
  const { id } = frame.lesson, t = frame.localTime;
  const hold = (ALL_LESSONS[id]?.holds || []).find(([start, end]) => t >= start && t < end);
  return hold ? hold[2] : `${id}-transition`;
}
export const feedbackKey = (frame, playing) => `${feedbackWindow(frame)}:${Boolean(playing)}`;
export const isFreshResult = (data, currentKey, now) => data?.context?.key === currentKey && Number.isFinite(data.capturedAt) && now >= data.capturedAt && now - data.capturedAt <= 1500;

// bent: the pose bends forward (fold, squat): from the front the torso looks short, so only the
// width says whether the person faces the phone. turned (twist): the shoulders look narrow, so the
// hips' width is used.
export function observePose(poses, frame, { playing = false, aspect = 1, brightness = null, bent = false, turned = false } = {}) {
  if (Number.isFinite(brightness) && brightness < 32) return result('dark', '畫面偏暗，請增加光線，暫停動作判斷。', 'setup');
  if (!poses?.length) return result('missing', '還沒看清楚你，請讓頭、雙手與雙腳完整入鏡。', 'setup');
  if (poses.length !== 1) return result('multiple', '畫面中請只留一位練習者，暫停動作判斷。', 'setup');
  const points = poses[0];
  // Which part the camera misses and where to step (framing-hint.js, report 695).
  if (!REQUIRED_POINTS.every((index) => visible(points?.[index]))) { const hint = framingHint(points, REQUIRED_POINTS, visible); return { ...result('uncertain', hint.message, 'setup'), step: hint.step, parts: hint.parts }; }
  if (REQUIRED_POINTS.some((index) => points[index].x < .025 || points[index].x > .975 || points[index].y < .025 || points[index].y > .975)) { const hint = edgeHint(points, REQUIRED_POINTS); return { ...result('cropped', hint.message, 'setup'), step: hint.step, parts: hint.parts }; }
  const shoulder = midpoint(points[11], points[12]), hip = midpoint(points[23], points[24]);
  const torso = hip.y - shoulder.y;
  const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const width = Math.abs(points[11].x - points[12].x) * ratio;
  const facing = turned ? Math.abs(points[23].x - points[24].x) * ratio * 2 : width;
  if (bent ? facing < .04 : torso < .06 || facing < torso * .4) return result('front', '請正面面向手機、保持手機直立，暫停動作判斷。', 'setup');
  const ys = REQUIRED_POINTS.map((index) => points[index].y);
  if (Math.max(...ys) - Math.min(...ys) < .35) return { ...result('small', '你在畫面中有點小：往前走一步，頭到腳仍要在畫面裡。', 'setup'), step: 'forward' };
  if (!playing || frame.complete) return result('positioned', '主要關節已入鏡。按開始／繼續後，在動作停留時提供觀察。', 'info', true);
  const window = feedbackWindow(frame);
  if (window.endsWith('transition')) return result('transition', '目前是動作銜接，先跟著教練，停留時再觀察。', 'info', true);
  const handsUp = points[15].y < points[0].y - torso * .05 && points[16].y < points[0].y - torso * .05;
  // What the camera checks during a hold is in the lesson file (observe); a lesson
  // without one only checks that the person is in the frame.
  const observe = ALL_LESSONS[frame.lesson.id]?.observe;
  const seen = observe?.(window, { points, shoulder, hip, torso, ratio, width, handsUp,
    seen: (code, message) => result(code, message, 'observed', true), hint: (code, message) => result(code, message, 'hint', true) });
  return seen || result('positioned', '主要關節已入鏡。', 'info', true);
}
