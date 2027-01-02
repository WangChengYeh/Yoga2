// 流程層・進關卡前先騰出位子 (docs/RULES.md 「每一段什麼要在顯示卡上」). ChengYeh, 2026-12-29: 「所以什麼時候要記憶體，什麼時候不要記憶體，都要很清楚」.
// The town and a level's place are never both whole on the graphics card. At the door the town's part that is not in the picture goes, and only then is the
// level's place built; once she is inside, the rest of the town goes. Nothing is loaded again for it: what was let go is uploaded from memory when it is next drawn.
import { OVERLOOKS } from './overlook.js?v=0.21.36';

/** playMode: { restUnseen, setWorld }. picture: { glassGone } or null. sound: devices/sound-out/music.js.
    For straightIn: dark(on) fades the screen, inTown() is she outside every level, onto() begins play mode, go(id) sends her in. */
export function createLevelRoom({ playMode, picture = null, sound = null, dark = null, inTown = null, onto = null, go = null }) {
  return {
    /** → a promise: there is room for the level's place (level-venue.js builds after it). door: level-door.js's, or null when she does not come through one. still(): she is still on her way in. */
    atDoor: (door, here, still = () => true) => door?.stands.then(() => { if (still() && !OVERLOOKS.includes(here.venue)) playMode.restUnseen?.(); }) ?? null,
    /** → a promise, as atDoor's, for who comes in through no door (the MV mode): once the screen is dark (faded) nothing of the town is seen, and all of it goes. */
    inTheDark: (faded, here, still = () => true) => faded.then(() => { if (still() && !OVERLOOKS.includes(here.venue)) playMode.setWorld(false); }),
    /** The MV mode goes in from wherever she is: the dark first, no town and no door. still(): it was not stopped meanwhile. */
    async straightIn(id, still) {
      if (!playMode.active() && inTown()) {
        await dark(true);
        if (!still() || !inTown()) { if (inTown()) void dark(false); return; }
        onto();
      }
      go(id);
    },
    /** She is in the level's place. A place that looks down on the town (鐵塔) keeps it. */
    inside(venue) { playMode.setWorld(false, { over: venue.overTown != null }); },
    /** The level's place was let go: the picture kept for its glass and its decoded music go too. */
    left() { picture?.glassGone?.(); sound?.forget?.(); },
  };
}
