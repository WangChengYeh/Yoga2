// What the app writes and a building reads (or the other way round), kept once for the whole page.
// Why not simply in a module: GitHub Pages serves the newest release whatever ?v= asks for. A page left open across a release
// loads the next building from the new one, and that building asks for small.js and packed.js with the new version's stamp: to the
// browser other modules than the app's, each with state of its own. In that second copy the phone's small pictures are off
// and the level's pack is unknown: full-size pictures, three times the graphics memory.
// So: state in a module that the app and a building (src/venues, src/shows) both import, and that one of them writes for the
// other, comes from here. What a module only works out for itself (a cache, a random seed) stays in the module.
// The releases on one page read each other's: when the shape of something kept here changes, give it a new name.
// tests/two-releases.test.js runs two releases on one page.
const KEY = Symbol.for('yoga2.shared');
/** The one `name` of this page; make(): what it is at first. */
export const shared = (name, make) => { const all = globalThis[KEY] ??= {}; return all[name] ??= make(); };
