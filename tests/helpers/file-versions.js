// Which files of its own site a page asked for without the release's version (?v=X.Y.Z), or with another one, and who
// asked (scripts/check-file-versions.mjs and scripts/release-test.mjs; the person, 2026-12-16: 「release check 要加」).
// A file without it stays in the browser up to 10 minutes after an update: new code with an old coach or venue.
//   requests  [{ url, initiator }] as Chrome's Network.requestWillBeSent gives them
// Not files of the release: the page itself, its icon, a question to the server (check=, probe=, refresh=), and the Pages
// root's libraries, whose versions are in their folder's name (vendor/libs-<three>-<mediapipe>-<html2canvas>/, issue 1597).
// The coach and the levels' packs carry the hash of their content instead (?v=h-…, issue 761): right when it is the repo's file's hash.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
/** 'h-…' of the repo's file a path of the site stands for, or null. */
export function contentHash(pathname, read = readFileSync) {
  const model = /\/(models\/.+)$/.exec(pathname)?.[1], pack = /\/(packs\/[\w.-]+)$/.exec(pathname)?.[1], file = model ? `public/${model}` : pack; if (!file || file.includes('..')) return null;
  try { return `h-${createHash('sha256').update(read(new URL(`../../${file}`, import.meta.url))).digest('hex').slice(0, 12)}`; } catch { return null; }
}
export function looseFiles(requests, origin, version, hashOf = contentHash) {
  const out = new Map();
  for (const { url, initiator } of requests) {
    let u; try { u = new URL(url); } catch { continue; }
    if (!/^https?:$/.test(u.protocol) /* blob: is in the page's memory */ || u.origin !== origin || /\/$|favicon|report-url/.test(u.pathname) || /[?&](check|probe|refresh)=/.test(u.search)
      || /^\/vendor\/libs-\d+\.\d+\.\d+-\d+\.\d+\.\d+-\d+\.\d+\.\d+\//.test(u.pathname) /* the libraries' versions are in the folder's name (issue 1597) */) continue;
    const v = u.searchParams.get('v') || u.searchParams.get('version');
    if (v?.startsWith('h-') && v === hashOf(u.pathname)) continue;
    if (v !== version && !out.has(u.pathname)) out.set(u.pathname, { file: u.pathname, version: v || 'none', by: askedBy(initiator, origin) });
  }
  return [...out.values()];
}
/** The code that asked: the nearest line of the site's own src/, else the nearest line at all, else the page that names it. */
export function askedBy(initiator, origin) {
  const frames = []; for (let s = initiator?.stack; s; s = s.parent) frames.push(...(s.callFrames || []).map(f => ({ ...f, async: s.description })));
  const own = frames.filter(f => f.url?.startsWith(origin)), f = own.find(x => /\/src\//.test(x.url)) || own[0] || frames[0];
  if (f) return `${f.url ? new URL(f.url, origin).pathname : 'a script typed into the page (a test)'}:${f.lineNumber + 1}${f.functionName ? ` ${f.functionName}()` : ''}`;
  return initiator?.url ? `${new URL(initiator.url, origin).pathname}${initiator.lineNumber != null ? `:${initiator.lineNumber + 1}` : ''} (${initiator.type})` : initiator?.type || 'unknown';
}
