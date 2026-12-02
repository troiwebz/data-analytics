// 1.29: "casino" / "pbn" / "peptides" / any word - FRESH threads and BUMPED threads, never the same one twice.
//
// Four ways to find threads, used together (or one by one with "compare <word>"):
//   A  BHW search, thread TITLES only (20 different threads a page, each with its reply count)
//   B  the same search for the word's family (casino -> gambling, igaming, betting ...)
//   C  page 1 of the boards where that topic lives (casino -> the PPC boards); a board page also gives
//      the last-post time and the views, which is how a bumped thread is told from a dead one
//   D  what was already read today (the "new today" list): no page at all
// Pure functions only; the reading lives in background.js.

import { NEVER, FEED_DENY, SELLER_TITLE, WELCOME_TITLE, WELCOME_FORUM, HOT_TITLE, KNOWN_FAMILIES } from './radar.js';

export const POSTS_PER_PAGE = 20;
export const FRESH_DAYS = 3;
export const FRESH_MAX = 5;
export const BUMPED_MAX = 10;
export const MAX_THREAD_PAGES = 2;          // a thread longer than 2 pages is left out (a long-running chat, not a question)
export const PAGES_PER_ASK = 8;             // one "casino": at most 8 BHW pages
export const ASK_PAGES_PER_HOUR = 12;       // all your requests together, per rolling hour (HAF is separate and always first)
export const COMPARE_PAGES = 10;
export const SEARCH_DAYS = 30;

/** The words searched for a keyword: the word itself, then up to 3 of its family. */
export function familyTerms(keyword, saved = {}) {
  const k = String(keyword || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const fam = saved[k] || NICHE_FAMILIES[k] || NICHE_FAMILIES[k.replace(/s$/, '')] || KNOWN_FAMILIES[k] || KNOWN_FAMILIES[k.replace(/s$/, '')] || [];
  return [...new Set([k, ...fam.map((t) => String(t).toLowerCase().trim())].filter(Boolean))];
}
/** Short, question-style family words (the long sales-style ones find sellers, not threads to answer). */
export const NICHE_FAMILIES = {
  casino: ['casino', 'gambling', 'igaming', 'betting', 'sportsbook', 'slots', 'sweepstakes', 'poker'],
  pbn: ['pbn', 'private blog network', 'expired domain', 'deindexed', 'footprint', 'tier 2'],
  peptide: ['peptides', 'peptide', 'nutra', 'supplements', 'sarms', 'health offers'],
  crypto: ['crypto', 'web3', 'token', 'memecoin', 'forex', 'airdrop']
};
/** Boards where each topic lives, by BHW node id (page 1 only). Unknown words use the boards their search hits came from. */
export const NICHE_BOARDS = {
  casino: [{ id: 83, name: 'Google Ads' }, { id: 219, name: 'FaceBook' }, { id: 175, name: 'Media Buying' }, { id: 125, name: 'General PPC Discussion' }],
  pbn: [{ id: 28, name: 'Black Hat SEO' }, { slug: 'white-hat-seo', name: 'White Hat SEO' }, { slug: 'link-building', name: 'Link Building' }],
  peptide: [{ id: 219, name: 'FaceBook' }, { id: 175, name: 'Media Buying' }, { id: 50, name: 'CPA' }],
  crypto: [{ id: 218, name: 'CryptoCurrency' }, { id: 175, name: 'Media Buying' }, { id: 219, name: 'FaceBook' }]
};
export function boardsFor(keyword, forumList = [], hitForums = []) {
  const k = String(keyword || '').toLowerCase().trim();
  const base = NICHE_BOARDS[k] || NICHE_BOARDS[k.replace(/s$/, '')] || [];
  const bySlug = new Map((forumList || []).map((b) => [b.slug, b]));
  const byName = new Map((forumList || []).map((b) => [String(b.name).toLowerCase(), b]));
  const out = [];
  for (const b of base) { const id = b.id || bySlug.get(b.slug)?.id; if (id) out.push({ id: String(id), name: b.name }); }
  if (!out.length) {
    // An unknown word: the boards its search hits came from, busiest first.
    const count = {};
    for (const f of hitForums) if (f) count[f] = (count[f] || 0) + 1;
    for (const [name] of Object.entries(count).sort((a, b) => b[1] - a[1])) {
      const b = byName.get(String(name).toLowerCase());
      if (b && b.id) out.push({ id: String(b.id), name: b.name });
    }
  }
  return out.filter((b) => !FEED_DENY.test(b.name) && String(b.id) !== '76').slice(0, 3);
}

/** A word list -> one regex for "is this thread about it" (title or snippet). */
export function relevanceRx(terms) {
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const words = (terms || []).filter(Boolean).map((t) => esc(t).replace(/\s+/g, '\\s+'));
  return words.length ? new RegExp(`(^|[^a-z0-9])(${words.join('|')})s?($|[^a-z0-9])`, 'i') : null;
}

export const pagesOf = (replies) => (replies == null || !isFinite(replies) ? null : Math.max(1, Math.ceil((Number(replies) + 1) / POSTS_PER_PAGE)));
const ms = (iso) => { const n = new Date(iso || 0).getTime(); return isFinite(n) ? n : 0; };
const later = (a, b) => (ms(a) >= ms(b) ? a : b) || a || b || null;

/**
 * Add rows from any source to the candidate map. A search THREAD row gives the start date and the reply count; a search
 * POST row says someone posted at that time (the thread is alive); a board / What's-new row gives everything.
 */
export function addRows(map, rows, method) {
  for (const r of rows || []) {
    if (!r || !r.threadId || !r.title) continue;
    const id = String(r.threadId);
    const c = map.get(id) || { threadId: id, url: r.url, title: r.title, forum: '', forumNode: '', startedAt: null, lastActivityAt: null, replyCount: null, views: null, snippet: '', lastMine: false, sticky: false, methods: new Set() };
    c.methods.add(method);
    if (!c.forum && r.forum) c.forum = r.forum;
    if (!c.forumNode && r.forumNode) c.forumNode = String(r.forumNode);
    if (r.snippet && r.snippet.length > c.snippet.length) c.snippet = r.snippet;
    if (r.kind === 'thread') { c.startedAt = c.startedAt || r.at; c.lastActivityAt = later(c.lastActivityAt, r.at); }
    else if (r.kind === 'post') c.lastActivityAt = later(c.lastActivityAt, r.at);
    else {
      if (r.startedAt) c.startedAt = r.startedAt;
      if (r.lastActivityAt) c.lastActivityAt = later(c.lastActivityAt, r.lastActivityAt);
      if (r.views != null) c.views = Math.max(Number(r.views) || 0, c.views || 0);
      if (r.lastMine) c.lastMine = true;
      if (r.sticky || r.locked) c.sticky = true;
    }
    if (r.replyCount != null && isFinite(r.replyCount)) c.replyCount = Math.max(Number(r.replyCount), c.replyCount ?? 0);
    map.set(id, c);
  }
  return map;
}

/**
 * Candidates -> { fresh, bumped, out }.
 *   fresh  = started in the last FRESH_DAYS, never shown to you before
 *   bumped = a new post since `bumpSince` (start of yesterday), started earlier, and not shown since that post
 * Never: off-topic, sellers, hellos, HAF / Want to Buy / marketplace boards, cloaking, longer than 2 pages, threads where
 * the last post is yours, threads you hid or replied to after the last post.
 */
export function classify(cands, { now = Date.now(), rx, shown = {}, state = {}, bumpSince, muted = null, freshMax = FRESH_MAX, bumpedMax = BUMPED_MAX } = {}) {
  const fresh = [], bumped = [];
  const out = { offTopic: 0, sales: 0, long: 0, shownBefore: 0, yours: 0, old: 0 };
  const since = bumpSince ?? now - 36 * 3600000;
  for (const c of cands) {
    const text = `${c.title} ${c.snippet || ''}`;
    if (rx && !rx.test(text)) { out.offTopic++; continue; }
    if (c.sticky || NEVER.test(`/forums/${c.forumNode}/`) || FEED_DENY.test(c.forum || '') || /cloak/i.test(`${c.forum} ${c.title}`)
        || SELLER_TITLE.test(c.title) || WELCOME_TITLE.test(c.title) || WELCOME_FORUM.test(c.forum || '') || (muted && muted.test(c.title))) { out.sales++; continue; }
    if (state?.hidden?.[c.threadId]) { out.yours++; continue; }
    const pages = pagesOf(c.replyCount);
    if (pages != null && pages > MAX_THREAD_PAGES) { out.long++; continue; }
    if (c.lastMine) { out.yours++; continue; }
    const rv = state?.replied?.[c.threadId];
    const replied = rv && typeof rv === 'object' ? Number(rv.at) || 1 : Number(rv) || (rv ? 1 : 0);   // replied with no time: treat as replied long ago
    const last = ms(c.lastActivityAt), start = ms(c.startedAt);
    if (replied && (!last || replied >= last)) { out.yours++; continue; }
    const seen = shown[c.threadId];
    const item = { ...c, methods: [...c.methods], pages, hot: HOT_TITLE.test(c.title) };
    if (start && now - start <= FRESH_DAYS * 86400000) {
      if (seen) { out.shownBefore++; continue; }
      fresh.push(item);
    } else if (last && last >= since) {
      if (seen && !(last > ms(seen.lastActivityAt) + 60000)) { out.shownBefore++; continue; }
      bumped.push(item);
    } else out.old++;
  }
  fresh.sort((a, b) => ms(b.startedAt) - ms(a.startedAt));
  bumped.sort((a, b) => ms(b.lastActivityAt) - ms(a.lastActivityAt) || (a.replyCount ?? 99) - (b.replyCount ?? 99));
  return { fresh: fresh.slice(0, freshMax), bumped: bumped.slice(0, bumpedMax), moreFresh: Math.max(0, fresh.length - freshMax), moreBumped: Math.max(0, bumped.length - bumpedMax), out };
}

/** What was shown, remembered with its last-post time: a bumped thread may come back only after a NEWER post. */
export function remember(shown, items, now = Date.now()) {
  const next = {};
  for (const [id, v] of Object.entries(shown || {})) if (v && now - (v.at || 0) < 45 * 86400000) next[id] = v;
  for (const q of items) next[String(q.threadId)] = { at: now, lastActivityAt: q.lastActivityAt || q.startedAt || new Date(now).toISOString() };
  const keep = Object.entries(next).sort((a, b) => b[1].at - a[1].at).slice(0, 3000);
  return Object.fromEntries(keep);
}

const h = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ago = (iso, now) => { const m = (now - ms(iso)) / 60000; if (!ms(iso)) return '?'; return m < 60 ? `${Math.max(1, Math.round(m))} min ago` : m < 48 * 60 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)} days ago`; };
const repl = (n) => (n == null ? 'replies: ?' : `${n} repl${n === 1 ? 'y' : 'ies'}`);
const pg = (p) => (p == null ? '' : ` · ${p} page${p === 1 ? '' : 's'}`);

export function formatNiche(keyword, res, { now = Date.now(), online = '', pages = 0, byMethod = null } = {}) {
  const lines = [`🔎 <b>${h(keyword)}</b>${online ? ` · ${online}` : ''}`, ''];
  let n = 0;
  lines.push(`🆕 <b>FRESH</b> - started in the last ${FRESH_DAYS} days · ${res.fresh.length}`);
  if (!res.fresh.length) lines.push('none new since your last search');
  for (const q of res.fresh) {
    n++;
    lines.push(`<b>${n}. ${q.hot ? '🔥 ' : ''}<a href="${h(q.url)}">${h(q.title)}</a></b>`, `${h(q.forum || '')} · started ${ago(q.startedAt, now)} · ${repl(q.replyCount)}${pg(q.pages)}${q.views ? ` · ${q.views} views` : ''}`);
  }
  lines.push('', `🔁 <b>BUMPED</b> - new posts since yesterday · ${res.bumped.length}`);
  if (!res.bumped.length) lines.push('none since your last search');
  for (const q of res.bumped) {
    n++;
    lines.push(`<b>${n}. ${q.hot ? '🔥 ' : ''}<a href="${h(q.url)}">${h(q.title)}</a></b>`, `${h(q.forum || '')} · last post ${ago(q.lastActivityAt, now)} · ${repl(q.replyCount)}${pg(q.pages)}${q.views ? ` · ${q.views} views` : ''}`);
  }
  const o = res.out || {};
  const left = [o.sales && `${o.sales} sales/hello`, o.long && `${o.long} over ${MAX_THREAD_PAGES} pages`, o.shownBefore && `${o.shownBefore} shown before`, o.yours && `${o.yours} yours/hidden`].filter(Boolean);
  lines.push('', `${pages} BHW page(s) read${left.length ? ` · left out: ${left.join(', ')}` : ''}${res.moreFresh || res.moreBumped ? ` · ${res.moreFresh + res.moreBumped} more next time` : ''}.`);
  lines.push(`Nothing here comes again unless it gets a new post. "compare ${h(keyword)}" tests which way finds the most.`);
  return lines.join('\n').slice(0, 3990);
}

export const METHOD_NAMES = { A: 'A · title search', B: 'B · word family', C: 'C · board pages', D: 'D · already read today' };
/** The "compare" score table: per method, pages used and what it found (before any dedupe between methods). */
export function formatCompare(keyword, scores, { winner } = {}) {
  const lines = [`🧪 <b>compare ${h(keyword)}</b> - each way on its own`, ''];
  for (const s of scores) {
    lines.push(`<b>${METHOD_NAMES[s.method]}</b>: ${s.pages} page(s) · 🆕 ${s.fresh} fresh · 🔁 ${s.bumped} bumped · ${s.relevant} on-topic of ${s.total}${s.pages ? ` · ${(s.fresh + s.bumped) ? ((s.fresh + s.bumped) / Math.max(1, s.pages)).toFixed(1) : '0'} good per page` : ''}`);
  }
  if (winner) lines.push('', `🏆 Best for "${h(keyword)}": <b>${METHOD_NAMES[winner]}</b>. The combined list follows.`);
  return lines.join('\n');
}
/** Most good threads per page wins; a page-free method (D) only wins when it found the most outright. */
export function pickWinner(scores) {
  const good = (s) => s.fresh + s.bumped;
  const ranked = [...scores].filter((s) => good(s) > 0).sort((a, b) => good(b) / Math.max(1, b.pages) - good(a) / Math.max(1, a.pages) || good(b) - good(a));
  return ranked[0]?.method || null;
}
