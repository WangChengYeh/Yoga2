// Asked for before the app's code is here (the person, 2026-12-16: 「要事先把 request 丢出来，而不要最后的时候才要」).
// index.html runs this first, beside app.js's ~200 files: it needs only the net and the coach's store, so Luna is
// on her way while the rest of the code comes down. app.js then asks for the same address and joins the download.
import { net, NOW } from '../devices/net/index.js?v=0.18.111';
import { versioned } from '../versioned.js?v=0.18.111';
import { createCoachStore } from '../coach/model/coach-store.js?v=0.18.111';

export const coachUrl = (document = globalThis.document) => versioned(document?.documentElement?.dataset?.modelUrl || './models/luna-v2.glb');
/** Luna, unless the person has a coach of their own here. */
export async function askEarly({ ask = net, store = createCoachStore(), url = coachUrl() } = {}) {
  if (await store.load().catch(() => null)) return false;
  ask.ahead(url, { priority: NOW, what: 'Model' }); return true;
}
if (globalThis.document) void askEarly();
