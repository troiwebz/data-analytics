// 1.30: keyword search, the way you asked for it.
// You send a word ("casino"). The bot runs ONE BHW search for that word only - threads, newest first - and
// reads up to 3 result pages. It sends a short count summary with buttons; you tap what you want (buyers,
// services, questions, low replies) and get that list: every title a tap-to-open link, the date it was
// posted, the reply count, NEW or (n) times shown before and "+k since" for new replies.
// Pure functions here; the page reading and Telegram live in background.js.
import { SELLER, BUYER } from './hunt.js';

export const KW_PAGES = 3;          // result pages per search (BHW shows ~20 per page)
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
      const rc = Math.max(was.replyCount ?? -1, r.replyCount ?? -1);
      byId.set(id, { ...was, replyCount: rc < 0 ? null : rc, at: was.kind === 'thread' ? was.at : (r.kind === 'thread' ? r.at : was.at), kind: was.kind === 'thread' || r.kind === 'thread' ? 'thread' : was.kind });
      continue;
    }
    byId.set(id, { threadId: id, url: r.url, title: String(r.title).replace(/^Re:\s*/i, '').trim(), author: r.author || '', forum: r.forum || '', at: r.at || null, replyCount: r.replyCount ?? null, kind: r.kind || 'thread' });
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
    const perDay = rc == null || ageH == null ? null : Math.round((rc * 24) / ageH);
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
  const g = { hot: [], buyers: [], services: [], questions: [], low: [] };
  for (const it of items) {
    g[kindOf(it)].push(it);
    if (it.hot) g.hot.push(it);
    if (it.replyCount != null && it.replyCount <= KW_LOW_REPLIES && kindOf(it) !== 'services') g.low.push(it);
  }
  for (const k of Object.keys(g)) g[k] = order(g[k]);
  return g;
}

export const LABELS = { hot: '🔥 Going hot', buyers: 'Buyers', services: 'Services', questions: 'Questions', low: `Low replies 0-${KW_LOW_REPLIES}` };
export const DESCR = { hot: '10+ replies a day, or growing that fast', buyers: 'want to hire / need', services: 'selling', questions: 'questions / discussions', low: 'buyers + questions with 0-5 replies' };

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const split = (list) => { const n = list.filter((i) => !i.seen).length; return `${n} NEW, ${list.length - n} seen before`; };

/** The count summary sent first. */
export function formatSummary(kw, g, { total, dupes = 0, pages = 0, online = '' } = {}) {
  const lines = [`🔎 <b>${esc(kw)}</b> - BHW search in thread titles, ${pages} page${pages === 1 ? '' : 's'}, newest first, last ${KW_DAYS} days`];
  if (online) lines.push(online);
  lines.push('');
  if (!total) { lines.push('Nothing found for this word in the last 30 days.'); return lines.join('\n'); }
  lines.push(`<b>${total}</b> threads found${dupes ? ` (${dupes} duplicate${dupes === 1 ? '' : 's'} removed)` : ''}`);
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
  return `${i.hot ? '🔥 ' : ''}${tag} <a href="${esc(i.url)}">${esc(title)}</a>\n      ${when(i.at, now, tz)} · ${rep}${since}${pg}${rate}${grew}${i.forum ? ` · ${esc(i.forum)}` : ''}`;
}
export function formatList(kw, key, list, { now = Date.now(), tz, label } = {}) {
  const head = `${label ? '🆕' : '🔎'} <b>${esc(kw)}</b> - ${label || LABELS[key]} (${list.length}: ${split(list)}), NEW first`;
  if (!list.length) return `${head}\n\nNone in this search.`;
  const rows = [];
  let len = head.length + 120;
  for (const i of list.slice(0, KW_LIST_MAX)) {
    const r = lineOf(i, { now, tz });
    if (rows.length && len + r.length + 2 > LIST_CHARS) break;
    rows.push(r); len += r.length + 2;
  }
  const left = list.length - rows.length;
  const more = left > 0 ? `\n\n…and ${left} more (older). Tap the button again after you've read these, or search again later.` : '';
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
  const keys = ['hot', 'buyers', 'services', 'questions', 'low'].filter((k) => g[k] && g[k].length);
  const rows = [];
  for (let i = 0; i < keys.length; i += 2) rows.push(keys.slice(i, i + 2).map(btn));
  return rows.length ? { inline_keyboard: rows } : null;
}

// ------------------------------------------------------------------ 1.31: "new" - new threads by topic
export const NEW_PAGES = 10;         // 1.31.1: never more than 10 pages of BHW's newest list
export const NEW_WINDOW_H = 24;      // threads started in the last 24 h
/** Topic buttons, checked in this order (a casino SEO thread is Casino). */
export const TOPICS = [
  ['casino', 'Casino / gambling', /\b(casinos?|gambl\w*|igaming|i-gaming|bett?ing|bets|sportsbooks?|bookmakers?|slots?|poker|sweepstakes?|lotter(y|ies))\b/i],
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
