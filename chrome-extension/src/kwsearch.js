// 1.30: keyword search, the way you asked for it.
// You send a word ("casino"). The bot runs ONE BHW search for that word only - threads, newest first - and
// reads up to 3 result pages. It sends a short count summary with buttons; you tap what you want (buyers,
// services, questions, low replies) and get that list: every title a tap-to-open link, the date it was
// posted, the reply count, NEW or (n) times shown before and "+k since" for new replies.
// Pure functions here; the page reading and Telegram live in background.js.
import { SELLER, BUYER } from './hunt.js';

export const KW_PAGES = 5;          // result pages per plain search (BHW shows ~20 per page) - 1.32.10: was 3
export const KW_RANGE_PAGES = 10;   // 1.32.10: a search by day stops by itself when that window's results end
export const KW_ACTIVE_PAGES = 2;    // 1.36.5: extra pages of BHW's full search (newest posts) - finds OLDER threads with the word in the title that got new replies
export const KW_DAYS = 30;          // only threads from the last 30 days
export const KW_LIST_MAX = 25;      // threads per list message (Telegram's length limit)
export const KW_LOW_REPLIES = 5;    // "low replies" = 0-5
export const KW_SHOWN_DAYS = 60;    // how long "shown before" is remembered
export const KW_LAST_HOURS = 3;     // the buttons on a summary work this long

const BUYER_BOARD = /hire a freelancer|want to buy/i;
const SERVICE_BOARD = /marketplace|for sale|selling|renting|seo - |packages|services|hosting|proxies|content \/|copywriting|ebooks|web design|panels/i;
const SKIP_BOARD = /introductions|dispute/i;

const norm = (t) => String(t || '').toLowerCase().replace(/^re:\s*/, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** buyers | services | questions, from the board first, then the title. */
export function kindOf(row) {
  const forum = String(row.forum || ''), title = String(row.title || '');
  if (BUYER_BOARD.test(forum)) return 'buyers';
  if (SERVICE_BOARD.test(forum) || SELLER.test(title)) return 'services';
  if (BUYER.test(title)) return 'buyers';
  return 'questions';
}

/**
 * Search rows -> one entry per thread, no duplicates:
 *  1. the same thread listed more than once (one row per matching post) is kept once, with the highest reply count;
 *  2. the same title from the same author (a repost) is kept once - the newest.
 * Returns { items, dupes } - dupes is how many rows were dropped.
 */
export function dedupe(rows) {
  const byId = new Map();
  let dupes = 0;
  for (const r of rows || []) {
    if (!r || !r.threadId || !r.title) continue;
    if (SKIP_BOARD.test(String(r.forum || ''))) continue;
    const id = String(r.threadId);
    const was = byId.get(id);
    if (was) {
      dupes++;
      const rc = Math.max(was.replyCount ?? -1, r.replyCount ?? -1, r.postNo ? r.postNo - 1 : -1);
      byId.set(id, { ...was, replyCount: rc < 0 ? null : rc, at: was.kind === 'thread' ? was.at : (r.kind === 'thread' ? r.at : was.at), kind: was.kind === 'thread' || r.kind === 'thread' ? 'thread' : was.kind });
      continue;
    }
    byId.set(id, { threadId: id, url: r.url, title: String(r.title).replace(/^Re:\s*/i, '').trim(), author: r.author || '', forum: r.forum || '', at: r.at || null, replyCount: r.replyCount ?? (r.postNo ? r.postNo - 1 : null), kind: r.kind || 'thread' });   // 1.36.5: a post row says "Post #30" = 29 replies at least
  }
  const byPost = new Map();
  for (const it of byId.values()) {
    const key = `${String(it.author).toLowerCase()}|${norm(it.title)}`;
    const was = byPost.get(key);
    if (!was) { byPost.set(key, it); continue; }
    dupes++;
    if (new Date(it.at || 0) > new Date(was.at || 0)) byPost.set(key, it);
  }
  return { items: [...byPost.values()], dupes };
}

/** 1.36.5: every word of the search is in the thread title ("iptv" matches "IPTV ads rejected", "my iptv website"). */
export function titleHas(title, kw) {
  const t = ` ${norm(title)} `;
  const words = norm(kw).split(' ').filter(Boolean);
  return words.length > 0 && words.every((w) => t.includes(` ${w}`));
}
/**
 * 1.36.5: rows of BHW's full search (posts, newest first) -> the threads with the word in the TITLE that the title
 * search did not return: threads started before the days asked for that got a new reply inside them.
 * `at` is the newest reply, not the start. Owner 26 Dec: "iptv" gave 1 thread, BHW's own search showed 3 more.
 */
export function activeItems(rows, kw, haveIds = new Set()) {
  const { items, dupes } = dedupe((rows || []).filter((r) => r && titleHas(r.title, kw) && !haveIds.has(String(r.threadId))));
  return { items: items.map((i) => ({ ...i, revived: true })), dupes };
}

/** Mark each item NEW or shown n times before, with replies since then. */
export function markSeen(items, shown = {}) {
  return items.map((it) => {
    const s = shown[it.threadId];
    if (!s) return { ...it, seen: 0, since: null };
    const since = it.replyCount != null && s.replies != null ? Math.max(0, it.replyCount - s.replies) : null;
    return { ...it, seen: s.n || 1, since };
  });
}

// ---- 1.31.2: pages, heat (A) and growth since the last look (B) - from numbers already read, no extra BHW pages ----
export const POSTS_PER_PAGE = 20;
export const HOT_PER_DAY = 10;       // 🔥 = 10+ replies a day (with at least 5 replies), or growing that fast since the last look
export const SNAP_DAYS = 7;
/** Each item gets pages, perDay, grew {d, h} (vs the last snapshot at least an hour old) and hot. */
export function applyMetrics(items, snap = {}, now = Date.now()) {
  return items.map((it) => {
    const rc = it.replyCount;
    const t0 = new Date(it.at || 0).getTime();
    const pages = rc == null ? null : Math.max(1, Math.ceil((rc + 1) / POSTS_PER_PAGE));
    const ageH = t0 > 0 ? Math.max(1, (now - t0) / 3600000) : null;
    const perDay = rc == null || ageH == null || it.revived ? null : Math.round((rc * 24) / ageH);   // a revived thread's date is its newest reply, not its start
    const s0 = snap[it.threadId];
    let grew = null;
    if (s0 && rc != null && s0.r != null && now - s0.at >= 3600000) grew = { d: Math.max(0, rc - s0.r), h: Math.max(1, Math.round((now - s0.at) / 3600000)) };
    const growPerDay = grew ? (grew.d * 24) / grew.h : 0;
    const hot = (perDay != null && perDay >= HOT_PER_DAY && rc >= 5) || (grew && grew.d >= 3 && growPerDay >= HOT_PER_DAY);
    return { ...it, pages, perDay, grew, hot: !!hot };
  });
}
/** Save the reply counts read now. A snapshot younger than an hour is kept, so "+k in h" always spans at least an hour. */
export function updateSnap(snap = {}, items = [], now = Date.now()) {
  const keep = Object.fromEntries(Object.entries(snap).filter(([, v]) => v && now - (v.at || 0) < SNAP_DAYS * 86400000));
  for (const it of items) {
    if (it.replyCount == null) continue;
    const was = keep[it.threadId];
    if (was && now - was.at < 3600000) continue;
    keep[it.threadId] = { r: it.replyCount, at: now };
  }
  return keep;
}

const newestFirst = (a, b) => new Date(b.at || 0) - new Date(a.at || 0);
/** NEW first (newest first), then the ones shown before (newest first). */
export const order = (items) => [...items.filter((i) => !i.seen).sort(newestFirst), ...items.filter((i) => i.seen).sort(newestFirst)];

/** The groups behind the buttons. */
export function groupsOf(items) {
  const g = { fresh: [], haf: [], all: [], active: [], hot: [], buyers: [], services: [], questions: [], low: [] };
  for (const it of items) {
    g[kindOf(it)].push(it);
    g.all.push(it);                                          // 1.32.8: New / HAF / All buttons
    if (!it.seen) g.fresh.push(it);
    if (it.revived) g.active.push(it);
    if (BUYER_BOARD.test(String(it.forum || ''))) g.haf.push(it);
    if (it.hot) g.hot.push(it);
    if (it.replyCount != null && it.replyCount <= KW_LOW_REPLIES && kindOf(it) !== 'services') g.low.push(it);
  }
  for (const k of Object.keys(g)) g[k] = order(g[k]);
  return g;
}

export const LABELS = { fresh: '🆕 New', haf: '💼 HAF', all: 'All', active: '🔄 Active again', hot: '🔥 Going hot', buyers: 'Buyers', services: 'Services', questions: 'Questions', low: `Low replies 0-${KW_LOW_REPLIES}` };
export const DESCR = { fresh: 'not shown to you before', active: 'older threads, new replies in these days', haf: 'Hire a Freelancer + Want to Buy', all: 'every thread found', hot: '10+ replies a day, or growing that fast', buyers: 'want to hire / need', services: 'selling', questions: 'questions / discussions', low: 'buyers + questions with 0-5 replies' };

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const split = (list) => { const n = list.filter((i) => !i.seen).length; return `${n} NEW, ${list.length - n} seen before`; };

/** The count summary sent first. */
export function formatSummary(kw, g, { total, dupes = 0, pages = 0, online = '', when = '' } = {}) {
  const lines = [`🔎 <b>${esc(kw)}</b> - BHW search in thread titles, ${pages} page${pages === 1 ? '' : 's'}, newest first, ${when ? `<b>${esc(when)}</b>` : `last ${KW_DAYS} days`}`];
  if (online) lines.push(online);
  lines.push('');
  if (!total) { lines.push(when ? `Nothing found for this word ${esc(when)}.` : 'Nothing found for this word in the last 30 days.'); return lines.join('\n'); }
  lines.push(`<b>${total}</b> threads found${dupes ? ` (${dupes} duplicate${dupes === 1 ? '' : 's'} removed)` : ''}`);
  if (g.all) lines.push(`🆕 New (not shown to you before): <b>${g.fresh.length}</b>`, `💼 HAF (Hire a Freelancer + Want to Buy): <b>${g.haf.length}</b>`, `All: <b>${g.all.length}</b>`, ...(g.active && g.active.length ? [`🔄 Active again (older threads, new replies in these days): <b>${g.active.length}</b>`] : []), '');
  for (const k of ['buyers', 'services', 'questions']) if (g[k].length) lines.push(`• ${LABELS[k]} (${DESCR[k]}): <b>${g[k].length}</b> - ${split(g[k])}`);
  const all = [...g.buyers, ...g.services, ...g.questions];
  const known = all.filter((i) => i.replyCount != null);
  if (known.length) {
    const lo = known.filter((i) => i.replyCount <= 5).length, mid = known.filter((i) => i.replyCount > 5 && i.replyCount <= 20).length, hi = known.filter((i) => i.replyCount > 20).length;
    lines.push(`Replies: 0-5 on ${lo} · 6-20 on ${mid} · 20+ on ${hi}${known.length < all.length ? ` · unknown on ${all.length - known.length}` : ''}`);
  }
  if (g.hot && g.hot.length) lines.push(`🔥 Going hot: <b>${g.hot.length}</b> (${DESCR.hot})`);
  lines.push('', '<b>What do you want?</b> Tap a button.');
  return lines.join('\n');
}

/** "today 09:12" / "yesterday 18:40" / "3 days ago", in your time zone. */
export function when(iso, now = Date.now(), tz) {
  const t = new Date(iso || 0).getTime();
  if (!t) return 'date unknown';
  const day = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
  const hm = new Intl.DateTimeFormat('en-GB', { timeZone: tz || undefined, hour: '2-digit', minute: '2-digit' }).format(new Date(t));
  if (day(t) === day(now)) return `today ${hm}`;
  if (day(t) === day(now - 86400000)) return `yesterday ${hm}`;
  const d = Math.max(2, Math.round((new Date(day(now)) - new Date(day(t))) / 86400000));
  return `${d} days ago`;
}

/** The list for one button: title = link, posted, replies, NEW / (n) + since. */
export const LIST_CHARS = 3700;     // Telegram cuts at 4096 - a cut inside a link used to drop EVERY link (1.31.2)
export function lineOf(i, { now = Date.now(), tz } = {}) {
  const tag = i.seen ? `(${i.seen})` : '🆕 NEW';
  const rep = i.replyCount == null ? 'replies ?' : `${i.replyCount} repl${i.replyCount === 1 ? 'y' : 'ies'}`;
  const since = i.seen && i.since != null ? ` (+${i.since} since)` : '';
  const pg = i.pages ? ` · ${i.pages} page${i.pages === 1 ? '' : 's'}` : '';
  const rate = i.perDay != null && i.replyCount ? ` · ${i.perDay < 1 ? '&lt;1' : i.perDay}/day` : '';
  const grew = i.grew ? ` · +${i.grew.d} in ${i.grew.h} h` : '';
  const title = String(i.title || '').length > 90 ? `${String(i.title).slice(0, 88)}…` : i.title;
  return `${i.hot ? '🔥 ' : ''}${tag} <a href="${esc(i.url)}">${esc(title)}</a>\n      ${i.revived ? 'last reply ' : ''}${when(i.at, now, tz)} · ${rep}${since}${pg}${rate}${grew}${i.forum ? ` · ${esc(i.forum)}` : ''}`;
}
export function formatList(kw, key, list, { now = Date.now(), tz, label } = {}) {
  // 1.36.3: threads already shown are not listed again - only a count (owner 24 Dec: "same data comes again and again")
  const fresh = list.filter((i) => !i.seen);
  const old = list.length - fresh.length;
  const head = `${label ? '🆕' : '🔎'} <b>${esc(kw)}</b> - ${label || LABELS[key]}: <b>${fresh.length} new</b>${old ? ` · ${old} already shown (not repeated)` : ''}`;
  if (!list.length) return `${head}\n\nNone in this search.`;
  if (!fresh.length) return `${head}\n\nNothing new since you last looked.`;
  const rows = [];
  let len = 320;   // a fixed allowance for the head, so fitCount() and the sent list always agree
  for (const i of fresh.slice(0, KW_LIST_MAX)) {
    const r = lineOf(i, { now, tz });
    if (rows.length && len + r.length + 2 > LIST_CHARS) break;
    rows.push(r); len += r.length + 2;
  }
  const left = fresh.length - rows.length;
  const more = left > 0 ? `\n\n…and ${left} more new (older). Tap the button again for the next ones.` : '';
  return `${head}\n\n${rows.join('\n\n')}${more}`;
}
/** How many of a list fit in one message (what is remembered as shown). */
export function fitCount(list, opts = {}) { const t = formatList('x', 'buyers', list, opts); return (t.match(/<a href=/g) || []).length; }

/** After a list is sent: each thread's count goes up once, and its reply count is remembered for "+k since". */
export function remember(shown, items, now = Date.now()) {
  const keep = Object.fromEntries(Object.entries(shown || {}).filter(([, v]) => v && now - (v.at || 0) < KW_SHOWN_DAYS * 86400000));
  for (const i of items) {
    const was = keep[i.threadId];
    keep[i.threadId] = { n: (was?.n || 0) + 1, replies: i.replyCount ?? was?.replies ?? null, at: now };
  }
  return keep;
}

/** The buttons under the summary (only groups that have something). */
export function summaryKeyboard(g) {
  const btn = (k) => ({ text: `${LABELS[k]} (${g[k].length})`, callback_data: `kw:${k}` });
  const top = ['fresh', 'haf', 'all', 'active'].filter((k) => g[k] && g[k].length);
  const keys = ['hot', 'buyers', 'services', 'questions', 'low'].filter((k) => g[k] && g[k].length);
  const rows = top.length ? [top.map(btn)] : [];
  for (let i = 0; i < keys.length; i += 2) rows.push(keys.slice(i, i + 2).map(btn));
  return rows.length ? { inline_keyboard: rows } : null;
}

// ------------------------------------------------------------------ 1.31: "new" - new threads by topic
export const NEW_PAGES = 10;         // 1.31.1: never more than 10 pages of BHW's newest list
export const NEW_WINDOW_H = 24;      // threads started in the last 24 h
/** Topic buttons, checked in this order (a casino SEO thread is Casino). */
export const TOPICS = [
  ['casino', 'Casino / gambling', /\b(casinos?|gambl\w*|igaming|i-gaming|bett?ing|bets|sportsbooks?|bookmakers?|slots?|poker|sweepstakes?|lotter(y|ies))\b/i],
  ['peptide', 'Peptides', /\b(peptides?|sarms?|semaglutide|tirzepatide|retatrutide|bpc[\s-]?157|tb[\s-]?500|glp[\s-]?1|nootropics?|research chem\w*)\b/i],
  ['pbn', 'PBN / links', /\b(pbns?|private blog networks?|expired domains?|aged domains?|backlinks?|link ?building|links for|guest posts?|niche edits?|tier ?[123]|301 redirects?)\b/i],
  ['seo', 'SEO / AEO', /\b(seo|aeo|geo|serps?|rank(ing|s|ed)?|google (update|core)|core update|index(ing|ed)?|deindex\w*|keywords?|on-?page|local seo|gmb|gbp|ai overviews?|llm)\b/i],
  ['ads', 'Ads / PPC', /\b(ppc|google ads|adwords|facebook ads|fb ads|meta ads|tiktok ads|bing ads|media buy\w*|ad accounts?|cpa|cpm|cpc|native ads|push (traffic|ads)|pops? traffic|ads?)\b/i],
  ['crypto', 'Crypto', /\b(crypto\w*|bitcoin|btc|eth(ereum)?|usdt|defi|nfts?|memecoins?|airdrops?|web3|solana)\b/i]
];
export const TOPIC_LABELS = Object.fromEntries([['hot', '🔥 Going hot'], ...TOPICS.map(([k, l]) => [k, l]), ['other', 'Other'], ['all', 'All with a topic']]);
export const topicOf = (title) => (TOPICS.find(([, , rx]) => rx.test(String(title || ''))) || ['other'])[0];

/** Listing rows -> { groups, total, kept } : started in the window, no sellers / hellos / boards already watched, no duplicates. */
export function newGroups(rows, { now = Date.now(), skipForum, skipTitle, shown = {}, snap = {}, windowH = NEW_WINDOW_H } = {}) {
  const since = now - windowH * 3600000;
  const fresh = (rows || []).filter((r) => r && r.threadId && r.title && !r.sticky)
    .filter((r) => new Date(r.startedAt || 0).getTime() >= since)
    .filter((r) => !(skipForum && skipForum.test(String(r.forum || ''))) && !(skipTitle && skipTitle.some((rx) => rx.test(String(r.title || '')))))
    .map((r) => ({ threadId: String(r.threadId), url: r.url, title: r.title, author: r.author || '', forum: r.forum || '', at: r.startedAt, replyCount: r.replyCount ?? null, kind: 'thread' }));
  const { items, dupes } = dedupe(fresh);
  const marked = applyMetrics(markSeen(items, shown), snap, now);
  const g = Object.fromEntries([['hot', []], ...TOPICS.map(([k]) => [k, []]), ['other', []], ['all', []]]);
  for (const it of marked) { const k = topicOf(it.title); g[k].push(it); if (k !== 'other') g.all.push(it); if (it.hot) g.hot.push(it); }
  for (const k of Object.keys(g)) g[k] = order(g[k]);
  return { groups: g, total: items.length, dupes, items: marked };
}

export function formatNewSummary(g, { total, pages, sinceMs, tz, stopped = '' } = {}) {
  const t = sinceMs ? new Intl.DateTimeFormat('en-GB', { timeZone: tz || undefined, hour: '2-digit', minute: '2-digit' }).format(new Date(sinceMs)) : '';
  const lines = [`🆕 <b>New threads</b> - ${pages} page${pages === 1 ? '' : 's'} of BHW's newest${t ? `, started since ${t} (last ${NEW_WINDOW_H} h)` : ''}`, ''];
  if (!total) { lines.push('Nothing new with a topic right now.'); return lines.join('\n'); }
  lines.push(`<b>${total}</b> new threads · <b>${g.all.length}</b> with a topic (${g.all.filter((i) => !i.seen).length} NEW to you)`);
  lines.push('Sellers, hellos and HAF / WTB (already watched) left out.');
  if (g.hot && g.hot.length) lines.push(`🔥 Going hot: <b>${g.hot.length}</b> (10+ replies a day, or growing that fast)`);
  if (stopped) lines.push(`⚠️ ${stopped}`);
  lines.push('', '<b>Pick a topic:</b>');
  return lines.join('\n');
}

export function newKeyboard(g) {
  const keys = ['hot', ...TOPICS.map(([k]) => k), 'other', 'all'].filter((k) => g[k] && g[k].length);
  const btn = (k) => ({ text: `${TOPIC_LABELS[k]} (${g[k].length})`, callback_data: `nw:${k}` });
  const rows = [];
  for (let i = 0; i < keys.length; i += 2) rows.push(keys.slice(i, i + 2).map(btn));
  return rows.length ? { inline_keyboard: rows } : null;
}

// ------------------------------------------------------------------ 1.32.8: "peptide today" / "peptide yesterday" / dates
// A keyword followed by today, yesterday, a weekday, "3d", a date (20 dec, 20/12, 2026-12-20) or a range
// (20-22 dec, 18 dec to 21 dec, since 19 dec). BHW is asked for that window with its own Newer than / Older than
// boxes (one day of slack each side), then every thread is kept only if it was posted on those days in your
// time zone. At most the last 30 days.
const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
const DOWS = { sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6 };
const MON_RX = '(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\\.?';
const DOW_RX = '(sun|mon|tues?|wed|thu(?:rs?)?|fri|sat)[a-z]*';
const ORD = '(?:st|nd|rd|th)?';
const MON_NC = '(?:jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\\.?';
const DATE_RX = `(?:\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}${ORD}\\s*${MON_NC}|${MON_NC}\\s*\\d{1,2}${ORD}|\\d{1,2}[/.]\\d{1,2}(?:[/.]\\d{2,4})?)`;
const NOT_A_WORD = /^(new|newest|latest|fresh|recent|what'?s new|whats new|hot|next|brief|alerts?|status|help|radar|online|pulse)$/i;

/** 'YYYY-MM-DD' of a moment in your time zone. */
export const dayOf = (ms, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
/** 'YYYY-MM-DD' n days after (or before) a 'YYYY-MM-DD'. */
export const addDays = (ymd, n) => { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const ymd = (y, m, d) => { const t = new Date(Date.UTC(y, m, d)); return t.getUTCMonth() === m && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null; };
const short = (s) => { const [y, m, d] = s.split('-').map(Number); return `${d} ${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[m - 1]}`; };

/** One date as written -> 'YYYY-MM-DD' (a date with no year is the last one on or before today). */
function oneDate(s, today) {
  const t = String(s || '').toLowerCase().trim();
  const [ty] = today.split('-').map(Number);
  let m, y = null, mo = null, d = null;
  if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) return ymd(+m[1], +m[2] - 1, +m[3]);
  if ((m = t.match(new RegExp(`^(\\d{1,2})${ORD}\\s*${MON_RX}$`)))) { d = +m[1]; mo = MONTHS[m[2]]; }
  else if ((m = t.match(new RegExp(`^${MON_RX}\\s*(\\d{1,2})${ORD}$`)))) { mo = MONTHS[m[1]]; d = +m[2]; }
  else if ((m = t.match(/^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?$/))) { d = +m[1]; mo = +m[2] - 1; if (m[3]) y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; }
  if (mo == null || d == null) return null;
  if (y != null) return ymd(y, mo, d);
  const here = ymd(ty, mo, d);
  return here && here > today ? ymd(ty - 1, mo, d) : here;
}

/**
 * "peptide today" -> { kw: 'peptide', from, to, label } (dates 'YYYY-MM-DD' in your time zone), or null when the
 * message does not end in a day. "peptide" alone is null (the usual 30-day search).
 */
export function parseWhen(text, { now = Date.now(), tz } = {}) {
  const t = String(text || '').toLowerCase().replace(/^\/+/, '').replace(/[?!,]+$/g, '').replace(/\s+/g, ' ').trim();
  const today = dayOf(now, tz);
  let m, kw = null, from = null, to = null, label = '';
  const tail = (rx) => t.match(new RegExp(`^(.+?)\\s+(?:on|from|for|in|of|threads?|since)?\\s*${rx}$`));
  if ((m = tail('(today|tonight)'))) { kw = m[1]; from = to = today; label = `today (${short(today)})`; }
  else if ((m = tail('(yesterday|yday)'))) { kw = m[1]; from = to = addDays(today, -1); label = `yesterday (${short(from)})`; }
  else if ((m = tail('(?:last|past)?\\s*(\\d{1,2})\\s*(?:d|days?)'))) {
    const n = Math.max(1, Math.min(KW_DAYS, +m[2])); kw = m[1]; to = today; from = addDays(today, -(n - 1));
    label = n === 1 ? `today (${short(today)})` : `last ${n} days (${short(from)} - ${short(to)})`;
  } else if ((m = tail('(?:this|last|past)\\s+week'))) { kw = m[1]; to = today; from = addDays(today, -6); label = `last 7 days (${short(from)} - ${short(to)})`; }
  else if ((m = tail(`(?:last\\s+)?${DOW_RX}`))) {
    const want = DOWS[m[2]]; const [y, mo, d] = today.split('-').map(Number);
    const back = (new Date(Date.UTC(y, mo - 1, d)).getUTCDay() - want + 7) % 7;
    kw = m[1]; from = to = addDays(today, -back); label = `${back === 0 ? 'today' : 'last ' + 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ')[want]} (${short(from)})`;
  } else if ((m = t.match(new RegExp(`^(.+?)\\s+(?:from\\s+)?(\\d{1,2})${ORD}\\s*(?:-|to|till|until)\\s*(\\d{1,2})${ORD}\\s*${MON_RX}$`)))) {
    kw = m[1]; from = oneDate(`${m[2]} ${m[4]}`, today); to = oneDate(`${m[3]} ${m[4]}`, today);
  } else if ((m = t.match(new RegExp(`^(.+?)\\s+(?:from\\s+)?${MON_RX}\\s*(\\d{1,2})${ORD}\\s*(?:-|to|till|until)\\s*(\\d{1,2})${ORD}$`)))) {
    kw = m[1]; from = oneDate(`${m[3]} ${m[2]}`, today); to = oneDate(`${m[4]} ${m[2]}`, today);
  } else if ((m = t.match(new RegExp(`^(.+?)\\s+(?:from\\s+)?(${DATE_RX})\\s*(?:-|to|till|until)\\s*(${DATE_RX})$`)))) {
    kw = m[1]; from = oneDate(m[2], today); to = oneDate(m[3], today);
  } else if ((m = t.match(new RegExp(`^(.+?)\\s+since\\s+(${DATE_RX})$`)))) { kw = m[1]; from = oneDate(m[2], today); to = today; }
  else if ((m = t.match(new RegExp(`^(.+?)\\s+(?:on\\s+)?(${DATE_RX})$`)))) { kw = m[1]; from = to = oneDate(m[2], today); }
  if (!kw || !from || !to) return null;
  kw = kw.replace(/\s+(on|from|for|in|of|threads?|since)$/, '').trim().slice(0, 60);
  if (!kw || NOT_A_WORD.test(kw) || /^\d+$/.test(kw)) return null;
  if (from > to) [from, to] = [to, from];
  const oldest = addDays(today, -(KW_DAYS - 1));
  if (from > today) return { kw, error: `${short(from)} has not come yet - send a day up to today (${short(today)}).` };
  if (to < oldest) return { kw, error: `${short(to)}${to.slice(0, 4) !== today.slice(0, 4) ? ' ' + to.slice(0, 4) : ''} is older than ${KW_DAYS} days - send a day from ${short(oldest)} to ${short(today)}.` };
  if (to > today) to = today;
  if (from < oldest) { from = oldest; label = ''; }
  if (!label) label = from === to ? (from === today ? `today (${short(from)})` : short(from)) : `${short(from)} - ${short(to)}`;
  return { kw, from, to, label };
}

/** BHW's search for a window: titles only, newest first, one day of slack each side (BHW's date boxes are its own clock). */
export function rangeUrl(kw, from, to, { titleOnly = true } = {}) {
  return `https://www.blackhatworld.com/search/search?keywords=${encodeURIComponent(kw)}${titleOnly ? '&c[title_only]=1' : ''}&c[newer_than]=${addDays(from, -1)}&c[older_than]=${addDays(to, 1)}&o=date`;
}
/** Keep only rows posted on the days asked for, in your time zone. */
export const inRange = (rows, from, to, tz) => (rows || []).filter((r) => { const t = new Date(r.at || 0).getTime(); if (!t) return false; const d = dayOf(t, tz); return d >= from && d <= to; });
