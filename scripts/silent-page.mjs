// Tests make no sound (ChengYeh, 2026-12-24: 「測試都太吵了」; docs/RULES.md 「工作方式」 9). Run in the page of an app or a
// phone's browser, where Chrome's --mute-audio does not reach: everything the page plays goes out at volume 0. It still
// plays: its clock runs and its end comes, so a test can tell a show with its music from one without.
// The phone's media volume at 0 (scripts/android-volume.sh) is not enough: while the app listens, the coach's voice is
// call audio, which has its own volume.
/** All three ways out: media elements (volume, not muted: a muted one may start where a heard one is refused), Web Audio
 *  (one gain in front of the speakers) and the coach's voice. Once per page; safe to run again. */
export const SILENT_PAGE = `if(!window.__yoga2Silent){window.__yoga2Silent=true;
  const p=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){this.muted=false;this.volume=0;return p.call(this);};
  const c=AudioNode.prototype.connect;AudioNode.prototype.connect=function(d,...r){if(typeof AudioDestinationNode!=='undefined'&&d instanceof AudioDestinationNode){const x=d.context;if(!x.__quiet){const g=x.createGain();g.gain.value=0;c.call(g,d);x.__quiet=g;}return c.call(this,x.__quiet,...r);}return c.call(this,d,...r);};
  const s=window.speechSynthesis;if(s){const o=s.speak.bind(s);s.speak=u=>{u.volume=0;return o(u);};}}`;
/** A test that must be heard runs only when ChengYeh said it may, this time: YOGA2_LOUD=1. */
export const mayBeHeard = (env = process.env) => env.YOGA2_LOUD === '1';
