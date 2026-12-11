// How far the venue files being downloaded are (show-kit/scan.js counts, play-levels.js shows it at
// the door), and the most a venue waits for them: on a slow phone network it is built with what has
// come and the rest in plain colours (the person, 2026-12-11, on 4G: 「到这里就卡住了」).
// Its own small file so the town does not load the scan code at start.
export const loading = { done: 0, total: 0 };
export const LOAD_MS = 45000;
