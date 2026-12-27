// node scripts/store-page.mjs <index.html>: the page inside an app that goes to a store. What is only for the owner's own phone goes out of it (issue 2387): the way through
// their host, for an AI in the cloud (docs/REMOTE.md). The way through the relay, for everybody (issue 2808), stays. The app beside it is built without that line too (ios/package.sh, android/app/src/release).
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const OWN = [['label', 'cloud-way-host-row'], ['section', 'cloud-pairing'], ['p', 'cloud-note-web'], ['label', 'ai-row-webmcp'], ['section', 'webmcp-control'], ['section', 'ai-consent-web']];
/** Is the relay open? true together with its address in CloudLink.swift and the policies (tests/remote-cloud-line.test.js): till then its part goes out as well. */
export const RELAY = true;
export function storePage(html, relay = RELAY) {
  for (const [tag, id] of [...OWN, ...(relay ? [] : [['section', 'cloud-ways'], ['label', 'ai-row-cloud'], ['section', 'cloud-own'], ['section', 'cloud-control'], ['section', 'ai-consent-relay'], ['section', 'ai-consent-own']])]) {
    const at = html.indexOf(`<${tag} id="${id}"`); if (at < 0) throw new Error(`no ${id} in the page`);
    const end = html.indexOf(`</${tag}>`, at) + tag.length + 3, part = html.slice(at, end); if (part.split(`<${tag}`).length !== 2) throw new Error(`${id} holds another <${tag}>`);
    html = html.slice(0, at) + html.slice(end);
  }
  // What the web page alone says, in what stays.
  return html.replace(/<(span|b)(?: class="of-web")>[^<]*<\/\1>/g, '');
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) { const file = process.argv[2]; writeFileSync(file, storePage(readFileSync(file, 'utf8'))); }
