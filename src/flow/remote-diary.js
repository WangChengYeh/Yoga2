// 流程層・讓 AI 操作 (docs/REMOTE.md, issue 2297): what went on while the switch is on, for the AI that is connected: what was said, by whom, and how the
// person's pose was. A list in memory only, from the moment the person agreed till the switch goes off: nothing of it is stored, or in a report.
const MOST = { talk: 400, poses: 1800 /* an hour of a lesson, one each 2 s */ };
export function createRemoteDiary({ now = () => Date.now() } = {}) {
  let on = false, talk = [], poses = [];
  const add = (list, value, most) => { list.push({ at: now(), ...value }); if (list.length > most) list.splice(0, list.length - most); };
  return {
    turn(next) { if (on === Boolean(next)) return; on = Boolean(next); talk = []; poses = []; },
    get on() { return on; },
    /** who: 'person' (what the app's recogniser made of it) or 'coach'. */
    said(who, text) { const words = String(text || '').trim().slice(0, 600); if (on && words) add(talk, { who, text: words }, MOST.talk); },
    pose(sample) { if (on && sample) add(poses, sample, MOST.poses); },
    since(at = 0) { return { talk: talk.filter(t => t.at > at), poses: poses.filter(p => p.at > at) }; },
  };
}

export const PAGE = 20000; // characters: Claude Code takes about 25,000 tokens in one answer, claude.ai about 150,000 characters; ChatGPT writes no limit
const KEEP = 5 * 60000, PAGES = 8;
/** A long answer in pages, cut between its blocks: what was there at the first page is what the later ones give. → page(next) → { …, next } */
export function createPages({ now = () => Date.now(), size = PAGE } = {}) {
  const kept = new Map(); let serial = 0;
  return {
    /** blocks: [{ part, … }]. → the first page. */
    first(at, blocks) {
      const pages = [[]]; let room = size;
      for (const block of blocks) { const long = JSON.stringify(block).length; if (long > room && pages.at(-1).length) { pages.push([]); room = size; } pages.at(-1).push(block); room -= long; }
      const id = `${++serial}`; kept.set(id, { at, pages, made: now() });
      for (const [k, v] of kept) if (now() - v.made > KEEP || kept.size > PAGES) kept.delete(k);
      return this.page(`${id}-1`);
    },
    /** null: no such page, or it is too old. */
    page(next) {
      const [, id, n] = /^(\d+)-(\d+)$/.exec(next) || [], whole = kept.get(id), blocks = whole?.pages[n - 1]; if (!blocks) return null;
      return { at: whole.at, page: Number(n), pages: whole.pages.length, ...(whole.pages[n] ? { next: `${id}-${Number(n) + 1}` } : {}), blocks };
    },
  };
}
