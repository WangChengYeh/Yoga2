// How far the venue files being downloaded are: show-kit/scan.js counts, play-levels.js shows it at
// the door. No deadline: a venue is built only with all its files (the person, 2026-12-11:
// 「慢ok, 圖像不能錯」). Its own small file so the town does not load the scan code at start.
import { shared } from './shared.js?v=0.20.106';
export const loading = shared('loading', () => ({ done: 0, total: 0 }));
