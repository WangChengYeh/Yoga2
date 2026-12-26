// Phone-size pictures (scripts/pack-small.mjs writes <name>.s.jpg beside each packed .jpg): on a phone
// the venues load those, a third of the bytes over 4G (the person, 2026-12-12: 第 1 關 on 4G took
// 45–50 s for 8.8 MB). play-levels.js sets `on`; show-kit/scan.js and level-prefetch.js read it.
// Its own small file so the town does not load the scan code at start.
import { shared } from './shared.js?v=0.20.100';
export const small = shared('small', () => ({ on: false }));
// A phone: a touch screen whose short side is under 600 CSS px (iPhone, Android phones; not tablets).
export function isPhone(win = globalThis) {
  const coarse = Boolean(win?.matchMedia?.('(pointer: coarse)')?.matches);
  const side = Math.min(win?.screen?.width || Infinity, win?.screen?.height || Infinity);
  return coarse && side < 600;
}
// The URL a picture is loaded from: the packed pool's .jpg becomes its .s.jpg when `on`.
export const smallUrl = url => small.on && /\/pool\/.*\.jpe?g(\?|$)/i.test(url) && !/\.s\.jpg(\?|$)/i.test(url) ? url.replace(/\.jpe?g(\?|$)/i, '.s.jpg$1') : url;
