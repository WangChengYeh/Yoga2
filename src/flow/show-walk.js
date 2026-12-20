// 流程層・關卡 (docs/MODULES.md): a tap on the floor in a show (issue 1298, the person: 「點位置就是移動」, 2026-12-20 「The
// show stops and she walks over (the show continues after she arrives)」). The one pause (pause.js) is held under WALK, so
// the show, its music and her voice stand still as for the menu; her walk is the one part left out of it, and stops too when
// anything else pauses (the menu opened on the way). When she is back where the show left her, WALK lets go and the show
// goes on from there. start(x, y): the show player's walkTo (coach/show/walk-aside.js), → the walk or null.
export const WALK = 'walk';

export function createShowWalk({ pause, start }) {
  let walking = null;
  return {
    /** A tap (x, y: −1…1 on the picture). → whether it started her walk. */
    tap(x, y) {
      if (walking || !pause) return false;
      const walk = start(x, y);
      if (!walk) return false;
      walking = walk;
      const off = pause.register('show-walk', { pause: () => walk.hold(true), resume: () => walk.hold(false) }, { except: [WALK] });
      pause.hold(WALK);
      walk.done.then(() => { off(); walking = null; pause.release(WALK); });
      return true;
    },
    get walking() { return Boolean(walking); },
  };
}
