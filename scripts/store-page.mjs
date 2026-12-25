// node scripts/store-page.mjs <index.html>: the page inside an app that goes to a store. What is only for the owner's own phone goes out of it (issue 2387): the line to
// their host, for an AI in the cloud and for the LLM on their Mac (docs/REMOTE.md). The app beside it is built without that line too (ios/package.sh, android/app/src/release).
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const OWN = [['section', 'cloud-control'], ['label', 'ai-mode-mac-row'], ['p', 'mac-ai-status'], ['p', 'mac-ai-note']];
export function storePage(html) {
  for (const [tag, id] of OWN) {
    const at = html.indexOf(`<${tag} id="${id}"`); if (at < 0) throw new Error(`no ${id} in the page`);
    const end = html.indexOf(`</${tag}>`, at) + tag.length + 3, part = html.slice(at, end); if (part.split(`<${tag}`).length !== 2) throw new Error(`${id} holds another <${tag}>`);
    html = html.slice(0, at) + html.slice(end);
  }
  return html.replaceAll('或「我的 LLM」', ''); // where the page tells what an outside AI may see
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) { const file = process.argv[2]; writeFileSync(file, storePage(readFileSync(file, 'utf8'))); }
