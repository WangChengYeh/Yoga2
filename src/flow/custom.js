// 流程層・客製化在哪裡有 (the person, 2026-12-21, for App Store review 4.7.2, 1.2, 2.1: 「iPhone App 關掉「我的街區」的建築下載」
// 「造型跟寵物還是可以，只是不要客製化」「建築公司還是回來，但是只有app 更新才會有，關閉的是從Google drive download」; then for Google
// Play, the Mac App Store and the Microsoft Store: 「照 iPhone 版做」「上商店，照 iPhone 版」): every app (iPhone, Android, Mac,
// Windows) has what comes with the app and nothing made for one player. There a building, a coach's look or a pet made from a
// player's words or photo is never asked for, fetched or loaded, so those rooms need no host: the 建築公司 says that new
// buildings come with an update of the app, the Cosplay 館 has the coaches and clothes the app brings, the 寵物店 the town's
// cats and dogs. Only the web page has all of it. The one rule; my-buildings.js, my-pets.js, the rooms and app.js ask here.
/** True where nothing made for one player is taken (window.__yoga2App). */
export const noCustom = app => Boolean(app); // window.__yoga2App: 'ios', 'android', 'mac', 'windows'; the web page has none
