// 1.37.0 boards: the first page of a board (Google Ads, Facebook, Cloaking ...) on request, and from it the
// threads you have NOT replied to. BHW itself marks a thread you posted in with your small avatar on the row;
// the listing reader already reads that mark (`mine`). One board = one BHW page, read only when you ask.
// A list for the owner: nothing is typed, posted or sent on BHW - you write every reply yourself.
import { when } from './kwsearch.js';

export const BOARDS = [
  { id: '83', key: 'google', name: 'Google Ads', slug: 'google-ads' },
  { id: '219', key: 'facebook', name: 'Facebook Ads', slug: 'facebook' },
  { id: '2', key: 'cloaking', name: '👀 Cloaking (learning)', slug: 'cloaking-and-content-generators' },
  { id: '86', key: 'fb social', name: 'Facebook (social)', slug: 'facebook' },
  { id: '125', key: 'ppc', name: 'General PPC', slug: 'general-ppc-discussion' },
  { id: '175', key: 'media', name: 'Media Buying', slug: 'media-buying' },
  { id: '279', key: 'tiktok', name: 'TikTok', slug: 'tiktok' },
  { id: '50', key: 'cpa', name: 'CPA', slug: 'cpa' },
  { id: '15', key: 'affiliate', name: 'Affiliate Programs', slug: 'affiliate-programs' }
];
export const boardUrl = (b) => `https://www.blackhatworld.com/forums/${b.slug}.${b.id}/`;
export const boardById = (id) => BOARDS.find((b) => b.id === String(id)) || null;
export const BOARD_KEEP_DAYS = 30;
export const BOARD_CHARS = 3700;

/** "boards" -> the menu; "boards google" / "board cloaking" / "boards facebook ads" -> that board; anything else -> null. */
export function parseBoards(text) {
  const t = String(text || '').toLowerCase().replace(/^\/+/, '').replace(/[?!.,]+$/g, '').replace(/\s+/g, ' ').trim();
  const m = t.match(/^boards?(?: (.+))?$/);
  if (!m) return null;
  if (!m[1]) return { menu: true };
  const w = m[1].replace(/\bads?\b/g, '').trim() || m[1];
  const b = BOARDS.find((x) => x.key === w) || BOARDS.find((x) => x.key.startsWith(w) || x.name.toLowerCase().includes(w) || w.includes(x.key));
  return b ? { board: b } : { menu: true, unknown: m[1] };
}

export function menuText(unknown = '') {
  return `${unknown ? `No board called "${esc(unknown)}". ` : ''}📋 <b>Boards</b> - pick one. I read its first page (1 BHW page) and list the threads you have <b>not replied to</b>, with the posts in each.\nList only - nothing is typed or sent on BHW.`;
}
export function menuKeyboard() {
  const rows = [];
  for (let i = 0; i < BOARDS.length; i += 3) rows.push(BOARDS.slice(i, i + 3).map((b) => ({ text: b.name, callback_data: `bd:${b.id}` })));
  return { inline_keyboard: rows };
}

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const short = (n) => (n == null ? '?' : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}K` : String(n));

/**
 * First-page rows -> { open, replied, skipped, total }.
 * open = threads without your mark, newest activity first; replied = how many carry your mark (hidden);
 * skipped = pinned, locked and sales-title threads.
 */
export function pick(rows, { skipTitle = [], shown = {} } = {}) {
  const open = [];
  let replied = 0, skipped = 0, total = 0;
  for (const r of rows || []) {
    if (!r || !r.threadId || !r.title) continue;
    total++;
    if (r.sticky || r.locked || skipTitle.some((rx) => rx && rx.test(r.title))) { skipped++; continue; }
    if (r.mine) { replied++; continue; }
    open.push({ ...r, seen: !!shown[String(r.threadId)] });
  }
  open.sort((a, b) => new Date(b.lastActivityAt || 0) - new Date(a.lastActivityAt || 0));
  return { open, replied, skipped, total };
}

export function lineOf(i, n, { now = Date.now(), tz } = {}) {
  const title = String(i.title || '').length > 90 ? `${String(i.title).slice(0, 88)}…` : i.title;
  const posts = i.replyCount == null ? 'posts ?' : `<b>${i.replyCount + 1}</b> post${i.replyCount === 0 ? '' : 's'}`;
  const views = i.views == null ? '' : ` · ${short(i.views)} views`;
  return `${n}. ${i.seen ? '' : '🆕 '}<a href="${esc(i.url)}">${esc(title)}</a>\n      ${posts}${views} · last reply ${when(i.lastActivityAt, now, tz)}${i.lastPoster ? ` by ${esc(i.lastPoster)}` : ''}`;
}

/** The list for one board. Returns { text, sent } - sent = the rows that fitted (remembered as shown). */
export function format(board, p, { now = Date.now(), tz } = {}) {
  const head = `📋 <b>${esc(board.name)}</b> - first page: ${p.total} threads\n✅ ${p.replied} you replied (hidden) · <b>${p.open.length} not replied</b>${p.skipped ? ` · ${p.skipped} pinned / locked / sales (hidden)` : ''}`;
  const foot = 'List only - nothing was typed or sent on BHW. 🆕 = not shown to you before.';
  if (!p.total) return { text: `📋 <b>${esc(board.name)}</b> - the page had no threads. Send it again in a few minutes.`, sent: [] };
  if (!p.open.length) return { text: `${head}\n\nYou replied in every open thread on the first page.`, sent: [] };
  const rows = [], sent = [];
  let len = head.length + foot.length + 80;
  for (const i of p.open) {
    const r = lineOf(i, rows.length + 1, { now, tz });
    if (rows.length && len + r.length + 2 > BOARD_CHARS) break;
    rows.push(r); sent.push(i); len += r.length + 2;
  }
  const left = p.open.length - rows.length;
  return { text: `${head}\n\n${rows.join('\n\n')}${left > 0 ? `\n\n…and ${left} more not replied (older).` : ''}\n\n${foot}`, sent };
}

/** Remember what was listed (for the 🆕 mark); entries older than 30 days go. */
export function remember(shown = {}, items = [], now = Date.now()) {
  const keep = Object.fromEntries(Object.entries(shown).filter(([, at]) => now - at < BOARD_KEEP_DAYS * 86400000));
  for (const i of items) if (!keep[String(i.threadId)]) keep[String(i.threadId)] = now;
  return keep;
}
