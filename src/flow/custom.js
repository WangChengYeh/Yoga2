// 流程層・客製化在哪裡有 (the person, 2026-12-21, for App Store review 4.7.2, 1.2, 2.1: 「iPhone App 關掉「我的街區」的建築下載」
// 「造型跟寵物還是可以，只是不要客製化」「建築公司還是回來，但是只有app 更新才會有，關閉的是從Google drive download」; then for Google
// Play, the Mac App Store and the Microsoft Store: 「照 iPhone 版做」「上商店，照 iPhone 版」): every app (iPhone, Android, Mac,
// Windows) has what comes with the app and nothing made for one player. There a building, a coach's look or a pet made from a
// player's words or photo is never asked for, fetched or loaded, so those rooms need no host: the 建築公司 says that new
// buildings come with an update of the app, the Cosplay 館 has the coaches and clothes the app brings, the 寵物店 the town's
// cats and dogs. Only the web page has all of it. The one rule; my-buildings.js, my-pets.js, the rooms and app.js ask here.
// What the person imports from the device (2026-12-22, #1656): an app may import and export the person's own coach GLB and
// course pack; they stay on the device (IndexedDB), are never sent to the host or any server or shared, are never fetched
// from an address, and a course pack is data only. A coach the host made (我的造型, kept by an app before 0.19.114) is not
// put on at the start (coach-glb.js loadSavedCoach hostMade). Checked by tests/store-local-import.test.js.
/** True where nothing made for one player is taken (devices/platform: appOf()). */
export const noCustom = app => Boolean(app); // appOf(): 'ios', 'android', 'mac', 'windows'; the web page has none

// #1650: the stores' checks, in each app as it runs (iPhone, Android, Mac and Windows call it from their self-test): no 我的造型,
// no pet from a photo, no player's building, no custom Nightclub song, and the host never asked for any of them (/api/outfit, /api/pet,
// /api/building, /api/player, /api/nightclub). The web page has all of it, so there it reports and passes.
export const CUSTOM_PATHS = /^\/api\/(outfit|pet|building|player|nightclub)/;
/** { app, ok, found: what of players' own things this app has or asked the host for }. */
export function customReport({ app, outfit, pets, buildings, asked = [] }) {
  const found = [...(outfit ? ['我的造型'] : []), ...(pets ? ['寵物照片'] : []), ...(buildings ? ['玩家建築'] : []),
    ...[...new Set(asked.filter((p) => CUSTOM_PATHS.test(p)))].map((p) => `主機 ${p}`)];
  return { app: app || null, ok: !app || !found.length, found };
}

/** #1751: app.js's wiring, in one place that a test runs for each app. host: createHost()'s; its ask and send are wrapped to
 * keep each path asked (#1650). Returns { app, custom: whether players' own things are taken, host, report() }. */
export function wireCustom({ app = null, host = {} } = {}) {
  const asked = new Set(), custom = !noCustom(app);
  for (const k of ['ask', 'send']) { const f = host[k]; if (typeof f === 'function') host[k] = (path, ...rest) => { asked.add(String(path).split(/[?#]/)[0]); return f.call(host, path, ...rest); }; }
  return { app: app || null, custom, host, report: () => customReport({ app, outfit: custom, pets: custom, buildings: custom, asked: [...asked] }) };
}
